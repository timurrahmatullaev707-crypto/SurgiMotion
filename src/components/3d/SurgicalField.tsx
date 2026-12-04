import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { HandSide } from '../../types';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { lerp } from '../../utils/math';
import { getMedicalFabricTexture } from '../../utils/textures';
import {
  SURGICAL_INSTRUMENTS,
  SURGICAL_TABLE,
  type SurgicalInstrumentId,
} from '../../data/surgicalInstruments';
import {
  SURGICAL_PHASES,
  getProcedureSnapshot,
  resetProcedure,
  subscribeProcedureReset,
  useProcedureSnapshot,
  updateProcedure,
} from '../../simulation/procedure';

const FIELD = { x: -0.12, z: 0, radius: 0.4 };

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
    <group position={[-0.13, 0.492, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.19, 0.008, 0.115]} />
        <meshStandardMaterial color="#eef3f3" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.004, 0]}>
        <boxGeometry args={[0.15, 0.005, 0.075]} />
        <meshStandardMaterial color="#dbe5e6" roughness={0.97} />
      </mesh>
      {[-0.105, 0.105].map((x) => (
        <mesh key={`tape-${x}`} position={[x, 0.003, 0]}>
          <boxGeometry args={[0.045, 0.003, 0.14]} />
          <meshStandardMaterial color="#f5f0e6" roughness={0.9} transparent opacity={0.9} />
        </mesh>
      ))}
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
  const filmMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#d8f1f5',
        transparent: true,
        opacity: 0.16,
        roughness: 0.08,
        metalness: 0,
        clearcoat: 0.8,
        depthWrite: false,
      }),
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
      filmMat.dispose();
      steelMat.dispose();
      gauzeMat.dispose();
    },
    [drapeMat, darkMat, filmMat, steelMat, gauzeMat],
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

      {/* Fenestration border and clear incise film */}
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
      <mesh position={[-0.12, 0.477, 0]} material={filmMat} renderOrder={2}>
        <boxGeometry args={[0.39, 0.0015, 0.35]} />
      </mesh>

      {/* Subtle incision line — educational, not graphic */}
      <mesh position={[-0.13, 0.4805, 0]}>
        <boxGeometry args={[0.17, 0.0025, 0.009]} />
        <meshStandardMaterial color="#7a2630" roughness={0.55} />
      </mesh>
      <mesh position={[-0.13, 0.4802, 0]} rotation={[0, 0, 0.06]}>
        <boxGeometry args={[0.15, 0.0015, 0.026]} />
        <meshStandardMaterial color="#8d3d43" roughness={0.7} transparent opacity={0.45} />
      </mesh>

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
        opacity: 0.78,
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

  useEffect(
    () => () => {
      capMat.dispose();
      maskMat.dispose();
      strapMat.dispose();
      electrodeMat.dispose();
    },
    [capMat, maskMat, strapMat, electrodeMat],
  );

  return (
    <group>
      {/* Sterile surgical cap over the crown, leaving the face exposed */}
      <mesh position={[-0.92, 0.441, 0]} scale={[0.048, 0.035, 0.088]} castShadow material={capMat}>
        <sphereGeometry args={[1, 28, 20]} />
      </mesh>
      <mesh position={[-0.884, 0.442, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.62, 1]}>
        <torusGeometry args={[0.084, 0.006, 8, 30]} />
        <meshStandardMaterial color="#3f7a89" roughness={0.85} />
      </mesh>

      {/* Anaesthesia face mask + head strap */}
      <mesh position={[-0.805, 0.452, 0]} scale={[0.045, 0.023, 0.07]} castShadow material={maskMat}>
        <sphereGeometry args={[1, 24, 18]} />
      </mesh>
      <mesh position={[-0.805, 0.452, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.58, 1]} material={strapMat}>
        <torusGeometry args={[0.066, 0.005, 8, 28]} />
      </mesh>
      <mesh position={[-0.84, 0.446, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.64, 1]} material={strapMat}>
        <torusGeometry args={[0.09, 0.004, 8, 30]} />
      </mesh>
      <mesh position={[-0.782, 0.464, 0.088]} rotation={[Math.PI / 2, 0, 0]} material={strapMat}>
        <cylinderGeometry args={[0.012, 0.012, 0.055, 12]} />
      </mesh>

      {/* Corrugated breathing circuit from the mask towards the anaesthesia machine */}
      <Tube
        points={[
          [-0.782, 0.464, 0.112],
          [-0.82, 0.466, 0.14],
          [-0.89, 0.456, 0.13],
          [-0.98, 0.442, 0.01],
          [-1.03, 0.432, -0.22],
        ]}
        color="#bccbd1"
        radius={0.016}
        segments={40}
      />

      {/* ECG electrodes and leads on the exposed upper chest */}
      {[
        { z: -0.115, color: '#dc2626' },
        { z: 0.0, color: '#16a34a' },
        { z: 0.115, color: '#111827' },
      ].map((item, index) => (
        <group key={`ecg-${index}`} position={[-0.535, 0.469, item.z]}>
          <mesh material={electrodeMat} castShadow>
            <cylinderGeometry args={[0.019, 0.022, 0.007, 18]} />
          </mesh>
          <mesh position={[0, 0.006, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.004, 12]} />
            <meshStandardMaterial color={item.color} roughness={0.4} metalness={0.35} />
          </mesh>
          <Tube
            points={[
              [-0.535, 0.474, item.z],
              [-0.58, 0.478, item.z * 1.25],
              [-0.625, 0.48, 0.28],
            ]}
            color={item.color}
            radius={0.0035}
            segments={18}
          />
        </group>
      ))}
      <mesh position={[-0.64, 0.482, 0.29]} rotation={[0, 0.3, 0.2]} material={electrodeMat} castShadow>
        <boxGeometry args={[0.05, 0.014, 0.032]} />
      </mesh>

      {/* Pulse oximeter probe on the patient's right hand, resting by the side */}
      <group position={[0.2, 0.463, 0.33]} rotation={[0, 0.4, 0.15]}>
        <mesh material={electrodeMat} castShadow>
          <boxGeometry args={[0.045, 0.018, 0.03]} />
        </mesh>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.036, 0.006, 0.024]} />
          <meshStandardMaterial color="#0ea5e9" emissive="#0ea5e9" emissiveIntensity={0.4} />
        </mesh>
      </group>

      {/* IV line from the drip pole to the patient's left forearm */}
      <Tube
        points={[
          [-1.23, 0.4, -0.82],
          [-1.08, 0.43, -0.7],
          [-0.78, 0.46, -0.52],
          [-0.38, 0.47, -0.4],
          [0.05, 0.475, -0.34],
        ]}
        color="#bfe3ea"
        radius={0.0045}
        segments={36}
      />
      <group position={[0.11, 0.476, -0.33]} rotation={[0, 0.3, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.055, 0.008, 0.042]} />
          <meshPhysicalMaterial color="#d8f1f5" transparent opacity={0.42} roughness={0.16} clearcoat={0.6} />
        </mesh>
        <mesh position={[-0.018, 0.006, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.006, 0.008, 0.038, 8]} />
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

