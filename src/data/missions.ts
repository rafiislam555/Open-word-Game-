import { MissionDef } from '../game/types';

export const MISSIONS: MissionDef[] = [
  {
    id: 'mission_first_wheels',
    title: 'First Wheels',
    category: 'story',
    districtId: 'downtown',
    startX: 16,
    startZ: 22,
    summary:
      'Get behind the wheel of a vehicle parked on Central Ave and drive to Meridian Central Garage to register your ride.',
    rewardCash: 1200,
    rewardXp: 250,
    steps: [
      {
        id: 'fw_enter',
        type: 'enter_vehicle',
        description: 'Enter any nearby vehicle ([E] beside driver door)',
      },
      {
        id: 'fw_drive',
        type: 'reach_location',
        description: 'Drive to Meridian Central Garage',
        targetX: 34,
        targetZ: 36,
        radius: 10,
      },
    ],
  },
  {
    id: 'mission_neon_courier',
    title: 'Neon Courier',
    category: 'delivery',
    districtId: 'neon',
    startX: 24,
    startZ: 312,
    summary:
      'High-priority synth-core parcel bound for Harbor Port. Beat the 75-second dispatch window.',
    timeLimitSec: 75,
    rewardCash: 1800,
    rewardXp: 350,
    steps: [
      {
        id: 'nc_pickup',
        type: 'deliver_package',
        description: 'Pick up the parcel at Neon Plaza',
        targetX: -140,
        targetZ: 280,
        radius: 11,
      },
      {
        id: 'nc_drop',
        type: 'deliver_package',
        description: 'Deliver parcel to Harbor Dock Gate 4',
        targetX: 280,
        targetZ: 280,
        radius: 12,
      },
    ],
  },
  {
    id: 'mission_coastal_trial',
    title: 'Suncoast Dash',
    category: 'race',
    districtId: 'coast',
    startX: 418,
    startZ: -140,
    summary:
      'Sprint north along Suncoast Boulevard and carve back downtown through 6 timed checkpoints.',
    timeLimitSec: 95,
    rewardCash: 2400,
    rewardXp: 450,
    steps: [
      {
        id: 'ct_gates',
        type: 'checkpoints',
        description: 'Clear all coastal time-trial gates',
        checkpoints: [
          { x: 420, z: -280, radius: 14, label: 'Boardwalk North' },
          { x: 420, z: -420, radius: 14, label: 'Marina Headland' },
          { x: 280, z: -420, radius: 14, label: 'Bayfront Curve' },
          { x: 140, z: -280, radius: 14, label: 'Midtown Overpass' },
          { x: 140, z: -140, radius: 14, label: 'Skyline Straight' },
          { x: 280, z: -140, radius: 15, label: 'Suncoast Finish' },
        ],
      },
    ],
  },
  {
    id: 'mission_apex_sprint',
    title: 'Apex Circuit Sprint',
    category: 'race',
    districtId: 'apex',
    startX: -210,
    startZ: -258,
    summary:
      'Clock a clean hot-lap around the Apex Proving Grounds oval against the 55-second benchmark.',
    timeLimitSec: 55,
    rewardCash: 2800,
    rewardXp: 520,
    steps: [
      {
        id: 'ap_lap',
        type: 'checkpoints',
        description: 'Complete the Apex Oval lap checkpoints',
        checkpoints: [
          { x: -100, z: -272, radius: 15, label: 'Turn 1' },
          { x: -75, z: -320, radius: 15, label: 'East Hairpin' },
          { x: -140, z: -375, radius: 15, label: 'Backstretch' },
          { x: -310, z: -365, radius: 15, label: 'West Chicane' },
          { x: -345, z: -315, radius: 15, label: 'Final Apex' },
          { x: -210, z: -262, radius: 16, label: 'Finish Line' },
        ],
      },
    ],
  },
  {
    id: 'mission_heat_evasion',
    title: 'Harbor Heat',
    category: 'pursuit',
    districtId: 'harbor',
    startX: 318,
    startZ: 280,
    summary:
      'Security sensors tripped at the Freight Yard. Break police line-of-sight and cool off your Wanted Level.',
    triggerWantedLevel: 2,
    rewardCash: 3200,
    rewardXp: 650,
    steps: [
      {
        id: 'he_evade',
        type: 'evade_police',
        description: 'Escape the harbor and lose all police units until Wanted clears',
        requiredWantedClear: true,
      },
    ],
  },
  {
    id: 'mission_ridge_run',
    title: 'Ridge Summit Run',
    category: 'story',
    districtId: 'apex',
    startX: -380,
    startZ: -140,
    summary:
      'Climb off-road into the northern Ridge Hills to reach the scenic Vista Overlook.',
    timeLimitSec: 90,
    rewardCash: 2200,
    rewardXp: 400,
    steps: [
      {
        id: 'rr_drive',
        type: 'reach_location',
        description: 'Drive up the northern ridge to the Summit Vista',
        targetX: -340,
        targetZ: -485,
        radius: 16,
      },
    ],
  },
];

export const MISSION_MAP: Record<string, MissionDef> = Object.fromEntries(
  MISSIONS.map((m) => [m.id, m])
);
