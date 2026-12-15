import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import type {
  AnatomyLayerId,
  AnatomyOrganId,
  AnatomyInteractionPhase,
  AppMode,
  CalibrationMap,
  CameraPreset,
  ClippingAxis,
  ControlMode,
  CoordinationView,
  HandSide,
  ScoreBreakdown,
  SessionMetrics,
  Settings,
  WorkspaceModule,
} from './types';
import { SurgicalScene } from './components/3d/SurgicalScene';
import type { AnatomySelection } from './components/3d/AnatomyModel';
import { useHandTracker } from './hand-tracking/useHandTracker';
import { useManualInput } from './hooks/useManualInput';
import { useSimulationEngine } from './hooks/useSimulationEngine';
import { CalibrationModal, DEFAULT_CALIBRATION } from './components/camera/CalibrationModal';
import { ConnectionBadge, Header } from './components/dashboard/Header';
import { ResultsPanel } from './components/dashboard/ResultsPanel';
import { StatusPanel } from './components/dashboard/StatusPanel';
import { SurgicalProcedurePanel } from './components/training/SurgicalProcedurePanel';
import { ControlPanel } from './components/controls/ControlPanel';
import { TrainingHUD } from './components/training/TrainingHUD';
import { ClinicalCaseIntro } from './components/clinical/ClinicalCaseIntro';
import { ClinicalCaseResult } from './components/clinical/ClinicalCaseResult';
import { AnatomyPanel } from './components/anatomy/AnatomyPanel';
import { CoordinationAnatomyPanel } from './components/training/CoordinationAnatomyPanel';
import { AnatomyAssistant } from './components/assistant/AnatomyAssistant';
import { QUIZ_ORGAN_IDS } from './data/anatomy';
import { CLINICAL_CASES } from './data/clinicalCases';
import { clamp, detectHandGesture, fingerCurls, palmCenter, pinchDistance, thumbCurlAmount } from './utils/math';
import { setAudioEnabled } from './utils/audio';
import {
  getActiveCaseId,
  getCompletedCaseIds,
  getProcedureSnapshot,
  getRecommendedCaseId,
  markActiveCaseComplete,
  resetClinicalProgress,
  resetProcedure,
  startCase,
  subscribeProcedure,
} from './simulation/procedure';

