import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { HandSide } from '../../types';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { clamp, lerp } from '../../utils/math';
import { playCue, type AudioCue } from '../../utils/audio';
import { getMedicalFabricTexture, getBrushedMetalTexture } from '../../utils/textures';
import {
  SURGICAL_INSTRUMENTS,
  SURGICAL_TABLE,
  type SurgicalInstrumentId,
} from '../../data/surgicalInstruments';
import {
  SURGICAL_PHASES,
  getPhaseFraction,
  getProcedureSnapshot,
  resetProcedure,
  subscribeProcedureReset,
  updateProcedure,
  useProcedureSnapshot,
} from '../../simulation/procedure';
import { getClinicalCase } from '../../data/clinicalCases';
import {
  getFieldState,
  setFieldState,
  type SurgicalFieldState,
} from '../../simulation/fieldState';

const FIELD = { x: -0.13, z: 0, radius: 0.4 };

/**
 * The sterile fenestration is the visible rectangular "4 burchak" opening in
 * the drape. Its four towel-clamped corners define where the operation takes
 * place, so the assisted action triggers anywhere inside/near this rectangle.
 */
const FIELD_OPENING = {
  minX: -0.315,
  maxX: 0.075,
  minZ: -0.178,
  maxZ: 0.178,
  centerX: -0.12,
  centerZ: 0,
  halfW: 0.195,
  halfD: 0.178,
};

/** Forgiving hand zone around the four drape corners. */
const FIELD_TRIGGER = {
  minX: FIELD_OPENING.minX - 0.08,
  maxX: FIELD_OPENING.maxX + 0.08,
  minZ: FIELD_OPENING.minZ - 0.09,
  maxZ: FIELD_OPENING.maxZ + 0.09,
  minY: 0.36,
  maxY: 0.92,
};

/**
 * Open abdominal cavity. The patient's skin surface sits at y≈0.431 under the
 * sterile drape, so the cavity floor is kept just above it while the rim rises
 * to drape level. This gives a real recess that instruments can enter without
 * the body mesh hiding the interior.
 */
const CAVITY = {
  x: FIELD.x,
  z: FIELD.z,
  /** Opening half-axes (long axis runs along the patient's body / world X). */
  rx: 0.12,
  rz: 0.087,
  rimY: 0.4805,
  floorY: 0.4445,
};

/**
 * Slightly larger than the visible opening so pupils do not have to hit the
 * exact centre. A working end is "in the belly" when it is inside this shallow
 * elliptical volume below the rim.
 */
const CAVITY_WORK = {
  rx: 0.155,
  rz: 0.113,
  yMin: 0.3,
  yMax: 0.55,
};

/**
 * Pickup is intentionally forgiving: pupils only need to bring a hand close in
 * screen space. Depth is weighted lightly because a single webcam cannot
 * measure it as reliably as left/right and up/down.
 */
const GRAB_RADIUS = 0.55;
/** Distance at which an instrument starts to glow and lift off the tray. */
const HOVER_RADIUS = 0.95;
/** Instruments may follow the hand down into the cavity instead of hovering. */
const INSTRUMENT_MIN_Y = 0.448;

/**
 * Assisted in-cavity action: once a held tool is presented at the wound, the
 * field steadies it for a moment, performs the action automatically and shows
 * it in a camera close-up. This removes the effect of a trembling hand.
 */
const ASSIST = {
  /** How long the working end must stay at the wound before the tool locks. */
  armSeconds: 1.15,
  /** Automatic action time for the instrument that belongs to this phase. */
  workSeconds: 5.4,
  /** Shorter demonstration for free-practice / wrong tools. */
  freeSeconds: 3.8,
  /** How long the close-up remains after the action has finished. */
  lingerMs: 1100,
};

/** Close-up camera pose used while an assisted action plays. */
const ACTION_CAMERA_POSITION: [number, number, number] = [-0.24, 0.72, 0.24];
const ACTION_CAMERA_TARGET: [number, number, number] = [
  CAVITY.x,
  CAVITY.rimY - 0.005,
  CAVITY.z,
];

interface AssistedAction {
  side: HandSide;
  index: number;
  correct: boolean;
  action: string;
  /** performance.now() when the lock started. */
  start: number;
  duration: number;
  startProgress: number;
  basePosition: THREE.Vector3;
  baseQuaternion: THREE.Quaternion;
  /** How far the tool advances into the wound while the action plays. */
  insert: number;
}


/** In-cavity activity label for free practice with any instrument. */
const TOOL_ACTIONS: Record<SurgicalInstrumentId, string> = {
  scalpel: 'kesma hosil qilinmoqda',
  forceps: 'to‘qima ushlanmoqda',
  scissors: 'to‘qima ajratilmoqda',
  hemostat: 'qon tomiri qisilmoqda',
  needle_holder: 'tikuv qo‘yilmoqda',
  retractor: 'yara chetlari tortilmoqda',
  gauze: 'maydon tozalanmoqda',
};

/** Which procedural sound plays when each instrument starts its action. */
const INSTRUMENT_CUE: Record<SurgicalInstrumentId, AudioCue> = {
  scalpel: 'scalpel',
  forceps: 'clamp',
  scissors: 'scissors',
  hemostat: 'clamp',
  needle_holder: 'suture',
  retractor: 'gauze',
  gauze: 'gauze',
};

/** Is a working tip (blade, jaw, pad) inside the open abdominal cavity? */
function isInCavity(point: { x: number; y: number; z: number }) {
  if (point.y > CAVITY_WORK.yMax || point.y < CAVITY_WORK.yMin) return false;
  const nx = (point.x - CAVITY.x) / CAVITY_WORK.rx;
  const nz = (point.z - CAVITY.z) / CAVITY_WORK.rz;
  return nx * nx + nz * nz <= 1;
}

/**
 * Is a held tool presented at the four-corner surgical field? The pupil only
 * needs to bring the pinched hand over (or just around) the open rectangular
 * fenestration. We intentionally ignore the tool's exact depth: the locked
 * action inserts the working end into the cavity for them.
 */
function isPresentedAtWound(anchor: { x: number; y: number; z: number }) {
  return (
    anchor.x >= FIELD_TRIGGER.minX &&
    anchor.x <= FIELD_TRIGGER.maxX &&
    anchor.z >= FIELD_TRIGGER.minZ &&
    anchor.z <= FIELD_TRIGGER.maxZ &&
    anchor.y >= FIELD_TRIGGER.minY &&
    anchor.y <= FIELD_TRIGGER.maxY
  );
}

/**
 * The working end must actually reach the recessed field, but a centimetre of
 * tolerance around the rim keeps webcam depth error from blocking the lesson.
 */
