import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = createCanvas(w, h);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextures {
  pinkFacade: THREE.CanvasTexture;
  pinkNormal: THREE.CanvasTexture;
  fortStone: THREE.CanvasTexture;
  fortNormal: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  desertSand: THREE.CanvasTexture;
  sandNormal: THREE.CanvasTexture;
  plazaTile: THREE.CanvasTexture;
  plazaNormal: THREE.CanvasTexture;
  bandhaniStripe: THREE.CanvasTexture;
  patrikaFresco: THREE.CanvasTexture;
  jaipurWelcomeSign: THREE.CanvasTexture;
  patrikaSign: THREE.CanvasTexture;
  shopSigns: THREE.CanvasTexture[];
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Pink City Terracotta Facade + Normal Map
  const [pinkCanvas, pCtx] = createCanvas(512, 512);
  const [pinkH, phCtx] = createCanvas(512, 512);
  pCtx.fillStyle = '#d47464';
  pCtx.fillRect(0, 0, 512, 512);
  phCtx.fillStyle = '#c8c8c8';
  phCtx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 24; row++) {
    const y = row * 21.33;
    pCtx.strokeStyle = 'rgba(120, 48, 36, 0.16)';
    pCtx.lineWidth = 1.5;
    pCtx.beginPath();
    pCtx.moveTo(0, y);
    pCtx.lineTo(512, y);
    pCtx.stroke();

    phCtx.strokeStyle = '#909090';
    phCtx.lineWidth = 2;
    phCtx.beginPath();
    phCtx.moveTo(0, y);
    phCtx.lineTo(512, y);
    phCtx.stroke();
  }

  for (let i = 0; i < 950; i++) {
    const rx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * 512;
    const ry = Math.abs((Math.sin(i * 78.233) * 19341.123) % 1) * 512;
    pCtx.fillStyle = i % 2 === 0 ? 'rgba(165, 72, 56, 0.14)' : 'rgba(246, 185, 165, 0.12)';
    pCtx.fillRect(rx, ry, 14, 7);
    phCtx.fillStyle = i % 2 === 0 ? 'rgba(180,180,180,0.2)' : 'rgba(220,220,220,0.2)';
    phCtx.fillRect(rx, ry, 12, 6);
  }

  pCtx.fillStyle = '#f6ebe0';
  pCtx.fillRect(0, 0, 512, 16);
  pCtx.fillRect(0, 246, 512, 14);
  pCtx.fillRect(0, 496, 512, 16);
  phCtx.fillStyle = '#efefef';
  phCtx.fillRect(0, 0, 512, 16);
  phCtx.fillRect(0, 246, 512, 14);
  phCtx.fillRect(0, 496, 512, 16);

  pCtx.fillStyle = '#b94e3f';
  for (let x = 8; x < 512; x += 24) {
    pCtx.beginPath();
    pCtx.moveTo(x, 2);
    pCtx.lineTo(x + 8, 8);
    pCtx.lineTo(x, 14);
    pCtx.lineTo(x - 8, 8);
    pCtx.closePath();
    pCtx.fill();
  }

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = 85 + col * 170;
      const topY = 48 + row * 246;
      pCtx.fillStyle = '#f6ebe0';
      pCtx.fillRect(cx - 46, topY + 26, 92, 142);
      pCtx.beginPath();
      pCtx.arc(cx, topY + 28, 46, Math.PI, 0);
      pCtx.fill();

      phCtx.fillStyle = '#ffffff';
      phCtx.fillRect(cx - 46, topY + 26, 92, 142);
      phCtx.beginPath();
      phCtx.arc(cx, topY + 28, 46, Math.PI, 0);
      phCtx.fill();

      const winGrad = pCtx.createLinearGradient(cx, topY, cx, topY + 160);
      winGrad.addColorStop(0, '#271210');
      winGrad.addColorStop(1, '#542a22');
      pCtx.fillStyle = winGrad;
      pCtx.fillRect(cx - 34, topY + 34, 68, 126);
      pCtx.beginPath();
      pCtx.arc(cx, topY + 36, 34, Math.PI, 0);
      pCtx.fill();

      phCtx.fillStyle = '#303030';
      phCtx.fillRect(cx - 34, topY + 34, 68, 126);
      phCtx.beginPath();
      phCtx.arc(cx, topY + 36, 34, Math.PI, 0);
      phCtx.fill();

      pCtx.strokeStyle = '#df9a86';
      pCtx.lineWidth = 3;
      phCtx.strokeStyle = '#b0b0b0';
      phCtx.lineWidth = 3;
      for (let gx = cx - 22; gx <= cx + 22; gx += 15) {
        pCtx.beginPath();
        pCtx.moveTo(gx, topY + 12);
        pCtx.lineTo(gx, topY + 160);
        pCtx.stroke();
        phCtx.beginPath();
        phCtx.moveTo(gx, topY + 12);
        phCtx.lineTo(gx, topY + 160);
        phCtx.stroke();
      }
      for (let gy = topY + 42; gy <= topY + 145; gy += 24) {
        pCtx.beginPath();
        pCtx.moveTo(cx - 34, gy);
        pCtx.lineTo(cx + 34, gy);
        pCtx.stroke();
        phCtx.beginPath();
        phCtx.moveTo(cx - 34, gy);
        phCtx.lineTo(cx + 34, gy);
        phCtx.stroke();
      }
    }
  }
  const pinkFacade = finalizeColorTexture(pinkCanvas, 2, 1, maxAnisotropy);
  const pinkNormal = heightCanvasToNormalTexture(pinkH, 2.2, 2, 1, maxAnisotropy);

  // 2. Fort Sandstone Masonry
  const [fortCanvas, fCtx] = createCanvas(512, 512);
  const [fortH, fhCtx] = createCanvas(512, 512);
  fCtx.fillStyle = '#c4935e';
  fCtx.fillRect(0, 0, 512, 512);
  fhCtx.fillStyle = '#555555';
  fhCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 12; row++) {
    const y = row * 42.6;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 7; col++) {
      const x = col * 84 + offset;
      const tone = ((row * 7 + col * 13) % 5) - 2;
      fCtx.fillStyle = `rgb(${196 + tone * 7}, ${148 + tone * 6}, ${94 + tone * 5})`;
      fCtx.fillRect(x + 2, y + 2, 80, 38);
      fCtx.strokeStyle = 'rgba(72, 46, 22, 0.36)';
      fCtx.lineWidth = 2;
      fCtx.strokeRect(x + 1, y + 1, 82, 40);

      fhCtx.fillStyle = `rgb(${195 + tone * 14}, ${195 + tone * 14}, ${195 + tone * 14})`;
      fhCtx.fillRect(x + 3, y + 3, 78, 36);
    }
  }
  const fortStone = finalizeColorTexture(fortCanvas, 3, 2, maxAnisotropy);
  const fortNormal = heightCanvasToNormalTexture(fortH, 2.6, 3, 2, maxAnisotropy);

  // 3. Asphalt Road
  const [roadCanvas, rCtx] = createCanvas(256, 256);
  const [roadH, rhCtx] = createCanvas(256, 256);
  rCtx.fillStyle = '#2d2b2a';
  rCtx.fillRect(0, 0, 256, 256);
  rhCtx.fillStyle = '#808080';
  rhCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const rx = Math.abs((Math.sin(i * 91.3) * 18273.1) % 1) * 256;
    const ry = Math.abs((Math.sin(i * 41.7) * 29173.4) % 1) * 256;
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    rCtx.fillRect(rx, ry, 2, 2);
    rhCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    rhCtx.fillRect(rx, ry, 2, 2);
  }
  rCtx.fillStyle = 'rgba(18, 16, 15, 0.25)';
  rCtx.fillRect(62, 0, 22, 256);
  rCtx.fillRect(172, 0, 22, 256);
  const gradL = rCtx.createLinearGradient(0, 0, 26, 0);
  gradL.addColorStop(0, 'rgba(216, 169, 114, 0.72)');
  gradL.addColorStop(1, 'rgba(216, 169, 114, 0)');
  rCtx.fillStyle = gradL;
  rCtx.fillRect(0, 0, 26, 256);
  const gradR = rCtx.createLinearGradient(256, 0, 230, 0);
  gradR.addColorStop(0, 'rgba(216, 169, 114, 0.72)');
  gradR.addColorStop(1, 'rgba(216, 169, 114, 0)');
  rCtx.fillStyle = gradR;
  rCtx.fillRect(230, 0, 26, 256);
  rCtx.fillStyle = 'rgba(245, 240, 230, 0.55)';
  rCtx.fillRect(22, 0, 3, 256);
  rCtx.fillRect(231, 0, 3, 256);
  rCtx.fillStyle = '#eab308';
  for (let y = 10; y < 256; y += 64) {
    rCtx.fillRect(124, y, 8, 34);
  }
  const asphalt = finalizeColorTexture(roadCanvas, 1, 16, maxAnisotropy);
  const asphaltNormal = heightCanvasToNormalTexture(roadH, 1.4, 1, 16, maxAnisotropy);

  // 4. Desert Sand
  const [sandCanvas, sCtx] = createCanvas(512, 512);
  const [sandH, shCtx] = createCanvas(512, 512);
  sCtx.fillStyle = '#d7a265';
  sCtx.fillRect(0, 0, 512, 512);
  shCtx.fillStyle = '#808080';
  shCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 14) {
    sCtx.strokeStyle = y % 28 === 0 ? 'rgba(255, 224, 178, 0.25)' : 'rgba(148, 96, 46, 0.18)';
    sCtx.lineWidth = 4;
    shCtx.strokeStyle = y % 28 === 0 ? '#b8b8b8' : '#525252';
    shCtx.lineWidth = 5;
    sCtx.beginPath();
    shCtx.beginPath();
    for (let x = 0; x <= 512; x += 24) {
      const wave = Math.sin((x / 512) * Math.PI * 4 + y * 0.05) * 4;
      if (x === 0) {
        sCtx.moveTo(x, y + wave);
        shCtx.moveTo(x, y + wave);
      } else {
        sCtx.lineTo(x, y + wave);
        shCtx.lineTo(x, y + wave);
      }
    }
    sCtx.stroke();
    shCtx.stroke();
  }
  const desertSand = finalizeColorTexture(sandCanvas, 32, 32, maxAnisotropy);
  const sandNormal = heightCanvasToNormalTexture(sandH, 1.8, 32, 32, maxAnisotropy);

  // 5. Chowk Plaza Tiles
  const [plazaCanvas, plCtx] = createCanvas(256, 256);
  const [plazaH, plhCtx] = createCanvas(256, 256);
  plCtx.fillStyle = '#cc9b75';
  plCtx.fillRect(0, 0, 256, 256);
  plhCtx.fillStyle = '#5a5a5a';
  plhCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      plCtx.fillStyle = (x + y) % 128 === 0 ? '#d8aa86' : '#c28f68';
      plCtx.fillRect(x + 2, y + 2, 60, 60);
      plhCtx.fillStyle = (x + y) % 128 === 0 ? '#d2d2d2' : '#bebebe';
      plhCtx.fillRect(x + 3, y + 3, 58, 58);
    }
  }
  const plazaTile = finalizeColorTexture(plazaCanvas, 14, 14, maxAnisotropy);
  const plazaNormal = heightCanvasToNormalTexture(plazaH, 2.0, 14, 14, maxAnisotropy);

  // 6. Bandhani Canopy
  const [bandCanvas, bCtx] = createCanvas(256, 256);
  const colors = ['#d97706', '#dc2626', '#f59e0b', '#0f766e'];
  for (let i = 0; i < 8; i++) {
    bCtx.fillStyle = colors[i % colors.length];
    bCtx.fillRect(i * 32, 0, 32, 256);
  }
  bCtx.fillStyle = 'rgba(255, 245, 220, 0.6)';
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      bCtx.beginPath();
      bCtx.arc(x, y, 4, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  const bandhaniStripe = finalizeColorTexture(bandCanvas, 1, 1, maxAnisotropy);

  // 7. Patrika Gate Hand-Painted Rainbow Rajasthani Fresco Texture
  const [patCanvas, patCtx] = createCanvas(512, 512);
  patCtx.fillStyle = '#f4ede2';
  patCtx.fillRect(0, 0, 512, 512);
  const patPalette = ['#e11d48', '#f59e0b', '#0284c7', '#10b981', '#7c3aed', '#ea580c'];
  // Vibrant painted vertical panel strips with floral medallions & peacock arches
  for (let col = 0; col < 6; col++) {
    const x = col * (512 / 6);
    const w = 512 / 6;
    patCtx.fillStyle = patPalette[col];
    patCtx.fillRect(x + 4, 16, w - 8, 480);
    // Cream lotus arch border inside each painted panel
    patCtx.fillStyle = '#faf3e6';
    patCtx.fillRect(x + 12, 32, w - 24, 448);
    // Inner painted mandala motifs
    for (let row = 0; row < 5; row++) {
      const cy = 74 + row * 92;
      patCtx.fillStyle = patPalette[(col + row) % patPalette.length];
      patCtx.beginPath();
      patCtx.arc(x + w / 2, cy, 22, 0, Math.PI * 2);
      patCtx.fill();
      patCtx.fillStyle = '#fbbf24';
      patCtx.beginPath();
      patCtx.arc(x + w / 2, cy, 9, 0, Math.PI * 2);
      patCtx.fill();
    }
  }
  const patrikaFresco = finalizeColorTexture(patCanvas, 1, 1, maxAnisotropy);

  // 8. Jaipur Welcome & Patrika Gate Landmark Signboards
  const [jwCanvas, jwCtx] = createCanvas(1024, 256);
  jwCtx.fillStyle = '#8c2d23';
  jwCtx.fillRect(0, 0, 1024, 256);
  jwCtx.strokeStyle = '#f59e0b';
  jwCtx.lineWidth = 10;
  jwCtx.strokeRect(12, 12, 1000, 232);
  jwCtx.fillStyle = '#fef3c7';
  jwCtx.textAlign = 'center';
  jwCtx.font = 'bold 74px sans-serif';
  jwCtx.fillText('JAIPUR · PINK CITY', 512, 118);
  jwCtx.font = 'bold 34px sans-serif';
  jwCtx.fillStyle = '#fde047';
  jwCtx.fillText('PADHARO MHARE DESH · RAJASTHAN', 512, 188);
  const jaipurWelcomeSign = finalizeColorTexture(jwCanvas, 1, 1, maxAnisotropy);

  const [pgCanvas, pgCtx] = createCanvas(1024, 256);
  pgCtx.fillStyle = '#fdf4e7';
  pgCtx.fillRect(0, 0, 1024, 256);
  pgCtx.strokeStyle = '#d97706';
  pgCtx.lineWidth = 10;
  pgCtx.strokeRect(12, 12, 1000, 232);
  pgCtx.fillStyle = '#9f1239';
  pgCtx.textAlign = 'center';
  pgCtx.font = 'bold 68px sans-serif';
  pgCtx.fillText('PATRIKA GATE · JAWAHAR CIRCLE', 512, 118);
  pgCtx.font = 'bold 32px sans-serif';
  pgCtx.fillStyle = '#0f766e';
  pgCtx.fillText('JAIPUR HERITAGE MONUMENT', 512, 186);
  const patrikaSign = finalizeColorTexture(pgCanvas, 1, 1, maxAnisotropy);

  // 9. Bazaar Shop Signboards
  const signTexts = [
    { bg: '#7c2d12', fg: '#fde68a', title: 'CHAI & KACHORI', sub: 'MI ROAD · JAIPUR' },
    { bg: '#1e3a8a', fg: '#fef3c7', title: 'JOHARI BAZAAR SILKS', sub: 'PINK CITY JAIPUR' },
    { bg: '#065f46', fg: '#fde047', title: 'JAIPUR BULLET GARAGE', sub: 'REPAIRS & FUEL' },
    { bg: '#881337', fg: '#fef08a', title: 'LMB MARWARI SWEETS', sub: 'PURE GHEE GHEVAR' },
  ];
  const shopSigns = signTexts.map((st) => {
    const [sc, sctx] = createCanvas(512, 128);
    sctx.fillStyle = st.bg;
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = '#f59e0b';
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 496, 112);
    sctx.fillStyle = st.fg;
    sctx.textAlign = 'center';
    sctx.font = 'bold 40px sans-serif';
    sctx.fillText(st.title, 256, 62);
    sctx.font = 'bold 20px sans-serif';
    sctx.fillStyle = '#ffffff';
    sctx.fillText(st.sub, 256, 98);
    return finalizeColorTexture(sc, 1, 1, maxAnisotropy);
  });

  // 10. Soft Radial Contact Shadow
  const [shadowCanvas, shadowCtx] = createCanvas(128, 128);
  const rad = shadowCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  rad.addColorStop(0, 'rgba(18, 10, 5, 0.78)');
  rad.addColorStop(0.55, 'rgba(18, 10, 5, 0.36)');
  rad.addColorStop(1, 'rgba(18, 10, 5, 0)');
  shadowCtx.fillStyle = rad;
  shadowCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeColorTexture(shadowCanvas, 1, 1, maxAnisotropy);

  return {
    pinkFacade,
    pinkNormal,
    fortStone,
    fortNormal,
    asphalt,
    asphaltNormal,
    desertSand,
    sandNormal,
    plazaTile,
    plazaNormal,
    bandhaniStripe,
    patrikaFresco,
    jaipurWelcomeSign,
    patrikaSign,
    shopSigns,
    contactShadow,
    dispose: () => {
      pinkFacade.dispose();
      pinkNormal.dispose();
      fortStone.dispose();
      fortNormal.dispose();
      asphalt.dispose();
      asphaltNormal.dispose();
      desertSand.dispose();
      sandNormal.dispose();
      plazaTile.dispose();
      plazaNormal.dispose();
      bandhaniStripe.dispose();
      patrikaFresco.dispose();
      jaipurWelcomeSign.dispose();
      patrikaSign.dispose();
      shopSigns.forEach((s) => s.dispose());
      contactShadow.dispose();
    },
  };
}
