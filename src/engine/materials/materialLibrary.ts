import * as THREE from 'three';
import type { TextureBundle } from '../textures/proceduralTextures';

export interface MaterialLibrary {
  titanium: THREE.MeshPhysicalMaterial;
  anodizedDark: THREE.MeshStandardMaterial;
  carbonFiber: THREE.MeshStandardMaterial;
  floorDeck: THREE.MeshStandardMaterial;
  wallCladding: THREE.MeshStandardMaterial;
  ceramicInsulator: THREE.MeshStandardMaterial;
  industrialRubber: THREE.MeshStandardMaterial;
  copperCoil: THREE.MeshStandardMaterial;
  hazardAccent: THREE.MeshStandardMaterial;
  containmentGlass: THREE.MeshPhysicalMaterial;
  balconyGlass: THREE.MeshPhysicalMaterial;
  emissiveCyan: THREE.MeshStandardMaterial;
  emissiveWarm: THREE.MeshStandardMaterial;
  emissiveStatus: THREE.MeshStandardMaterial;
  darkRecess: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: TextureBundle,
  isSoftwareGl: boolean,
  transmissionEnabled: boolean,
): MaterialLibrary {
  const useTransmission = transmissionEnabled && !isSoftwareGl;

  const titanium = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.brushedMetalMap,
    roughnessMap: textures.brushedMetalRoughness,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.015,
    metalness: 0.9,
    roughness: 0.28,
    anisotropy: isSoftwareGl ? 0 : 0.65,
    envMapIntensity: 1.15,
  });

  const anodizedDark = new THREE.MeshStandardMaterial({
    color: 0x1c2530,
    roughnessMap: textures.brushedMetalRoughness,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.01,
    metalness: 0.82,
    roughness: 0.44,
    envMapIntensity: 0.9,
  });

  const carbonFiber = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.carbonWeaveMap,
    bumpMap: textures.carbonWeaveBump,
    bumpScale: 0.018,
    metalness: 0.42,
    roughness: 0.36,
    envMapIntensity: 0.85,
  });

  const floorDeck = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorDeckMap,
    roughnessMap: textures.floorDeckRoughness,
    bumpMap: textures.floorDeckBump,
    bumpScale: 0.025,
    metalness: 0.58,
    roughness: 0.54,
    envMapIntensity: 0.78,
  });

  const wallCladding = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.wallPanelMap,
    bumpMap: textures.wallPanelBump,
    bumpScale: 0.03,
    metalness: 0.62,
    roughness: 0.58,
    envMapIntensity: 0.68,
  });

  const ceramicInsulator = new THREE.MeshStandardMaterial({
    color: 0xbac6d2,
    metalness: 0.08,
    roughness: 0.78,
  });

  const industrialRubber = new THREE.MeshStandardMaterial({
    color: 0x12161c,
    metalness: 0.05,
    roughness: 0.88,
  });

  const copperCoil = new THREE.MeshStandardMaterial({
    color: 0xb87644,
    metalness: 0.92,
    roughness: 0.3,
    envMapIntensity: 1.15,
  });

  const hazardAccent = new THREE.MeshStandardMaterial({
    color: 0xd98a2b,
    metalness: 0.35,
    roughness: 0.52,
  });

  const containmentGlass = new THREE.MeshPhysicalMaterial({
    color: 0xc2ebff,
    metalness: 0.05,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.52,
    thickness: useTransmission ? 0.55 : 0,
    transmission: useTransmission ? 0.86 : 0,
    transparent: true,
    opacity: useTransmission ? 1.0 : 0.22,
    depthWrite: false,
    envMapIntensity: 1.25,
  });

  const balconyGlass = new THREE.MeshPhysicalMaterial({
    color: 0x9ec4dc,
    metalness: 0.1,
    roughness: 0.14,
    clearcoat: 0.8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const emissiveCyan = new THREE.MeshStandardMaterial({
    color: 0x2084a8,
    emissive: new THREE.Color(0x38d2ff),
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.2,
  });

  const emissiveWarm = new THREE.MeshStandardMaterial({
    color: 0x8a5b28,
    emissive: new THREE.Color(0xf5a64a),
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.1,
  });

  const emissiveStatus = new THREE.MeshStandardMaterial({
    color: 0x1a566e,
    emissive: new THREE.Color(0x38d2ff),
    emissiveIntensity: 0.8,
    roughness: 0.25,
    metalness: 0.1,
  });

  const darkRecess = new THREE.MeshStandardMaterial({
    color: 0x0b1017,
    metalness: 0.4,
    roughness: 0.82,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const all: THREE.Material[] = [
    titanium,
    anodizedDark,
    carbonFiber,
    floorDeck,
    wallCladding,
    ceramicInsulator,
    industrialRubber,
    copperCoil,
    hazardAccent,
    containmentGlass,
    balconyGlass,
    emissiveCyan,
    emissiveWarm,
    emissiveStatus,
    darkRecess,
    contactShadow,
  ];

  return {
    titanium,
    anodizedDark,
    carbonFiber,
    floorDeck,
    wallCladding,
    ceramicInsulator,
    industrialRubber,
    copperCoil,
    hazardAccent,
    containmentGlass,
    balconyGlass,
    emissiveCyan,
    emissiveWarm,
    emissiveStatus,
    darkRecess,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
