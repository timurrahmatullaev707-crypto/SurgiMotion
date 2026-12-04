import { useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { HandSide } from '../../types';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { lerp } from '../../utils/math';
import { getBrushedMetalTexture } from '../../utils/textures';

interface ToolProps {
  side: HandSide;
  worldRef: MutableRefObject<WorldState>;
}

function Forceps({ accent, closedRef, metal }: { accent: string; closedRef: MutableRefObject<boolean>; metal: THREE.Material }) {
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt / 0.045);
    const spread = closedRef.current ? 0.028 : 0.19;
    if (leftArm.current) leftArm.current.rotation.z = lerp(leftArm.current.rotation.z, -spread, k);
    if (rightArm.current) rightArm.current.rotation.z = lerp(rightArm.current.rotation.z, spread, k);
  });

  return (
    <group>
      <group ref={leftArm} position={[0, 0.53, 0]}>
        <mesh castShadow material={metal} position={[0, -0.27, 0]}>
          <cylinderGeometry args={[0.009, 0.014, 0.54, 12]} />
        </mesh>
        <mesh position={[0.008, -0.535, 0]} material={metal}>
          <boxGeometry args={[0.026, 0.045, 0.012]} />
        </mesh>
      </group>
      <group ref={rightArm} position={[0, 0.53, 0]}>
        <mesh castShadow material={metal} position={[0, -0.27, 0]}>
          <cylinderGeometry args={[0.009, 0.014, 0.54, 12]} />
        </mesh>
        <mesh position={[-0.008, -0.535, 0]} material={metal}>
          <boxGeometry args={[0.026, 0.045, 0.012]} />
        </mesh>
      </group>
      <mesh position={[0, 0.53, 0]}>
        <sphereGeometry args={[0.034, 12, 10]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.45} metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  );
}

function MedicalScissors({ accent, closedRef, metal }: { accent: string; closedRef: MutableRefObject<boolean>; metal: THREE.Material }) {
  const bladeL = useRef<THREE.Group>(null);
  const bladeR = useRef<THREE.Group>(null);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt / 0.045);
    const angle = closedRef.current ? 0.015 : 0.26;
    if (bladeL.current) bladeL.current.rotation.z = lerp(bladeL.current.rotation.z, -angle, k);
    if (bladeR.current) bladeR.current.rotation.z = lerp(bladeR.current.rotation.z, angle, k);
  });

  return (
    <group>
      {/* Pivot screw */}
      <mesh position={[0, 0.19, 0]} rotation={[Math.PI / 2, 0, 0]} material={metal}>
        <cylinderGeometry args={[0.02, 0.02, 0.024, 12]} />
      </mesh>
      <group ref={bladeL} position={[0, 0.19, 0]}>
        <mesh castShadow material={metal} position={[-0.012, -0.1, 0.004]}>
          <boxGeometry args={[0.015, 0.21, 0.008]} />
        </mesh>
        <mesh castShadow material={metal} position={[-0.024, 0.18, 0]}>
          <cylinderGeometry args={[0.009, 0.01, 0.36, 10]} />
        </mesh>
        <mesh position={[-0.056, 0.4, 0]}>
          <torusGeometry args={[0.048, 0.009, 8, 22]} />
          <meshStandardMaterial color={accent} metalness={0.85} roughness={0.2} />
        </mesh>
      </group>
      <group ref={bladeR} position={[0, 0.19, 0]}>
        <mesh castShadow material={metal} position={[0.012, -0.1, -0.004]}>
          <boxGeometry args={[0.015, 0.21, 0.008]} />
        </mesh>
        <mesh castShadow material={metal} position={[0.024, 0.18, 0]}>
          <cylinderGeometry args={[0.009, 0.01, 0.36, 10]} />
        </mesh>
        <mesh position={[0.056, 0.4, 0]} material={metal}>
          <torusGeometry args={[0.048, 0.009, 8, 22]} />
        </mesh>
      </group>
    </group>
  );
}

function MedicalClamp({ accent, closedRef, metal }: { accent: string; closedRef: MutableRefObject<boolean>; metal: THREE.Material }) {
  const leftJaw = useRef<THREE.Group>(null);
  const rightJaw = useRef<THREE.Group>(null);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt / 0.045);
    const angle = closedRef.current ? 0.02 : 0.2;
    if (leftJaw.current) leftJaw.current.rotation.z = lerp(leftJaw.current.rotation.z, -angle, k);
    if (rightJaw.current) rightJaw.current.rotation.z = lerp(rightJaw.current.rotation.z, angle, k);
  });

  return (
    <group>
      <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.022, 12]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.88} roughness={0.2} />
      </mesh>
      <group ref={leftJaw} position={[0, 0.16, 0]}>
        <mesh castShadow material={metal} position={[-0.014, -0.09, 0]}>
          <boxGeometry args={[0.018, 0.18, 0.014]} />
        </mesh>
        <mesh castShadow material={metal} position={[-0.022, 0.2, 0]}>
          <cylinderGeometry args={[0.009, 0.011, 0.38, 10]} />
        </mesh>
        <mesh position={[-0.055, 0.42, 0]}>
          <torusGeometry args={[0.046, 0.009, 8, 20]} />
          <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.22} />
        </mesh>
      </group>
      <group ref={rightJaw} position={[0, 0.16, 0]}>
        <mesh castShadow material={metal} position={[0.014, -0.09, 0]}>
          <boxGeometry args={[0.018, 0.18, 0.014]} />
        </mesh>
        <mesh castShadow material={metal} position={[0.022, 0.2, 0]}>
          <cylinderGeometry args={[0.009, 0.011, 0.38, 10]} />
        </mesh>
        <mesh position={[0.055, 0.42, 0]}>
          <torusGeometry args={[0.046, 0.009, 8, 20]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.3} metalness={0.85} roughness={0.22} />
        </mesh>
      </group>
    </group>
  );
}

