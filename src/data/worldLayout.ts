import {
  CollectibleDef,
  DistrictDef,
  DistrictId,
  WorldLocation,
} from '../game/types';

export const ROAD_COORDS = [-420, -280, -140, 0, 140, 280, 420] as const;
export const ROAD_WIDTH = 16;
export const ROAD_HALF = ROAD_WIDTH / 2;
export const SIDEWALK_WIDTH = 3.5;
export const LANE_OFFSET = 3.8;
export const WORLD_HALF_EXTENT = 540;
export const CHUNK_SIZE = 200;

export const DISTRICTS: Record<DistrictId, DistrictDef> = {
  downtown: {
    id: 'downtown',
    name: 'Downtown Central',
    subtitle: 'Financial Core & Skyline Plazas',
    center: [0, 0],
    bounds: { minX: -210, maxX: 210, minZ: -210, maxZ: 210 },
    mapColor: '#3f3f46',
    trafficDensity: 1.0,
    pedestrianDensity: 1.0,
  },
  neon: {
    id: 'neon',
    name: 'Neon Strip',
    subtitle: 'Nightlife Boulevard & Arcades',
    center: [0, 350],
    bounds: { minX: -210, maxX: 210, minZ: 210, maxZ: 490 },
    mapColor: '#6d28d9',
    trafficDensity: 0.95,
    pedestrianDensity: 1.0,
  },
  harbor: {
    id: 'harbor',
    name: 'Harbor Port',
    subtitle: 'Freight Docks & Container Yards',
    center: [350, 280],
    bounds: { minX: 210, maxX: 490, minZ: 70, maxZ: 490 },
    mapColor: '#b45309',
    trafficDensity: 0.55,
    pedestrianDensity: 0.35,
    restricted: true,
  },
  coast: {
    id: 'coast',
    name: 'Suncoast Marina',
    subtitle: 'Boardwalk, Palms & Oceanfront',
    center: [350, -210],
    bounds: { minX: 210, maxX: 560, minZ: -490, maxZ: 70 },
    mapColor: '#0284c7',
    trafficDensity: 0.75,
    pedestrianDensity: 0.85,
  },
  suburbs: {
    id: 'suburbs',
    name: 'Oakridge Suburbs',
    subtitle: 'Residential Groves & Parks',
    center: [-350, 140],
    bounds: { minX: -490, maxX: -210, minZ: -210, maxZ: 490 },
    mapColor: '#15803d',
    trafficDensity: 0.5,
    pedestrianDensity: 0.65,
  },
  apex: {
    id: 'apex',
    name: 'Apex Circuit & Ridge',
    subtitle: 'Proving Grounds & Overlook',
    center: [-140, -350],
    bounds: { minX: -490, maxX: 210, minZ: -560, maxZ: -210 },
    mapColor: '#dc2626',
    trafficDensity: 0.4,
    pedestrianDensity: 0.3,
  },
};

export const DISTRICT_LIST: DistrictDef[] = Object.values(DISTRICTS);

export function getDistrictAt(x: number, z: number): DistrictDef {
  if (x >= 210 && z >= 70) return DISTRICTS.harbor;
  if (x >= 210 && z < 70) return DISTRICTS.coast;
  if (z < -210 && x < 210) return DISTRICTS.apex;
  if (x < -210) return DISTRICTS.suburbs;
  if (z >= 210 && x >= -210 && x < 210) return DISTRICTS.neon;
  return DISTRICTS.downtown;
}

export function isOnRoad(x: number, z: number): boolean {
  // Check grid roads within city limits [-440, 440]
  if (Math.abs(x) <= 440) {
    for (let i = 0; i < ROAD_COORDS.length; i++) {
      const r = ROAD_COORDS[i];
      if (Math.abs(z - r) <= ROAD_HALF && Math.abs(x) <= 436) return true;
      if (Math.abs(x - r) <= ROAD_HALF && Math.abs(z) <= 436) return true;
    }
  }
  // Apex Racing Oval in [-350, -70] x [-400, -240]
  if (x >= -390 && x <= -30 && z >= -405 && z <= -235) {
    // Oval track ring
    const cx = -210;
    const cz = -320;
    const dx = (x - cx) / 145;
    const dz = (z - cz) / 60;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist >= 0.72 && dist <= 1.05) return true;
  }
  return false;
}

