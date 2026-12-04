import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import type { AnatomyOrganId, CoordinationView } from '../../types';
import { ANATOMY_ORGANS } from '../../data/anatomy';
import { COORDINATION_ORGAN_IDS } from '../../data/coordination';

/**
 * The BodyParts3D models share a large anatomical coordinate space. A single
 * uniform scale places the existing body at ~1.89 m long while keeping every
 * organ in its original skeletal relationship.
 *
 * Supine pose: local +Y (head) -> world -X, local +Z (front) -> world +Y.
 * The skeleton atlas confirms the model's front is +Z, so this lays the
 * patient face-up on the mattress with the head on the pillow.
 */
const PATIENT_SCALE = 0.46;
const PATIENT_POSITION: [number, number, number] = [0.02, 0.325, 0];
const SUPINE_ROTATION: [number, number, number] = [-Math.PI / 2, 0, Math.PI / 2];

interface ViewStyle {
  skin: number;
  muscle: number;
  bone: number;
  skinVisible: boolean;
  muscleVisible: boolean;
  boneVisible: boolean;
}

const VIEW_STYLES: Record<CoordinationView, ViewStyle> = {
  external: {
    skin: 0.985,
    muscle: 0,
    bone: 0,
    skinVisible: true,
    muscleVisible: false,
    boneVisible: false,
  },
  anatomy: {
    skin: 0.16,
    muscle: 0.36,
    bone: 0.56,
    skinVisible: true,
    muscleVisible: true,
    boneVisible: true,
  },
  organs: {
    skin: 0.035,
    muscle: 0.045,
    bone: 0.085,
    skinVisible: true,
    muscleVisible: true,
    boneVisible: true,
  },
};

const ORGAN_COLORS: Partial<Record<AnatomyOrganId, string>> = {
  heart: '#a51d2d',
  lungs: '#d9a0a8',
  liver: '#7f3327',
  stomach: '#b86f62',
  small_intestine: '#c98a6e',
  kidneys: '#8b322c',
};
const HEART_VESSEL_COLOR = '#ef4444';
const LUNG_AIRWAY_COLOR = '#cbd5e1';

function PatientOrgan({
  organId,
  selected,
  highlighted,
  rotation,
  zoom,
  onSelect,
}: {
  organId: AnatomyOrganId;
  selected: boolean;
  highlighted: boolean;
  rotation: number;
  zoom: number;
  onSelect: (id: AnatomyOrganId) => void;
}) {
  const info = ANATOMY_ORGANS[organId];
  const { scene } = useGLTF(info.modelUrl);
  const [hovered, setHovered] = useState(false);

  const prepared = useMemo(() => {
    const root = SkeletonUtils.clone(scene);
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const lower = mesh.name.toLowerCase();
      let color = ORGAN_COLORS[organId] ?? '#c98a6e';
      if (organId === 'heart' && (lower.includes('coronary') || lower.includes('vessel'))) {
        color = HEART_VESSEL_COLOR;
      }
      if (organId === 'lungs' && (lower.includes('trachea') || lower.includes('bronch'))) {
        color = LUNG_AIRWAY_COLOR;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.material = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.34,
        clearcoatRoughness: 0.4,
        sheen: 0.22,
        sheenColor: new THREE.Color('#ffd9d0'),
        emissive: '#000000',
        emissiveIntensity: 0,
        side: THREE.DoubleSide,
      });
    });
    // The organ geometry is authored in skeleton space. Find its own centre so
    // the inspector rotation/zoom pivots around the organ, not the whole body.
    const box = new THREE.Box3().setFromObject(root);
    const centre = box.getCenter(new THREE.Vector3());
    return { root, centre };
  }, [scene, organId]);

  useEffect(() => {
    prepared.root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const material = (obj as THREE.Mesh).material as THREE.MeshPhysicalMaterial | null;
      if (!material) return;
      material.emissive.set(
        selected && highlighted ? '#0ea5e9' : hovered && highlighted ? '#38bdf8' : '#000000',
      );
      material.emissiveIntensity = selected && highlighted ? 0.22 : hovered && highlighted ? 0.14 : 0;
    });
  }, [prepared, selected, hovered, highlighted]);

  useEffect(
    () => () => {
      prepared.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          ((obj as THREE.Mesh).material as THREE.Material).dispose();
        }
      });
    },
    [prepared],
  );

  const { root, centre } = prepared;

  return (
    <group
      position={info.position}
      scale={info.scale}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(organId);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <group position={centre} rotation={[0, selected ? rotation : 0, 0]} scale={selected ? zoom : 1}>
        <group position={[-centre.x, -centre.y, -centre.z]}>
          <primitive object={root} />
        </group>
      </group>
    </group>
  );
}

function bodyMaterial(color: string, opacity: number, roughness: number) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.5,
    sheen: 0.38,
    sheenColor: new THREE.Color('#ffe0d1'),
    transparent: opacity < 0.999,
    opacity,
    depthWrite: opacity > 0.85,
    side: THREE.DoubleSide,
  });
}

