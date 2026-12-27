import type {
  AudioBands,
  CameraPreset,
  CameraTargetSpec,
  QualityPreset,
  QualitySpec,
  ReactorPhase,
  ReactorVisualParams,
  SystemActivity,
} from '../types/jarvis';

export const QUALITY_SPECS: Record<QualityPreset, QualitySpec> = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    postProcessing: true,
    bloomStrength: 0.42,
    dustParticleCount: 420,
    plasmaParticleCount: 380,
    dataStreamCount: 220,
    envEffectsEnabled: true,
    textureSize: 512,
    transmissionEnabled: true,
  },
  high: {
    id: 'high',
    label: 'High',
    pixelRatioCap: 1.75,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    postProcessing: true,
    bloomStrength: 0.36,
    dustParticleCount: 280,
    plasmaParticleCount: 260,
    dataStreamCount: 160,
    envEffectsEnabled: true,
    textureSize: 512,
    transmissionEnabled: false,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    postProcessing: true,
    bloomStrength: 0.28,
    dustParticleCount: 180,
    plasmaParticleCount: 160,
    dataStreamCount: 100,
    envEffectsEnabled: true,
    textureSize: 256,
    transmissionEnabled: false,
  },
  performance: {
    id: 'performance',
    label: 'Performance',
    pixelRatioCap: 1.15,
    shadowMapSize: 512,
    shadowsEnabled: false,
    postProcessing: false,
    bloomStrength: 0.0,
    dustParticleCount: 90,
    plasmaParticleCount: 100,
    dataStreamCount: 60,
    envEffectsEnabled: false,
    textureSize: 256,
    transmissionEnabled: false,
  },
  mobile: {
    id: 'mobile',
    label: 'Mobile',
    pixelRatioCap: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: false,
    postProcessing: false,
    bloomStrength: 0.0,
    dustParticleCount: 60,
    plasmaParticleCount: 70,
    dataStreamCount: 40,
    envEffectsEnabled: false,
    textureSize: 256,
    transmissionEnabled: false,
  },
};

export const CAMERA_PRESETS: Record<CameraPreset, CameraTargetSpec> = {
  overview: {
    id: 'overview',
    label: 'Overview',
    position: [0, 5.2, 15.8],
    target: [0, 3.6, 0],
    fov: 45,
  },
  core: {
    id: 'core',
    label: 'Core',
    position: [4.2, 4.3, 7.6],
    target: [0, 3.85, 0],
    fov: 42,
  },
  console: {
    id: 'console',
    label: 'Console',
    position: [-5.8, 3.3, 10.2],
    target: [2.2, 2.8, -3.5],
    fov: 46,
  },
  elevation: {
    id: 'elevation',
    label: 'Vault',
    position: [11.2, 9.4, 11.8],
    target: [0, 3.0, 0],
    fov: 48,
  },
  orbit: {
    id: 'orbit',
    label: 'Orbit',
    position: [9.8, 5.0, 12.2],
    target: [0, 3.6, 0],
    fov: 45,
  },
};

export const BOOT_START_CAMERA = {
  position: [0, 4.1, 20.8] as [number, number, number],
  target: [0, 3.2, 0] as [number, number, number],
  fov: 50,
};

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function canTransitionPhase(
  current: ReactorPhase,
  requested: 'power_on' | 'power_off' | 'reset',
): boolean {
  if (requested === 'reset') return true;
  if (requested === 'power_on') {
    return current === 'standby' || current === 'error' || current === 'shutting_down';
  }
  return current === 'online' || current === 'initializing';
}

export function nextPhaseAfterPowerCommand(
  current: ReactorPhase,
  requested: 'power_on' | 'power_off' | 'reset',
): ReactorPhase {
  if (requested === 'reset') return 'standby';
  if (!canTransitionPhase(current, requested)) return current;
  return requested === 'power_on' ? 'initializing' : 'shutting_down';
}

