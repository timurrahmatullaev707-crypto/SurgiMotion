import { Suspense, useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import type { HandSide } from '../../types';
import type { WorldState } from '../../hooks/useSimulationEngine';
import { clamp, lerp } from '../../utils/math';
import { getOrganicBumpTexture } from '../../utils/textures';

const FINGER_CHAINS: Array<{
  name: string;
  bones: string[];
}> = [
  {
    name: 'thumb',
    bones: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  },
  {
    name: 'index',
    bones: [
      'index-finger-metacarpal',
      'index-finger-phalanx-proximal',
      'index-finger-phalanx-intermediate',
      'index-finger-phalanx-distal',
      'index-finger-tip',
    ],
  },
  {
    name: 'middle',
    bones: [
      'middle-finger-metacarpal',
      'middle-finger-phalanx-proximal',
      'middle-finger-phalanx-intermediate',
      'middle-finger-phalanx-distal',
      'middle-finger-tip',
    ],
  },
  {
    name: 'ring',
    bones: [
      'ring-finger-metacarpal',
      'ring-finger-phalanx-proximal',
      'ring-finger-phalanx-intermediate',
      'ring-finger-phalanx-distal',
      'ring-finger-tip',
    ],
  },
  {
    name: 'pinky',
    bones: [
      'pinky-finger-metacarpal',
      'pinky-finger-phalanx-proximal',
      'pinky-finger-phalanx-intermediate',
      'pinky-finger-phalanx-distal',
      'pinky-finger-tip',
    ],
  },
];

interface RiggedChain {
  name: string;
  nodes: THREE.Object3D[];
  bindPos: THREE.Vector3[];
  bindQuat: THREE.Quaternion[];
  axis: THREE.Vector3;
}

function RiggedGLBHand({ side, worldRef }: { side: HandSide; worldRef: MutableRefObject<WorldState> }) {
  const url = side === 'Left' ? '/models/hands/left.glb' : '/models/hands/right.glb';
  const gltf = useGLTF(url);
  const group = useRef<THREE.Group>(null);
  const lostHalo = useRef<THREE.Mesh>(null);
  const smoothCurls = useRef<[number, number, number, number]>([0.1, 0.1, 0.1, 0.1]);
  const smoothThumb = useRef(0.1);
  const smoothPinch = useRef(0);

  const skinMat = useMemo(
    () => {
      const bump = getOrganicBumpTexture();
      // Sterile nitrile glove: cool blue-grey, soft sheen and a fine grain.
      return new THREE.MeshPhysicalMaterial({
        color: side === 'Left' ? '#a7c5ce' : '#adcbd3',
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.52,
        clearcoatRoughness: 0.3,
        sheen: 0.3,
        sheenColor: new THREE.Color('#d9f3f8'),
        bumpMap: bump,
        bumpScale: 0.0011,
        transparent: true,
        opacity: 1,
      });
    },
    [side],
  );

  const cuffMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: side === 'Left' ? '#0e4c6b' : '#1e3a8a',
        roughness: 0.82,
        transparent: true,
        opacity: 1,
      }),
    [side],
  );

  const { cloned, chains } = useMemo(() => {
    const root = SkeletonUtils.clone(gltf.scene);
    const byName = new Map<string, THREE.Object3D>();
    root.traverse((obj) => {
      if (obj.name) byName.set(obj.name, obj);
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh || (obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.material = skinMat;
      }
    });

    const palmSign = side === 'Left' ? 1 : -1;
    const built: RiggedChain[] = [];
    for (const def of FINGER_CHAINS) {
      const nodes: THREE.Object3D[] = [];
      const bindPos: THREE.Vector3[] = [];
      const bindQuat: THREE.Quaternion[] = [];
      for (const boneName of def.bones) {
        const node = byName.get(boneName);
        if (node) {
          nodes.push(node);
          bindPos.push(node.position.clone());
          bindQuat.push(node.quaternion.clone());
        }
      }
      if (nodes.length >= 3) {
        let axis = new THREE.Vector3(0, 0, palmSign);
        if (def.name === 'thumb') {
          axis = new THREE.Vector3(-0.35 * palmSign, -0.58, 0.72 * palmSign).normalize();
        }
        built.push({ name: def.name, nodes, bindPos, bindQuat, axis });
      }
    }
    return { cloned: root, chains: built };
  }, [gltf.scene, side, skinMat]);

  useEffect(
    () => () => {
      skinMat.dispose();
      cuffMat.dispose();
    },
    [skinMat, cuffMat],
  );

  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, dt) => {
    const pose = worldRef.current.hands[side];
    if (!group.current) return;

    const k = 1 - Math.exp(-dt / 0.026);
    group.current.position.x = lerp(group.current.position.x, pose.position.x, k);
    group.current.position.y = lerp(group.current.position.y, pose.position.y, k);
    group.current.position.z = lerp(group.current.position.z, pose.position.z, k);
    group.current.rotation.x = lerp(group.current.rotation.x, pose.rotation[0], k);
    group.current.rotation.y = lerp(group.current.rotation.y, pose.rotation[1], k);
    group.current.rotation.z = lerp(group.current.rotation.z, pose.rotation[2], k);

    const visible = pose.present || pose.trackingLost;
    group.current.visible = visible;

    const targetOpacity = pose.trackingLost ? 0.34 : 1;
    skinMat.opacity = lerp(skinMat.opacity, targetOpacity, 0.18);
    cuffMat.opacity = lerp(cuffMat.opacity, targetOpacity, 0.18);
    skinMat.emissive.set(pose.trackingLost ? '#f59e0b' : '#000000');
    skinMat.emissiveIntensity = pose.trackingLost ? 0.24 + Math.sin(clock.elapsedTime * 5) * 0.12 : 0;

    if (lostHalo.current) {
      lostHalo.current.visible = pose.trackingLost;
      lostHalo.current.rotation.z = clock.elapsedTime * 1.4;
    }

    const fk = 1 - Math.exp(-dt / 0.032);
    for (let i = 0; i < 4; i++) {
      smoothCurls.current[i] = lerp(smoothCurls.current[i], pose.curls[i], fk);
    }
    smoothThumb.current = lerp(smoothThumb.current, pose.thumbCurl, fk);
    const pinchRatio = clamp(1 - (pose.pinch - 0.26) / 0.85, 0, 1);
    smoothPinch.current = lerp(smoothPinch.current, pinchRatio, fk);

    // Apply forward kinematics along each flat-hierarchy bone chain in Armature space
    for (let c = 0; c < chains.length; c++) {
      const chain = chains[c];
      for (let j = 0; j < chain.nodes.length; j++) {
        chain.nodes[j].position.copy(chain.bindPos[j]);
        chain.nodes[j].quaternion.copy(chain.bindQuat[j]);
      }

      if (chain.name === 'thumb') {
        const tCurl = smoothThumb.current;
        const pRatio = smoothPinch.current;
        const angles = [0.16 + pRatio * 0.42, tCurl * 0.58 + pRatio * 0.28, tCurl * 0.72, 0];
        for (let j = 0; j < chain.nodes.length - 1; j++) {
          const angle = angles[j] ?? 0;
          if (Math.abs(angle) < 1e-4) continue;
          const pivot = chain.nodes[j].position.clone();
          tmpQuat.setFromAxisAngle(chain.axis, angle);
          for (let m = j; m < chain.nodes.length; m++) {
            tmpVec.copy(chain.nodes[m].position).sub(pivot).applyQuaternion(tmpQuat).add(pivot);
            chain.nodes[m].position.copy(tmpVec);
            chain.nodes[m].quaternion.premultiply(tmpQuat);
          }
        }
        continue;
      }

      const fingerIdx = c - 1; // index=0, middle=1, ring=2, pinky=3
      const curl = smoothCurls.current[fingerIdx] ?? 0.1;
      // Joints: 0=metacarpal(fixed), 1=proximal(MCP), 2=intermediate(PIP), 3=distal(DIP)
      const jointAngles = [0, curl * 0.92, curl * 1.05, curl * 0.72, 0];
      for (let j = 1; j < chain.nodes.length - 1; j++) {
        const angle = jointAngles[j] ?? 0;
        if (Math.abs(angle) < 1e-4) continue;
        const pivot = chain.nodes[j].position.clone();
        tmpQuat.setFromAxisAngle(chain.axis, angle);
        for (let m = j; m < chain.nodes.length; m++) {
          tmpVec.copy(chain.nodes[m].position).sub(pivot).applyQuaternion(tmpQuat).add(pivot);
          chain.nodes[m].position.copy(tmpVec);
          chain.nodes[m].quaternion.premultiply(tmpQuat);
        }
      }
    }
  });

  // Orient WebXR GLB hand so fingers point +Y, dorsal faces +Z, palm faces -Z
  const alignRot: [number, number, number] =
    side === 'Left' ? [0, -Math.PI / 2, Math.PI] : [0, Math.PI / 2, Math.PI];

  return (
    <group ref={group} visible={false}>
      <group position={[0, -0.06, 0]} rotation={alignRot} scale={3.15}>
        <primitive object={cloned} />
      </group>
      {/* Gloved forearm and rolled glove cuff, so the hand reads as a surgeon's
          arm entering the sterile field instead of a floating palm. */}
      <mesh castShadow material={skinMat} position={[0, -0.78, -0.05]} rotation={[0.045, 0, 0]}>
        <cylinderGeometry args={[0.102, 0.15, 0.68, 22]} />
      </mesh>
      <mesh castShadow material={skinMat} position={[0, -0.44, -0.02]} rotation={[0.07, 0, 0]}>
        <torusGeometry args={[0.132, 0.024, 10, 26]} />
      </mesh>
      {/* Scrub sleeve rolling over the glove cuff */}
      <mesh castShadow material={cuffMat} position={[0, -1.15, -0.1]} rotation={[0.04, 0, 0]}>
        <cylinderGeometry args={[0.158, 0.172, 0.4, 20]} />
      </mesh>
      <mesh castShadow material={cuffMat} position={[0, -0.98, -0.08]} rotation={[0.05, 0, 0]}>
        <torusGeometry args={[0.158, 0.022, 8, 26]} />
      </mesh>
      <mesh ref={lostHalo} position={[0, -0.28, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.24, 0.015, 8, 28]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}

export function HandModel({ side, worldRef }: { side: HandSide; worldRef: MutableRefObject<WorldState> }) {
  return (
    <Suspense fallback={null}>
      <RiggedGLBHand side={side} worldRef={worldRef} />
    </Suspense>
  );
}

useGLTF.preload('/models/hands/left.glb');
useGLTF.preload('/models/hands/right.glb');
