import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import type { AnatomyInteractionPhase, AnatomyLayerId, AnatomyOrganId, ClippingAxis } from '../../types';
import { ANATOMY_ORGANS } from '../../data/anatomy';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { clamp, lerp } from '../../utils/math';
import { getOrganicBumpTexture } from '../../utils/textures';

export interface AnatomySelection {
  organId: AnatomyOrganId;
  subName: string | null;
}

const SMALL_INTESTINE_NAMES = new Set(['duodenum', 'jejunum', 'ileum']);
const LARGE_INTESTINE_NAMES = new Set([
  'appendix',
  'ascending-colon',
  'transverse-colon',
  'descending-colon',
  'rectum',
  'mesocolic-taenia',
  'omental-taenia',
]);

function matchesMeshFilter(organId: AnatomyOrganId, meshName: string): boolean {
  const filter = ANATOMY_ORGANS[organId].meshFilter;
  if (!filter) return true;
  const n = meshName.toLowerCase();
  if (filter === 'small_intestine') return SMALL_INTESTINE_NAMES.has(n);
  if (filter === 'large_intestine') return LARGE_INTESTINE_NAMES.has(n);
  if (filter === 'spleen') return n === 'spleen';
  if (filter === 'pancreas') return n === 'pancreas';
  return true;
}

function classifyVesselColor(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('vein') || n.includes('vena') || n.includes('jugular') || n.includes('portal') || n.includes('pulmonary-trunk')) {
    return '#2563eb';
  }
  return '#dc2626';
}

function materialForMesh(
  organId: AnatomyOrganId,
  meshName: string,
  ghosted: boolean,
  clipPlane: THREE.Plane | null,
): THREE.MeshPhysicalMaterial {
  const bump = getOrganicBumpTexture();
  if (ghosted) {
    return new THREE.MeshPhysicalMaterial({
      color: '#cbd5e1',
      roughness: 0.65,
      metalness: 0.05,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
      clippingPlanes: clipPlane ? [clipPlane] : [],
    });
  }

  const lower = meshName.toLowerCase();
  let color = '#cbd5e1';
  let roughness = 0.46;
  let clearcoat = 0.25;
  let sheen = 0.2;

  if (organId === 'external_body') {
    color = '#d9ac8f';
    roughness = 0.56;
    clearcoat = 0.14;
    sheen = 0.42;
  } else if (organId === 'skeleton') {
    color = lower.includes('cartilage') ? '#bfd6e6' : '#e8dec8';
    roughness = 0.62;
    clearcoat = 0.08;
    sheen = 0.1;
  } else if (organId === 'muscles') {
    color = lower.includes('tendon') || lower.includes('aponeurosis') || lower.includes('linea') ? '#d9cfc5' : '#9f2c34';
    roughness = 0.5;
    clearcoat = 0.15;
    sheen = 0.35;
  } else if (organId === 'brain') {
    color = lower.includes('hippocampus') ? '#fbbf24' : '#deb2a8';
    roughness = 0.42;
    clearcoat = 0.32;
    sheen = 0.35;
  } else if (organId === 'heart' || organId === 'vessels') {
    color = classifyVesselColor(lower);
    if (lower.includes('wall') || lower.includes('ventricle') || lower.includes('atrium')) color = '#b91c1c';
    if (lower.includes('coronary')) color = '#ef4444';
    roughness = 0.36;
    clearcoat = 0.42;
    sheen = 0.3;
  } else if (organId === 'lungs') {
    color = lower.includes('trachea') || lower.includes('bronch') ? '#cbd5e1' : '#e5929b';
    roughness = 0.45;
    clearcoat = 0.28;
    sheen = 0.42;
  } else if (organId === 'liver') {
    if (lower.includes('gallbladder') || lower.includes('cystic') || lower.includes('biliary')) color = '#15803d';
    else if (lower.includes('portal') || lower.includes('vein')) color = '#2563eb';
    else if (lower.includes('artery')) color = '#dc2626';
    else color = '#7f2d21';
    roughness = 0.35;
    clearcoat = 0.45;
  } else if (organId === 'stomach') {
    if (lower.includes('spleen')) color = '#7e22ce';
    else if (lower.includes('pancreas')) color = '#eab308';
    else if (lower.includes('artery') || lower.includes('trunk')) color = '#dc2626';
    else color = '#d68270';
    roughness = 0.42;
    clearcoat = 0.34;
  } else if (organId === 'spleen') {
    color = '#7e22ce';
    roughness = 0.38;
    clearcoat = 0.38;
  } else if (organId === 'pancreas') {
    color = '#eab308';
    roughness = 0.42;
    clearcoat = 0.32;
  } else if (organId === 'small_intestine') {
    color = '#e39e89';
    roughness = 0.44;
    clearcoat = 0.34;
  } else if (organId === 'large_intestine') {
    color = '#bd7260';
    roughness = 0.46;
    clearcoat = 0.3;
  } else if (organId === 'kidneys') {
    if (lower.includes('ureter')) color = '#e2c578';
    else if (lower.includes('artery')) color = '#dc2626';
    else color = '#8b322c';
    roughness = 0.38;
    clearcoat = 0.38;
  } else if (organId === 'bladder') {
    color = '#d98a73';
    roughness = 0.42;
    clearcoat = 0.32;
  } else if (organId === 'esophagus') {
    if (lower.includes('trachea') || lower.includes('bronch')) color = '#cbd5e1';
    else if (lower.includes('aorta') || lower.includes('arter')) color = '#dc2626';
    else if (lower.includes('thyroid')) color = '#b45309';
    else color = '#cc7a6c';
    roughness = 0.44;
    clearcoat = 0.28;
  }

  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.03,
    clearcoat,
    clearcoatRoughness: 0.38,
    sheen,
    sheenColor: new THREE.Color('#ffe4dc'),
    bumpMap: bump,
    bumpScale: organId === 'skeleton' ? 0.0025 : 0.0018,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    clippingPlanes: clipPlane ? [clipPlane] : [],
  });
}