export function isOnSidewalk(x: number, z: number): boolean {
  if (isOnRoad(x, z)) return false;
  if (Math.abs(x) > 445 || Math.abs(z) > 445) return false;
  for (let i = 0; i < ROAD_COORDS.length; i++) {
    const r = ROAD_COORDS[i];
    if (Math.abs(z - r) <= ROAD_HALF + SIDEWALK_WIDTH && Math.abs(x) <= 440) return true;
    if (Math.abs(x - r) <= ROAD_HALF + SIDEWALK_WIDTH && Math.abs(z) <= 440) return true;
  }
  return false;
}

export function groundHeightAt(x: number, z: number): number {
  // Roads and city interior remain level for clean driving & intersections
  if (x <= 445 && x >= -450 && z <= 450 && z >= -450) {
    return 0;
  }
  // Coastal beach slope east of boardwalk (x > 445)
  if (x > 445) {
    const t = Math.min(1, (x - 445) / 55);
    return -t * 1.4;
  }
  // Scenic ridge hills north-west (z < -450 or x < -450)
  let h = 0;
  if (z < -450) {
    const tz = Math.min(1, (-450 - z) / 110);
    const wave = 0.65 + 0.35 * Math.sin(x * 0.015) * Math.cos(z * 0.02);
    h = Math.max(h, tz * 18 * wave);
  }
  if (x < -450) {
    const tx = Math.min(1, (-450 - x) / 110);
    const wave = 0.6 + 0.4 * Math.cos(z * 0.016);
    h = Math.max(h, tx * 14 * wave);
  }
  if (z > 450) {
    const tz = Math.min(1, (z - 450) / 100);
    h = Math.max(h, tz * 6 * (0.6 + 0.4 * Math.sin(x * 0.02)));
  }
  return h;
}

export interface BuildingBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  height: number;
  districtId: DistrictId;
  style: 'tower' | 'midrise' | 'neon_club' | 'warehouse' | 'container' | 'house' | 'grandstand';
  color: string;
  accentColor: string;
  hasNeonSign?: boolean;
  chunkKey: string;
}

// Deterministic PRNG for repeatable city architecture
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getChunkKey(x: number, z: number): string {
  const cx = Math.floor(x / CHUNK_SIZE);
  const cz = Math.floor(z / CHUNK_SIZE);
  return `${cx},${cz}`;
}

