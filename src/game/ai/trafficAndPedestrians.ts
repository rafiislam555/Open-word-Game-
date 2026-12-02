import * as THREE from 'three';
import {
  LANE_OFFSET,
  ROAD_COORDS,
  ROAD_HALF,
  groundHeightAt,
} from '../../data/worldLayout';
import { VEHICLE_SPECS, createDefaultCustomization } from '../../data/vehicles';
import { DEFAULT_APPEARANCE } from '../../data/wardrobe';
import { buildCharacterMesh, CharacterRig } from '../../rendering/characterMesh';
import { buildVehicleMesh, VehicleRig } from '../../rendering/vehicleMesh';
import { hasLineOfSight, resolveCircleVsBuildings, CircleCollisionResult } from '../physics/collision';

export interface TrafficAgent {
  id: string;
  rig: VehicleRig;
  x: number;
  z: number;
  yaw: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  roadCoord: number;
  speed: number;
  maxSpeed: number;
  specId: string;
  stunTimer: number;
}

export interface PedestrianAgent {
  rig: CharacterRig;
  x: number;
  z: number;
  yaw: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  sidewalkCoord: number;
  speed: number;
  fleeTimer: number;
  fleeAngle: number;
  pauseTimer: number;
  phaseOffset: number;
}

export interface PoliceAgent {
  id: string;
  rig: VehicleRig;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  active: boolean;
  flashPhase: number;
  stuckTimer: number;
}

const TRAFFIC_SPEC_POOL = [
  'meridian_sedan',
  'volt_hatch',
  'atlas_suv',
  'hauler_pickup',
  'apex_gtr',
];
const TRAFFIC_PAINTS = ['#e4e4e7', '#3f3f46', '#0284c7', '#b91c1c', '#d97706', '#15803d', '#18181b'];
const JACKET_COLORS = ['#1e293b', '#991b1b', '#0369a1', '#3f3f46', '#b45309', '#4c1d95'];

const _colOut: CircleCollisionResult = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };

export class WorldAISystem {
  public traffic: TrafficAgent[] = [];
  public pedestrians: PedestrianAgent[] = [];
  public police: PoliceAgent[] = [];
  public signalTimer = 0;
  public nsGreen = true;
  public yellowPhase = false;

  private root = new THREE.Group();

  constructor(
    scene: THREE.Scene,
    isSoftwareGl: boolean,
    contactShadowTex: THREE.Texture,
    headlightGlowTex: THREE.Texture
  ) {
    scene.add(this.root);

    // Spawn 16 pooled traffic vehicles distributed across roads
    for (let i = 0; i < 16; i++) {
      const specId = TRAFFIC_SPEC_POOL[i % TRAFFIC_SPEC_POOL.length];
      const spec = VEHICLE_SPECS[specId];
      const cust = createDefaultCustomization(specId);
      cust.paintColor = TRAFFIC_PAINTS[i % TRAFFIC_PAINTS.length];
      const rig = buildVehicleMesh(spec, cust, isSoftwareGl, contactShadowTex, headlightGlowTex);
      this.root.add(rig.root);

      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const roadCoord = ROAD_COORDS[(i * 3) % ROAD_COORDS.length];
      const posAlong = -360 + ((i * 95) % 720);
      const laneSign = dir;
      const x = axis === 'z' ? roadCoord + LANE_OFFSET * laneSign : posAlong;
      const z = axis === 'z' ? posAlong : roadCoord - LANE_OFFSET * laneSign;
      const yaw =
        axis === 'z' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;

      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = yaw;

      this.traffic.push({
        id: `traffic_${i}`,
        rig,
        x,
        z,
        yaw,
        axis,
        dir,
        roadCoord,
        speed: 11,
        maxSpeed: 12 + (i % 4) * 1.8,
        specId,
        stunTimer: 0,
      });
    }

    // Spawn 20 pooled pedestrians along sidewalks
    for (let i = 0; i < 20; i++) {
      const app = {
        ...DEFAULT_APPEARANCE,
        jacketColor: JACKET_COLORS[i % JACKET_COLORS.length],
        pantsColor: i % 2 === 0 ? '#18181b' : '#334155',
        glasses: i % 3 === 0,
        hatId: (i % 5 === 0 ? 'cap' : 'none') as 'none' | 'cap',
      };
      const rig = buildCharacterMesh(app, contactShadowTex);
      this.root.add(rig.root);

      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      const roadCoord = ROAD_COORDS[(i * 2 + 1) % ROAD_COORDS.length];
      const swOffset = (i % 2 === 0 ? 1 : -1) * (ROAD_HALF + 1.8);
      const along = -340 + ((i * 80) % 680);
      const x = axis === 'z' ? roadCoord + swOffset : along;
      const z = axis === 'z' ? along : roadCoord + swOffset;

      rig.root.position.set(x, 0, z);

      this.pedestrians.push({
        rig,
        x,
        z,
        yaw: 0,
        axis,
        dir,
        sidewalkCoord: roadCoord + swOffset,
        speed: 1.55 + (i % 3) * 0.22,
        fleeTimer: 0,
        fleeAngle: 0,
        pauseTimer: 0,
        phaseOffset: i * 0.7,
      });
    }

    // Spawn 4 pooled Police Interceptors (hidden until wantedLevel >= 1)
    for (let i = 0; i < 4; i++) {
      const spec = VEHICLE_SPECS.police_interceptor;
      const cust = createDefaultCustomization('police_interceptor');
      const rig = buildVehicleMesh(spec, cust, isSoftwareGl, contactShadowTex, headlightGlowTex);
      rig.root.visible = false;
      this.root.add(rig.root);

      this.police.push({
        id: `police_${i}`,
        rig,
        x: 9999,
        z: 9999,
        yaw: 0,
        vx: 0,
        vz: 0,
        active: false,
        flashPhase: i * 0.5,
        stuckTimer: 0,
      });
    }
  }

