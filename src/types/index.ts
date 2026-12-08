export type HandSide = 'Left' | 'Right';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** MediaPipe normalized landmark (x, y in [0,1], z relative to wrist). */
export interface Landmark extends Vec3 {}

export interface HandDetection {
  side: HandSide;
  score: number;
  landmarks: Landmark[];
  worldLandmarks?: Landmark[];
}

export interface TrackingFrame {
  timestamp: number;
  /** Wall-clock time on the main thread when this frame was received. */
  receivedAt: number;
  hands: HandDetection[];
  inferenceMs: number;
}

export interface HandCalibration {
  centerX: number;
  centerY: number;
  palmSize: number;
}

export type CalibrationMap = Record<HandSide, HandCalibration>;

export type HandGesture = 'pinch' | 'open' | 'point' | 'fist' | 'neutral';

export interface HandPose {
  position: Vec3;
  velocity: Vec3;
  rotation: [number, number, number];
  curls: [number, number, number, number];
  thumbCurl: number;
  pinch: number;
  pinchClosed: boolean;
  gesture: HandGesture;
  present: boolean;
  trackingLost: boolean;
  lastSeen: number;
  confidence: number;
  /** World-space midpoint between the thumb tip and index tip (the pinch point). */
  pinchPoint: Vec3;
  /** World-space direction from the wrist towards the fingertips. */
  gripForward: Vec3;
  /** World-space palm normal (points out of the palm). */
  palmNormal: Vec3;
}

export type ToolKind = 'forceps' | 'scissors' | 'clamp' | 'probe';

export interface ToolState {
  kind: ToolKind;
  heldBy: HandSide | null;
  tip: Vec3;
  home: Vec3;
  highlight: number;
  grabbedAt: number;
  leftHome: boolean;
}

export interface TrainingObjectState {
  id: string;
  label: string;
  color: string;
  position: Vec3;
  target: Vec3;
  placed: boolean;
  grabbedBy: HandSide | null;
  targetError: number;
  hoveredBy: HandSide | null;
  inTargetZone: boolean;
}

export type AppMode = 'welcome' | 'calibration' | 'running' | 'results';
export type ControlMode = 'camera' | 'manual';
export type TrackingBackend = 'GPU' | 'CPU' | 'main' | 'none';
export type CameraPreset = 'default' | 'closeup' | 'detail' | 'top' | 'cinematic';
export type WorkspaceModule = 'anatomy' | 'coordination' | 'quiz';
/** Visual layer modes for the coordination operating-theatre patient. */
export type CoordinationView = 'external' | 'anatomy' | 'organs';
export type AnatomyInteractionPhase =
  | 'anatomical'
  | 'selected'
  | 'detaching'
  | 'on_tray'
  | 'inspecting'
  | 'returned';
export type QualityTier = 'high' | 'balanced';
export type ClippingAxis = 'none' | 'sagittal' | 'coronal' | 'transverse';

export type AnatomyLayerId =
  | 'external'
  | 'skeletal'
  | 'muscular'
  | 'cardiovascular'
  | 'respiratory'
  | 'digestive'
  | 'urinary'
  | 'nervous';

export type AnatomyOrganId =
  | 'external_body'
  | 'skeleton'
  | 'muscles'
  | 'brain'
  | 'heart'
  | 'vessels'
  | 'lungs'
  | 'esophagus'
  | 'liver'
  | 'stomach'
  | 'spleen'
  | 'pancreas'
  | 'small_intestine'
  | 'large_intestine'
  | 'kidneys'
  | 'bladder';

export interface CameraStatus {
  state: 'idle' | 'requesting' | 'ready' | 'error' | 'denied';
  message: string;
  fps: number;
  inferenceMs: number;
  backend: TrackingBackend;
  handsSeen: number;
  presentHands: Record<HandSide, boolean>;
}

export interface ScoreBreakdown {
  completion: number;
  speed: number;
  accuracy: number;
  economy: number;
  coordination: number;
  total: number;
}

export interface SessionMetrics {
  elapsed: number;
  placed: number;
  total: number;
  dropped: number;
  grabAttempts: number;
  grabSuccess: number;
  totalError: number;
  errorSamples: number;
  jerks: number;
  bothHandsFrames: number;
  activeFrames: number;
  distanceTravelled: number;
  unnecessaryDistance: number;
  toolCollisions: number;
}

export interface UISnapshot {
  elapsed: number;
  fps: number;
  score: ScoreBreakdown;
  metrics: SessionMetrics;
  objectStates: Array<{
    id: string;
    label: string;
    color: string;
    placed: boolean;
    error: number;
    grabbedBy: HandSide | null;
    inTargetZone: boolean;
  }>;
  tools: Record<HandSide, { kind: ToolKind; held: boolean }>;
  hands: Record<
    HandSide,
    {
      present: boolean;
      trackingLost: boolean;
      pinch: boolean;
      gesture: HandGesture;
      confidence: number;
      speed: number;
      direction: Vec3;
    }
  >;
  twoHandDistance: number;
  twoHandAngle: number;
  autoDemo: boolean;
  taskComplete: boolean;
}

export interface Settings {
  sensitivity: number;
  smoothing: number;
  mirrored: boolean;
  sound: boolean;
  quality: QualityTier;
}