export function getReactorTargetParams(
  phase: ReactorPhase,
  activity: SystemActivity,
): ReactorVisualParams {
  if (phase === 'standby') {
    return {
      powerFactor: 0.14,
      coreIntensity: 0.22,
      ringSpeedOuter: 0.04,
      ringSpeedMid: -0.05,
      ringSpeedInner: 0.07,
      gimbalTilt: 0.0,
      ambientLightIntensity: 0.42,
      facilityLightIntensity: 0.35,
      arcIntensity: 0.0,
      conduitFlowSpeed: 0.12,
      primaryColorHex: 0x3b8ea5,
      secondaryColorHex: 0x1b3a4b,
      accentColorHex: 0xd98a3c,
    };
  }

  if (phase === 'shutting_down') {
    return {
      powerFactor: 0.22,
      coreIntensity: 0.28,
      ringSpeedOuter: 0.06,
      ringSpeedMid: -0.08,
      ringSpeedInner: 0.1,
      gimbalTilt: 0.05,
      ambientLightIntensity: 0.48,
      facilityLightIntensity: 0.4,
      arcIntensity: 0.08,
      conduitFlowSpeed: 0.15,
      primaryColorHex: 0x2c6e8a,
      secondaryColorHex: 0x182b38,
      accentColorHex: 0xd98a3c,
    };
  }

  if (phase === 'error' || activity === 'disconnected') {
    return {
      powerFactor: 0.48,
      coreIntensity: 0.72,
      ringSpeedOuter: 0.12,
      ringSpeedMid: -0.2,
      ringSpeedInner: 0.28,
      gimbalTilt: 0.2,
      ambientLightIntensity: 0.56,
      facilityLightIntensity: 0.46,
      arcIntensity: 0.45,
      conduitFlowSpeed: 0.35,
      primaryColorHex: 0xf45d5d,
      secondaryColorHex: 0x5c1d24,
      accentColorHex: 0xffa64d,
    };
  }

  if (phase === 'initializing') {
    return {
      powerFactor: 0.78,
      coreIntensity: 1.15,
      ringSpeedOuter: 0.38,
      ringSpeedMid: -0.62,
      ringSpeedInner: 0.9,
      gimbalTilt: 0.26,
      ambientLightIntensity: 0.75,
      facilityLightIntensity: 0.85,
      arcIntensity: 0.75,
      conduitFlowSpeed: 1.1,
      primaryColorHex: 0x38d2ff,
      secondaryColorHex: 0x0b537a,
      accentColorHex: 0xf5a64a,
    };
  }

  // ONLINE phase — modulated by live application activity
  switch (activity) {
    case 'thinking':
      return {
        powerFactor: 1.0,
        coreIntensity: 1.48,
        ringSpeedOuter: 0.52,
        ringSpeedMid: -0.95,
        ringSpeedInner: 1.55,
        gimbalTilt: 0.48,
        ambientLightIntensity: 0.84,
        facilityLightIntensity: 1.02,
        arcIntensity: 0.92,
        conduitFlowSpeed: 1.65,
        primaryColorHex: 0xf5b342,
        secondaryColorHex: 0x733b0a,
        accentColorHex: 0x38d2ff,
      };
    case 'researching':
      return {
        powerFactor: 1.0,
        coreIntensity: 1.42,
        ringSpeedOuter: 0.42,
        ringSpeedMid: -0.78,
        ringSpeedInner: 1.25,
        gimbalTilt: 0.32,
        ambientLightIntensity: 0.86,
        facilityLightIntensity: 1.1,
        arcIntensity: 0.8,
        conduitFlowSpeed: 2.35,
        primaryColorHex: 0x2de2c8,
        secondaryColorHex: 0x0a5458,
        accentColorHex: 0x62b8ff,
      };
    case 'speaking':
      return {
        powerFactor: 1.0,
        coreIntensity: 1.55,
        ringSpeedOuter: 0.36,
        ringSpeedMid: -0.7,
        ringSpeedInner: 1.18,
        gimbalTilt: 0.24,
        ambientLightIntensity: 0.9,
        facilityLightIntensity: 1.12,
        arcIntensity: 0.95,
        conduitFlowSpeed: 1.85,
        primaryColorHex: 0x56dcff,
        secondaryColorHex: 0x0d5c8c,
        accentColorHex: 0xf7be63,
      };
    case 'executing':
      return {
        powerFactor: 1.0,
        coreIntensity: 1.52,
        ringSpeedOuter: 0.6,
        ringSpeedMid: -0.92,
        ringSpeedInner: 1.42,
        gimbalTilt: 0.36,
        ambientLightIntensity: 0.88,
        facilityLightIntensity: 1.14,
        arcIntensity: 1.0,
        conduitFlowSpeed: 2.6,
        primaryColorHex: 0x6be8ff,
        secondaryColorHex: 0x154b84,
        accentColorHex: 0xffa64a,
      };
    case 'idle':
    default:
      return {
        powerFactor: 1.0,
        coreIntensity: 1.26,
        ringSpeedOuter: 0.24,
        ringSpeedMid: -0.44,
        ringSpeedInner: 0.72,
        gimbalTilt: 0.14,
        ambientLightIntensity: 0.82,
        facilityLightIntensity: 1.0,
        arcIntensity: 0.52,
        conduitFlowSpeed: 0.95,
        primaryColorHex: 0x38d2ff,
        secondaryColorHex: 0x0d4f78,
        accentColorHex: 0xf5a64a,
      };
  }
}