  public updateTrafficSignals(dt: number): { nsGreen: boolean; yellow: boolean } {
    this.signalTimer = (this.signalTimer + dt) % 16;
    if (this.signalTimer < 6.5) {
      this.nsGreen = true;
      this.yellowPhase = false;
    } else if (this.signalTimer < 8.0) {
      this.nsGreen = true;
      this.yellowPhase = true;
    } else if (this.signalTimer < 14.5) {
      this.nsGreen = false;
      this.yellowPhase = false;
    } else {
      this.nsGreen = false;
      this.yellowPhase = true;
    }
    return { nsGreen: this.nsGreen, yellow: this.yellowPhase };
  }

  public update(opts: {
    dt: number;
    elapsed: number;
    playerX: number;
    playerZ: number;
    playerVx: number;
    playerVz: number;
    playerInVehicle: boolean;
    playerRadius: number;
    playerHorn: boolean;
    nightFactor: number;
    trafficDensity: number;
    pedestrianDensity: number;
    wantedLevel: number;
    onHitTrafficOrPed: (severity: 'traffic' | 'pedestrian', impactSpeedKmh: number) => void;
    onPlayerBump: (pushX: number, pushZ: number) => void;
  }): { anyPoliceLineOfSight: boolean; nearestPoliceDist: number } {
    const {
      dt,
      elapsed,
      playerX,
      playerZ,
      playerVx,
      playerVz,
      playerInVehicle,
      playerHorn,
      nightFactor,
      trafficDensity,
      pedestrianDensity,
      wantedLevel,
      onHitTrafficOrPed,
      onPlayerBump,
    } = opts;

    const activeTrafficLimit = Math.max(4, Math.round(this.traffic.length * trafficDensity));
    const activePedLimit = Math.max(4, Math.round(this.pedestrians.length * pedestrianDensity));
    const headlights = nightFactor > 0.42;

    // 1. Update Civilian Traffic
    for (let i = 0; i < this.traffic.length; i++) {
      const t = this.traffic[i];
      if (i >= activeTrafficLimit) {
        t.rig.root.visible = false;
        continue;
      }
      t.rig.root.visible = true;

      if (t.stunTimer > 0) {
        t.stunTimer -= dt;
      }

      // Check traffic light before upcoming intersection
      const along = t.axis === 'z' ? t.z : t.x;
      let mustStopForSignal = false;
      const isNS = t.axis === 'z';
      const myGreen = isNS ? this.nsGreen && !this.yellowPhase : !this.nsGreen && !this.yellowPhase;

      if (!myGreen) {
        for (let r = 0; r < ROAD_COORDS.length; r++) {
          const inter = ROAD_COORDS[r];
          const distToStop = (inter - t.dir * (ROAD_HALF + 3.5) - along) * t.dir;
          if (distToStop > 0 && distToStop < 16) {
            mustStopForSignal = true;
            break;
          }
        }
      }

      // Check obstacle/player/vehicle ahead in lane
      let obstacleAhead = false;
      const fwdX = Math.sin(t.yaw);
      const fwdZ = Math.cos(t.yaw);
      const dxP = playerX - t.x;
      const dzP = playerZ - t.z;
      const distP = Math.hypot(dxP, dzP);
      if (distP < 18 && (dxP * fwdX + dzP * fwdZ) / Math.max(0.1, distP) > 0.72) {
        obstacleAhead = true;
      }

      if (!obstacleAhead) {
        for (let j = 0; j < activeTrafficLimit; j++) {
          if (i === j) continue;
          const o = this.traffic[j];
          const dx = o.x - t.x;
          const dz = o.z - t.z;
          const d = Math.hypot(dx, dz);
          if (d < 15 && (dx * fwdX + dz * fwdZ) / Math.max(0.1, d) > 0.78) {
            obstacleAhead = true;
            break;
          }
        }
      }

      const targetSpeed = t.stunTimer > 0 || mustStopForSignal || obstacleAhead ? 0 : t.maxSpeed;
      t.speed += (targetSpeed - t.speed) * Math.min(1, (targetSpeed === 0 ? 6.5 : 2.8) * dt);

      t.x += fwdX * t.speed * dt;
      t.z += fwdZ * t.speed * dt;

      // Wrap cleanly at city boundaries (435)
      if (Math.abs(t.x) > 432 || Math.abs(t.z) > 432) {
        // Flip direction cleanly on parallel road out of immediate view
        t.dir = t.dir === 1 ? -1 : 1;
        t.roadCoord = ROAD_COORDS[(i + Math.floor(elapsed)) % ROAD_COORDS.length];
        const edge = -t.dir * 425;
        if (t.axis === 'z') {
          t.x = t.roadCoord + LANE_OFFSET * t.dir;
          t.z = edge;
          t.yaw = t.dir === 1 ? 0 : Math.PI;
        } else {
          t.x = edge;
          t.z = t.roadCoord - LANE_OFFSET * t.dir;
          t.yaw = t.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        }
      }

      // Player vs Traffic collision
      const minSep = 2.65;
      const cdx = playerX - t.x;
      const cdz = playerZ - t.z;
      const cdist = Math.hypot(cdx, cdz);
      if (cdist < minSep && cdist > 0.001) {
        const nx = cdx / cdist;
        const nz = cdz / cdist;
        const overlap = minSep - cdist;
        t.x -= nx * overlap * 0.5;
        t.z -= nz * overlap * 0.5;
        onPlayerBump(nx * overlap * 0.55, nz * overlap * 0.55);

        if (playerInVehicle && t.stunTimer <= 0) {
          const relSpeedKmh = Math.hypot(playerVx, playerVz) * 3.6;
          if (relSpeedKmh > 22) {
            t.stunTimer = 2.5;
            t.speed = 0;
            onHitTrafficOrPed('traffic', relSpeedKmh);
          }
        }
      }

      t.rig.root.position.set(t.x, groundHeightAt(t.x, t.z), t.z);
      t.rig.root.rotation.y = t.yaw;
      t.rig.updateVisuals({
        steerAngle: 0,
        wheelSpin: elapsed * t.speed * 1.4,
        roll: 0,
        pitch: 0,
        headlightsOn: headlights,
        braking: targetSpeed === 0,
        reversing: false,
        leftBlink: false,
        rightBlink: false,
        damagedRatio: 0,
      });
    }

    // 2. Update Pedestrians
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (i >= activePedLimit) {
        p.rig.root.visible = false;
        continue;
      }
      p.rig.root.visible = true;

      const dxP = p.x - playerX;
      const dzP = p.z - playerZ;
      const distP = Math.hypot(dxP, dzP);
      const pSpeedKmh = Math.hypot(playerVx, playerVz) * 3.6;

      // React to nearby horn or fast oncoming car
      if (
        p.fleeTimer <= 0 &&
        ((playerHorn && distP < 18) || (playerInVehicle && distP < 11 && pSpeedKmh > 28))
      ) {
        p.fleeTimer = 3.2;
        p.fleeAngle = Math.atan2(dxP, dzP);
      }

      let state: 'idle' | 'walk' | 'run' = 'walk';
      if (p.fleeTimer > 0) {
        p.fleeTimer -= dt;
        state = 'run';
        p.yaw = p.fleeAngle;
        p.x += Math.sin(p.fleeAngle) * 4.2 * dt;
        p.z += Math.cos(p.fleeAngle) * 4.2 * dt;
        const bRes = resolveCircleVsBuildings(p.x, p.z, 0.45, _colOut);
        p.x = bRes.x;
        p.z = bRes.z;
      } else {
        if (p.pauseTimer > 0) {
          p.pauseTimer -= dt;
          state = 'idle';
        } else {
          if (p.axis === 'z') {
            p.z += p.dir * p.speed * dt;
            p.yaw = p.dir === 1 ? 0 : Math.PI;
            if (Math.abs(p.z) > 420) p.dir = p.dir === 1 ? -1 : 1;
          } else {
            p.x += p.dir * p.speed * dt;
            p.yaw = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
            if (Math.abs(p.x) > 420) p.dir = p.dir === 1 ? -1 : 1;
          }
        }
      }

      // Collision push with player
      if (distP < 1.35 && distP > 0.001) {
        const push = 1.35 - distP;
        p.x += (dxP / distP) * push;
        p.z += (dzP / distP) * push;
        if (playerInVehicle && pSpeedKmh > 18) {
          p.fleeTimer = 4.0;
          p.fleeAngle = Math.atan2(dxP, dzP);
          onHitTrafficOrPed('pedestrian', pSpeedKmh);
        }
      }

      p.rig.root.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
      p.rig.root.rotation.y = p.yaw;
      p.rig.updatePose(state, elapsed + p.phaseOffset, state === 'run' ? 1 : 0.65);
    }

