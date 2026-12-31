export type VehicleId = 'hatchback' | 'sedan' | 'suv' | 'sports' | 'luxury';

export type WheelStyleId = 'standard' | 'sport5' | 'multispoke' | 'aero';

export type GameMode = 'career' | 'freedrive' | 'timechallenge' | 'advanced';

export type CameraMode = 'chase' | 'cockpit' | 'bumper' | 'topdown';

export type LightingPreset = 'daylight' | 'dusk' | 'night' | 'garage';

export type EnvironmentTheme =
  | 'modern_plaza'
  | 'underground'
  | 'mall'
  | 'residential'
  | 'city_street'
  | 'office_park'
  | 'multi_level';

export type ControlStyle = 'buttons' | 'wheel';

export type TransmissionMode = 'auto' | 'manual';

export type AppScreen =
  | 'title'
  | 'garage'
  | 'levels'
  | 'playing'
  | 'paused'
  | 'results'
  | 'settings'
  | 'exit';

export interface VehicleUpgradeLevels {
  engine: number; // 0..3
  brakes: number; // 0..3
  handling: number; // 0..3
}

export interface VehicleCustomization {
  paintColor: string;
  wheelStyle: WheelStyleId;
  upgrades: VehicleUpgradeLevels;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  category: string;
  price: number;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  cabinHeight: number;
  cabinLengthRatio: number;
  hoodRatio: number;
  groundClearance: number;
  maxSpeed: number; // m/s
  maxReverseSpeed: number; // m/s
  acceleration: number; // m/s^2
  brakeForce: number; // m/s^2
  maxSteerAngle: number; // radians
  steerSpeed: number; // rad/s
  grip: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  defaultColor: string;
  stats: {
    speed: number; // 0..100
    handling: number; // 0..100
    braking: number; // 0..100
    size: number; // 0..100
  };
}

export interface PaintSwatch {
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export type ObstacleType =
  | 'cone'
  | 'barrier'
  | 'wall'
  | 'pillar'
  | 'parked_car'
  | 'curb'
  | 'bollard';

export interface ObstacleDef {
  id: string;
  type: ObstacleType;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  rotation: number; // radians around Y
  color?: string;
  vehicleKind?: VehicleId;
  radius?: number; // for circular colliders (cones, bollards, pillars)
}

export interface ParkingZoneDef {
  x: number;
  z: number;
  width: number;
  length: number;
  heading: number; // required front-of-car heading in radians
  allowReverseHeading?: boolean;
  hint: 'forward' | 'reverse' | 'parallel' | 'any';
}

export interface LevelDef {
  id: number;
  tier: number; // 1..7
  tierName: string;
  title: string;
  description: string;
  theme: EnvironmentTheme;
  defaultLighting: LightingPreset;
  spawn: { x: number; z: number; heading: number };
  parkingZone: ParkingZoneDef;
  obstacles: ObstacleDef[];
  arenaWidth: number;
  arenaLength: number;
  timeLimit: number; // seconds
  parTime: number; // seconds for 3-star pacing
  coinReward: number;
  isAdvanced?: boolean;
}

export interface CarState {
  x: number;
  z: number;
  heading: number;
  speed: number; // signed longitudinal velocity (m/s)
  vx: number;
  vz: number;
  steerAngle: number; // current front wheel angle (radians)
  wheelSpin: number; // cumulative wheel rotation (radians)
  gear: number; // -1 = R, 0 = N, 1..5 = forward gears
  rpm: number; // 0..1 normalized
  pitch: number; // suspension squat/dive (rad)
  roll: number; // suspension body roll (rad)
  pitchVel: number;
  rollVel: number;
  bounce: number; // vertical suspension offset
  bounceVel: number;
  braking: boolean;
  handbraking: boolean;
  reversing: boolean;
  throttle: number;
  damage: number; // 0..100
  steeringSmoothness: number; // 0..100 running metric
  lastSteerInput: number;
}

export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  handbrake: boolean;
  reverseGear?: boolean; // when true in auto mode or manual toggle
  shiftUp?: boolean;
  shiftDown?: boolean;
}

export interface CollisionEvent {
  obstacleId: string;
  obstacleType: ObstacleType;
  impactSpeed: number;
  normalX: number;
  normalZ: number;
  contactX: number;
  contactZ: number;
}

export interface ParkingStatus {
  inside: boolean;
  positionError: number; // meters
  angleErrorDeg: number; // degrees
  alignmentScore: number; // 0..100
  speedOk: boolean;
  wrongDirection: boolean;
  distanceToZone: number;
  progress: number; // 0..1 hold fill
  completed: boolean;
}

export interface ScoringResult {
  passed: boolean;
  stars: 0 | 1 | 2 | 3;
  timeTaken: number;
  collisions: number;
  accuracy: number; // 0..100
  alignment: number; // 0..100
  smoothness: number; // 0..100
  coinsEarned: number;
  reason?: 'parked' | 'time_up';
}

export interface LevelProgress {
  stars: number; // 0..3
  bestTime: number | null;
  bestAccuracy: number;
}

export interface SettingsState {
  transmission: TransmissionMode;
  controlStyle: ControlStyle;
  lighting: LightingPreset;
  cameraSensitivity: number; // 0.5..1.5
  volume: number; // 0..1
  muted: boolean;
  showOnScreenControls: boolean;
}

export interface SaveData {
  coins: number;
  selectedVehicle: VehicleId;
  unlockedVehicles: VehicleId[];
  customizations: Record<VehicleId, VehicleCustomization>;
  levelProgress: Record<number, LevelProgress>;
  highestUnlockedLevel: number;
  settings: SettingsState;
}

export interface HudSnapshot {
  speedKmh: number;
  gearLabel: string;
  rpm: number;
  timeRemaining: number;
  elapsedTime: number;
  collisions: number;
  damage: number;
  distanceToZone: number;
  alignmentScore: number;
  parkingProgress: number;
  parkingState: 'far' | 'approaching' | 'aligning' | 'hold' | 'wrong_dir' | 'parked';
  cameraMode: CameraMode;
  braking: boolean;
  reversing: boolean;
  handbraking: boolean;
  steerAngle: number;
  levelId: number;
  levelTitle: string;
  hintText: string;
  carX: number;
  carZ: number;
  carHeading: number;
  zoneX: number;
  zoneZ: number;
  zoneHeading: number;
  collisionFlash: number;
}
