import * as THREE from 'three';

export interface ParticleSystems {
  group: THREE.Group;
  update: (
    dt: number,
    time: number,
    powerFactor: number,
    activitySpeed: number,
    researchBoost: number,
    audioRms: number,
    primaryColor: THREE.Color,
    accentColor: THREE.Color,
  ) => void;
  setCounts: (dustCount: number, plasmaCount: number, dataCount: number) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function createParticleSystems(
  glowSprite: THREE.Texture,
  conduitCurves: THREE.CatmullRomCurve3[],
  coreCenterY: number,
): ParticleSystems {
  const group = new THREE.Group();
  group.name = 'JARVIS_Particles';

  const MAX_DUST = 420;
  const MAX_PLASMA = 380;
  const MAX_DATA = 220;

  // --- 1. SUBTLE ATMOSPHERIC VAULT DUST ---
  const dustPos = new Float32Array(MAX_DUST * 3);
  const dustBaseY = new Float32Array(MAX_DUST);
  const dustPhase = new Float32Array(MAX_DUST);
  for (let i = 0; i < MAX_DUST; i++) {
    const r = 2.8 + Math.random() * 16.5;
    const a = Math.random() * Math.PI * 2;
    const y = 0.6 + Math.random() * 11.4;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = y;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
    dustBaseY[i] = y;
    dustPhase[i] = Math.random() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowSprite,
    color: 0xaad8f2,
    size: 0.14,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  // --- 2. ORBITING PLASMA ENERGY PARTICLES ---
  const plasmaPos = new Float32Array(MAX_PLASMA * 3);
  const plasmaRadius = new Float32Array(MAX_PLASMA);
  const plasmaAngle = new Float32Array(MAX_PLASMA);
  const plasmaHeight = new Float32Array(MAX_PLASMA);
  const plasmaSpeed = new Float32Array(MAX_PLASMA);
  for (let i = 0; i < MAX_PLASMA; i++) {
    plasmaRadius[i] = 1.35 + Math.random() * 2.1;
    plasmaAngle[i] = Math.random() * Math.PI * 2;
    plasmaHeight[i] = (Math.random() - 0.5) * 2.2;
    plasmaSpeed[i] = (0.45 + Math.random() * 1.15) * (Math.random() > 0.35 ? 1 : -1);
  }
  const plasmaGeo = new THREE.BufferGeometry();
  plasmaGeo.setAttribute('position', new THREE.BufferAttribute(plasmaPos, 3));
  const plasmaMat = new THREE.PointsMaterial({
    map: glowSprite,
    color: 0x38d2ff,
    size: 0.2,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const plasmaPoints = new THREE.Points(plasmaGeo, plasmaMat);
  plasmaPoints.frustumCulled = false;
  group.add(plasmaPoints);

  // --- 3. CONDUIT DATA-STREAM PACKETS ---
  const dataPos = new Float32Array(MAX_DATA * 3);
  const dataT = new Float32Array(MAX_DATA);
  const dataSpeed = new Float32Array(MAX_DATA);
  const dataCurveIdx = new Uint8Array(MAX_DATA);
  for (let i = 0; i < MAX_DATA; i++) {
    dataT[i] = Math.random();
    dataSpeed[i] = 0.22 + Math.random() * 0.35;
    dataCurveIdx[i] = i % Math.max(1, conduitCurves.length);
  }
  const dataGeo = new THREE.BufferGeometry();
  dataGeo.setAttribute('position', new THREE.BufferAttribute(dataPos, 3));
  const dataMat = new THREE.PointsMaterial({
    map: glowSprite,
    color: 0x4ef0d0,
    size: 0.26,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dataPoints = new THREE.Points(dataGeo, dataMat);
  dataPoints.frustumCulled = false;
  group.add(dataPoints);

  const _tmpPt = new THREE.Vector3();
  let activeDust = 280;
  let activePlasma = 260;
  let activeData = 160;

  const setCounts = (dustCount: number, plasmaCount: number, dataCount: number) => {
    activeDust = Math.min(MAX_DUST, Math.max(0, dustCount));
    activePlasma = Math.min(MAX_PLASMA, Math.max(0, plasmaCount));
    activeData = Math.min(MAX_DATA, Math.max(0, dataCount));
    dustGeo.setDrawRange(0, activeDust);
    plasmaGeo.setDrawRange(0, activePlasma);
    dataGeo.setDrawRange(0, activeData);
  };

  setCounts(activeDust, activePlasma, activeData);

  const update = (
    dt: number,
    time: number,
    powerFactor: number,
    activitySpeed: number,
    researchBoost: number,
    audioRms: number,
    primaryColor: THREE.Color,
    accentColor: THREE.Color,
  ) => {
    // Dust gentle drift
    for (let i = 0; i < activeDust; i++) {
      dustPos[i * 3 + 1] = dustBaseY[i] + Math.sin(time * 0.35 + dustPhase[i]) * 0.42;
    }
    dustMat.opacity = 0.1 + powerFactor * 0.18;
    (dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Swirling plasma particles pulled closer during high energy / audio
    const pull = 1.0 - audioRms * 0.18;
    for (let i = 0; i < activePlasma; i++) {
      plasmaAngle[i] += plasmaSpeed[i] * dt * (0.28 + powerFactor * 0.85 * activitySpeed + audioRms * 1.4);
      const r = plasmaRadius[i] * pull + Math.sin(time * 1.8 + i) * 0.12;
      const y = coreCenterY + plasmaHeight[i] * (0.65 + 0.35 * Math.sin(time * 0.9 + i * 0.37));
      plasmaPos[i * 3] = Math.cos(plasmaAngle[i]) * r;
      plasmaPos[i * 3 + 1] = y;
      plasmaPos[i * 3 + 2] = Math.sin(plasmaAngle[i]) * r;
    }
    plasmaMat.color.copy(primaryColor).lerp(new THREE.Color(0xffffff), 0.25);
    plasmaMat.opacity = 0.16 + powerFactor * 0.62 + audioRms * 0.22;
    (plasmaGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Conduit data-stream packets pulsing outward
    const curveCount = conduitCurves.length;
    if (curveCount > 0) {
      for (let i = 0; i < activeData; i++) {
        dataT[i] = (dataT[i] + dt * dataSpeed[i] * (0.25 + powerFactor * 0.8 + researchBoost * 1.9)) % 1;
        const curve = conduitCurves[dataCurveIdx[i]];
        curve.getPoint(dataT[i], _tmpPt);
        dataPos[i * 3] = _tmpPt.x;
        dataPos[i * 3 + 1] = _tmpPt.y + 0.18;
        dataPos[i * 3 + 2] = _tmpPt.z;
      }
      dataMat.color.copy(researchBoost > 0.3 ? accentColor : primaryColor);
      dataMat.opacity = 0.08 + powerFactor * 0.34 + researchBoost * 0.5;
      (dataGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  };

  return {
    group,
    update,
    setCounts,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    dispose: () => {
      dustGeo.dispose();
      dustMat.dispose();
      plasmaGeo.dispose();
      plasmaMat.dispose();
      dataGeo.dispose();
      dataMat.dispose();
    },
  };
}
