import type { EnvironmentTheme, LevelDef, LightingPreset, ObstacleDef, VehicleId } from './types';

const PARKED_COLORS = [
  '#c9cfd6',
  '#2c3440',
  '#7c8794',
  '#8f2626',
  '#264b7c',
  '#2c5743',
  '#b5925b',
  '#3f3a47',
];

const PARKED_KINDS: VehicleId[] = ['sedan', 'hatchback', 'suv', 'sedan', 'luxury'];

function mkParkedCar(
  id: string,
  x: number,
  z: number,
  rotation: number,
  idx: number,
  kind?: VehicleId,
): ObstacleDef {
  const vk = kind ?? PARKED_KINDS[idx % PARKED_KINDS.length];
  const dims =
    vk === 'suv'
      ? { w: 1.98, l: 4.8, h: 1.76 }
      : vk === 'luxury'
        ? { w: 1.94, l: 5.1, h: 1.48 }
        : vk === 'hatchback'
          ? { w: 1.78, l: 4.05, h: 1.44 }
          : { w: 1.86, l: 4.65, h: 1.42 };
  return {
    id,
    type: 'parked_car',
    x,
    z,
    width: dims.w,
    length: dims.l,
    height: dims.h,
    rotation,
    color: PARKED_COLORS[idx % PARKED_COLORS.length],
    vehicleKind: vk,
  };
}

function mkCone(id: string, x: number, z: number): ObstacleDef {
  return {
    id,
    type: 'cone',
    x,
    z,
    width: 0.52,
    length: 0.52,
    height: 0.72,
    rotation: 0,
    radius: 0.28,
  };
}

function mkBarrier(id: string, x: number, z: number, rotation = 0, length = 3.2): ObstacleDef {
  return {
    id,
    type: 'barrier',
    x,
    z,
    width: 0.65,
    length,
    height: 1.05,
    rotation,
  };
}

function mkPillar(id: string, x: number, z: number, size = 1.0): ObstacleDef {
  return {
    id,
    type: 'pillar',
    x,
    z,
    width: size,
    length: size,
    height: 4.2,
    rotation: 0,
  };
}

function mkBollard(id: string, x: number, z: number): ObstacleDef {
  return {
    id,
    type: 'bollard',
    x,
    z,
    width: 0.34,
    length: 0.34,
    height: 0.95,
    rotation: 0,
    radius: 0.2,
  };
}

interface TierMeta {
  tier: number;
  name: string;
  theme: EnvironmentTheme;
  lighting: LightingPreset;
}

export const TIER_META: TierMeta[] = [
  { tier: 1, name: 'Basic Parking', theme: 'modern_plaza', lighting: 'daylight' },
  { tier: 2, name: 'Reverse Parking', theme: 'residential', lighting: 'daylight' },
  { tier: 3, name: 'Parallel Parking', theme: 'mall', lighting: 'daylight' },
  { tier: 4, name: 'Obstacle Parking', theme: 'office_park', lighting: 'dusk' },
  { tier: 5, name: 'Underground Parking', theme: 'underground', lighting: 'garage' },
  { tier: 6, name: 'City Parking', theme: 'city_street', lighting: 'night' },
  { tier: 7, name: 'Advanced Parking', theme: 'multi_level', lighting: 'garage' },
];

