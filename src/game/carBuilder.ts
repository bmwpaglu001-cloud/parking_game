import * as THREE from 'three';
import type { VehicleSpec, WheelStyleId } from './types';
import type { ProceduralTextureSet } from './textures';
import { PAINT_SWATCHES } from './vehicles';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // pitches, rolls, bounces on suspension
  steeringWheel: THREE.Group;
  wheelPivots: THREE.Group[]; // [FL, FR, RL, RR] (front two rotate on Y for steering)
  wheelSpinners: THREE.Group[]; // [FL, FR, RL, RR] (all rotate on X for driving)
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightSpotLeft?: THREE.SpotLight;
  headlightSpotRight?: THREE.SpotLight;
  paintMat: THREE.MeshPhysicalMaterial;
  rimGroupRefs: THREE.Group[];
  cockpitAnchor: THREE.Vector3;
  bumperAnchor: THREE.Vector3;
  updateAppearance: (paintHex: string, wheelStyle: WheelStyleId) => void;
  dispose: () => void;
}

/**
 * Lower chassis profile up to the beltline ONLY (keeps upper cabin glass crisp and unobstructed).
 * Shape X maps to local +Z (forward), Shape Y maps to world +Y.
 */
function buildLowerHullShape(spec: VehicleSpec, beltY: number): THREE.Shape {
  const hl = spec.length * 0.5;
  const g = spec.groundClearance;
  const fz = spec.wheelbase * 0.5;
  const rz = -spec.wheelbase * 0.5;
  const archR = spec.wheelRadius + 0.045;
  const archTop = spec.wheelRadius + archR * 0.88;

  const shape = new THREE.Shape();
  // Start at rear bottom bumper
  shape.moveTo(-hl + 0.08, g + 0.04);
  // Underbody to rear wheel arch opening
  shape.lineTo(rz - archR, g + 0.02);
  shape.lineTo(rz - archR * 0.72, archTop);
  shape.lineTo(rz + archR * 0.72, archTop);
  shape.lineTo(rz + archR, g + 0.02);
  // Rocker sill between wheels
  shape.lineTo(fz - archR, g + 0.02);
  shape.lineTo(fz - archR * 0.72, archTop);
  shape.lineTo(fz + archR * 0.72, archTop);
  shape.lineTo(fz + archR, g + 0.02);
  // Front lower overhang / splitter
  shape.lineTo(hl - 0.08, g + 0.02);
  // Front nose curving up to hood leading edge
  const noseH = spec.id === 'sports' ? g + 0.36 : spec.id === 'suv' ? beltY - 0.08 : beltY - 0.14;
  shape.quadraticCurveTo(hl + 0.04, g + 0.14, hl - 0.02, noseH);
  // Hood line rising slightly toward base of windshield
  const wsBaseZ = hl * (spec.id === 'sports' ? 0.34 : spec.id === 'hatchback' ? 0.48 : 0.42);
  shape.lineTo(wsBaseZ, beltY);
  // Flat beltline back to rear deck / tailgate base
  const deckZ = -hl * (spec.id === 'hatchback' || spec.id === 'suv' ? 0.92 : 0.82);
  shape.lineTo(deckZ, beltY + 0.03);
  // Rear deck edge curving down into bumper
  shape.lineTo(-hl + 0.03, beltY - (spec.id === 'suv' ? 0.04 : 0.08));
  shape.quadraticCurveTo(-hl - 0.02, g + 0.25, -hl + 0.08, g + 0.04);
  return shape;
}

/**
 * Tumblehome glass cabin side-profile sitting cleanly ON TOP of beltY.
 */