function isAtWoundTarget(point: { x: number; y: number; z: number }) {
  if (point.y < CAVITY.floorY - 0.045 || point.y > CAVITY.rimY + 0.05) return false;
  const nx = (point.x - CAVITY.x) / CAVITY_WORK.rx;
  const nz = (point.z - CAVITY.z) / CAVITY_WORK.rz;
  return nx * nx + nz * nz <= 1;
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = clamp((value - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Reused per-frame result for the tool-specific automatic action motion. */
const ACTION_MOTION = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 };

/**
 * Tool-specific working motion for the assisted action. Offsets are in the
 * instrument's local grip frame (millimetres/centimetres), so they read the
 * same regardless of how the hand happens to be rotated.
 */
function sampleActionMotion(tool: SurgicalInstrumentId, t: number) {
  const m = ACTION_MOTION;
  m.px = 0;
  m.py = 0;
  m.pz = 0;
  m.rx = 0;
  m.ry = 0;
  m.rz = 0;
  switch (tool) {
    case 'scalpel': {
      // Two controlled cutting strokes with a small lift between them.
      const s = (t * 2) % 1;
      const stroke = Math.sin(s * Math.PI);
      m.px = (s * 2 - 1) * 0.022;
      m.py = -stroke * 0.011 - smoothstep(0, 0.35, t) * 0.006;
      m.pz = Math.sin(t * Math.PI * 2) * 0.003;
      m.rz = -stroke * 0.08;
      break;
    }
    case 'scissors': {
      // Advance in three bites; each bite opens, closes and repositions.
      const bite = (t * 3) % 1;
      const advance = smoothstep(0, 0.78, t);
      m.py = -advance * 0.022;
      m.px = Math.sin(t * Math.PI * 6) * 0.004 + advance * 0.006;
      m.rz = Math.sin(bite * Math.PI * 2) * 0.18;
      m.ry = Math.sin(t * Math.PI * 3) * 0.06;
      break;
    }
    case 'forceps': {
      // Grasp a fold, lift it clear, hold, then place it back.
      const grasp = smoothstep(0, 0.16, t);
      const lift = smoothstep(0.18, 0.48, t) * (1 - smoothstep(0.78, 1, t));
      m.py = -grasp * 0.009 + lift * 0.022;
      m.rz = Math.sin(Math.PI * Math.min(1, t * 0.92)) * 0.16;
      m.ry = lift * 0.18;
      break;
    }
    case 'hemostat': {
      // Approach the vessel, clamp, hold, release and withdraw.
      const approach = smoothstep(0, 0.2, t);
      const clamp = smoothstep(0.22, 0.38, t) * (1 - smoothstep(0.82, 1, t));
      const pulses = Math.sin(t * Math.PI * 8) * 0.5 + 0.5;
      m.py = -approach * 0.012;
      m.rz = clamp * 0.22 + pulses * 0.02;
      m.rx = clamp * 0.05;
      break;
    }
    case 'retractor': {
      // Set the hook, pull steadily, hold, then ease back.
      const pull = smoothstep(0.12, 0.52, t) * (1 - smoothstep(0.84, 1, t));
      m.px = -pull * 0.024;
      m.py = pull * 0.014;
      m.pz = -pull * 0.008;
      m.rz = -pull * 0.18;
      m.ry = Math.sin(t * Math.PI * 2) * 0.03;
      break;
    }
    case 'needle_holder': {
      // Six separate bites: enter one lip, curve through the tissue, emerge,
      // then reposition for the next stitch. The 3D needle and knots follow
      // the same count, so the holder and the wound stay in sync.
      const stitch = Math.floor(clamp(t, 0, 0.999) * 6);
      const pass = (t * 6) % 1;
      const arc = Math.sin(pass * Math.PI);
      m.px = -0.018 + stitch * 0.0072 + pass * 0.005;
      m.py = -arc * 0.013 + (pass > 0.7 ? (pass - 0.7) * 0.012 : 0);
      m.pz = -0.011 + pass * 0.022;
      m.rx = arc * 0.55;
      m.ry = Math.sin(pass * Math.PI * 2) * 0.1;
      m.rz = Math.sin(pass * Math.PI * 2) * 0.12;
      break;
    }
    case 'gauze': {
      // Two and a half widening circular wipes over the operative bed.
      const angle = t * Math.PI * 5;
      const radius = 0.009 + Math.sin(t * Math.PI) * 0.009;
      m.px = Math.cos(angle) * radius;
      m.pz = Math.sin(angle) * radius;
      m.py = -0.003 - Math.sin(t * Math.PI * 2) * 0.005;
      m.ry = Math.sin(t * Math.PI * 4) * 0.05;
      break;
    }
  }
  return m;
}

/** 0..1 progress of a named guided step (shared with monitor/UI overlays). */
function stepFraction(phaseId: string): number {
  return getPhaseFraction(phaseId);
}

/** Outcomes applied once a correctly aimed assisted action finishes. */
function applyPhaseOutcome(phaseId: string | undefined, field: SurgicalFieldState) {
  switch (phaseId) {
    case 'incision':
      field.bleed = Math.max(field.bleed, 0.34);
      field.trauma = Math.min(1, field.trauma + 0.04);
      field.cleanliness = Math.min(field.cleanliness, 0.45);
      break;
    case 'expose':
    case 'identify':
      field.exposure = Math.max(field.exposure, 0.78);
      field.trauma = Math.min(1, field.trauma + 0.04);
      break;
    case 'dissect':
      field.bleed = Math.max(field.bleed, 0.5);
      field.exposure = Math.max(field.exposure, 0.86);
      field.trauma = Math.min(1, field.trauma + 0.08);
      break;
    case 'hemostasis':
      field.bleed = 0.04;
      break;
    case 'clean':
      field.cleanliness = Math.max(field.cleanliness, 0.92);
      field.bleed *= 0.6;
      break;
    case 'closure':
      field.exposure = Math.max(0.08, field.exposure * 0.25);
      field.cleanliness = Math.max(field.cleanliness, 0.82);
      break;
  }
  Object.assign(field, setFieldState(field));
}

/** Case-specific point on the cavity floor where the disease is handled. */
function getCaseFocus(caseId: string) {
  const position = getClinicalCase(caseId)?.pathology.position;
  if (!position) return { x: 0.055, z: -0.03 };
  return {
    x: clamp(position[0], -CAVITY.rx * 0.6, CAVITY.rx * 0.6),
    z: clamp(position[2], -CAVITY.rz * 0.6, CAVITY.rz * 0.6),
  };
}

/**
 * Live wound condition while a correct step is being performed. The final
 * values are also applied once the step completes; this per-frame version is
 * what makes bleeding rise during the cut and fall while the vessel is clamped.
 */
function updateFieldFromAction(phaseId: string | undefined, fraction: number) {
  const field = { ...getFieldState() };
  const t = clamp(fraction, 0, 1);
  switch (phaseId) {
    case 'incision':
      field.bleed = Math.max(field.bleed, 0.34 * smoothstep(0.12, 0.9, t));
      field.cleanliness = Math.min(field.cleanliness, 1 - 0.55 * t);
      field.trauma = Math.max(field.trauma, 0.04 * t);
      break;
    case 'expose':
    case 'identify':
      field.exposure = Math.max(field.exposure, 0.78 * t);
      field.trauma = Math.max(field.trauma, 0.04 * t);
      break;
    case 'dissect':
      field.bleed = Math.max(field.bleed, 0.5 * smoothstep(0.18, 0.92, t));
      field.exposure = Math.max(field.exposure, 0.86 * t);
      field.trauma = Math.max(field.trauma, 0.08 * t);
      break;
    case 'hemostasis':
      field.bleed = lerp(field.bleed, 0.04, t * 0.3);
      break;
    case 'clean':
      field.cleanliness = Math.max(field.cleanliness, 0.45 + 0.5 * t);
      field.bleed = Math.max(0.02, field.bleed * (1 - t * 0.06));
      break;
    case 'closure':
      field.exposure = Math.min(field.exposure, 0.86 * (1 - t) + 0.08);
      break;
  }
  setFieldState(field);
}

/** Rough or wrong handling has a visible, persistent cost inside the field. */
function registerTissueError() {
  const field = getFieldState();
  setFieldState({
    bleed: clamp(field.bleed + 0.12, 0, 1),
    trauma: clamp(field.trauma + 0.16, 0, 1),
    cleanliness: clamp(field.cleanliness - 0.2, 0, 1),
  });
}

/** Forgiving 3D reach where camera depth error matters less than left/right. */
function instrumentReach(
  point: { x: number; y: number; z: number },
  home: [number, number, number],
) {
  const dx = point.x - home[0];
  const dy = point.y - (home[1] + 0.05);
  const dz = (point.z - home[2]) * 0.72;
  return Math.hypot(dx, dy, dz);
}

const DRAPE_COLOR = '#2f7f8f';
const DRAPE_DARK = '#256a78';

function Tube({
  points,
  color,
  radius = 0.006,
  segments = 32,
}: {
  points: [number, number, number][];
  color: string;
  radius?: number;
  segments?: number;
}) {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, segments, radius, 8, false);
  }, [points, radius, segments]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial color={color} roughness={0.52} metalness={0.02} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Sterile drape, surgical field and anaesthesia accessories            */
/* ------------------------------------------------------------------ */

function CompletedDressing() {
  const procedure = useProcedureSnapshot();
  if (!procedure.completed) return null;
  return (
    <group position={[-0.13, 0.487, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.008, 0.14]} />
        <meshStandardMaterial color="#eef3f3" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.004, 0]}>
        <boxGeometry args={[0.19, 0.005, 0.1]} />
        <meshStandardMaterial color="#dbe5e6" roughness={0.97} />
      </mesh>
      {[-0.13, 0.13].map((x) => (
        <mesh key={`tape-${x}`} position={[x, 0.003, 0]}>
          <boxGeometry args={[0.05, 0.003, 0.15]} />
          <meshStandardMaterial color="#f5f0e6" roughness={0.9} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Discreet open abdominal cavity. It starts as a closed skin island with an
 * incision line, opens as the scalpel phase progresses, and then reacts to the
 * rest of the operation: tissue lifts for the forceps, the wound widens for the
 * retractor, the bleeding point is controlled by the hemostat and sutures
 * appear during closure. Everything is deliberately low-detail and muted so it
 * stays educational rather than graphic.
 */
function AbdominalCavity() {
  const procedure = useProcedureSnapshot();
  const caseFocus = getCaseFocus(procedure.caseId);
  const openRef = useRef<THREE.Group>(null);
  const screenRef = useRef<THREE.Group>(null);
  const layerRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lipRefs = useRef<Array<THREE.Mesh | null>>([]);
  const liftRef = useRef<THREE.Group>(null);
  const lobeARef = useRef<THREE.Mesh>(null);
  const lobeBRef = useRef<THREE.Mesh>(null);
  const bleedRef = useRef<THREE.Mesh>(null);
  const clampRef = useRef<THREE.Group>(null);
  const traumaRef = useRef<THREE.Mesh>(null);
  const needleRef = useRef<THREE.Group>(null);
  const sutureRefs = useRef<Array<THREE.Mesh | null>>([]);
  const knotRefs = useRef<Array<THREE.Mesh | null>>([]);

  const screenMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#c9927d',
        roughness: 0.62,
        metalness: 0.01,
        clearcoat: 0.08,
        clearcoatRoughness: 0.62,
        sheen: 0.4,
        sheenColor: new THREE.Color('#ffe1d4'),
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  const rimMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#c88b7d', roughness: 0.82 }),
    [],
  );
  const fatMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#dfbe98',
        roughness: 0.9,
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  const fasciaMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d9c2a8',
        roughness: 0.86,
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  const muscleMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#a9554f',
        roughness: 0.88,
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  const peritoneumMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d49a8e',
        roughness: 0.72,
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  const lipMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#c78d79',
        roughness: 0.58,
        clearcoat: 0.16,
        sheen: 0.3,
        sheenColor: new THREE.Color('#ffd8c8'),
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  const wallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#5d2b2d',
        roughness: 0.94,
        emissive: '#250a0e',
        emissiveIntensity: 0.42,
        side: THREE.DoubleSide,
      }),
    [],
  );
  const floorMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9a5c54',
        roughness: 0.88,
        metalness: 0.01,
        clearcoat: 0.12,
        clearcoatRoughness: 0.7,
        emissive: '#331315',
        emissiveIntensity: 0.3,
      }),
    [],
  );
  const tissueMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#b97c71',
        roughness: 0.86,
        clearcoat: 0.22,
        clearcoatRoughness: 0.65,
        sheen: 0.3,
        sheenColor: new THREE.Color('#ffd8cc'),
        emissive: '#2a1112',
        emissiveIntensity: 0.22,
      }),
    [],
  );
  const threadMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#a5b4fc', roughness: 0.46, metalness: 0.12 }),
    [],
  );
  const vesselMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#a4453f',
        roughness: 0.7,
        emissive: '#2a0908',
        emissiveIntensity: 0.3,
      }),
    [],
  );
  const steelMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#dbe7ea', metalness: 0.9, roughness: 0.2 }),
    [],
  );
  const traumaMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#4b1b1c',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );
  const bleedMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#8f3d39',
        roughness: 0.6,
        emissive: '#3b0d0c',
        emissiveIntensity: 0.35,
      }),
    [],
  );
  const floorBaseColor = useMemo(() => new THREE.Color('#9a5c54'), []);
  const floorCleanColor = useMemo(() => new THREE.Color('#c39b92'), []);

  useEffect(
    () => () => {
      for (const material of [
        screenMat,
        rimMat,
        fatMat,
        fasciaMat,
        muscleMat,
        peritoneumMat,
        lipMat,
        wallMat,
        floorMat,
        tissueMat,
        threadMat,
        vesselMat,
        steelMat,
        traumaMat,
        bleedMat,
      ]) {
        material.dispose();
      }
    },
    [
      screenMat,
      rimMat,
      fatMat,
      fasciaMat,
      muscleMat,
      peritoneumMat,
      lipMat,
      wallMat,
      floorMat,
      tissueMat,
      threadMat,
      vesselMat,
      steelMat,
      traumaMat,
      bleedMat,
    ],
  );

  useFrame((_, dt) => {
    const current = getProcedureSnapshot();
    const incise = stepFraction('incision');
    const expose = stepFraction('expose');
    const dissect = stepFraction('dissect');
    const identify = stepFraction('identify');
    const hemostasis = stepFraction('hemostasis');
    const closure = stepFraction('closure');
    const field = getFieldState();
    const k = 1 - Math.exp(-dt / 0.1);

    // Skin -> fat -> fascia -> muscle -> peritoneum. Each plane opens on its own
    // step; the whole recess widens only while the retractor is working and
    // comes back together as the stitches tighten.
    const opening = smoothstep(0.12, 0.86, incise) * (0.46 + 0.54 * expose);
    const spread = (1 + expose * 0.26) * (1 - closure * 0.86);
    if (openRef.current) {
      openRef.current.scale.x = lerp(openRef.current.scale.x, 1 + expose * 0.12, k);
      openRef.current.scale.z = lerp(openRef.current.scale.z, spread, k);
    }

    if (screenRef.current) {
      screenRef.current.scale.y = lerp(
        screenRef.current.scale.y,
        CAVITY.rz * Math.max(0.018, 1 - opening * 0.985),
        k,
      );
      screenRef.current.position.y = lerp(screenRef.current.position.y, CAVITY.rimY + 0.004, k);
      screenRef.current.visible = opening < 0.998;
    }
    screenMat.opacity = lerp(screenMat.opacity, 1 - opening * 0.96, k);

    const cuts = [
      smoothstep(0.22, 0.68, incise),
      Math.max(smoothstep(0.48, 0.92, incise), dissect * 0.5),
      Math.max(smoothstep(0.7, 1, incise), expose * 0.85),
      Math.max(smoothstep(0.25, 1, dissect), expose * 0.3),
    ];
    const layerMats = [fatMat, fasciaMat, muscleMat, peritoneumMat];
    for (let i = 0; i < layerRefs.current.length; i++) {
      const layer = layerRefs.current[i];
      if (!layer) continue;
      const cut = cuts[i] ?? 0;
      const s = Math.max(0.035, 1 - cut * (0.88 + i * 0.03));
      layer.scale.x = CAVITY.rx * (1 - i * 0.045) * s;
      layer.scale.y = CAVITY.rz * (1 - i * 0.05) * s;
      layerMats[i].opacity = lerp(layerMats[i].opacity, 0.45 + cut * 0.5, k);
    }

    // The two wound lips ride outward with the retractor and meet again as the
    // final stitch tightens.
    for (let i = 0; i < lipRefs.current.length; i++) {
      const lip = lipRefs.current[i];
      if (!lip) continue;
      const side = i === 0 ? -1 : 1;
      lip.position.z = CAVITY.z + side * CAVITY.rz * (0.52 + opening * 0.38) * spread;
      lip.position.y = CAVITY.rimY + 0.002 - closure * 0.002;
      lip.scale.z = CAVITY.rz * (0.16 + opening * 0.06) * Math.max(0.25, spread);
      lipMat.opacity = lerp(lipMat.opacity, 0.55 + opening * 0.45, k);
    }

    if (liftRef.current) {
      const lift = Math.max(identify, dissect * 0.7);
      liftRef.current.position.y = lerp(
        liftRef.current.position.y,
        CAVITY.floorY + 0.006 + identify * 0.014 + lift * 0.006,
        k,
      );
      liftRef.current.scale.x = lerp(liftRef.current.scale.x, 1 + lift * 0.16, k);
      liftRef.current.scale.z = lerp(liftRef.current.scale.z, 1 + lift * 0.1, k);
    }
    if (lobeARef.current) {
      lobeARef.current.position.z = lerp(
        lobeARef.current.position.z,
        CAVITY.z - 0.016 - dissect * 0.018,
        k,
      );
    }
    if (lobeBRef.current) {
      lobeBRef.current.position.z = lerp(
        lobeBRef.current.position.z,
        CAVITY.z + 0.016 + dissect * 0.018,
        k,
      );
    }

    // Bleeding follows the shared field state, so a wrong instrument can make
    // it worse and the clamp/gauze genuinely improve it.
    const bleed = field.bleed * (current.completed ? 0 : 1) * clamp(1 - closure * 1.25, 0, 1);
    if (bleedRef.current) {
      bleedRef.current.scale.setScalar(Math.max(0.02, bleed));
      bleedRef.current.visible = bleed > 0.03;
    }
    if (clampRef.current) {
      const showing = hemostasis > 0.02 && hemostasis < 0.995 && !current.completed;
      clampRef.current.visible = showing;
      clampRef.current.scale.x = lerp(clampRef.current.scale.x, 1 - hemostasis * 0.35, k);
    }
    if (traumaRef.current) {
      traumaRef.current.visible = field.trauma > 0.03;
      traumaRef.current.position.x = lerp(
        traumaRef.current.position.x,
        caseFocus.x * 0.35,
        k,
      );
      traumaRef.current.position.z = lerp(
        traumaRef.current.position.z,
        caseFocus.z * 0.35,
        k,
      );
      traumaMat.opacity = lerp(traumaMat.opacity, field.trauma * 0.32, k);
      traumaRef.current.scale.set(
        Math.max(0.01, CAVITY.rx * 0.5 * (0.4 + field.trauma)),
        Math.max(0.01, CAVITY.rz * 0.4 * (0.4 + field.trauma)),
        1,
      );
    }

    // A curved needle travels through one bite at a time while the holder
    // closes. Each stitch then tightens and gets a small knot.
    if (needleRef.current) {
      const active = closure > 0.015 && closure < 0.995 && !current.completed;
      needleRef.current.visible = active;
      if (active) {
        const pass = (closure * 6) % 1;
        needleRef.current.position.set(
          -CAVITY.rx * 0.72 + closure * CAVITY.rx * 1.44,
          CAVITY.rimY + 0.009 + Math.sin(pass * Math.PI) * 0.012,
          -CAVITY.rz * 0.42 + pass * CAVITY.rz * 0.84,
        );
        needleRef.current.rotation.z = Math.sin(pass * Math.PI) * 0.7 - 0.2;
      }
    }

    for (let i = 0; i < sutureRefs.current.length; i++) {
      const stitch = sutureRefs.current[i];
      const knot = knotRefs.current[i];
      if (!stitch) continue;
      const appear = clamp(closure * sutureRefs.current.length - i, 0, 1);
      stitch.visible = appear > 0.02;
      stitch.scale.z = lerp(stitch.scale.z, Math.max(0.02, appear), k);
      if (knot) {
        knot.visible = appear > 0.72;
        knot.scale.setScalar(Math.max(0.02, appear));
      }
    }

    // Final wipe visibly cleans the tissue bed and removes the raw sheen.
    floorMat.color.copy(floorBaseColor).lerp(floorCleanColor, field.cleanliness * 0.65);
    floorMat.emissiveIntensity = lerp(0.3, 0.1, field.cleanliness);
  });

  const stitches = 6;
  const vesselX = clamp(caseFocus.x + 0.035, -CAVITY.rx * 0.75, CAVITY.rx * 0.75);
  const vesselZ = clamp(caseFocus.z - 0.025, -CAVITY.rz * 0.75, CAVITY.rz * 0.75);
  const bleedX = clamp(vesselX + 0.017, -CAVITY.rx * 0.8, CAVITY.rx * 0.8);
  const bleedZ = clamp(vesselZ - 0.014, -CAVITY.rz * 0.8, CAVITY.rz * 0.8);

  return (
    <group>
      <group ref={openRef} position={[CAVITY.x, 0, CAVITY.z]}>
        {/* Dark recessed wall, scaled into the elliptical wound. */}
        <mesh position={[0, (CAVITY.rimY + CAVITY.floorY) / 2, 0]} scale={[CAVITY.rx * 0.93, 1, CAVITY.rz * 0.9]}>
          <cylinderGeometry args={[1, 0.64, CAVITY.rimY - CAVITY.floorY, 52, 1, true]} />
          <primitive object={wallMat} attach="material" />
        </mesh>

        {/* Four anatomical planes, each cut on its own guided step. */}
        {[
          { key: 'fat', y: CAVITY.rimY - 0.001, rx: CAVITY.rx, material: fatMat },
          { key: 'fascia', y: CAVITY.rimY - 0.004, rx: CAVITY.rx * 0.96, material: fasciaMat },
          { key: 'muscle', y: CAVITY.rimY - 0.008, rx: CAVITY.rx * 0.92, material: muscleMat },
          { key: 'peritoneum', y: CAVITY.rimY - 0.012, rx: CAVITY.rx * 0.88, material: peritoneumMat },
        ].map((layer, index) => (
          <mesh
            key={layer.key}
            ref={(node) => {
              layerRefs.current[index] = node;
            }}
            position={[0, layer.y, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[layer.rx, CAVITY.rz * (1 - index * 0.05), layer.rx * 0.62]}
          >
            <torusGeometry args={[1, 0.06 - index * 0.008, 8, 52]} />
            <primitive object={layer.material} attach="material" />
          </mesh>
        ))}

        {/* Skin/fat wound lips that separate under the retractor. */}
        {[-1, 1].map((side, index) => (
          <mesh
            key={`lip-${side}`}
            ref={(node) => {
              lipRefs.current[index] = node;
            }}
            position={[0, CAVITY.rimY + 0.002, side * CAVITY.rz * 0.6]}
            scale={[CAVITY.rx * 0.95, 0.008, CAVITY.rz * 0.17]}
            castShadow
          >
            <sphereGeometry args={[1, 20, 10]} />
            <primitive object={lipMat} attach="material" />
          </mesh>
        ))}

        {/* Mucosal rim and pale subcutaneous ring. */}
        <mesh
          position={[0, CAVITY.rimY, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[CAVITY.rx, CAVITY.rz, CAVITY.rx]}
        >
          <torusGeometry args={[1, 0.045, 10, 58]} />
          <primitive object={rimMat} attach="material" />
        </mesh>
        <mesh
          position={[0, CAVITY.rimY - 0.0035, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[CAVITY.rx * 0.9, CAVITY.rz * 0.86, CAVITY.rx * 0.62]}
        >
          <torusGeometry args={[1, 0.028, 8, 48]} />
          <primitive object={fatMat} attach="material" />
        </mesh>

        {/* Tissue bed. Kept above the body surface so it never clips away. */}
        <mesh position={[0, CAVITY.floorY, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[CAVITY.rx * 0.82, CAVITY.rz * 0.72, 1]}>
          <circleGeometry args={[1, 44]} />
          <primitive object={floorMat} attach="material" />
        </mesh>

        {/* Contusion left by rough handling / wrong instruments. */}
        <mesh
          ref={traumaRef}
          position={[caseFocus.x * 0.35, CAVITY.floorY + 0.002, caseFocus.z * 0.35]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <circleGeometry args={[1, 26]} />
          <primitive object={traumaMat} attach="material" />
        </mesh>

        {/* Two soft tissue lobes that part during blunt dissection. */}
        <mesh ref={lobeARef} position={[-0.012, CAVITY.floorY + 0.006, CAVITY.z - 0.016]} scale={[0.062, 0.016, 0.026]} castShadow>
          <sphereGeometry args={[1, 20, 14]} />
          <primitive object={tissueMat} attach="material" />
        </mesh>
        <mesh ref={lobeBRef} position={[-0.012, CAVITY.floorY + 0.006, CAVITY.z + 0.016]} scale={[0.062, 0.016, 0.026]} castShadow>
          <sphereGeometry args={[1, 20, 14]} />
          <primitive object={tissueMat} attach="material" />
        </mesh>

        {/* Fold of tissue that the forceps can lift. */}
        <group ref={liftRef} position={[caseFocus.x * 0.3, CAVITY.floorY + 0.006, caseFocus.z * 0.3 - 0.048]}>
          <mesh scale={[0.036, 0.012, 0.022]} castShadow>
            <sphereGeometry args={[1, 18, 12]} />
            <primitive object={tissueMat} attach="material" />
          </mesh>
          <mesh position={[0.012, 0.004, 0]} rotation={[0, 0, -0.3]} scale={[0.026, 0.005, 0.014]}>
            <sphereGeometry args={[1, 14, 10]} />
            <primitive object={rimMat} attach="material" />
          </mesh>
        </group>

        {/* Vessel, bleeding point and the clamp that closes it. */}
        <mesh position={[vesselX, CAVITY.floorY + 0.006, vesselZ]} rotation={[Math.PI / 2, 0, 0.35]}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.095, 8]} />
          <primitive object={vesselMat} attach="material" />
        </mesh>
        <mesh ref={bleedRef} position={[bleedX, CAVITY.floorY + 0.009, bleedZ]} visible={false}>
          <sphereGeometry args={[0.008, 12, 10]} />
          <primitive object={bleedMat} attach="material" />
        </mesh>
        <group ref={clampRef} position={[vesselX, CAVITY.floorY + 0.014, vesselZ]} visible={false}>
          <mesh position={[0.004, 0, 0]} rotation={[0, 0, 0.3]} material={steelMat}>
            <boxGeometry args={[0.004, 0.03, 0.005]} />
          </mesh>
          <mesh position={[-0.004, 0, 0]} rotation={[0, 0, -0.3]} material={steelMat}>
            <boxGeometry args={[0.004, 0.03, 0.005]} />
          </mesh>
        </group>

        {/* Curved needle with a short thread tail during closure. */}
        <group ref={needleRef} visible={false}>
          <mesh rotation={[Math.PI / 2, 0.2, 0]}>
            <torusGeometry args={[0.014, 0.0018, 6, 18, Math.PI * 1.3]} />
            <primitive object={steelMat} attach="material" />
          </mesh>
          <mesh position={[0.013, 0, 0]}>
            <sphereGeometry args={[0.0022, 8, 6]} />
            <primitive object={threadMat} attach="material" />
          </mesh>
        </group>

        {/* Gentle interior light so the recess reads as an opening, not a hole. */}
        <pointLight position={[0.01, CAVITY.rimY + 0.075, 0.03]} intensity={1.5} distance={0.62} decay={2} color="#ffd7c2" />
      </group>

      {/* Stitches bridge the wound during closure, each with a tiny knot. */}
      {Array.from({ length: stitches }).map((_, index) => {
        const x = CAVITY.x - CAVITY.rx * 0.72 + (index / (stitches - 1)) * CAVITY.rx * 1.44;
        return (
          <group key={`stitch-${index}`}>
            <mesh
              ref={(node) => {
                sutureRefs.current[index] = node;
              }}
              position={[x, CAVITY.rimY + 0.0015, CAVITY.z]}
              visible={false}
            >
              <boxGeometry args={[0.0045, 0.0025, CAVITY.rz * 1.42]} />
              <primitive object={threadMat} attach="material" />
            </mesh>
            <mesh
              ref={(node) => {
                knotRefs.current[index] = node;
              }}
              position={[x, CAVITY.rimY + 0.0035, CAVITY.z + CAVITY.rz * 0.55]}
              visible={false}
            >
              <sphereGeometry args={[0.003, 8, 6]} />
              <primitive object={threadMat} attach="material" />
            </mesh>
          </group>
        );
      })}

      {/* Closed skin island with the marked incision line, shown before the cut. */}
      <group
        ref={screenRef}
        position={[CAVITY.x, CAVITY.rimY + 0.004, CAVITY.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[CAVITY.rx, CAVITY.rz, 1]}
      >
        <mesh>
          <circleGeometry args={[1, 44]} />
          <primitive object={screenMat} attach="material" />
        </mesh>
        <mesh position={[0, 0.001, 0]}>
          <boxGeometry args={[1.25, 0.07, 0.002]} />
          <meshStandardMaterial color="#7d3038" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

function CasePathology() {
  const procedure = useProcedureSnapshot();
  const pathology = getClinicalCase(procedure.caseId)?.pathology;
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current || !pathology) return;
    // Dissection exposes the pathology, clamping and closure settle it, so the
    // disease object visibly changes as its own operation is completed.
    const treated = clamp(
      Math.max(
        stepFraction('dissect') * 0.35,
        stepFraction('hemostasis') * 0.7,
        stepFraction('closure') * 0.9,
      ),
      0,
      1,
    );
    groupRef.current.position.y =
      pathology.position[1] + Math.sin(clock.elapsedTime * 1.35) * 0.0011;
    groupRef.current.scale.setScalar(1 - treated * 0.32);
    groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.55) * 0.12;
  });

  if (!pathology) return null;
  const [x, , z] = pathology.position;
  const [sx, sy, sz] = pathology.scale;
  const material = (
    <meshStandardMaterial
      color={pathology.color}
      roughness={0.72}
      metalness={0.02}
      emissive={pathology.color}
      emissiveIntensity={0.14}
    />
  );

  return (
    <group ref={groupRef} position={[CAVITY.x + x, pathology.position[1], CAVITY.z + z]}>
      {pathology.shape === 'tube' && (
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[sy, Math.max(0.006, sx * 2 - sy), 6, 12]} />
          {material}
        </mesh>
      )}
      {pathology.shape === 'sac' && (
        <mesh scale={[sx, sy, sz]} castShadow>
          <sphereGeometry args={[1, 18, 14]} />
          {material}
        </mesh>
      )}
      {pathology.shape === 'loop' && (
        <mesh rotation={[Math.PI / 2, 0, 0]} scale={[sx, sy, 1]} castShadow>
          <torusGeometry args={[1, 0.28, 10, 26]} />
          {material}
        </mesh>
      )}
      {pathology.shape === 'ulcer' && (
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <mesh scale={[sx, sz, 1]}>
            <circleGeometry args={[1, 24]} />
            <meshStandardMaterial
              color={pathology.color}
              roughness={0.8}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 0, 0.0008]} scale={[sx * 0.45, sz * 0.45, 1]}>
            <circleGeometry args={[1, 20]} />
            <meshStandardMaterial color="#4a1d1a" roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
      {pathology.shape === 'hernia' && (
        <mesh scale={[sx, sy, sz]} castShadow>
          <sphereGeometry args={[1, 16, 12]} />
          {material}
        </mesh>
      )}
    </group>
  );
}