function generateBuildings(): BuildingBox[] {
  const boxes: BuildingBox[] = [];
  const rand = mulberry32(20261202);

  const towerPalette = ['#334155', '#475569', '#1e293b', '#3f3f46', '#27272a', '#52525b'];
  const neonPalette = ['#1e1b4b', '#312e81', '#3b0764', '#18181b'];
  const neonAccents = ['#f43f5e', '#06b6d4', '#a855f7', '#f59e0b', '#10b981'];
  const housePalette = ['#d6d3d1', '#cbd5e1', '#e7e5e4', '#d4d4d8', '#fef3c7'];
  const houseRoofs = ['#7c2d12', '#334155', '#3f3f46', '#991b1b'];
  const containerPalette = ['#dc2626', '#0284c7', '#d97706', '#15803d', '#475569'];

  // Grid blocks sit between consecutive ROAD_COORDS
  for (let bx = 0; bx < ROAD_COORDS.length - 1; bx++) {
    for (let bz = 0; bz < ROAD_COORDS.length - 1; bz++) {
      const roadLeft = ROAD_COORDS[bx];
      const roadRight = ROAD_COORDS[bx + 1];
      const roadTop = ROAD_COORDS[bz];
      const roadBottom = ROAD_COORDS[bz + 1];

      const blockMinX = roadLeft + ROAD_HALF + SIDEWALK_WIDTH + 4;
      const blockMaxX = roadRight - ROAD_HALF - SIDEWALK_WIDTH - 4;
      const blockMinZ = roadTop + ROAD_HALF + SIDEWALK_WIDTH + 4;
      const blockMaxZ = roadBottom - ROAD_HALF - SIDEWALK_WIDTH - 4;
      const midX = (blockMinX + blockMaxX) / 2;
      const midZ = (blockMinZ + blockMaxZ) / 2;

      const district = getDistrictAt(midX, midZ);

      // Keep central spawn plaza open at (0..140, 0..140) corner near (28, 36)
      if (bx === 3 && bz === 3) {
        // Downtown Hub Block — leave western half open as Safehouse Plaza & Garage Forecourt
        boxes.push(
          makeBox(
            `bld_${bx}_${bz}_tower`,
            midX + 18,
            blockMaxX - 4,
            blockMinZ + 4,
            blockMaxZ - 4,
            64,
            'downtown',
            'tower',
            '#1e293b',
            '#f59e0b'
          )
        );
        continue;
      }

      // Keep Apex Racing Circuit area clear of buildings inside the oval block
      if (district.id === 'apex' && midZ > -420 && midZ < -210 && midX > -420 && midX < 0) {
        // Place a sleek grandstand on the northern edge of the circuit block
        if (bx === 1 && bz === 0) {
          boxes.push(
            makeBox(
              `bld_grandstand_${bx}_${bz}`,
              blockMinX + 14,
              blockMaxX - 14,
              blockMinZ + 2,
              blockMinZ + 18,
              14,
              'apex',
              'grandstand',
              '#27272a',
              '#dc2626'
            )
          );
        }
        continue;
      }

      // Keep Dealership courtyard open
      if (bx === 4 && bz === 2) {
        boxes.push(
          makeBox(
            `bld_${bx}_${bz}_showroom`,
            midX + 16,
            blockMaxX - 4,
            blockMinZ + 6,
            blockMaxZ - 16,
            16,
            district.id,
            'midrise',
            '#27272a',
            '#38bdf8'
          )
        );
        continue;
      }

      if (district.id === 'downtown') {
        // 4 quadrant towers/midrises per block with central alley
        const subOffsets = [
          [blockMinX, midX - 5, blockMinZ, midZ - 5],
          [midX + 5, blockMaxX, blockMinZ, midZ - 5],
          [blockMinX, midX - 5, midZ + 5, blockMaxZ],
          [midX + 5, blockMaxX, midZ + 5, blockMaxZ],
        ];
        subOffsets.forEach(([x0, x1, z0, z1], idx) => {
          const inset = 3 + rand() * 5;
          const height = 28 + rand() * 68;
          const color = towerPalette[Math.floor(rand() * towerPalette.length)];
          boxes.push(
            makeBox(
              `bld_${bx}_${bz}_${idx}`,
              x0 + inset,
              x1 - inset,
              z0 + inset,
              z1 - inset,
              height,
              'downtown',
              height > 48 ? 'tower' : 'midrise',
              color,
              '#38bdf8'
            )
          );
        });
      } else if (district.id === 'neon') {
        const subOffsets = [
          [blockMinX, midX - 6, blockMinZ, midZ - 6],
          [midX + 6, blockMaxX, blockMinZ, midZ - 6],
          [blockMinX, midX - 6, midZ + 6, blockMaxZ],
          [midX + 6, blockMaxX, midZ + 6, blockMaxZ],
        ];
        subOffsets.forEach(([x0, x1, z0, z1], idx) => {
          const inset = 4 + rand() * 4;
          const height = 20 + rand() * 38;
          const color = neonPalette[Math.floor(rand() * neonPalette.length)];
          const accent = neonAccents[Math.floor(rand() * neonAccents.length)];
          boxes.push(
            makeBox(
              `bld_${bx}_${bz}_${idx}`,
              x0 + inset,
              x1 - inset,
              z0 + inset,
              z1 - inset,
              height,
              'neon',
              'neon_club',
              color,
              accent,
              true
            )
          );
        });
      } else if (district.id === 'harbor') {
        // Warehouses & stacked container rows
        if (rand() > 0.4) {
          boxes.push(
            makeBox(
              `bld_${bx}_${bz}_wh`,
              blockMinX + 6,
              midX - 6,
              blockMinZ + 8,
              blockMaxZ - 8,
              14 + rand() * 6,
              'harbor',
              'warehouse',
              '#3f3f46',
              '#f59e0b'
            )
          );
        }
        // Container stacks on eastern side
        for (let c = 0; c < 3; c++) {
          const cz0 = blockMinZ + 10 + c * 32;
          const cCol = containerPalette[Math.floor(rand() * containerPalette.length)];
          boxes.push(
            makeBox(
              `bld_${bx}_${bz}_cont_${c}`,
              midX + 10,
              blockMaxX - 10,
              cz0,
              cz0 + 18,
              6 + Math.floor(rand() * 2) * 3.5,
              'harbor',
              'container',
              cCol,
              '#e4e4e7'
            )
          );
        }
      } else if (district.id === 'coast') {
        // Low-rise coastal resorts & cafes leaving beachfront airy
        const subOffsets = [
          [blockMinX + 4, midX - 8, blockMinZ + 4, midZ - 8],
          [midX + 8, blockMaxX - 12, midZ + 8, blockMaxZ - 8],
        ];
        subOffsets.forEach(([x0, x1, z0, z1], idx) => {
          const height = 10 + rand() * 14;
          boxes.push(
            makeBox(
              `bld_${bx}_${bz}_${idx}`,
              x0,
              x1,
              z0,
              z1,
              height,
              'coast',
              'midrise',
              '#e2e8f0',
              '#0ea5e9'
            )
          );
        });
      } else if (district.id === 'suburbs') {
        // 4 cozy suburban homes per block with yards
        const subOffsets = [
          [blockMinX + 6, midX - 10, blockMinZ + 6, midZ - 10],
          [midX + 10, blockMaxX - 6, blockMinZ + 6, midZ - 10],
          [blockMinX + 6, midX - 10, midZ + 10, blockMaxZ - 6],
          [midX + 10, blockMaxX - 6, midZ + 10, blockMaxZ - 6],
        ];
        subOffsets.forEach(([x0, x1, z0, z1], idx) => {
          // Leave occasional park block green
          if (bx === 0 && bz === 3 && idx % 2 === 0) return;
          const hColor = housePalette[Math.floor(rand() * housePalette.length)];
          const rColor = houseRoofs[Math.floor(rand() * houseRoofs.length)];
          boxes.push(
            makeBox(
              `bld_${bx}_${bz}_${idx}`,
              x0 + 4,
              x1 - 4,
              z0 + 4,
              z1 - 4,
              6.5 + rand() * 3.5,
              'suburbs',
              'house',
              hColor,
              rColor
            )
          );
        });
      } else {
        // Apex outer industrial/test hangars
        boxes.push(
          makeBox(
            `bld_${bx}_${bz}_hangar`,
            blockMinX + 10,
            midX - 8,
            blockMinZ + 10,
            midZ - 8,
            11 + rand() * 8,
            'apex',
            'warehouse',
            '#27272a',
            '#ef4444'
          )
        );
      }
    }
  }

  return boxes;
}