function buildCabinShape(spec: VehicleSpec, beltY: number): {
  shape: THREE.Shape;
  wsBaseZ: number;
  roofFrontZ: number;
  roofRearZ: number;
  rearBaseZ: number;
} {
  const hl = spec.length * 0.5;
  const roofY = spec.height;
  const wsBaseZ = hl * (spec.id === 'sports' ? 0.34 : spec.id === 'hatchback' ? 0.48 : 0.42);
  const roofFrontZ = hl * (spec.id === 'sports' ? -0.02 : spec.id === 'suv' ? 0.14 : 0.08);
  const roofRearZ =
    -hl * (spec.id === 'hatchback' ? 0.72 : spec.id === 'suv' ? 0.82 : spec.id === 'luxury' ? 0.56 : 0.44);
  const rearBaseZ =
    -hl * (spec.id === 'hatchback' ? 0.94 : spec.id === 'suv' ? 0.94 : spec.id === 'sports' ? 0.74 : 0.78);

  const shape = new THREE.Shape();
  shape.moveTo(rearBaseZ, beltY - 0.02);
  shape.lineTo(wsBaseZ, beltY - 0.02);
  shape.lineTo(roofFrontZ, roofY - 0.03);
  shape.lineTo(roofRearZ, roofY - 0.03);
  shape.lineTo(rearBaseZ, beltY - 0.02);
  return { shape, wsBaseZ, roofFrontZ, roofRearZ, rearBaseZ };
}

function populateRimDesign(
  rimGroup: THREE.Group,
  radius: number,
  width: number,
  style: WheelStyleId,
  alloyMat: THREE.MeshStandardMaterial,
  darkAlloyMat: THREE.MeshStandardMaterial,
) {
  while (rimGroup.children.length > 0) {
    const child = rimGroup.children[0];
    rimGroup.remove(child);
    if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
  }

  const r = radius * 0.68;
  const faceX = width * 0.45;
  // Outer rim barrel lip
  const lipGeo = new THREE.TorusGeometry(r, 0.024, 10, 24);
  const lip = new THREE.Mesh(lipGeo, alloyMat);
  lip.rotation.y = Math.PI * 0.5;
  lip.position.x = faceX;
  rimGroup.add(lip);

  // Inner dark barrel
  const barrelGeo = new THREE.CylinderGeometry(r - 0.015, r - 0.015, width * 0.84, 20, 1, true);
  const barrel = new THREE.Mesh(barrelGeo, darkAlloyMat);
  barrel.rotation.z = Math.PI * 0.5;
  rimGroup.add(barrel);

  // Center hub cap
  const hubGeo = new THREE.CylinderGeometry(r * 0.24, r * 0.27, 0.06, 14);
  const hub = new THREE.Mesh(hubGeo, alloyMat);
  hub.rotation.z = Math.PI * 0.5;
  hub.position.x = faceX;
  rimGroup.add(hub);

  // Style-specific spokes
  const spokeCount = style === 'multispoke' ? 10 : style === 'sport5' ? 5 : style === 'aero' ? 6 : 7;
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    if (style === 'aero') {
      const bladeGeo = new THREE.BoxGeometry(0.03, r * 0.82, r * 0.28);
      const blade = new THREE.Mesh(bladeGeo, i % 2 === 0 ? alloyMat : darkAlloyMat);
      blade.position.set(faceX - 0.01, Math.cos(angle) * r * 0.48, Math.sin(angle) * r * 0.48);
      blade.rotation.x = angle + 0.35;
      rimGroup.add(blade);
    } else {
      const spokeThick = style === 'multispoke' ? 0.028 : style === 'sport5' ? 0.056 : 0.042;
      const spokeGeo = new THREE.BoxGeometry(0.032, r * 0.9, spokeThick);
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.position.set(faceX - 0.01, Math.cos(angle) * r * 0.46, Math.sin(angle) * r * 0.46);
      spoke.rotation.x = angle;
      rimGroup.add(spoke);
    }
  }
}