const DEFAULT_LAYERS: Record<AnatomyLayerId, boolean> = {
  external: false,
  muscular: true,
  skeletal: true,
  cardiovascular: true,
  respiratory: true,
  digestive: true,
  urinary: true,
  nervous: true,
};

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<AppMode>('calibration');
  const [module, setModule] = useState<WorkspaceModule>('anatomy');
  const [controlMode, setControlMode] = useState<ControlMode>('camera');
  const [autoDemo, setAutoDemo] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('default');
  const [mouseHand, setMouseHand] = useState<HandSide | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [calibration, setCalibration] = useState<CalibrationMap>(DEFAULT_CALIBRATION);
  // Clinical practice flow: briefing -> operation -> result -> next patient.
  const [clinicalOpen, setClinicalOpen] = useState(false);
  const [briefingCaseId, setBriefingCaseId] = useState<string | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultCaseId, setResultCaseId] = useState<string | null>(null);
  const clinicalSessionRef = useRef(false);
  const completedCaseRef = useRef<string | null>(null);
  const [settings, setSettings] = useState<Settings>({
    sensitivity: 1,
    smoothing: 0.26,
    mirrored: true,
    sound: true,
    quality: 'high',
  });
  const [showSettings, setShowSettings] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [assistantPrompt, setAssistantPrompt] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<{ score: ScoreBreakdown; metrics: SessionMetrics } | null>(null);

  // Anatomy Lab state
  const [visibleLayers, setVisibleLayers] = useState<Record<AnatomyLayerId, boolean>>(DEFAULT_LAYERS);
  const [anatomySelection, setAnatomySelection] = useState<AnatomySelection | null>({ organId: 'heart', subName: null });
  const [isolatedOrgan, setIsolatedOrgan] = useState<AnatomyOrganId | null>(null);
  const [inspectingOrgan, setInspectingOrgan] = useState<AnatomyOrganId | null>(null);
  const [organPhase, setOrganPhase] = useState<AnatomyInteractionPhase>('anatomical');
  const organTimerRef = useRef<number | null>(null);
  const [compareOrgans, setCompareOrgans] = useState<[AnatomyOrganId, AnatomyOrganId] | null>(null);
  const [externalOpacity, setExternalOpacity] = useState(0.22);
  const [muscleOpacity, setMuscleOpacity] = useState(0.28);
  const [clipAxis, setClipAxis] = useState<ClippingAxis>('none');
  const [clipOffset, setClipOffset] = useState(0);
  const [animatePhysiology, setAnimatePhysiology] = useState(true);
  const [gestureControlEnabled, setGestureControlEnabled] = useState(true);

  // Coordination anatomy layer state
  const [coordinationView, setCoordinationView] = useState<CoordinationView>('external');
  const [coordinationOrgan, setCoordinationOrgan] = useState<AnatomyOrganId | null>('heart');
  const [coordinationOrganRotation, setCoordinationOrganRotation] = useState(0);
  const [coordinationOrganZoom, setCoordinationOrganZoom] = useState(1);

  // Webcam Gesture UI Cursor (for pointing/pinching menu buttons)
  const [uiCursor, setUiCursor] = useState<{ x: number; y: number; active: boolean; pinching: boolean }>({
    x: 0,
    y: 0,
    active: false,
    pinching: false,
  });
  const wasUiPinchRef = useRef(false);

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizAttempts, setQuizAttempts] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const previousMode = useRef<AppMode>('calibration');
  const entryCameraStartedRef = useRef(false);

  const stopDemo = useCallback(() => setAutoDemo(false), []);
  const { frameRef, status, start: startCamera, stop: stopCamera } = useHandTracker({
    videoRef,
    mirrored: settings.mirrored,
    onFirstHands: stopDemo,
  });
  const { inputRef: manualRef, toggleMousePinch } = useManualInput(controlMode === 'manual', mouseHand);

  // The app now opens straight into the camera stage. Ask for the webcam once
  // on entry so the pupil lands in calibration instead of a menu.
  useEffect(() => {
    if (entryCameraStartedRef.current) return;
    entryCameraStartedRef.current = true;
    if (status.state === 'idle') void startCamera();
  }, [startCamera, status.state]);

  const handleComplete = useCallback((metrics: SessionMetrics, score: ScoreBreakdown) => {
    setResults({ metrics, score });
    setRunning(false);
  }, []);

  const { worldRef, snapshot, reset, swapTools, selectTool, toggleAttachTools } = useSimulationEngine({
    frameRef,
    manualRef,
    calibration,
    settings,
    controlMode,
    autoDemo,
    running: running && module === 'coordination',
    coordination: module === 'coordination',
    onComplete: handleComplete,
    onRealHands: stopDemo,
  });

  // Webcam menu navigation: pointing/pinching over UI panels highlights & clicks interactive buttons
  useEffect(() => {
    if (status.state !== 'ready' || controlMode !== 'camera' || !gestureControlEnabled) {
      setUiCursor((prev) => (prev.active ? { ...prev, active: false } : prev));
      return;
    }
    const timer = window.setInterval(() => {
      const frame = frameRef.current;
      if (!frame || performance.now() - frame.receivedAt > 260) {
        setUiCursor((prev) => (prev.active ? { ...prev, active: false } : prev));
        return;
      }
      const pointer = frame.hands.find((h) => h.side === 'Right') ?? frame.hands[0];
      if (!pointer) {
        setUiCursor((prev) => (prev.active ? { ...prev, active: false } : prev));
        return;
      }
      const gesture = detectHandGesture(
        fingerCurls(pointer.landmarks),
        thumbCurlAmount(pointer.landmarks),
        pinchDistance(pointer.landmarks),
      );
      if (gesture !== 'point' && gesture !== 'pinch') {
        wasUiPinchRef.current = false;
        setUiCursor((prev) => (prev.active ? { ...prev, active: false } : prev));
        return;
      }
      const tip = gesture === 'point' ? pointer.landmarks[8] : palmCenter(pointer.landmarks);
      const sx = clamp(tip.x * window.innerWidth, 8, window.innerWidth - 8);
      const sy = clamp(tip.y * window.innerHeight, 8, window.innerHeight - 8);
      const isPinch = gesture === 'pinch';
      setUiCursor({ x: sx, y: sy, active: true, pinching: isPinch });

      if (isPinch && !wasUiPinchRef.current) {
        const el = document.elementFromPoint(sx, sy);
        const btn = el?.closest('[data-ui-interactive] button');
        if (btn instanceof HTMLButtonElement && !btn.disabled) {
          btn.click();
        }
      }
      wasUiPinchRef.current = isPinch;
    }, 65);
    return () => window.clearInterval(timer);
  }, [controlMode, frameRef, gestureControlEnabled, status.state]);

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => () => {
    if (organTimerRef.current !== null) window.clearTimeout(organTimerRef.current);
  }, []);

  // Keep the procedural theatre audio in step with the settings toggle.
  useEffect(() => {
    setAudioEnabled(settings.sound);
  }, [settings.sound]);

  const updateSettings = (patch: Partial<Settings>) => setSettings((prev) => ({ ...prev, ...patch }));

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked in embedded previews.
    }
  };

  const openCalibration = () => {
    previousMode.current = mode;
    setMode('calibration');
    setShowSettings(false);
  };

  const closeCalibration = () => {
    // Skipping the entry camera stage falls back to mouse control instead of
    // returning to a menu that no longer exists.
    if (previousMode.current === 'calibration') {
      setControlMode('manual');
      setMouseHand('Right');
      setAutoDemo(false);
    }
    setMode('running');
  };

  const finishCalibration = (next: CalibrationMap) => {
    setCalibration(next);
    setAutoDemo(false);
    setControlMode('camera');
    setMouseHand(null);
    setResults(null);
    // Calibration finishes by opening the operation directly; the camera keeps
    // running and the newly calibrated hands drive the session.
    setModule('coordination');
    reset();
    resetProcedure();
    setRunning(true);
    setMode('running');
  };

  // ---- Clinical practice flow -------------------------------------------
  // The case is chosen only through an explicit "Klinik amaliyot" action.
  // Every finished case is persisted, so the next entry gives a new disease.

  const openClinical = useCallback(() => {
    const nextId = getRecommendedCaseId();
    if (!nextId) {
      // Every case is already finished: show the final report/rotation.
      const completed = getCompletedCaseIds();
      setResultCaseId(completed[completed.length - 1] ?? CLINICAL_CASES[0].id);
      setResultOpen(true);
      setClinicalOpen(false);
      return;
    }
    startCase(nextId);
    clinicalSessionRef.current = true;
    completedCaseRef.current = null;
    setBriefingCaseId(nextId);
    setClinicalOpen(true);
    setResultOpen(false);
    setResultCaseId(null);
    setModule('coordination');
    setMode('running');
    setControlMode('camera');
    setMouseHand(null);
    setAutoDemo(false);
    setResults(null);
    reset();
    setRunning(false);
  }, [reset]);

  const beginClinicalCase = useCallback(() => {
    setClinicalOpen(false);
    setResultOpen(false);
    // Start the camera when the operation actually begins, not while the
    // briefing is being read. A denied/errored camera falls back to the
    // keyboard/mouse controls.
    if (status.state === 'idle') void startCamera();
    const cameraBlocked = status.state === 'denied' || status.state === 'error';
    if (!cameraBlocked) {
      setControlMode('camera');
      setMouseHand(null);
    } else {
      stopCamera();
      setControlMode('manual');
      setMouseHand('Right');
    }
    setAutoDemo(false);
    setResults(null);
    completedCaseRef.current = null;
    reset();
    setRunning(true);
    setMode('running');
  }, [reset, startCamera, status.state, stopCamera]);

  const nextClinicalCase = () => {
    const nextId = getRecommendedCaseId();
    setResultOpen(false);
    setResultCaseId(null);
    if (!nextId) return;
    startCase(nextId);
    completedCaseRef.current = null;
    setBriefingCaseId(nextId);
    setClinicalOpen(true);
    setModule('coordination');
    setMode('running');
    setRunning(false);
    reset();
  };

  const retryClinicalCase = () => {
    const id = resultCaseId ?? getActiveCaseId();
    startCase(id);
    completedCaseRef.current = null;
    setResultOpen(false);
    setResultCaseId(null);
    setClinicalOpen(false);
    setModule('coordination');
    setMode('running');
    setRunning(true);
    reset();
  };

  const restartClinicalRotation = () => {
    resetClinicalProgress();
    const first = getRecommendedCaseId() ?? CLINICAL_CASES[0].id;
    startCase(first);
    completedCaseRef.current = null;
    setBriefingCaseId(first);
    setClinicalOpen(true);
    setResultOpen(false);
    setResultCaseId(null);
    setModule('coordination');
    setMode('running');
    setRunning(false);
    reset();
  };

  // Record a finished operation once and open the result/quiz screen.
  useEffect(
    () =>
      subscribeProcedure(() => {
        if (!clinicalSessionRef.current) return;
        const snap = getProcedureSnapshot();
        if (!snap.completed) {
          if (completedCaseRef.current === snap.caseId) completedCaseRef.current = null;
          return;
        }
        if (completedCaseRef.current === snap.caseId) return;
        completedCaseRef.current = snap.caseId;
        markActiveCaseComplete();
        setResultCaseId(snap.caseId);
        setResultOpen(true);
      }),
    [],
  );

  // Dev-only convenience for headless checks: ?demo=1 / ?clinical=1 starts the
  // recommended case with automated hands. Production ignores the flag.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') !== '1' && params.get('clinical') !== '1') return;
    const nextId = getRecommendedCaseId() ?? CLINICAL_CASES[0].id;
    startCase(nextId);
    clinicalSessionRef.current = true;
    completedCaseRef.current = null;
    setModule('coordination');
    setMode('running');
    setControlMode('camera');
    setMouseHand(null);
    setAutoDemo(true);
    setResults(null);
    reset();
    setRunning(true);
    setClinicalOpen(false);
    setResultOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startManual = () => {
    stopCamera();
    setModule('coordination');
    setControlMode('manual');
    setMouseHand('Right');
    setAutoDemo(false);
    setResults(null);
    reset();
    resetProcedure();
    setRunning(true);
    setMode('running');
  };

  const restart = () => {
    setResults(null);
    reset();
    resetProcedure();
    setRunning(true);
    setMode('running');
  };

  const resetAnatomy = () => {
    if (organTimerRef.current !== null) window.clearTimeout(organTimerRef.current);
    setOrganPhase('anatomical');
    setVisibleLayers(DEFAULT_LAYERS);
    setIsolatedOrgan(null);
    setInspectingOrgan(null);
    setCompareOrgans(null);
    setExternalOpacity(0.22);
    setMuscleOpacity(0.28);
    setClipAxis('none');
    setClipOffset(0);
    setCameraPreset('default');
    setAnatomySelection({ organId: 'heart', subName: null });
  };

  const handleToggleInspect = (organId: AnatomyOrganId) => {
    if (organTimerRef.current !== null) window.clearTimeout(organTimerRef.current);
    if (inspectingOrgan === organId) {
      setOrganPhase('returned');
      setInspectingOrgan(null);
      organTimerRef.current = window.setTimeout(() => setOrganPhase('anatomical'), 900);
      return;
    }
    setAnatomySelection({ organId, subName: null });
    setInspectingOrgan(organId);
    setOrganPhase('detaching');
    organTimerRef.current = window.setTimeout(() => setOrganPhase('on_tray'), 700);
  };

  const toggleMode = () => {
    if (controlMode === 'camera') {
      stopCamera();
      setControlMode('manual');
      setMouseHand('Right');
      setAutoDemo(false);
    } else {
      setControlMode('camera');
      setMouseHand(null);
      if (status.state !== 'ready') openCalibration();
    }
    setShowSettings(false);
  };

  const handleChangeModule = (next: WorkspaceModule) => {
    if (next === 'coordination') {
      // The operation opens through the clinical briefing, never by surprise.
      if (!clinicalSessionRef.current) {
        openClinical();
        return;
      }
      const snap = getProcedureSnapshot();
      if (snap.completed) {
        setResultCaseId(snap.caseId);
        setResultOpen(true);
        setModule('coordination');
        return;
      }
      if (module === 'coordination') return;
    }
    setModule(next);
    setIsolatedOrgan(null);
    setInspectingOrgan(null);
    setCompareOrgans(null);
    if (next === 'coordination') {
      resetProcedure();
      setRunning(true);
    }
    if (next === 'quiz') {
      setVisibleLayers({ ...DEFAULT_LAYERS, external: false, muscular: true });
      setMuscleOpacity(0.18);
      setClipAxis('none');
      setQuizIndex(0);
      setQuizScore(0);
      setQuizAttempts(0);
      setQuizFeedback('idle');
    }
  };

  const handleSelectAnatomy = (sel: AnatomySelection) => {
    setAnatomySelection(sel);
    setOrganPhase('selected');
    if (module === 'quiz' && quizIndex < QUIZ_ORGAN_IDS.length && quizFeedback !== 'correct') {
      const target = QUIZ_ORGAN_IDS[quizIndex];
      setQuizAttempts((a) => a + 1);
      if (sel.organId === target) {
        setQuizScore((s) => s + 1);
        setQuizFeedback('correct');
      } else {
        setQuizFeedback('wrong');
      }
    }
  };

  const applyLayerPreset = (preset: 'full' | 'organs' | 'musculoskeletal') => {
    setIsolatedOrgan(null);
    setCompareOrgans(null);
    if (preset === 'full') {
      setVisibleLayers({ ...DEFAULT_LAYERS, external: true });
      setExternalOpacity(0.22);
      setMuscleOpacity(0.32);
    } else if (preset === 'organs') {
      setVisibleLayers({ ...DEFAULT_LAYERS, external: false, muscular: false });
    } else {
      setVisibleLayers({
        external: false,
        skeletal: true,
        muscular: true,
        cardiovascular: false,
        respiratory: false,
        digestive: false,
        urinary: false,
        nervous: false,
      });
      setMuscleOpacity(0.88);
    }
  };

  const showNoCameraHelp =
    controlMode === 'camera' && mode === 'running' && (status.state === 'denied' || status.state === 'error') && !autoDemo;

  return (
    <div
      data-app-mode={mode}
      data-clinical-open={clinicalOpen ? '1' : '0'}
      data-clinical-session={clinicalSessionRef.current ? '1' : '0'}
      className="relative h-screen w-screen overflow-hidden bg-ink-950 font-sans text-white"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
      />

      <div className="absolute inset-0">
        <SurgicalScene
          worldRef={worldRef}
          module={module}
          preset={cameraPreset}
          quality={settings.quality}
          manualDragging={controlMode === 'manual' && mouseHand !== null}
          visibleLayers={visibleLayers}
          selectedOrgan={anatomySelection?.organId ?? null}
          isolatedOrgan={isolatedOrgan}
          inspectingOrgan={inspectingOrgan}
          compareOrgans={compareOrgans}
          externalOpacity={externalOpacity}
          muscleOpacity={muscleOpacity}
          clipAxis={clipAxis}
          clipOffset={clipOffset}
          animatePhysiology={animatePhysiology}
          gestureControlEnabled={gestureControlEnabled}
          organPhase={organPhase}
          onSelectAnatomy={handleSelectAnatomy}
          coordinationView={coordinationView}
          coordinationOrgan={coordinationOrgan}
          coordinationOrganRotation={coordinationOrganRotation}
          coordinationOrganZoom={coordinationOrganZoom}
          onSelectCoordinationOrgan={setCoordinationOrgan}
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(2,6,16,0.72)_100%)]" />

      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <Header
          module={module}
          status={status}
          controlMode={controlMode}
          elapsed={snapshot.elapsed}
          sound={settings.sound}
          fullscreen={fullscreen}
          cameraPreset={cameraPreset}
          assistantOpen={assistantOpen}
          onChangeModule={handleChangeModule}
          onCalibrate={openCalibration}
          onStopCamera={stopCamera}
          onReset={module === 'coordination' ? restart : resetAnatomy}
          onToggleSound={() => updateSettings({ sound: !settings.sound })}
          onToggleFullscreen={() => void toggleFullscreen()}
          onToggleSettings={() => {
            setShowSettings((v) => !v);
            setAssistantOpen(false);
          }}
          onToggleMode={toggleMode}
          onChangePreset={setCameraPreset}
          onToggleAssistant={() => {
            setAssistantOpen((v) => !v);
            setShowSettings(false);
          }}
        />

        <div className="flex min-h-0 flex-1 gap-3 p-3">
          <aside className="hidden w-[295px] shrink-0 lg:block xl:w-[318px]">
            <div className="h-full overflow-y-auto pr-1">
              {module === 'coordination' ? (
                <div className="space-y-3">
                  <SurgicalProcedurePanel />
                  <CoordinationAnatomyPanel
                    view={coordinationView}
                    selectedOrgan={coordinationOrgan}
                    rotation={coordinationOrganRotation}
                    zoom={coordinationOrganZoom}
                    onChangeView={setCoordinationView}
                    onSelectOrgan={(organId) => {
                      setCoordinationOrgan(organId);
                      setCoordinationOrganRotation(0);
                      setCoordinationOrganZoom(1);
                    }}
                    onChangeRotation={setCoordinationOrganRotation}
                    onChangeZoom={setCoordinationOrganZoom}
                  />
                </div>
              ) : (
                <AnatomyPanel
                  module={module}
                  visibleLayers={visibleLayers}
                  selection={anatomySelection}
                  isolatedOrgan={isolatedOrgan}
                  inspectingOrgan={inspectingOrgan}
                  compareOrgans={compareOrgans}
                  externalOpacity={externalOpacity}
                  muscleOpacity={muscleOpacity}
                  clipAxis={clipAxis}
                  clipOffset={clipOffset}
                  animatePhysiology={animatePhysiology}
                  gestureControlEnabled={gestureControlEnabled}
                  quizIndex={quizIndex}
                  quizScore={quizScore}
                  quizAttempts={quizAttempts}
                  quizFeedback={quizFeedback}
                  onToggleLayer={(layer) =>
                    setVisibleLayers((prev) => ({ ...prev, [layer]: !prev[layer] }))
                  }
                  onApplyPresetLayers={applyLayerPreset}
                  onSelectOrgan={(organId) => setAnatomySelection({ organId, subName: null })}
                  onToggleIsolate={(organId) =>
                    setIsolatedOrgan((prev) => (prev === organId ? null : organId))
                  }
                  onToggleInspect={handleToggleInspect}
                  onSetCompare={setCompareOrgans}
                  onChangeExternalOpacity={setExternalOpacity}
                  onChangeMuscleOpacity={setMuscleOpacity}
                  onChangeClipAxis={setClipAxis}
                  onChangeClipOffset={setClipOffset}
                  onTogglePhysiology={() => setAnimatePhysiology((v) => !v)}
                  onToggleGestureControl={() => setGestureControlEnabled((v) => !v)}
                  onResetAnatomy={resetAnatomy}
                  onAskAssistant={(prompt) => {
                    setAssistantPrompt(prompt);
                    setAssistantOpen(true);
                    setShowSettings(false);
                  }}
                  onRestartQuiz={() => {
                    setQuizIndex(0);
                    setQuizScore(0);
                    setQuizAttempts(0);
                    setQuizFeedback('idle');
                  }}
                  onNextQuiz={() => {
                    setQuizIndex((i) => i + 1);
                    setQuizFeedback('idle');
                  }}
                />
              )}
            </div>
          </aside>
          <div className="flex-1" />
          <aside className="hidden w-[265px] shrink-0 md:block xl:w-[285px]">
            <div className="max-h-full overflow-y-auto pl-1">
              <StatusPanel
                module={module}
                videoRef={videoRef}
                frameRef={frameRef}
                status={status}
                snapshot={snapshot}
                mirrored={settings.mirrored}
                onSelectTool={selectTool}
              />
            </div>
          </aside>
        </div>

        {showNoCameraHelp && (
          <div data-ui-interactive className="pointer-events-auto absolute left-4 top-20 z-30 max-w-sm">
            <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/15 p-3 text-xs text-rose-100 backdrop-blur-xl">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">{status.message}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button onClick={openCalibration} className="rounded-md bg-white/10 px-2 py-1 text-[11px] hover:bg-white/20">Qayta urinish</button>
                  <button onClick={startManual} className="rounded-md bg-white/10 px-2 py-1 text-[11px] hover:bg-white/20">Qo‘lda boshqarish</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {mode !== 'calibration' && module === 'coordination' && !clinicalOpen && !resultOpen && (
        <TrainingHUD
          snapshot={snapshot}
          controlMode={controlMode}
          mouseHand={mouseHand}
          cameraPreset={cameraPreset}
          fullscreen={fullscreen}
          onChangeMouseHand={setMouseHand}
          onToggleMousePinch={toggleMousePinch}
          onStopDemo={stopDemo}
          onChangeCameraPreset={setCameraPreset}
          onToggleFullscreen={() => void toggleFullscreen()}
        />
      )}
      {mode !== 'calibration' && module !== 'coordination' && (
        <div className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/10 bg-[#07142a]/85 px-3 py-2 text-center text-[11px] text-slate-300 shadow-glass backdrop-blur-xl">
          <span>Chap tugma: aylantirish · G‘ildirak: yaqinlashtirish · A’zoga bosing: ma’lumot va tekshiruv</span>
          <button onClick={() => setHelpOpen(true)} className="rounded-md border border-sky-400/25 bg-sky-400/10 px-2 py-1 text-sky-200">Yordam</button>
        </div>
      )}
      {mode !== 'calibration' && <ConnectionBadge status={status} />}

      {/* Webcam UI Gesture Pointer */}
      {uiCursor.active && (
        <div
          className={`pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform duration-75 ${
            uiCursor.pinching
              ? 'h-5 w-5 scale-90 border-emerald-400 bg-emerald-400/40 shadow-[0_0_14px_rgba(52,211,153,0.9)]'
              : 'h-4 w-4 border-sky-400 bg-sky-400/25 shadow-[0_0_12px_rgba(56,189,248,0.8)]'
          }`}
          style={{ left: uiCursor.x, top: uiCursor.y }}
        />
      )}

      <AnimatePresence>
        {clinicalOpen && briefingCaseId && (
          <ClinicalCaseIntro
            key={`intro-${briefingCaseId}`}
            caseId={briefingCaseId}
            completedCount={getCompletedCaseIds().length}
            totalCount={CLINICAL_CASES.length}
            onStart={beginClinicalCase}
            onClose={() => {
              setClinicalOpen(false);
              setMode('calibration');
              setRunning(false);
              clinicalSessionRef.current = false;
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {resultOpen && resultCaseId && (
          <ClinicalCaseResult
            key={`result-${resultCaseId}`}
            caseId={resultCaseId}
            elapsed={snapshot.elapsed}
            nextCaseId={getRecommendedCaseId()}
            completedCount={getCompletedCaseIds().length}
            totalCount={CLINICAL_CASES.length}
            allDone={getRecommendedCaseId() === null}
            onNext={nextClinicalCase}
            onRetry={retryClinicalCase}
            onRestartAll={restartClinicalRotation}
            onClose={() => setResultOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {assistantOpen && mode !== 'calibration' && (
          <AnatomyAssistant
            context={{
              module,
              selectedOrgan: anatomySelection?.organId ?? null,
              snapshot,
            }}
            initialPrompt={assistantPrompt}
            onClearInitialPrompt={() => setAssistantPrompt(null)}
            onClose={() => setAssistantOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSettings && (
          <ControlPanel
            settings={settings}
            tools={snapshot.tools}
            onChange={updateSettings}
            onSelectTool={selectTool}
            onAttachTools={toggleAttachTools}
            onSwapTools={swapTools}
            autoDemo={autoDemo}
            onToggleDemo={() => setAutoDemo((v) => !v)}
            controlMode={controlMode}
            onToggleMode={toggleMode}
            onClose={() => setShowSettings(false)}
          />
        )}
      </AnimatePresence>

      {helpOpen && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020610]/75 p-4 backdrop-blur-md" data-ui-interactive>
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#07142a] p-5 shadow-glass">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Qanday foydalanish kerak</h2>
              <button onClick={() => setHelpOpen(false)} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-slate-300">Yopish</button>
            </div>
            <ol className="mt-4 space-y-2 text-sm text-slate-300">
              <li><strong className="text-sky-300">1.</strong> Kamerani yoqing va chap hamda o‘ng qo‘lni kadrga joylashtiring.</li>
              <li><strong className="text-sky-300">2.</strong> Ikkala qo‘l barqaror ko‘rilganda kalibrlash 100% ga yetadi va atlas avtomatik ochiladi.</li>
              <li><strong className="text-sky-300">3.</strong> A’zoni tanlang, “Ajratish” orqali ajrating, keyin “Tekshirish” bilan latakka ko‘chiring.</li>
              <li><strong className="text-sky-300">4.</strong> Sichqoncha bilan aylantiring/yaqinlashtiring; qo‘lning chimchilashi bilan tanlash mumkin.</li>
              <li><strong className="text-sky-300">5.</strong> “Tiklash” tugmasi bilan a’zoni anatomik holatga qaytaring.</li>
            </ol>
            <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-xs text-amber-100">
              Bu ilova faqat ta’limiy anatomik vizualizatsiya: u klinik jarrohlik tayyorgarligi yoki tibbiy maslahat emas.
            </p>
          </div>
        </div>
      )}

      <AnimatePresence>
        {mode === 'calibration' && (
          <CalibrationModal
            status={status}
            videoRef={videoRef}
            frameRef={frameRef}
            mirrored={settings.mirrored}
            sensitivity={settings.sensitivity}
            onChangeSensitivity={(value) => updateSettings({ sensitivity: value })}
            onChangeMirrored={(value) => updateSettings({ mirrored: value })}
            onStartCamera={() => void startCamera()}
            onStopCamera={stopCamera}
            onFinish={finishCalibration}
            onClose={closeCalibration}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {results && (
          <ResultsPanel
            score={results.score}
            metrics={results.metrics}
            onRestart={restart}
            onClose={() => setResults(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
