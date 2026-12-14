import { Suspense, useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import type { AnatomyOrganId, CoordinationView } from '../../types';
import { ANATOMY_ORGANS } from '../../data/anatomy';
import { COORDINATION_ORGAN_IDS } from '../../data/coordination';
import { bakePatientSkin, type PatientSkinMaps } from '../../utils/patientSkin';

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
    metalness: 0.01,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48,
    sheen: 0.4,
    sheenColor: new THREE.Color('#ffe0d1'),
    transparent: opacity < 0.999,
    opacity,
    depthWrite: opacity > 0.85,
    side: THREE.DoubleSide,
    ior: 1.42,
    specularIntensity: 0.52,
    envMapIntensity: 0.92,
  });
}

function PatientBody({ view }: { view: CoordinationView }) {
  const patient = useGLTF('/models/human/patient.glb');
  const muscles = useGLTF(ANATOMY_ORGANS.muscles.modelUrl);
  const skeleton = useGLTF(ANATOMY_ORGANS.skeleton.modelUrl);

  const skinResources = useMemo(() => {
    const root = SkeletonUtils.clone(patient.scene);
    let geometry: THREE.BufferGeometry | null = null;
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh || geometry) return;
      geometry = ((obj as THREE.Mesh).geometry as THREE.BufferGeometry).clone();
    });
    const maps: PatientSkinMaps | null = geometry ? bakePatientSkin(geometry) : null;
    if (geometry) (geometry as THREE.BufferGeometry).dispose();

    const material = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: maps?.albedo ?? null,
      roughnessMap: maps?.roughness ?? null,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.62,
      sheen: 0.48,
      sheenColor: new THREE.Color('#ffd9cb'),
      ior: 1.42,
      specularIntensity: 0.45,
      envMapIntensity: 0.75,
      transparent: VIEW_STYLES.external.skin < 0.999,
      opacity: VIEW_STYLES.external.skin,
      depthWrite: true,
      side: THREE.FrontSide,
    });

    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // The skin is a visual shell only; clicks should hit the organs/layers.
      mesh.raycast = () => {};
      mesh.material = material;
      mesh.renderOrder = 4;
    });

    return { root, material, maps };
  }, [patient.scene]);

  const muscleMaterial = useMemo(() => bodyMaterial('#9f3942', VIEW_STYLES.anatomy.muscle, 0.48), []);
  const boneMaterial = useMemo(() => bodyMaterial('#e3d8c3', VIEW_STYLES.anatomy.bone, 0.6), []);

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
    apply(skinResources.material, style.skin);
    apply(muscleMaterial, style.muscle);
    apply(boneMaterial, style.bone);
  }, [view, skinResources.material, muscleMaterial, boneMaterial]);

  useEffect(
    () => () => {
      skinResources.material.dispose();
      skinResources.maps?.dispose();
      muscleMaterial.dispose();
      boneMaterial.dispose();
    },
    [skinResources, muscleMaterial, boneMaterial],
  );

  return (
    <group>
      <primitive object={skinResources.root} />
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

  return (
    <group position={PATIENT_POSITION} rotation={SUPINE_ROTATION}>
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
  );
}

useGLTF.preload('/models/human/patient.glb');