function makeBox(
  id: string,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  height: number,
  districtId: DistrictId,
  style: BuildingBox['style'],
  color: string,
  accentColor: string,
  hasNeonSign = false
): BuildingBox {
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  return {
    id,
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: cx,
    centerZ: cz,
    width: Math.max(4, maxX - minX),
    depth: Math.max(4, maxZ - minZ),
    height,
    districtId,
    style,
    color,
    accentColor,
    hasNeonSign,
    chunkKey: getChunkKey(cx, cz),
  };
}

export const BUILDING_BOXES: BuildingBox[] = generateBuildings();

export const WORLD_LOCATIONS: WorldLocation[] = [
  {
    id: 'loc_downtown_garage',
    type: 'garage',
    name: 'Meridian Central Garage',
    districtId: 'downtown',
    x: 34,
    z: 36,
    radius: 7.5,
    promptText: 'Open Garage & Vehicle Tuning',
  },
  {
    id: 'loc_coast_dealership',
    type: 'dealership',
    name: 'Suncoast Auto Gallery',
    districtId: 'coast',
    x: 174,
    z: -38,
    radius: 7.5,
    promptText: 'Browse Vehicle Dealership',
  },
  {
    id: 'loc_neon_wardrobe',
    type: 'wardrobe',
    name: 'Vanguard Threads Boutique',
    districtId: 'neon',
    x: -36,
    z: 248,
    radius: 6.5,
    promptText: 'Customize Character Outfit',
  },
  {
    id: 'loc_harbor_repair',
    type: 'repair',
    name: 'Harbor Express Service Bay',
    districtId: 'harbor',
    x: 246,
    z: 184,
    radius: 7.5,
    promptText: 'Repair Active Vehicle ($150)',
  },
  {
    id: 'loc_suburbs_repair',
    type: 'repair',
    name: 'Oakridge Pit Stop',
    districtId: 'suburbs',
    x: -244,
    z: 112,
    radius: 7.5,
    promptText: 'Repair Active Vehicle ($150)',
  },
  {
    id: 'loc_mission_story1',
    type: 'mission_hub',
    name: 'Dispatch: First Wheels',
    districtId: 'downtown',
    x: 16,
    z: 22,
    radius: 6.0,
    promptText: 'Start Mission: First Wheels',
    missionId: 'mission_first_wheels',
  },
  {
    id: 'loc_mission_courier',
    type: 'mission_hub',
    name: 'Contract: Neon Courier',
    districtId: 'neon',
    x: 24,
    z: 312,
    radius: 6.0,
    promptText: 'Start Mission: Neon Courier',
    missionId: 'mission_neon_courier',
  },
  {
    id: 'loc_mission_coast',
    type: 'mission_hub',
    name: 'Time Trial: Suncoast Dash',
    districtId: 'coast',
    x: 418,
    z: -140,
    radius: 6.5,
    promptText: 'Start Race: Suncoast Dash',
    missionId: 'mission_coastal_trial',
  },
  {
    id: 'loc_mission_apex',
    type: 'mission_hub',
    name: 'Circuit: Apex Sprint',
    districtId: 'apex',
    x: -210,
    z: -258,
    radius: 6.5,
    promptText: 'Start Race: Apex Circuit Sprint',
    missionId: 'mission_apex_sprint',
  },
  {
    id: 'loc_mission_heat',
    type: 'mission_hub',
    name: 'Escape: Harbor Heat',
    districtId: 'harbor',
    x: 318,
    z: 280,
    radius: 6.5,
    promptText: 'Start Mission: Harbor Heat',
    missionId: 'mission_heat_evasion',
  },
  {
    id: 'loc_mission_ridge',
    type: 'mission_hub',
    name: 'Expedition: Ridge Overlook',
    districtId: 'apex',
    x: -380,
    z: -140,
    radius: 6.5,
    promptText: 'Start Mission: Ridge Summit Run',
    missionId: 'mission_ridge_run',
  },
];