/**
 * Visible wound feedback that follows the instrument actions:
 *  - the scalpel leaves a growing incision line with a bright blade glint,
 *  - a small amount of bleeding appears until the hemostat controls it,
 *  - the cavity floor darkens with a thin pool that clears as the wound closes,
 *  - the final gauze pass sweeps a clean streak across the tissue bed.
 * Kept deliberately discreet and low-detail for an educational simulator.
 */
function WoundEffects() {
  const procedure = useProcedureSnapshot();
  const caseFocus = getCaseFocus(procedure.caseId);
  const trailRef = useRef<THREE.Group>(null);
  const poolRef = useRef<THREE.Mesh>(null);
  const wipeRef = useRef<THREE.Group>(null);
  const glintRefs = useRef<Array<THREE.Mesh | null>>([]);
  const dropRefs = useRef<Array<THREE.Mesh | null>>([]);

  const trailMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#6f2426',
        roughness: 0.56,
        metalness: 0.02,
        emissive: '#3a0b0c',
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );
  const trailEdgeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#c07a6c',
        roughness: 0.84,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );
  const poolMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#5d1614',
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.7,
        clearcoatRoughness: 0.24,
        emissive: '#230504',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );
  const dropMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#8f2f2c',
        roughness: 0.3,
        clearcoat: 0.65,
        clearcoatRoughness: 0.3,
        emissive: '#2b0807',
        emissiveIntensity: 0.5,
      }),
    [],
  );
  const glintMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#f4fdff',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const wipeMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#edf7f7',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      trailMat.dispose();
      trailEdgeMat.dispose();
      poolMat.dispose();
      dropMat.dispose();
      glintMat.dispose();
      wipeMat.dispose();
    },
    [trailMat, trailEdgeMat, poolMat, dropMat, glintMat, wipeMat],
  );

  const drops = useMemo(
    () =>
      Array.from({ length: 9 }, (_, index) => {
        const t = index / 8 - 0.5;
        return {
          x: CAVITY.x + caseFocus.x * 0.45 + t * CAVITY.rx * 0.95,
          z: CAVITY.z + caseFocus.z * 0.45 + ((index % 3) - 1) * CAVITY.rz * 0.16,
          y: CAVITY.floorY + 0.011,
          size: 0.0042 + (index % 4) * 0.0007,
        };
      }),
    [caseFocus.x, caseFocus.z],
  );

  useFrame(({ clock }) => {
    const procedure = getProcedureSnapshot();
    const time = clock.elapsedTime;
    const field = getFieldState();
    const incise = stepFraction('incision');
    const clean = stepFraction('clean');
    const closure = stepFraction('closure');
    const phase = SURGICAL_PHASES[
      Math.min(procedure.phaseIndex, SURGICAL_PHASES.length - 1)
    ];
    const gauzePhase =
      (!procedure.completed && phase?.instrument === 'gauze') ||
      (clean > 0.02 && clean < 0.995 && !procedure.completed);

    // Growing incision line on the closed skin island. It fades away as the
    // wound opens and the recessed cavity takes over.
    const trailVisible = incise > 0.002 && incise < 0.92 && !procedure.completed;
    if (trailRef.current) {
      trailRef.current.visible = trailVisible;
      if (trailVisible) {
        trailRef.current.scale.x = Math.max(0.02, incise);
      }
    }
    const trailOpacity = trailVisible
      ? clamp(incise * 1.8, 0, 0.95) * (1 - incise * 0.55)
      : 0;
    trailMat.opacity = trailOpacity;
    trailEdgeMat.opacity = trailOpacity * 0.55;

    for (let i = 0; i < glintRefs.current.length; i++) {
      const glint = glintRefs.current[i];
      if (!glint) continue;
      glint.visible = trailVisible && incise > 0.03;
      glint.position.x = (i === 0 ? -1 : 1) * incise * CAVITY.rx * 0.84;
      glint.position.z = i === 0 ? 0.0025 : -0.0025;
      glint.scale.setScalar(0.0009 + Math.sin(time * 6 + i) * 0.00025 + incise * 0.0006);
    }

    // Bleeding is the shared wound state: a cut or rough handling raises it,
    // the clamp and final wipe lower it, and closure stops it completely.
    const bleed =
      field.bleed *
      smoothstep(0.05, 0.4, incise) *
      clamp(1 - closure * 1.25, 0, 1) *
      (procedure.completed ? 0 : 1);
    for (let i = 0; i < dropRefs.current.length; i++) {
      const drop = dropRefs.current[i];
      if (!drop) continue;
      const pulse = 0.72 + Math.sin(time * 2.1 + i * 1.7) * 0.28;
      const amount = bleed * pulse;
      drop.visible = amount > 0.035;
      drop.scale.setScalar(Math.max(0.0001, drops[i].size * amount));
      drop.position.y = drops[i].y + Math.sin(time * 1.5 + i) * 0.0008;
    }
    if (poolRef.current) {
      const pool = bleed * (0.85 + Math.sin(time * 0.8) * 0.15);
      poolRef.current.visible = pool > 0.02;
      poolRef.current.position.x = lerp(
        poolRef.current.position.x,
        CAVITY.x + caseFocus.x * 0.45,
        0.08,
      );
      poolRef.current.position.z = lerp(
        poolRef.current.position.z,
        CAVITY.z + caseFocus.z * 0.45,
        0.08,
      );
      poolRef.current.scale.set(
        Math.max(0.001, CAVITY.rx * 0.44 * pool),
        Math.max(0.001, CAVITY.rz * 0.34 * pool),
        1,
      );
      poolMat.opacity = clamp(0.34 * pool * (1 - field.cleanliness * 0.25), 0, 0.34);
    }

    // Final gauze pass: a soft clean sweep travels across the tissue bed.
    if (wipeRef.current) {
      wipeRef.current.visible = gauzePhase;
      if (gauzePhase) {
        const sweep = clean > 0.02 ? (clean * 2) % 1 : (time * 0.55) % 1;
        wipeRef.current.position.set(
          CAVITY.x - CAVITY.rx * 0.6 + sweep * CAVITY.rx * 1.2,
          CAVITY.floorY + 0.013,
          CAVITY.z + caseFocus.z * 0.45 + Math.sin(sweep * Math.PI * 2) * 0.006,
        );
        wipeMat.opacity =
          (0.08 + Math.sin(sweep * Math.PI) * 0.12) * (1.1 - field.cleanliness * 0.45);
      }
    }
  });

  return (
    <group>
      {/* Incision trail on the skin island, revealed from the centre out. */}
      <group ref={trailRef} position={[CAVITY.x, CAVITY.rimY + 0.0042, CAVITY.z]} visible={false}>
        <mesh>
          <boxGeometry args={[CAVITY.rx * 1.7, 0.0016, 0.0034]} />
          <primitive object={trailMat} attach="material" />
        </mesh>
        <mesh position={[0, 0.0004, 0.0024]}>
          <boxGeometry args={[CAVITY.rx * 1.68, 0.001, 0.0018]} />
          <primitive object={trailEdgeMat} attach="material" />
        </mesh>
        {[-1, 1].map((side, index) => (
          <mesh
            key={`glint-${side}`}
            ref={(node) => {
              glintRefs.current[index] = node;
            }}
            visible={false}
          >
            <sphereGeometry args={[1, 8, 6]} />
            <primitive object={glintMat} attach="material" />
          </mesh>
        ))}
      </group>

      {/* Thin, wet pool under the bleeding point. */}
      <mesh
        ref={poolRef}
        position={[CAVITY.x, CAVITY.floorY + 0.0042, CAVITY.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <circleGeometry args={[1, 26]} />
        <primitive object={poolMat} attach="material" />
      </mesh>

      {/* Droplets along the open wound edge. */}
      {drops.map((drop, index) => (
        <mesh
          key={`drop-${index}`}
          ref={(node) => {
            dropRefs.current[index] = node;
          }}
          position={[drop.x, drop.y, drop.z]}
          visible={false}
        >
          <sphereGeometry args={[1, 8, 6]} />
          <primitive object={dropMat} attach="material" />
        </mesh>
      ))}

      {/* Gauze wipe streak. */}
      <group ref={wipeRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh scale={[CAVITY.rx * 0.5, CAVITY.rz * 0.2, 1]}>
          <circleGeometry args={[1, 22]} />
          <primitive object={wipeMat} attach="material" />
        </mesh>
        <mesh position={[0, -0.0012, 0]} scale={[CAVITY.rx * 0.3, CAVITY.rz * 0.1, 1]}>
          <circleGeometry args={[1, 18]} />
          <primitive object={wipeMat} attach="material" />
        </mesh>
      </group>
    </group>
  );
}

export function SurgicalDrape({ visible }: { visible: boolean }) {
  const drapeMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: DRAPE_COLOR,
        roughness: 0.94,
        metalness: 0.02,
        sheen: 0.35,
        sheenColor: new THREE.Color('#9ad8e4'),
        clearcoat: 0.04,
        bumpMap: getMedicalFabricTexture(),
        bumpScale: 0.0018,
      }),
    [],
  );
  const darkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: DRAPE_DARK, roughness: 0.9 }),
    [],
  );
  const steelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({ color: '#d5e2e7', metalness: 0.92, roughness: 0.18 }),
    [],
  );
  const gauzeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#e9eff0', roughness: 0.98 }),
    [],
  );
  const chestRef = useRef<THREE.Mesh>(null);

  useEffect(
    () => () => {
      drapeMat.dispose();
      darkMat.dispose();
      steelMat.dispose();
      gauzeMat.dispose();
    },
    [drapeMat, darkMat, steelMat, gauzeMat],
  );

  useFrame(({ clock }) => {
    if (chestRef.current) {
      chestRef.current.position.y = 0.472 + Math.sin(clock.elapsedTime * 1.55) * 0.0018;
    }
  });

  if (!visible) return null;

  return (
    <group>
      {/* Upper-chest and lower-body drape panels leave a sterile fenestration
          over the abdomen. Everything stays above the body so no clipping. */}
      <mesh ref={chestRef} position={[-0.385, 0.472, 0]} castShadow receiveShadow material={drapeMat}>
        <boxGeometry args={[0.15, 0.012, 0.74]} />
      </mesh>
      <mesh position={[0.555, 0.472, 0]} castShadow receiveShadow material={drapeMat}>
        <boxGeometry args={[0.97, 0.012, 0.74]} />
      </mesh>
      <mesh position={[-0.12, 0.472, -0.27]} castShadow receiveShadow material={drapeMat}>
        <boxGeometry args={[0.38, 0.012, 0.2]} />
      </mesh>
      <mesh position={[-0.12, 0.472, 0.27]} castShadow receiveShadow material={drapeMat}>
        <boxGeometry args={[0.38, 0.012, 0.2]} />
      </mesh>

      {/* Drape skirts hide the body sides and the mattress */}
      {[-0.37, 0.37].map((z) => (
        <mesh key={`skirt-${z}`} position={[0.29, 0.345, z]} castShadow material={drapeMat}>
          <boxGeometry args={[1.5, 0.27, 0.018]} />
        </mesh>
      ))}
      <mesh position={[1.04, 0.36, 0]} castShadow material={drapeMat}>
        <boxGeometry args={[0.018, 0.22, 0.74]} />
      </mesh>

      {/* Soft cotton folds and tension ripples so the sterile drape reads as
          real draped fabric instead of a flat slab. Kept very low so the
          instruments and hands still travel above the surface. */}
      {[
        { p: [0.34, 0.4792, -0.235] as [number, number, number], s: [0.46, 0.0016, 0.011] as [number, number, number], r: 0.04 },
        { p: [0.62, 0.4792, 0.02] as [number, number, number], s: [0.4, 0.0015, 0.009] as [number, number, number], r: -0.03 },
        { p: [0.78, 0.479, 0.24] as [number, number, number], s: [0.3, 0.0014, 0.008] as [number, number, number], r: 0.06 },
        { p: [-0.4, 0.4792, 0.12] as [number, number, number], s: [0.1, 0.0014, 0.007] as [number, number, number], r: -0.05 },
        { p: [0.2, 0.4793, 0.3] as [number, number, number], s: [0.13, 0.0012, 0.006] as [number, number, number], r: 0.02 },
      ].map((fold, index) => (
        <mesh key={`fold-${index}`} position={fold.p} rotation={[0, fold.r, 0]} scale={fold.s}>
          <sphereGeometry args={[1, 12, 6]} />
          <primitive object={drapeMat} attach="material" />
        </mesh>
      ))}

      {/* Fenestration border around the open abdominal field. */}
      {[
        { p: [-0.315, 0.479, 0] as [number, number, number], s: [0.016, 0.008, 0.37] as [number, number, number] },
        { p: [0.075, 0.479, 0] as [number, number, number], s: [0.016, 0.008, 0.37] as [number, number, number] },
        { p: [-0.12, 0.479, -0.178] as [number, number, number], s: [0.39, 0.008, 0.016] as [number, number, number] },
        { p: [-0.12, 0.479, 0.178] as [number, number, number], s: [0.39, 0.008, 0.016] as [number, number, number] },
      ].map((item, index) => (
        <mesh key={`border-${index}`} position={item.p} material={darkMat}>
          <boxGeometry args={item.s} />
        </mesh>
      ))}

      {/* Real open cavity: instruments work down inside it, not above it. */}
      <AbdominalCavity />
      <CasePathology />
      <WoundEffects />

      {/* Completed procedure: sterile dressing over the closed field */}
      <CompletedDressing />

      {/* Towel clamps around the sterile field */}
      {[
        [-0.315, -0.178],
        [-0.315, 0.178],
        [0.075, -0.178],
        [0.075, 0.178],
      ].map(([x, z], index) => (
        <group key={`clamp-${index}`} position={[x, 0.484, z]}>
          <mesh material={steelMat} castShadow>
            <boxGeometry args={[0.028, 0.012, 0.034]} />
          </mesh>
          <mesh position={[0, -0.006, 0]} material={steelMat}>
            <boxGeometry args={[0.012, 0.014, 0.052]} />
          </mesh>
        </group>
      ))}

      {/* Sterile gauze pads on the drape */}
      {[
        { p: [0.18, 0.481, 0.245] as [number, number, number], r: 0.28 },
        { p: [0.27, 0.482, 0.275] as [number, number, number], r: -0.12 },
      ].map((item, index) => (
        <mesh key={`gauze-${index}`} position={item.p} rotation={[0, item.r, 0]} material={gauzeMat} castShadow>
          <boxGeometry args={[0.11, 0.006, 0.085]} />
        </mesh>
      ))}
    </group>
  );
}

