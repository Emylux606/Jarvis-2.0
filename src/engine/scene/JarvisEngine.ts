import gsap from 'gsap';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BOOT_START_CAMERA,
  CAMERA_PRESETS,
  formatPhaseLabel,
  getReactorTargetParams,
  QUALITY_SPECS,
  suggestQualityDowngrade,
} from '../../state/jarvisStateMachine';
import type {
  CameraPreset,
  EngineCallbacks,
  InspectionInfo,
  QualityPreset,
  ReactorPhase,
  SystemActivity,
} from '../../types/jarvis';
import type { JarvisAudioEngine } from '../audio/audioEngine';
import { buildFacility, type FacilityBuild } from '../environment/facilityBuilder';
import { createMaterialLibrary, type MaterialLibrary } from '../materials/materialLibrary';
import { createParticleSystems, type ParticleSystems } from '../particles/particleSystem';
import { buildReactor, type ReactorBuild } from '../reactor/reactorBuilder';
import { CinematicGradeShader } from '../shaders/jarvisShaders';
import { createProceduralTextures, type TextureBundle } from '../textures/proceduralTextures';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class JarvisEngine {
  private container: HTMLElement;
  private audio: JarvisAudioEngine;
  private callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;

  private textures: TextureBundle;
  private materials: MaterialLibrary;
  private facility: FacilityBuild;
  private reactor: ReactorBuild;
  private particles: ParticleSystems;
  private interactables: THREE.Object3D[];
  private inspectionMap: Map<string, InspectionInfo>;

  // Lighting rig
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private coreLight: THREE.PointLight;
  private fillLightLeft: THREE.PointLight;
  private fillLightRight: THREE.PointLight;

  // Dynamic state
  private phase: ReactorPhase = 'standby';
  private activity: SystemActivity = 'idle';
  private quality: QualityPreset;
  private activeCameraPreset: CameraPreset = 'overview';
  private effectsEnabled = true;
  private orbitTourActive = false;

  // Smoothed runtime animation values
  private anim = {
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
  };

  private primaryColor = new THREE.Color(0x3b8ea5);
  private secondaryColor = new THREE.Color(0x1b3a4b);
  private accentColor = new THREE.Color(0xd98a3c);
  private targetPrimary = new THREE.Color(0x3b8ea5);
  private targetSecondary = new THREE.Color(0x1b3a4b);
  private targetAccent = new THREE.Color(0xd98a3c);

  // Timelines
  private activePhaseTimeline: gsap.core.Timeline | null = null;
  private activeCameraTween: gsap.core.Timeline | null = null;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private lastHoverCheck = 0;

  // Loop & pacing
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private lastScreenRefresh = 0;
  private fpsSamples = 0;
  private fpsAccumTime = 0;
  private lastArcSoundTime = 0;
  private autoRotateAngle = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Pre-allocated scratch helpers (zero GC in loop)
  private readonly _camTargetVec = new THREE.Vector3();
  private readonly _barsScratch: number[] = new Array(14).fill(0.2);

  constructor(
    container: HTMLElement,
    audio: JarvisAudioEngine,
    initialQuality: QualityPreset,
    autostartOnline: boolean,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.audio = audio;
    this.quality = initialQuality;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    const spec = QUALITY_SPECS[this.quality];

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, spec.pixelRatioCap),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && spec.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('data-testid', 'jarvis-canvas');
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050910);
    this.scene.fog = new THREE.FogExp2(0x050910, 0.026);

    // Mandatory studio environment reflection (RoomEnvironment) on EVERY device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.56;
    pmrem.dispose();

    // Perspective camera
    const startCam = autostartOnline ? CAMERA_PRESETS.overview : BOOT_START_CAMERA;
    this.camera = new THREE.PerspectiveCamera(startCam.fov, width / height, 0.2, 85);
    this.camera.position.set(...startCam.position);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(...startCam.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 19.6;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.enablePan = false;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cancelCameraTween();
      this.orbitTourActive = false;
      this.callbacks.onCameraUserStart?.();
    });

    // Balanced warm/cool architectural lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x6eaad4, 0x16120e, 0.38);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd7a8, 1.45);
    this.keyLight.position.set(10, 14, 11);
    this.keyLight.castShadow = !this.isSoftwareGl && spec.shadowsEnabled;
    this.keyLight.shadow.mapSize.width = spec.shadowMapSize;
    this.keyLight.shadow.mapSize.height = spec.shadowMapSize;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 42;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    // Central reactor dynamic light illuminating surrounding titanium, glass, and floor
    this.coreLight = new THREE.PointLight(0x38d2ff, 6.2, 26, 1.4);
    this.coreLight.position.set(0, 3.85, 0);
    this.scene.add(this.coreLight);

    // Subtle warm/cool architectural rim accents
    this.fillLightLeft = new THREE.PointLight(0xf59f3d, 3.1, 22, 1.65);
    this.fillLightLeft.position.set(-10.5, 4.8, -6);
    this.scene.add(this.fillLightLeft);

    this.fillLightRight = new THREE.PointLight(0x3caeff, 2.4, 22, 1.65);
    this.fillLightRight.position.set(10.5, 5.2, 5.5);
    this.scene.add(this.fillLightRight);

    // Build textures, materials, facility, reactor, particles
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso, spec.textureSize);
    this.materials = createMaterialLibrary(this.textures, this.isSoftwareGl, spec.transmissionEnabled);
    this.facility = buildFacility(this.materials, maxAniso);
    this.reactor = buildReactor(this.materials);
    this.particles = createParticleSystems(
      this.textures.particleGlowMap,
      this.facility.conduitCurves,
      this.reactor.coreCenterY,
    );
    this.particles.setCounts(
      spec.dustParticleCount,
      spec.plasmaParticleCount,
      spec.dataStreamCount,
    );

    this.scene.add(this.facility.group);
    this.scene.add(this.reactor.group);
    this.scene.add(this.particles.group);

    this.interactables = [
      ...this.facility.interactables,
      ...this.reactor.interactables,
    ];
    this.inspectionMap = new Map([
      ...this.facility.inspectionMap.entries(),
      ...this.reactor.inspectionMap.entries(),
    ]);

    // Post-processing (GPU only)
    this.setupComposer(width, height);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event listeners
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    window.addEventListener('resize', this.handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    // Initial state: autostart online OR smooth standby establishing boot sweep
    if (autostartOnline) {
      this.phase = 'online';
      const target = getReactorTargetParams('online', 'idle');
      Object.assign(this.anim, {
        powerFactor: target.powerFactor,
        coreIntensity: target.coreIntensity,
        ringSpeedOuter: target.ringSpeedOuter,
        ringSpeedMid: target.ringSpeedMid,
        ringSpeedInner: target.ringSpeedInner,
        gimbalTilt: target.gimbalTilt,
        ambientLightIntensity: target.ambientLightIntensity,
        facilityLightIntensity: target.facilityLightIntensity,
        arcIntensity: target.arcIntensity,
        conduitFlowSpeed: target.conduitFlowSpeed,
      });
      this.primaryColor.setHex(target.primaryColorHex);
      this.secondaryColor.setHex(target.secondaryColorHex);
      this.accentColor.setHex(target.accentColorHex);
      this.targetPrimary.copy(this.primaryColor);
      this.targetSecondary.copy(this.secondaryColor);
      this.targetAccent.copy(this.accentColor);
      this.callbacks.onPhaseChange?.('online');
      this.callbacks.onBootComplete?.();
    } else {
      this.runBootEstablishingShot();
    }

    this.lastFrameTime = performance.now();
    this.tick();
  }

  private setupComposer(width: number, height: number): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.gradePass = null;
    }

    const spec = QUALITY_SPECS[this.quality];
    if (this.isSoftwareGl || !spec.postProcessing || !this.effectsEnabled) {
      return;
    }

    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
      spec.bloomStrength,
      0.42,
      0.86,
    );
    composer.addPass(bloomPass);

    const gradePass = new ShaderPass(CinematicGradeShader);
    composer.addPass(gradePass);

    this.composer = composer;
    this.bloomPass = bloomPass;
    this.gradePass = gradePass;
  }

  private runBootEstablishingShot(): void {
    this.cancelCameraTween();
    const overview = CAMERA_PRESETS.overview;
    if (this.isSoftwareGl) {
      this.camera.position.set(...overview.position);
      this.controls.target.set(...overview.target);
      this.camera.fov = overview.fov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.callbacks.onBootComplete?.();
      return;
    }

    this.activeCameraTween = gsap.timeline({
      onComplete: () => {
        this.activeCameraTween = null;
        this.callbacks.onBootComplete?.();
      },
    });
    this.activeCameraTween.to(this.camera.position, {
      x: overview.position[0],
      y: overview.position[1],
      z: overview.position[2],
      duration: 2.4,
      ease: 'power3.out',
    });
    this.activeCameraTween.to(
      this.camera,
      {
        fov: overview.fov,
        duration: 2.4,
        ease: 'power2.out',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0,
    );
  }

  private cancelCameraTween(): void {
    if (this.activeCameraTween) {
      this.activeCameraTween.kill();
      this.activeCameraTween = null;
    }
  }

  setCallbacks(callbacks: EngineCallbacks): void {
    this.callbacks = callbacks;
  }

  getPhase(): ReactorPhase {
    return this.phase;
  }

  isSoftwareRenderer(): boolean {
    return this.isSoftwareGl;
  }

  powerOn(): void {
    if (this.phase === 'online' || this.phase === 'initializing') return;
    this.audio.unlock();
    this.audio.playPowerOnSequence();

    this.activePhaseTimeline?.kill();
    this.phase = 'initializing';
    this.callbacks.onPhaseChange?.('initializing');

    const initTarget = getReactorTargetParams('initializing', this.activity);
    const onlineTarget = getReactorTargetParams('online', this.activity);
    this.targetPrimary.setHex(onlineTarget.primaryColorHex);
    this.targetSecondary.setHex(onlineTarget.secondaryColorHex);
    this.targetAccent.setHex(onlineTarget.accentColorHex);

    if (this.isSoftwareGl) {
      // Jump cleanly on software WebGL after brief initializing cue
      Object.assign(this.anim, {
        powerFactor: onlineTarget.powerFactor,
        coreIntensity: onlineTarget.coreIntensity,
        ringSpeedOuter: onlineTarget.ringSpeedOuter,
        ringSpeedMid: onlineTarget.ringSpeedMid,
        ringSpeedInner: onlineTarget.ringSpeedInner,
        gimbalTilt: onlineTarget.gimbalTilt,
        ambientLightIntensity: onlineTarget.ambientLightIntensity,
        facilityLightIntensity: onlineTarget.facilityLightIntensity,
        arcIntensity: onlineTarget.arcIntensity,
        conduitFlowSpeed: onlineTarget.conduitFlowSpeed,
      });
      this.primaryColor.copy(this.targetPrimary);
      this.secondaryColor.copy(this.targetSecondary);
      this.accentColor.copy(this.targetAccent);
      this.phase = 'online';
      this.callbacks.onPhaseChange?.('online');
      this.transitionToCameraPreset('overview');
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        this.activePhaseTimeline = null;
        this.phase = 'online';
        this.callbacks.onPhaseChange?.('online');
      },
    });

    // Stage 1: Structural lights wake up & conduits charge
    tl.to(this.anim, {
      ambientLightIntensity: initTarget.ambientLightIntensity,
      facilityLightIntensity: initTarget.facilityLightIntensity,
      conduitFlowSpeed: initTarget.conduitFlowSpeed,
      powerFactor: 0.55,
      duration: 0.9,
      ease: 'power2.inOut',
    });

    // Stage 2: Mechanical rings spin up & core ignites with arc pulse
    tl.to(
      this.anim,
      {
        ringSpeedOuter: initTarget.ringSpeedOuter * 1.35,
        ringSpeedMid: initTarget.ringSpeedMid * 1.35,
        ringSpeedInner: initTarget.ringSpeedInner * 1.35,
        gimbalTilt: 0.34,
        coreIntensity: 1.55,
        arcIntensity: 1.0,
        powerFactor: 1.0,
        duration: 1.2,
        ease: 'power2.out',
        onStart: () => this.audio.playArcCrackle(),
      },
      0.55,
    );

    // Stage 3: Stabilize into steady online operation
    tl.to(
      this.anim,
      {
        coreIntensity: onlineTarget.coreIntensity,
        ringSpeedOuter: onlineTarget.ringSpeedOuter,
        ringSpeedMid: onlineTarget.ringSpeedMid,
        ringSpeedInner: onlineTarget.ringSpeedInner,
        gimbalTilt: onlineTarget.gimbalTilt,
        ambientLightIntensity: onlineTarget.ambientLightIntensity,
        facilityLightIntensity: onlineTarget.facilityLightIntensity,
        arcIntensity: onlineTarget.arcIntensity,
        conduitFlowSpeed: onlineTarget.conduitFlowSpeed,
        duration: 0.95,
        ease: 'power2.out',
      },
      1.75,
    );

    this.activePhaseTimeline = tl;

    // Choreograph subtle hero camera push during activation
    this.transitionToCameraPreset('core', 1.5);
    tl.call(() => this.transitionToCameraPreset('overview', 1.4), undefined, 1.9);
  }

  powerOff(): void {
    if (this.phase === 'standby' || this.phase === 'shutting_down') return;
    this.audio.unlock();
    this.audio.stopSpeech();
    this.audio.playPowerOffSequence();

    this.activePhaseTimeline?.kill();
    this.phase = 'shutting_down';
    this.callbacks.onPhaseChange?.('shutting_down');

    const standby = getReactorTargetParams('standby', 'idle');
    this.targetPrimary.setHex(standby.primaryColorHex);
    this.targetSecondary.setHex(standby.secondaryColorHex);
    this.targetAccent.setHex(standby.accentColorHex);

    if (this.isSoftwareGl) {
      Object.assign(this.anim, {
        powerFactor: standby.powerFactor,
        coreIntensity: standby.coreIntensity,
        ringSpeedOuter: standby.ringSpeedOuter,
        ringSpeedMid: standby.ringSpeedMid,
        ringSpeedInner: standby.ringSpeedInner,
        gimbalTilt: standby.gimbalTilt,
        ambientLightIntensity: standby.ambientLightIntensity,
        facilityLightIntensity: standby.facilityLightIntensity,
        arcIntensity: standby.arcIntensity,
        conduitFlowSpeed: standby.conduitFlowSpeed,
      });
      this.primaryColor.copy(this.targetPrimary);
      this.secondaryColor.copy(this.targetSecondary);
      this.accentColor.copy(this.targetAccent);
      this.phase = 'standby';
      this.callbacks.onPhaseChange?.('standby');
      return;
    }

    this.activePhaseTimeline = gsap.timeline({
      onComplete: () => {
        this.activePhaseTimeline = null;
        this.phase = 'standby';
        this.callbacks.onPhaseChange?.('standby');
      },
    });
    this.activePhaseTimeline.to(this.anim, {
      powerFactor: standby.powerFactor,
      coreIntensity: standby.coreIntensity,
      ringSpeedOuter: standby.ringSpeedOuter,
      ringSpeedMid: standby.ringSpeedMid,
      ringSpeedInner: standby.ringSpeedInner,
      gimbalTilt: standby.gimbalTilt,
      ambientLightIntensity: standby.ambientLightIntensity,
      facilityLightIntensity: standby.facilityLightIntensity,
      arcIntensity: standby.arcIntensity,
      conduitFlowSpeed: standby.conduitFlowSpeed,
      duration: 1.6,
      ease: 'power2.inOut',
    });
  }

  setActivity(activity: SystemActivity): void {
    this.activity = activity;
    if (this.phase === 'online') {
      const target = getReactorTargetParams('online', activity);
      this.targetPrimary.setHex(target.primaryColorHex);
      this.targetSecondary.setHex(target.secondaryColorHex);
      this.targetAccent.setHex(target.accentColorHex);
    }
  }

  setQuality(quality: QualityPreset): void {
    this.quality = quality;
    const spec = QUALITY_SPECS[quality];

    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, spec.pixelRatioCap),
    );
    const shadows = !this.isSoftwareGl && spec.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadows;
    this.keyLight.castShadow = shadows;

    this.particles.setCounts(
      spec.dustParticleCount,
      spec.plasmaParticleCount,
      spec.dataStreamCount,
    );

    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.setupComposer(w, h);
  }

  setEffectsEnabled(enabled: boolean): void {
    this.effectsEnabled = enabled;
    this.particles.setVisible(enabled);
    this.reactor.shaftMat.visible = enabled;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.setupComposer(w, h);
  }

  transitionToCameraPreset(preset: CameraPreset, duration = 1.15): void {
    this.activeCameraPreset = preset;
    this.orbitTourActive = preset === 'orbit';
    this.cancelCameraTween();

    const spec = CAMERA_PRESETS[preset];
    if (this.isSoftwareGl || duration <= 0.01) {
      this.camera.position.set(...spec.position);
      this.controls.target.set(...spec.target);
      this.camera.fov = spec.fov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeCameraTween = null;
      },
    });
    tl.to(this.camera.position, {
      x: spec.position[0],
      y: spec.position[1],
      z: spec.position[2],
      duration,
      ease: 'power3.inOut',
    });
    tl.to(
      this.controls.target,
      {
        x: spec.target[0],
        y: spec.target[1],
        z: spec.target[2],
        duration,
        ease: 'power3.inOut',
      },
      0,
    );
    tl.to(
      this.camera,
      {
        fov: spec.fov,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0,
    );
    this.activeCameraTween = tl;
  }

  focusInspection(info: InspectionInfo): void {
    this.orbitTourActive = false;
    this.cancelCameraTween();
    if (this.isSoftwareGl) {
      this.camera.position.set(...info.cameraPosition);
      this.controls.target.set(...info.cameraTarget);
      this.controls.update();
      return;
    }
    const tl = gsap.timeline({
      onComplete: () => {
        this.activeCameraTween = null;
      },
    });
    tl.to(this.camera.position, {
      x: info.cameraPosition[0],
      y: info.cameraPosition[1],
      z: info.cameraPosition[2],
      duration: 1.0,
      ease: 'power3.inOut',
    });
    tl.to(
      this.controls.target,
      {
        x: info.cameraTarget[0],
        y: info.cameraTarget[1],
        z: info.cameraTarget[2],
        duration: 1.0,
        ease: 'power3.inOut',
      },
      0,
    );
    this.activeCameraTween = tl;
  }

  resetCamera(): void {
    this.callbacks.onInspect?.(null);
    this.transitionToCameraPreset('overview', 0.9);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moved > 6) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.inspectId as string | undefined;
      if (id && this.inspectionMap.has(id)) {
        const info = this.inspectionMap.get(id)!;
        this.audio.playUiChime(680);
        this.callbacks.onInspect?.(info);
        this.focusInspection(info);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 90) return;
    this.lastHoverCheck = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebglLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onWebglLost?.(false);
  };

  private computeResponsiveFov(baseFov: number, width: number, height: number): number {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.85) return Math.min(72, Math.round(baseFov * 1.48));
    if (aspect < 1.15) return Math.min(62, Math.round(baseFov * 1.22));
    return baseFov;
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.fov = this.computeResponsiveFov(
      CAMERA_PRESETS[this.activeCameraPreset].fov,
      w,
      h,
    );
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 90);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    const dt = Math.min(0.08, Math.max(0.001, rawDt));
    this.lastFrameTime = now;
    this.elapsed += dt;

    // Sample FPS periodically
    if (!this.isSoftwareGl) {
      this.fpsSamples++;
      this.fpsAccumTime += rawDt;
      if (this.fpsAccumTime >= 3.0) {
        const avgFps = Math.round(this.fpsSamples / this.fpsAccumTime);
        const suggested = suggestQualityDowngrade(
          this.quality,
          avgFps,
          window.innerWidth < 768,
        );
        this.callbacks.onFpsSample?.(avgFps, suggested ?? undefined);
        this.fpsSamples = 0;
        this.fpsAccumTime = 0;
      }
    }

    // Pull live Web Audio FFT bands & waveform
    const bands = this.audio.getBands();
    const waveSamples = this.audio.getWaveformSamples();
    const audioBoost = bands.active ? bands.rms : 0;

    // Smooth activity parameters when ONLINE (GSAP handles power transitions)
    if (this.phase === 'online' && !this.activePhaseTimeline) {
      const tgt = getReactorTargetParams('online', this.activity);
      const damp = 1 - Math.exp(-3.2 * dt);
      this.anim.coreIntensity = THREE.MathUtils.lerp(this.anim.coreIntensity, tgt.coreIntensity, damp);
      this.anim.ringSpeedOuter = THREE.MathUtils.lerp(this.anim.ringSpeedOuter, tgt.ringSpeedOuter, damp);
      this.anim.ringSpeedMid = THREE.MathUtils.lerp(this.anim.ringSpeedMid, tgt.ringSpeedMid, damp);
      this.anim.ringSpeedInner = THREE.MathUtils.lerp(this.anim.ringSpeedInner, tgt.ringSpeedInner, damp);
      this.anim.gimbalTilt = THREE.MathUtils.lerp(this.anim.gimbalTilt, tgt.gimbalTilt, damp);
      this.anim.ambientLightIntensity = THREE.MathUtils.lerp(this.anim.ambientLightIntensity, tgt.ambientLightIntensity, damp);
      this.anim.facilityLightIntensity = THREE.MathUtils.lerp(this.anim.facilityLightIntensity, tgt.facilityLightIntensity, damp);
      this.anim.arcIntensity = THREE.MathUtils.lerp(this.anim.arcIntensity, tgt.arcIntensity, damp);
      this.anim.conduitFlowSpeed = THREE.MathUtils.lerp(this.anim.conduitFlowSpeed, tgt.conduitFlowSpeed, damp);
    }

    const colorDamp = 1 - Math.exp(-3.5 * dt);
    this.primaryColor.lerp(this.targetPrimary, colorDamp);
    this.secondaryColor.lerp(this.targetSecondary, colorDamp);
    this.accentColor.lerp(this.targetAccent, colorDamp);

    // Subtle facility drone modulation
    const activityBoost =
      this.activity === 'speaking' ? 0.6 + audioBoost * 0.8 :
      this.activity === 'thinking' || this.activity === 'researching' ? 0.45 :
      0;
    this.audio.updateReactorHum(this.anim.powerFactor, activityBoost);

    // Rotate reactor mechanical assemblies
    const speechSpinMult = 1 + audioBoost * 1.15;
    this.reactor.outerTurbineRing.rotation.y += this.anim.ringSpeedOuter * dt * speechSpinMult;
    this.reactor.gimbalMid.rotation.y += this.anim.ringSpeedMid * dt * speechSpinMult;
    this.reactor.gimbalMid.rotation.x = Math.sin(this.elapsed * 0.55) * this.anim.gimbalTilt;
    this.reactor.gimbalInner.rotation.z += this.anim.ringSpeedInner * dt * speechSpinMult;
    this.reactor.gimbalInner.rotation.x = Math.cos(this.elapsed * 0.72) * (0.35 + this.anim.gimbalTilt * 0.8);

    // Harmonic floating stabilizer prisms orbiting gracefully around the core window
    for (let i = 0; i < this.reactor.stabilizerPrisms.length; i++) {
      const p = this.reactor.stabilizerPrisms[i];
      const a = (i / this.reactor.stabilizerPrisms.length) * Math.PI * 2 + this.elapsed * (0.14 + this.anim.ringSpeedOuter * 0.65);
      const rad = 3.22 + Math.sin(this.elapsed * 1.2 + i) * 0.1;
      p.position.set(
        Math.cos(a) * rad,
        this.reactor.coreCenterY + Math.sin(this.elapsed * 1.5 + i * 1.2) * (0.28 + this.anim.powerFactor * 0.38),
        Math.sin(a) * rad,
      );
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.x = Math.sin(this.elapsed * 1.0 + i) * 0.25;
    }

    // Core pulse scale driven by power + live FFT bass
    const pulse = 1 + Math.sin(this.elapsed * 2.6) * 0.018 * this.anim.powerFactor + bands.bass * 0.14;
    this.reactor.coreMesh.scale.setScalar(pulse);
    this.reactor.singularityMesh.scale.setScalar(0.85 + this.anim.powerFactor * 0.35 + bands.rms * 0.5);

    // Update custom GLSL uniforms
    const pcU = this.reactor.plasmaCoreMat.uniforms;
    pcU.uTime.value = this.elapsed;
    pcU.uIntensity.value = this.anim.coreIntensity;
    pcU.uAudioBass.value = bands.bass;
    pcU.uAudioMid.value = bands.mid;
    pcU.uPrimaryColor.value.copy(this.primaryColor);
    pcU.uSecondaryColor.value.copy(this.secondaryColor);
    pcU.uAccentColor.value.copy(this.accentColor);

    const esU = this.reactor.energyShellMat.uniforms;
    esU.uTime.value = this.elapsed;
    esU.uIntensity.value = this.anim.coreIntensity;
    esU.uColor.value.copy(this.primaryColor);
    esU.uAudioHigh.value = bands.high;

    const hrU = this.reactor.holoRingMat.uniforms;
    hrU.uTime.value = this.elapsed;
    hrU.uIntensity.value = this.anim.powerFactor * (this.effectsEnabled ? 1 : 0.25);
    hrU.uColor.value.copy(this.primaryColor);
    hrU.uAudioMid.value = bands.mid;

    const shU = this.reactor.shaftMat.uniforms;
    shU.uTime.value = this.elapsed;
    shU.uIntensity.value = this.anim.powerFactor;
    shU.uColor.value.copy(this.primaryColor);

    const cfU = this.facility.conduitMaterial.uniforms;
    cfU.uTime.value = this.elapsed;
    cfU.uSpeed.value = this.anim.conduitFlowSpeed;
    cfU.uIntensity.value = 0.22 + this.anim.powerFactor * 0.92;
    cfU.uColor.value.copy(this.activity === 'researching' ? this.accentColor : this.primaryColor);

    // Arcs & waveform ring
    const dynamicArcIntensity = this.effectsEnabled
      ? this.anim.arcIntensity * (1 + bands.peak * 0.55)
      : 0;
    this.reactor.updateArcs(this.elapsed, dynamicArcIntensity, this.primaryColor);
    this.reactor.updateWaveform(
      waveSamples,
      this.anim.powerFactor * (0.28 + audioBoost * 1.45),
      this.primaryColor,
    );

    if (
      this.phase === 'online' &&
      this.activity === 'speaking' &&
      bands.peak > 0.72 &&
      now - this.lastArcSoundTime > 2600
    ) {
      this.lastArcSoundTime = now;
      this.audio.playArcCrackle();
    }

    // Rotate overhead ventilation fans
    for (const fan of this.facility.coolingFans) {
      fan.rotation.z += dt * (0.6 + this.anim.powerFactor * 2.2);
    }

    // Dynamic lighting synced to reactor output with rich warm/cool contrast
    this.hemiLight.intensity = 0.18 + this.anim.ambientLightIntensity * 0.42;
    this.keyLight.intensity = 0.48 + this.anim.facilityLightIntensity * 1.12;
    this.coreLight.color.copy(this.primaryColor);
    this.coreLight.intensity =
      (1.2 + this.anim.coreIntensity * 8.4) * (1 + Math.sin(this.elapsed * 3.1) * 0.04 + bands.rms * 0.55);
    this.fillLightLeft.intensity = 1.4 + this.anim.facilityLightIntensity * 2.4;
    this.fillLightRight.color.copy(this.primaryColor);
    this.fillLightRight.intensity = 0.7 + this.anim.facilityLightIntensity * 2.1;

    // Update emissive architectural strips
    this.materials.emissiveCyan.emissive.copy(this.primaryColor);
    this.materials.emissiveCyan.emissiveIntensity = 0.25 + this.anim.powerFactor * 1.45 + bands.rms * 0.65;
    this.materials.emissiveStatus.emissive.copy(
      this.activity === 'disconnected' ? new THREE.Color(0xf45d5d) : this.primaryColor,
    );
    this.materials.emissiveStatus.emissiveIntensity = 0.3 + this.anim.powerFactor * 1.25;
    this.materials.emissiveWarm.emissiveIntensity = 0.5 + this.anim.facilityLightIntensity * 1.0;

    // Update particle systems
    const researchBoost = this.activity === 'researching' || this.activity === 'executing' ? 1.0 : 0.0;
    this.particles.update(
      dt,
      this.elapsed,
      this.anim.powerFactor,
      1 + activityBoost,
      researchBoost,
      audioBoost,
      this.primaryColor,
      this.accentColor,
    );

    // Update dynamic command console screens at ~8Hz
    if (now - this.lastScreenRefresh > 125) {
      this.lastScreenRefresh = now;
      const accentHex = `#${this.primaryColor.getHexString()}`;
      const label = formatPhaseLabel(this.phase, this.activity);
      for (let i = 0; i < this._barsScratch.length; i++) {
        this._barsScratch[i] = 0.12 + 0.42 * Math.abs(Math.sin(this.elapsed * 2.4 + i * 0.7)) + bands.mid * 0.45;
      }
      const titles = [
        'MAGNETIC CONTAINMENT',
        'NEURAL ROUTING',
        'POWER DISTRIBUTION',
        'THERMAL COOLING',
      ];
      this.facility.screens.forEach((screen, idx) => {
        screen.update(titles[idx], label, accentHex, this.anim.powerFactor, audioBoost, this.elapsed, this._barsScratch);
      });
    }

    // Gentle orbit tour when active
    if (this.orbitTourActive && !this.isSoftwareGl && !this.activeCameraTween) {
      this.autoRotateAngle += dt * 0.14;
      const radius = 14.5;
      this.camera.position.x = Math.sin(this.autoRotateAngle) * radius;
      this.camera.position.z = Math.cos(this.autoRotateAngle) * radius;
      this.camera.position.y = 5.2 + Math.sin(this.autoRotateAngle * 0.7) * 0.9;
      this._camTargetVec.set(0, 3.4, 0);
      this.controls.target.lerp(this._camTargetVec, 0.08);
    }

    this.controls.update();

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.activePhaseTimeline?.kill();
    this.activeCameraTween?.kill();
    this.resizeObserver?.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);

    this.controls.dispose();
    this.composer?.dispose();
    this.facility.dispose();
    this.reactor.dispose();
    this.particles.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
