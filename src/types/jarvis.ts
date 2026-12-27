export type ReactorPhase =
  | 'standby'
  | 'initializing'
  | 'online'
  | 'shutting_down'
  | 'error';

export type SystemActivity =
  | 'idle'
  | 'thinking'
  | 'researching'
  | 'speaking'
  | 'executing'
  | 'disconnected';

export type QualityPreset =
  | 'ultra'
  | 'high'
  | 'balanced'
  | 'performance'
  | 'mobile';

export type CameraPreset =
  | 'overview'
  | 'core'
  | 'console'
  | 'elevation'
  | 'orbit';

export interface CameraTargetSpec {
  id: CameraPreset;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface QualitySpec {
  id: QualityPreset;
  label: string;
  pixelRatioCap: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  postProcessing: boolean;
  bloomStrength: number;
  dustParticleCount: number;
  plasmaParticleCount: number;
  dataStreamCount: number;
  envEffectsEnabled: boolean;
  textureSize: number;
  transmissionEnabled: boolean;
}

export interface ReactorVisualParams {
  powerFactor: number;
  coreIntensity: number;
  ringSpeedOuter: number;
  ringSpeedMid: number;
  ringSpeedInner: number;
  gimbalTilt: number;
  ambientLightIntensity: number;
  facilityLightIntensity: number;
  arcIntensity: number;
  conduitFlowSpeed: number;
  primaryColorHex: number;
  secondaryColorHex: number;
  accentColorHex: number;
}

export interface AudioBands {
  bass: number;
  mid: number;
  high: number;
  rms: number;
  peak: number;
  active: boolean;
}

export interface GroundingSource {
  title?: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  sources?: GroundingSource[];
  timestamp: string;
  mode?: 'standard' | 'research';
  error?: boolean;
}

export interface InspectionInfo {
  id: string;
  name: string;
  category: string;
  summary: string;
  specs: Array<{ label: string; value: string }>;
  cameraTarget: [number, number, number];
  cameraPosition: [number, number, number];
}

export interface EngineCallbacks {
  onPhaseChange?: (phase: ReactorPhase) => void;
  onInspect?: (info: InspectionInfo | null) => void;
  onFpsSample?: (fps: number, suggestedPreset?: QualityPreset) => void;
  onWebglLost?: (lost: boolean) => void;
  onBootComplete?: () => void;
  onCameraUserStart?: () => void;
}