function ExaminationProbe({ accent, metal }: { accent: string; metal: THREE.Material }) {
  return (
    <group>
      <mesh castShadow material={metal} position={[0, 0.32, 0]}>
        <cylinderGeometry args={[0.024, 0.019, 0.36, 14]} />
      </mesh>
      {[0.2, 0.26, 0.32, 0.38, 0.44].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.023, 0.002, 6, 16]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}
      <mesh castShadow material={metal} position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.006, 0.012, 0.16, 10]} />
      </mesh>
      <mesh position={[0, 0.01, 0]}>
        <sphereGeometry args={[0.016, 12, 10]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.45} metalness={0.6} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.06, 10]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.4} metalness={0.6} />
      </mesh>
    </group>
  );
}

export function ToolModel({ side, worldRef }: ToolProps) {
  const group = useRef<THREE.Group>(null);
  const forcepsRef = useRef<THREE.Group>(null);
  const scissorsRef = useRef<THREE.Group>(null);
  const clampRef = useRef<THREE.Group>(null);
  const probeRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const closedRef = useRef(false);
  const accent = side === 'Left' ? '#38bdf8' : '#a78bfa';

  const metal = useMemo(() => {
    const bump = getBrushedMetalTexture();
    return new THREE.MeshStandardMaterial({
      color: '#d4e1ec',
      metalness: 0.94,
      roughness: 0.2,
      roughnessMap: bump,
      bumpMap: bump,
      bumpScale: 0.003,
    });
  }, []);

  useFrame((_, dt) => {
    if (!group.current) return;
    const state = worldRef.current.tools[side];
    const hand = worldRef.current.hands[side];
    const k = 1 - Math.exp(-dt / 0.026);
    group.current.position.x = lerp(group.current.position.x, state.tip.x, k);
    group.current.position.y = lerp(group.current.position.y, state.tip.y, k);
    group.current.position.z = lerp(group.current.position.z, state.tip.z, k);
    const held = !!state.heldBy;
    const targetX = held ? hand.rotation[0] + 0.35 : 1.32;
    const targetY = held ? hand.rotation[1] : 0;
    const targetZ = held ? hand.rotation[2] : side === 'Left' ? -0.12 : 0.12;
    group.current.rotation.x = lerp(group.current.rotation.x, targetX, k);
    group.current.rotation.y = lerp(group.current.rotation.y, targetY, k);
    group.current.rotation.z = lerp(group.current.rotation.z, targetZ, k);
    group.current.scale.setScalar(lerp(group.current.scale.x, held ? 1 : 0.86, k));
    closedRef.current = hand.pinchClosed;

    if (forcepsRef.current) forcepsRef.current.visible = state.kind === 'forceps';
    if (scissorsRef.current) scissorsRef.current.visible = state.kind === 'scissors';
    if (clampRef.current) clampRef.current.visible = state.kind === 'clamp';
    if (probeRef.current) probeRef.current.visible = state.kind === 'probe';

    if (beaconRef.current) {
      beaconRef.current.visible = held;
      const dropY = 0.175 - group.current.position.y;
      beaconRef.current.position.set(0, dropY, 0);
    }
  });

  return (
    <group ref={group}>
      <group ref={forcepsRef} visible={false}>
        <Forceps accent={accent} closedRef={closedRef} metal={metal} />
      </group>
      <group ref={scissorsRef} visible={false}>
        <MedicalScissors accent={accent} closedRef={closedRef} metal={metal} />
      </group>
      <group ref={clampRef} visible={false}>
        <MedicalClamp accent={accent} closedRef={closedRef} metal={metal} />
      </group>
      <group ref={probeRef} visible={false}>
        <ExaminationProbe accent={accent} metal={metal} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <ringGeometry args={[0.048, 0.072, 20]} />
        <meshBasicMaterial color={accent} transparent opacity={0.5} depthWrite={false} />
      </mesh>
      <mesh ref={beaconRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.03, 0.055, 20]} />
        <meshBasicMaterial color={accent} transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </group>
  );
}