export function normalizeAudioBands(
  frequencyData: Uint8Array,
  sampleRate = 48000,
  fftSize = 256,
): AudioBands {
  if (!frequencyData || frequencyData.length === 0) {
    return { bass: 0, mid: 0, high: 0, rms: 0, peak: 0, active: false };
  }

  const binHz = sampleRate / fftSize;
  let bassSum = 0;
  let bassCount = 0;
  let midSum = 0;
  let midCount = 0;
  let highSum = 0;
  let highCount = 0;
  let energySum = 0;
  let peak = 0;

  for (let i = 0; i < frequencyData.length; i++) {
    const val = frequencyData[i] / 255;
    const freq = i * binHz;
    energySum += val * val;
    if (val > peak) peak = val;

    if (freq < 280) {
      bassSum += val;
      bassCount++;
    } else if (freq < 2400) {
      midSum += val;
      midCount++;
    } else {
      highSum += val;
      highCount++;
    }
  }

  const bass = bassCount > 0 ? clamp01(bassSum / bassCount) : 0;
  const mid = midCount > 0 ? clamp01(midSum / midCount) : 0;
  const high = highCount > 0 ? clamp01(highSum / highCount) : 0;
  const rms = clamp01(Math.sqrt(energySum / frequencyData.length));

  return {
    bass,
    mid,
    high,
    rms,
    peak: clamp01(peak),
    active: rms > 0.025,
  };
}

export function suggestQualityDowngrade(
  current: QualityPreset,
  avgFps: number,
  isMobileViewport = false,
): QualityPreset | null {
  if (isMobileViewport && current !== 'mobile') return 'mobile';
  if (avgFps <= 0 || avgFps >= 28) return null;

  const order: QualityPreset[] = ['ultra', 'high', 'balanced', 'performance', 'mobile'];
  const idx = order.indexOf(current);
  if (idx === -1 || idx >= order.length - 1) return null;
  return order[idx + 1];
}

export function detectInitialQualityPreset(
  viewportWidth: number,
  hardwareConcurrency = 4,
): QualityPreset {
  if (viewportWidth < 768) return 'mobile';
  if (hardwareConcurrency <= 2) return 'balanced';
  if (hardwareConcurrency >= 8 && viewportWidth >= 1280) return 'ultra';
  return 'high';
}

export function sanitizeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatPhaseLabel(phase: ReactorPhase, activity: SystemActivity): string {
  if (phase === 'standby') return 'Standby';
  if (phase === 'initializing') return 'Initializing';
  if (phase === 'shutting_down') return 'Shutting Down';
  if (phase === 'error' || activity === 'disconnected') return 'Connection Warning';
  if (activity === 'thinking') return 'Processing';
  if (activity === 'researching') return 'Researching';
  if (activity === 'speaking') return 'Speaking';
  if (activity === 'executing') return 'Executing';
  return 'Online';
}