function buildTier1Level(slot: number, id: number): LevelDef {
  // Generous open modern plaza: easy forward parking with clean sightline
  const xOffset = ((slot % 3) - 1) * 4.2;
  const dist = 12 + slot * 1.4;
  const zoneAngle = slot >= 4 ? (slot % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : 0;
  const zoneX = slot >= 4 ? (slot % 2 === 0 ? 7.5 : -7.5) : xOffset;
  const zoneZ = slot >= 4 ? 10 + (slot - 4) * 2.2 : dist;

  const obstacles: ObstacleDef[] = [
    // Flanking cones creating a welcoming lane
    mkCone('c1', zoneX - 2.6, zoneZ - 4.0),
    mkCone('c2', zoneX + 2.6, zoneZ - 4.0),
  ];

  // Scenic distant parked cars (well clear of driving line)
  if (slot >= 1) {
    obstacles.push(mkParkedCar('p1', -12, 8, 0, id + 1));
    obstacles.push(mkParkedCar('p2', 12, 8, 0, id + 2));
  }
  if (slot >= 2) {
    obstacles.push(mkParkedCar('p3', -12, 16, Math.PI, id + 3));
    obstacles.push(mkParkedCar('p4', 12, 16, Math.PI, id + 4));
  }
  if (slot >= 5) {
    // Adjacent parked car leaving wide clearance
    obstacles.push(mkParkedCar('p5', zoneX + (zoneAngle > 0 ? 0 : -4.4), zoneZ + (zoneAngle > 0 ? -4.2 : 0), zoneAngle, id + 5));
  }

  return {
    id,
    tier: 1,
    tierName: 'Basic Parking',
    title: slot === 0 ? 'First Forward Bay' : slot < 4 ? `Open Plaza Bay ${slot + 1}` : `Angled Entry ${slot - 3}`,
    description:
      slot === 0
        ? 'Drive straight ahead and stop inside the illuminated bay.'
        : slot < 4
          ? 'Steer smoothly into the marked forward parking space.'
          : 'Turn 90 degrees into the marked side bay without touching cones.',
    theme: 'modern_plaza',
    defaultLighting: 'daylight',
    spawn: { x: 0, z: -4, heading: 0 },
    parkingZone: {
      x: zoneX,
      z: zoneZ,
      width: Math.max(3.1, 3.6 - slot * 0.05),
      length: Math.max(5.8, 6.4 - slot * 0.05),
      heading: zoneAngle,
      allowReverseHeading: true,
      hint: 'forward',
    },
    obstacles,
    arenaWidth: 44,
    arenaLength: 48,
    timeLimit: 70 + slot * 4,
    parTime: 18 + slot * 2.5,
    coinReward: 80 + slot * 10,
  };
}

function buildTier2Level(slot: number, id: number): LevelDef {
  // Reverse Parking into a marked stall between parked vehicles
  const side = slot % 2 === 0 ? -1 : 1;
  const bayX = side * (6.2 + (slot % 3) * 0.6);
  const bayZ = 4 + slot * 1.4;
  // Car spawns slightly past the bay so reversing back-left / back-right feels natural
  const requiredHeading = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
  const obstacles: ObstacleDef[] = [
    mkParkedCar('r_side1', bayX, bayZ - 3.65, requiredHeading, id),
    mkParkedCar('r_side2', bayX, bayZ + 3.65, requiredHeading, id + 2),
    mkCone('r_cone1', -side * 5.2, bayZ - 5.5),
    mkCone('r_cone2', -side * 5.2, bayZ + 5.5),
  ];

  if (slot >= 3) {
    obstacles.push(mkParkedCar('r_opp', -side * 8.5, bayZ + 1.5, -requiredHeading, id + 4));
  }
  if (slot >= 5) {
    obstacles.push(mkBarrier('r_bar', 0, bayZ + 9.5, Math.PI * 0.5, 6.0));
  }

  return {
    id,
    tier: 2,
    tierName: 'Reverse Parking',
    title: `Reverse Stall ${slot + 1}`,
    description: 'Drive past the stall, shift into Reverse, and back neatly between the cars.',
    theme: 'residential',
    defaultLighting: 'daylight',
    spawn: { x: 0, z: -8, heading: 0 },
    parkingZone: {
      x: bayX,
      z: bayZ,
      width: Math.max(2.9, 3.35 - slot * 0.05),
      length: Math.max(5.6, 6.1 - slot * 0.04),
      heading: requiredHeading,
      allowReverseHeading: false,
      hint: 'reverse',
    },
    obstacles,
    arenaWidth: 42,
    arenaLength: 50,
    timeLimit: 75 + slot * 4,
    parTime: 24 + slot * 2.5,
    coinReward: 110 + slot * 12,
  };
}

function buildTier3Level(slot: number, id: number): LevelDef {
  // Parallel Parking along a curb between two vehicles
  const side = slot % 2 === 0 ? -1 : 1;
  const curbX = side * 7.8;
  const bayZ = 6 + slot * 1.1;
  const gap = Math.max(6.4, 7.6 - slot * 0.14);

  const obstacles: ObstacleDef[] = [
    mkParkedCar('par_front', curbX, bayZ + gap * 0.5 + 2.4, 0, id + 1),
    mkParkedCar('par_rear', curbX, bayZ - gap * 0.5 - 2.4, 0, id + 3),
    // Curbside bollards outside the gap
    mkBollard('par_b1', curbX + side * 2.1, bayZ - 3.6),
    mkBollard('par_b2', curbX + side * 2.1, bayZ + 3.6),
    // Opposite row of parked cars for realistic mall aisle
    mkParkedCar('par_opp1', -curbX, bayZ - 6.0, Math.PI, id + 4),
    mkParkedCar('par_opp2', -curbX, bayZ + 6.0, Math.PI, id + 5),
  ];

  if (slot >= 4) {
    obstacles.push(mkCone('par_c1', 0, bayZ - 4.0));
  }

  return {
    id,
    tier: 3,
    tierName: 'Parallel Parking',
    title: `Curbside Parallel ${slot + 1}`,
    description: 'Pull alongside the front car and reverse smoothly into the curbside gap.',
    theme: 'mall',
    defaultLighting: 'daylight',
    spawn: { x: side * 2.6, z: -7.5, heading: 0 },
    parkingZone: {
      x: curbX,
      z: bayZ,
      width: Math.max(2.75, 3.15 - slot * 0.04),
      length: Math.max(5.55, gap - 0.5),
      heading: 0,
      allowReverseHeading: false,
      hint: 'parallel',
    },
    obstacles,
    arenaWidth: 38,
    arenaLength: 52,
    timeLimit: 80 + slot * 4,
    parTime: 28 + slot * 3,
    coinReward: 140 + slot * 14,
  };
}

function buildTier4Level(slot: number, id: number): LevelDef {
  // Obstacle Parking slalom with cones and concrete barriers
  const obstacles: ObstacleDef[] = [
    mkBarrier('ob_b1', -4.5, 0, Math.PI * 0.5, 5.2),
    mkBarrier('ob_b2', 4.5, 8, Math.PI * 0.5, 5.2),
    mkCone('ob_c1', -2.5, -4.5),
    mkCone('ob_c2', 2.5, 4.0),
    mkCone('ob_c3', -2.2, 12.2),
  ];
  if (slot >= 2) {
    obstacles.push(mkBarrier('ob_b3', -4.8, 16, Math.PI * 0.5, 4.8));
    obstacles.push(mkCone('ob_c4', 2.8, 16));
  }
  if (slot >= 4) {
    obstacles.push(mkParkedCar('ob_p1', 9.0, 2.0, 0, id + 2));
    obstacles.push(mkParkedCar('ob_p2', -9.0, 10.5, Math.PI, id + 3));
  }
  const zoneX = slot % 2 === 0 ? 5.2 : -5.2;
  const zoneZ = 21 + (slot % 3) * 1.6;
  obstacles.push(mkCone('ob_zc1', zoneX - 2.3, zoneZ + 2.8));
  obstacles.push(mkCone('ob_zc2', zoneX + 2.3, zoneZ + 2.8));

  return {
    id,
    tier: 4,
    tierName: 'Obstacle Parking',
    title: `Cone Slalom ${slot + 1}`,
    description: 'Weave cleanly through the chicane barriers and cones into the finish bay.',
    theme: 'office_park',
    defaultLighting: 'dusk',
    spawn: { x: 0, z: -11, heading: 0 },
    parkingZone: {
      x: zoneX,
      z: zoneZ,
      width: Math.max(2.85, 3.25 - slot * 0.04),
      length: Math.max(5.55, 6.0 - slot * 0.04),
      heading: slot % 3 === 1 ? Math.PI : 0,
      allowReverseHeading: false,
      hint: slot % 3 === 1 ? 'reverse' : 'forward',
    },
    obstacles,
    arenaWidth: 42,
    arenaLength: 56,
    timeLimit: 75 + slot * 4,
    parTime: 25 + slot * 2.5,
    coinReward: 165 + slot * 15,
  };
}

function buildTier5Level(slot: number, id: number): LevelDef {
  // Underground Multi-Storey Garage with concrete columns and tight bays
  const side = slot % 2 === 0 ? -1 : 1;
  const bayX = side * 8.0;
  const bayZ = 6 + (slot % 4) * 3.8;
  const reqHeading = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;

  const obstacles: ObstacleDef[] = [
    // Structural garage column grid
    mkPillar('ug_p1', -5.6, -2.0, 0.95),
    mkPillar('ug_p2', 5.6, -2.0, 0.95),
    mkPillar('ug_p3', -5.6, 10.5, 0.95),
    mkPillar('ug_p4', 5.6, 10.5, 0.95),
    mkPillar('ug_p5', -5.6, 22.0, 0.95),
    mkPillar('ug_p6', 5.6, 22.0, 0.95),
    // Neighboring parked cars
    mkParkedCar('ug_c1', bayX, bayZ - 3.6, reqHeading, id),
    mkParkedCar('ug_c2', bayX, bayZ + 3.6, reqHeading, id + 2),
    mkParkedCar('ug_c3', -bayX, bayZ - 2.0, -reqHeading, id + 4),
  ];

  if (slot >= 3) {
    obstacles.push(mkBarrier('ug_bar', 0, 2, 0, 2.2));
  }
  if (slot >= 5) {
    obstacles.push(mkCone('ug_cone1', side * 3.2, bayZ - 4.0));
    obstacles.push(mkCone('ug_cone2', side * 3.2, bayZ + 4.0));
  }

  return {
    id,
    tier: 5,
    tierName: 'Underground Parking',
    title: `Garage Level B${Math.floor(slot / 2) + 1}-${(slot % 2) + 1}`,
    description: 'Watch the concrete pillars and steer carefully into the marked underground bay.',
    theme: 'underground',
    defaultLighting: 'garage',
    spawn: { x: 0, z: -11, heading: 0 },
    parkingZone: {
      x: bayX,
      z: bayZ,
      width: Math.max(2.85, 3.2 - slot * 0.04),
      length: Math.max(5.55, 5.95 - slot * 0.03),
      heading: reqHeading,
      allowReverseHeading: slot < 4,
      hint: slot < 4 ? 'forward' : 'reverse',
    },
    obstacles,
    arenaWidth: 28,
    arenaLength: 52,
    timeLimit: 80 + slot * 4,
    parTime: 26 + slot * 2.5,
    coinReward: 195 + slot * 18,
  };
}

function buildTier6Level(slot: number, id: number): LevelDef {
  // Night City Street parking with curbside bays, bollards, and traffic cars
  const side = slot % 2 === 0 ? 1 : -1;
  const bayX = side * 6.8;
  const bayZ = 9 + (slot % 3) * 3.2;
  const obstacles: ObstacleDef[] = [
    mkParkedCar('ct_1', bayX, bayZ - 6.3, 0, id),
    mkParkedCar('ct_2', bayX, bayZ + 6.3, 0, id + 1),
    mkParkedCar('ct_3', -bayX, 3.5, Math.PI, id + 2),
    mkParkedCar('ct_4', -bayX, 12.0, Math.PI, id + 3),
    mkBollard('ct_b1', side * 9.0, 2.0),
    mkBollard('ct_b2', side * 9.0, 16.0),
    mkCone('ct_c1', side * 3.8, -1.5),
  ];

  if (slot >= 3) {
    obstacles.push(mkBarrier('ct_bar', -side * 1.8, 17.5, Math.PI * 0.5, 4.2));
  }
  if (slot >= 5) {
    obstacles.push(mkCone('ct_c2', -side * 1.2, 6.0));
  }

  return {
    id,
    tier: 6,
    tierName: 'City Parking',
    title: `Downtown Block ${slot + 1}`,
    description: 'Park neatly on the lit avenue at night without scraping adjacent city cars.',
    theme: 'city_street',
    defaultLighting: 'night',
    spawn: { x: side * 2.0, z: -10, heading: 0 },
    parkingZone: {
      x: bayX,
      z: bayZ,
      width: Math.max(2.75, 3.05 - slot * 0.03),
      length: Math.max(5.55, 6.1 - slot * 0.05),
      heading: 0,
      allowReverseHeading: false,
      hint: 'parallel',
    },
    obstacles,
    arenaWidth: 26,
    arenaLength: 52,
    timeLimit: 85 + slot * 4,
    parTime: 30 + slot * 2.5,
    coinReward: 230 + slot * 20,
  };
}

function buildTier7Level(slot: number, id: number): LevelDef {
  // Advanced Multi-Level Precision Challenges
  const side = slot % 2 === 0 ? -1 : 1;
  const bayX = side * 7.8;
  const bayZ = 14 + (slot % 3) * 2.2;
  const reqHeading = slot % 3 === 2 ? Math.PI : side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
  const obstacles: ObstacleDef[] = [
    mkPillar('adv_p1', -5.4, -1.0, 0.9),
    mkPillar('adv_p2', 5.4, -1.0, 0.9),
    mkPillar('adv_p3', -5.4, 9.5, 0.9),
    mkPillar('adv_p4', 5.4, 9.5, 0.9),
    mkBarrier('adv_b1', side * 2.4, 4.2, Math.PI * 0.5, 4.0),
    mkBarrier('adv_b2', -side * 2.6, 12.0, Math.PI * 0.5, 4.0),
    mkCone('adv_c1', 0, -3.0),
    mkCone('adv_c2', side * 2.8, 17.5),
    mkParkedCar('adv_car1', bayX, bayZ - 3.55, reqHeading, id),
    mkParkedCar('adv_car2', bayX, bayZ + 3.55, reqHeading, id + 2),
    mkParkedCar('adv_car3', -bayX, 8.0, -reqHeading, id + 4),
  ];

  return {
    id,
    tier: 7,
    tierName: 'Advanced Parking',
    title: `Master Challenge ${slot + 1}`,
    description: 'Tight precision maneuver through pillars and barriers with zero room for error.',
    theme: 'multi_level',
    defaultLighting: 'garage',
    spawn: { x: 0, z: -12, heading: 0 },
    parkingZone: {
      x: bayX,
      z: bayZ,
      width: Math.max(2.65, 2.95 - slot * 0.03),
      length: Math.max(5.45, 5.8 - slot * 0.03),
      heading: reqHeading,
      allowReverseHeading: false,
      hint: 'reverse',
    },
    obstacles,
    arenaWidth: 28,
    arenaLength: 54,
    timeLimit: 90 + slot * 3,
    parTime: 32 + slot * 2.5,
    coinReward: 290 + slot * 25,
    isAdvanced: true,
  };
}

/** Generate all 56 progressively challenging missions (8 per tier × 7 tiers) */
export const ALL_LEVELS: LevelDef[] = (() => {
  const levels: LevelDef[] = [];
  let id = 1;
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier1Level(slot, id++));
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier2Level(slot, id++));
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier3Level(slot, id++));
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier4Level(slot, id++));
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier5Level(slot, id++));
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier6Level(slot, id++));
  for (let slot = 0; slot < 8; slot++) levels.push(buildTier7Level(slot, id++));
  return levels;
})();

