import * as THREE from 'three';
import type { InspectionInfo } from '../../types/jarvis';
import type { MaterialLibrary } from '../materials/materialLibrary';
import {
  createEnergyShellMaterial,
  createHoloRingShaderMaterial,
  createPlasmaCoreMaterial,
  createVolumetricShaftMaterial,
} from '../shaders/jarvisShaders';

export interface ReactorArc {
  line: THREE.Line;
  positions: Float32Array;
  origin: THREE.Vector3;
  phaseOffset: number;
}

export interface ReactorBuild {
  group: THREE.Group;
  coreCenterY: number;
  interactables: THREE.Object3D[];
  inspectionMap: Map<string, InspectionInfo>;
  plasmaCoreMat: THREE.ShaderMaterial;
  energyShellMat: THREE.ShaderMaterial;
  holoRingMat: THREE.ShaderMaterial;
  shaftMat: THREE.ShaderMaterial;
  coreMesh: THREE.Mesh;
  singularityMesh: THREE.Mesh;
  outerTurbineRing: THREE.Group;
  gimbalMid: THREE.Group;
  gimbalInner: THREE.Group;
  stabilizerPrisms: THREE.Group[];
  arcs: ReactorArc[];
  waveformLine: THREE.LineLoop;
  waveformPositions: Float32Array;
  updateArcs: (time: number, intensity: number, color: THREE.Color) => void;
  updateWaveform: (samples: Uint8Array, intensity: number, color: THREE.Color) => void;
  dispose: () => void;
}

