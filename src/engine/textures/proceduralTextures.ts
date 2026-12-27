import * as THREE from 'three';

export interface TextureBundle {
  brushedMetalMap: THREE.CanvasTexture;
  brushedMetalRoughness: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  floorDeckMap: THREE.CanvasTexture;
  floorDeckRoughness: THREE.CanvasTexture;
  floorDeckBump: THREE.CanvasTexture;
  wallPanelMap: THREE.CanvasTexture;
  wallPanelBump: THREE.CanvasTexture;
  carbonWeaveMap: THREE.CanvasTexture;
  carbonWeaveBump: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  particleGlowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number, size = 512): TextureBundle {
  const created: THREE.Texture[] = [];

  // 1. Brushed titanium albedo + roughness + bump
  const [bmC, bmCtx] = makeCanvas(size);
  const [bmRC, bmRCtx] = makeCanvas(size);
  const [bmBC, bmBCtx] = makeCanvas(size);

  bmCtx.fillStyle = '#73808e';
  bmCtx.fillRect(0, 0, size, size);
  bmRCtx.fillStyle = '#525252';
  bmRCtx.fillRect(0, 0, size, size);
  bmBCtx.fillStyle = '#808080';
  bmBCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const streak = (Math.sin(y * 0.73) * 0.5 + Math.cos(y * 2.13) * 0.5) * 14 + (Math.random() - 0.5) * 18;
    const base = Math.max(85, Math.min(148, 118 + streak));
    bmCtx.fillStyle = `rgb(${Math.round(base * 0.92)},${Math.round(base * 0.97)},${Math.round(base * 1.04)})`;
    bmCtx.fillRect(0, y, size, 1);

    const r = Math.max(46, Math.min(125, 80 + streak * 1.4));
    bmRCtx.fillStyle = `rgb(${Math.round(r)},${Math.round(r)},${Math.round(r)})`;
    bmRCtx.fillRect(0, y, size, 1);

    const b = Math.max(96, Math.min(168, 128 + streak * 1.6));
    bmBCtx.fillStyle = `rgb(${Math.round(b)},${Math.round(b)},${Math.round(b)})`;
    bmBCtx.fillRect(0, y, size, 1);
  }

  // Subtle brushed micro-variation only (seamless, no visible tile border seam)
  for (let i = 0; i < size * 2; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    bmCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    bmCtx.fillRect(x, y, 22, 1);
  }

  const brushedMetalMap = configureTexture(new THREE.CanvasTexture(bmC), maxAnisotropy, true, 2, 2);
  const brushedMetalRoughness = configureTexture(new THREE.CanvasTexture(bmRC), maxAnisotropy, false, 2, 2);
  const brushedMetalBump = configureTexture(new THREE.CanvasTexture(bmBC), maxAnisotropy, false, 2, 2);

  // 2. Industrial floor deck (machined hexagonal plate grid + drainage seams)
  const [flC, flCtx] = makeCanvas(size);
  const [flRC, flRCtx] = makeCanvas(size);
  const [flBC, flBCtx] = makeCanvas(size);

  flCtx.fillStyle = '#0e141c';
  flCtx.fillRect(0, 0, size, size);
  flRCtx.fillStyle = '#5a5a5a';
  flRCtx.fillRect(0, 0, size, size);
  flBCtx.fillStyle = '#808080';
  flBCtx.fillRect(0, 0, size, size);

  const step = size / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const px = gx * step;
      const py = gy * step;
      const shade = 16 + ((gx * 3 + gy * 7) % 5) * 2;
      flCtx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 13})`;
      flCtx.fillRect(px + 3, py + 3, step - 6, step - 6);

      // Subtle glossy tread inside plate
      const rShade = 52 + ((gx + gy * 2) % 3) * 16;
      flRCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      flRCtx.fillRect(px + 6, py + 6, step - 12, step - 12);

      // Raised bevel frame in bump
      flBCtx.strokeStyle = '#303030';
      flBCtx.lineWidth = 4;
      flBCtx.strokeRect(px + 2, py + 2, step - 4, step - 4);
      flBCtx.fillStyle = '#a8a8a8';
      flBCtx.fillRect(px + 10, py + 10, step - 20, step - 20);

      // Corner bolts
      const boltOffsets = [
        [14, 14],
        [step - 14, 14],
        [14, step - 14],
        [step - 14, step - 14],
      ];
      for (const [bx, by] of boltOffsets) {
        flCtx.fillStyle = '#42505f';
        flCtx.beginPath();
        flCtx.arc(px + bx, py + by, 2.5, 0, Math.PI * 2);
        flCtx.fill();
        flBCtx.fillStyle = '#e0e0e0';
        flBCtx.beginPath();
        flBCtx.arc(px + bx, py + by, 3, 0, Math.PI * 2);
        flBCtx.fill();
      }
    }
  }

  // Micro noise for realism
  for (let i = 0; i < size * 4; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    flCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    flCtx.fillRect(x, y, 2, 2);
  }

  // Fine technical seam lines
  flCtx.strokeStyle = '#0d131a';
  flCtx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    flCtx.beginPath();
    flCtx.moveTo(p, 0);
    flCtx.lineTo(p, size);
    flCtx.stroke();
    flCtx.beginPath();
    flCtx.moveTo(0, p);
    flCtx.lineTo(size, p);
    flCtx.stroke();
  }

  const floorDeckMap = configureTexture(new THREE.CanvasTexture(flC), maxAnisotropy, true, 10, 10);
  const floorDeckRoughness = configureTexture(new THREE.CanvasTexture(flRC), maxAnisotropy, false, 10, 10);
  const floorDeckBump = configureTexture(new THREE.CanvasTexture(flBC), maxAnisotropy, false, 10, 10);

  // 3. Architectural metallic wall cladding
  const [wlC, wlCtx] = makeCanvas(size);
  const [wlBC, wlBCtx] = makeCanvas(size);
  wlCtx.fillStyle = '#10161e';
  wlCtx.fillRect(0, 0, size, size);
  wlBCtx.fillStyle = '#808080';
  wlBCtx.fillRect(0, 0, size, size);

  const ribW = size / 8;
  for (let i = 0; i < 8; i++) {
    const x = i * ribW;
    const tone = i % 2 === 0 ? 18 : 24;
    wlCtx.fillStyle = `rgb(${tone}, ${tone + 6}, ${tone + 14})`;
    wlCtx.fillRect(x + 4, 12, ribW - 8, size - 24);
    wlBCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#707070';
    wlBCtx.fillRect(x + 4, 12, ribW - 8, size - 24);
  }
  // Horizontal reinforcement channels
  for (const ry of [size * 0.25, size * 0.75]) {
    wlCtx.fillStyle = '#111720';
    wlCtx.fillRect(0, ry - 6, size, 12);
    wlBCtx.fillStyle = '#282828';
    wlBCtx.fillRect(0, ry - 6, size, 12);
  }

  const wallPanelMap = configureTexture(new THREE.CanvasTexture(wlC), maxAnisotropy, true, 4, 1);
  const wallPanelBump = configureTexture(new THREE.CanvasTexture(wlBC), maxAnisotropy, false, 4, 1);

  // 4. Carbon fiber weave
  const cfSize = 128;
  const [cfC, cfCtx] = makeCanvas(cfSize);
  const [cfBC, cfBCtx] = makeCanvas(cfSize);
  cfCtx.fillStyle = '#14181e';
  cfCtx.fillRect(0, 0, cfSize, cfSize);
  cfBCtx.fillStyle = '#606060';
  cfBCtx.fillRect(0, 0, cfSize, cfSize);
  const cell = 16;
  for (let y = 0; y < cfSize; y += cell) {
    for (let x = 0; x < cfSize; x += cell) {
      const alt = ((x + y) / cell) % 2 === 0;
      const grad = alt
        ? cfCtx.createLinearGradient(x, y, x + cell, y)
        : cfCtx.createLinearGradient(x, y, x, y + cell);
      grad.addColorStop(0, '#10141a');
      grad.addColorStop(0.5, '#2b333f');
      grad.addColorStop(1, '#10141a');
      cfCtx.fillStyle = grad;
      cfCtx.fillRect(x, y, cell, cell);
      cfBCtx.fillStyle = alt ? '#b8b8b8' : '#707070';
      cfBCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const carbonWeaveMap = configureTexture(new THREE.CanvasTexture(cfC), maxAnisotropy, true, 6, 6);
  const carbonWeaveBump = configureTexture(new THREE.CanvasTexture(cfBC), maxAnisotropy, false, 6, 6);

  // 5. Soft radial contact shadow disc
  const [csC, csCtx] = makeCanvas(256);
  const csGrad = csCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  csGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.38)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(csC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 6. Soft particle glow sprite
  const [pgC, pgCtx] = makeCanvas(128);
  const pgGrad = pgCtx.createRadialGradient(64, 64, 0, 64, 64, 62);
  pgGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  pgGrad.addColorStop(0.28, 'rgba(210, 245, 255, 0.72)');
  pgGrad.addColorStop(0.65, 'rgba(60, 190, 255, 0.2)');
  pgGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  pgCtx.fillStyle = pgGrad;
  pgCtx.fillRect(0, 0, 128, 128);
  const particleGlowMap = new THREE.CanvasTexture(pgC);
  particleGlowMap.colorSpace = THREE.SRGBColorSpace;
  particleGlowMap.needsUpdate = true;

  created.push(
    brushedMetalMap,
    brushedMetalRoughness,
    brushedMetalBump,
    floorDeckMap,
    floorDeckRoughness,
    floorDeckBump,
    wallPanelMap,
    wallPanelBump,
    carbonWeaveMap,
    carbonWeaveBump,
    contactShadowMap,
    particleGlowMap,
  );

  return {
    brushedMetalMap,
    brushedMetalRoughness,
    brushedMetalBump,
    floorDeckMap,
    floorDeckRoughness,
    floorDeckBump,
    wallPanelMap,
    wallPanelBump,
    carbonWeaveMap,
    carbonWeaveBump,
    contactShadowMap,
    particleGlowMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

export interface DynamicDisplayScreen {
  texture: THREE.CanvasTexture;
  update: (
    title: string,
    statusLabel: string,
    accentHex: string,
    powerFactor: number,
    audioRms: number,
    time: number,
    bars: number[],
  ) => void;
  dispose: () => void;
}

export function createDynamicDisplayScreen(
  stationIndex: number,
  maxAnisotropy: number,
): DynamicDisplayScreen {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);

  const headings = [
    'MAGNETIC CONTAINMENT',
    'NEURAL ROUTING',
    'POWER DISTRIBUTION',
    'THERMAL COOLING',
  ];

  const update = (
    title: string,
    statusLabel: string,
    accentHex: string,
    powerFactor: number,
    audioRms: number,
    time: number,
    bars: number[],
  ) => {
    ctx.fillStyle = '#060c14';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle hairline grid
    ctx.strokeStyle = 'rgba(130, 180, 220, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 32; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 32; y < 320; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Top rule
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.25 + powerFactor * 0.75;
    ctx.fillRect(24, 22, 464, 2);
    ctx.globalAlpha = 1;

    ctx.font = '600 18px "Oxanium", system-ui, sans-serif';
    ctx.fillStyle = '#dce8f4';
    ctx.fillText(title || headings[stationIndex % headings.length], 24, 52);

    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillStyle = accentHex;
    ctx.textAlign = 'right';
    ctx.fillText(statusLabel.toUpperCase(), 488, 52);
    ctx.textAlign = 'left';

    // Station-specific clean geometric schematic (no fake numeric spam)
    if (stationIndex % 2 === 0) {
      // Polar containment ring vector plot
      const cx = 148;
      const cy = 188;
      ctx.strokeStyle = 'rgba(160, 210, 240, 0.22)';
      ctx.lineWidth = 1.5;
      for (const r of [36, 62, 86]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.35 + powerFactor * 0.65;
      const sweep = time * (0.4 + powerFactor * 1.4);
      ctx.beginPath();
      ctx.arc(cx, cy, 62 + audioRms * 14, sweep, sweep + Math.PI * 1.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 36 + audioRms * 10, -sweep * 1.3, -sweep * 1.3 + Math.PI * 1.4);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Spectrum bar array on right
      const barBaseX = 278;
      const barCount = 14;
      for (let i = 0; i < barCount; i++) {
        const b = bars[i] ?? (0.15 + 0.35 * Math.abs(Math.sin(time * 2.1 + i * 0.6)));
        const h = Math.max(8, (b * 0.85 + audioRms * 0.9) * powerFactor * 135);
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.3 + powerFactor * 0.65;
        ctx.fillRect(barBaseX + i * 15, 256 - h, 10, h);
      }
      ctx.globalAlpha = 1;
    } else {
      // Waveform harmonic trace
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.35 + powerFactor * 0.65;
      ctx.beginPath();
      for (let x = 24; x <= 488; x += 4) {
        const t = (x - 24) / 464;
        const env = Math.sin(t * Math.PI);
        const amp = (14 + audioRms * 70) * powerFactor * env;
        const y = 186 + Math.sin(t * 16 + time * 4.5) * amp + Math.cos(t * 7 - time * 2.7) * (amp * 0.45);
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Horizontal structural power bar
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(24, 268, 464, 10);
      ctx.fillStyle = accentHex;
      ctx.fillRect(24, 268, Math.max(4, 464 * powerFactor), 10);
    }

    texture.needsUpdate = true;
  };

  return {
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}