    // 3. Update Police Pursuit Cruisers
    const desiredUnits =
      wantedLevel <= 0 ? 0 : wantedLevel === 1 ? 1 : wantedLevel === 2 ? 2 : wantedLevel === 3 ? 3 : 4;
    let anyPoliceLineOfSight = false;
    let nearestPoliceDist = 9999;

    for (let i = 0; i < this.police.length; i++) {
      const cop = this.police[i];
      if (i >= desiredUnits) {
        cop.active = false;
        cop.rig.root.visible = false;
        continue;
      }

      if (!cop.active) {
        // Spawn off-screen along a road intersection 130-190m from player
        const angle = (i * Math.PI * 0.65) + elapsed * 0.3;
        const spawnX = THREE.MathUtils.clamp(playerX + Math.cos(angle) * 155, -420, 420);
        const spawnZ = THREE.MathUtils.clamp(playerZ + Math.sin(angle) * 155, -420, 420);
        // Snap onto nearest road axis
        let bestRoad: number = ROAD_COORDS[0];
        let bestD = 9999;
        for (const r of ROAD_COORDS) {
          const d = Math.abs(spawnX - r);
          if (d < bestD) {
            bestD = d;
            bestRoad = r;
          }
        }
        cop.x = bestRoad + LANE_OFFSET;
        cop.z = spawnZ;
        cop.vx = 0;
        cop.vz = 0;
        cop.active = true;
        cop.rig.root.visible = true;
      }

      cop.flashPhase += dt;
      const dx = playerX - cop.x;
      const dz = playerZ - cop.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearestPoliceDist) nearestPoliceDist = dist;

