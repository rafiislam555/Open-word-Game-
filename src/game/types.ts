export enum GameScreen {
  BootError = 'BOOT_ERROR',
  Title = 'TITLE',
  Loading = 'LOADING',
  Playing = 'PLAYING',
  Paused = 'PAUSED',
  Map = 'MAP',
  Garage = 'GARAGE',
  Wardrobe = 'WARDROBE',
  Missions = 'MISSIONS',
  Settings = 'SETTINGS',
  Results = 'RESULTS',
}

export enum ControlMode {
  OnFoot = 'ON_FOOT',
  EnteringVehicle = 'ENTERING_VEHICLE',
  Driving = 'DRIVING',
  ExitingVehicle = 'EXITING_VEHICLE',
}

export enum WeatherType {
  Clear = 'clear',
  Cloudy = 'cloudy',
  Rain = 'rain',
  Fog = 'fog',
}

export enum QualityPreset {
  Low = 'low',
  Medium = 'medium',
  High = 'high',
  Ultra = 'ultra',
}

export enum VehicleCategory {
  Hatchback = 'Compact Hatchback',
  Sedan = 'Sedan',
  PerformanceSedan = 'Performance Sedan',
  SUV = 'SUV',
  OffRoad = 'Off-Road 4x4',
  SportsCoupe = 'Sports Coupe',
  Supercar = 'Supercar',
  Pickup = 'Utility Pickup',
  Police = 'Police Interceptor',
}

export type FinishType = 'metallic' | 'gloss' | 'matte';

export interface VehicleUpgradeLevels {
  engine: number; // 0..3
  brakes: number; // 0..3
  suspension: number; // 0..3
  tires: number; // 0..3
}

export interface VehicleCustomization {
  paintColor: string;
  accentColor: string;
  finish: FinishType;
  rimStyle: 'sport' | 'classic' | 'offroad' | 'turbine';
  upgrades: VehicleUpgradeLevels;
}

export interface VehicleSpec {
  id: string;
  name: string;
  brand: string;
  category: VehicleCategory;
  price: number;
  description: string;
  isPlayerPurchasable: boolean;
  dimensions: {
    width: number;
    height: number;
    length: number;
    wheelRadius: number;
    wheelWidth: number;
    wheelbase: number;
    trackWidth: number;
    groundClearance: number;
  };
  physics: {
    mass: number;
    maxEngineForce: number;
    maxSpeedKmh: number;
    reverseSpeedKmh: number;
    brakeForce: number;
    handbrakeGripFactor: number;
    steerAngleMax: number;
    steerSpeed: number;
    lateralGrip: number;
    suspensionStiffness: number;
    rollAmount: number;
    pitchAmount: number;
    offroadPenalty: number; // 0 = great offroad, 0.45 = street car slows down on grass
    gears: number;
  };
  defaultPaint: string;
  defaultAccent: string;
  bodyStyle: 'hatch' | 'sedan' | 'coupe' | 'suv' | 'offroad' | 'supercar' | 'pickup' | 'police';
  statRatings: {
    speed: number; // 1..100
    acceleration: number;
    handling: number;
    durability: number;
  };
}

export interface OwnedVehicleRecord {
  specId: string;
  customization: VehicleCustomization;
  health: number; // 0..100
}

export interface PlayerAppearance {
  jacketId: string;
  jacketColor: string;
  pantsColor: string;
  shoeColor: string;
  skinTone: string;
  hairColor: string;
  hatId: 'none' | 'cap' | 'beanie' | 'visor';
  glasses: boolean;
}

export type DistrictId =
  | 'downtown'
  | 'neon'
  | 'harbor'
  | 'coast'
  | 'suburbs'
  | 'apex';

export interface DistrictDef {
  id: DistrictId;
  name: string;
  subtitle: string;
  center: [number, number];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  mapColor: string;
  trafficDensity: number;
  pedestrianDensity: number;
  restricted?: boolean;
}

export type LocationType =
  | 'garage'
  | 'dealership'
  | 'wardrobe'
  | 'repair'
  | 'mission_hub'
  | 'viewpoint';

export interface WorldLocation {
  id: string;
  type: LocationType;
  name: string;
  districtId: DistrictId;
  x: number;
  z: number;
  radius: number;
  promptText: string;
  missionId?: string;
}

export interface CollectibleDef {
  id: string;
  name: string;
  districtId: DistrictId;
  x: number;
  z: number;
  rewardCash: number;
}

