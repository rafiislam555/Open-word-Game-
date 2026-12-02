import * as THREE from 'three';
import { PlayerAppearance } from '../game/types';

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  applyAppearance: (app: PlayerAppearance) => void;
  updatePose: (
    state: 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch' | 'seated',
    time: number,
    speedNorm: number
  ) => void;
  dispose: () => void;
}

export function buildCharacterMesh(
  appearance: PlayerAppearance,
  contactShadowTex: THREE.Texture
): CharacterRig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.88;
  root.add(hips);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.jacketColor),
    roughness: 0.65,
    metalness: 0.08,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    roughness: 0.85,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.pantsColor),
    roughness: 0.82,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.shoeColor),
    roughness: 0.55,
    metalness: 0.1,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.skinTone),
    roughness: 0.62,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.hairColor),
    roughness: 0.78,
  });
  const glassesMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.15,
    metalness: 0.8,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.7,
  });

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), pantsMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.25), jacketMat);
  chest.position.y = 0.24;
  chest.castShadow = true;
  torso.add(chest);

  const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.265), shirtMat);
  innerShirt.position.set(0, 0.23, 0.005);
  torso.add(innerShirt);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.26), jacketMat);
  collar.position.set(0, 0.49, 0);
  torso.add(collar);

  // Head + Hair + Glasses + Hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
  neck.position.y = 0.03;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.23), skinMat);
  head.position.y = 0.16;
  head.castShadow = true;
  headGroup.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.25), hairMat);
  hair.position.set(0, 0.25, -0.01);
  headGroup.add(hair);

  const glassesMesh = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.05), glassesMat);
  glassesMesh.position.set(0, 0.17, 0.115);
  headGroup.add(glassesMesh);

  const hatGroup = new THREE.Group();
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.14, 0.10, 14), hatMat);
  hatCrown.position.y = 0.29;
  const hatBrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.14), hatMat);
  hatBrim.position.set(0, 0.25, 0.13);
  hatGroup.add(hatCrown, hatBrim);
  headGroup.add(hatGroup);

  // Arms
  const makeArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 0.44, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.14), jacketMat);
    sleeve.position.y = -0.15;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.11), skinMat);
    forearm.position.y = -0.40;
    forearm.castShadow = true;
    pivot.add(sleeve, forearm);
    torso.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);

  // Legs
  const makeLeg = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.11, -0.04, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 0.17), pantsMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), shoeMat);
    shoe.position.set(0, -0.78, 0.04);
    shoe.castShadow = true;
    pivot.add(leg, shoe);
    hips.add(pivot);
    return pivot;
  };
  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const applyAppearance = (app: PlayerAppearance) => {
    jacketMat.color.set(app.jacketColor);
    pantsMat.color.set(app.pantsColor);
    shoeMat.color.set(app.shoeColor);
    skinMat.color.set(app.skinTone);
    hairMat.color.set(app.hairColor);
    glassesMesh.visible = app.glasses;
    hatGroup.visible = app.hatId !== 'none';
    hatBrim.visible = app.hatId === 'cap' || app.hatId === 'visor';
    hatCrown.visible = app.hatId !== 'visor';
    hatMat.color.set(
      app.hatId === 'beanie' ? '#dc2626' : app.hatId === 'visor' ? '#06b6d4' : '#f59e0b'
    );
  };
  applyAppearance(appearance);

  const updatePose = (
    state: 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch' | 'seated',
    time: number,
    speedNorm: number
  ) => {
    if (state === 'seated') {
      hips.position.y = 0.56;
      torso.rotation.x = 0.1;
      leftLegPivot.rotation.x = -Math.PI / 2.2;
      rightLegPivot.rotation.x = -Math.PI / 2.2;
      leftArmPivot.rotation.x = -0.85;
      rightArmPivot.rotation.x = -0.85;
      return;
    }

    if (state === 'jump') {
      hips.position.y = 0.92;
      torso.rotation.x = 0.12;
      leftLegPivot.rotation.x = -0.45;
      rightLegPivot.rotation.x = 0.35;
      leftArmPivot.rotation.x = -0.9;
      rightArmPivot.rotation.x = -0.7;
      return;
    }

    if (state === 'crouch') {
      hips.position.y = 0.62;
      torso.rotation.x = 0.25;
      const sway = Math.sin(time * 7) * 0.35 * speedNorm;
      leftLegPivot.rotation.x = -0.4 + sway;
      rightLegPivot.rotation.x = -0.4 - sway;
      leftArmPivot.rotation.x = 0.2 - sway * 0.5;
      rightArmPivot.rotation.x = 0.2 + sway * 0.5;
      return;
    }

    if (state === 'idle') {
      hips.position.y = 0.88 + Math.sin(time * 2.4) * 0.012;
      torso.rotation.x = 0;
      leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, 0.2);
      rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, 0.2);
      leftArmPivot.rotation.x = Math.sin(time * 2.4) * 0.03;
      rightArmPivot.rotation.x = -Math.sin(time * 2.4) * 0.03;
      return;
    }

    const freq = state === 'sprint' ? 13.5 : state === 'run' ? 10.5 : 7.5;
    const amp = state === 'sprint' ? 0.82 : state === 'run' ? 0.62 : 0.42;
    const phase = time * freq;
    const swing = Math.sin(phase) * amp * Math.max(0.3, speedNorm);

    hips.position.y = 0.88 + Math.abs(Math.cos(phase)) * 0.055 * amp;
    torso.rotation.x = state === 'sprint' ? 0.22 : state === 'run' ? 0.12 : 0.05;
    leftLegPivot.rotation.x = swing;
    rightLegPivot.rotation.x = -swing;
    leftArmPivot.rotation.x = -swing * 0.85;
    rightArmPivot.rotation.x = swing * 0.85;
  };

  return {
    root,
    hips,
    torso,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    applyAppearance,
    updatePose,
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