      const los = dist < 130 && hasLineOfSight(cop.x, cop.z, playerX, playerZ);
      if (los) anyPoliceLineOfSight = true;

      // Steer toward player (with slight flank offset per unit)
      const flankAng = Math.atan2(dx, dz) + (i - 1) * 0.14;
      let diff = flankAng - cop.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cop.yaw += THREE.MathUtils.clamp(diff, -2.4 * dt, 2.4 * dt);

      const targetSpd = dist > 16 ? 24 + wantedLevel * 2.5 : 8;
      const fx = Math.sin(cop.yaw);
      const fz = Math.cos(cop.yaw);
      cop.vx += (fx * targetSpd - cop.vx) * Math.min(1, 3.2 * dt);
      cop.vz += (fz * targetSpd - cop.vz) * Math.min(1, 3.2 * dt);

      cop.x += cop.vx * dt;
      cop.z += cop.vz * dt;

      const cRes = resolveCircleVsBuildings(cop.x, cop.z, 1.35, _colOut);
      if (cRes.hit) {
        cop.x = cRes.x;
        cop.z = cRes.z;
        cop.vx *= 0.4;
        cop.vz *= 0.4;
        cop.yaw += (i % 2 === 0 ? 1 : -1) * 1.4 * dt;
      }

      // Bump player if close
      const pDist = Math.hypot(playerX - cop.x, playerZ - cop.z);
      if (pDist < 2.8 && pDist > 0.01) {
        const nx = (playerX - cop.x) / pDist;
        const nz = (playerZ - cop.z) / pDist;
        const ov = 2.8 - pDist;
        cop.x -= nx * ov * 0.5;
        cop.z -= nz * ov * 0.5;
        onPlayerBump(nx * ov * 0.6, nz * ov * 0.6);
      }

      // If police falls too far behind (>280m), recycle at a closer road node
      if (dist > 290) {
        cop.active = false;
      }

      cop.rig.root.position.set(cop.x, groundHeightAt(cop.x, cop.z), cop.z);
      cop.rig.root.rotation.y = cop.yaw;
      cop.rig.updateVisuals({
        steerAngle: THREE.MathUtils.clamp(diff, -0.45, 0.45),
        wheelSpin: elapsed * Math.hypot(cop.vx, cop.vz) * 1.4,
        roll: 0,
        pitch: 0,
        headlightsOn: true,
        braking: dist < 12,
        reversing: false,
        leftBlink: false,
        rightBlink: false,
        policeFlashPhase: cop.flashPhase,
        damagedRatio: 0,
      });
    }

    return { anyPoliceLineOfSight, nearestPoliceDist };
  }

  public dispose(): void {
    this.traffic.forEach((t) => t.rig.dispose());
    this.pedestrians.forEach((p) => p.rig.dispose());
    this.police.forEach((c) => c.rig.dispose());
  }
}
