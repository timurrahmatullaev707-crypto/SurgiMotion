import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { Euler, Quaternion, Vector3 } from 'three';
import type {
  CalibrationMap,
  HandPose,
  HandSide,
  ScoreBreakdown,
  SessionMetrics,
  Settings,
  ToolKind,
  ToolState,
  TrackingFrame,
  TrainingObjectState,
  UISnapshot,
  Vec3,
} from '../types';
import { createTrainingObjects, SIDE_TOOL, TOOL_HOMES } from '../data/training';
import { scoreSession } from '../simulation/scoring';
import {
  clamp,
  detectHandGesture,
  dist2,
  dist3,
  fingerCurls,
  lerp,
  palmCenter,
  palmPitch,
  palmRoll,
  palmSize,
  palmYaw,
  pinchDistance,
  thumbCurlAmount,
  vec,
} from '../utils/math';
import type { ManualInput } from './useManualInput';

const SIDES: HandSide[] = ['Left', 'Right'];
const HOLD_MS = 280;
const LOST_GRACE_MS = 200;
const PINCH_CLOSE = 0.46;
const PINCH_OPEN = 0.72;
const STOP_VELOCITY = 4.2;
const TABLE_MIN_TOOL_Y = 0.24;

export interface WorldState {
  hands: Record<HandSide, HandPose>;
  tools: Record<HandSide, ToolState>;
  objects: TrainingObjectState[];
}

function makeHand(side: HandSide): HandPose {
  return {
    position: vec(side === 'Left' ? -0.9 : 0.9, 1.35, 0.4),
    velocity: vec(),
    rotation: [-0.42, side === 'Left' ? -0.14 : 0.14, 0],
    curls: [0.1, 0.1, 0.12, 0.15],
    thumbCurl: 0.1,
    pinch: 1.4,
    pinchClosed: false,
    gesture: 'open',
    present: false,
    trackingLost: false,
    lastSeen: 0,
    confidence: 0,
  };
}

function makeTool(side: HandSide, kind: ToolKind = SIDE_TOOL[side]): ToolState {
  const home = { ...TOOL_HOMES[side] };
  return {
    kind,
    heldBy: null,
    tip: { ...home },
    home,
    highlight: 0,
    grabbedAt: 0,
    leftHome: false,
  };
}

function makeMetrics(total: number): SessionMetrics {
  return {
    elapsed: 0,
    placed: 0,
    total,
    dropped: 0,
    grabAttempts: 0,
    grabSuccess: 0,
    totalError: 0,
    errorSamples: 0,
    jerks: 0,
    bothHandsFrames: 0,
    activeFrames: 0,
    distanceTravelled: 0,
    unnecessaryDistance: 0,
    toolCollisions: 0,
  };
}

function demoHandTarget(side: HandSide, t: number, world: WorldState): { pos: Vec3; pinch: number } {
  const tool = world.tools[side];
  const toolOffset = new Vector3(side === 'Left' ? -0.05 : 0.05, -0.48, 0.12);

  // Pick up tool first
  if (!tool.heldBy) {
    const atStation = dist3(
      {
        x: world.hands[side].position.x + toolOffset.x,
        y: world.hands[side].position.y + toolOffset.y,
        z: world.hands[side].position.z + toolOffset.z,
      },
      tool.home,
    );
    return {
      pos: vec(tool.home.x - toolOffset.x, tool.home.y - toolOffset.y + 0.08, tool.home.z - toolOffset.z),
      pinch: atStation < 0.35 ? 0.25 : 1.3,
    };
  }

  // Assign Left hand to Left/odd objects (0, 2) and Right hand to Right/even objects (1, 3)
  const preferredOrder = side === 'Left' ? [0, 2, 1, 3] : [1, 3, 0, 2];
  let activeObj: TrainingObjectState | undefined = world.objects.find((o) => o.grabbedBy === side);
  if (!activeObj) {
    for (const idx of preferredOrder) {
      const candidate = world.objects[idx];
      if (candidate && !candidate.placed && !candidate.grabbedBy) {
        activeObj = candidate;
        break;
      }
    }
  }

  if (!activeObj) {
    const homeX = side === 'Left' ? -1.05 : 1.05;
    return {
      pos: vec(homeX + Math.sin(t * 0.9) * 0.25, 1.38 + Math.cos(t * 1.1) * 0.12, 0.3),
      pinch: 1.3,
    };
  }

  if (activeObj.grabbedBy !== side) {
    const hoverPos = vec(activeObj.position.x - toolOffset.x, activeObj.position.y - toolOffset.y + 0.14, activeObj.position.z - toolOffset.z);
    const d = dist3(tool.tip, activeObj.position);
    return { pos: hoverPos, pinch: d < 0.32 ? 0.25 : 1.3 };
  }

  // Carrying object to target along a smooth raised arc
  const distToTarget = Math.hypot(activeObj.position.x - activeObj.target.x, activeObj.position.z - activeObj.target.z);
  const liftY = distToTarget > 0.28 ? 0.62 : 0.08;
  const carryPos = vec(
    activeObj.target.x - toolOffset.x,
    activeObj.target.y - toolOffset.y + liftY,
    activeObj.target.z - toolOffset.z,
  );
  return { pos: carryPos, pinch: distToTarget < 0.18 && tool.tip.y < 0.45 ? 1.35 : 0.24 };
}

