import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject, ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type {
  AnatomyLayerId,
  AnatomyOrganId,
  AnatomyInteractionPhase,
  CameraPreset,
  ClippingAxis,
  CoordinationView,
  QualityTier,
  WorkspaceModule,
} from '../../types';
import { ANATOMY_ORGANS } from '../../data/anatomy';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { AnatomyAtlas } from './AnatomyModel';
import type { AnatomySelection } from './AnatomyModel';
import { HandModel } from './HandModel';
import { OperatingRoom } from './OperatingRoom';
import { CoordinationPatient } from './CoordinationPatient';
import { AnaesthesiaSetup, SurgicalDrape, SurgicalInstruments } from './SurgicalField';
import { SurgicalOrganMonitor } from './SurgicalOrganMonitor';
import { getProcedureSnapshot } from '../../simulation/procedure';
import { getFieldState } from '../../simulation/fieldState';

const OR_TARGET: [number, number, number] = [0.0, 0.24, 0.05];
const BASE_FOV = 43;
const FOCUS_FOV = 31;

const OR_PRESET_VIEWS: Record<Exclude<CameraPreset, 'cinematic'>, { pos: [number, number, number]; target: [number, number, number] }> = {
  default: { pos: [1.6, 2.25, 3.35], target: OR_TARGET },
  closeup: { pos: [0.25, 1.35, 2.25], target: [-0.03, 0.36, 0] },
  detail: { pos: [-0.2, 1.15, 0.9], target: [-0.25, 0.34, 0] },
  top: { pos: [1.7, 3.2, 2.0], target: [0.05, 0.2, 0.1] },
};

const ANATOMY_PRESET_VIEWS: Record<Exclude<CameraPreset, 'cinematic'>, { pos: [number, number, number]; target: [number, number, number] }> = {
  default: { pos: [0, 1.65, 4.8], target: [0, 1.35, 0] },
  closeup: { pos: [0, 1.9, 2.35], target: [0, 1.85, 0] },
  detail: { pos: [0, 1.9, 2.35], target: [0, 1.85, 0] },
  top: { pos: [0, 4.6, 1.3], target: [0, 1.35, 0] },
};

/**
 * Warm, focused surgical key light that pools over the open field. This
 * replaces the flat, even "game" lighting with a real operating-theatre
 * falloff and casts soft shadows from the hands and instruments.
 */
function SurgicalFieldLight() {
  const lightRef = useRef<THREE.SpotLight>(null);
  const targetRef = useRef<THREE.Object3D>(null);

  useEffect(() => {
    if (lightRef.current && targetRef.current) {
      lightRef.current.target = targetRef.current;
      targetRef.current.updateMatrixWorld();
    }
  }, []);

  return (
    <>
      <object3D ref={targetRef} position={[-0.13, 0.5, 0]} />
      <spotLight
        ref={lightRef}
        position={[0.08, 3.05, -0.55]}
        angle={0.42}
        penumbra={0.82}
        intensity={16}
        distance={8}
        decay={1.7}
        color="#fff4e2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-near={0.6}
        shadow-camera-far={9}
      />
      {/* Cooler counter-fill from the far side keeps steel edges and glove
          folds from disappearing into the shadow side of the wound. */}
      <spotLight
        position={[-1.4, 2.4, 1.2]}
        angle={0.6}
        penumbra={1}
        intensity={5.5}
        distance={7}
        decay={1.9}
        color="#dbeafe"
      />
      {/* Warm bounce right over the field: brings out the wet sheen on blood,
          tissue and instrument tips without washing out the drapes. */}
      <pointLight
        position={[0.02, 1.05, 0.32]}
        intensity={2.4}
        distance={2.4}
        decay={2}
        color="#ffd9b8"
      />
      {/* Faint volumetric shaft under the lamp heads: adds depth, not haze. */}
      <mesh position={[0.08, 1.9, -0.55]} renderOrder={2}>
        <coneGeometry args={[0.7, 2.8, 32, 1, true]} />
        <meshBasicMaterial
          color="#fff1d8"
          transparent
          opacity={0.022}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  );
}

/** Cinematic bloom + vignette used on the high-quality tier. */
function CinematicEffects({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <Bloom
        intensity={0.8}
        luminanceThreshold={0.74}
        luminanceSmoothing={0.3}
        mipmapBlur
        radius={0.68}
        resolutionScale={0.5}
      />
      <Vignette offset={0.28} darkness={0.55} eskil={false} />
    </EffectComposer>
  );
}