function InstrumentMesh({
  kind,
  steel,
  accent,
}: {
  kind: InstrumentKind;
  steel: THREE.Material;
  accent: string;
}) {
  const accentMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: accent, metalness: 0.55, roughness: 0.32 }),
    [accent],
  );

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
        {[0.16, -0.16].map((angle) => (
          <group key={angle} rotation={[0, 0, angle]} position={[0, 0.055, 0]}>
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
        {[0.045, -0.045].map((x) => (
          <group key={x} rotation={[0, 0, x]}>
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
        {[0.05, -0.05].map((x) => (
          <group key={x} rotation={[0, 0, x]}>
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
        {[0.01, -0.01].map((x) => (
          <mesh key={x} position={[x, -0.17, 0]} castShadow material={steel}>
            <boxGeometry args={[0.012, 0.06, 0.012]} />
          </mesh>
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

function distance3(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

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

export function SurgicalInstruments({ worldRef }: { worldRef: MutableRefObject<WorldState> }) {
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const heldRef = useRef<Record<HandSide, number | null>>({ Left: null, Right: null });
  const prevPinchRef = useRef<Record<HandSide, boolean>>({ Left: false, Right: false });
  const phaseRef = useRef(0);
  const progressRef = useRef(0);
  const usedRef = useRef<string[]>([]);
  const lastUiRef = useRef(0);
  const fieldRingRef = useRef<THREE.MeshBasicMaterial>(null);
  const fieldRingMeshRef = useRef<THREE.Mesh>(null);

  const leftOffset = useMemo(() => new THREE.Vector3(-0.035, -0.08, 0.12), []);
  const rightOffset = useMemo(() => new THREE.Vector3(0.035, -0.08, 0.12), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const vec = useMemo(() => new THREE.Vector3(), []);

  const steel = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d6e2e7',
        metalness: 0.94,
        roughness: 0.18,
      }),
    [],
  );
  useEffect(() => () => steel.dispose(), [steel]);

  useEffect(() => {
    const resetLocal = () => {
      heldRef.current = { Left: null, Right: null };
      prevPinchRef.current = { Left: false, Right: false };
      phaseRef.current = 0;
      progressRef.current = 0;
      usedRef.current = [];
      lastUiRef.current = 0;
      for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
        const group = groupRefs.current[i];
        if (!group) continue;
        const item = SURGICAL_INSTRUMENTS[i];
        group.position.set(...item.home);
        group.rotation.set(...HOME_ROTATION(item.angle));
      }
    };
    const unsubscribe = subscribeProcedureReset(resetLocal);
    resetProcedure();
    return () => {
      unsubscribe();
    };
  }, []);

  useFrame((_, dt) => {
    const world = worldRef.current;
    const now = performance.now();

    // Pinch edges: grab the nearest free instrument from the front table.
    for (const side of ['Left', 'Right'] as HandSide[]) {
      const hand = world.hands[side];
      const down = hand.pinchClosed && hand.present;
      const wasDown = prevPinchRef.current[side];
      if (down && !wasDown && heldRef.current[side] == null) {
        let best = -1;
        let bestDistance = 0.55;
        for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
          if (heldRef.current.Left === i || heldRef.current.Right === i) continue;
          const d = distance3(hand.position, {
            x: SURGICAL_INSTRUMENTS[i].home[0],
            y: SURGICAL_INSTRUMENTS[i].home[1],
            z: SURGICAL_INSTRUMENTS[i].home[2],
          });
          if (d < bestDistance) {
            bestDistance = d;
            best = i;
          }
        }
        if (best >= 0) {
          heldRef.current[side] = best;
          const spec = SURGICAL_INSTRUMENTS[best];
          const phase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
          updateProcedure({
            heldId: spec.id,
            heldLabel: spec.label,
            status: 'holding',
            message:
              spec.id === phase.instrument
                ? `${spec.label} olindi. Asbobni operatsiya maydoniga olib keling.`
                : `${spec.label} olindi. Bu bosqich uchun ${phase.instrumentLabel} kerak.`,
          });
        }
      } else if (!down && wasDown) {
        const idx = heldRef.current[side];
        if (idx != null) {
          heldRef.current[side] = null;
          const phase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
          updateProcedure({
            heldId: null,
            heldLabel: null,
            status: 'idle',
            message: phase.instruction,
          });
        }
      }
      prevPinchRef.current[side] = down;
    }

    let working = false;
    let correctOverField = false;
    let heldSide: HandSide | null = null;
    let heldIndex: number | null = null;

    for (const side of ['Left', 'Right'] as HandSide[]) {
      const idx = heldRef.current[side];
      const hand = world.hands[side];
      if (idx == null) continue;
      heldSide = side;
      heldIndex = idx;
      const group = groupRefs.current[idx];
      const spec = SURGICAL_INSTRUMENTS[idx];
      euler.set(hand.rotation[0] + 0.5, hand.rotation[1], hand.rotation[2]);
      quat.setFromEuler(euler);
      vec.copy(side === 'Left' ? leftOffset : rightOffset).applyQuaternion(quat).add(hand.position);
      if (group) {
        const k = 1 - Math.exp(-dt / 0.032);
        group.position.x = lerp(group.position.x, vec.x, k);
        group.position.y = lerp(group.position.y, Math.max(0.505, vec.y), k);
        group.position.z = lerp(group.position.z, vec.z, k);
        group.rotation.x = lerp(group.rotation.x, hand.rotation[0] + 0.5, k);
        group.rotation.y = lerp(group.rotation.y, hand.rotation[1], k);
        group.rotation.z = lerp(group.rotation.z, hand.rotation[2], k);
      }
      const phase = SURGICAL_PHASES[phaseRef.current];
      const overField =
        Math.hypot(vec.x - FIELD.x, vec.z - FIELD.z) < FIELD.radius && vec.y < 0.78;
      const correct = !!phase && spec.id === phase.instrument;
      if (overField && correct) correctOverField = true;
      if (overField && correct && hand.pinchClosed && !getProcedureSnapshot().completed) {
        working = true;
        progressRef.current = Math.min(100, progressRef.current + dt * 48);
      }
    }

    // Completed phase -> return instrument to the tray and advance.
    if (progressRef.current >= 100 && phaseRef.current < SURGICAL_PHASES.length) {
      const phase = SURGICAL_PHASES[phaseRef.current];
      usedRef.current = [...usedRef.current, phase.instrument];
      if (heldSide) heldRef.current[heldSide] = null;
      progressRef.current = 0;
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
          message: `Keyingi bosqich: ${next.instruction}`,
        });
      }
      heldSide = null;
      heldIndex = null;
    }

    // Return unused / released SURGICAL_INSTRUMENTS to their tray homes.
    for (let i = 0; i < SURGICAL_INSTRUMENTS.length; i++) {
      if (heldRef.current.Left === i || heldRef.current.Right === i) continue;
      const group = groupRefs.current[i];
      if (!group) continue;
      const item = SURGICAL_INSTRUMENTS[i];
      const k = 1 - Math.exp(-dt / 0.07);
      group.position.x = lerp(group.position.x, item.home[0], k);
      group.position.y = lerp(group.position.y, item.home[1], k);
      group.position.z = lerp(group.position.z, item.home[2], k);
      group.rotation.x = lerp(group.rotation.x, HOME_ROTATION(item.angle)[0], k);
      group.rotation.y = lerp(group.rotation.y, HOME_ROTATION(item.angle)[1], k);
      group.rotation.z = lerp(group.rotation.z, HOME_ROTATION(item.angle)[2], k);
    }

    // Live field ring feedback.
    if (fieldRingRef.current && fieldRingMeshRef.current) {
      const active = working || correctOverField;
      const pulse = 0.5 + Math.sin(now * 0.006) * 0.18;
      fieldRingRef.current.color.set(working ? '#34d399' : active ? '#38bdf8' : '#64748b');
      fieldRingRef.current.opacity = lerp(fieldRingRef.current.opacity, active ? pulse : 0.18, 0.15);
      fieldRingMeshRef.current.scale.setScalar(lerp(fieldRingMeshRef.current.scale.x, active ? 1.06 : 1, 0.12));
    }

    // Throttled UI sync (does not re-render React every frame).
    if (now - lastUiRef.current > 130) {
      lastUiRef.current = now;
      const phase = SURGICAL_PHASES[Math.min(phaseRef.current, SURGICAL_PHASES.length - 1)];
      const heldSpec = heldIndex != null ? SURGICAL_INSTRUMENTS[heldIndex] : null;
      const completed = getProcedureSnapshot().completed;
      let message = phase?.instruction ?? 'Operatsiya yakunlandi.';
      let status: 'idle' | 'holding' | 'working' | 'complete' = 'idle';
      if (completed) {
        status = 'complete';
        message = 'Operatsiya muvaffaqiyatli yakunlandi. Bemor barqaror.';
      } else if (working) {
        status = 'working';
        message = `Bajarilmoqda — ${phase?.label ?? ''}…`;
      } else if (heldSpec) {
        status = 'holding';
        message =
          heldSpec.id === phase?.instrument
            ? `${heldSpec.label} qo‘lda. Operatsiya maydoniga olib keling.`
            : `Bu bosqich uchun ${phase?.instrumentLabel ?? ''} kerak.`;
      }
      const progress = completed ? 100 : Math.round(progressRef.current);
      const current = getProcedureSnapshot();
      if (
        current.progress !== progress ||
        current.status !== status ||
        current.heldId !== (heldSpec?.id ?? null) ||
        current.heldLabel !== (heldSpec?.label ?? null) ||
        current.message !== message ||
        current.phaseIndex !== Math.min(phaseRef.current, SURGICAL_PHASES.length) ||
        current.completed !== completed ||
        current.used.length !== usedRef.current.length
      ) {
        updateProcedure({
          phaseIndex: Math.min(phaseRef.current, SURGICAL_PHASES.length),
          progress,
          heldId: heldSpec?.id ?? null,
          heldLabel: heldSpec?.label ?? null,
          status,
          message,
          completed,
          used: [...usedRef.current],
        });
      }
    }
  });

  return (
    <group>
      <SurgicalInstrumentTable />
      {/* Sterile tray guide rings */}
      {SURGICAL_INSTRUMENTS.map((item) => (
        <mesh
          key={`guide-${item.id}`}
          position={[item.home[0], SURGICAL_TABLE.matY + 0.0015, item.home[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.042, 0.058, 22]} />
          <meshBasicMaterial color={item.accent} transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}

      {SURGICAL_INSTRUMENTS.map((item, index) => (
        <group
          key={item.id}
          ref={(node) => {
            groupRefs.current[index] = node;
          }}
          position={item.home}
          rotation={HOME_ROTATION(item.angle)}
        >
          <InstrumentMesh kind={item.id} steel={steel} accent={item.accent} />
        </group>
      ))}

      {/* Active surgical field indicator */}
      <mesh ref={fieldRingMeshRef} position={[FIELD.x, 0.4865, FIELD.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.165, 0.185, 40]} />
        <meshBasicMaterial ref={fieldRingRef} color="#64748b" transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </group>
  );
}