interface OrganMeshProps {
  organId: AnatomyOrganId;
  selected: boolean;
  isolated: boolean;
  ghosted: boolean;
  opacity: number;
  animatePhysiology: boolean;
  clipPlane: THREE.Plane | null;
  overridePosition?: [number, number, number];
  overrideScale?: number;
  autoSpin?: boolean;
  onSelect: (sel: AnatomySelection) => void;
}

function OrganGLB({
  organId,
  selected,
  isolated,
  ghosted,
  opacity,
  animatePhysiology,
  clipPlane,
  overridePosition,
  overrideScale,
  autoSpin = false,
  onSelect,
}: OrganMeshProps) {
  const info = ANATOMY_ORGANS[organId];
  const gltf = useGLTF(info.modelUrl);
  const groupRef = useRef<THREE.Group>(null);
  const [hoveredMesh, setHoveredMesh] = useState<string | null>(null);

  const cloned = useMemo(() => {
    const root = SkeletonUtils.clone(gltf.scene);
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const name = mesh.name || obj.parent?.name || organId;
        const included = matchesMeshFilter(organId, name);
        mesh.visible = included;
        if (!included) return;
        mesh.castShadow = !ghosted;
        mesh.receiveShadow = !ghosted;
        mesh.material = materialForMesh(organId, name, ghosted, clipPlane);
      }
    });
    return root;
  }, [gltf.scene, organId, ghosted, clipPlane]);

  useEffect(() => {
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.visible) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
        const targetOpacity = ghosted ? 0.14 : opacity;
        mat.opacity = lerp(mat.opacity, targetOpacity, 0.85);
        mat.depthWrite = targetOpacity > 0.85;
        mat.clippingPlanes = clipPlane ? [clipPlane] : [];
        const isHovered = hoveredMesh && obj.name === hoveredMesh;
        if (selected || isHovered) {
          mat.emissive.set(isHovered ? '#38bdf8' : '#0ea5e9');
          mat.emissiveIntensity = isHovered ? 0.42 : 0.2;
        } else {
          mat.emissive.set('#000000');
          mat.emissiveIntensity = 0;
        }
      }
    });
  }, [cloned, ghosted, hoveredMesh, opacity, selected, clipPlane]);

  const basePos = overridePosition ?? info.position;
  const baseScale = overrideScale ?? info.scale;

  useFrame(({ clock }, dt) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    if (overridePosition) {
      groupRef.current.position.lerp(new THREE.Vector3(...overridePosition), 1 - Math.exp(-dt * 5));
    }
    let s = baseScale;
    if (animatePhysiology && !ghosted) {
      if (organId === 'heart') {
        const phase = (t * 1.2) % 1;
        const lub = Math.exp(-Math.pow((phase - 0.15) / 0.06, 2));
        const dub = 0.65 * Math.exp(-Math.pow((phase - 0.34) / 0.06, 2));
        s *= 1 + (lub + dub) * 0.048;
      } else if (organId === 'lungs') {
        const breath = 0.5 - 0.5 * Math.cos(t * 1.55);
        groupRef.current.scale.set(
          baseScale * (1 + breath * 0.045),
          baseScale * (1 + breath * 0.03),
          baseScale * (1 + breath * 0.055),
        );
        if (autoSpin) groupRef.current.rotation.y += dt * 0.35;
        return;
      }
    }
    if (isolated) s *= 1.02;
    groupRef.current.scale.setScalar(s);
    if (autoSpin) {
      groupRef.current.rotation.y += dt * 0.35;
    } else {
      groupRef.current.rotation.y = 0;
    }
  });

  return (
    <group
      ref={groupRef}
      position={basePos}
      scale={baseScale}
      userData={{ organId }}
      onClick={(e) => {
        if (ghosted) return;
        e.stopPropagation();
        onSelect({ organId, subName: e.object.name || null });
      }}
      onPointerOver={(e) => {
        if (ghosted) return;
        e.stopPropagation();
        setHoveredMesh(e.object.name || null);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHoveredMesh(null);
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive object={cloned} />
    </group>
  );
}

/** Instanced arterial & venous educational blood-flow particles along major vascular pathways. */
function BloodCirculationFlow({ visible }: { visible: boolean }) {
  const arterialRef = useRef<THREE.InstancedMesh>(null);
  const venousRef = useRef<THREE.InstancedMesh>(null);

  const { arterialCurve, venousCurve } = useMemo(() => {
    const art = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.055, 0.96, 0.02),
      new THREE.Vector3(0.02, 1.15, -0.02),
      new THREE.Vector3(0.02, 0.72, -0.08),
      new THREE.Vector3(0.0, 0.18, -0.07),
      new THREE.Vector3(-0.14, -0.45, -0.02),
      new THREE.Vector3(-0.14, -1.25, -0.03),
    ]);
    const ven = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14, -1.25, -0.04),
      new THREE.Vector3(0.14, -0.45, -0.04),
      new THREE.Vector3(-0.04, 0.18, -0.05),
      new THREE.Vector3(-0.04, 0.78, -0.04),
      new THREE.Vector3(-0.03, 0.98, 0.01),
      new THREE.Vector3(-0.03, 1.38, -0.02),
    ]);
    return { arterialCurve: art, venousCurve: ven };
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const COUNT = 28;

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.getElapsedTime() * 0.22;
    if (arterialRef.current) {
      for (let i = 0; i < COUNT; i++) {
        const u = (t + i / COUNT) % 1;
        dummy.position.copy(arterialCurve.getPointAt(u));
        dummy.scale.setScalar(0.014 + Math.sin(u * Math.PI) * 0.005);
        dummy.updateMatrix();
        arterialRef.current.setMatrixAt(i, dummy.matrix);
      }
      arterialRef.current.instanceMatrix.needsUpdate = true;
    }
    if (venousRef.current) {
      for (let i = 0; i < COUNT; i++) {
        const u = (t + i / COUNT) % 1;
        dummy.position.copy(venousCurve.getPointAt(u));
        dummy.scale.setScalar(0.013 + Math.sin(u * Math.PI) * 0.004);
        dummy.updateMatrix();
        venousRef.current.setMatrixAt(i, dummy.matrix);
      }
      venousRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  if (!visible) return null;

  return (
    <group>
      <instancedMesh ref={arterialRef} args={[undefined, undefined, COUNT]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color="#ff4d4d" transparent opacity={0.9} />
      </instancedMesh>
      <instancedMesh ref={venousRef} args={[undefined, undefined, COUNT]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} />
      </instancedMesh>
    </group>
  );
}

interface AnatomyAtlasProps {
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
  worldRef: MutableRefObject<WorldState>;
  gestureControlEnabled: boolean;
  organPhase: AnatomyInteractionPhase;
  onSelect: (selection: AnatomySelection) => void;
}

const ATLAS_ORDER: AnatomyOrganId[] = [
  'skeleton',
  'brain',
  'heart',
  'vessels',
  'lungs',
  'esophagus',
  'liver',
  'stomach',
  'spleen',
  'pancreas',
  'small_intestine',
  'large_intestine',
  'kidneys',
  'bladder',
  'muscles',
  'external_body',
];

function normalizedCompareScale(id: AnatomyOrganId): number {
  const s = ANATOMY_ORGANS[id].scale;
  // Normalize diverse BodyParts3D sub-model scales so any 2 organs compare comfortably side by side
  if (id === 'skeleton' || id === 'muscles' || id === 'external_body') return s * 0.36;
  if (id === 'vessels') return s * 0.45;
  return clamp(s * 2.6, 0.18, 0.42);
}

export function AnatomyAtlas({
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
  worldRef,
  gestureControlEnabled,
  organPhase,
  onSelect,
}: AnatomyAtlasProps) {
  const atlasRef = useRef<THREE.Group>(null);
  const pointerDotRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const prevHandDist = useRef<number | null>(null);
  const prevHandAngle = useRef<number | null>(null);
  const lastSelectAt = useRef(0);
  const targetRotY = useRef(0);
  const targetRotX = useRef(0);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);

  const clipPlane = useMemo(() => {
    if (clipAxis === 'none') return null;
    if (clipAxis === 'sagittal') return new THREE.Plane(new THREE.Vector3(-1, 0, 0), clipOffset * 0.6);
    if (clipAxis === 'coronal') return new THREE.Plane(new THREE.Vector3(0, 0, -1), clipOffset * 0.45);
    return new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.15 + clipOffset * 1.65);
  }, [clipAxis, clipOffset]);

  // Two-hand & pointing/pinch gesture manipulation + organ picking in 3D
  useFrame((_, dt) => {
    if (!atlasRef.current) return;
    const world = worldRef.current;
    const left = world.hands.Left;
    const right = world.hands.Right;

    // Webcam pointing / pinch raycast organ selection
    const pointerHand = right.present && (right.gesture === 'point' || right.gesture === 'pinch')
      ? right
      : left.present && (left.gesture === 'point' || left.gesture === 'pinch')
        ? left
        : null;

    if (gestureControlEnabled && pointerHand && pointerDotRef.current) {
      const origin = new THREE.Vector3(pointerHand.position.x, pointerHand.position.y, pointerHand.position.z);
      const dir = new THREE.Vector3(0, 1.35, 0).sub(origin).normalize();
      raycaster.set(origin, dir);
      const hits = raycaster.intersectObject(atlasRef.current, true);
      if (hits.length > 0) {
        pointerDotRef.current.visible = true;
        pointerDotRef.current.position.copy(hits[0].point);
        if (pointerHand.gesture === 'pinch' && performance.now() - lastSelectAt.current > 850) {
          let cur: THREE.Object3D | null = hits[0].object;
          while (cur && !cur.userData?.organId) cur = cur.parent;
          if (cur?.userData?.organId) {
            lastSelectAt.current = performance.now();
            onSelect({ organId: cur.userData.organId as AnatomyOrganId, subName: hits[0].object.name || null });
          }
        }
      } else {
        pointerDotRef.current.visible = false;
      }
    } else if (pointerDotRef.current) {
      pointerDotRef.current.visible = false;
    }

    if (gestureControlEnabled && left.present && right.present) {
      const dist = Math.hypot(left.position.x - right.position.x, left.position.y - right.position.y);
      const angle = Math.atan2(right.position.y - left.position.y, right.position.x - left.position.x);
      if (left.pinchClosed || right.pinchClosed) {
        if (prevHandDist.current !== null) {
          const deltaDist = dist - prevHandDist.current;
          const nextDist = clamp(camera.position.length() - deltaDist * 3.2, 1.3, 8.5);
          camera.position.setLength(nextDist);
        }
        if (prevHandAngle.current !== null) {
          targetRotY.current += (angle - prevHandAngle.current) * 1.4;
        }
      }
      prevHandDist.current = dist;
      prevHandAngle.current = angle;
    } else if (gestureControlEnabled && (left.present || right.present)) {
      const active = right.present ? right : left;
      if (active.pinchClosed) {
        targetRotY.current += active.velocity.x * dt * 1.25;
        targetRotX.current = clamp(targetRotX.current - active.velocity.y * dt * 0.55, -0.55, 0.55);
      }
      prevHandDist.current = null;
      prevHandAngle.current = null;
    } else {
      prevHandDist.current = null;
      prevHandAngle.current = null;
    }

    const k = 1 - Math.exp(-dt * 8);
    atlasRef.current.rotation.y = lerp(atlasRef.current.rotation.y, targetRotY.current, k);
    atlasRef.current.rotation.x = lerp(atlasRef.current.rotation.x, targetRotX.current, k);
  });

  if (compareOrgans) {
    const [leftId, rightId] = compareOrgans;
    return (
      <group position={[0, 1.15, 0]}>
        {/* Main scanner pedestal */}
        <group position={[0, -2.05, 0]}>
          <mesh receiveShadow>
            <cylinderGeometry args={[1.38, 1.55, 0.14, 48]} />
            <meshStandardMaterial color="#0d1e38" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.18, 1.28, 48]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
          </mesh>
        </group>
        <group ref={atlasRef}>
          <Suspense fallback={null}>
            {[
              { id: leftId, x: -1.15 },
              { id: rightId, x: 1.15 },
            ].map(({ id, x }) => (
              <group key={id} position={[x, 0.15, 0]}>
                <mesh position={[0, -0.68, 0]} receiveShadow>
                  <cylinderGeometry args={[0.72, 0.82, 0.1, 36]} />
                  <meshStandardMaterial color="#0d1e38" metalness={0.75} roughness={0.28} />
                </mesh>
                <mesh position={[0, -0.625, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.58, 0.66, 36]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
                </mesh>
                <OrganGLB
                  organId={id}
                  selected={selectedOrgan === id}
                  isolated
                  ghosted={false}
                  opacity={1}
                  animatePhysiology={animatePhysiology}
                  clipPlane={clipPlane}
                  overridePosition={[0, 0.05, 0]}
                  overrideScale={normalizedCompareScale(id)}
                  autoSpin
                  onSelect={onSelect}
                />
              </group>
            ))}
          </Suspense>
        </group>
      </group>
    );
  }

  const activeOrgans = ATLAS_ORDER.filter((id) => {
    const info = ANATOMY_ORGANS[id];
    if (isolatedOrgan) return id === isolatedOrgan || id === 'skeleton';
    return visibleLayers[info.layer];
  });

  return (
    <group position={[0, 1.15, 0]}>

      {/* Dedicated Inspection Bay Pedestal when an organ is moved for close inspection */}
      {inspectingOrgan && (
        <group position={[1.72, -0.45, 0.35]}>
          <mesh position={[0, -0.65, 0]} receiveShadow>
            <cylinderGeometry args={[0.64, 0.74, 0.12, 36]} />
            <meshStandardMaterial color="#102542" metalness={0.78} roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.585, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.52, 0.59, 36]} />
            <meshBasicMaterial color="#2dd4bf" transparent opacity={0.75} />
          </mesh>
          <mesh position={[0, -0.86, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.05, 0.05, 0.72]} />
            <meshStandardMaterial color="#b9c7d4" metalness={0.82} roughness={0.24} />
          </mesh>
          <Suspense fallback={null}>
            <OrganGLB
              organId={inspectingOrgan}
              selected
              isolated
              ghosted={false}
              opacity={1}
              animatePhysiology={animatePhysiology}
              clipPlane={clipPlane}
              overridePosition={[
                0,
                organPhase === 'on_tray' ? -0.72 : organPhase === 'detaching' ? -0.35 : 0.05,
                0,
              ]}
              overrideScale={normalizedCompareScale(inspectingOrgan)}
              autoSpin
              onSelect={onSelect}
            />
          </Suspense>
        </group>
      )}

      <group ref={atlasRef} scale={0.92}>
        <Suspense fallback={null}>
          {activeOrgans.map((id) => {
            const ghosted = !!isolatedOrgan && id === 'skeleton' && isolatedOrgan !== 'skeleton';
            const opacity = id === 'muscles' ? muscleOpacity : id === 'external_body' ? externalOpacity : 1;
            return (
              <OrganGLB
                key={id}
                organId={id}
                selected={selectedOrgan === id}
                isolated={isolatedOrgan === id}
                ghosted={ghosted}
                opacity={opacity}
                animatePhysiology={animatePhysiology}
                clipPlane={clipPlane}
                onSelect={onSelect}
              />
            );
          })}
          <BloodCirculationFlow
            visible={
              animatePhysiology &&
              ((!isolatedOrgan && visibleLayers.cardiovascular) || isolatedOrgan === 'heart' || isolatedOrgan === 'vessels')
            }
          />
        </Suspense>
      </group>

      {/* Webcam hand raycast cursor */}
      <mesh ref={pointerDotRef} visible={false}>
        <sphereGeometry args={[0.032, 12, 10]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>
    </group>
  );
}

useGLTF.preload('/models/anatomy/skeleton.glb');
useGLTF.preload('/models/anatomy/heart.glb');