export function buildCarModel(
  spec: VehicleSpec,
  textures: ProceduralTextureSet,
  options: {
    paintColor?: string;
    wheelStyle?: WheelStyleId;
    isPlayer?: boolean;
    isSoftwareGl?: boolean;
  } = {},
): CarRig {
  const isPlayer = Boolean(options.isPlayer);
  const paintHex = options.paintColor ?? spec.defaultColor;
  const wheelStyle: WheelStyleId = options.wheelStyle ?? 'standard';
  const swatch = PAINT_SWATCHES.find((s) => s.hex.toLowerCase() === paintHex.toLowerCase());

  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Calibrated PBR Materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: swatch?.metalness ?? 0.62,
    roughness: swatch?.roughness ?? 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 0.95,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.62,
    metalness: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e0e8,
    metalness: 0.92,
    roughness: 0.14,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1e,
    roughness: 0.88,
    metalness: 0.04,
    bumpMap: textures.tireTreadBump,
    bumpScale: 0.024,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd4dde7,
    metalness: 0.9,
    roughness: 0.18,
  });
  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x222730,
    metalness: 0.72,
    roughness: 0.36,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'sports' ? 0xdc2626 : spec.id === 'luxury' ? 0xd97706 : 0xb91c1c,
    metalness: 0.35,
    roughness: 0.38,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1520,
    metalness: 0.15,
    roughness: 0.06,
    transparent: true,
    opacity: isPlayer ? 0.62 : 0.84,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x1d2026,
    roughness: 0.86,
    metalness: 0.04,
  });
  const leatherAccentMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'luxury' ? 0x5c3e2a : spec.id === 'sports' ? 0x3f2026 : 0x2c323c,
    roughness: 0.72,
    metalness: 0.04,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff4d9,
    emissiveIntensity: 1.4,
    roughness: 0.08,
  });
  const amberSignalMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991111,
    emissive: 0xef2323,
    emissiveIntensity: 0.55,
    roughness: 0.15,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.plateMap,
    roughness: 0.4,
    metalness: 0.1,
  });
  disposables.push(
    paintMat,
    trimMat,
    chromeMat,
    tireMat,
    alloyMat,
    darkAlloyMat,
    caliperMat,
    glassMat,
    interiorMat,
    leatherAccentMat,
    headlightMat,
    amberSignalMat,
    brakeLightMat,
    reverseLightMat,
    plateMat,
  );

  const hl = spec.length * 0.5;
  const hw = spec.width * 0.5;
  const g = spec.groundClearance;
  const beltY = g + (spec.height - g) * (spec.id === 'suv' ? 0.54 : spec.id === 'sports' ? 0.58 : 0.54);
  const frontAxleZ = spec.wheelbase * 0.5;
  const rearAxleZ = -spec.wheelbase * 0.5;

  // 1. Lower Chassis Body (BELTLINE ONLY — keeps glass greenhouse & wheels crisp!)
  const hullShape = buildLowerHullShape(spec, beltY);
  const bodyWidth = spec.width - 0.14;
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.045,
    bevelSegments: 3,
    curveSegments: 12,
  });
  hullGeo.rotateY(-Math.PI * 0.5);
  hullGeo.translate(bodyWidth * 0.5, 0, 0);
  hullGeo.computeVertexNormals();
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = !options.isSoftwareGl;
  hullMesh.receiveShadow = !options.isSoftwareGl;
  bodyGroup.add(hullMesh);
  disposables.push(hullGeo);

  // Dark inner wheel-well backing strictly narrower than inner tire faces (NEVER swallows rims!)
  const innerBackingW = Math.max(0.6, spec.trackWidth - spec.wheelWidth * 1.45);
  const wellBackGeo = new THREE.BoxGeometry(innerBackingW, spec.wheelRadius * 1.35, spec.wheelRadius * 2.25);
  for (const az of [frontAxleZ, rearAxleZ]) {
    const wb = new THREE.Mesh(wellBackGeo, trimMat);
    wb.position.set(0, spec.wheelRadius * 0.95, az);
    bodyGroup.add(wb);
  }
  disposables.push(wellBackGeo);

  // Lower dark side skirts & underbody tray
  const skirtGeo = new THREE.BoxGeometry(spec.width * 0.98, 0.08, spec.wheelbase - spec.wheelRadius * 2.1);
  const skirt = new THREE.Mesh(skirtGeo, trimMat);
  skirt.position.set(0, g + 0.03, 0);
  bodyGroup.add(skirt);
  disposables.push(skirtGeo);

  // Subtle dark door handles on left & right sides
  const handleGeo = new THREE.BoxGeometry(0.04, 0.045, 0.16);
  for (const side of [-1, 1]) {
    const hFront = new THREE.Mesh(handleGeo, trimMat);
    hFront.position.set(side * (hw - 0.01), beltY - 0.12, 0.08);
    bodyGroup.add(hFront);
    if (spec.id !== 'sports') {
      const hRear = new THREE.Mesh(handleGeo, trimMat);
      hRear.position.set(side * (hw - 0.01), beltY - 0.12, -0.78);
      bodyGroup.add(hRear);
    }
  }
  disposables.push(handleGeo);

  // 2. Sculpted Glass Greenhouse Cabin + Crisp A/B/C Pillars + Roof Cap
  const cabinInfo = buildCabinShape(spec, beltY);
  const cabinW = spec.width * 0.8;
  const cabinGeo = new THREE.ExtrudeGeometry(cabinInfo.shape, {
    depth: cabinW,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  cabinGeo.rotateY(-Math.PI * 0.5);
  cabinGeo.translate(cabinW * 0.5, 0, 0);
  cabinGeo.computeVertexNormals();
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlass.renderOrder = 2;
  bodyGroup.add(cabinGlass);
  disposables.push(cabinGeo);

  // Glossy painted roof panel capping the greenhouse cleanly
  const roofLen = cabinInfo.roofFrontZ - cabinInfo.roofRearZ;
  const roofCenterZ = (cabinInfo.roofFrontZ + cabinInfo.roofRearZ) * 0.5;
  const roofGeo = new THREE.BoxGeometry(cabinW + 0.04, 0.075, roofLen + 0.06);
  const roofMesh = new THREE.Mesh(roofGeo, paintMat);
  roofMesh.position.set(0, spec.height - 0.015, roofCenterZ);
  roofMesh.castShadow = !options.isSoftwareGl;
  bodyGroup.add(roofMesh);
  disposables.push(roofGeo);

  // Shark-fin roof antenna
  const finGeo = new THREE.ConeGeometry(0.038, 0.14, 4);
  const fin = new THREE.Mesh(finGeo, trimMat);
  fin.position.set(0, spec.height + 0.07, cabinInfo.roofRearZ + 0.22);
  fin.scale.set(0.65, 1, 1.8);
  bodyGroup.add(fin);
  disposables.push(finGeo);

  // Body-colored A, B, and C Pillars framing every window cleanly
  const addPillar = (
    topZ: number,
    botZ: number,
    xSign: number,
    thickness: number,
    mat: THREE.Material,
  ) => {
    const dz = topZ - botZ;
    const dy = spec.height - beltY;
    const pLen = Math.hypot(dz, dy);
    const pGeo = new THREE.BoxGeometry(thickness, pLen, 0.075);
    const pillar = new THREE.Mesh(pGeo, mat);
    pillar.position.set(xSign * (cabinW * 0.5 + 0.015), (spec.height + beltY) * 0.5 - 0.02, (topZ + botZ) * 0.5);
    pillar.rotation.x = Math.atan2(dz, dy);
    bodyGroup.add(pillar);
    disposables.push(pGeo);
  };
  for (const side of [-1, 1]) {
    // A-pillar (front windshield frame)
    addPillar(cabinInfo.roofFrontZ, cabinInfo.wsBaseZ, side, 0.065, paintMat);
    // B-pillar (blacked-out center window divider)
    addPillar(roofCenterZ - 0.06, roofCenterZ - 0.08, side, 0.045, trimMat);
    // C-pillar (rear windshield frame)
    addPillar(cabinInfo.roofRearZ, cabinInfo.rearBaseZ, side, 0.078, paintMat);
  }

  // 3. Detailed Interior Cabin + Rotating Steering Wheel
  const steeringWheel = new THREE.Group();
  const cabinCenterZ = (cabinInfo.wsBaseZ + cabinInfo.rearBaseZ) * 0.5;
  const cabinSpan = cabinInfo.wsBaseZ - cabinInfo.rearBaseZ;
  if (isPlayer) {
    // Interior cabin floor & dark headliner backing
    const floorTrayGeo = new THREE.BoxGeometry(cabinW * 0.94, 0.08, cabinSpan * 0.85);
    const floorTray = new THREE.Mesh(floorTrayGeo, interiorMat);
    floorTray.position.set(0, beltY - 0.36, cabinCenterZ);
    bodyGroup.add(floorTray);
    disposables.push(floorTrayGeo);

    // Dashboard shelf
    const dashGeo = new THREE.BoxGeometry(cabinW * 0.92, 0.22, 0.38);
    const dash = new THREE.Mesh(dashGeo, interiorMat);
    dash.position.set(0, beltY - 0.02, cabinInfo.wsBaseZ - 0.22);
    bodyGroup.add(dash);
    disposables.push(dashGeo);

    // Illuminated instrument cluster screen
    const gaugeGeo = new THREE.PlaneGeometry(0.4, 0.13);
    const gaugeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.dashboardMap,
      emissive: 0x3b82f6,
      emissiveMap: textures.dashboardMap,
      emissiveIntensity: 0.72,
      roughness: 0.2,
    });
    const gauge = new THREE.Mesh(gaugeGeo, gaugeMat);
    gauge.position.set(0.32, beltY + 0.06, cabinInfo.wsBaseZ - 0.42);
    gauge.rotation.y = Math.PI;
    gauge.rotation.x = 0.22;
    bodyGroup.add(gauge);
    disposables.push(gaugeGeo, gaugeMat);

    // Center console
    const consoleGeo = new THREE.BoxGeometry(0.24, 0.24, cabinSpan * 0.55);
    const consoleMesh = new THREE.Mesh(consoleGeo, leatherAccentMat);
    consoleMesh.position.set(0, beltY - 0.16, cabinCenterZ);
    bodyGroup.add(consoleMesh);
    disposables.push(consoleGeo);

    // Front seats with headrests
    const seatGeo = new THREE.BoxGeometry(0.44, 0.48, 0.38);
    const headRestGeo = new THREE.BoxGeometry(0.22, 0.16, 0.12);
    for (const sx of [0.34, -0.34]) {
      const seat = new THREE.Mesh(seatGeo, leatherAccentMat);
      seat.position.set(sx, beltY - 0.05, cabinCenterZ - 0.08);
      seat.rotation.x = -0.14;
      bodyGroup.add(seat);
      const hr = new THREE.Mesh(headRestGeo, interiorMat);
      hr.position.set(sx, beltY + 0.24, cabinCenterZ - 0.14);
      bodyGroup.add(hr);
    }
    disposables.push(seatGeo, headRestGeo);

    // Rotating steering wheel on driver's left side (+X)
    steeringWheel.position.set(0.32, beltY + 0.04, cabinInfo.wsBaseZ - 0.48);
    steeringWheel.rotation.x = -0.38;
    const swRimGeo = new THREE.TorusGeometry(0.155, 0.021, 8, 22);
    const swRim = new THREE.Mesh(swRimGeo, interiorMat);
    steeringWheel.add(swRim);
    const swHubGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12);
    swHubGeo.rotateX(Math.PI * 0.5);
    const swHub = new THREE.Mesh(swHubGeo, darkAlloyMat);
    steeringWheel.add(swHub);
    const markerGeo = new THREE.BoxGeometry(0.03, 0.04, 0.048);
    const marker = new THREE.Mesh(markerGeo, amberSignalMat);
    marker.position.set(0, 0.155, 0);
    steeringWheel.add(marker);
    const swSpokeGeo = new THREE.BoxGeometry(0.26, 0.026, 0.02);
    const swSpoke = new THREE.Mesh(swSpokeGeo, chromeMat);
    steeringWheel.add(swSpoke);
    bodyGroup.add(steeringWheel);
    disposables.push(swRimGeo, swHubGeo, markerGeo, swSpokeGeo);
  }

  // 4. Front Grille, Lower Air Intake, Splitter, Rear Diffuser & License Plates
  const grilleGeo = new THREE.BoxGeometry(spec.width * 0.52, 0.2, 0.07);
  const grille = new THREE.Mesh(grilleGeo, trimMat);
  grille.position.set(0, g + 0.3, hl + 0.025);
  bodyGroup.add(grille);

  const grilleBarGeo = new THREE.BoxGeometry(spec.width * 0.5, 0.026, 0.085);
  const grilleBar = new THREE.Mesh(grilleBarGeo, chromeMat);
  grilleBar.position.set(0, g + 0.35, hl + 0.03);
  bodyGroup.add(grilleBar);

  const splitterGeo = new THREE.BoxGeometry(spec.width * 0.92, 0.045, 0.16);
  const splitter = new THREE.Mesh(splitterGeo, trimMat);
  splitter.position.set(0, g + 0.04, hl - 0.02);
  bodyGroup.add(splitter);
  disposables.push(grilleGeo, grilleBarGeo, splitterGeo);

  // Rear diffuser + twin chrome exhaust tips
  const diffGeo = new THREE.BoxGeometry(spec.width * 0.84, 0.15, 0.1);
  const diff = new THREE.Mesh(diffGeo, trimMat);
  diff.position.set(0, g + 0.1, -hl - 0.015);
  bodyGroup.add(diff);
  const exhaustGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.14, 12);
  exhaustGeo.rotateX(Math.PI * 0.5);
  for (const ex of [-spec.width * 0.29, spec.width * 0.29]) {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(ex, g + 0.1, -hl - 0.06);
    bodyGroup.add(pipe);
  }
  disposables.push(diffGeo, exhaustGeo);

  // Front & rear license plates
  const plateGeo = new THREE.PlaneGeometry(0.46, 0.115);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, g + 0.15, hl + 0.068);
  bodyGroup.add(frontPlate);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, g + 0.39, -hl - 0.068);
  rearPlate.rotation.y = Math.PI;
  bodyGroup.add(rearPlate);
  disposables.push(plateGeo);

  // Rear Spoiler (Full GT wing on Sports, subtle roof lip on Hatchback/SUV, trunk lip on Sedan/Luxury)
  if (spec.id === 'sports') {
    const wingGeo = new THREE.BoxGeometry(spec.width * 0.88, 0.04, 0.24);
    const wing = new THREE.Mesh(wingGeo, trimMat);
    wing.position.set(0, beltY + 0.2, -hl + 0.18);
    bodyGroup.add(wing);
    const strutGeo = new THREE.BoxGeometry(0.04, 0.2, 0.12);
    for (const sx of [-0.42, 0.42]) {
      const strut = new THREE.Mesh(strutGeo, trimMat);
      strut.position.set(sx, beltY + 0.09, -hl + 0.2);
      bodyGroup.add(strut);
    }
    disposables.push(wingGeo, strutGeo);
  } else if (spec.id === 'hatchback' || spec.id === 'suv') {
    const lipGeo = new THREE.BoxGeometry(cabinW * 0.96, 0.055, 0.18);
    const lip = new THREE.Mesh(lipGeo, trimMat);
    lip.position.set(0, spec.height - 0.01, cabinInfo.roofRearZ - 0.08);
    bodyGroup.add(lip);
    disposables.push(lipGeo);
  } else {
    const lipGeo = new THREE.BoxGeometry(spec.width * 0.78, 0.04, 0.1);
    const lip = new THREE.Mesh(lipGeo, trimMat);
    lip.position.set(0, beltY + 0.045, -hl + 0.08);
    bodyGroup.add(lip);
    disposables.push(lipGeo);
  }

  // Side mirrors with dark mounting arms
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.1, 0.13);
  const armGeo = new THREE.BoxGeometry(0.08, 0.04, 0.05);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, trimMat);
    arm.position.set(side * (hw - 0.06), beltY + 0.04, cabinInfo.wsBaseZ - 0.26);
    bodyGroup.add(arm);
    const mirror = new THREE.Mesh(mirrorGeo, paintMat);
    mirror.position.set(side * (hw + 0.04), beltY + 0.05, cabinInfo.wsBaseZ - 0.26);
    bodyGroup.add(mirror);
  }
  disposables.push(mirrorGeo, armGeo);

  // 5. Recessed Headlight Bezels + Projector LEDs + Amber Indicators + Taillights + Reverse Lights
  const hlBezelGeo = new THREE.BoxGeometry(0.36, 0.14, 0.08);
  const hlLensGeo = new THREE.BoxGeometry(0.28, 0.075, 0.085);
  const hlTurnGeo = new THREE.BoxGeometry(0.07, 0.045, 0.09);
  for (const side of [-1, 1]) {
    const hx = side * (hw - 0.28);
    const hy = Math.min(beltY - 0.18, g + 0.45);
    const bezel = new THREE.Mesh(hlBezelGeo, trimMat);
    bezel.position.set(hx, hy, hl + 0.012);
    bodyGroup.add(bezel);
    const lens = new THREE.Mesh(hlLensGeo, headlightMat);
    lens.position.set(hx - side * 0.02, hy + 0.01, hl + 0.018);
    bodyGroup.add(lens);
    const turn = new THREE.Mesh(hlTurnGeo, amberSignalMat);
    turn.position.set(hx + side * 0.13, hy - 0.02, hl + 0.02);
    bodyGroup.add(turn);
  }
  disposables.push(hlBezelGeo, hlLensGeo, hlTurnGeo);

  const tlBezelGeo = new THREE.BoxGeometry(0.46, 0.13, 0.08);
  const tlGeo = new THREE.BoxGeometry(0.38, 0.075, 0.09);
  const revGeo = new THREE.BoxGeometry(0.14, 0.05, 0.095);
  for (const side of [-1, 1]) {
    const tx = side * (hw - 0.3);
    const ty = Math.min(beltY - 0.14, g + 0.5);
    const bezel = new THREE.Mesh(tlBezelGeo, trimMat);
    bezel.position.set(tx, ty, -hl - 0.012);
    bodyGroup.add(bezel);
    const tail = new THREE.Mesh(tlGeo, brakeLightMat);
    tail.position.set(tx, ty + 0.01, -hl - 0.016);
    bodyGroup.add(tail);
    const rev = new THREE.Mesh(revGeo, reverseLightMat);
    rev.position.set(tx - side * 0.09, ty - 0.032, -hl - 0.018);
    bodyGroup.add(rev);
  }
  disposables.push(tlBezelGeo, tlGeo, revGeo);

  // Subtle connecting rear LED lightbar on Sports & Luxury
  if (spec.id === 'sports' || spec.id === 'luxury') {
    const barGeo = new THREE.BoxGeometry(spec.width * 0.65, 0.03, 0.085);
    const bar = new THREE.Mesh(barGeo, brakeLightMat);
    bar.position.set(0, Math.min(beltY - 0.13, g + 0.51), -hl - 0.018);
    bodyGroup.add(bar);
    disposables.push(barGeo);
  }

  // Real front SpotLights on player car (visible at dusk/night/garage; skipped on software WebGL)
  let headlightSpotLeft: THREE.SpotLight | undefined;
  let headlightSpotRight: THREE.SpotLight | undefined;
  if (isPlayer && !options.isSoftwareGl) {
    const makeBeam = (xOffset: number) => {
      const spot = new THREE.SpotLight(0xfff1d6, 0, 28, Math.PI / 5.5, 0.55, 1.4);
      spot.position.set(xOffset, g + 0.5, hl + 0.08);
      spot.target.position.set(xOffset * 0.6, 0, hl + 12);
      bodyGroup.add(spot);
      bodyGroup.add(spot.target);
      return spot;
    };
    headlightSpotLeft = makeBeam(hw - 0.3);
    headlightSpotRight = makeBeam(-(hw - 0.3));
  }

  // 6. Four Exposed Wheel Assemblies (Treaded Tire + Brake Rotor + Caliper + Custom Alloy Rims)
  const wheelPivots: THREE.Group[] = [];
  const wheelSpinners: THREE.Group[] = [];
  const rimGroupRefs: THREE.Group[] = [];
  const halfTrack = spec.trackWidth * 0.5;
  const wheelPositions: [number, number, number][] = [
    [halfTrack, spec.wheelRadius, frontAxleZ], // FL (+X)
    [-halfTrack, spec.wheelRadius, frontAxleZ], // FR (-X)
    [halfTrack, spec.wheelRadius, rearAxleZ], // RL (+X)
    [-halfTrack, spec.wheelRadius, rearAxleZ], // RR (-X)
  ];

  const tireGeo = new THREE.CylinderGeometry(
    spec.wheelRadius,
    spec.wheelRadius,
    spec.wheelWidth,
    24,
  );
  tireGeo.rotateZ(Math.PI * 0.5);
  const rotorGeo = new THREE.CylinderGeometry(
    spec.wheelRadius * 0.52,
    spec.wheelRadius * 0.52,
    0.04,
    18,
  );
  rotorGeo.rotateZ(Math.PI * 0.5);
  const caliperGeo = new THREE.BoxGeometry(0.08, 0.14, 0.1);
  disposables.push(tireGeo, rotorGeo, caliperGeo);

  for (let i = 0; i < 4; i++) {
    const [wx, wy, wz] = wheelPositions[i];
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    root.add(pivot);

    // Non-spinning brake caliper attached to hub knuckle
    const cal = new THREE.Mesh(caliperGeo, caliperMat);
    cal.position.set(wx > 0 ? 0.05 : -0.05, 0.04, -spec.wheelRadius * 0.32);
    pivot.add(cal);

    const spinner = new THREE.Group();
    pivot.add(spinner);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !options.isSoftwareGl;
    spinner.add(tire);

    const rotor = new THREE.Mesh(rotorGeo, darkAlloyMat);
    rotor.position.x = wx > 0 ? 0.02 : -0.02;
    spinner.add(rotor);

    const rimGroup = new THREE.Group();
    if (wx < 0) rimGroup.rotation.y = Math.PI;
    populateRimDesign(rimGroup, spec.wheelRadius, spec.wheelWidth, wheelStyle, alloyMat, darkAlloyMat);
    spinner.add(rimGroup);

    wheelPivots.push(pivot);
    wheelSpinners.push(spinner);
    rimGroupRefs.push(rimGroup);
  }

  // 7. Grounded Radial Contact Shadow Disc beneath car
  const shadowGeo = new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.24);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI * 0.5;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  // Camera anchors in car local space
  const cockpitAnchor = new THREE.Vector3(0.32, beltY + 0.34, cabinInfo.wsBaseZ - 0.78);
  const bumperAnchor = new THREE.Vector3(0, g + 0.5, hl + 0.18);

  return {
    root,
    bodyGroup,
    steeringWheel,
    wheelPivots,
    wheelSpinners,
    brakeLightMat,
    reverseLightMat,
    headlightMat,
    headlightSpotLeft,
    headlightSpotRight,
    paintMat,
    rimGroupRefs,
    cockpitAnchor,
    bumperAnchor,
    updateAppearance: (newPaintHex: string, newWheelStyle: WheelStyleId) => {
      const sw = PAINT_SWATCHES.find((s) => s.hex.toLowerCase() === newPaintHex.toLowerCase());
      paintMat.color.set(newPaintHex);
      paintMat.metalness = sw?.metalness ?? 0.6;
      paintMat.roughness = sw?.roughness ?? 0.24;
      for (const rg of rimGroupRefs) {
        populateRimDesign(rg, spec.wheelRadius, spec.wheelWidth, newWheelStyle, alloyMat, darkAlloyMat);
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
