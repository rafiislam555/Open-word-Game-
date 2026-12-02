import { groundHeightAt, isOnRoad } from '../../data/worldLayout';
import { VehicleCustomization, VehicleSpec } from '../types';
import { CircleCollisionResult, resolveCircleVsBuildings } from './collision';

export interface VehicleDynamicState {
  id: string;
  spec: VehicleSpec;
  customization: VehicleCustomization;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  steerAngle: number;
  wheelSpin: number;
  roll: number;
  pitch: number;
  rpm: number;
  gear: number;
  speedKmh: number;
  health: number; // 0..100
  headlightsOn: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  braking: boolean;
  reversing: boolean;
  skidIntensity: number; // 0..1
  // Interpolation state
  prevX: number;
  prevY: number;
  prevZ: number;
  prevYaw: number;
}

export interface VehicleDriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
  steeringAssist: boolean;
}

const _colRes: CircleCollisionResult = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };

export function stepVehiclePhysics(
  v: VehicleDynamicState,
  input: VehicleDriveInput,
  dt: number,
  wetness: number,
  onCollision?: (impactSpeedKmh: number, x: number, z: number) => void
): void {
  v.prevX = v.x;
  v.prevY = v.y;
  v.prevZ = v.z;
  v.prevYaw = v.yaw;

  const p = v.spec.physics;
  const upg = v.customization.upgrades;

  // Upgrade multipliers
  const engineMult = 1 + upg.engine * 0.12;
  const maxSpeedMult = 1 + upg.engine * 0.08;
  const brakeMult = 1 + upg.brakes * 0.14;
  const gripMult = 1 + upg.tires * 0.12;
  const suspMult = 1 + upg.suspension * 0.12;

  // Forward (+Z in local car frame) & Right (+X in local car frame)
  const sinY = Math.sin(v.yaw);
  const cosY = Math.cos(v.yaw);
  // In Three.js rotation.y = yaw: local +Z maps to (sinY, 0, cosY), local +X maps to (cosY, 0, -sinY)
  const fwdX = sinY;
  const fwdZ = cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let vFwd = v.vx * fwdX + v.vz * fwdZ;
  let vLat = v.vx * rightX + v.vz * rightZ;

  const onAsphalt = isOnRoad(v.x, v.z);
  const surfaceFactor = onAsphalt ? 1.0 - wetness * 0.18 : 1.0 - p.offroadPenalty;
  const effectiveMaxSpeedMs = ((p.maxSpeedKmh * maxSpeedMult) / 3.6) * (onAsphalt ? 1 : 1 - p.offroadPenalty * 0.65);
  const effectiveRevMaxMs = (p.reverseSpeedKmh / 3.6);

  // Steering angle with speed-sensitive reduction for crisp control
  const speedNorm = Math.min(1, Math.abs(vFwd) / 38);
  const speedSteerScale = input.steeringAssist ? 1 - speedNorm * 0.45 : 1 - speedNorm * 0.25;
  const targetSteer = -input.steer * p.steerAngleMax * speedSteerScale;
  const steerLerp = Math.min(1, p.steerSpeed * dt * 2.2);
  v.steerAngle += (targetSteer - v.steerAngle) * steerLerp;

  // Longitudinal propulsion & braking
  let accel = 0;
  v.braking = false;
  v.reversing = false;

  if (input.throttle > 0.01) {
    if (vFwd < -1.0) {
      // Braking from reverse
      accel += p.brakeForce * brakeMult * input.throttle;
      v.braking = true;
    } else {
      const speedRatio = Math.max(0, Math.min(1, vFwd / effectiveMaxSpeedMs));
      const torqueCurve = 1.15 - 0.55 * speedRatio * speedRatio;
      accel += p.maxEngineForce * engineMult * torqueCurve * input.throttle;
    }
  }

  if (input.brake > 0.01) {
    if (vFwd > 0.8) {
      accel -= p.brakeForce * brakeMult * input.brake;
      v.braking = true;
    } else {
      v.reversing = true;
      const revRatio = Math.max(0, Math.min(1, Math.abs(vFwd) / effectiveRevMaxMs));
      accel -= p.maxEngineForce * 0.62 * (1 - revRatio * 0.8) * input.brake;
    }
  }

  if (input.handbrake) {
    v.braking = true;
    const hbDecel = Math.min(Math.abs(vFwd), p.brakeForce * 0.72 * dt);
    vFwd -= Math.sign(vFwd) * hbDecel;
  }

  // Rolling resistance + aero drag
  const drag = 0.28 * vFwd + 0.012 * vFwd * Math.abs(vFwd);
  vFwd += (accel - drag) * dt;
  if (Math.abs(vFwd) < 0.08 && input.throttle < 0.01 && input.brake < 0.01) {
    vFwd = 0;
  }

  // Lateral tire friction (drifting when handbrake or high slip)
  const gripBase = p.lateralGrip * gripMult * surfaceFactor;
  const activeGrip = input.handbrake ? gripBase * p.handbrakeGripFactor : gripBase;
  const latDecay = Math.exp(-activeGrip * dt);
  const oldLat = vLat;
  vLat *= latDecay;

  // Yaw update from Ackermann-inspired turning
  const turnSign = vFwd >= -0.2 ? 1 : -1;
  const speedTurnFactor = Math.min(1, Math.abs(vFwd) / 5.5);
  const yawRate =
    (v.steerAngle / Math.max(1.5, v.spec.dimensions.wheelbase * 0.42)) *
    Math.min(Math.abs(vFwd), 26) *
    0.58 *
    speedTurnFactor *
    turnSign;
  v.yaw += yawRate * dt;

  // Reconstruct world velocity
  const nSin = Math.sin(v.yaw);
  const nCos = Math.cos(v.yaw);
  v.vx = vFwd * nSin + vLat * nCos;
  v.vz = vFwd * nCos - vLat * nSin;

  // Advance position
  let nextX = v.x + v.vx * dt;
  let nextZ = v.z + v.vz * dt;

  // Building & world perimeter collision
  const colRadius = v.spec.dimensions.width * 0.56;
  const res = resolveCircleVsBuildings(nextX, nextZ, colRadius, _colRes);
  if (res.hit) {
    nextX = res.x;
    nextZ = res.z;
    const vn = v.vx * res.nx + v.vz * res.nz;
    if (vn < 0) {
      const impactSpeed = Math.abs(vn) * 3.6;
      v.vx -= 1.32 * vn * res.nx;
      v.vz -= 1.32 * vn * res.nz;
      v.vx *= 0.72;
      v.vz *= 0.72;
      if (impactSpeed > 18) {
        v.health = Math.max(10, v.health - (impactSpeed - 15) * 0.22);
        onCollision?.(impactSpeed, nextX, nextZ);
      }
    }
  }

  v.x = nextX;
  v.z = nextZ;
  const groundY = groundHeightAt(v.x, v.z);
  v.y += (groundY - v.y) * Math.min(1, 18 * dt);

  // Wheel rotation & suspension roll/pitch
  v.wheelSpin += (vFwd / v.spec.dimensions.wheelRadius) * dt;
  const targetRoll = THREE_CLAMP(
    (vLat * 0.04 + yawRate * vFwd * 0.004) * (p.rollAmount / 0.05) / suspMult,
    -0.14,
    0.14
  );
  const targetPitch = THREE_CLAMP(
    (-accel * 0.0022) * (p.pitchAmount / 0.035) / suspMult,
    -0.09,
    0.09
  );
  v.roll += (targetRoll - v.roll) * Math.min(1, 10 * dt);
  v.pitch += (targetPitch - v.pitch) * Math.min(1, 10 * dt);

  // Speedometer, Gear & RPM calculation
  v.speedKmh = Math.hypot(v.vx, v.vz) * 3.6;
  if (vFwd < -0.5) {
    v.gear = -1;
    v.rpm = 1200 + Math.min(5800, (Math.abs(vFwd) / effectiveRevMaxMs) * 5200);
  } else if (v.speedKmh < 1.5 && input.throttle < 0.05) {
    v.gear = 0;
    v.rpm = 850 + Math.sin(performance.now() * 0.015) * 35;
  } else {
    const maxKmh = p.maxSpeedKmh * maxSpeedMult;
    const gearSpan = maxKmh / p.gears;
    const g = Math.min(p.gears, Math.max(1, Math.floor(v.speedKmh / gearSpan) + 1));
    v.gear = g;
    const gearLow = (g - 1) * gearSpan * 0.72;
    const gearHigh = g * gearSpan;
    const gNorm = Math.max(0, Math.min(1, (v.speedKmh - gearLow) / Math.max(10, gearHigh - gearLow)));
    v.rpm = 1400 + gNorm * 5900 + input.throttle * 450;
  }

  // Tire skid intensity for audio & particle sparks/smoke
  const slip = Math.abs(oldLat) + (input.handbrake && v.speedKmh > 18 ? 6 : 0);
  v.skidIntensity = v.speedKmh > 16 ? Math.min(1, Math.max(0, (slip - 2.6) / 7.5)) : 0;
}

function THREE_CLAMP(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
