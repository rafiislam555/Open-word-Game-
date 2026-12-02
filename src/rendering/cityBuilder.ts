import * as THREE from 'three';
import {
  BUILDING_BOXES,
  COLLECTIBLES,
  ROAD_COORDS,
  ROAD_HALF,
  ROAD_WIDTH,
  SIDEWALK_WIDTH,
  WORLD_LOCATIONS,
  groundHeightAt,
} from '../data/worldLayout';
import { ProceduralTextureSet } from './proceduralTextures';

export interface TrafficSignalVisual {
  x: number;
  z: number;
  nsGreenMat: THREE.MeshStandardMaterial;
  nsRedMat: THREE.MeshStandardMaterial;
  ewGreenMat: THREE.MeshStandardMaterial;
  ewRedMat: THREE.MeshStandardMaterial;
}

export interface CitySceneHandle {
  root: THREE.Group;
  chunkGroups: Map<string, THREE.Group>;
  windowMaterial: THREE.MeshStandardMaterial;
  streetlightBulbMat: THREE.MeshStandardMaterial;
  neonSignMaterials: THREE.MeshStandardMaterial[];
  oceanMesh: THREE.Mesh;
  collectibleMeshes: Map<string, THREE.Group>;
  missionBeacon: THREE.Group;
  waypointBeacon: THREE.Group;
  trafficSignals: TrafficSignalVisual[];
  updateEnvironmentVisuals: (opts: {
    nightFactor: number; // 0 = noon, 1 = midnight
    wetness: number; // 0 = dry, 1 = rain
    elapsed: number;
    playerX: number;
    playerZ: number;
    viewDistance: number;
    collectedIds: Set<string>;
    missionTarget: [number, number] | null;
    waypoint: [number, number] | null;
  }) => void;
  setTrafficSignalPhase: (nsGreen: boolean, yellow: boolean) => void;
  dispose: () => void;
}