export const COLLECTIBLES: CollectibleDef[] = [
  { id: 'col_01', name: 'Skyline Crest', districtId: 'downtown', x: 0, z: -70, rewardCash: 500 },
  { id: 'col_02', name: 'Metro Fountain', districtId: 'downtown', x: -65, z: 65, rewardCash: 500 },
  { id: 'col_03', name: 'Neon Arcade Emblem', districtId: 'neon', x: 70, z: 350, rewardCash: 500 },
  { id: 'col_04', name: 'Midnight Club Token', districtId: 'neon', x: -75, z: 410, rewardCash: 500 },
  { id: 'col_05', name: 'Crane Yard Key', districtId: 'harbor', x: 350, z: 350, rewardCash: 650 },
  { id: 'col_06', name: 'Drydock Stamp', districtId: 'harbor', x: 415, z: 210, rewardCash: 650 },
  { id: 'col_07', name: 'Boardwalk Pearl', districtId: 'coast', x: 458, z: -60, rewardCash: 500 },
  { id: 'col_08', name: 'Marina Lighthouse', districtId: 'coast', x: 456, z: -280, rewardCash: 500 },
  { id: 'col_09', name: 'Oakridge Park Token', districtId: 'suburbs', x: -350, z: 70, rewardCash: 500 },
  { id: 'col_10', name: 'Suburban Cul-de-sac', districtId: 'suburbs', x: -350, z: 340, rewardCash: 500 },
  { id: 'col_11', name: 'Apex Paddock Trophy', districtId: 'apex', x: -210, z: -320, rewardCash: 750 },
  { id: 'col_12', name: 'Summit Vista Marker', districtId: 'apex', x: -340, z: -485, rewardCash: 1000 },
];

export interface ParkedVehicleSpawn {
  id: string;
  specId: string;
  x: number;
  z: number;
  yaw: number;
  paint?: string;
}

export const INITIAL_WORLD_VEHICLES: ParkedVehicleSpawn[] = [
  { id: 'veh_player_starter', specId: 'meridian_sedan', x: 18, z: 12, yaw: 0 },
  { id: 'veh_downtown_hatch', specId: 'volt_hatch', x: -16, z: -130, yaw: Math.PI / 2 },
  { id: 'veh_neon_coupe', specId: 'kuro_coupe', x: 14, z: 270, yaw: 0 },
  { id: 'veh_coast_super', specId: 'valkyrie_hyper', x: 410, z: -128, yaw: Math.PI },
  { id: 'veh_harbor_pickup', specId: 'hauler_pickup', x: 292, z: 268, yaw: -Math.PI / 2 },
  { id: 'veh_suburbs_suv', specId: 'atlas_suv', x: -270, z: 130, yaw: Math.PI / 2 },
  { id: 'veh_apex_gtr', specId: 'apex_gtr', x: -195, z: -256, yaw: Math.PI / 2 },
  { id: 'veh_ridge_4x4', specId: 'terra_4x4', x: -395, z: -152, yaw: 0 },
];
