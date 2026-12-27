import * as THREE from 'three';
import type { InspectionInfo } from '../../types/jarvis';
import type { MaterialLibrary } from '../materials/materialLibrary';
import { createConduitFlowMaterial } from '../shaders/jarvisShaders';
import { createDynamicDisplayScreen, type DynamicDisplayScreen } from '../textures/proceduralTextures';

export interface FacilityBuild {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  conduitMaterial: THREE.ShaderMaterial;
  conduitCurves: THREE.CatmullRomCurve3[];
  screens: DynamicDisplayScreen[];
  inspectionMap: Map<string, InspectionInfo>;
  overheadLightStrips: THREE.Mesh[];
  coolingFans: THREE.Group[];
  dispose: () => void;
}

export function buildFacility(
  materials: MaterialLibrary,
  maxAnisotropy: number,
): FacilityBuild {
  const group = new THREE.Group();
  group.name = 'JARVIS_Facility';
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const interactables: THREE.Object3D[] = [];
  const inspectionMap = new Map<string, InspectionInfo>();
  const screens: DynamicDisplayScreen[] = [];
  const overheadLightStrips: THREE.Mesh[] = [];
  const coolingFans: THREE.Group[] = [];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // --- 1. MULTI-TIER INDUSTRIAL DECK FLOOR ---
  const mainFloorGeo = track(new THREE.CylinderGeometry(22.5, 22.5, 0.5, 48));
  const mainFloor = new THREE.Mesh(mainFloorGeo, materials.floorDeck);
  mainFloor.position.y = -0.25;
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // Subtle recessed ring trench framing the central reactor zone (offset slightly to prevent z-fighting)
  const trenchRingGeo = track(new THREE.RingGeometry(4.4, 5.4, 48));
  trenchRingGeo.rotateX(-Math.PI / 2);
  const trenchRing = new THREE.Mesh(trenchRingGeo, materials.darkRecess);
  trenchRing.position.y = 0.022;
  trenchRing.receiveShadow = true;
  group.add(trenchRing);

  // Outer perimeter beveled steel ring curb
  const curbRingGeo = track(new THREE.TorusGeometry(5.5, 0.14, 12, 64));
  curbRingGeo.rotateX(Math.PI / 2);
  const curbRing = new THREE.Mesh(curbRingGeo, materials.titanium);
  curbRing.position.y = 0.05;
  curbRing.receiveShadow = true;
  group.add(curbRing);

  // Glowing floor perimeter ring inside trench
  const trenchGlowGeo = track(new THREE.TorusGeometry(4.92, 0.045, 8, 64));
  trenchGlowGeo.rotateX(Math.PI / 2);
  const trenchGlow = new THREE.Mesh(trenchGlowGeo, materials.emissiveCyan);
  trenchGlow.position.y = 0.04;
  group.add(trenchGlow);

  // Secondary floor ring at r = 11.4 (walkway boundary)
  const midRingGeo = track(new THREE.TorusGeometry(11.4, 0.09, 10, 64));
  midRingGeo.rotateX(Math.PI / 2);
  const midRing = new THREE.Mesh(midRingGeo, materials.anodizedDark);
  midRing.position.y = 0.04;
  group.add(midRing);

  // Subtle hazard stripe segments around outer reactor perimeter (instanced)
  const hazardSegGeo = track(new THREE.BoxGeometry(0.62, 0.028, 0.16));
  const hazardCount = 24;
  const hazardInst = new THREE.InstancedMesh(hazardSegGeo, materials.hazardAccent, hazardCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < hazardCount; i++) {
    const a = (i / hazardCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 5.82, 0.025, Math.sin(a) * 5.82);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    hazardInst.setMatrixAt(i, dummy.matrix);
  }
  hazardInst.instanceMatrix.needsUpdate = true;
  hazardInst.computeBoundingSphere();
  group.add(hazardInst);

  // Raised radial walkways (4 cardinal approaches to the core)
  const walkwayGeo = track(new THREE.BoxGeometry(2.6, 0.05, 5.4));
  const walkwayTrimGeo = track(new THREE.BoxGeometry(0.08, 0.06, 5.4));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const wg = new THREE.Group();
    const deck = new THREE.Mesh(walkwayGeo, materials.anodizedDark);
    deck.position.set(0, 0.025, 8.6);
    deck.receiveShadow = true;
    wg.add(deck);

    const trimL = new THREE.Mesh(walkwayTrimGeo, materials.titanium);
    trimL.position.set(-1.32, 0.03, 8.6);
    const trimR = new THREE.Mesh(walkwayTrimGeo, materials.titanium);
    trimR.position.set(1.32, 0.03, 8.6);
    wg.add(trimL, trimR);

    wg.rotation.y = a;
    group.add(wg);
  }

  // Contact shadow disc grounded under central reactor
  const contactGeo = track(new THREE.CircleGeometry(6.8, 48));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMesh = new THREE.Mesh(contactGeo, materials.contactShadow);
  contactMesh.position.y = 0.015;
  group.add(contactMesh);

  // --- 2. OUTER CYLINDRICAL VAULT WALL & MEZZANINE ---
  const wallGeo = track(new THREE.CylinderGeometry(21.6, 21.6, 13.6, 48, 1, true));
  const wallMat = materials.wallCladding.clone();
  wallMat.side = THREE.BackSide;
  extraMaterials.push(wallMat);
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.position.y = 6.8;
  group.add(wallMesh);

  // Lower chamfered wainscot band grounding walls
  const wainscotGeo = track(new THREE.CylinderGeometry(20.9, 21.5, 1.5, 48, 1, true));
  const wainscotMat = materials.anodizedDark.clone();
  wainscotMat.side = THREE.BackSide;
  extraMaterials.push(wainscotMat);
  const wainscot = new THREE.Mesh(wainscotGeo, wainscotMat);
  wainscot.position.y = 0.75;
  group.add(wainscot);

  // Mezzanine balcony deck at y = 6.2
  const mezGeo = track(new THREE.RingGeometry(16.6, 21.55, 48));
  mezGeo.rotateX(-Math.PI / 2);
  const mezFloor = new THREE.Mesh(mezGeo, materials.anodizedDark);
  mezFloor.position.y = 6.2;
  mezFloor.receiveShadow = true;
  group.add(mezFloor);

  // Mezzanine fascia edge (titanium ring)
  const mezFasciaGeo = track(new THREE.CylinderGeometry(16.58, 16.58, 0.55, 48, 1, true));
  const mezFascia = new THREE.Mesh(mezFasciaGeo, materials.titanium);
  mezFascia.position.y = 5.95;
  group.add(mezFascia);

  // Mezzanine tempered glass guardrail + top rail
  const railGlassGeo = track(new THREE.CylinderGeometry(16.65, 16.65, 1.05, 48, 1, true));
  const railGlass = new THREE.Mesh(railGlassGeo, materials.balconyGlass);
  railGlass.position.y = 6.75;
  railGlass.renderOrder = 2;
  group.add(railGlass);

  const topRailGeo = track(new THREE.TorusGeometry(16.65, 0.045, 8, 64));
  topRailGeo.rotateX(Math.PI / 2);
  const topRail = new THREE.Mesh(topRailGeo, materials.titanium);
  topRail.position.y = 7.28;
  group.add(topRail);

  // Mezzanine stanchion posts (instanced)
  const stanchionGeo = track(new THREE.BoxGeometry(0.08, 1.08, 0.08));
  const stanchionCount = 32;
  const stanchions = new THREE.InstancedMesh(stanchionGeo, materials.anodizedDark, stanchionCount);
  for (let i = 0; i < stanchionCount; i++) {
    const a = (i / stanchionCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 16.65, 6.74, Math.sin(a) * 16.65);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stanchions.setMatrixAt(i, dummy.matrix);
  }
  stanchions.instanceMatrix.needsUpdate = true;
  stanchions.computeBoundingSphere();
  group.add(stanchions);

  // --- 3. 8 MONUMENTAL STRUCTURAL BUTTRESS PILLARS ---
  const pillarBaseGeo = track(new THREE.BoxGeometry(2.2, 0.9, 2.4));
  const pillarShaftGeo = track(new THREE.BoxGeometry(1.55, 12.2, 1.65));
  const pillarFlangeGeo = track(new THREE.BoxGeometry(1.85, 12.2, 0.24));
  const pillarLightGeo = track(new THREE.BoxGeometry(0.09, 9.6, 0.08));
  const pillarWarmGeo = track(new THREE.BoxGeometry(0.11, 2.2, 0.09));
  const pillarRibGeo = track(new THREE.BoxGeometry(1.6, 0.32, 2.45));

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pGroup = new THREE.Group();
    const radius = 18.7;

    const base = new THREE.Mesh(pillarBaseGeo, materials.anodizedDark);
    base.position.set(0, 0.45, 0);
    base.receiveShadow = true;
    pGroup.add(base);

    const shaft = new THREE.Mesh(pillarShaftGeo, materials.titanium);
    shaft.position.set(0, 6.5, 0.25);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pGroup.add(shaft);

    const flangeL = new THREE.Mesh(pillarFlangeGeo, materials.carbonFiber);
    flangeL.position.set(-0.78, 6.5, 0.25);
    flangeL.rotation.y = Math.PI / 2;
    const flangeR = flangeL.clone();
    flangeR.position.x = 0.78;
    pGroup.add(flangeL, flangeR);

    // Horizontal structural collars
    for (const ry of [3.1, 6.1, 9.2]) {
      const rib = new THREE.Mesh(pillarRibGeo, materials.anodizedDark);
      rib.position.set(0, ry, 0.05);
      pGroup.add(rib);
    }

    // Recessed cyan architectural accent strip facing the reactor
    const lightStrip = new THREE.Mesh(pillarLightGeo, materials.emissiveCyan);
    lightStrip.position.set(0, 6.4, -0.62);
    pGroup.add(lightStrip);
    overheadLightStrips.push(lightStrip);

    // Subtle warm tungsten sconce accent near base for cinematic warm/cool contrast
    const warmAccent = new THREE.Mesh(pillarWarmGeo, materials.emissiveWarm);
    warmAccent.position.set(0.55, 1.9, -0.62);
    pGroup.add(warmAccent);

    const warmAccent2 = warmAccent.clone();
    warmAccent2.position.x = -0.55;
    pGroup.add(warmAccent2);

    pGroup.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    pGroup.lookAt(0, 0, 0);
    group.add(pGroup);
  }

  // --- 4. VAULTED CEILING INFRASTRUCTURE, TRUSSES & OVERHEAD EMITTER COLLAR ---
  const ceilingCapGeo = track(new THREE.CylinderGeometry(22.2, 22.2, 0.6, 48));
  const ceilingCap = new THREE.Mesh(ceilingCapGeo, materials.darkRecess);
  ceilingCap.position.y = 13.7;
  group.add(ceilingCap);

  const gantryRingOuterGeo = track(new THREE.TorusGeometry(13.2, 0.36, 12, 64));
  gantryRingOuterGeo.rotateX(Math.PI / 2);
  const gantryOuter = new THREE.Mesh(gantryRingOuterGeo, materials.anodizedDark);
  gantryOuter.position.y = 12.1;
  group.add(gantryOuter);

  const gantryLightRingGeo = track(new THREE.TorusGeometry(12.8, 0.06, 8, 64));
  gantryLightRingGeo.rotateX(Math.PI / 2);
  const gantryLightRing = new THREE.Mesh(gantryLightRingGeo, materials.emissiveWarm);
  gantryLightRing.position.y = 11.75;
  group.add(gantryLightRing);

  // Radial steel ceiling trusses connecting pillars to overhead emitter collar
  const trussGeo = track(new THREE.BoxGeometry(0.65, 0.72, 13.8));
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const tGroup = new THREE.Group();
    const beam = new THREE.Mesh(trussGeo, materials.anodizedDark);
    beam.position.set(0, 12.4, 11.4);
    beam.rotation.x = 0.08;
    tGroup.add(beam);
    tGroup.rotation.y = angle;
    group.add(tGroup);
  }

  // Central suspended emitter collar above the reactor core
  const emitterCollarGeo = track(new THREE.CylinderGeometry(4.4, 3.6, 1.4, 32));
  const emitterCollar = new THREE.Mesh(emitterCollarGeo, materials.titanium);
  emitterCollar.position.y = 11.3;
  group.add(emitterCollar);

  const emitterInnerGeo = track(new THREE.TorusGeometry(3.3, 0.16, 12, 48));
  emitterInnerGeo.rotateX(Math.PI / 2);
  const emitterInner = new THREE.Mesh(emitterInnerGeo, materials.emissiveCyan);
  emitterInner.position.y = 10.6;
  group.add(emitterInner);

  const emitterCoreCapGeo = track(new THREE.CylinderGeometry(2.6, 2.9, 0.6, 32));
  const emitterCoreCap = new THREE.Mesh(emitterCoreCapGeo, materials.carbonFiber);
  emitterCoreCap.position.y = 10.85;
  group.add(emitterCoreCap);

  // --- 5. MECHANICAL VENTILATION FANS (2 recessed ceiling exhaust housings) ---
  const fanFrameGeo = track(new THREE.TorusGeometry(1.7, 0.18, 10, 24));
  const bladeGeo = track(new THREE.BoxGeometry(0.28, 1.5, 0.05));
  for (const side of [-1, 1]) {
    const ventGroup = new THREE.Group();
    ventGroup.position.set(side * 10.5, 13.1, -6.5);
    ventGroup.rotation.x = Math.PI / 2;

    const frame = new THREE.Mesh(fanFrameGeo, materials.titanium);
    ventGroup.add(frame);

    const spinner = new THREE.Group();
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(bladeGeo, materials.anodizedDark);
      const ba = (b / 6) * Math.PI * 2;
      blade.position.set(Math.cos(ba) * 0.72, Math.sin(ba) * 0.72, 0);
      blade.rotation.z = ba + Math.PI / 2;
      blade.rotation.y = 0.25;
      spinner.add(blade);
    }
    ventGroup.add(spinner);
    coolingFans.push(spinner);
    group.add(ventGroup);
  }

  // --- 6. ENERGY DISTRIBUTION CONDUITS (curved tubes from core to pillars) ---
  const conduitMaterial = createConduitFlowMaterial();
  extraMaterials.push(conduitMaterial);
  const conduitCurves: THREE.CatmullRomCurve3[] = [];

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sinA * 3.4, 0.22, cosA * 3.4),
      new THREE.Vector3(sinA * 6.4, 0.18, cosA * 6.4),
      new THREE.Vector3(sinA * 12.2, 0.18, cosA * 12.2),
      new THREE.Vector3(sinA * 17.5, 0.55, cosA * 17.5),
      new THREE.Vector3(sinA * 18.0, 2.2, cosA * 18.0),
    ]);
    conduitCurves.push(curve);

    // Physical rubber/anodized jacket pipe
    const jacketGeo = track(new THREE.TubeGeometry(curve, 24, 0.16, 8, false));
    const jacket = new THREE.Mesh(jacketGeo, materials.industrialRubber);
    group.add(jacket);

    // Glowing energy channel wrapped cleanly slightly above jacket
    const energyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sinA * 3.4, 0.36, cosA * 3.4),
      new THREE.Vector3(sinA * 6.4, 0.32, cosA * 6.4),
      new THREE.Vector3(sinA * 12.2, 0.32, cosA * 12.2),
      new THREE.Vector3(sinA * 17.4, 0.72, cosA * 17.4),
      new THREE.Vector3(sinA * 17.9, 2.3, cosA * 17.9),
    ]);
    const glowGeo = track(new THREE.TubeGeometry(energyCurve, 24, 0.055, 6, false));
    const glowTube = new THREE.Mesh(glowGeo, conduitMaterial);
    group.add(glowTube);
  }

  // --- 7. 4 CLICKABLE HOLOGRAPHIC COMMAND STATIONS ---
  const stationMeta = [
    {
      id: 'station_containment',
      name: 'Containment Console',
      category: 'Diagnostic Station',
      title: 'MAGNETIC CONTAINMENT',
      summary: 'Monitors outer gimbal harmonics, pylon damping tension, and plasma boundary equilibrium.',
      specs: [
        { label: 'Subsystem', value: 'Magnetic Field Array' },
        { label: 'Material', value: 'Anodized Aluminum & Glass' },
        { label: 'Mount', value: 'Sector North-East' },
      ],
      angle: Math.PI * 0.25,
    },
    {
      id: 'station_neural',
      name: 'Neural Interface Console',
      category: 'Intelligence Station',
      title: 'NEURAL ROUTING',
      summary: 'Displays active processing state and audio-frequency waveforms synchronized to live speech output.',
      specs: [
        { label: 'Subsystem', value: 'Gemini Core Interface' },
        { label: 'Output', value: 'Real-Time FFT Waveform' },
        { label: 'Mount', value: 'Sector North-West' },
      ],
      angle: -Math.PI * 0.25,
    },
    {
      id: 'station_power',
      name: 'Power Distribution Console',
      category: 'Energy Station',
      title: 'POWER DISTRIBUTION',
      summary: 'Routes arc-core energy through eight subterranean conduit manifolds into perimeter pillars.',
      specs: [
        { label: 'Subsystem', value: '8-Channel Conduit Bus' },
        { label: 'Insulation', value: 'Ceramic / Carbon Sleeve' },
        { label: 'Mount', value: 'Sector South-East' },
      ],
      angle: Math.PI * 0.75,
    },
    {
      id: 'station_thermal',
      name: 'Thermal Management Console',
      category: 'Cooling Station',
      title: 'THERMAL COOLING',
      summary: 'Coordinates overhead vault ventilation turbines and closed-loop core radiator fins.',
      specs: [
        { label: 'Subsystem', value: 'Dual Turbine Exhaust' },
        { label: 'Mount', value: 'Sector South-West' },
      ],
      angle: -Math.PI * 0.75,
    },
  ];

  const pedBaseGeo = track(new THREE.BoxGeometry(2.8, 0.95, 1.05));
  const pedTopGeo = track(new THREE.BoxGeometry(2.95, 0.14, 1.25));
  const bezelGeo = track(new THREE.BoxGeometry(2.9, 1.85, 0.14));
  const screenGeo = track(new THREE.PlaneGeometry(2.68, 1.62));
  const mastGeo = track(new THREE.BoxGeometry(0.18, 1.35, 0.18));

  stationMeta.forEach((meta, idx) => {
    const sGroup = new THREE.Group();
    const radius = 10.6;
    const sx = Math.sin(meta.angle) * radius;
    const sz = Math.cos(meta.angle) * radius;

    const pedBase = new THREE.Mesh(pedBaseGeo, materials.anodizedDark);
    pedBase.position.set(0, 0.475, 0);
    pedBase.castShadow = true;
    pedBase.receiveShadow = true;
    sGroup.add(pedBase);

    const pedTop = new THREE.Mesh(pedTopGeo, materials.titanium);
    pedTop.position.set(0, 0.98, 0);
    pedTop.rotation.x = 0.18;
    sGroup.add(pedTop);

    const mastL = new THREE.Mesh(mastGeo, materials.titanium);
    mastL.position.set(-0.95, 1.62, 0.3);
    const mastR = mastL.clone();
    mastR.position.x = 0.95;
    sGroup.add(mastL, mastR);

    const bezel = new THREE.Mesh(bezelGeo, materials.carbonFiber);
    bezel.position.set(0, 2.38, 0.38);
    bezel.rotation.x = -0.1;
    bezel.castShadow = true;
    sGroup.add(bezel);

    const dynScreen = createDynamicDisplayScreen(idx, maxAnisotropy);
    screens.push(dynScreen);

    const screenMat = new THREE.MeshBasicMaterial({
      map: dynScreen.texture,
      transparent: true,
      opacity: 0.98,
    });
    extraMaterials.push(screenMat);

    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 2.38, 0.29);
    screenMesh.rotation.x = -0.1;
    screenMesh.rotation.y = Math.PI;
    screenMesh.userData.inspectId = meta.id;
    sGroup.add(screenMesh);

    // Click proxy front face too
    const backScreen = new THREE.Mesh(screenGeo, screenMat);
    backScreen.position.set(0, 2.38, 0.46);
    backScreen.rotation.x = -0.1;
    backScreen.userData.inspectId = meta.id;
    sGroup.add(backScreen);

    sGroup.position.set(sx, 0, sz);
    sGroup.lookAt(0, 0, 0);
    // Gently turn rear stations toward the front overview camera for readability
    if (meta.angle > Math.PI * 0.5) sGroup.rotation.y -= 0.26;
    if (meta.angle < -Math.PI * 0.5) sGroup.rotation.y += 0.26;
    group.add(sGroup);

    interactables.push(screenMesh, backScreen);
    const camDist = 6.2;
    inspectionMap.set(meta.id, {
      id: meta.id,
      name: meta.name,
      category: meta.category,
      summary: meta.summary,
      specs: meta.specs,
      cameraTarget: [sx, 2.0, sz],
      cameraPosition: [
        Math.sin(meta.angle) * camDist,
        3.1,
        Math.cos(meta.angle) * camDist,
      ],
    });
  });

  // --- 8. MECHANICAL BLAST ACCESS DOOR (set flush inside wall jambs) ---
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0, 0, -20.8);

  const jambGeo = track(new THREE.BoxGeometry(1.1, 5.2, 1.3));
  const jambL = new THREE.Mesh(jambGeo, materials.titanium);
  jambL.position.set(-3.1, 2.6, 0);
  const jambR = jambL.clone();
  jambR.position.x = 3.1;
  doorGroup.add(jambL, jambR);

  const lintelGeo = track(new THREE.BoxGeometry(7.3, 1.1, 1.35));
  const lintel = new THREE.Mesh(lintelGeo, materials.anodizedDark);
  lintel.position.set(0, 5.4, 0);
  doorGroup.add(lintel);

  const doorLeafGeo = track(new THREE.BoxGeometry(2.55, 4.75, 0.42));
  const leafL = new THREE.Mesh(doorLeafGeo, materials.carbonFiber);
  leafL.position.set(-1.3, 2.38, -0.15);
  leafL.userData.inspectId = 'blast_door';
  const leafR = new THREE.Mesh(doorLeafGeo, materials.carbonFiber);
  leafR.position.set(1.3, 2.38, -0.15);
  leafR.userData.inspectId = 'blast_door';
  doorGroup.add(leafL, leafR);

  const doorStripGeo = track(new THREE.BoxGeometry(5.2, 0.14, 0.12));
  const doorStrip = new THREE.Mesh(doorStripGeo, materials.emissiveWarm);
  doorStrip.position.set(0, 4.95, 0.62);
  doorGroup.add(doorStrip);

  const doorSeamGeo = track(new THREE.BoxGeometry(0.12, 4.75, 0.46));
  const doorSeam = new THREE.Mesh(doorSeamGeo, materials.hazardAccent);
  doorSeam.position.set(0, 2.38, -0.14);
  doorGroup.add(doorSeam);

  group.add(doorGroup);
  interactables.push(leafL, leafR);
  inspectionMap.set('blast_door', {
    id: 'blast_door',
    name: 'Primary Vault Airlock',
    category: 'Perimeter Security',
    summary: 'Reinforced dual-leaf hydraulic blast door isolating the underground reactor chamber.',
    specs: [
      { label: 'Structure', value: 'Composite Titanium / Carbon' },
      { label: 'Location', value: 'North Bulkhead' },
      { label: 'Status', value: 'Sealed' },
    ],
    cameraTarget: [0, 2.8, -19.5],
    cameraPosition: [2.8, 3.6, -12.5],
  });

  // --- 9. PERIMETER EQUIPMENT COOLING RACKS ---
  const rackBodyGeo = track(new THREE.BoxGeometry(2.1, 3.6, 1.15));
  const rackVentGeo = track(new THREE.BoxGeometry(1.75, 0.12, 0.06));
  const rackAngles = [Math.PI * 0.5, -Math.PI * 0.5, Math.PI * 0.86, -Math.PI * 0.86];
  for (const angle of rackAngles) {
    const rGroup = new THREE.Group();
    const body = new THREE.Mesh(rackBodyGeo, materials.anodizedDark);
    body.position.set(0, 1.8, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    rGroup.add(body);

    for (let v = 0; v < 6; v++) {
      const vent = new THREE.Mesh(rackVentGeo, v === 5 ? materials.emissiveStatus : materials.titanium);
      vent.position.set(0, 0.7 + v * 0.48, -0.59);
      rGroup.add(vent);
    }

    rGroup.position.set(Math.sin(angle) * 18.6, 0, Math.cos(angle) * 18.6);
    rGroup.lookAt(0, 0, 0);
    group.add(rGroup);
  }

  return {
    group,
    interactables,
    conduitMaterial,
    conduitCurves,
    screens,
    inspectionMap,
    overheadLightStrips,
    coolingFans,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      screens.forEach((s) => s.dispose());
    },
  };
}