function PatientBody({ view }: { view: CoordinationView }) {
  const external = useGLTF(ANATOMY_ORGANS.external_body.modelUrl);
  const muscles = useGLTF(ANATOMY_ORGANS.muscles.modelUrl);
  const skeleton = useGLTF(ANATOMY_ORGANS.skeleton.modelUrl);

  const skinMaterial = useMemo(() => bodyMaterial('#c89578', VIEW_STYLES.external.skin, 0.58), []);
  const muscleMaterial = useMemo(() => bodyMaterial('#9f3942', VIEW_STYLES.anatomy.muscle, 0.48), []);
  const boneMaterial = useMemo(() => bodyMaterial('#e3d8c3', VIEW_STYLES.anatomy.bone, 0.6), []);

  const skinModel = useMemo(() => {
    const root = SkeletonUtils.clone(external.scene);
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      mesh.material = skinMaterial;
      mesh.renderOrder = 4;
    });
    return root;
  }, [external.scene, skinMaterial]);

  const muscleModel = useMemo(() => {
    const root = SkeletonUtils.clone(muscles.scene);
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      mesh.material = muscleMaterial;
      mesh.renderOrder = 3;
    });
    return root;
  }, [muscles.scene, muscleMaterial]);

  const skeletonModel = useMemo(() => {
    const root = SkeletonUtils.clone(skeleton.scene);
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      mesh.material = boneMaterial;
      mesh.renderOrder = 2;
    });
    return root;
  }, [skeleton.scene, boneMaterial]);

  useEffect(() => {
    const style = VIEW_STYLES[view];
    const apply = (material: THREE.MeshPhysicalMaterial, opacity: number) => {
      material.opacity = opacity;
      material.transparent = opacity < 0.999;
      material.depthWrite = opacity > 0.85;
      material.needsUpdate = true;
    };
    apply(skinMaterial, style.skin);
    apply(muscleMaterial, style.muscle);
    apply(boneMaterial, style.bone);
  }, [view, skinMaterial, muscleMaterial, boneMaterial]);

  useEffect(
    () => () => {
      skinMaterial.dispose();
      muscleMaterial.dispose();
      boneMaterial.dispose();
    },
    [skinMaterial, muscleMaterial, boneMaterial],
  );

  return (
    <group>
      <primitive
        object={skinModel}
        position={ANATOMY_ORGANS.external_body.position}
        scale={ANATOMY_ORGANS.external_body.scale}
      />
      {VIEW_STYLES[view].muscleVisible && (
        <primitive
          object={muscleModel}
          position={ANATOMY_ORGANS.muscles.position}
          scale={ANATOMY_ORGANS.muscles.scale * 0.975}
        />
      )}
      {VIEW_STYLES[view].boneVisible && (
        <primitive
          object={skeletonModel}
          position={ANATOMY_ORGANS.skeleton.position}
          scale={ANATOMY_ORGANS.skeleton.scale}
        />
      )}
    </group>
  );
}

export interface CoordinationPatientProps {
  view: CoordinationView;
  selectedOrgan: AnatomyOrganId | null;
  organRotation?: number;
  organZoom?: number;
  onSelectOrgan?: (id: AnatomyOrganId) => void;
}

export function CoordinationPatient({
  view,
  selectedOrgan,
  organRotation = 0,
  organZoom = 1,
  onSelectOrgan,
}: CoordinationPatientProps) {
  const organsVisible = view !== 'external';
  const handleSelect = onSelectOrgan ?? (() => {});
  const bodyRef = useRef<THREE.Group>(null);

  useEffect(() => {
    (window as unknown as { __coordMounted?: number }).__coordMounted =
      ((window as unknown as { __coordMounted?: number }).__coordMounted ?? 0) + 1;
    const timer = window.setTimeout(() => {
      if (!bodyRef.current) {
        (window as unknown as { __coordBox?: unknown }).__coordBox = 'no-ref';
        return;
      }
      const info = { children: bodyRef.current.children.length, meshes: 0, skinned: 0, names: [] as string[] };
      bodyRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) info.meshes += 1;
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) info.skinned += 1;
        if (obj.name && info.names.length < 12) info.names.push(obj.name);
      });
      const box = new THREE.Box3().setFromObject(bodyRef.current);
      (window as unknown as { __coordBox?: unknown }).__coordBox = {
        info,
        min: box.min.toArray().map((n) => (Number.isFinite(n) ? +n.toFixed(3) : String(n))),
        max: box.max.toArray().map((n) => (Number.isFinite(n) ? +n.toFixed(3) : String(n))),
      };
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [view]);

  return (
    <>
      <group ref={bodyRef} position={PATIENT_POSITION} rotation={SUPINE_ROTATION}>
        <group scale={PATIENT_SCALE}>
          <Suspense fallback={null}>
            <PatientBody view={view} />
            <group visible={organsVisible}>
              {COORDINATION_ORGAN_IDS.map((organId) => (
                <PatientOrgan
                  key={organId}
                  organId={organId}
                  selected={selectedOrgan === organId}
                  highlighted={organsVisible}
                  rotation={organRotation}
                  zoom={organZoom}
                  onSelect={handleSelect}
                />
              ))}
            </group>
          </Suspense>
        </group>
      </group>
      {/* Closed eyelids on the supine face, which points up (+Y). */}
      {[-0.045, 0.045].map((z) => (
        <mesh key={`eyelid-${z}`} position={[-0.868, 0.446, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.022, 0.0038, 6, 16, Math.PI]} />
          <meshStandardMaterial color="#5c3f35" roughness={0.66} />
        </mesh>
      ))}
    </>
  );
}
