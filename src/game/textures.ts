import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  facadeDayMap: THREE.CanvasTexture;
  facadeNightMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  dashboardMap: THREE.CanvasTexture;
  parkingBayMap: THREE.CanvasTexture;
  plateMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isColor: boolean,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. High-resolution Asphalt Albedo, Bump & Roughness (512x512 seamless-like)
  const asphaltSize = 512;
  const aColCanvas = document.createElement('canvas');
  aColCanvas.width = asphaltSize;
  aColCanvas.height = asphaltSize;
  const aColCtx = aColCanvas.getContext('2d')!;
  const aBumpCanvas = document.createElement('canvas');
  aBumpCanvas.width = asphaltSize;
  aBumpCanvas.height = asphaltSize;
  const aBumpCtx = aBumpCanvas.getContext('2d')!;
  const aRoughCanvas = document.createElement('canvas');
  aRoughCanvas.width = asphaltSize;
  aRoughCanvas.height = asphaltSize;
  const aRoughCtx = aRoughCanvas.getContext('2d')!;

  const rand = seededRand(42);
  aColCtx.fillStyle = '#242930';
  aColCtx.fillRect(0, 0, asphaltSize, asphaltSize);
  aBumpCtx.fillStyle = '#808080';
  aBumpCtx.fillRect(0, 0, asphaltSize, asphaltSize);
  aRoughCtx.fillStyle = '#d4d4d4';
  aRoughCtx.fillRect(0, 0, asphaltSize, asphaltSize);

  // Subtle blotches for natural weathered asphalt tone
  for (let i = 0; i < 90; i++) {
    const x = rand() * asphaltSize;
    const y = rand() * asphaltSize;
    const r = 18 + rand() * 58;
    const dark = rand() > 0.45;
    const g = aColCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, dark ? 'rgba(18,20,24,0.22)' : 'rgba(62,68,76,0.16)');
    g.addColorStop(1, 'rgba(36,41,48,0)');
    aColCtx.fillStyle = g;
    aColCtx.beginPath();
    aColCtx.arc(x, y, r, 0, Math.PI * 2);
    aColCtx.fill();

    const rg = aRoughCtx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, dark ? 'rgba(145,145,145,0.32)' : 'rgba(228,228,228,0.26)');
    rg.addColorStop(1, 'rgba(212,212,212,0)');
    aRoughCtx.fillStyle = rg;
    aRoughCtx.beginPath();
    aRoughCtx.arc(x, y, r, 0, Math.PI * 2);
    aRoughCtx.fill();
  }

  // Fine stone aggregate grain
  for (let i = 0; i < 24000; i++) {
    const x = (rand() * asphaltSize) | 0;
    const y = (rand() * asphaltSize) | 0;
    const s = rand() > 0.85 ? 2 : 1;
    const v = 24 + ((rand() * 38) | 0);
    aColCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aColCtx.fillRect(x, y, s, s);
    const b = 90 + ((rand() * 75) | 0);
    aBumpCtx.fillStyle = `rgb(${b},${b},${b})`;
    aBumpCtx.fillRect(x, y, s, s);
  }

  // Hairline sealed tar crack
  aColCtx.strokeStyle = 'rgba(20, 22, 26, 0.45)';
  aColCtx.lineWidth = 1.5;
  for (let c = 0; c < 4; c++) {
    let cx = rand() * asphaltSize;
    let cy = rand() * asphaltSize;
    aColCtx.beginPath();
    aColCtx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rand() - 0.5) * 34;
      cy += (rand() - 0.5) * 34;
      aColCtx.lineTo(cx, cy);
    }
    aColCtx.stroke();
  }

  const asphaltMap = track(configureRepeat(new THREE.CanvasTexture(aColCanvas), 10, 10, aniso, true));
  const asphaltBump = track(configureRepeat(new THREE.CanvasTexture(aBumpCanvas), 10, 10, aniso, false));
  const asphaltRough = track(configureRepeat(new THREE.CanvasTexture(aRoughCanvas), 10, 10, aniso, false));

  // 2. Concrete slab tiles (underground garage & curbs)
  const cSize = 512;
  const cCol = document.createElement('canvas');
  cCol.width = cSize;
  cCol.height = cSize;
  const cCtx = cCol.getContext('2d')!;
  const cBump = document.createElement('canvas');
  cBump.width = cSize;
  cBump.height = cSize;
  const cbCtx = cBump.getContext('2d')!;

  cCtx.fillStyle = '#5e646c';
  cCtx.fillRect(0, 0, cSize, cSize);
  cbCtx.fillStyle = '#888888';
  cbCtx.fillRect(0, 0, cSize, cSize);

  const cr = seededRand(99);
  for (let i = 0; i < 12000; i++) {
    const x = (cr() * cSize) | 0;
    const y = (cr() * cSize) | 0;
    const v = 78 + ((cr() * 36) | 0);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    cCtx.fillRect(x, y, 2, 2);
    const bv = 110 + ((cr() * 42) | 0);
    cbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    cbCtx.fillRect(x, y, 2, 2);
  }
  // Expansion joints
  cCtx.strokeStyle = 'rgba(40,44,50,0.65)';
  cCtx.lineWidth = 4;
  cCtx.strokeRect(2, 2, cSize - 4, cSize - 4);
  cCtx.beginPath();
  cCtx.moveTo(cSize / 2, 0);
  cCtx.lineTo(cSize / 2, cSize);
  cCtx.moveTo(0, cSize / 2);
  cCtx.lineTo(cSize, cSize / 2);
  cCtx.stroke();

  cbCtx.strokeStyle = '#303030';
  cbCtx.lineWidth = 5;
  cbCtx.strokeRect(2, 2, cSize - 4, cSize - 4);
  cbCtx.beginPath();
  cbCtx.moveTo(cSize / 2, 0);
  cbCtx.lineTo(cSize / 2, cSize);
  cbCtx.moveTo(0, cSize / 2);
  cbCtx.lineTo(cSize, cSize / 2);
  cbCtx.stroke();

  const concreteMap = track(configureRepeat(new THREE.CanvasTexture(cCol), 8, 8, aniso, true));
  const concreteBump = track(configureRepeat(new THREE.CanvasTexture(cBump), 8, 8, aniso, false));

  // 3. Yellow/Black Hazard Stripes for pillars & barriers
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 256;
  hCanvas.height = 256;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#eab308';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = '#181c22';
  for (let i = -256; i < 512; i += 48) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 24, 0);
    hCtx.lineTo(i + 280, 256);
    hCtx.lineTo(i + 256, 256);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardMap = track(configureRepeat(new THREE.CanvasTexture(hCanvas), 1, 1, aniso, true));

  // 4. Architectural Building Facade (Day + Night windows)
  const makeFacade = (night: boolean) => {
    const fc = document.createElement('canvas');
    fc.width = 512;
    fc.height = 512;
    const fCtx = fc.getContext('2d')!;
    const fr = seededRand(night ? 77 : 55);
    fCtx.fillStyle = night ? '#141a24' : '#586472';
    fCtx.fillRect(0, 0, 512, 512);
    const cols = 8;
    const rows = 8;
    const cw = 512 / cols;
    const ch = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = c * cw + 6;
        const py = r * ch + 10;
        const pw = cw - 12;
        const ph = ch - 18;
        if (night) {
          const lit = fr() > 0.56;
          if (lit) {
            fCtx.fillStyle = fr() > 0.35 ? '#f5d491' : '#cbe3f7';
          } else {
            fCtx.fillStyle = '#0d131d';
          }
        } else {
          const shade = 28 + ((fr() * 24) | 0);
          fCtx.fillStyle = `rgb(${shade + 10}, ${shade + 28}, ${shade + 50})`;
        }
        fCtx.fillRect(px, py, pw, ph);
        // Subtle window mullion
        fCtx.strokeStyle = night ? '#0a0f18' : '#3a4452';
        fCtx.lineWidth = 2;
        fCtx.strokeRect(px, py, pw, ph);
      }
      // Horizontal floor slab line
      fCtx.fillStyle = night ? '#202938' : '#45505e';
      fCtx.fillRect(0, r * ch, 512, 6);
    }
    return track(configureRepeat(new THREE.CanvasTexture(fc), 2, 2, aniso, true));
  };
  const facadeDayMap = makeFacade(false);
  const facadeNightMap = makeFacade(true);

  // 5. Soft Radial Contact Shadow Disc
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const shCtx = shCanvas.getContext('2d')!;
  const sg = shCtx.createRadialGradient(128, 128, 16, 128, 128, 122);
  sg.addColorStop(0, 'rgba(0,0,0,0.82)');
  sg.addColorStop(0.55, 'rgba(0,0,0,0.48)');
  sg.addColorStop(0.82, 'rgba(0,0,0,0.16)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = sg;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = track(new THREE.CanvasTexture(shCanvas));
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 6. Tire Tread Bump
  const ttCanvas = document.createElement('canvas');
  ttCanvas.width = 128;
  ttCanvas.height = 256;
  const ttCtx = ttCanvas.getContext('2d')!;
  ttCtx.fillStyle = '#404040';
  ttCtx.fillRect(0, 0, 128, 256);
  ttCtx.fillStyle = '#d0d0d0';
  for (let y = 0; y < 256; y += 24) {
    ttCtx.fillRect(8, y + 2, 46, 14);
    ttCtx.fillRect(74, y + 10, 46, 14);
  }
  const tireTreadBump = track(configureRepeat(new THREE.CanvasTexture(ttCanvas), 1, 4, aniso, false));

  // 7. Cockpit Instrument Gauge Cluster Texture
  const dbCanvas = document.createElement('canvas');
  dbCanvas.width = 512;
  dbCanvas.height = 160;
  const dbCtx = dbCanvas.getContext('2d')!;
  dbCtx.fillStyle = '#0d1117';
  dbCtx.fillRect(0, 0, 512, 160);
  const drawDial = (cx: number, cy: number, r: number, label: string, accent: string) => {
    dbCtx.strokeStyle = '#334155';
    dbCtx.lineWidth = 4;
    dbCtx.beginPath();
    dbCtx.arc(cx, cy, r, 0, Math.PI * 2);
    dbCtx.stroke();
    dbCtx.strokeStyle = accent;
    dbCtx.lineWidth = 3;
    dbCtx.beginPath();
    dbCtx.arc(cx, cy, r - 6, Math.PI * 0.78, Math.PI * 1.92);
    dbCtx.stroke();
    dbCtx.fillStyle = '#cbd5e1';
    dbCtx.font = 'bold 14px sans-serif';
    dbCtx.textAlign = 'center';
    dbCtx.fillText(label, cx, cy + 28);
  };
  drawDial(150, 82, 54, 'RPM', '#f59e0b');
  drawDial(362, 82, 54, 'KM/H', '#38bdf8');
  dbCtx.fillStyle = '#1e293b';
  dbCtx.fillRect(226, 48, 60, 68);
  dbCtx.fillStyle = '#f8fafc';
  dbCtx.font = 'bold 28px monospace';
  dbCtx.textAlign = 'center';
  dbCtx.fillText('D', 256, 92);
  const dashboardMap = track(new THREE.CanvasTexture(dbCanvas));
  dashboardMap.colorSpace = THREE.SRGBColorSpace;
  dashboardMap.anisotropy = aniso;

  // 8. Parking Bay Surface Marking (P + directional chevron)
  const pbCanvas = document.createElement('canvas');
  pbCanvas.width = 512;
  pbCanvas.height = 1024;
  const pbCtx = pbCanvas.getContext('2d')!;
  pbCtx.clearRect(0, 0, 512, 1024);

  // Subtle glowing floor fill
  pbCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  pbCtx.fillRect(20, 20, 472, 984);

  // Crisp outer perimeter lines
  pbCtx.strokeStyle = '#ffffff';
  pbCtx.lineWidth = 24;
  pbCtx.strokeRect(24, 24, 464, 976);

  // Bold corner brackets
  pbCtx.fillStyle = '#ffffff';
  const br = 80;
  pbCtx.fillRect(10, 10, br, 34);
  pbCtx.fillRect(10, 10, 34, br);
  pbCtx.fillRect(502 - br, 10, br, 34);
  pbCtx.fillRect(468, 10, 34, br);
  pbCtx.fillRect(10, 980, br, 34);
  pbCtx.fillRect(10, 1014 - br, 34, br);
  pbCtx.fillRect(502 - br, 980, br, 34);
  pbCtx.fillRect(468, 1014 - br, 34, br);

  // Big directional arrow pointing toward +Z (UV top/bottom flipped cleanly in plane rotation)
  pbCtx.strokeStyle = 'rgba(255,255,255,0.92)';
  pbCtx.lineWidth = 26;
  pbCtx.lineCap = 'round';
  pbCtx.lineJoin = 'round';
  pbCtx.beginPath();
  pbCtx.moveTo(156, 300);
  pbCtx.lineTo(256, 175);
  pbCtx.lineTo(356, 300);
  pbCtx.stroke();

  pbCtx.beginPath();
  pbCtx.moveTo(256, 195);
  pbCtx.lineTo(256, 405);
  pbCtx.stroke();

  // "P" symbol in center
  pbCtx.fillStyle = 'rgba(255,255,255,0.95)';
  pbCtx.font = 'bold 280px sans-serif';
  pbCtx.textAlign = 'center';
  pbCtx.textBaseline = 'middle';
  pbCtx.fillText('P', 256, 680);

  const parkingBayMap = track(new THREE.CanvasTexture(pbCanvas));
  parkingBayMap.colorSpace = THREE.SRGBColorSpace;
  parkingBayMap.anisotropy = aniso;

  // 9. License Plate
  const plCanvas = document.createElement('canvas');
  plCanvas.width = 256;
  plCanvas.height = 64;
  const plCtx = plCanvas.getContext('2d')!;
  plCtx.fillStyle = '#e5e9f0';
  plCtx.fillRect(0, 0, 256, 64);
  plCtx.fillStyle = '#1d4f91';
  plCtx.fillRect(0, 0, 28, 64);
  plCtx.strokeStyle = '#1e293b';
  plCtx.lineWidth = 4;
  plCtx.strokeRect(2, 2, 252, 60);
  plCtx.fillStyle = '#0f172a';
  plCtx.font = 'bold 30px monospace';
  plCtx.textAlign = 'center';
  plCtx.textBaseline = 'middle';
  plCtx.fillText('ECP 3D', 140, 34);
  const plateMap = track(new THREE.CanvasTexture(plCanvas));
  plateMap.colorSpace = THREE.SRGBColorSpace;
  plateMap.anisotropy = aniso;

  return {
    asphaltMap,
    asphaltBump,
    asphaltRough,
    concreteMap,
    concreteBump,
    hazardMap,
    facadeDayMap,
    facadeNightMap,
    contactShadowMap,
    tireTreadBump,
    dashboardMap,
    parkingBayMap,
    plateMap,
    dispose: () => {
      for (const t of created) t.dispose();
    },
  };
}