export function AnaesthesiaSetup() {
  const capMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#4f93a4', roughness: 0.88 }),
    [],
  );
  const maskMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#c4e4ea',
        transparent: true,
        opacity: 0.72,
        roughness: 0.28,
        clearcoat: 0.55,
        clearcoatRoughness: 0.3,
      }),
    [],
  );
  const strapMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#d8e4e8', roughness: 0.8 }),
    [],
  );
  const electrodeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#e5edf0', roughness: 0.55 }),
    [],
  );
  const tapeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.92, transparent: true, opacity: 0.82 }),
    [],
  );

  useEffect(
    () => () => {
      capMat.dispose();
      maskMat.dispose();
      strapMat.dispose();
      electrodeMat.dispose();
      tapeMat.dispose();
    },
    [capMat, maskMat, strapMat, electrodeMat, tapeMat],
  );

  return (
    <group>
      {/* Sterile surgical cap over the crown, leaving the face exposed. */}
      <mesh position={[-0.915, 0.392, 0]} scale={[0.058, 0.034, 0.086]} castShadow material={capMat}>
        <sphereGeometry args={[1, 28, 20]} />
      </mesh>
      <mesh position={[-0.875, 0.395, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.6, 1]}>
        <torusGeometry args={[0.084, 0.006, 8, 30]} />
        <meshStandardMaterial color="#3f7a89" roughness={0.85} />
      </mesh>

      {/* Closed-eye protective tape (standard under general anaesthesia). */}
      {[-0.036, 0.036].map((z) => (
        <mesh key={`eye-tape-${z}`} position={[-0.8, 0.454, z]} rotation={[0.15, 0, 0]} material={tapeMat}>
          <boxGeometry args={[0.018, 0.004, 0.038]} />
        </mesh>
      ))}

      {/* Anaesthesia face mask over nose/mouth (face points +Y in world). */}
      <mesh position={[-0.742, 0.456, 0]} scale={[0.052, 0.028, 0.062]} castShadow material={maskMat}>
        <sphereGeometry args={[1, 24, 18]} />
      </mesh>
      <mesh position={[-0.742, 0.456, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.62, 1]} material={strapMat}>
        <torusGeometry args={[0.062, 0.005, 8, 28]} />
      </mesh>
      <mesh position={[-0.79, 0.446, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.66, 1]} material={strapMat}>
        <torusGeometry args={[0.092, 0.004, 8, 30]} />
      </mesh>
      <mesh position={[-0.722, 0.468, 0.086]} rotation={[Math.PI / 2, 0, 0]} material={strapMat}>
        <cylinderGeometry args={[0.012, 0.012, 0.05, 12]} />
      </mesh>

      {/* Corrugated breathing circuit from the mask towards the anaesthesia machine. */}
      <Tube
        points={[
          [-0.722, 0.47, 0.11],
          [-0.78, 0.472, 0.14],
          [-0.86, 0.458, 0.13],
          [-0.96, 0.44, 0.01],
          [-1.03, 0.432, -0.22],
        ]}
        color="#bccbd1"
        radius={0.016}
        segments={40}
      />

      {/* ECG electrodes and leads on the exposed upper chest. */}
      {[
        { z: -0.115, color: '#dc2626' },
        { z: 0.0, color: '#16a34a' },
        { z: 0.115, color: '#111827' },
      ].map((item, index) => (
        <group key={`ecg-${index}`} position={[-0.545, 0.412, item.z]}>
          <mesh material={electrodeMat} castShadow>
            <cylinderGeometry args={[0.019, 0.022, 0.006, 18]} />
          </mesh>
          <mesh position={[0, 0.005, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.004, 12]} />
            <meshStandardMaterial color={item.color} roughness={0.4} metalness={0.35} />
          </mesh>
          <Tube
            points={[
              [-0.545, 0.416, item.z],
              [-0.59, 0.42, item.z * 1.25],
              [-0.635, 0.424, 0.28],
            ]}
            color={item.color}
            radius={0.0035}
            segments={18}
          />
        </group>
      ))}
      <mesh position={[-0.64, 0.426, 0.29]} rotation={[0, 0.3, 0.2]} material={electrodeMat} castShadow>
        <boxGeometry args={[0.05, 0.014, 0.032]} />
      </mesh>

      {/* Pulse oximeter probe on the patient's right hand, resting by the side. */}
      <group position={[-0.06, 0.358, 0.285]} rotation={[0, 0.2, 0.05]}>
        <mesh material={electrodeMat} castShadow>
          <boxGeometry args={[0.042, 0.016, 0.028]} />
        </mesh>
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.032, 0.005, 0.022]} />
          <meshStandardMaterial color="#0ea5e9" emissive="#0ea5e9" emissiveIntensity={0.4} />
        </mesh>
      </group>

      {/* IV line from the drip pole to the patient's left forearm. */}
      <Tube
        points={[
          [-1.23, 0.4, -0.82],
          [-1.08, 0.43, -0.7],
          [-0.78, 0.44, -0.52],
          [-0.42, 0.42, -0.4],
          [-0.08, 0.37, -0.29],
        ]}
        color="#bfe3ea"
        radius={0.0045}
        segments={36}
      />
      <group position={[-0.03, 0.368, -0.285]} rotation={[0.1, 0.3, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.05, 0.008, 0.038]} />
          <meshPhysicalMaterial color="#d8f1f5" transparent opacity={0.42} roughness={0.16} clearcoat={0.6} />
        </mesh>
        <mesh position={[-0.016, 0.005, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.006, 0.008, 0.034, 8]} />
          <meshStandardMaterial color="#6bb7c4" roughness={0.42} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Grabbable surgical instruments on the front instrument table         */
