import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  windowFacadeDay: THREE.CanvasTexture;
  windowFacadeEmissive: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  headlightGlow: THREE.CanvasTexture;
  curb: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Asphalt Road Texture (two-lane road strip with shoulders & dashed center)
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const actx = asphaltCanvas.getContext('2d')!;
  actx.fillStyle = '#25282e';
  actx.fillRect(0, 0, 512, 512);
  // Subtle aggregate grain
  for (let i = 0; i < 9000; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 24);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    actx.fillRect(gx, gy, 2, 2);
  }
  // Edge lines
  actx.fillStyle = '#d4d4d8';
  actx.fillRect(14, 0, 6, 512);
  actx.fillRect(492, 0, 6, 512);
  // Center double amber dashed line
  actx.fillStyle = '#eab308';
  for (let y = 16; y < 512; y += 64) {
    actx.fillRect(250, y, 5, 36);
    actx.fillRect(258, y, 5, 36);
  }
  const asphalt = new THREE.CanvasTexture(asphaltCanvas);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.anisotropy = aniso;

  // 2. Sidewalk concrete slabs
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 256;
  swCanvas.height = 256;
  const sctx = swCanvas.getContext('2d')!;
  sctx.fillStyle = '#9ca3af';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const v = 135 + Math.floor(Math.random() * 35);
    sctx.fillStyle = `rgb(${v},${v},${v + 4})`;
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  sctx.strokeStyle = '#6b7280';
  sctx.lineWidth = 3;
  for (let p = 0; p <= 256; p += 64) {
    sctx.beginPath();
    sctx.moveTo(p, 0);
    sctx.lineTo(p, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, p);
    sctx.lineTo(256, p);
    sctx.stroke();
  }
  const sidewalk = new THREE.CanvasTexture(swCanvas);
  sidewalk.colorSpace = THREE.SRGBColorSpace;
  sidewalk.wrapS = THREE.RepeatWrapping;
  sidewalk.wrapT = THREE.RepeatWrapping;
  sidewalk.anisotropy = aniso;

  // 3. Building Facade Windows (Day albedo + Night emissive)
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 256;
  winCanvas.height = 512;
  const wctx = winCanvas.getContext('2d')!;
  wctx.fillStyle = '#334155';
  wctx.fillRect(0, 0, 256, 512);

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 512;
  const ectx = emCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  const cols = 8;
  const rows = 16;
  const cellW = 256 / cols;
  const cellH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 5;
      const wy = r * cellH + 6;
      const ww = cellW - 10;
      const wh = cellH - 12;
      const skyTint = 120 + Math.floor(Math.random() * 55);
      wctx.fillStyle = `rgb(${skyTint - 30}, ${skyTint}, ${skyTint + 40})`;
      wctx.fillRect(wx, wy, ww, wh);

      // Some rooms lit at night
      const litRoll = Math.random();
      if (litRoll > 0.42) {
        const warm = litRoll > 0.72;
        ectx.fillStyle = warm ? '#fde68a' : '#bae6fd';
        ectx.fillRect(wx, wy, ww, wh);
      }
    }
  }
  const windowFacadeDay = new THREE.CanvasTexture(winCanvas);
  windowFacadeDay.colorSpace = THREE.SRGBColorSpace;
  windowFacadeDay.wrapS = THREE.RepeatWrapping;
  windowFacadeDay.wrapT = THREE.RepeatWrapping;
  windowFacadeDay.anisotropy = aniso;

  const windowFacadeEmissive = new THREE.CanvasTexture(emCanvas);
  windowFacadeEmissive.colorSpace = THREE.SRGBColorSpace;
  windowFacadeEmissive.wrapS = THREE.RepeatWrapping;
  windowFacadeEmissive.wrapT = THREE.RepeatWrapping;
  windowFacadeEmissive.anisotropy = aniso;

  // 4. Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 5. Headlight ground cone glow
  const hlCanvas = document.createElement('canvas');
  hlCanvas.width = 128;
  hlCanvas.height = 256;
  const hctx = hlCanvas.getContext('2d')!;
  const hgrad = hctx.createLinearGradient(0, 256, 0, 0);
  hgrad.addColorStop(0, 'rgba(255, 250, 220, 0.85)');
  hgrad.addColorStop(0.5, 'rgba(255, 248, 210, 0.32)');
  hgrad.addColorStop(1, 'rgba(255, 245, 200, 0)');
  hctx.fillStyle = hgrad;
  hctx.beginPath();
  hctx.moveTo(46, 256);
  hctx.lineTo(82, 256);
  hctx.lineTo(126, 0);
  hctx.lineTo(2, 0);
  hctx.closePath();
  hctx.fill();
  const headlightGlow = new THREE.CanvasTexture(hlCanvas);
  headlightGlow.colorSpace = THREE.SRGBColorSpace;

  // 6. Apex Racing Curb Red/White
  const curbCanvas = document.createElement('canvas');
  curbCanvas.width = 256;
  curbCanvas.height = 64;
  const cctx = curbCanvas.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    cctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f4f4f5';
    cctx.fillRect(i * 64, 0, 64, 64);
  }
  const curb = new THREE.CanvasTexture(curbCanvas);
  curb.colorSpace = THREE.SRGBColorSpace;
  curb.wrapS = THREE.RepeatWrapping;
  curb.wrapT = THREE.RepeatWrapping;
  curb.anisotropy = aniso;

  return {
    asphalt,
    sidewalk,
    windowFacadeDay,
    windowFacadeEmissive,
    contactShadow,
    headlightGlow,
    curb,
    dispose: () => {
      asphalt.dispose();
      sidewalk.dispose();
      windowFacadeDay.dispose();
      windowFacadeEmissive.dispose();
      contactShadow.dispose();
      headlightGlow.dispose();
      curb.dispose();
    },
  };
}