export function buildCityWorld(textures: ProceduralTextureSet): CitySceneHandle {
  const root = new THREE.Group();
  const chunkGroups = new Map<string, THREE.Group>();
  const neonSignMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Continuous Horizon Terrain (2400m x 2400m) with biome vertex colors & ridge hills
  const terrainSize = 2400;
  const segs = 120;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    if (vx > 445) {
      // Sandy beach
      tmpColor.setHex(0xd6c39a);
    } else if (vy > 3.5) {
      // Mountain ridge rock/alpine pine
      tmpColor.setHex(vy > 10 ? 0x57534e : 0x3f6212);
    } else if (vx < -210) {
      // Suburban lush grass
      tmpColor.setHex(0x365314);
    } else if (vx >= 210 && vz >= 70) {
      // Harbor industrial concrete apron
      tmpColor.setHex(0x3f3f46);
    } else {
      // Urban park/base earth
      tmpColor.setHex(0x2d3a2d);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 2. Coastal Ocean Plane east of shoreline (x > 475)
  const oceanGeo = new THREE.PlaneGeometry(1200, 2600, 1, 1);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0369a1,
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(1075, -0.55, 0);
  oceanMesh.receiveShadow = true;
  root.add(oceanMesh);

  // 3. Road Network & Raised Sidewalks
  const roadLen = 880;
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.85,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.9,
    metalness: 0.04,
  });

  // NS and EW grid roads
  ROAD_COORDS.forEach((coord) => {
    // North-South strip along Z
    const nsTex = textures.asphalt.clone();
    nsTex.needsUpdate = true;
    nsTex.repeat.set(1, roadLen / 28);
    const nsMat = roadMat.clone();
    nsMat.map = nsTex;

    const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), nsMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(coord, 0.04, 0);
    nsRoad.receiveShadow = true;
    root.add(nsRoad);

    // East-West strip along X
    const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), nsMat);
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.rotation.z = Math.PI / 2;
    ewRoad.position.set(0, 0.045, coord);
    ewRoad.receiveShadow = true;
    root.add(ewRoad);
  });

  // City Block Concrete Sidewalk Bases (every block gets a crisp raised plinth at y = 0.08)
  const swBlockMat = sidewalkMat.clone();
  swBlockMat.map = textures.sidewalk.clone();
  swBlockMat.map.needsUpdate = true;
  swBlockMat.map.repeat.set(22, 22);

  for (let bx = 0; bx < ROAD_COORDS.length - 1; bx++) {
    for (let bz = 0; bz < ROAD_COORDS.length - 1; bz++) {
      const rL = ROAD_COORDS[bx];
      const rR = ROAD_COORDS[bx + 1];
      const rT = ROAD_COORDS[bz];
      const rB = ROAD_COORDS[bz + 1];
      const blockW = rR - rL - ROAD_WIDTH;
      const blockD = rB - rT - ROAD_WIDTH;
      const cx = (rL + rR) / 2;
      const cz = (rT + rB) / 2;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(blockW, 0.16, blockD), swBlockMat);
      plinth.position.set(cx, 0.0, cz);
      plinth.receiveShadow = true;
      root.add(plinth);
    }
  }

  // Apex Racing Oval Track Visuals
  const ovalGroup = new THREE.Group();
  const ovalSegs = 48;
  const cxOval = -210;
  const czOval = -320;
  for (let i = 0; i < ovalSegs; i++) {
    const a0 = (i / ovalSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ovalSegs) * Math.PI * 2;
    const x0 = cxOval + Math.cos(a0) * 128;
    const z0 = czOval + Math.sin(a0) * 52;
    const x1 = cxOval + Math.cos(a1) * 128;
    const z1 = czOval + Math.sin(a1) * 52;
    const midX = (x0 + x1) / 2;
    const midZ = (z0 + z1) / 2;
    const segLen = Math.hypot(x1 - x0, z1 - z0) + 1.5;
    const ang = Math.atan2(x1 - x0, z1 - z0);

    const trackSeg = new THREE.Mesh(new THREE.PlaneGeometry(16, segLen), roadMat);
    trackSeg.rotation.x = -Math.PI / 2;
    trackSeg.rotation.z = -ang;
    trackSeg.position.set(midX, 0.095, midZ);
    trackSeg.receiveShadow = true;
    ovalGroup.add(trackSeg);

    const curbSeg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, segLen),
      new THREE.MeshStandardMaterial({ map: textures.curb, roughness: 0.75 })
    );
    curbSeg.rotation.x = -Math.PI / 2;
    curbSeg.rotation.z = -ang;
    curbSeg.position.set(
      midX + Math.cos(a0) * 8.2,
      0.105,
      midZ + Math.sin(a0) * 8.2
    );
    ovalGroup.add(curbSeg);
  }
  root.add(ovalGroup);

  // 4. Chunked Buildings
  const windowMaterial = new THREE.MeshStandardMaterial({
    map: textures.windowFacadeDay,
    emissiveMap: textures.windowFacadeEmissive,
    emissive: new THREE.Color(0xffedd5),
    emissiveIntensity: 0.0,
    roughness: 0.35,
    metalness: 0.35,
  });

  const buildingBodyMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getBodyMat = (hex: string, rough = 0.72, metal = 0.15) => {
    const key = `${hex}_${rough}_${metal}`;
    if (!buildingBodyMatCache.has(key)) {
      buildingBodyMatCache.set(
        key,
        new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal })
      );
    }
    return buildingBodyMatCache.get(key)!;
  };

  BUILDING_BOXES.forEach((b) => {
    let chunk = chunkGroups.get(b.chunkKey);
    if (!chunk) {
      chunk = new THREE.Group();
      chunkGroups.set(b.chunkKey, chunk);
      root.add(chunk);
    }

    const baseMat = getBodyMat(
      b.color,
      b.style === 'container' ? 0.65 : 0.76,
      b.style === 'container' ? 0.35 : 0.12
    );

    if (b.style === 'tower' || b.style === 'midrise') {
      // Tower with glazed window facade + recessed crown
      const mat = b.style === 'tower' ? windowMaterial : baseMat;
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), mat);
      body.position.set(b.centerX, b.height / 2, b.centerZ);
      body.castShadow = true;
      body.receiveShadow = true;
      chunk.add(body);

      if (b.style === 'tower') {
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(b.width * 0.72, 4.5, b.depth * 0.72),
          getBodyMat(b.accentColor, 0.4, 0.5)
        );
        crown.position.set(b.centerX, b.height + 2.25, b.centerZ);
        crown.castShadow = true;
        chunk.add(crown);
      }
    } else if (b.style === 'neon_club') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), windowMaterial);
      body.position.set(b.centerX, b.height / 2, b.centerZ);
      body.castShadow = true;
      body.receiveShadow = true;
      chunk.add(body);

      // Glowing Neon Sign Band
      const neonMat = new THREE.MeshStandardMaterial({
        color: b.accentColor,
        emissive: new THREE.Color(b.accentColor),
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      neonSignMaterials.push(neonMat);
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(b.width + 0.5, 1.4, b.depth + 0.5),
        neonMat
      );
      band.position.set(b.centerX, Math.min(b.height - 2, 10), b.centerZ);
      chunk.add(band);
    } else if (b.style === 'house') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), baseMat);
      body.position.set(b.centerX, b.height / 2, b.centerZ);
      body.castShadow = true;
      body.receiveShadow = true;
      chunk.add(body);

      // Pitched Roof (4-sided pyramid cone)
      const roofRad = Math.max(b.width, b.depth) * 0.74;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(roofRad, 3.6, 4),
        getBodyMat(b.accentColor, 0.85, 0.05)
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.set(b.centerX, b.height + 1.8, b.centerZ);
      roof.castShadow = true;
      chunk.add(roof);
    } else {
      // Warehouse / Container / Grandstand
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), baseMat);
      body.position.set(b.centerX, b.height / 2, b.centerZ);
      body.castShadow = true;
      body.receiveShadow = true;
      chunk.add(body);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(b.width + 0.2, 0.6, b.depth + 0.2),
        getBodyMat(b.accentColor, 0.5, 0.3)
      );
      trim.position.set(b.centerX, b.height - 0.3, b.centerZ);
      chunk.add(trim);
    }
  });

  // Harbor Gantry Cranes (Signature Landmark Silhouette in Harbor Port)
  const craneMat = getBodyMat('#d97706', 0.45, 0.6);
  for (const cz of [190, 330]) {
    const crane = new THREE.Group();
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 34, 2.2), craneMat);
    leg1.position.set(400, 17, cz - 10);
    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 34, 2.2), craneMat);
    leg2.position.set(400, 17, cz + 10);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(46, 2.4, 3.2), craneMat);
    boom.position.set(416, 34, cz);
    crane.add(leg1, leg2, boom);
    crane.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) c.castShadow = true;
    });
    root.add(crane);
  }

  // 5. Instanced Streetlights along Main Avenues
  const poleCoords: [number, number][] = [];
  for (const rx of ROAD_COORDS) {
    for (let z = -400; z <= 400; z += 45) {
      if (ROAD_COORDS.some((rz) => Math.abs(z - rz) < ROAD_HALF + 6)) continue;
      poleCoords.push([rx + ROAD_HALF + 1.2, z]);
    }
  }
  const poleCount = poleCoords.length;
  const poleInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.18, 7.2, 8),
    getBodyMat('#27272a', 0.4, 0.75),
    poleCount
  );
  const streetlightBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const bulbInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.85, 0.16, 0.35),
    streetlightBulbMat,
    poleCount
  );

  const dummy = new THREE.Object3D();
  poleCoords.forEach(([px, pz], i) => {
    dummy.position.set(px, 3.6, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px - 0.5, 7.2, pz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  root.add(poleInst, bulbInst);

  // 6. Instanced Foliage (Coastal Palms & Suburban/Ridge Trees)
  const treeCoords: { x: number; z: number; palm: boolean; scale: number }[] = [];
  for (let z = -420; z <= 40; z += 36) {
    treeCoords.push({ x: 446, z, palm: true, scale: 0.9 + ((Math.abs(z) % 23) / 23) * 0.35 });
  }
  for (let x = -430; x <= -220; x += 48) {
    for (let z = -190; z <= 430; z += 56) {
      if (ROAD_COORDS.some((r) => Math.abs(x - r) < 16 || Math.abs(z - r) < 16)) continue;
      treeCoords.push({ x: x + 8, z: z + 8, palm: false, scale: 0.85 + (((x + z) & 7) / 7) * 0.4 });
    }
  }
  // Ridge pines
  for (let x = -480; x <= 140; x += 55) {
    for (let z = -540; z <= -455; z += 40) {
      treeCoords.push({ x, z, palm: false, scale: 1.05 });
    }
  }

  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7),
    getBodyMat('#5c4033', 0.9, 0.02),
    treeCoords.length
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.1, 4.8, 7),
    getBodyMat('#ffffff', 0.82, 0.02),
    treeCoords.length
  );
  const treeTint = new THREE.Color();
  treeCoords.forEach((t, i) => {
    const gy = groundHeightAt(t.x, t.z);
    dummy.position.set(t.x, gy + 2.1 * t.scale, t.z);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, gy + 5.2 * t.scale, t.z);
    dummy.scale.set(
      t.palm ? t.scale * 1.25 : t.scale,
      t.palm ? t.scale * 0.45 : t.scale,
      t.palm ? t.scale * 1.25 : t.scale
    );
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    treeTint.setHex(t.palm ? 0x16a34a : gy > 3 ? 0x14532d : 0x15803d);
    crowns.setColorAt(i, treeTint);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  trunks.castShadow = true;
  crowns.castShadow = true;
  root.add(trunks, crowns);

  // 7. Traffic Signals at Main Downtown / Mid-city Intersections
  const trafficSignals: TrafficSignalVisual[] = [];
  const nsGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.8,
  });
  const nsRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.1,
  });
  const ewGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.1,
  });
  const ewRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });

  const sigPoleMat = getBodyMat('#18181b', 0.4, 0.7);
  for (const ix of [-280, -140, 0, 140, 280]) {
    for (const iz of [-280, -140, 0, 140, 280]) {
      const sigGroup = new THREE.Group();
      sigGroup.position.set(ix + ROAD_HALF + 1.5, 0, iz + ROAD_HALF + 1.5);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.2, 8), sigPoleMat);
      post.position.y = 2.6;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3, 0.55), sigPoleMat);
      box.position.y = 4.6;
      const gNS = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), nsGreenMat);
      gNS.position.set(0, 4.3, 0.3);
      const rNS = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), nsRedMat);
      rNS.position.set(0, 4.9, 0.3);
      const gEW = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), ewGreenMat);
      gEW.position.set(-0.3, 4.3, 0);
      const rEW = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), ewRedMat);
      rEW.position.set(-0.3, 4.9, 0);
      sigGroup.add(post, box, gNS, rNS, gEW, rEW);
      root.add(sigGroup);
      trafficSignals.push({ x: ix, z: iz, nsGreenMat, nsRedMat, ewGreenMat, ewRedMat });
    }
  }

  // 8. World Location Beacons (Garages, Dealership, Wardrobe, Repair, Mission Hubs)
  WORLD_LOCATIONS.forEach((loc) => {
    const color =
      loc.type === 'garage'
        ? 0xf59e0b
        : loc.type === 'dealership'
          ? 0x06b6d4
          : loc.type === 'wardrobe'
            ? 0xa855f7
            : loc.type === 'repair'
              ? 0x22c55e
              : 0xf43f5e;
    const beacon = new THREE.Group();
    const gy = groundHeightAt(loc.x, loc.z);
    beacon.position.set(loc.x, gy + 0.14, loc.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(loc.radius * 0.42, loc.radius * 0.5, 32),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    ring.rotation.x = -Math.PI / 2;

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.8, 6.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 3.25;
    beacon.add(ring, pillar);
    root.add(beacon);
  });

  // 9. Collectible Tokens
  const collectibleMeshes = new Map<string, THREE.Group>();
  const colMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    metalness: 0.85,
    roughness: 0.18,
  });
  COLLECTIBLES.forEach((c) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(c.x, c.z);
    g.position.set(c.x, gy + 1.4, c.z);
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), colMat);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 24), colMat);
    g.add(diamond, outerRing);
    root.add(g);
    collectibleMeshes.set(c.id, g);
  });

  // 10. Active Mission Objective Beacon & Player Waypoint Beacon
  const createTargetBeacon = (hex: number, radius: number) => {
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.78, radius, 32),
      new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 2.2, 48, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 24;
    grp.add(ring, beam);
    grp.visible = false;
    root.add(grp);
    return grp;
  };
  const missionBeacon = createTargetBeacon(0xf59e0b, 6.5);
  const waypointBeacon = createTargetBeacon(0x38bdf8, 4.5);

  return {
    root,
    chunkGroups,
    windowMaterial,
    streetlightBulbMat,
    neonSignMaterials,
    oceanMesh,
    collectibleMeshes,
    missionBeacon,
    waypointBeacon,
    trafficSignals,
    setTrafficSignalPhase: (nsGreen: boolean, yellow: boolean) => {
      if (yellow) {
        nsGreenMat.emissive.setHex(0xf59e0b);
        ewGreenMat.emissive.setHex(0xf59e0b);
        nsGreenMat.emissiveIntensity = 1.6;
        ewGreenMat.emissiveIntensity = 1.6;
        nsRedMat.emissiveIntensity = 0.1;
        ewRedMat.emissiveIntensity = 0.1;
      } else {
        nsGreenMat.emissive.setHex(0x22c55e);
        ewGreenMat.emissive.setHex(0x22c55e);
        nsGreenMat.emissiveIntensity = nsGreen ? 1.8 : 0.1;
        nsRedMat.emissiveIntensity = nsGreen ? 0.1 : 1.8;
        ewGreenMat.emissiveIntensity = nsGreen ? 0.1 : 1.8;
        ewRedMat.emissiveIntensity = nsGreen ? 1.8 : 0.1;
      }
    },
    updateEnvironmentVisuals: ({
      nightFactor,
      wetness,
      elapsed,
      playerX,
      playerZ,
      viewDistance,
      collectedIds,
      missionTarget,
      waypoint,
    }) => {
      // Nighttime building windows, streetlights, and neon signs
      windowMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.02, 1.15, nightFactor);
      streetlightBulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.1, 2.4, nightFactor);
      const neonBoost = THREE.MathUtils.lerp(0.65, 2.5, nightFactor);
      for (let i = 0; i < neonSignMaterials.length; i++) {
        neonSignMaterials[i].emissiveIntensity = neonBoost;
      }

      // Wet road specular reflection during rain
      roadMat.roughness = THREE.MathUtils.lerp(0.85, 0.25, wetness);
      oceanMesh.position.y = -0.55 + Math.sin(elapsed * 1.1) * 0.08;

      // Chunk-based spatial streaming visibility around player
      const chunkRadius = viewDistance + 160;
      chunkGroups.forEach((grp, key) => {
        const [cxStr, czStr] = key.split(',');
        const cx = (Number(cxStr) + 0.5) * 200;
        const cz = (Number(czStr) + 0.5) * 200;
        const dist = Math.hypot(cx - playerX, cz - playerZ);
        grp.visible = dist <= chunkRadius;
      });

      // Spin collectibles
      collectibleMeshes.forEach((mesh, id) => {
        const already = collectedIds.has(id);
        mesh.visible = !already;
        if (!already) {
          mesh.rotation.y = elapsed * 2.2;
          mesh.position.y = groundHeightAt(mesh.position.x, mesh.position.z) + 1.35 + Math.sin(elapsed * 3) * 0.22;
        }
      });

      if (missionTarget) {
        missionBeacon.visible = true;
        missionBeacon.position.set(
          missionTarget[0],
          groundHeightAt(missionTarget[0], missionTarget[1]) + 0.14,
          missionTarget[1]
        );
        missionBeacon.rotation.y = elapsed * 1.5;
      } else {
        missionBeacon.visible = false;
      }

      if (waypoint) {
        waypointBeacon.visible = true;
        waypointBeacon.position.set(
          waypoint[0],
          groundHeightAt(waypoint[0], waypoint[1]) + 0.14,
          waypoint[1]
        );
      } else {
        waypointBeacon.visible = false;
      }
    },
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
