import * as THREE from 'three';
import { VehicleCustomization, VehicleSpec } from '../game/types';

export interface VehicleRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheelSteerPivots: [THREE.Group, THREE.Group]; // FL, FR
  wheelSpinGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group]; // FL, FR, RL, RR
  paintMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  leftIndicatorMat: THREE.MeshStandardMaterial;
  rightIndicatorMat: THREE.MeshStandardMaterial;
  headlightBeamGroup: THREE.Group;
  policeRedMat?: THREE.MeshStandardMaterial;
  policeBlueMat?: THREE.MeshStandardMaterial;
  updateVisuals: (opts: {
    steerAngle: number;
    wheelSpin: number;
    roll: number;
    pitch: number;
    headlightsOn: boolean;
    braking: boolean;
    reversing: boolean;
    leftBlink: boolean;
    rightBlink: boolean;
    policeFlashPhase?: number;
    damagedRatio: number;
  }) => void;
  applyCustomization: (cust: VehicleCustomization) => void;
  dispose: () => void;
}

export function buildVehicleMesh(
  spec: VehicleSpec,
  customization: VehicleCustomization,
  isSoftwareGl: boolean,
  contactShadowTex: THREE.Texture,
  headlightGlowTex: THREE.Texture
): VehicleRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const { width, length, wheelRadius, wheelWidth, wheelbase, trackWidth, groundClearance } =
    spec.dimensions;

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(customization.paintColor),
    metalness: customization.finish === 'metallic' ? 0.68 : customization.finish === 'gloss' ? 0.2 : 0.15,
    roughness: customization.finish === 'matte' ? 0.72 : 0.24,
    clearcoat: customization.finish === 'matte' ? 0.08 : 1.0,
    clearcoatRoughness: customization.finish === 'matte' ? 0.6 : 0.08,
  });

  const accentMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(customization.accentColor),
    metalness: 0.45,
    roughness: 0.45,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x141418,
    metalness: 0.25,
    roughness: 0.78,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    metalness: 0.92,
    roughness: 0.15,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x111827,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.78,
    transmission: isSoftwareGl ? 0 : 0.35,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 0.2,
    roughness: 0.15,
    metalness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  const leftIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.25,
  });

  const rightIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.25,
  });

  // 1. Primary Silhouette: Sculpted ExtrudeGeometry Side Profile rotated into X-width
  // Local car coordinates: +Z is front, -Z is rear, +Y is up
  const halfL = length * 0.5;
  const bodyBottom = groundClearance;
  const bodyProfile = new THREE.Shape();
  const hoodH =
    spec.bodyStyle === 'supercar'
      ? bodyBottom + 0.48
      : spec.bodyStyle === 'suv' || spec.bodyStyle === 'offroad' || spec.bodyStyle === 'pickup'
        ? bodyBottom + 0.78
        : bodyBottom + 0.58;
  const roofH = spec.dimensions.height;

  bodyProfile.moveTo(-halfL + 0.12, bodyBottom);
  bodyProfile.lineTo(halfL - 0.18, bodyBottom);
  bodyProfile.lineTo(halfL, bodyBottom + 0.18);
  bodyProfile.lineTo(halfL - 0.08, hoodH);

  if (spec.bodyStyle === 'supercar') {
    bodyProfile.lineTo(halfL * 0.22, hoodH + 0.08);
    bodyProfile.lineTo(halfL * 0.02, roofH);
    bodyProfile.lineTo(-halfL * 0.45, roofH);
    bodyProfile.lineTo(-halfL * 0.92, hoodH + 0.14);
  } else if (spec.bodyStyle === 'hatch') {
    bodyProfile.lineTo(halfL * 0.35, hoodH + 0.04);
    bodyProfile.lineTo(halfL * 0.08, roofH);
    bodyProfile.lineTo(-halfL * 0.76, roofH);
    bodyProfile.lineTo(-halfL * 0.95, hoodH + 0.1);
  } else if (spec.bodyStyle === 'suv' || spec.bodyStyle === 'offroad') {
    bodyProfile.lineTo(halfL * 0.38, hoodH + 0.02);
    bodyProfile.lineTo(halfL * 0.16, roofH);
    bodyProfile.lineTo(-halfL * 0.85, roofH);
    bodyProfile.lineTo(-halfL * 0.96, hoodH + 0.08);
  } else if (spec.bodyStyle === 'pickup') {
    bodyProfile.lineTo(halfL * 0.32, hoodH + 0.02);
    bodyProfile.lineTo(halfL * 0.12, roofH);
    bodyProfile.lineTo(-halfL * 0.24, roofH);
    bodyProfile.lineTo(-halfL * 0.28, hoodH + 0.08);
    bodyProfile.lineTo(-halfL * 0.96, hoodH + 0.08);
  } else if (spec.bodyStyle === 'coupe') {
    bodyProfile.lineTo(halfL * 0.30, hoodH + 0.04);
    bodyProfile.lineTo(halfL * 0.02, roofH);
    bodyProfile.lineTo(-halfL * 0.42, roofH);
    bodyProfile.lineTo(-halfL * 0.88, hoodH + 0.12);
  } else {
    // Sedan / Police
    bodyProfile.lineTo(halfL * 0.36, hoodH + 0.03);
    bodyProfile.lineTo(halfL * 0.10, roofH);
    bodyProfile.lineTo(-halfL * 0.46, roofH);
    bodyProfile.lineTo(-halfL * 0.78, hoodH + 0.12);
    bodyProfile.lineTo(-halfL * 0.96, hoodH + 0.08);
  }
  bodyProfile.lineTo(-halfL, bodyBottom + 0.2);
  bodyProfile.closePath();

  const bodyW = width - 0.12;
  const extrudeGeo = new THREE.ExtrudeGeometry(bodyProfile, {
    depth: bodyW,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  // Extrude is along +Z in shape space (x=shapeX -> worldZ, y=shapeY -> worldY, depth -> worldX)
  extrudeGeo.rotateY(Math.PI / 2);
  extrudeGeo.translate(-bodyW / 2, 0, 0);
  // Wait: rotating +90 deg around Y maps shape +X (front) to -Z! Let's flip so shape +X -> +Z:
  extrudeGeo.rotateY(Math.PI);

  const mainBody = new THREE.Mesh(extrudeGeo, paintMaterial);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  chassisGroup.add(mainBody);

  // 2. Secondary Read: Lower Skirt, Bumpers, Wheel Arch Trim & Greenhouse Window Band
  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.88, 0.14, length * 0.92),
    darkTrimMat
  );
  underbody.position.set(0, bodyBottom + 0.04, 0);
  chassisGroup.add(underbody);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.96, 0.22, 0.22),
    accentMaterial
  );
  frontBumper.position.set(0, bodyBottom + 0.14, halfL - 0.03);
  frontBumper.castShadow = true;
  chassisGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.96, 0.22, 0.22),
    accentMaterial
  );
  rearBumper.position.set(0, bodyBottom + 0.14, -halfL + 0.03);
  rearBumper.castShadow = true;
  chassisGroup.add(rearBumper);

  // Front grille
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.20, 0.08),
    darkTrimMat
  );
  grille.position.set(0, hoodH - 0.16, halfL + 0.01);
  chassisGroup.add(grille);

  // Windshield + Side Window Band
  const cabinZ =
    spec.bodyStyle === 'pickup' ? halfL * 0.04 : spec.bodyStyle === 'supercar' ? -0.15 : -0.12;
  const cabinLen =
    spec.bodyStyle === 'pickup'
      ? length * 0.34
      : spec.bodyStyle === 'suv' || spec.bodyStyle === 'offroad'
        ? length * 0.56
        : length * 0.44;
  const greenhouse = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.86, Math.max(0.28, roofH - hoodH - 0.06), cabinLen),
    glassMat
  );
  greenhouse.position.set(0, hoodH + (roofH - hoodH) * 0.46, cabinZ);
  chassisGroup.add(greenhouse);

  // Police livery doors & lightbar
  let policeRedMat: THREE.MeshStandardMaterial | undefined;
  let policeBlueMat: THREE.MeshStandardMaterial | undefined;
  if (spec.bodyStyle === 'police') {
    const whiteDoors = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.02, 0.42, length * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.3, metalness: 0.2 })
    );
    whiteDoors.position.set(0, bodyBottom + 0.34, 0);
    chassisGroup.add(whiteDoors);

    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.26), darkTrimMat);
    barBase.position.set(0, roofH + 0.06, -0.18);
    chassisGroup.add(barBase);

    policeRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    policeBlueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.2,
      roughness: 0.15,
    });
    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.22), policeRedMat);
    redPod.position.set(-0.32, roofH + 0.11, -0.18);
    chassisGroup.add(redPod);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.22), policeBlueMat);
    bluePod.position.set(0.32, roofH + 0.11, -0.18);
    chassisGroup.add(bluePod);
  }

  // Body-specific accents (Spoilers, Roof Rack, Exhausts)
  if (spec.bodyStyle === 'supercar' || spec.bodyStyle === 'coupe') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.06, 0.28), accentMaterial);
    wing.position.set(0, hoodH + 0.28, -halfL + 0.18);
    wing.castShadow = true;
    chassisGroup.add(wing);
    for (const sx of [-0.55, 0.55]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.14), darkTrimMat);
      strut.position.set(sx, hoodH + 0.17, -halfL + 0.18);
      chassisGroup.add(strut);
    }
  }

  if (spec.bodyStyle === 'offroad' || spec.bodyStyle === 'suv') {
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.72, 0.06, length * 0.44),
      darkTrimMat
    );
    rack.position.set(0, roofH + 0.05, -0.35);
    chassisGroup.add(rack);
  }

  // Dual Chrome Exhaust Tips
  for (const ex of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, bodyBottom + 0.12, -halfL - 0.03);
    chassisGroup.add(pipe);
  }

  // 3. Headlights, Taillights & Indicators
  const hlY = hoodH - 0.12;
  const tlY = hoodH - 0.05;
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.08), headlightMat);
    hl.position.set(side * (width * 0.34), hlY, halfL + 0.01);
    chassisGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.08), taillightMat);
    tl.position.set(side * (width * 0.34), tlY, -halfL - 0.01);
    chassisGroup.add(tl);

    const indMat = side < 0 ? leftIndicatorMat : rightIndicatorMat;
    const indF = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.09), indMat);
    indF.position.set(side * (width * 0.45), hlY, halfL);
    chassisGroup.add(indF);

    const indR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.09), indMat);
    indR.position.set(side * (width * 0.45), tlY, -halfL);
    chassisGroup.add(indR);
  }

  // Headlight Projected Ground Glow Planes (zero expensive extra lights!)
  const headlightBeamGroup = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    map: headlightGlowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 12), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(side * (width * 0.32), 0.06, halfL + 6.2);
    headlightBeamGroup.add(beam);
  }
  headlightBeamGroup.visible = false;
  root.add(headlightBeamGroup);

  // 4. Articulated 4-Wheel Assemblies
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.2,
    metalness: 0.88,
  });

  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(
    wheelRadius * 0.62,
    wheelRadius * 0.62,
    wheelWidth + 0.02,
    14
  );
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(wheelWidth + 0.03, wheelRadius * 1.1, 0.055);

  const halfWB = wheelbase * 0.5;
  const halfTrack = trackWidth * 0.5;
  const wheelCoords: [number, number, number][] = [
    [-halfTrack, wheelRadius, halfWB], // FL
    [halfTrack, wheelRadius, halfWB], // FR
    [-halfTrack, wheelRadius, -halfWB], // RL
    [halfTrack, wheelRadius, -halfWB], // RR
  ];

  const wheelSteerPivots: THREE.Group[] = [];
  const wheelSpinGroups: THREE.Group[] = [];

  wheelCoords.forEach(([wx, wy, wz], idx) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    root.add(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rim);

    // Cross spokes for crisp visual wheel rotation read
    const spoke1 = new THREE.Mesh(spokeGeo, rimMat);
    const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
    spoke2.rotation.x = Math.PI / 2;
    spinGroup.add(spoke1, spoke2);

    if (idx < 2) wheelSteerPivots.push(steerPivot);
    wheelSpinGroups.push(spinGroup);
  });

  // 5. Ground Contact Shadow Plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.45, length * 1.25),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  const applyCustomization = (cust: VehicleCustomization) => {
    paintMaterial.color.set(cust.paintColor);
    accentMaterial.color.set(cust.accentColor);
    if (cust.finish === 'matte') {
      paintMaterial.metalness = 0.14;
      paintMaterial.roughness = 0.74;
      paintMaterial.clearcoat = 0.05;
    } else if (cust.finish === 'gloss') {
      paintMaterial.metalness = 0.22;
      paintMaterial.roughness = 0.18;
      paintMaterial.clearcoat = 1.0;
      paintMaterial.clearcoatRoughness = 0.06;
    } else {
      paintMaterial.metalness = 0.7;
      paintMaterial.roughness = 0.24;
      paintMaterial.clearcoat = 1.0;
      paintMaterial.clearcoatRoughness = 0.08;
    }
    rimMat.color.set(
      cust.rimStyle === 'classic'
        ? '#e4e4e7'
        : cust.rimStyle === 'offroad'
          ? '#27272a'
          : cust.rimStyle === 'turbine'
            ? '#f59e0b'
            : '#a1a1aa'
    );
  };

  return {
    root,
    chassisGroup,
    wheelSteerPivots: wheelSteerPivots as [THREE.Group, THREE.Group],
    wheelSpinGroups: wheelSpinGroups as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    paintMaterial,
    accentMaterial,
    headlightMat,
    taillightMat,
    leftIndicatorMat,
    rightIndicatorMat,
    headlightBeamGroup,
    policeRedMat,
    policeBlueMat,
    applyCustomization,
    updateVisuals: ({
      steerAngle,
      wheelSpin,
      roll,
      pitch,
      headlightsOn,
      braking,
      reversing,
      leftBlink,
      rightBlink,
      policeFlashPhase,
      damagedRatio,
    }) => {
      wheelSteerPivots[0].rotation.y = steerAngle;
      wheelSteerPivots[1].rotation.y = steerAngle;
      for (let i = 0; i < 4; i++) {
        wheelSpinGroups[i].rotation.x = wheelSpin;
      }
      chassisGroup.rotation.z = roll;
      chassisGroup.rotation.x = pitch;

      // Damaged headlight flicker when heavily damaged
      const flicker = damagedRatio > 0.65 && Math.sin(performance.now() * 0.03) > 0.4 ? 0.15 : 1;
      headlightMat.emissiveIntensity = headlightsOn ? 2.2 * flicker : 0.15;
      headlightBeamGroup.visible = headlightsOn && flicker > 0.5;

      if (reversing) {
        taillightMat.emissive.setHex(0xfef08a);
        taillightMat.emissiveIntensity = 1.4;
      } else {
        taillightMat.emissive.setHex(0xef4444);
        taillightMat.emissiveIntensity = braking ? 2.2 : headlightsOn ? 0.85 : 0.25;
      }

      leftIndicatorMat.emissiveIntensity = leftBlink ? 2.0 : 0;
      rightIndicatorMat.emissiveIntensity = rightBlink ? 2.0 : 0;

      if (policeRedMat && policeBlueMat && policeFlashPhase !== undefined) {
        const strobeA = Math.sin(policeFlashPhase * 16) > 0;
        policeRedMat.emissiveIntensity = strobeA ? 3.0 : 0.15;
        policeBlueMat.emissiveIntensity = strobeA ? 0.15 : 3.0;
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