interface Options {
  frameRef: MutableRefObject<TrackingFrame | null>;
  manualRef: MutableRefObject<ManualInput>;
  calibration: CalibrationMap;
  settings: Settings;
  controlMode: 'camera' | 'manual';
  autoDemo: boolean;
  running: boolean;
  onComplete: (metrics: SessionMetrics, score: ScoreBreakdown) => void;
  onRealHands: () => void;
}

export function useSimulationEngine(options: Options) {
  const {
    frameRef,
    manualRef,
    calibration,
    settings,
    controlMode,
    autoDemo,
    running,
    onComplete,
    onRealHands,
  } = options;

  const objectsRef = useRef<TrainingObjectState[]>(createTrainingObjects());
  const worldRef = useRef<WorldState>({
    hands: { Left: makeHand('Left'), Right: makeHand('Right') },
    tools: { Left: makeTool('Left'), Right: makeTool('Right') },
    objects: objectsRef.current,
  });
  const metricsRef = useRef<SessionMetrics>(makeMetrics(objectsRef.current.length));
  const startedAtRef = useRef<number>(performance.now());
  const demoTimeRef = useRef(0);
  const announcedRef = useRef(false);
  const lastCollisionAtRef = useRef(0);
  const prevVelocityRef = useRef<Record<HandSide, Vector3>>({
    Left: new Vector3(),
    Right: new Vector3(),
  });
  const completedRef = useRef(false);
  const lastUiRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  const onRealHandsRef = useRef(onRealHands);
  const liveRef = useRef({ calibration, settings, controlMode, autoDemo, running });

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onRealHandsRef.current = onRealHands;
  }, [onComplete, onRealHands]);
  useEffect(() => {
    liveRef.current = { calibration, settings, controlMode, autoDemo, running };
  }, [calibration, settings, controlMode, autoDemo, running]);

  const [snapshot, setSnapshot] = useState<UISnapshot>(() => ({
    elapsed: 0,
    fps: 0,
    score: scoreSession(makeMetrics(objectsRef.current.length)),
    metrics: makeMetrics(objectsRef.current.length),
    objectStates: objectsRef.current.map((o) => ({
      id: o.id,
      label: o.label,
      color: o.color,
      placed: o.placed,
      error: o.targetError,
      grabbedBy: o.grabbedBy,
      inTargetZone: o.inTargetZone,
    })),
    tools: { Left: { kind: SIDE_TOOL.Left, held: false }, Right: { kind: SIDE_TOOL.Right, held: false } },
    hands: {
      Left: { present: false, trackingLost: false, pinch: false, gesture: 'open', confidence: 0, speed: 0, direction: vec() },
      Right: { present: false, trackingLost: false, pinch: false, gesture: 'open', confidence: 0, speed: 0, direction: vec() },
    },
    twoHandDistance: 0,
    twoHandAngle: 0,
    autoDemo,
    taskComplete: false,
  }));

  const beep = useCallback((frequency: number) => {
    if (!liveRef.current.settings.sound) return;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const context = new Ctx();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.04, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.12);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.13);
      oscillator.onended = () => void context.close();
    } catch {
      // Audio is optional.
    }
  }, []);

  const reset = useCallback(() => {
    const fresh = createTrainingObjects();
    objectsRef.current = fresh;
    worldRef.current.objects = fresh;
    for (const side of SIDES) {
      const prevKind = worldRef.current.tools[side].kind;
      worldRef.current.hands[side] = makeHand(side);
      worldRef.current.tools[side] = makeTool(side, prevKind);
      prevVelocityRef.current[side].set(0, 0, 0);
    }
    metricsRef.current = makeMetrics(fresh.length);
    startedAtRef.current = performance.now();
    completedRef.current = false;
  }, []);

  useEffect(() => {
    let raf = 0;
    let previous = performance.now();

    const onPinchDown = (side: HandSide, now: number) => {
      const world = worldRef.current;
      const metrics = metricsRef.current;
      const hand = world.hands[side];
      const tool = world.tools[side];
      const quaternion = new Quaternion().setFromEuler(new Euler(...hand.rotation));
      const offset = new Vector3(side === 'Left' ? -0.05 : 0.05, -0.48, 0.12).applyQuaternion(quaternion);
      const tip = new Vector3(hand.position.x, hand.position.y, hand.position.z).add(offset);
      metrics.grabAttempts += 1;

      if (!tool.heldBy) {
        if (dist3(tip, tool.home) < 1.15) {
          tool.heldBy = side;
          tool.grabbedAt = now;
          tool.leftHome = false;
          tool.tip = { x: tip.x, y: Math.max(TABLE_MIN_TOOL_Y, tip.y), z: tip.z };
          metrics.grabSuccess += 1;
          beep(660);
        }
        return;
      }

      let nearest: TrainingObjectState | null = null;
      let nearestDistance = 0.56;
      for (const object of world.objects) {
        if (object.placed || object.grabbedBy) continue;
        const d = dist3(tool.tip, object.position);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearest = object;
        }
      }
      if (nearest) {
        nearest.grabbedBy = side;
        metrics.grabSuccess += 1;
        beep(880);
      }
    };

    const onPinchUp = (side: HandSide, now: number) => {
      const world = worldRef.current;
      const metrics = metricsRef.current;
      const tool = world.tools[side];
      let droppedObject = false;

      for (const object of world.objects) {
        if (object.grabbedBy !== side) continue;
        droppedObject = true;
        const error = dist2(
          { x: object.position.x, y: object.position.z, z: 0 },
          { x: object.target.x, y: object.target.z, z: 0 },
        );
        object.grabbedBy = null;
        object.inTargetZone = false;
        object.position.y = 0.24;
        object.targetError = error;
        metrics.totalError += error;
        metrics.errorSamples += 1;
        if (error < 0.42) {
          object.placed = true;
          object.position = { ...object.target };
          metrics.placed += 1;
          beep(1180);
        } else {
          metrics.dropped += 1;
          beep(220);
        }
      }

      if (
        !droppedObject &&
        tool.heldBy === side &&
        dist3(tool.tip, tool.home) < 0.82 &&
        (tool.leftHome || now - tool.grabbedAt > 650)
      ) {
        tool.heldBy = null;
        tool.tip = { ...tool.home };
        beep(440);
      }
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = clamp((now - previous) / 1000, 0.001, 0.05);
      previous = now;
      const world = worldRef.current;
      const metrics = metricsRef.current;
      const live = liveRef.current;
      const frame = frameRef.current;
      const freshFrame = !!frame && now - frame.receivedAt < 260;
      let realHands = 0;

      if (live.running) metrics.elapsed = (now - startedAtRef.current) / 1000;

      for (const side of SIDES) {
        const hand = world.hands[side];
        const tool = world.tools[side];
        let targetPos = hand.position;
        let targetRotation: [number, number, number] = hand.rotation;
        let curls: [number, number, number, number] = hand.curls;
        let thumbCurl = hand.thumbCurl;
        let pinch = hand.pinch;
        let detected = false;
        let confidence = 0;

        if (live.controlMode === 'camera' && freshFrame && frame) {
          const detection = frame.hands.find((h) => h.side === side);
          if (detection) {
            detected = true;
            realHands += 1;
            confidence = detection.score;
            const lm = detection.landmarks;
            const cal = live.calibration[side];
            const center = palmCenter(lm);
            const size = palmSize(lm);
            const sensitivity = live.settings.sensitivity;
            targetPos = vec(
              clamp((center.x - cal.centerX) * 4.8 * sensitivity, -3.3, 3.3),
              clamp(1.34 + (cal.centerY - center.y) * 3.6 * sensitivity, 0.42, 2.55),
              clamp(((size / Math.max(cal.palmSize, 0.04)) - 1) * 2.5 * sensitivity, -1.35, 1.55),
            );
            const roll = palmRoll(lm, side);
            const pitch = palmPitch(lm);
            const yaw = palmYaw(lm, side);
            targetRotation = [
              clamp(-0.48 + pitch * 0.45, -1.1, 0.15),
              clamp((side === 'Left' ? -0.18 : 0.18) + yaw * 0.65 + targetPos.z * 0.1, -0.85, 0.85),
              clamp(roll * 0.78, -1.15, 1.15),
            ];
            curls = fingerCurls(lm);
            thumbCurl = thumbCurlAmount(lm);
            pinch = pinchDistance(lm);
          }
        } else if (live.controlMode === 'manual') {
          detected = true;
          confidence = 1;
          const input = manualRef.current[side];
          const speed = 1.65 * live.settings.sensitivity;
          targetPos = vec(
            clamp(hand.position.x + input.dx * speed * dt + input.pointerDx, -3.3, 3.3),
            clamp(hand.position.y + input.dy * speed * dt + input.pointerDy, 0.42, 2.55),
            clamp(hand.position.z + input.dz * speed * dt + input.pointerDz, -1.35, 1.55),
          );
          input.pointerDx = 0;
          input.pointerDy = 0;
          input.pointerDz = 0;
          pinch = input.pinch ? 0.2 : 1.5;
          const curl = input.pinch ? 0.82 : 0.12;
          curls = [curl, curl * 0.65, curl * 0.55, curl * 0.5];
          thumbCurl = curl;
          targetRotation = [-0.42, side === 'Left' ? -0.14 : 0.14, 0];
        } else if (live.autoDemo) {
          detected = true;
          confidence = 0.88;
          const demo = demoHandTarget(side, demoTimeRef.current, world);
          targetPos = demo.pos;
          pinch = demo.pinch;
          const curl = pinch < 0.5 ? 0.78 : 0.14;
          curls = [curl, curl * 0.6, curl * 0.5, curl * 0.45];
          thumbCurl = curl;
          targetRotation = [-0.48, side === 'Left' ? -0.16 : 0.16, Math.sin(demoTimeRef.current * 0.8) * 0.1];
        }

        if (detected) {
          hand.lastSeen = now;
          hand.trackingLost = false;
          const tau = 0.018 + live.settings.smoothing * 0.11;
          const alpha = 1 - Math.exp(-dt / tau);
          const previousPosition = { ...hand.position };
          hand.position.x = lerp(hand.position.x, targetPos.x, alpha);
          hand.position.y = lerp(hand.position.y, targetPos.y, alpha);
          hand.position.z = lerp(hand.position.z, targetPos.z, alpha);
          hand.velocity = {
            x: lerp(hand.velocity.x, (hand.position.x - previousPosition.x) / dt, 0.35),
            y: lerp(hand.velocity.y, (hand.position.y - previousPosition.y) / dt, 0.35),
            z: lerp(hand.velocity.z, (hand.position.z - previousPosition.z) / dt, 0.35),
          };
          hand.rotation = [
            lerp(hand.rotation[0], targetRotation[0], alpha),
            lerp(hand.rotation[1], targetRotation[1], alpha),
            lerp(hand.rotation[2], targetRotation[2], alpha),
          ];
          hand.curls = hand.curls.map((c, i) => lerp(c, curls[i], alpha)) as [number, number, number, number];
          hand.thumbCurl = lerp(hand.thumbCurl, thumbCurl, alpha);
          hand.pinch = lerp(hand.pinch, pinch, alpha);
          hand.gesture = detectHandGesture(hand.curls, hand.thumbCurl, hand.pinch);
          hand.confidence = lerp(hand.confidence, confidence, 0.4);

          const currentSpeed = Math.hypot(hand.velocity.x, hand.velocity.y, hand.velocity.z);
          const previousVel = prevVelocityRef.current[side];
          const acceleration = new Vector3(hand.velocity.x, hand.velocity.y, hand.velocity.z).sub(previousVel).length() / dt;
          if (live.running && currentSpeed > STOP_VELOCITY && acceleration > 130) {
            metrics.jerks += 1;
            metrics.unnecessaryDistance += currentSpeed * dt;
          }
          if (live.running) {
            const stepDist = currentSpeed * dt;
            metrics.distanceTravelled += stepDist;
            if (!tool.heldBy && currentSpeed > 2.2) {
              metrics.unnecessaryDistance += stepDist * 0.5;
            }
          }
          previousVel.set(hand.velocity.x, hand.velocity.y, hand.velocity.z);
        } else if (now - hand.lastSeen > LOST_GRACE_MS) {
          // Freeze position at last valid pose; never move randomly.
          hand.velocity = vec();
          prevVelocityRef.current[side].set(0, 0, 0);
          if (hand.lastSeen > 0 && now - hand.lastSeen > HOLD_MS) {
            hand.trackingLost = true;
          }
        }

        hand.present = detected || (hand.lastSeen > 0 && now - hand.lastSeen <= HOLD_MS);

        if (!hand.pinchClosed && hand.present && hand.pinch < PINCH_CLOSE) {
          hand.pinchClosed = true;
          if (live.running) onPinchDown(side, now);
        } else if (hand.pinchClosed && (hand.pinch > PINCH_OPEN || !hand.present)) {
          hand.pinchClosed = false;
          if (live.running) onPinchUp(side, now);
        }

        const quaternion = new Quaternion().setFromEuler(new Euler(...hand.rotation));
        const offset = new Vector3(side === 'Left' ? -0.05 : 0.05, -0.48, 0.12).applyQuaternion(quaternion);
        const tipTarget = new Vector3(hand.position.x, hand.position.y, hand.position.z).add(offset);
        if (tool.heldBy === side && (hand.present || hand.trackingLost)) {
          tool.tip.x = lerp(tool.tip.x, clamp(tipTarget.x, -3.3, 3.3), 0.58);
          tool.tip.y = lerp(tool.tip.y, Math.max(TABLE_MIN_TOOL_Y, tipTarget.y), 0.58);
          tool.tip.z = lerp(tool.tip.z, clamp(tipTarget.z, -1.65, 1.55), 0.58);
          if (dist3(tool.tip, tool.home) > 0.95) tool.leftHome = true;
        } else if (!tool.heldBy) {
          tool.tip.x = lerp(tool.tip.x, tool.home.x, 0.14);
          tool.tip.y = lerp(tool.tip.y, tool.home.y, 0.14);
          tool.tip.z = lerp(tool.tip.z, tool.home.z, 0.14);
        }
        tool.highlight = lerp(tool.highlight, dist3(tipTarget, tool.home) < 1.1 && !tool.heldBy ? 1 : 0, 0.12);
      }

      // Tool-to-tool collision separation & detection
      if (world.tools.Left.heldBy && world.tools.Right.heldBy) {
        const lt = world.tools.Left.tip;
        const rt = world.tools.Right.tip;
        const d = dist3(lt, rt);
        if (d < 0.18 && d > 1e-4) {
          const push = (0.18 - d) * 0.5;
          const nx = (rt.x - lt.x) / d;
          const ny = (rt.y - lt.y) / d;
          const nz = (rt.z - lt.z) / d;
          lt.x -= nx * push;
          lt.y = Math.max(TABLE_MIN_TOOL_Y, lt.y - ny * push);
          lt.z -= nz * push;
          rt.x += nx * push;
          rt.y = Math.max(TABLE_MIN_TOOL_Y, rt.y + ny * push);
          rt.z += nz * push;
          if (live.running && now - lastCollisionAtRef.current > 650) {
            lastCollisionAtRef.current = now;
            metrics.toolCollisions += 1;
            beep(180);
          }
        }
      }

      // Update object positions, hover feedback, and target-zone proximity
      for (const object of world.objects) {
        object.hoveredBy = null;
        if (object.grabbedBy && !object.placed) {
          const tool = world.tools[object.grabbedBy];
          if (tool.heldBy === object.grabbedBy) {
            object.position.x = lerp(object.position.x, tool.tip.x, 0.62);
            object.position.y = lerp(object.position.y, Math.max(0.24, tool.tip.y - 0.12), 0.62);
            object.position.z = lerp(object.position.z, tool.tip.z, 0.62);
            const xzErr = Math.hypot(object.position.x - object.target.x, object.position.z - object.target.z);
            object.inTargetZone = xzErr < 0.42;
          }
        } else if (!object.placed) {
          object.inTargetZone = false;
          for (const side of SIDES) {
            const tool = world.tools[side];
            if (tool.heldBy === side && dist3(tool.tip, object.position) < 0.56) {
              object.hoveredBy = side;
              break;
            }
          }
        }
      }

      if (live.running) {
        const presentCount = SIDES.filter((side) => world.hands[side].present).length;
        if (presentCount > 0) metrics.activeFrames += 1;
        if (presentCount === 2) metrics.bothHandsFrames += 1;
        if (metrics.placed >= world.objects.length && !completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current({ ...metrics }, scoreSession(metrics));
        }
      }

      if (live.autoDemo) demoTimeRef.current += dt;
      if (realHands >= 2 && !announcedRef.current) {
        announcedRef.current = true;
        onRealHandsRef.current();
      }
      if (realHands === 0) announcedRef.current = false;

      if (now - lastUiRef.current > 120) {
        lastUiRef.current = now;
        setSnapshot({
          elapsed: metrics.elapsed,
          fps: 0,
          score: scoreSession(metrics),
          metrics: { ...metrics },
          objectStates: world.objects.map((o) => ({
            id: o.id,
            label: o.label,
            color: o.color,
            placed: o.placed,
            error: o.targetError,
            grabbedBy: o.grabbedBy,
            inTargetZone: o.inTargetZone,
          })),
          tools: {
            Left: { kind: world.tools.Left.kind, held: !!world.tools.Left.heldBy },
            Right: { kind: world.tools.Right.kind, held: !!world.tools.Right.heldBy },
          },
          hands: {
            Left: {
              present: world.hands.Left.present,
              trackingLost: world.hands.Left.trackingLost,
              pinch: world.hands.Left.pinchClosed,
              gesture: world.hands.Left.gesture,
              confidence: world.hands.Left.confidence,
              speed: Math.hypot(world.hands.Left.velocity.x, world.hands.Left.velocity.y, world.hands.Left.velocity.z),
              direction: { ...world.hands.Left.velocity },
            },
            Right: {
              present: world.hands.Right.present,
              trackingLost: world.hands.Right.trackingLost,
              pinch: world.hands.Right.pinchClosed,
              gesture: world.hands.Right.gesture,
              confidence: world.hands.Right.confidence,
              speed: Math.hypot(world.hands.Right.velocity.x, world.hands.Right.velocity.y, world.hands.Right.velocity.z),
              direction: { ...world.hands.Right.velocity },
            },
          },
          twoHandDistance:
            world.hands.Left.present && world.hands.Right.present
              ? dist3(world.hands.Left.position, world.hands.Right.position)
              : 0,
          twoHandAngle:
            world.hands.Left.present && world.hands.Right.present
              ? Math.atan2(
                  world.hands.Right.position.y - world.hands.Left.position.y,
                  world.hands.Right.position.x - world.hands.Left.position.x,
                )
              : 0,
          autoDemo: live.autoDemo,
          taskComplete: completedRef.current,
        });
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [beep, frameRef, manualRef]);

  useEffect(() => {
    if (!autoDemo || controlMode !== 'camera') {
      for (const side of SIDES) {
        const hand = worldRef.current.hands[side];
        if (hand.pinchClosed && hand.pinch > PINCH_OPEN) {
          hand.pinchClosed = false;
        }
      }
    }
  }, [autoDemo, controlMode]);

  const selectTool = useCallback((side: HandSide, kind: ToolKind) => {
    const world = worldRef.current;
    const tool = world.tools[side];
    tool.kind = kind;
    for (const object of world.objects) {
      if (object.grabbedBy === side) {
        object.grabbedBy = null;
        object.position.y = 0.24;
      }
    }
  }, []);

  const toggleAttachTools = useCallback((attach: boolean) => {
    const world = worldRef.current;
    for (const side of SIDES) {
      const tool = world.tools[side];
      if (attach) {
        tool.heldBy = side;
        tool.grabbedAt = performance.now();
        tool.leftHome = true;
      } else {
        tool.heldBy = null;
        tool.tip = { ...tool.home };
        for (const object of world.objects) {
          if (object.grabbedBy === side) {
            object.grabbedBy = null;
            object.position.y = 0.24;
          }
        }
      }
    }
  }, []);

  const swapTools = useCallback(() => {
    const world = worldRef.current;
    const left = world.tools.Left;
    const right = world.tools.Right;
    const leftKind = left.kind;
    left.kind = right.kind;
    right.kind = leftKind;
    left.heldBy = null;
    right.heldBy = null;
    left.tip = { ...left.home };
    right.tip = { ...right.home };
    for (const object of world.objects) object.grabbedBy = null;
  }, []);

  return { worldRef, snapshot, reset, swapTools, selectTool, toggleAttachTools };
}