export type ObjectiveType =
  | 'reach_location'
  | 'enter_vehicle'
  | 'deliver_package'
  | 'checkpoints'
  | 'evade_police';

export interface MissionCheckpoint {
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface MissionStep {
  id: string;
  type: ObjectiveType;
  description: string;
  targetX?: number;
  targetZ?: number;
  radius?: number;
  checkpoints?: MissionCheckpoint[];
  requiredWantedClear?: boolean;
}

export interface MissionDef {
  id: string;
  title: string;
  category: 'story' | 'delivery' | 'race' | 'pursuit';
  districtId: DistrictId;
  startX: number;
  startZ: number;
  summary: string;
  timeLimitSec?: number;
  triggerWantedLevel?: number;
  rewardCash: number;
  rewardXp: number;
  steps: MissionStep[];
  unlockVehicleId?: string;
}

export type MissionProgressStatus = 'available' | 'completed';

export interface MissionResultSummary {
  missionId: string;
  title: string;
  success: boolean;
  reason: string;
  timeElapsedSec: number;
  rewardCash: number;
  rewardXp: number;
  firstTimeBonus: boolean;
}

export interface GameSettings {
  graphics: {
    preset: QualityPreset;
    shadows: boolean;
    trafficDensity: number; // 0.3..1.0
    pedestrianDensity: number; // 0.3..1.0
    viewDistance: number; // 220..520
    timeCycleSpeed: number; // 0..3
  };
  audio: {
    master: number;
    engine: number;
    effects: number;
    ambience: number;
    ui: number;
    muted: boolean;
  };
  controls: {
    mouseSensitivity: number;
    invertY: boolean;
    toggleSprint: boolean;
    cameraShake: number; // 0..1
    steeringAssist: boolean;
  };
  gameplay: {
    speedUnit: 'kmh' | 'mph';
    showMinimap: boolean;
    showControlHints: boolean;
    hudScale: number;
  };
}

export interface PlayerStats {
  playtimeSec: number;
  distanceDrivenM: number;
  distanceWalkedM: number;
  missionsCompleted: number;
  collectiblesFound: number;
  pursuitsEvaded: number;
}

export interface SaveSlotData {
  slotId: string;
  version: number;
  label: string;
  savedAt: number;
  checksum: string;
  playerPos: [number, number, number];
  playerYaw: number;
  cash: number;
  xp: number;
  activeVehicleId: string;
  ownedVehicles: OwnedVehicleRecord[];
  appearance: PlayerAppearance;
  completedMissions: string[];
  collectedIds: string[];
  discoveredDistricts: DistrictId[];
  timeOfDay: number; // 0..24
  weather: WeatherType;
  stats: PlayerStats;
}

export interface SaveSlotMeta {
  slotId: string;
  label: string;
  savedAt: number;
  cash: number;
  missionsCompleted: number;
  playtimeSec: number;
  corrupted?: boolean;
}

export interface InteractionPromptState {
  id: string;
  label: string;
  sublabel?: string;
  keyHint: string;
  type: 'vehicle' | 'location' | 'mission' | 'collectible';
}

export interface HudSnapshot {
  controlMode: ControlMode;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  stamina: number; // 0..100
  health: number; // 0..100
  cash: number;
  xp: number;
  districtId: DistrictId;
  districtName: string;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  speedKmh: number;
  rpm: number; // 800..8000
  gear: number; // -1 = R, 0 = N, 1..6
  vehicleName: string;
  vehicleHealth: number;
  headlightsOn: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  cameraModeName: string;
  wantedLevel: number; // 0..5
  wantedState: 'none' | 'pursuit' | 'searching' | 'cooldown';
  wantedSearchProgress: number; // 0..1
  activeMission: {
    id: string;
    title: string;
    stepDescription: string;
    stepIndex: number;
    totalSteps: number;
    timeRemainingSec: number | null;
    targetX: number | null;
    targetZ: number | null;
    checkpointProgress?: string;
  } | null;
  waypoint: [number, number] | null;
  interactionPrompt: InteractionPromptState | null;
  toastMessage: string | null;
  fps: number;
  pointerLocked: boolean;
  nearbyVehicleId: string | null;
}

export interface CapabilityReport {
  webgl2Supported: boolean;
  isSoftwareGl: boolean;
  rendererName: string;
  maxTextureSize: number;
  recommendedPreset: QualityPreset;
  isTouchDevice: boolean;
  warnings: string[];
}