export function buildReactor(materials: MaterialLibrary): ReactorBuild {
  const group = new THREE.Group();
  group.name = 'JARVIS_Energy_Core';
  const coreCenterY = 3.85;

  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const interactables: THREE.Object3D[] = [];
  const inspectionMap = new Map<string, InspectionInfo>();

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // --- 1. HEAVY OCTAGONAL STEPPED CONTAINMENT PEDESTAL (grounded at y = 0) ---
  const pedStep1Geo = track(new THREE.CylinderGeometry(4.25, 4.65, 0.42, 8));
  const pedStep1 = new THREE.Mesh(pedStep1Geo, materials.anodizedDark);
  pedStep1.position.y = 0.21;
  pedStep1.receiveShadow = true;
  pedStep1.castShadow = true;
  group.add(pedStep1);

  const pedStep2Geo = track(new THREE.CylinderGeometry(3.35, 3.85, 0.56, 16));
  const pedStep2 = new THREE.Mesh(pedStep2Geo, materials.titanium);
  pedStep2.position.y = 0.7;
  pedStep2.receiveShadow = true;
  pedStep2.castShadow = true;
  group.add(pedStep2);

  const pedCollarGeo = track(new THREE.CylinderGeometry(2.55, 2.95, 0.45, 24));
  const pedCollar = new THREE.Mesh(pedCollarGeo, materials.carbonFiber);
  pedCollar.position.y = 1.18;
  group.add(pedCollar);

  // Pedestal base glow emitter ring
  const pedGlowGeo = track(new THREE.TorusGeometry(2.75, 0.08, 10, 48));
  pedGlowGeo.rotateX(Math.PI / 2);
  const pedGlow = new THREE.Mesh(pedGlowGeo, materials.emissiveCyan);
  pedGlow.position.y = 1.02;
  group.add(pedGlow);

  // Instanced anchor bolts (24 bolts around base pedestal)
  const boltGeo = track(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 6));
  const bolts = new THREE.InstancedMesh(boltGeo, materials.titanium, 24);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 3.92, 0.45, Math.sin(a) * 3.92);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bolts.setMatrixAt(i, dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  bolts.computeBoundingSphere();
  group.add(bolts);

  // --- 2. FOUR RADIAL MAGNETIC STABILIZER PYLONS (flush copper induction barrels) ---
  const pylonArmGeo = track(new THREE.BoxGeometry(0.62, 3.15, 0.86));
  const pylonSpineGeo = track(new THREE.BoxGeometry(0.24, 2.85, 1.08));
  const barrelGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 1.85, 16));
  const coilGeo = track(new THREE.TorusGeometry(0.27, 0.058, 10, 24));
  coilGeo.rotateX(Math.PI / 2);
  const insulatorGeo = track(new THREE.CylinderGeometry(0.24, 0.3, 0.28, 14));
  const clampGeo = track(new THREE.BoxGeometry(0.76, 0.4, 0.84));
  const emitterTipGeo = track(new THREE.ConeGeometry(0.18, 0.46, 10));
  const arcOrigins: THREE.Vector3[] = [];

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylonGroup = new THREE.Group();

    const arm = new THREE.Mesh(pylonArmGeo, materials.titanium);
    arm.position.set(0, 1.95, 3.45);
    arm.rotation.x = -0.36;
    arm.castShadow = true;
    arm.receiveShadow = true;
    arm.userData.inspectId = 'stabilizer_pylon';
    pylonGroup.add(arm);

    const spine = new THREE.Mesh(pylonSpineGeo, materials.anodizedDark);
    spine.position.set(0, 1.98, 3.74);
    spine.rotation.x = -0.36;
    pylonGroup.add(spine);

    // Cylindrical induction barrel seated cleanly on the INNER face of the pylon arm
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 2.1, 2.94);
    barrelGroup.rotation.x = -0.36;
    const barrel = new THREE.Mesh(barrelGeo, materials.anodizedDark);
    barrelGroup.add(barrel);
    for (let c = -2; c <= 2; c++) {
      const coil = new THREE.Mesh(coilGeo, materials.copperCoil);
      coil.position.y = c * 0.31;
      barrelGroup.add(coil);
    }
    pylonGroup.add(barrelGroup);

    // Ceramic insulator & titanium magnetic clamp head pointing toward core
    const insulator = new THREE.Mesh(insulatorGeo, materials.ceramicInsulator);
    insulator.position.set(0, 3.36, 2.52);
    insulator.rotation.x = Math.PI / 2 - 0.34;
    pylonGroup.add(insulator);

    const clamp = new THREE.Mesh(clampGeo, materials.carbonFiber);
    clamp.position.set(0, 3.46, 2.74);
    clamp.rotation.x = -0.34;
    clamp.userData.inspectId = 'stabilizer_pylon';
    pylonGroup.add(clamp);

    const tip = new THREE.Mesh(emitterTipGeo, materials.emissiveCyan);
    tip.position.set(0, 3.55, 2.24);
    tip.rotation.x = -Math.PI / 2 + 0.25;
    pylonGroup.add(tip);

    pylonGroup.rotation.y = angle;
    group.add(pylonGroup);

    interactables.push(arm, clamp);

    const origin = new THREE.Vector3(
      Math.sin(angle) * 2.08,
      3.56,
      Math.cos(angle) * 2.08,
    );
    arcOrigins.push(origin);
  }

  // Also add top & bottom arc emitter origins
  arcOrigins.push(new THREE.Vector3(0, coreCenterY + 2.22, 0));
  arcOrigins.push(new THREE.Vector3(0, coreCenterY - 2.15, 0));

  inspectionMap.set('stabilizer_pylon', {
    id: 'stabilizer_pylon',
    name: 'Magnetic Stabilizer Pylon',
    category: 'Reactor Containment',
    summary: 'Radial electromagnetic anchor combining brushed titanium trusses, copper induction coils, and ceramic high-voltage insulators.',
    specs: [
      { label: 'Count', value: '4 Radial Assemblies' },
      { label: 'Coils', value: '5-Turn Copper Barrel' },
      { label: 'Function', value: 'Plasma Centering & Damping' },
    ],
    cameraTarget: [2.2, 2.8, 2.2],
    cameraPosition: [6.4, 4.3, 6.4],
  });

  // --- 3. LOWER & UPPER CONTAINMENT CRADLE RINGS (leaves equatorial plasma window 100% open!) ---
  const lowerStaticRingGeo = track(new THREE.TorusGeometry(3.52, 0.14, 12, 64));
  lowerStaticRingGeo.rotateX(Math.PI / 2);
  const lowerStaticRing = new THREE.Mesh(lowerStaticRingGeo, materials.anodizedDark);
  lowerStaticRing.position.y = 1.9;
  group.add(lowerStaticRing);

  const upperStaticRingGeo = track(new THREE.TorusGeometry(3.15, 0.11, 12, 64));
  upperStaticRingGeo.rotateX(Math.PI / 2);
  const upperStaticRing = new THREE.Mesh(upperStaticRingGeo, materials.anodizedDark);
  upperStaticRing.position.y = 6.18;
  group.add(upperStaticRing);

  const finGeo = track(new THREE.BoxGeometry(0.11, 0.42, 0.36));
  const finCount = 32;
  const finInst = new THREE.InstancedMesh(finGeo, materials.titanium, finCount);
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 3.65, 1.9, Math.sin(a) * 3.65);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    finInst.setMatrixAt(i, dummy.matrix);
  }
  finInst.instanceMatrix.needsUpdate = true;
  finInst.computeBoundingSphere();
  group.add(finInst);

  // --- 4. ROTATING LOWER MECHANICAL TURBINE RING ---
  const outerTurbineRing = new THREE.Group();
  outerTurbineRing.position.y = 1.66;

  const turbFrameGeo = track(new THREE.TorusGeometry(2.85, 0.12, 12, 56));
  turbFrameGeo.rotateX(Math.PI / 2);
  const turbFrame = new THREE.Mesh(turbFrameGeo, materials.titanium);
  outerTurbineRing.add(turbFrame);

  const turbInnerRimGeo = track(new THREE.TorusGeometry(2.58, 0.045, 8, 48));
  turbInnerRimGeo.rotateX(Math.PI / 2);
  const turbInnerRim = new THREE.Mesh(turbInnerRimGeo, materials.emissiveCyan);
  outerTurbineRing.add(turbInnerRim);

  // Instanced gear vanes around lower turbine ring
  const vaneGeo = track(new THREE.BoxGeometry(0.16, 0.24, 0.34));
  const vaneCount = 24;
  const vaneInst = new THREE.InstancedMesh(vaneGeo, materials.carbonFiber, vaneCount);
  for (let i = 0; i < vaneCount; i++) {
    const a = (i / vaneCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 2.72, 0, Math.sin(a) * 2.72);
    dummy.rotation.set(0.28, -a + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    vaneInst.setMatrixAt(i, dummy.matrix);
  }
  vaneInst.instanceMatrix.needsUpdate = true;
  vaneInst.computeBoundingSphere();
  outerTurbineRing.add(vaneInst);
  group.add(outerTurbineRing);

  // --- 5. INNER COUNTER-ROTATING MAGNETIC GIMBAL RINGS ---
  const gimbalMid = new THREE.Group();
  gimbalMid.position.y = coreCenterY;
  const midRingGeo = track(new THREE.TorusGeometry(2.36, 0.085, 12, 56));
  const midRing = new THREE.Mesh(midRingGeo, materials.titanium);
  gimbalMid.add(midRing);

  const midCoilArcGeo = track(new THREE.TorusGeometry(2.36, 0.036, 8, 28, Math.PI * 0.45));
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(midCoilArcGeo, i % 2 === 0 ? materials.emissiveCyan : materials.copperCoil);
    arc.rotation.z = (i * Math.PI) / 2 + 0.15;
    arc.position.z = 0.06;
    gimbalMid.add(arc);
  }
  group.add(gimbalMid);

  const gimbalInner = new THREE.Group();
  gimbalInner.position.y = coreCenterY;
  const innerRingGeo = track(new THREE.TorusGeometry(1.9, 0.068, 12, 48));
  const innerRing = new THREE.Mesh(innerRingGeo, materials.anodizedDark);
  gimbalInner.add(innerRing);

  const innerHighlightGeo = track(new THREE.TorusGeometry(1.8, 0.024, 8, 48));
  const innerHighlight = new THREE.Mesh(innerHighlightGeo, materials.emissiveWarm);
  gimbalInner.add(innerHighlight);
  group.add(gimbalInner);

  // --- 6. FLOATING ELECTROMAGNETIC STABILIZATION PRISMS ---
  const stabilizerPrisms: THREE.Group[] = [];
  const prismGeo = track(new THREE.OctahedronGeometry(0.14, 0));
  const prismCollarGeo = track(new THREE.BoxGeometry(0.22, 0.05, 0.22));
  for (let i = 0; i < 6; i++) {
    const pGroup = new THREE.Group();
    const coreP = new THREE.Mesh(prismGeo, materials.titanium);
    coreP.scale.set(1, 2.0, 1);
    pGroup.add(coreP);
    const collar = new THREE.Mesh(prismCollarGeo, materials.emissiveCyan);
    pGroup.add(collar);
    stabilizerPrisms.push(pGroup);
    group.add(pGroup);
  }

  // --- 7. CENTRAL PLASMA CORE, SINGULARITY, FORCEFIELD & TEMPERED GLASS SPHERE ---
  const plasmaCoreMat = createPlasmaCoreMaterial();
  const energyShellMat = createEnergyShellMaterial();
  const holoRingMat = createHoloRingShaderMaterial();
  const shaftMat = createVolumetricShaftMaterial();
  extraMaterials.push(plasmaCoreMat, energyShellMat, holoRingMat, shaftMat);

  const singularityGeo = track(new THREE.SphereGeometry(0.42, 24, 24));
  const singularityMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff });
  extraMaterials.push(singularityMat);
  const singularityMesh = new THREE.Mesh(singularityGeo, singularityMat);
  singularityMesh.position.y = coreCenterY;
  singularityMesh.renderOrder = 0;
  group.add(singularityMesh);

  const coreGeo = track(new THREE.SphereGeometry(1.12, 48, 36));
  const coreMesh = new THREE.Mesh(coreGeo, plasmaCoreMat);
  coreMesh.position.y = coreCenterY;
  coreMesh.renderOrder = 1;
  coreMesh.userData.inspectId = 'energy_core';
  group.add(coreMesh);
  interactables.push(coreMesh);

  inspectionMap.set('energy_core', {
    id: 'energy_core',
    name: 'JARVIS Plasma Energy Core',
    category: 'Primary Reactor',
    summary: 'Multi-layered containment sphere combining procedural fBM plasma shaders, counter-rotating magnetic gimbals, and audio-reactive frequency modulation.',
    specs: [
      { label: 'Core Shader', value: 'GLSL 3D fBM + Fresnel' },
      { label: 'Containment', value: 'Dual-Axis Magnetic Gimbal' },
      { label: 'Reactivity', value: 'Web Audio FFT & Live State' },
    ],
    cameraTarget: [0, coreCenterY, 0],
    cameraPosition: [2.9, coreCenterY + 0.5, 5.1],
  });

  // Inner glass containment vessel
  const glassSphereGeo = track(new THREE.SphereGeometry(1.48, 36, 28));
  const glassSphere = new THREE.Mesh(glassSphereGeo, materials.containmentGlass);
  glassSphere.position.y = coreCenterY;
  glassSphere.renderOrder = 3;
  group.add(glassSphere);

  // Additive Fresnel energy shell around core
  const shellGeo = track(new THREE.SphereGeometry(1.62, 32, 24));
  const shellMesh = new THREE.Mesh(shellGeo, energyShellMat);
  shellMesh.position.y = coreCenterY;
  shellMesh.renderOrder = 4;
  group.add(shellMesh);

  // Holographic flat scanner rings above & below pedestal
  const holoDiscGeo = track(new THREE.PlaneGeometry(8.2, 8.2));
  holoDiscGeo.rotateX(-Math.PI / 2);
  const holoLower = new THREE.Mesh(holoDiscGeo, holoRingMat);
  holoLower.position.y = 1.48;
  holoLower.renderOrder = 5;
  group.add(holoLower);

  // --- 8. VOLUMETRIC LIGHT SHAFT CONES (rising from pit & falling from emitter) ---
  const shaftGeo = track(new THREE.CylinderGeometry(3.2, 1.85, 8.6, 24, 1, true));
  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.position.y = 6.2;
  shaftMesh.renderOrder = 5;
  group.add(shaftMesh);

  // --- 9. PROCEDURAL ELECTRICAL DISCHARGE ARCS ---
  const arcSegments = 14;
  const arcs: ReactorArc[] = [];
  const arcMat = new THREE.LineBasicMaterial({
    color: 0x99f2ff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  extraMaterials.push(arcMat);

  arcOrigins.forEach((origin, i) => {
    const positions = new Float32Array((arcSegments + 1) * 3);
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const line = new THREE.Line(geo, arcMat);
    line.renderOrder = 6;
    line.frustumCulled = false;
    group.add(line);
    arcs.push({
      line,
      positions,
      origin,
      phaseOffset: i * 1.73,
    });
  });

  // --- 10. AUDIO-REACTIVE EQUATORIAL WAVEFORM RING ---
  const wavePointsCount = 96;
  const waveformPositions = new Float32Array(wavePointsCount * 3);
  const waveGeo = track(new THREE.BufferGeometry());
  waveGeo.setAttribute('position', new THREE.BufferAttribute(waveformPositions, 3));
  const waveMat = new THREE.LineBasicMaterial({
    color: 0x5ce1ff,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  extraMaterials.push(waveMat);
  const waveformLine = new THREE.LineLoop(waveGeo, waveMat);
  waveformLine.position.y = coreCenterY;
  waveformLine.renderOrder = 6;
  waveformLine.frustumCulled = false;
  group.add(waveformLine);

  const _tmpDir = new THREE.Vector3();
  const _tmpPerp = new THREE.Vector3();
  const _coreCenter = new THREE.Vector3(0, coreCenterY, 0);

  const updateArcs = (time: number, intensity: number, color: THREE.Color) => {
    arcMat.color.copy(color).lerp(new THREE.Color(0xffffff), 0.45);
    arcMat.opacity = Math.min(0.88, intensity * 0.72);

    for (let aIdx = 0; aIdx < arcs.length; aIdx++) {
      const arc = arcs[aIdx];
      const pulse = Math.sin(time * 9.5 + arc.phaseOffset) * Math.sin(time * 4.3 + aIdx * 2.1);
      const visible = intensity > 0.12 && pulse > -0.35;
      arc.line.visible = visible;
      if (!visible) continue;

      _tmpDir.copy(_coreCenter).sub(arc.origin).normalize();
      const targetX = _coreCenter.x - _tmpDir.x * 1.15;
      const targetY = _coreCenter.y - _tmpDir.y * 1.15;
      const targetZ = _coreCenter.z - _tmpDir.z * 1.15;

      _tmpPerp.set(-_tmpDir.z, 0.35, _tmpDir.x).normalize();

      for (let i = 0; i <= arcSegments; i++) {
        const t = i / arcSegments;
        const bx = arc.origin.x + (targetX - arc.origin.x) * t;
        const by = arc.origin.y + (targetY - arc.origin.y) * t;
        const bz = arc.origin.z + (targetZ - arc.origin.z) * t;
        const envelope = Math.sin(t * Math.PI);
        const jitterA = Math.sin(time * 28.0 + i * 3.7 + arc.phaseOffset) * 0.24 * envelope * (0.5 + intensity * 0.8);
        const jitterB = Math.cos(time * 23.0 + i * 4.3 + arc.phaseOffset * 1.4) * 0.22 * envelope * (0.5 + intensity * 0.8);

        arc.positions[i * 3] = bx + _tmpPerp.x * jitterA;
        arc.positions[i * 3 + 1] = by + jitterB;
        arc.positions[i * 3 + 2] = bz + _tmpPerp.z * jitterA;
      }
      (arc.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  };

  const updateWaveform = (samples: Uint8Array, intensity: number, color: THREE.Color) => {
    waveMat.color.copy(color).lerp(new THREE.Color(0xdcf8ff), 0.32);
    waveMat.opacity = Math.min(0.85, 0.14 + intensity * 0.65);

    const step = Math.max(1, Math.floor(samples.length / wavePointsCount));
    const baseRadius = 2.08;
    for (let i = 0; i < wavePointsCount; i++) {
      const a = (i / wavePointsCount) * Math.PI * 2;
      const sample = (samples[(i * step) % samples.length] - 128) / 128;
      const r = baseRadius + sample * 0.55 * intensity;
      waveformPositions[i * 3] = Math.cos(a) * r;
      waveformPositions[i * 3 + 1] = sample * 0.28 * intensity;
      waveformPositions[i * 3 + 2] = Math.sin(a) * r;
    }
    (waveformLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  };

  return {
    group,
    coreCenterY,
    interactables,
    inspectionMap,
    plasmaCoreMat,
    energyShellMat,
    holoRingMat,
    shaftMat,
    coreMesh,
    singularityMesh,
    outerTurbineRing,
    gimbalMid,
    gimbalInner,
    stabilizerPrisms,
    arcs,
    waveformLine,
    waveformPositions,
    updateArcs,
    updateWaveform,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
    },
  };
}
