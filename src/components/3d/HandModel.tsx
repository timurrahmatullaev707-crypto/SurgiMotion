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
        color: side === 'Left' ? '#9fc3cf' : '#a6c9d5',
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.58,
        clearcoatRoughness: 0.26,
        sheen: 0.34,
        sheenColor: new THREE.Color('#dcf5fa'),
        envMapIntensity: 1.15,
        ior: 1.46,
        specularIntensity: 0.72,
        bumpMap: bump,
        bumpScale: 0.0017,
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

  const { cloned, chains, bones } = useMemo(() => {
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
    return {
      cloned: root,
      chains: built,
      bones: {
        wrist: byName.get('wrist') ?? null,
        indexMc: byName.get('index-finger-metacarpal') ?? null,
        pinkyMc: byName.get('pinky-finger-metacarpal') ?? null,
        middleBase: byName.get('middle-finger-phalanx-proximal') ?? null,
        middleTip: byName.get('middle-finger-tip') ?? null,
      },
    };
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
  const thumbTipWorld = useMemo(() => new THREE.Vector3(), []);
  const indexTipWorld = useMemo(() => new THREE.Vector3(), []);
  const gripDir = useMemo(() => new THREE.Vector3(), []);
  const palmNormal = useMemo(() => new THREE.Vector3(), []);
  const middleBaseWorld = useMemo(() => new THREE.Vector3(), []);
  const middleTipWorld = useMemo(() => new THREE.Vector3(), []);
  const indexMcWorld = useMemo(() => new THREE.Vector3(), []);
  const pinkyMcWorld = useMemo(() => new THREE.Vector3(), []);
  const wristWorld = useMemo(() => new THREE.Vector3(), []);
  const spreadVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, dt) => {
    const pose = worldRef.current.hands[side];
    if (!group.current) return;

    // The simulation engine already filters the tracked pose (camera dead
    // zones + a short low-pass). Copy it straight onto the rig so the hand does
    // not inherit a second smoothing stage, which made it feel laggy and made
    // the instrument trail behind the fingers.
    group.current.position.set(pose.position.x, pose.position.y, pose.position.z);
    group.current.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]);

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

    // A real pencil grip: when a tool is held the fingers wrap the handle even
    // if the tracked fingers are partly open, while the thumb stays opposed.
    const held = worldRef.current.heldInstrument?.[side] ?? null;
    const gripAmount = held ? 1 : smoothPinch.current * 0.4;
    const gripPose: [number, number, number, number] = [0.58, 0.68, 0.78, 0.86];
    for (let i = 0; i < 4; i++) {
      smoothCurls.current[i] = lerp(smoothCurls.current[i], lerp(pose.curls[i], gripPose[i], gripAmount), 0.5);
    }
    smoothThumb.current = lerp(smoothThumb.current, lerp(pose.thumbCurl, 0.66, gripAmount), 0.5);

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

    // Resolve the pinch point from the actual thumb/index tips, so an
    // instrument is always seated exactly between the fingers.
    const thumbChain = chains.find((chain) => chain.name === 'thumb');
    const indexChain = chains.find((chain) => chain.name === 'index');
    const thumbTip = thumbChain?.nodes[thumbChain.nodes.length - 1];
    const indexTip = indexChain?.nodes[indexChain.nodes.length - 1];
    if (thumbTip && indexTip) {
      group.current.updateWorldMatrix(true, true);
      thumbTip.getWorldPosition(thumbTipWorld);
      indexTip.getWorldPosition(indexTipWorld);
      pose.pinchPoint.x = (thumbTipWorld.x + indexTipWorld.x) * 0.5;
      pose.pinchPoint.y = (thumbTipWorld.y + indexTipWorld.y) * 0.5;
      pose.pinchPoint.z = (thumbTipWorld.z + indexTipWorld.z) * 0.5;

      // Read the real finger and palm axes from the rig instead of guessing
      // them from the group rotation. This keeps the instrument aligned with
      // the hand even while the fingers curl and the wrist turns.
      if (bones.middleBase && bones.middleTip) {
        bones.middleBase.getWorldPosition(middleBaseWorld);
        bones.middleTip.getWorldPosition(middleTipWorld);
        gripDir.subVectors(middleTipWorld, middleBaseWorld);
        if (gripDir.lengthSq() > 1e-6) {
          gripDir.normalize();
          pose.gripForward.x = gripDir.x;
          pose.gripForward.y = gripDir.y;
          pose.gripForward.z = gripDir.z;
        } else {
          gripDir.set(0, 1, 0).applyQuaternion(group.current.quaternion).normalize();
          pose.gripForward.x = gripDir.x;
          pose.gripForward.y = gripDir.y;
          pose.gripForward.z = gripDir.z;
        }
      } else {
        gripDir.set(0, 1, 0).applyQuaternion(group.current.quaternion).normalize();
        pose.gripForward.x = gripDir.x;
        pose.gripForward.y = gripDir.y;
        pose.gripForward.z = gripDir.z;
      }

      if (bones.indexMc && bones.pinkyMc && bones.wrist) {
        bones.indexMc.getWorldPosition(indexMcWorld);
        bones.pinkyMc.getWorldPosition(pinkyMcWorld);
        bones.wrist.getWorldPosition(wristWorld);
        spreadVec.subVectors(indexMcWorld, pinkyMcWorld);
        palmNormal.crossVectors(gripDir, spreadVec);
        if (palmNormal.lengthSq() > 1e-6) {
          palmNormal.normalize();
          // The thumb always sits on the palmar side, so use it to pick the
          // correct sign of the palm normal for each hand.
          if (palmNormal.dot(thumbTipWorld) - palmNormal.dot(wristWorld) < 0) {
            palmNormal.negate();
          }
          pose.palmNormal.x = palmNormal.x;
          pose.palmNormal.y = palmNormal.y;
          pose.palmNormal.z = palmNormal.z;
        }
      }
    }
  });

  // Orient WebXR GLB hand so fingers point +Y, dorsal faces +Z, palm faces -Z
  const alignRot: [number, number, number] =
    side === 'Left' ? [0, -Math.PI / 2, Math.PI] : [0, Math.PI / 2, Math.PI];

  return (
    <group ref={group} visible={false}>
      <group position={[0, -0.06, 0]} rotation={alignRot} scale={1}>
        <primitive object={cloned} />
      </group>
      {/* Gloved forearm and rolled glove cuff, so the hand reads as a surgeon's
          arm entering the sterile field instead of a floating palm. Sized to a
          real forearm (~18 cm hand, ~26 cm wrist-to-cuff). */}
      <mesh
        castShadow
        material={skinMat}
        position={[0.005, -0.33, side === 'Left' ? -0.04 : 0.04]}
        rotation={[0.03, 0, 0]}
      >
        <cylinderGeometry args={[0.03, 0.043, 0.42, 22]} />
      </mesh>
      <mesh
        castShadow
        material={skinMat}
        position={[0.005, -0.128, side === 'Left' ? -0.04 : 0.04]}
        rotation={[0.05, 0, 0]}
      >
        <torusGeometry args={[0.044, 0.009, 10, 26]} />
      </mesh>
      {/* Soft glove folds down the forearm */}
      <mesh
        castShadow
        material={skinMat}
        position={[0.005, -0.21, side === 'Left' ? -0.04 : 0.04]}
        rotation={[0.05, 0, 0]}
      >
        <torusGeometry args={[0.037, 0.0035, 8, 24]} />
      </mesh>
      <mesh
        castShadow
        material={skinMat}
        position={[0.005, -0.3, side === 'Left' ? -0.04 : 0.04]}
        rotation={[0.05, 0, 0]}
      >
        <torusGeometry args={[0.041, 0.003, 8, 24]} />
      </mesh>
      {/* Scrub sleeve rolling over the glove cuff */}
      <mesh
        castShadow
        material={cuffMat}
        position={[0.005, -0.62, side === 'Left' ? -0.05 : 0.05]}
        rotation={[0.02, 0, 0]}
      >
        <cylinderGeometry args={[0.05, 0.058, 0.36, 20]} />
      </mesh>
      <mesh
        castShadow
        material={cuffMat}
        position={[0.005, -0.455, side === 'Left' ? -0.045 : 0.045]}
        rotation={[0.03, 0, 0]}
      >
        <torusGeometry args={[0.051, 0.006, 8, 26]} />
      </mesh>
      <mesh ref={lostHalo} position={[0, -0.14, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.13, 0.008, 8, 28]} />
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