/** Expansive Free Drive arena for practicing driving, reversing, and drifting */
export const FREE_DRIVE_LEVEL: LevelDef = {
  id: 0,
  tier: 0,
  tierName: 'Free Drive',
  title: 'City Plaza Roam',
  description: 'Explore the open lot, practice parallel and reverse maneuvers, and test every vehicle.',
  theme: 'modern_plaza',
  defaultLighting: 'daylight',
  spawn: { x: 0, z: -8, heading: 0 },
  parkingZone: {
    x: 0,
    z: 18,
    width: 3.4,
    length: 6.2,
    heading: 0,
    allowReverseHeading: true,
    hint: 'any',
  },
  obstacles: [
    mkParkedCar('fd_1', -18, 6, 0, 0),
    mkParkedCar('fd_2', -18, 12, 0, 1),
    mkParkedCar('fd_3', -18, 18, 0, 2),
    mkParkedCar('fd_4', 18, 6, Math.PI, 3),
    mkParkedCar('fd_5', 18, 12, Math.PI, 4),
    mkParkedCar('fd_6', 18, 18, Math.PI, 5),
    mkCone('fd_c1', -6, 6),
    mkCone('fd_c2', -6, 12),
    mkCone('fd_c3', 6, 6),
    mkCone('fd_c4', 6, 12),
    mkBarrier('fd_b1', -11, -4, 0, 4.0),
    mkBarrier('fd_b2', 11, -4, 0, 4.0),
  ],
  arenaWidth: 74,
  arenaLength: 74,
  timeLimit: 9999,
  parTime: 999,
  coinReward: 0,
};

export function getLevelById(id: number): LevelDef {
  if (id === 0) return FREE_DRIVE_LEVEL;
  return ALL_LEVELS.find((l) => l.id === id) ?? ALL_LEVELS[0];
}