/* ------------------------------------------------------------------ */

type InstrumentKind = SurgicalInstrumentId;

type InstrumentPart = 'jawA' | 'jawB';

function InstrumentMesh({
  kind,
  steel,
  accent,
  index,
  onPart,
}: {
  kind: InstrumentKind;
  steel: THREE.Material;
  accent: string;
  index: number;
  onPart?: (index: number, part: InstrumentPart, node: THREE.Group | null) => void;
}) {
  const accentMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: accent, metalness: 0.55, roughness: 0.32 }),
    [accent],
  );

  const register = (part: InstrumentPart) => (node: THREE.Group | null) => {
    onPart?.(index, part, node);
  };

  if (kind === 'gauze') {
    return (
      <group>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.15, 0.012, 0.13]} />
          <meshStandardMaterial color="#eef2f2" roughness={0.98} />
        </mesh>
        <mesh position={[0.012, 0.008, -0.01]} rotation={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[0.12, 0.008, 0.1]} />
          <meshStandardMaterial color="#dfe7e8" roughness={0.98} />
        </mesh>
        <mesh position={[-0.045, 0.008, 0.045]}>
          <boxGeometry args={[0.035, 0.003, 0.012]} />
          <meshStandardMaterial color="#9fb4b8" roughness={0.9} />
        </mesh>
      </group>
    );
  }

  if (kind === 'scalpel') {
    return (
      <group>
        <mesh position={[0, 0.115, 0]} castShadow material={steel}>
          <cylinderGeometry args={[0.0075, 0.011, 0.23, 12]} />
        </mesh>
        <mesh position={[0, 0.238, 0]} material={accentMat}>
          <cylinderGeometry args={[0.011, 0.011, 0.024, 12]} />
        </mesh>
        <mesh position={[0, -0.075, 0]} castShadow material={steel}>
          <boxGeometry args={[0.045, 0.16, 0.006]} />
        </mesh>
        <mesh position={[0.016, -0.15, 0]} rotation={[0, 0, -0.2]} castShadow material={steel}>
          <boxGeometry args={[0.012, 0.07, 0.005]} />
        </mesh>
      </group>
    );
  }

  if (kind === 'scissors') {
    return (
      <group>
        <mesh position={[0, 0.055, 0]} rotation={[Math.PI / 2, 0, 0]} material={steel}>
          <cylinderGeometry args={[0.012, 0.012, 0.016, 12]} />
        </mesh>
        {[0.16, -0.16].map((angle, partIndex) => (
          <group
            key={angle}
            ref={register(partIndex === 0 ? 'jawA' : 'jawB')}
            rotation={[0, 0, angle]}
            position={[0, 0.055, 0]}
          >
            <mesh position={[0, -0.12, 0]} castShadow material={steel}>
              <boxGeometry args={[0.012, 0.2, 0.006]} />
            </mesh>
            <mesh position={[0, 0.15, 0]} castShadow material={steel}>
              <cylinderGeometry args={[0.006, 0.007, 0.24, 8]} />
            </mesh>
            <mesh position={[0, 0.275, 0]} material={steel}>
              <torusGeometry args={[0.034, 0.006, 6, 18]} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (kind === 'forceps') {
    return (
      <group>
        {[0.045, -0.045].map((x, partIndex) => (
          <group key={x} ref={register(partIndex === 0 ? 'jawA' : 'jawB')} rotation={[0, 0, x]}>
            <mesh position={[0, 0.03, 0]} castShadow material={steel}>
              <cylinderGeometry args={[0.006, 0.008, 0.38, 8]} />
            </mesh>
            <mesh position={[0, -0.17, 0]} castShadow material={steel}>
              <boxGeometry args={[0.016, 0.055, 0.012]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.22, 0]} material={steel}>
          <sphereGeometry args={[0.016, 10, 8]} />
        </mesh>
        <mesh position={[0, 0.24, 0]} material={accentMat}>
          <torusGeometry args={[0.014, 0.004, 6, 14]} />
        </mesh>
      </group>
    );
  }

  if (kind === 'hemostat') {
    return (
      <group>
        {[0.05, -0.05].map((x, partIndex) => (
          <group key={x} ref={register(partIndex === 0 ? 'jawA' : 'jawB')} rotation={[0, 0, x]}>
            <mesh position={[0, 0.02, 0]} castShadow material={steel}>
              <boxGeometry args={[0.013, 0.34, 0.012]} />
            </mesh>
            <mesh position={[0, -0.2, 0]} castShadow material={steel}>
              <boxGeometry args={[0.017, 0.08, 0.014]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} material={accentMat}>
          <cylinderGeometry args={[0.015, 0.015, 0.02, 12]} />
        </mesh>
        {[0.05, -0.05].map((x) => (
          <mesh key={`ring-${x}`} position={[x, 0.26, 0]} material={steel}>
            <torusGeometry args={[0.03, 0.006, 6, 16]} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'needle_holder') {
    return (
      <group>
        <mesh position={[0, 0.1, 0]} castShadow material={steel}>
          <cylinderGeometry args={[0.007, 0.01, 0.3, 10]} />
        </mesh>
        <mesh position={[0, -0.08, 0]} castShadow material={steel}>
          <boxGeometry args={[0.018, 0.16, 0.014]} />
        </mesh>
        {[0.01, -0.01].map((x, partIndex) => (
          <group
            key={x}
            ref={register(partIndex === 0 ? 'jawA' : 'jawB')}
            position={[x, -0.17, 0]}
          >
            <mesh castShadow material={steel}>
              <boxGeometry args={[0.012, 0.06, 0.012]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0.02, -0.2, 0]} rotation={[Math.PI / 2, 0, 0.5]} material={steel}>
          <torusGeometry args={[0.035, 0.003, 6, 20, Math.PI * 1.25]} />
        </mesh>
        <mesh position={[0, 0.25, 0]} material={accentMat}>
          <cylinderGeometry args={[0.009, 0.009, 0.026, 10]} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, 0.09, 0]} castShadow material={steel}>
        <cylinderGeometry args={[0.008, 0.011, 0.28, 10]} />
      </mesh>
      <mesh position={[0, -0.09, 0]} rotation={[0.35, 0, 0]} castShadow material={steel}>
        <boxGeometry args={[0.04, 0.22, 0.01]} />
      </mesh>
      <mesh position={[0, -0.19, 0]} rotation={[0.55, 0, 0]} castShadow material={steel}>
        <boxGeometry args={[0.08, 0.045, 0.008]} />
      </mesh>
      <mesh position={[0, 0.225, 0]} material={accentMat}>
        <cylinderGeometry args={[0.011, 0.011, 0.026, 10]} />
      </mesh>
    </group>
  );
}

const HOME_ROTATION = (angle: number): [number, number, number] => [-Math.PI / 2, 0, angle];

/**
 * Front instrument table: a mobile stainless back-table with a sterile mat.
 * It sits between the surgeon and the patient so every instrument is visible
 * and within reach of the tracked hands.
 */
function SurgicalInstrumentTable() {
  const { x, z, width, depth, topY, matY } = SURGICAL_TABLE;
  const legX = width / 2 - 0.16;
  const legZ = depth / 2 - 0.08;
  return (
    <group position={[x, 0, z]}>
      {/* Mobile frame with braked casters */}
      {[
        [-legX, -legZ],
        [-legX, legZ],
        [legX, -legZ],
        [legX, legZ],
      ].map(([cx, cz]) => (
        <group key={`leg-${cx}-${cz}`} position={[cx, 0, cz]}>
          {/* Square stainless leg from floor to the top frame */}
          <mesh position={[0, 0.31, 0]} castShadow>
            <boxGeometry args={[0.03, 0.56, 0.03]} />
            <meshStandardMaterial color="#b3c2c7" metalness={0.9} roughness={0.22} />
          </mesh>
          {/* Braked caster */}
          <mesh position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.032, 0.032, 0.02, 12]} />
            <meshStandardMaterial color="#111827" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.07, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.04, 8]} />
            <meshStandardMaterial color="#9aa8ae" metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      ))}

      {/* Lower storage shelf */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[width * 0.72, 0.018, depth * 0.6]} />
        <meshStandardMaterial color="#aebec3" metalness={0.88} roughness={0.26} />
      </mesh>

      {/* Top support frame */}
      <mesh position={[0, 0.575, 0]} castShadow>
        <boxGeometry args={[width * 0.7, 0.05, 0.06]} />
        <meshStandardMaterial color="#aebec3" metalness={0.88} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.575, 0]} castShadow>
        <boxGeometry args={[0.06, 0.05, depth * 0.66]} />
        <meshStandardMaterial color="#aebec3" metalness={0.88} roughness={0.22} />
      </mesh>

      {/* Stainless top and sterile mat */}
      <mesh position={[0, topY - 0.022, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.044, depth]} />
        <meshStandardMaterial color="#c7d4d8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, matY - 0.003, 0]} receiveShadow>
        <boxGeometry args={[width - 0.12, 0.006, depth - 0.1]} />
        <meshPhysicalMaterial
          color="#2f6f7a"
          roughness={0.64}
          metalness={0.04}
          clearcoat={0.06}
          bumpMap={getMedicalFabricTexture()}
          bumpScale={0.0018}
        />
      </mesh>

      {/* Low retaining rails */}
      {[-(depth / 2 - 0.018), depth / 2 - 0.018].map((rz) => (
        <mesh key={`rail-z-${rz}`} position={[0, matY + 0.026, rz]} castShadow>
          <boxGeometry args={[width, 0.05, 0.024]} />
          <meshStandardMaterial color="#d2dde0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {[-(width / 2 - 0.018), width / 2 - 0.018].map((rx) => (
        <mesh key={`rail-x-${rx}`} position={[rx, matY + 0.026, 0]} castShadow>
          <boxGeometry args={[0.024, 0.05, depth]} />
          <meshStandardMaterial color="#d2dde0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Canvas-generated label for the tool required by the active step. Drawn
 * locally (no remote font request) so the tray marker always renders, even
 * offline during a live demo.
 */
function createRequiredToolTexture(label: string, accent: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  roundedRectPath(ctx, 8, 8, 496, 128, 28);
  ctx.fillStyle = 'rgba(6, 22, 38, 0.94)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accent;
  ctx.stroke();

  roundedRectPath(ctx, 26, 28, 8, 88, 4);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('SHU ASBOB KERAK', 50, 50);

  ctx.fillStyle = '#f4fbff';
  ctx.font = '700 50px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label.toUpperCase(), 48, 98);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function RequiredToolBadge({ label, accent }: { label: string; accent: string }) {
  const texture = useMemo(() => createRequiredToolTexture(label, accent), [label, accent]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <sprite scale={[0.29, 0.0816, 1]} renderOrder={5}>
      <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

export function SurgicalInstruments({ worldRef }: { worldRef: MutableRefObject<WorldState> }) {
  const procedure = useProcedureSnapshot();
  const activePhase = SURGICAL_PHASES[Math.min(procedure.phaseIndex, SURGICAL_PHASES.length - 1)] ?? SURGICAL_PHASES[0];
  const requiredInstrumentId = procedure.completed ? null : (activePhase?.instrument ?? null);
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const heldRef = useRef<Record<HandSide, number | null>>({ Left: null, Right: null });
  const prevPinchRef = useRef<Record<HandSide, boolean>>({ Left: false, Right: false });
  const phaseRef = useRef(0);
  const progressRef = useRef(0);
  const usedRef = useRef<string[]>([]);
  const lastUiRef = useRef(0);
  const wrongToolHintAtRef = useRef(0);
  const fieldRingRef = useRef<THREE.MeshBasicMaterial>(null);
  const fieldRingMeshRef = useRef<THREE.Mesh>(null);
  const armRingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const armRingMeshRef = useRef<THREE.Mesh>(null);
  const guideMatsRef = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const guideMeshesRef = useRef<Array<THREE.Mesh | null>>([]);
  const hoverRef = useRef<number[]>(SURGICAL_INSTRUMENTS.map(() => 0));
  const tipFxRef = useRef<THREE.Group>(null);
  const tipFxMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const assistRef = useRef<AssistedAction | null>(null);
  const assistArmRef = useRef<Record<HandSide, number>>({ Left: 0, Right: 0 });
  const assistExitRef = useRef<Record<HandSide, boolean>>({ Left: false, Right: false });
  const lastFocusRef = useRef<{
    side: HandSide;
    toolId: string;
    toolLabel: string;
    action: string;
    correct: boolean;
  } | null>(null);
  const focusUntilRef = useRef(0);
  const armingStateRef = useRef<{
    side: HandSide;
    toolId: string;
    toolLabel: string;
    action: string;
    correct: boolean;
    progress: number;
  } | null>(null);

  const quat = useMemo(() => new THREE.Quaternion(), []);
  const targetQuat = useMemo(() => new THREE.Quaternion(), []);
  const homeQuat = useMemo(() => new THREE.Quaternion(), []);
  const homeEuler = useMemo(() => new THREE.Euler(), []);
  const assistEuler = useMemo(() => new THREE.Euler(), []);
  const assistRot = useMemo(() => new THREE.Quaternion(), []);
  const assistPos = useMemo(() => new THREE.Vector3(), []);
  const assistDir = useMemo(() => new THREE.Vector3(), []);
  const basis = useMemo(() => new THREE.Matrix4(), []);
  const vec = useMemo(() => new THREE.Vector3(), []);
  const anchor = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);
  const aimDir = useMemo(() => new THREE.Vector3(), []);
  const aimTarget = useMemo(() => new THREE.Vector3(), []);
  const palm = useMemo(() => new THREE.Vector3(), []);
  const xAxis = useMemo(() => new THREE.Vector3(), []);
  const yAxis = useMemo(() => new THREE.Vector3(), []);
  const zAxis = useMemo(() => new THREE.Vector3(), []);
  const lateral = useMemo(() => new THREE.Vector3(), []);
  const gripLocal = useMemo(() => new THREE.Vector3(), []);
  const workingTip = useMemo(() => new THREE.Vector3(), []);
  const activeTip = useMemo(() => new THREE.Vector3(), []);
  const seatDebugRef = useRef<Record<string, number[]>>({});
  /** Articulated jaw/ring groups, one pair per instrument that has them. */
  const partRefs = useRef<
    Array<{
      kind: InstrumentKind;
      jawA?: THREE.Group | null;
      jawB?: THREE.Group | null;
      open: number;
    }>
  >([]);
  const errorsRef = useRef(0);
  const errorCueAtRef = useRef(0);

  const registerPart = useCallback(
    (index: number, part: InstrumentPart, node: THREE.Group | null) => {
      const spec = SURGICAL_INSTRUMENTS[index];
      if (!spec) return;
      const entry =
        partRefs.current[index] ?? { kind: spec.id, open: 0 };
      entry[part] = node;
      if (node && node.userData.jawBase == null) {
        // Capture the authored rest angle once; it persists across re-renders.
        node.userData.jawBase = node.rotation.z;
      }
      partRefs.current[index] = entry;
    },
    [],
  );

  const steel = useMemo(
    () => {
      const brushed = getBrushedMetalTexture();
      return new THREE.MeshPhysicalMaterial({
        color: '#dde8ec',
        metalness: 0.96,
        roughness: 0.16,
        roughnessMap: brushed,
        bumpMap: brushed,
        bumpScale: 0.0016,
        clearcoat: 0.4,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.4,
      });
    },
    [],
  );
  useEffect(() => () => steel.dispose(), [steel]);

  const fieldOutlineMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => fieldOutlineMat.dispose(), [fieldOutlineMat]);

  useEffect(() => {
    const resetLocal = () => {
      heldRef.current = { Left: null, Right: null };
      prevPinchRef.current = { Left: false, Right: false };
      phaseRef.current = 0;
      progressRef.current = 0;
      usedRef.current = [];
      lastUiRef.current = 0;
      wrongToolHintAtRef.current = 0;
      hoverRef.current = SURGICAL_INSTRUMENTS.map(() => 0);
      worldRef.current.heldInstrument = { Left: null, Right: null };
      worldRef.current.actionFocus = null;
      assistRef.current = null;
      assistArmRef.current = { Left: 0, Right: 0 };
      assistExitRef.current = { Left: false, Right: false };
      lastFocusRef.current = null;
      focusUntilRef.current = 0;
      armingStateRef.current = null;
      errorsRef.current = 0;
      errorCueAtRef.current = 0;
      for (const entry of partRefs.current) {
        if (!entry) continue;
        entry.open = 0;
        if (entry.jawA) entry.jawA.rotation.z = entry.jawA.userData.jawBase ?? entry.jawA.rotation.z;
        if (entry.jawB) entry.jawB.rotation.z = entry.jawB.userData.jawBase ?? entry.jawB.rotation.z;
      }
      if (tipFxRef.current) tipFxRef.current.visible = false;
      for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
        const group = groupRefs.current[i];
        if (!group) continue;
        const item = SURGICAL_INSTRUMENTS[i];
        group.position.set(...item.home);
        group.rotation.set(...HOME_ROTATION(item.angle));
        group.quaternion.setFromEuler(group.rotation);
        group.scale.setScalar(1);
      }
    };
    const unsubscribe = subscribeProcedureReset(resetLocal);
    resetProcedure();
    return () => {
      unsubscribe();
    };
  }, []);

  // Dev-only introspection used by the headless verification probes. It lets
  // them check the real grip seats and working-end positions without needing
  // to read pixels from the WebGL canvas.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const key = '__surgicalDebug';
    const probe = () => {
      const world = worldRef.current;
      const instruments = SURGICAL_INSTRUMENTS.map((spec, index) => {
        const group = groupRefs.current[index];
        if (!group) return { id: spec.id, missing: true };
        group.updateWorldMatrix(true, false);
        const tip = new THREE.Vector3(0, spec.tipY * spec.scale, 0).applyMatrix4(group.matrixWorld);
        const grip = new THREE.Vector3(0, spec.gripY, 0).applyMatrix4(group.matrixWorld);
        const heldBy =
          heldRef.current.Left === index
            ? 'Left'
            : heldRef.current.Right === index
              ? 'Right'
              : null;
        return {
          id: spec.id,
          heldBy,
          position: group.position.toArray(),
          tip: tip.toArray(),
          grip: grip.toArray(),
        };
      });
      const hands = (['Left', 'Right'] as HandSide[]).map((side) => {
        const h = world.hands[side];
        return {
          side,
          present: h.present,
          pinchClosed: h.pinchClosed,
          position: [h.position.x, h.position.y, h.position.z],
          pinchPoint: [h.pinchPoint.x, h.pinchPoint.y, h.pinchPoint.z],
          gripForward: [h.gripForward.x, h.gripForward.y, h.gripForward.z],
          palmNormal: [h.palmNormal.x, h.palmNormal.y, h.palmNormal.z],
        };
      });
      return {
        phase: phaseRef.current,
        progress: progressRef.current,
        completed: getProcedureSnapshot().completed,
        woundField: { ...getFieldState() },
        procedureHeldId: getProcedureSnapshot().heldId,
        phaseInstrument:
          SURGICAL_PHASES[
            Math.min(getProcedureSnapshot().phaseIndex, SURGICAL_PHASES.length - 1)
          ]?.instrument ?? null,
        heldInstrument: { ...world.heldInstrument },
        assist: assistRef.current
          ? {
              side: assistRef.current.side,
              index: assistRef.current.index,
              toolId: SURGICAL_INSTRUMENTS[assistRef.current.index].id,
              correct: assistRef.current.correct,
              action: assistRef.current.action,
              progress: Math.min(
                1,
                (performance.now() - assistRef.current.start) / assistRef.current.duration,
              ),
            }
          : null,
        arming: armingStateRef.current,
        focus: world.actionFocus,
        field: FIELD,
        seat: seatDebugRef.current,
        hands,
        instruments,
      };
    };
    // Lets a headless probe advance the real guided-phase handler without
    // waiting for the slow software-rendered instrument animation.
    const finishPhase = () => {
      if (getProcedureSnapshot().completed) return;
      assistRef.current = null;
      assistExitRef.current = { Left: true, Right: true };
      assistArmRef.current = { Left: 0, Right: 0 };
      progressRef.current = 100;
    };
    const debugProbe = Object.assign(probe, { finishPhase });
    (window as unknown as Record<string, unknown>)[key] = debugProbe;
    return () => {
      delete (window as unknown as Record<string, unknown>)[key];
    };
  }, [worldRef]);

  useFrame((_, dt) => {
    const world = worldRef.current;
    const now = performance.now();

    // Pinch edges: grab only the instrument highlighted for the active step.
    // Neighbouring tools stay on the tray, but an imprecise pinch can no longer
    // pick them up instead of the required one.
    const pinchPhase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
    const operationDone =
      phaseRef.current >= SURGICAL_PHASES.length || getProcedureSnapshot().completed;
    const pickRequiredIndex =
      !operationDone && pinchPhase
        ? SURGICAL_INSTRUMENTS.findIndex((item) => item.id === pinchPhase.instrument)
        : -1;
    for (const side of ['Left', 'Right'] as HandSide[]) {
      const hand = world.hands[side];
      const down = hand.pinchClosed && hand.present;
      const wasDown = prevPinchRef.current[side];
      // Grab while the pinch is held, not only on the exact closing frame:
      // pupils often pinch slightly before their hand reaches the tray.
      if (down && heldRef.current[side] == null) {
        let best = -1;
        let bestDistance = GRAB_RADIUS;
        let nearestOther = -1;
        let nearestOtherDistance = GRAB_RADIUS;
        for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
          const spec = SURGICAL_INSTRUMENTS[i];
          if (heldRef.current.Left === i || heldRef.current.Right === i) continue;
          const home = spec.home;
          const palmDistance = instrumentReach(hand.position, home);
          const pinchDistance = instrumentReach(hand.pinchPoint, home);
          const d = Math.min(palmDistance, pinchDistance);
          if (pickRequiredIndex >= 0 && i !== pickRequiredIndex) {
            if (d < nearestOtherDistance) {
              nearestOtherDistance = d;
              nearestOther = i;
            }
            continue;
          }
          if (d < bestDistance) {
            bestDistance = d;
            best = i;
          }
        }
        if (best >= 0) {
          heldRef.current[side] = best;
          assistArmRef.current[side] = 0;
          assistExitRef.current[side] = false;
          wrongToolHintAtRef.current = 0;
          const spec = SURGICAL_INSTRUMENTS[best];
          world.heldInstrument[side] = spec.id;
          playCue('pickup');
          updateProcedure({
            heldId: spec.id,
            heldLabel: spec.label,
            status: 'holding',
            errors: errorsRef.current,
            message: operationDone
              ? `${spec.label} olindi. Operatsiya yakunlandi — qorin ichida mashq qilishingiz mumkin.`
              : `${spec.label} olindi. Uchini 4 burchakli maydon oldiga yaqinlashtiring — ramka yashil bo‘lgach asbob qotib, ishni o‘zi bajaradi.`,
          });
        } else if (
          pickRequiredIndex >= 0 &&
          nearestOther >= 0 &&
          now - wrongToolHintAtRef.current > 1400
        ) {
          // Show a short hint on the panel instead of silently ignoring the
          // pinch; the throttled UI sync below keeps it visible briefly.
          wrongToolHintAtRef.current = now;
        }
      } else if (!down && wasDown) {
          const idx = heldRef.current[side];
        if (idx != null) {
          heldRef.current[side] = null;
          world.heldInstrument[side] = null;
          assistArmRef.current[side] = 0;
          playCue('drop');
          const phase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
          updateProcedure({
            heldId: null,
            heldLabel: null,
            status: 'idle',
            errors: errorsRef.current,
            message: phase.instruction,
          });
        }
      }
      prevPinchRef.current[side] = down;
    }

    // ---- Assisted in-cavity action state machine ----
    // Once a tool is presented at the wound it locks against hand tremor,
    // performs its action automatically and is shown in a camera close-up.
    let assist = assistRef.current;
    if (assist) {
      const assistSide = assist.side;
      const elapsedMs = now - assist.start;
      if (elapsedMs >= assist.duration) {
        if (assist.correct && !getProcedureSnapshot().completed) {
          progressRef.current = 100;
        }
        lastFocusRef.current = {
          side: assistSide,
          toolId: SURGICAL_INSTRUMENTS[assist.index].id,
          toolLabel: SURGICAL_INSTRUMENTS[assist.index].label,
          action: assist.action,
          correct: assist.correct,
        };
        assistExitRef.current[assistSide] = true;
        assistArmRef.current[assistSide] = 0;
        focusUntilRef.current = now + ASSIST.lingerMs;
        assistRef.current = null;
        assist = null;
      }
    }

    let working = false;
    let correctOverField = false;
    let inCavityTool = false;
    let freeAction: string | null = null;
    let heldSide: HandSide | null = null;
    let heldIndex: number | null = null;
    let tipFxColor = '#7dd3fc';
    armingStateRef.current = null;
    let armingInfo: {
      side: HandSide;
      index: number;
      toolId: string;
      toolLabel: string;
      action: string;
      correct: boolean;
      progress: number;
    } | null = null;

    for (const side of ['Left', 'Right'] as HandSide[]) {
      const idx = heldRef.current[side];
      const hand = world.hands[side];
      if (idx == null) continue;
      heldSide = side;
      heldIndex = idx;
      const group = groupRefs.current[idx];
      const spec = SURGICAL_INSTRUMENTS[idx];
      const phase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
      const correct = !!phase && spec.id === phase.instrument;
      const activeAssist =
        assistRef.current && assistRef.current.side === side && assistRef.current.index === idx
          ? assistRef.current
          : null;

      if (activeAssist && group) {
        // Locked: ignore the hand (and its tremor) and play the tool-specific
        // action from the pose captured at the moment of the lock.
        const t = clamp((now - activeAssist.start) / Math.max(1, activeAssist.duration), 0, 1);
        // Ease the motion in and out so nothing snaps at the start or end.
        const envelope = smoothstep(0, 0.1, t) * (1 - smoothstep(0.9, 1, t));
        const motion = sampleActionMotion(spec.id, t);
        assistPos
          .set(motion.px * envelope, motion.py * envelope, motion.pz * envelope)
          .applyQuaternion(activeAssist.baseQuaternion);
        if (activeAssist.insert > 0.0001) {
          // Smoothly advance the instrument into the cavity during the first
          // part of the action, so a tool held just in front of the belly
          // still reaches the tissue.
          assistDir
            .set(0, -activeAssist.insert * smoothstep(0, 0.28, t), 0)
            .applyQuaternion(activeAssist.baseQuaternion);
          assistPos.add(assistDir);
        }
        group.position.copy(activeAssist.basePosition).add(assistPos);
        assistEuler.set(motion.rx * envelope, motion.ry * envelope, motion.rz * envelope);
        assistRot.setFromEuler(assistEuler);
        group.quaternion.copy(activeAssist.baseQuaternion).multiply(assistRot);
        group.scale.setScalar(lerp(group.scale.x, 1, 0.25));
        group.updateWorldMatrix(true, false);
        workingTip.set(0, spec.tipY * spec.scale, 0).applyMatrix4(group.matrixWorld);
        if (activeAssist.correct && !getProcedureSnapshot().completed) {
          // Drive the guided phase from the automatic action, capped just
          // below 100 so the completion handler can advance cleanly.
          progressRef.current = Math.min(
            99,
            activeAssist.startProgress + (100 - activeAssist.startProgress) * t,
          );
          working = true;
          correctOverField = true;
          updateFieldFromAction(phase?.id, progressRef.current / 100);
        }
        inCavityTool = true;
        tipFxColor = spec.accent;
        activeTip.copy(workingTip);
      } else {
        // Seat the instrument's physical handle between the thumb and index tip.
        // Negative local Y is the working end, so it points along the natural
        // wrist -> fingertips direction of the hand.
        anchor.set(
          hand.present ? hand.pinchPoint.x : hand.position.x,
          hand.present ? hand.pinchPoint.y : hand.position.y,
          hand.present ? hand.pinchPoint.z : hand.position.z,
        );
        forward.set(hand.gripForward.x, hand.gripForward.y, hand.gripForward.z);
        if (forward.lengthSq() < 0.0001) forward.set(0, -1, 0);
        forward.normalize();

        // Wound-aim assist: while the gripped instrument is over the open
        // four-corner field, pitch its working end down into the belly. Without
        // this a flat hand keeps a 20 cm instrument horizontal and the tip can
        // never reach the tissue, which made the operation feel impossible with
        // a webcam.
        const overField =
          anchor.x >= FIELD_TRIGGER.minX &&
          anchor.x <= FIELD_TRIGGER.maxX &&
          anchor.z >= FIELD_TRIGGER.minZ &&
          anchor.z <= FIELD_TRIGGER.maxZ;
        if (anchor.y > CAVITY.floorY + 0.018) {
          const lateralDistance = Math.hypot(anchor.x - CAVITY.x, anchor.z - CAVITY.z);
          const aimAssist = overField
            ? 0.96
            : clamp((0.44 - lateralDistance) / 0.24, 0, 1) * 0.9;
          if (aimAssist > 0.001) {
            aimTarget.set(CAVITY.x, CAVITY.floorY + 0.012, CAVITY.z);
            aimDir.copy(aimTarget).sub(anchor);
            if (aimDir.lengthSq() > 1e-5) {
              aimDir.normalize();
              forward.lerp(aimDir, aimAssist).normalize();
            }
          }
        }

        palm.set(hand.palmNormal.x, hand.palmNormal.y, hand.palmNormal.z);
        if (palm.lengthSq() < 0.0001) palm.set(0, 0, 1);
        palm.normalize();

        // Local +Y is the handle end near the wrist; local -Y is the working end.
        yAxis.copy(forward).multiplyScalar(-1);
        // Pick the natural roll for each instrument family (see spec.roll).
        lateral.crossVectors(forward, palm);
        if (lateral.lengthSq() < 0.0004) lateral.set(1, 0, 0);
        lateral.normalize();
        if (spec.roll === 'lateral') zAxis.copy(lateral);
        else if (spec.roll === 'anti-palm') zAxis.copy(palm).multiplyScalar(-1);
        else zAxis.copy(palm);
        zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis));
        if (zAxis.lengthSq() < 0.0004) zAxis.set(0, 0, 1);
        zAxis.normalize();
        xAxis.crossVectors(yAxis, zAxis).normalize();
        basis.makeBasis(xAxis, yAxis, zAxis);
        targetQuat.setFromRotationMatrix(basis);

        gripLocal.set(0, spec.gripY, 0).applyQuaternion(targetQuat);
        vec.copy(anchor).sub(gripLocal);
        if (group) {
          const k = 1 - Math.exp(-dt / 0.026);
          group.position.x = lerp(group.position.x, vec.x, k);
          // Let the handle follow the hand down to the cavity rim instead of
          // stopping 2.5 cm above the drape.
          group.position.y = lerp(group.position.y, Math.max(INSTRUMENT_MIN_Y, vec.y), k);
          group.position.z = lerp(group.position.z, vec.z, k);
          quat.copy(group.quaternion).slerp(targetQuat, k);
          group.quaternion.copy(quat);
          group.scale.setScalar(lerp(group.scale.x, 1, 0.2));
          if (import.meta.env.DEV) {
            seatDebugRef.current[side] = [
              now,
              dt,
              vec.x,
              vec.y,
              vec.z,
              group.position.x,
              group.position.y,
              group.position.z,
              anchor.x,
              anchor.y,
              anchor.z,
              hand.position.x,
              hand.position.y,
              hand.position.z,
            ];
          }
        }

        // Grade the interaction on the working end (blade / jaws / pad), not on
        // the wrist: the instrument must actually be down inside the cavity.
        workingTip
          .copy(anchor)
          .addScaledVector(forward, Math.max(0.01, spec.gripY - spec.tipY * spec.scale));
        const inCavity = isInCavity(workingTip);
        if (inCavity && correct) correctOverField = true;

        // A pinched tool is only "presented" when it hovers over the drape
        // opening. The correct step additionally requires its working end to
        // reach the recessed field; hovering flat above the belly is shown as
        // an amber pre-aim cue but does not start the operation.
        const presented = hand.present && hand.pinchClosed && isPresentedAtWound(anchor);
        const aimedAtTissue =
          hand.present && hand.pinchClosed && (inCavity || isAtWoundTarget(workingTip));
        const canLock =
          hand.present && hand.pinchClosed && (correct ? aimedAtTissue : presented);

        if (inCavity && hand.pinchClosed) {
          inCavityTool = true;
          tipFxColor = spec.accent;
          activeTip.copy(workingTip);
        }
        if (presented) {
          inCavityTool = true;
          tipFxColor = spec.accent;
          activeTip.copy(workingTip);
        }
        if (presented && correct && !aimedAtTissue && !assistRef.current) {
          freeAction = `${spec.label}: uchini yara ichiga tushiring…`;
        }

        // Hold the aimed tool steady -> brief pre-lock cue -> locked automatic
        // action. The re-lock guard prevents an immediate repeat until the tool
        // leaves the wound or is released.
        if (!canLock) {
          assistExitRef.current[side] = false;
        }
        if (canLock && !assistRef.current && !assistExitRef.current[side]) {
          assistArmRef.current[side] += Math.min(dt, 0.1);
          if (assistArmRef.current[side] < ASSIST.armSeconds) {
            armingInfo = {
              side,
              index: idx,
              toolId: spec.id,
              toolLabel: spec.label,
              action: correct ? phase.action : TOOL_ACTIONS[spec.id],
              correct,
              progress: clamp(assistArmRef.current[side] / ASSIST.armSeconds, 0, 1),
            };
          }
        } else if (!assistRef.current) {
          assistArmRef.current[side] = 0;
        }

        if (
          assistArmRef.current[side] >= ASSIST.armSeconds &&
          !assistRef.current &&
          group
        ) {
          const isCorrect = correct && !getProcedureSnapshot().completed;
          const duration =
            (isCorrect ? ASSIST.workSeconds : ASSIST.freeSeconds) * 1000;
          const action = isCorrect ? phase.action : TOOL_ACTIONS[spec.id];
          if (isCorrect) {
            playCue(INSTRUMENT_CUE[spec.id]);
          } else if (now > errorCueAtRef.current) {
            // Wrong tool locked on the field: count it once and let the patient
            // monitor show the physiological response.
            errorCueAtRef.current = now + 1500;
            errorsRef.current += 1;
            // A wrong instrument in the wound causes a small, visible bleed and
            // a lasting bruise; the vitals react to this through field state.
            registerTissueError();
            playCue('error');
          }
          assistRef.current = {
            side,
            index: idx,
            correct: isCorrect,
            action,
            start: now,
            duration,
            startProgress: progressRef.current,
            basePosition: group.position.clone(),
            baseQuaternion: group.quaternion.clone(),
            // If the tool is still above the rim, let the locked action carry
            // the working end down to the tissue instead of asking the pupil
            // to find the exact depth with a webcam.
            insert: clamp(workingTip.y - (CAVITY.rimY - 0.022), 0, 0.24),
          };
          lastFocusRef.current = {
            side,
            toolId: spec.id,
            toolLabel: spec.label,
            action,
            correct: isCorrect,
          };
          focusUntilRef.current = now + duration + ASSIST.lingerMs;
          assistArmRef.current[side] = 0;
        } else if (!assistRef.current && inCavity && hand.pinchClosed) {
          if (correct && !getProcedureSnapshot().completed) {
            working = true;
            // Integrate on a bounded step so a long frame (tab switch, slow
            // GPU) cannot fast-forward an entire phase in one go.
            progressRef.current = Math.min(
              100,
              progressRef.current + Math.min(dt, 0.2) * 48,
            );
            updateFieldFromAction(phase?.id, progressRef.current / 100);
          } else {
            freeAction = `${spec.label}: ${TOOL_ACTIONS[spec.id]}…`;
          }
        }
      }
    }

    armingStateRef.current = armingInfo;

    // Small glowing action point at the working end while it is inside the
    // cavity. This gives immediate feedback for every instrument, including
    // the free-practice tools that do not advance the guided phase.
    if (tipFxRef.current && tipFxMatRef.current) {
      tipFxRef.current.visible = inCavityTool;
      if (inCavityTool) {
        tipFxRef.current.position.copy(activeTip);
        const pulse = 0.5 + Math.sin(now * 0.009) * 0.5;
        tipFxMatRef.current.color.set(tipFxColor);
        tipFxMatRef.current.opacity = 0.3 + pulse * 0.3;
      }
    }

    // Completed phase -> return instrument to the tray and advance.
    if (progressRef.current >= 100 && phaseRef.current < SURGICAL_PHASES.length) {
      const phase = SURGICAL_PHASES[phaseRef.current];
      usedRef.current = [...usedRef.current, phase.instrument];
      applyPhaseOutcome(phase?.id, getFieldState());
      playCue('success');
      if (heldSide) {
        heldRef.current[heldSide] = null;
        world.heldInstrument[heldSide] = null;
      }
      progressRef.current =
        phaseRef.current + 1 >= SURGICAL_PHASES.length ? 100 : 0;
      phaseRef.current += 1;
      if (phaseRef.current >= SURGICAL_PHASES.length) {
        updateProcedure({
          phaseIndex: SURGICAL_PHASES.length,
          progress: 100,
          heldId: null,
          heldLabel: null,
          status: 'complete',
          completed: true,
          used: [...usedRef.current],
          errors: errorsRef.current,
          message: 'Operatsiya muvaffaqiyatli yakunlandi. Bemor barqaror.',
        });
      } else {
        const next = SURGICAL_PHASES[phaseRef.current];
        updateProcedure({
          phaseIndex: phaseRef.current,
          progress: 0,
          heldId: null,
          heldLabel: null,
          status: 'idle',
          used: [...usedRef.current],
          errors: errorsRef.current,
          message: `Keyingi bosqich: ${next.instruction}`,
        });
      }
      heldSide = null;
      heldIndex = null;
    }

    // Proximity feedback: only the highlighted instrument glows and lifts while
    // an operation is in progress, so the hand is drawn to the one that can
    // actually be picked. Other tools stay visible but do not react.
    const activePhase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
    const requiredIndex = activePhase
      ? SURGICAL_INSTRUMENTS.findIndex((item) => item.id === activePhase.instrument)
      : -1;
    const procedureDone =
      phaseRef.current >= SURGICAL_PHASES.length || getProcedureSnapshot().completed;
    const selectableIndex = procedureDone ? -1 : requiredIndex;
    const hover = hoverRef.current;
    for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) hover[i] = 0;
    for (const side of ['Left', 'Right'] as HandSide[]) {
      const hand = world.hands[side];
      if (!hand.present || heldRef.current[side] != null) continue;
      for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
        if (selectableIndex >= 0 && i !== selectableIndex) continue;
        if (heldRef.current.Left === i || heldRef.current.Right === i) continue;
        const home = SURGICAL_INSTRUMENTS[i].home;
        const palmDistance = instrumentReach(hand.position, home);
        const pinchDistance = instrumentReach(hand.pinchPoint, home);
        const d = Math.min(palmDistance, pinchDistance);
        if (d < HOVER_RADIUS) {
          hover[i] = Math.max(hover[i], 1 - d / HOVER_RADIUS);
        }
      }
    }

    // Return unused / released SURGICAL_INSTRUMENTS to their tray homes.
    const requiredPulse = 0.5 + Math.sin(now * 0.004) * 0.5;
    for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
      const isHeld = heldRef.current.Left === i || heldRef.current.Right === i;
      const required =
        i === selectableIndex && !usedRef.current.includes(SURGICAL_INSTRUMENTS[i].id);
      const inactive = !procedureDone && !required;
      const guide = guideMatsRef.current[i];
      if (guide) {
        guide.opacity = lerp(
          guide.opacity,
          isHeld
            ? 0
            : required
              ? 0.55 + requiredPulse * 0.35
              : inactive
                ? 0.12
                : 0.34 + hover[i] * 0.6,
          0.16,
        );
        guide.color.set(
          required
            ? '#7dd3fc'
            : inactive
              ? '#64748b'
              : hover[i] > 0.45
                ? '#e0f7ff'
                : SURGICAL_INSTRUMENTS[i].accent,
        );
      }
      const guideMesh = guideMeshesRef.current[i];
      if (guideMesh) {
        const targetScale =
          (inactive ? 0.94 : 1) + hover[i] * 0.28 + (required ? 0.18 + requiredPulse * 0.12 : 0);
        guideMesh.scale.setScalar(lerp(guideMesh.scale.x, targetScale, 0.18));
      }
      if (heldRef.current.Left === i || heldRef.current.Right === i) continue;
      const group = groupRefs.current[i];
      if (!group) continue;
      const item = SURGICAL_INSTRUMENTS[i];
      const k = 1 - Math.exp(-dt / 0.07);
      group.position.x = lerp(group.position.x, item.home[0], k);
      group.position.y = lerp(group.position.y, item.home[1] + hover[i] * 0.018, k);
      group.position.z = lerp(group.position.z, item.home[2], k);
      homeEuler.set(...HOME_ROTATION(item.angle));
      homeQuat.setFromEuler(homeEuler);
      group.quaternion.slerp(homeQuat, k);
      group.scale.setScalar(lerp(group.scale.x, 1 + hover[i] * 0.05, 0.16));
    }

    // Articulate the jaws/rings while an instrument is doing its action. The
    // rest angle is captured once when the group mounts, so the motion is a
    // small, believable opening around the authored pose.
    const articulateAssist = assistRef.current;
    const articulateIndex =
      articulateAssist?.index ?? (inCavityTool && heldIndex != null ? heldIndex : null);
    const articulateT = articulateAssist
      ? clamp((now - articulateAssist.start) / Math.max(1, articulateAssist.duration), 0, 1)
      : 0;
    for (let i = 0; i < partRefs.current.length; i++) {
      const entry = partRefs.current[i];
      if (!entry) continue;
      const active = articulateIndex === i;
      let target = 0;
      if (active) {
        const free = Math.abs(Math.sin(now * 0.004));
        if (entry.kind === 'scissors') {
          target = 0.05 + (articulateAssist ? Math.abs(Math.sin(articulateT * Math.PI * 5)) * 0.1 : free * 0.04);
        } else if (entry.kind === 'forceps') {
          target = 0.025 + (articulateAssist ? Math.abs(Math.sin(articulateT * Math.PI * 4)) * 0.095 : free * 0.035);
        } else if (entry.kind === 'hemostat') {
          // Open, then snap onto the vessel and hold compression.
          const clampMotion = articulateAssist
            ? Math.max(0, Math.sin(articulateT * Math.PI)) * 0.11
            : free * 0.03;
          target = 0.012 + clampMotion;
        } else if (entry.kind === 'needle_holder') {
          target = 0.012 + (articulateAssist ? Math.abs(Math.sin(articulateT * Math.PI * 6)) * 0.032 : free * 0.012);
        }
      }
      entry.open = lerp(entry.open, target, 1 - Math.exp(-dt / 0.05));
      if (entry.jawA) {
        entry.jawA.rotation.z = (entry.jawA.userData.jawBase ?? 0) + entry.open;
      }
      if (entry.jawB) {
        entry.jawB.rotation.z = (entry.jawB.userData.jawBase ?? 0) - entry.open;
      }
    }

    // Live field ring feedback. While a tool is arming, the rim turns amber
    // and a second ring closes in on the wound: this is the visible "hold
    // steady, the hand is about to lock" cue before the automatic action.
    const arming = armingStateRef.current;
    if (fieldRingRef.current && fieldRingMeshRef.current) {
      const active = working || correctOverField || !!arming;
      const pulse = 0.5 + Math.sin(now * 0.006) * 0.18;
      const armingPulse = 0.5 + Math.sin(now * 0.018) * 0.5;
      fieldRingRef.current.color.set(
        working ? '#34d399' : arming ? '#fbbf24' : active ? '#38bdf8' : '#64748b',
      );
      fieldRingRef.current.opacity = lerp(
        fieldRingRef.current.opacity,
        arming ? 0.45 + armingPulse * 0.4 : active ? pulse : 0.18,
        0.15,
      );
      fieldRingMeshRef.current.scale.setScalar(
        lerp(fieldRingMeshRef.current.scale.x, active ? 1.06 : 1, 0.12),
      );
    }
    if (armRingMeshRef.current && armRingMatRef.current) {
      if (arming) {
        const p = clamp(arming.progress, 0, 1);
        armRingMeshRef.current.visible = true;
        armRingMeshRef.current.scale.setScalar(lerp(1.85, 1.02, p));
        armRingMatRef.current.opacity = 0.3 + p * 0.55;
      } else {
        armRingMeshRef.current.visible = false;
      }
    }

    // The four-corner field outline is the main target: cyan while a tool is
    // held, amber while it arms, green while the automatic action runs.
    const outlinePulse = 0.5 + Math.sin(now * 0.012) * 0.5;
    fieldOutlineMat.color.set(
      assistRef.current ? '#34d399' : arming ? '#fbbf24' : heldSide ? '#7dd3fc' : '#64748b',
    );
    fieldOutlineMat.opacity = lerp(
      fieldOutlineMat.opacity,
      assistRef.current ? 0.9 : arming ? 0.65 + outlinePulse * 0.3 : heldSide ? 0.34 : 0.14,
      0.16,
    );

    // Close-up camera focus follows the assisted action, then lingers briefly
    // so the pupil can see the finished result before the view returns.
    const focusAssist = assistRef.current;
    if (focusAssist) {
      const focusSpec = SURGICAL_INSTRUMENTS[focusAssist.index];
      world.actionFocus = {
        active: true,
        side: focusAssist.side,
        position: ACTION_CAMERA_POSITION,
        target: ACTION_CAMERA_TARGET,
        toolId: focusSpec.id,
        toolLabel: focusSpec.label,
        action: focusAssist.action,
        correct: focusAssist.correct,
        progress: clamp(
          (now - focusAssist.start) / Math.max(1, focusAssist.duration),
          0,
          1,
        ),
      };
    } else if (lastFocusRef.current && now < focusUntilRef.current) {
      world.actionFocus = {
        active: true,
        ...lastFocusRef.current,
        position: ACTION_CAMERA_POSITION,
        target: ACTION_CAMERA_TARGET,
        progress: 1,
      };
    } else if (world.actionFocus) {
      world.actionFocus = null;
    }

    // Throttled UI sync (does not re-render React every frame).
    if (now - lastUiRef.current > 130) {
      lastUiRef.current = now;
      const phase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
      const heldSpec = heldIndex != null ? SURGICAL_INSTRUMENTS[heldIndex] : null;
      const completed = getProcedureSnapshot().completed;
      const assistSnapshot = focusAssist
        ? {
            toolId: SURGICAL_INSTRUMENTS[focusAssist.index].id,
            toolLabel: SURGICAL_INSTRUMENTS[focusAssist.index].label,
            action: focusAssist.action,
            correct: focusAssist.correct,
            progress: clamp(
              (now - focusAssist.start) / Math.max(1, focusAssist.duration),
              0,
              1,
            ),
            phase: 'active' as const,
          }
        : armingInfo
          ? {
              toolId: armingInfo.toolId,
              toolLabel: armingInfo.toolLabel,
              action: armingInfo.action,
              correct: armingInfo.correct,
              progress: armingInfo.progress,
              phase: 'arming' as const,
            }
          : lastFocusRef.current && now < focusUntilRef.current
            ? {
                toolId: lastFocusRef.current.toolId,
                toolLabel: lastFocusRef.current.toolLabel,
                action: lastFocusRef.current.action,
                correct: lastFocusRef.current.correct,
                progress: 1,
                phase: 'active' as const,
              }
            : null;
      let message = phase?.instruction ?? 'Operatsiya yakunlandi.';
      let status: 'idle' | 'holding' | 'working' | 'complete' = 'idle';
      const wrongToolHint =
        !completed &&
        !heldSpec &&
        !assistSnapshot &&
        now - wrongToolHintAtRef.current < 1600
          ? `Bu bosqichda faqat ${phase?.instrumentLabel ?? 'ko‘rsatilgan asbob'} ni oling.`
          : null;
      if (assistSnapshot) {
        status = 'working';
        message =
          assistSnapshot.phase === 'arming'
            ? `Qotishga tayyorlanmoqda — ${assistSnapshot.toolLabel} uchini 4 burchakli maydon oldida bir joyda ushlab turing…`
            : assistSnapshot.correct
              ? `Qo‘l qotirildi — ${assistSnapshot.toolLabel}: ${assistSnapshot.action}…`
              : `${assistSnapshot.toolLabel}: ${assistSnapshot.action} (mashq rejimi)…`;
      } else if (completed) {
        status = 'complete';
        message = 'Operatsiya muvaffaqiyatli yakunlandi. Bemor barqaror. Qorin ichida istalgan asbobni mashq qilish mumkin.';
      } else if (working) {
        status = 'working';
        message = `Bajarilmoqda — ${phase?.action ?? phase?.label ?? ''}…`;
      } else if (freeAction) {
        status = 'working';
        message = freeAction;
      } else if (wrongToolHint) {
        message = wrongToolHint;
      } else if (heldSpec) {
        status = 'holding';
        message =
          heldSpec.id === phase?.instrument
            ? `${heldSpec.label} qo‘lda. Uchini 4 burchakli maydon oldiga yaqinlashtiring — ramka yashil bo‘lgach asbob qotib, ishni o‘zi bajaradi.`
            : `Bu bosqich uchun ${phase?.instrumentLabel ?? ''} kerak. ${heldSpec.label} bilan qorin ichida mashq qilishingiz mumkin.`;
      }
      const progress = completed ? 100 : Math.round(progressRef.current);
      const current = getProcedureSnapshot();
      const liveField = getFieldState();
      const fieldChanged =
        Math.abs(current.field.bleed - liveField.bleed) > 0.01 ||
        Math.abs(current.field.exposure - liveField.exposure) > 0.01 ||
        Math.abs(current.field.cleanliness - liveField.cleanliness) > 0.01 ||
        Math.abs(current.field.trauma - liveField.trauma) > 0.01;
      if (
        fieldChanged ||

        current.progress !== progress ||
        current.status !== status ||
        current.heldId !== (heldSpec?.id ?? null) ||
        current.heldLabel !== (heldSpec?.label ?? null) ||
        current.message !== message ||
        current.phaseIndex !== Math.min(phaseRef.current, SURGICAL_PHASES.length) ||
        current.completed !== completed ||
        current.errors !== errorsRef.current ||
        current.used.length !== usedRef.current.length ||
        (current.assist?.toolId ?? null) !== (assistSnapshot?.toolId ?? null) ||
        (current.assist?.correct ?? null) !== (assistSnapshot?.correct ?? null) ||
        (current.assist?.phase ?? null) !== (assistSnapshot?.phase ?? null) ||
        (current.assist?.progress ?? null) !== (assistSnapshot?.progress ?? null)
      ) {
        updateProcedure({
          phaseIndex: Math.min(phaseRef.current, SURGICAL_PHASES.length),
          progress,
          heldId: heldSpec?.id ?? null,
          heldLabel: heldSpec?.label ?? null,
          status,
          message,
          completed,
          errors: errorsRef.current,
          used: [...usedRef.current],
          assist: assistSnapshot,
        });
      }
    }
  });

  return (
    <group>
      <SurgicalInstrumentTable />
      {/* Sterile tray guide rings + required-tool marker. */}
      {SURGICAL_INSTRUMENTS.map((item, index) => {
        const required = item.id === requiredInstrumentId;
        return (
          <group key={`guide-${item.id}`}>
            <mesh
              ref={(node) => {
                guideMeshesRef.current[index] = node;
              }}
              position={[item.home[0], SURGICAL_TABLE.matY + 0.0015, item.home[2]]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[0.032, 0.044, 22]} />
              <meshBasicMaterial
                ref={(node) => {
                  guideMatsRef.current[index] = node;
                }}
                color={item.accent}
                transparent
                opacity={0.4}
                depthWrite={false}
              />
            </mesh>
            {required && (
              <group position={[item.home[0], SURGICAL_TABLE.matY + 0.14, item.home[2]]}>
                <RequiredToolBadge label={item.label} accent="#7dd3fc" />
                <mesh position={[0, -0.0755, 0]}>
                  <cylinderGeometry args={[0.0016, 0.0016, 0.069, 8]} />
                  <meshBasicMaterial color="#7dd3fc" transparent opacity={0.85} />
                </mesh>
                <mesh position={[0, -0.11, 0]}>
                  <sphereGeometry args={[0.005, 10, 10]} />
                  <meshBasicMaterial color="#7dd3fc" transparent opacity={0.95} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {SURGICAL_INSTRUMENTS.map((item, index) => (
        <group
          key={item.id}
          ref={(node) => {
            groupRefs.current[index] = node;
          }}
          position={item.home}
          rotation={HOME_ROTATION(item.angle)}
        >
          <group scale={item.scale}>
            <InstrumentMesh
              kind={item.id}
              steel={steel}
              accent={item.accent}
              index={index}
              onPart={registerPart}
            />
          </group>
        </group>
      ))}

      {/* Four-corner sterile field outline. This is the rectangular opening the
          pupil aims at: cyan when a tool is held, amber while arming, green
          while the assisted action is working. */}
      <group position={[FIELD_OPENING.centerX, 0.486, FIELD_OPENING.centerZ]}>
        <mesh position={[0, 0, -FIELD_OPENING.halfD]} material={fieldOutlineMat}>
          <boxGeometry args={[FIELD_OPENING.halfW * 2, 0.0018, 0.0038]} />
        </mesh>
        <mesh position={[0, 0, FIELD_OPENING.halfD]} material={fieldOutlineMat}>
          <boxGeometry args={[FIELD_OPENING.halfW * 2, 0.0018, 0.0038]} />
        </mesh>
        <mesh position={[-FIELD_OPENING.halfW, 0, 0]} material={fieldOutlineMat}>
          <boxGeometry args={[0.0038, 0.0018, FIELD_OPENING.halfD * 2]} />
        </mesh>
        <mesh position={[FIELD_OPENING.halfW, 0, 0]} material={fieldOutlineMat}>
          <boxGeometry args={[0.0038, 0.0018, FIELD_OPENING.halfD * 2]} />
        </mesh>
      </group>

      {/* Active surgical field indicator: a slim ring on the cavity rim. */}
      <mesh ref={fieldRingMeshRef} position={[FIELD.x, CAVITY.rimY + 0.0035, FIELD.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.15, 0.17, 48]} />
        <meshBasicMaterial ref={fieldRingRef} color="#64748b" transparent opacity={0.2} depthWrite={false} />
      </mesh>

      {/* Pre-lock cue: an amber ring closes in on the wound while the tool is
          arming, then disappears when the automatic action locks. */}
      <mesh
        ref={armRingMeshRef}
        visible={false}
        position={[FIELD.x, CAVITY.rimY + 0.0085, FIELD.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.155, 0.166, 48]} />
        <meshBasicMaterial
          ref={armRingMatRef}
          color="#fbbf24"
          transparent
          opacity={0.4}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Working-end action point inside the cavity. */}
      <group ref={tipFxRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.014, 0.023, 24]} />
          <meshBasicMaterial
            ref={tipFxMatRef}
            color="#7dd3fc"
            transparent
            opacity={0.5}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.0065, 10, 8]} />
          <meshBasicMaterial color="#e0f7ff" transparent opacity={0.75} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
