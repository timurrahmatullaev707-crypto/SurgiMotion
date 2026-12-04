import { useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { lerp } from '../../utils/math';

function TrainingObject({ index, worldRef }: { index: number; worldRef: MutableRefObject<WorldState> }) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.MeshPhysicalMaterial>(null);
  const halo = useRef<THREE.Mesh>(null);
  const haloMat = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }, dt) => {
    const object = worldRef.current.objects[index];
    if (!object || !group.current) return;
    const k = 1 - Math.exp(-dt / 0.028);
    group.current.position.x = lerp(group.current.position.x, object.position.x, k);
    group.current.position.y = lerp(group.current.position.y, object.position.y, k);
    group.current.position.z = lerp(group.current.position.z, object.position.z, k);
    if (body.current) {
      body.current.emissiveIntensity = object.grabbedBy ? 1.35 : object.hoveredBy ? 0.95 : object.placed ? 0.75 : 0.3;
    }
    if (halo.current && haloMat.current) {
      const showHalo = !!object.grabbedBy || !!object.hoveredBy;
      halo.current.visible = showHalo;
      halo.current.rotation.z += dt * 1.8;
      halo.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 4.5) * 0.08);
      haloMat.current.color.set(object.inTargetZone ? '#34d399' : object.hoveredBy && !object.grabbedBy ? '#38bdf8' : '#ffffff');
    }
  });

  const initial = worldRef.current.objects[index];
  return (
    <group ref={group} position={[initial.position.x, initial.position.y, initial.position.z]}>
      {/* Surgical peg-transfer silicone ring on metallic core */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} castShadow receiveShadow>
        <torusGeometry args={[0.125, 0.048, 12, 24]} />
        <meshPhysicalMaterial
          ref={body}
          color={initial.color}
          emissive={initial.color}
          emissiveIntensity={0.3}
          roughness={0.28}
          metalness={0.18}
          clearcoat={0.5}
        />
      </mesh>
      <mesh position={[0, -0.01, 0]} castShadow>
        <cylinderGeometry args={[0.042, 0.048, 0.14, 16]} />
        <meshStandardMaterial color="#dbe7f3" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.072, 0]}>
        <circleGeometry args={[0.2, 24]} />
        <meshBasicMaterial color={initial.color} transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <mesh ref={halo} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.068, 0]} visible={false}>
        <ringGeometry args={[0.19, 0.245, 28]} />
        <meshBasicMaterial ref={haloMat} color="#ffffff" transparent opacity={0.85} depthWrite={false} />
      </mesh>
    </group>
  );
}

function TargetMarker({ index, worldRef }: { index: number; worldRef: MutableRefObject<WorldState> }) {
  const ring = useRef<THREE.Mesh>(null);
  const target = worldRef.current.objects[index]?.target;
  const color = worldRef.current.objects[index]?.color ?? '#38bdf8';

  useFrame(({ clock }) => {
    if (!ring.current) return;
    const mat = ring.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.28 + Math.sin(clock.elapsedTime * 2.4 + index) * 0.1;
  });

  if (!target) return null;

  return (
    <group position={[target.x, target.y - 0.028, target.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.135, 0.17, 30]} />
        <meshBasicMaterial color={color} transparent opacity={0.32} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <ringGeometry args={[0.035, 0.055, 20]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      {[0, Math.PI / 2].map((r) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, r]}>
          <planeGeometry args={[0.34, 0.008]} />
          <meshBasicMaterial color={color} transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function TrainingObjects({ worldRef }: { worldRef: MutableRefObject<WorldState> }) {
  return (
    <group>
      {worldRef.current.objects.map((object, index) => (
        <TargetMarker key={`target-${object.id}`} index={index} worldRef={worldRef} />
      ))}
      {worldRef.current.objects.map((object, index) => (
        <TrainingObject key={object.id} index={index} worldRef={worldRef} />
      ))}
    </group>
  );
}
