import { BUILDING_BOXES, BuildingBox, WORLD_HALF_EXTENT } from '../../data/worldLayout';

const CELL_SIZE = 70;
const spatialGrid = new Map<string, BuildingBox[]>();

function cellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

// Pre-index all static buildings into spatial hash cells once at module load
(function buildSpatialIndex() {
  for (const b of BUILDING_BOXES) {
    const minCx = Math.floor((b.minX - 6) / CELL_SIZE);
    const maxCx = Math.floor((b.maxX + 6) / CELL_SIZE);
    const minCz = Math.floor((b.minZ - 6) / CELL_SIZE);
    const maxCz = Math.floor((b.maxZ + 6) / CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const k = cellKey(cx, cz);
        let list = spatialGrid.get(k);
        if (!list) {
          list = [];
          spatialGrid.set(k, list);
        }
        list.push(b);
      }
    }
  }
})();

export interface CircleCollisionResult {
  x: number;
  z: number;
  hit: boolean;
  nx: number;
  nz: number;
}

export function resolveCircleVsBuildings(
  x: number,
  z: number,
  radius: number,
  out: CircleCollisionResult
): CircleCollisionResult {
  let rx = x;
  let rz = z;
  let hit = false;
  let nx = 0;
  let nz = 0;

  // Perimeter boundary clamp (coastal ocean edge at x=478, ridge/border at ±530)
  const maxEast = 478;
  const maxExtent = WORLD_HALF_EXTENT;
  if (rx > maxEast - radius) {
    rx = maxEast - radius;
    hit = true;
    nx = -1;
  } else if (rx < -maxExtent + radius) {
    rx = -maxExtent + radius;
    hit = true;
    nx = 1;
  }
  if (rz > maxExtent - radius) {
    rz = maxExtent - radius;
    hit = true;
    nz = -1;
  } else if (rz < -maxExtent + radius) {
    rz = -maxExtent + radius;
    hit = true;
    nz = 1;
  }

  const cx = Math.floor(rx / CELL_SIZE);
  const cz = Math.floor(rz / CELL_SIZE);

  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const list = spatialGrid.get(cellKey(cx + ox, cz + oz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          hit = true;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            const px = dx / dist;
            const pz = dz / dist;
            rx += px * push;
            rz += pz * push;
            nx = px;
            nz = pz;
          } else {
            // Center inside AABB: push out along shallowest axis
            const dLeft = Math.abs(rx - b.minX);
            const dRight = Math.abs(b.maxX - rx);
            const dTop = Math.abs(rz - b.minZ);
            const dBot = Math.abs(b.maxZ - rz);
            const minD = Math.min(dLeft, dRight, dTop, dBot);
            if (minD === dLeft) {
              rx = b.minX - radius;
              nx = -1;
            } else if (minD === dRight) {
              rx = b.maxX + radius;
              nx = 1;
            } else if (minD === dTop) {
              rz = b.minZ - radius;
              nz = -1;
            } else {
              rz = b.maxZ + radius;
              nz = 1;
            }
          }
        }
      }
    }
  }

  out.x = rx;
  out.z = rz;
  out.hit = hit;
  out.nx = nx;
  out.nz = nz;
  return out;
}

export function isPointClearOfBuildings(x: number, z: number, radius: number): boolean {
  if (x > 475 || x < -WORLD_HALF_EXTENT + 2 || Math.abs(z) > WORLD_HALF_EXTENT - 2) {
    return false;
  }
  const cx = Math.floor(x / CELL_SIZE);
  const cz = Math.floor(z / CELL_SIZE);
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const list = spatialGrid.get(cellKey(cx + ox, cz + oz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const closestX = Math.max(b.minX, Math.min(x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));
        const dx = x - closestX;
        const dz = z - closestZ;
        if (dx * dx + dz * dz < radius * radius) return false;
      }
    }
  }
  return true;
}

// 2D Segment vs AABB line-of-sight check for Police Pursuit AI
export function hasLineOfSight(x0: number, z0: number, x1: number, z1: number): boolean {
  const steps = 12;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = x0 + (x1 - x0) * t;
    const pz = z0 + (z1 - z0) * t;
    const cx = Math.floor(px / CELL_SIZE);
    const cz = Math.floor(pz / CELL_SIZE);
    const list = spatialGrid.get(cellKey(cx, cz));
    if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (px >= b.minX && px <= b.maxX && pz >= b.minZ && pz <= b.maxZ) {
        return false;
      }
    }
  }
  return true;
}
