import { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject, ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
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
import { ToolModel } from './Tools';
import { TrainingObjects } from './TrainingObjects';
import { CoordinationPatient } from './CoordinationPatient';

const OR_TARGET: [number, number, number] = [0.0, 0.24, 0.05];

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

function CameraRig({
  preset,
  module,
  isolatedOrgan,
  selectedOrgan,
  compareActive,
  manualDragging,
}: {
  preset: CameraPreset;
  module: WorkspaceModule;
  isolatedOrgan: AnatomyOrganId | null;
  selectedOrgan: AnatomyOrganId | null;
  compareActive: boolean;
  manualDragging: boolean;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const desiredPos = useRef(new THREE.Vector3(...OR_PRESET_VIEWS.default.pos));
  const desiredTarget = useRef(new THREE.Vector3(...OR_PRESET_VIEWS.default.target));
  const animating = useRef(false);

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

  useFrame(({ clock }, dt) => {
    const controls = controlsRef.current;
    if (!controls) return;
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
  const fallback = <Canvas2DFallback worldRef={worldRef} />;

  if (!webglReady) return fallback;

  const isHigh = quality === 'high';

  return (
    <SceneBoundary fallback={fallback}>
      <Canvas
        shadows
        dpr={isHigh ? [1, 1.5] : [1, 1.15]}
        camera={{ position: [0, 1.65, 4.8], fov: 43, near: 0.1, far: 60 }}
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
          shadow-mapSize={isHigh ? [1024, 1024] : [512, 512]}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-4.5, 4.2, -3]} intensity={0.95} color="#38bdf8" />
        <pointLight position={[-4.5, 3, 2]} intensity={16} distance={12} color="#2a8dd8" />
        <pointLight position={[4.5, 2.7, -1]} intensity={12} distance={11} color="#818cf8" />

        <Environment resolution={128}>
          <Lightformer form="rect" intensity={2.1} color="#e0f2fe" position={[0, 5, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 4, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#bae6fd" position={[-5, 2, 3]} rotation={[0, Math.PI / 2, 0]} scale={[5, 4, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#c7d2fe" position={[5, 2, -2]} rotation={[0, -Math.PI / 2, 0]} scale={[5, 4, 1]} />
        </Environment>

        <Suspense fallback={null}>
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
              <TrainingObjects worldRef={worldRef} />
              <HandModel side="Left" worldRef={worldRef} />
              <HandModel side="Right" worldRef={worldRef} />
              <ToolModel side="Left" worldRef={worldRef} />
              <ToolModel side="Right" worldRef={worldRef} />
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

          {isHigh && (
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
        />
      </Canvas>
    </SceneBoundary>
  );
}