/**
 * Safety net for weaker GPUs: sample the real frame rate after the first
 * shader-compile warm-up and drop the (expensive) cinematic pass if the scene
 * cannot hold a smooth frame rate. Visual quality degrades gracefully instead
 * of the whole demo stuttering on Demo Day.
 */
function PerfGuard({ onLowFps }: { onLowFps: () => void }) {
  const frames = useRef(0);
  const start = useRef(0);
  const done = useRef(false);

  useFrame(({ clock }) => {
    if (done.current) return;
    const t = clock.elapsedTime;
    if (start.current === 0) {
      start.current = t;
      return;
    }
    // Ignore the first 2s (asset upload + shader compilation).
    if (t - start.current < 2) return;
    frames.current += 1;
    const elapsed = t - start.current - 2;
    if (elapsed >= 3) {
      done.current = true;
      if (frames.current / elapsed < 26) onLowFps();
    }
  });

  return null;
}

/**
 * Software WebGL (SwiftShader / llvmpipe, e.g. headless CI or a VM without a
 * GPU) cannot afford the post-processing stack. Detect it once and fall back
 * to a lighter pipeline so the simulation never turns into a slideshow.
 */
function detectSoftwareRenderer(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(name);
  } catch {
    return false;
  }
}

function CameraRig({
  preset,
  module,
  isolatedOrgan,
  selectedOrgan,
  compareActive,
  manualDragging,
  worldRef,
}: {
  preset: CameraPreset;
  module: WorkspaceModule;
  isolatedOrgan: AnatomyOrganId | null;
  selectedOrgan: AnatomyOrganId | null;
  compareActive: boolean;
  manualDragging: boolean;
  worldRef: MutableRefObject<WorldState>;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const desiredPos = useRef(new THREE.Vector3(...OR_PRESET_VIEWS.default.pos));
  const desiredTarget = useRef(new THREE.Vector3(...OR_PRESET_VIEWS.default.target));
  const animating = useRef(false);
  const savedView = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    preset: CameraPreset;
  } | null>(null);
  const focusActiveRef = useRef(false);
  const focusGoal = useMemo(() => new THREE.Vector3(), []);
  const focusTarget = useMemo(() => new THREE.Vector3(), []);
  const lastErrorsRef = useRef(0);
  const shakeRef = useRef(0);

  useEffect(() => {
    if (module === 'coordination') {
      if (preset !== 'cinematic') {
        desiredPos.current.set(...OR_PRESET_VIEWS[preset].pos);
        desiredTarget.current.set(...OR_PRESET_VIEWS[preset].target);
        animating.current = true;
      }
      return;
    }

    if (compareActive) {
      desiredPos.current.set(0, 1.45, 3.3);
      desiredTarget.current.set(0, 1.25, 0);
      animating.current = true;
      return;
    }

    const focusId = isolatedOrgan ?? (preset === 'closeup' ? selectedOrgan : null);
    if (focusId && ANATOMY_ORGANS[focusId]) {
      const info = ANATOMY_ORGANS[focusId];
      const targetY = 1.15 + info.focusY * 0.92;
      desiredTarget.current.set(0, targetY, 0);
      desiredPos.current.set(0.35, targetY + 0.12, info.focusZoom);
      animating.current = true;
      return;
    }

    if (preset !== 'cinematic') {
      desiredPos.current.set(...ANATOMY_PRESET_VIEWS[preset].pos);
      desiredTarget.current.set(...ANATOMY_PRESET_VIEWS[preset].target);
      animating.current = true;
    }
  }, [preset, module, isolatedOrgan, selectedOrgan, compareActive]);

  // Dev-only camera introspection for the headless visual probes.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const key = '__surgicalCamera';
    (window as unknown as Record<string, unknown>)[key] = () => ({
      position: camera.position.toArray(),
      target: controlsRef.current?.target.toArray() ?? null,
      preset,
    });
    return () => {
      delete (window as unknown as Record<string, unknown>)[key];
    };
  }, [camera, preset]);

  useFrame(({ clock }, dt) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const perspective = camera as THREE.PerspectiveCamera;

    // A wrong tool triggers a short, subtle camera recoil; it settles quickly
    // and never fights the pupil's own orbit controls.
    const errorsNow = getProcedureSnapshot().errors;
    if (errorsNow > lastErrorsRef.current) shakeRef.current = 1;
    lastErrorsRef.current = errorsNow;
    shakeRef.current = Math.max(0, shakeRef.current - dt * 2.4);
    // A bleeding or bruised field adds a very small hand-held tremor, so the
    // patient's condition is felt through the camera as well as the monitor.
    const field = getFieldState();
    const tremor = field.bleed * 0.0022 + field.trauma * 0.0011;

    // Assisted in-cavity work: glide into a close-up of the wound, hold while
    // the instrument performs the action, then return to the previous view.
    if (module === 'coordination') {
      const focus = worldRef.current.actionFocus;
      if (focus?.active) {
        if (!focusActiveRef.current) {
          savedView.current = {
            pos: camera.position.clone(),
            target: controls.target.clone(),
            preset,
          };
          focusActiveRef.current = true;
        }
        // OrbitControls normally keeps the camera at least 1.1 m away; allow
        // the much closer surgical close-up while the assist is running.
        controls.minDistance = 0.24;
        focusTarget.set(...focus.target);
        focusGoal.set(...focus.position);
        // Gentle push-in as the action reaches its end.
        focusGoal.lerp(focusTarget, 0.06 * focus.progress);
        const k = 1 - Math.exp(-dt * 5.5);
        camera.position.lerp(focusGoal, k);
        controls.target.lerp(focusTarget, k);
        // Narrow the lens as well, so the working end and tissue fill the view
        // without pushing the camera into the hands.
        perspective.fov = THREE.MathUtils.lerp(perspective.fov, FOCUS_FOV, k);
        perspective.updateProjectionMatrix();
        // Keep the recoil inside the close-up too; without this the locked
        // action looked unnaturally steady after a wrong-tool error.
        const t = clock.elapsedTime;
        camera.position.x += Math.sin(t * 31) * 0.01 * shakeRef.current + Math.sin(t * 7) * tremor;
        camera.position.y += Math.cos(t * 37) * 0.008 * shakeRef.current + Math.cos(t * 6) * tremor * 0.6;
        controls.update();
        return;
      }
      if (focusActiveRef.current) {
        focusActiveRef.current = false;
        const saved = savedView.current;
        savedView.current = null;
        if (saved) {
          if (preset !== saved.preset && preset !== 'cinematic') {
            // The pupil chose another preset while the close-up was running.
            desiredPos.current.set(...OR_PRESET_VIEWS[preset].pos);
            desiredTarget.current.set(...OR_PRESET_VIEWS[preset].target);
          } else {
            desiredPos.current.copy(saved.pos);
            desiredTarget.current.copy(saved.target);
          }
          animating.current = true;
        }
      }
      // Keep the relaxed minimum distance until the camera is back out.
      if (
        controls.minDistance < 1.1 &&
        camera.position.distanceTo(controls.target) > 1.02
      ) {
        controls.minDistance = 1.1;
      }
      // Restore the normal lens after the close-up ends.
      if (!focusActiveRef.current && Math.abs(perspective.fov - BASE_FOV) > 0.02) {
        perspective.fov = THREE.MathUtils.lerp(
          perspective.fov,
          BASE_FOV,
          1 - Math.exp(-dt * 4.5),
        );
        if (Math.abs(perspective.fov - BASE_FOV) < 0.02) perspective.fov = BASE_FOV;
        perspective.updateProjectionMatrix();
      }
    }

    if (preset === 'cinematic' && !manualDragging) {
      const t = clock.getElapsedTime() * 0.24;
      const goal =
        module === 'coordination'
          ? new THREE.Vector3(0.05 + Math.sin(t) * 3.9, 2.55 + Math.sin(t * 0.7) * 0.3, 0.15 + Math.cos(t) * 4.2)
          : new THREE.Vector3(Math.sin(t) * 4.1, 1.85 + Math.sin(t * 0.6) * 0.35, Math.cos(t) * 4.3);
      const tgt = module === 'coordination' ? new THREE.Vector3(0.05, 0.45, 0.15) : new THREE.Vector3(0, 1.45, 0);
      camera.position.lerp(goal, 1 - Math.exp(-dt * 2.2));
      controls.target.lerp(tgt, 1 - Math.exp(-dt * 2.5));
      controls.update();
      return;
    }
    // Camera preset transitions always run, even when mouse hand control is
    // active; only an explicit orbit drag cancels them (via onStart).
    if (animating.current) {
      const k = 1 - Math.exp(-dt * 4.5);
      camera.position.lerp(desiredPos.current, k);
      controls.target.lerp(desiredTarget.current, k);
      controls.update();
      if (camera.position.distanceTo(desiredPos.current) < 0.04) {
        animating.current = false;
      }
    }

    // Handheld micro-sway so the static surgical camera still feels alive,
    // plus the error recoil above. Both offsets are tiny and re-applied each
    // frame after OrbitControls has updated its spherical position.
    if (module === 'coordination' && !manualDragging && !animating.current) {
      const t = clock.elapsedTime;
      const swayX = Math.sin(t * 0.6) * 0.0048 + Math.sin(t * 1.73) * 0.0016;
      const swayY = Math.cos(t * 0.51) * 0.0032;
      const shake = shakeRef.current;
      camera.position.x += swayX + Math.sin(t * 37) * 0.012 * shake;
      camera.position.y += swayY + Math.cos(t * 41) * 0.01 * shake;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={module === 'coordination' ? OR_TARGET : [0, 1.35, 0]}
      enablePan={module !== 'coordination'}
      enabled={!manualDragging}
      onStart={() => {
        animating.current = false;
      }}
      minDistance={module === 'coordination' ? 1.1 : 0.9}
      maxDistance={module === 'coordination' ? 8.5 : 12}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI / 2.02}
      enableDamping
      dampingFactor={0.08}
    />
  );
}

function supportsWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

function Canvas2DFallback({ worldRef }: { worldRef: MutableRefObject<WorldState> }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const render = () => {
      raf = requestAnimationFrame(render);
      const canvas = ref.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = (canvas.width = canvas.clientWidth);
      const h = (canvas.height = canvas.clientHeight);
      ctx.fillStyle = '#050b18';
      ctx.fillRect(0, 0, w, h);

      const toX = (x: number) => w / 2 + (x / 3.2) * (w * 0.42);
      const toY = (z: number) => h / 2 + (z / 2.2) * (h * 0.38);
      const world = worldRef.current;

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.strokeRect(toX(-2.3), toY(-1.55), toX(2.3) - toX(-2.3), toY(1.55) - toY(-1.55));

      for (const obj of world.objects) {
        ctx.beginPath();
        ctx.arc(toX(obj.target.x), toY(obj.target.z), 18, 0, Math.PI * 2);
        ctx.strokeStyle = obj.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(toX(obj.position.x), toY(obj.position.z), 11, 0, Math.PI * 2);
        ctx.fillStyle = obj.color;
        ctx.fill();
      }

      for (const side of ['Left', 'Right'] as const) {
        const hand = world.hands[side];
        if (!hand.present && !hand.trackingLost) continue;
        ctx.beginPath();
        ctx.arc(toX(hand.position.x), toY(hand.position.z), 14, 0, Math.PI * 2);
        ctx.fillStyle = side === 'Left' ? '#38bdf8' : '#a78bfa';
        ctx.globalAlpha = hand.trackingLost ? 0.35 : 0.85;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [worldRef]);

  return (
    <div className="relative h-full w-full">
      <canvas ref={ref} className="h-full w-full" />
      <div className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs text-amber-100 backdrop-blur">
        WebGL mavjud emas — 2D zaxira ko‘rinishi ishlamoqda
      </div>
    </div>
  );
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface SurgicalSceneProps {
  worldRef: MutableRefObject<WorldState>;
  module: WorkspaceModule;
  preset?: CameraPreset;
  quality?: QualityTier;
  manualDragging?: boolean;
  visibleLayers: Record<AnatomyLayerId, boolean>;
  selectedOrgan: AnatomyOrganId | null;
  isolatedOrgan: AnatomyOrganId | null;
  inspectingOrgan: AnatomyOrganId | null;
  compareOrgans: [AnatomyOrganId, AnatomyOrganId] | null;
  externalOpacity: number;
  muscleOpacity: number;
  clipAxis: ClippingAxis;
  clipOffset: number;
  animatePhysiology: boolean;
  gestureControlEnabled: boolean;
  organPhase?: AnatomyInteractionPhase;
  onSelectAnatomy: (selection: AnatomySelection) => void;
  coordinationView?: CoordinationView;
  coordinationOrgan?: AnatomyOrganId | null;
  coordinationOrganRotation?: number;
  coordinationOrganZoom?: number;
  onSelectCoordinationOrgan?: (organId: AnatomyOrganId) => void;
}

export function SurgicalScene({
  worldRef,
  module,
  preset = 'default',
  quality = 'high',
  manualDragging = false,
  visibleLayers,
  selectedOrgan,
  isolatedOrgan,
  inspectingOrgan,
  compareOrgans,
  externalOpacity,
  muscleOpacity,
  clipAxis,
  clipOffset,
  animatePhysiology,
  gestureControlEnabled,
  organPhase = 'anatomical',
  onSelectAnatomy,
  coordinationView = 'external',
  coordinationOrgan = null,
  coordinationOrganRotation = 0,
  coordinationOrganZoom = 1,
  onSelectCoordinationOrgan,
}: SurgicalSceneProps) {
  const webglReady = useMemo(() => supportsWebGL(), []);
  const softwareRenderer = useMemo(() => detectSoftwareRenderer(), []);
  const forceCinematic = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('fx') === '1',
    [],
  );
  const [cinematicDropped, setCinematicDropped] = useState(false);
  const fallback = <Canvas2DFallback worldRef={worldRef} />;

  if (!webglReady) return fallback;

  const isHigh = quality === 'high';
  const cinematic = isHigh && !cinematicDropped && (forceCinematic || !softwareRenderer);

  return (
    <SceneBoundary fallback={fallback}>
      <Canvas
        shadows="soft"
        dpr={softwareRenderer ? [0.75, 1] : isHigh ? [1, 1.55] : [1, 1.15]}
        camera={{ position: [0, 1.65, 4.8], fov: BASE_FOV, near: 0.1, far: 60 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor('#050b18');
          gl.localClippingEnabled = true;
        }}
      >
        <fog attach="fog" args={['#050b18', 11, 28]} />
        <ambientLight intensity={0.62} color="#d4e6f9" />
        <hemisphereLight args={['#c8ebff', '#091526', 0.72]} />
        <directionalLight
          position={[4, 7, 5]}
          intensity={2.25}
          color="#f0f8ff"
          castShadow
          shadow-mapSize={isHigh && !softwareRenderer ? [2048, 2048] : [512, 512]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-4.5, 4.2, -3]} intensity={0.95} color="#38bdf8" />
        <pointLight position={[-4.5, 3, 2]} intensity={16} distance={12} color="#2a8dd8" />
        <pointLight position={[4.5, 2.7, -1]} intensity={12} distance={11} color="#818cf8" />

        <Suspense fallback={null}>
          {/* Real CC0 HDRI (Poly Haven, "studio_small_08") drives physically
              correct reflections on skin, steel and glass. Kept at a modest
              intensity so the dark operating-theatre mood is preserved. */}
          <Environment
            files="/models/env/studio_small_08_1k.hdr"
            environmentIntensity={isHigh ? 0.55 : 0.4}
            background={false}
          />
          <OperatingRoom variant={module === 'coordination' ? 'coordination' : 'anatomy'} />
          {module === 'coordination' ? (
            <>
              <CoordinationPatient
                view={coordinationView}
                selectedOrgan={coordinationOrgan}
                organRotation={coordinationOrganRotation}
                organZoom={coordinationOrganZoom}
                onSelectOrgan={onSelectCoordinationOrgan}
              />
              <SurgicalDrape visible={coordinationView === 'external'} />
              <AnaesthesiaSetup />
              <SurgicalFieldLight />
              {/* Pose the hands before the instruments: their per-frame callbacks
                  run in mount order, and the instruments read the hands' pinch
                  point to seat the tool. This removes the one-frame grip lag. */}
              <HandModel side="Left" worldRef={worldRef} />
              <HandModel side="Right" worldRef={worldRef} />
              <SurgicalInstruments worldRef={worldRef} />
              <SurgicalOrganMonitor />
            </>
          ) : (
            <>
              <AnatomyAtlas
                visibleLayers={visibleLayers}
                selectedOrgan={selectedOrgan}
                isolatedOrgan={isolatedOrgan}
                inspectingOrgan={inspectingOrgan}
                compareOrgans={compareOrgans}
                externalOpacity={externalOpacity}
                muscleOpacity={muscleOpacity}
                clipAxis={clipAxis}
                clipOffset={clipOffset}
                animatePhysiology={animatePhysiology}
                worldRef={worldRef}
                gestureControlEnabled={gestureControlEnabled}
                organPhase={organPhase}
                onSelect={onSelectAnatomy}
              />
              <HandModel side="Left" worldRef={worldRef} />
              <HandModel side="Right" worldRef={worldRef} />
            </>
          )}

          {isHigh && !softwareRenderer && (
            <ContactShadows
              position={[0, module === 'coordination' ? -0.905 : -0.9, 0]}
              opacity={module === 'coordination' ? 0.5 : 0.42}
              scale={module === 'coordination' ? 13 : 9}
              blur={2.6}
              far={module === 'coordination' ? 2.2 : 3}
              resolution={512}
              color="#02060f"
            />
          )}
        </Suspense>

        <CameraRig
          preset={preset}
          module={module}
          isolatedOrgan={isolatedOrgan}
          selectedOrgan={selectedOrgan}
          compareActive={!!compareOrgans}
          manualDragging={manualDragging}
          worldRef={worldRef}
        />

        {cinematic && <PerfGuard onLowFps={() => setCinematicDropped(true)} />}
        {cinematic && <CinematicEffects enabled={cinematic} />}
      </Canvas>
    </SceneBoundary>
  );
}
