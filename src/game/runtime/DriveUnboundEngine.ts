import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MISSION_MAP } from '../../data/missions';
import { VEHICLE_SPECS, createDefaultCustomization } from '../../data/vehicles';
import {
  COLLECTIBLES,
  INITIAL_WORLD_VEHICLES,
  WORLD_LOCATIONS,
  getDistrictAt,
  groundHeightAt,
} from '../../data/worldLayout';
import { buildCharacterMesh, CharacterRig } from '../../rendering/characterMesh';
import { buildCityWorld, CitySceneHandle } from '../../rendering/cityBuilder';
import { createProceduralTextures, ProceduralTextureSet } from '../../rendering/proceduralTextures';
import { buildVehicleMesh, VehicleRig } from '../../rendering/vehicleMesh';
import { WorldAISystem } from '../ai/trafficAndPedestrians';
import { AudioManager } from '../audio/audioManager';
import {
  CircleCollisionResult,
  isPointClearOfBuildings,
  resolveCircleVsBuildings,
} from '../physics/collision';
import { stepVehiclePhysics, VehicleDynamicState } from '../physics/vehiclePhysics';
import { writeSaveSlot } from '../save/saveManager';
import {
  CapabilityReport,
  ControlMode,
  DistrictId,
  GameScreen,
  GameSettings,
  HudSnapshot,
  InteractionPromptState,
  MissionDef,
  MissionResultSummary,
  OwnedVehicleRecord,
  PlayerAppearance,
  SaveSlotData,
  VehicleCustomization,
  WeatherType,
  WorldLocation,
} from '../types';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onOpenLocation: (loc: WorldLocation) => void;
  onMissionComplete: (summary: MissionResultSummary) => void;
  onPauseRequested: () => void;
  onMapRequested: () => void;
  onContextLost: (lost: boolean) => void;
  onSaveUpdated: (save: SaveSlotData) => void;
}

interface WorldVehicleEntity {
  state: VehicleDynamicState;
  rig: VehicleRig;
}

const CAMERA_MODES = ['Chase', 'Far Chase', 'Hood', 'Cinematic'] as const;

// Pre-allocated math helpers (zero GC inside frame loop)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _colRes: CircleCollisionResult = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };

export class DriveUnboundEngine {
  private container: HTMLElement;
  private capability: CapabilityReport;
  private callbacks: EngineCallbacks;
  public audio = new AudioManager();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private city!: CitySceneHandle;
  private ai!: WorldAISystem;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;

  private playerRig!: CharacterRig;
  private worldVehicles: WorldVehicleEntity[] = [];
  private activeVehicle: WorldVehicleEntity | null = null;

  // Game Loop & Pacing
  private running = false;
  private paused = true;
  private titlePreviewMode = true;
  private frameId = 0;
  private lastTimeMs = 0;
  private elapsed = 0;
  private physicsAccumulator = 0;
  private fpsSmooth = 60;
  private hudPushTimer = 0;
  private autosaveTimer = 0;

  // Input State (separated held vs justPressed)
  private keysHeld = new Set<string>();
  private justPressed = new Set<string>();
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private mouseDragging = false;
  private pointerLocked = false;
  private cameraYaw = 0.4;
  private cameraPitch = 0.34;
  private cameraModeIdx = 0;
  private cameraShake = 0;
  private camCurrentPos = new THREE.Vector3(12, 5, 24);
  private camCurrentLook = new THREE.Vector3(12, 1.5, 16);

  // Player On-Foot Physics
  private playerX = 12;
  private playerY = 0;
  private playerZ = 16;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerYaw = 0.4;
  private playerGrounded = true;
  private playerCrouching = false;
  private stamina = 100;
  private health = 100;
  private controlMode: ControlMode = ControlMode.OnFoot;
  private transitionTimer = 0;
  private transitionTargetVehicle: WorldVehicleEntity | null = null;
  private transitionExitPos = new THREE.Vector3();

  // World & Progression State
  private saveData!: SaveSlotData;
  private settings!: GameSettings;
  private collectedSet = new Set<string>();
  private completedMissionsSet = new Set<string>();
  private discoveredSet = new Set<DistrictId>(['downtown']);

  // Wanted / Police State
  private wantedLevel = 0;
  private wantedState: 'none' | 'pursuit' | 'searching' | 'cooldown' = 'none';
  private wantedSearchTimer = 0;
  private wantedCooldown = 0;

  // Active Mission State
  private activeMission: MissionDef | null = null;
  private missionStepIdx = 0;
  private missionCheckpointIdx = 0;
  private missionTimerRemaining: number | null = null;
  private missionElapsed = 0;

  // Waypoint & Toast
  private waypoint: [number, number] | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private wetness = 0;
  private hornActive = false;
  private blinkTimer = 0;

  // Bound event listeners
  private onKeyDownBound!: (e: KeyboardEvent) => void;
  private onKeyUpBound!: (e: KeyboardEvent) => void;
  private onMouseDownBound!: (e: MouseEvent) => void;
  private onMouseUpBound!: () => void;
  private onMouseMoveBound!: (e: MouseEvent) => void;
  private onBlurBound!: () => void;
  private onVisChangeBound!: () => void;
  private onResizeBound!: () => void;
  private onPointerLockChangeBound!: () => void;

  constructor(
    container: HTMLElement,
    capability: CapabilityReport,
    initialSave: SaveSlotData,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.capability = capability;
    this.saveData = initialSave;
    this.settings = initialSettings;
    this.callbacks = callbacks;

    this.initScene();
    this.loadSaveIntoWorld(initialSave);
    this.bindEvents();
    this.startLoop();
  }

  private initScene(): void {
    const isSoft = this.capability.isSoftwareGl;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoft,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !isSoft && this.settings.graphics.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // WebGL Context Loss & Restoration Handling
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.callbacks.onContextLost(false);
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0x87ceeb, 0.0018);

    // Mandatory Procedural Studio Environment Reflections (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 1400);

    // Balanced 3-Point Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x3f3f46, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    this.sunLight.position.set(110, 160, 85);
    this.sunLight.castShadow = !isSoft && this.settings.graphics.shadows;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 110;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Procedural Textures & City World
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.city = buildCityWorld(this.textures);
    this.scene.add(this.city.root);

    // Player Character Rig
    this.playerRig = buildCharacterMesh(this.saveData.appearance, this.textures.contactShadow);
    this.scene.add(this.playerRig.root);

    // AI System (Traffic, Pedestrians, Police)
    this.ai = new WorldAISystem(
      this.scene,
      isSoft,
      this.textures.contactShadow,
      this.textures.headlightGlow
    );

    // Pooled Rain Particles
    const rainCount = 900;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 3 + 1] = Math.random() * 32;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.22,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Pre-compile shaders on hardware GPUs
    if (!isSoft) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public loadSaveIntoWorld(save: SaveSlotData): void {
    this.saveData = save;
    this.collectedSet = new Set(save.collectedIds);
    this.completedMissionsSet = new Set(save.completedMissions);
    this.discoveredSet = new Set(save.discoveredDistricts);

    this.playerX = save.playerPos[0];
    this.playerY = groundHeightAt(save.playerPos[0], save.playerPos[2]);
    this.playerZ = save.playerPos[2];
    this.playerYaw = save.playerYaw;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.cameraYaw = save.playerYaw;
    this.controlMode = ControlMode.OnFoot;
    this.activeVehicle = null;
    this.playerRig.root.visible = true;
    this.playerRig.applyAppearance(save.appearance);

    this.wantedLevel = 0;
    this.wantedState = 'none';
    this.activeMission = null;
    this.wetness = save.weather === WeatherType.Rain ? 1 : 0;

    // Rebuild world parked vehicles cleanly
    this.worldVehicles.forEach((wv) => {
      this.scene.remove(wv.rig.root);
      wv.rig.dispose();
    });
    this.worldVehicles = [];

    INITIAL_WORLD_VEHICLES.forEach((spawn, idx) => {
      // First starter vehicle uses player's active owned vehicle & customization
      const isStarter = idx === 0;
      const owned = isStarter
        ? save.ownedVehicles.find((v) => v.specId === save.activeVehicleId) ?? save.ownedVehicles[0]
        : save.ownedVehicles.find((v) => v.specId === spawn.specId);

      const specId = isStarter ? owned?.specId ?? spawn.specId : spawn.specId;
      const spec = VEHICLE_SPECS[specId] ?? VEHICLE_SPECS.meridian_sedan;
      const cust: VehicleCustomization = owned
        ? { ...owned.customization, upgrades: { ...owned.customization.upgrades } }
        : createDefaultCustomization(specId);

      // Position starter ride safely near player spawn if player is far away
      const vx = isStarter ? this.playerX + 6 : spawn.x;
      const vz = isStarter ? this.playerZ - 4 : spawn.z;
      const vy = groundHeightAt(vx, vz);

      this.spawnWorldVehicle(spawn.id, specId, cust, vx, vy, vz, spawn.yaw, owned?.health ?? 100);
    });

    this.syncTransforms(1);
    this.pushHudSnapshot();
  }

  private spawnWorldVehicle(
    id: string,
    specId: string,
    customization: VehicleCustomization,
    x: number,
    y: number,
    z: number,
    yaw: number,
    health = 100
  ): WorldVehicleEntity {
    const spec = VEHICLE_SPECS[specId] ?? VEHICLE_SPECS.meridian_sedan;
    const rig = buildVehicleMesh(
      spec,
      customization,
      this.capability.isSoftwareGl,
      this.textures.contactShadow,
      this.textures.headlightGlow
    );
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    const state: VehicleDynamicState = {
      id,
      spec,
      customization,
      x,
      y,
      z,
      yaw,
      vx: 0,
      vz: 0,
      steerAngle: 0,
      wheelSpin: 0,
      roll: 0,
      pitch: 0,
      rpm: 850,
      gear: 0,
      speedKmh: 0,
      health,
      headlightsOn: false,
      leftIndicator: false,
      rightIndicator: false,
      braking: false,
      reversing: false,
      skidIntensity: 0,
      prevX: x,
      prevY: y,
      prevZ: z,
      prevYaw: yaw,
    };

    const ent = { state, rig };
    this.worldVehicles.push(ent);
    return ent;
  }

  public setScreenMode(screen: GameScreen): void {
    this.titlePreviewMode = screen === GameScreen.Title;
    this.paused = screen !== GameScreen.Playing;

    if (this.paused) {
      this.keysHeld.clear();
      this.justPressed.clear();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
      this.audio.updateContinuous({
        inVehicle: false,
        rpm: 850,
        throttle: 0,
        skidIntensity: 0,
        wetness: 0,
        policeActive: false,
        nearestPoliceDist: 999,
        elapsed: this.elapsed,
      });
    }
  }

  public applySettings(next: GameSettings): void {
    this.settings = next;
    this.audio.applyVolumes(next.audio);
    const shadowsAllowed = !this.capability.isSoftwareGl && next.graphics.shadows;
    this.renderer.shadowMap.enabled = shadowsAllowed;
    this.sunLight.castShadow = shadowsAllowed;
    saveSettingsSafe(next);
  }

  public updateAppearance(appearance: PlayerAppearance): void {
    this.saveData.appearance = { ...appearance };
    this.playerRig.applyAppearance(appearance);
    this.persistSave(true);
  }

  public spawnOrCustomizeActiveVehicle(owned: OwnedVehicleRecord): void {
    this.saveData.activeVehicleId = owned.specId;
    const target = this.activeVehicle ?? this.worldVehicles[0];
    if (target) {
      const x = this.activeVehicle ? target.state.x : this.playerX + 5;
      const z = this.activeVehicle ? target.state.z : this.playerZ - 4;
      const yaw = target.state.yaw;
      const wasDriving = this.activeVehicle === target;

      this.scene.remove(target.rig.root);
      target.rig.dispose();

      const idx = this.worldVehicles.indexOf(target);
      const spec = VEHICLE_SPECS[owned.specId] ?? VEHICLE_SPECS.meridian_sedan;
      const newRig = buildVehicleMesh(
        spec,
        owned.customization,
        this.capability.isSoftwareGl,
        this.textures.contactShadow,
        this.textures.headlightGlow
      );
      const y = groundHeightAt(x, z);
      newRig.root.position.set(x, y, z);
      newRig.root.rotation.y = yaw;
      this.scene.add(newRig.root);

      const newState: VehicleDynamicState = {
        ...target.state,
        spec,
        customization: { ...owned.customization, upgrades: { ...owned.customization.upgrades } },
        x,
        y,
        z,
        yaw,
        vx: 0,
        vz: 0,
        health: owned.health,
      };
      const replacement = { state: newState, rig: newRig };
      if (idx >= 0) this.worldVehicles[idx] = replacement;
      if (wasDriving) this.activeVehicle = replacement;
    }
    this.persistSave(true);
    this.pushHudSnapshot();
  }

  public repairActiveVehicle(cost: number): boolean {
    const target = this.activeVehicle ?? this.worldVehicles[0];
    if (!target) return false;
    if (this.saveData.cash < cost) {
      this.showToast('Not enough cash for repair ($150 required)');
      this.audio.playUiChime('alert');
      return false;
    }
    this.saveData.cash -= cost;
    target.state.health = 100;
    const owned = this.saveData.ownedVehicles.find((v) => v.specId === target.state.spec.id);
    if (owned) owned.health = 100;
    this.audio.playUiChime('success');
    this.showToast(`${target.state.spec.name} repaired to 100%`);
    this.persistSave(true);
    this.pushHudSnapshot();
    return true;
  }

  public setWaypoint(coords: [number, number] | null): void {
    this.waypoint = coords;
    this.pushHudSnapshot();
  }

  public setTimeAndWeather(timeOfDay: number, weather: WeatherType): void {
    this.saveData.timeOfDay = ((timeOfDay % 24) + 24) % 24;
    this.saveData.weather = weather;
    this.pushHudSnapshot();
  }

  public startMission(missionId: string): void {
    const def = MISSION_MAP[missionId];
    if (!def) return;
    this.activeMission = def;
    this.missionStepIdx = 0;
    this.missionCheckpointIdx = 0;
    this.missionElapsed = 0;
    this.missionTimerRemaining = def.timeLimitSec ?? null;

    if (def.triggerWantedLevel && def.triggerWantedLevel > this.wantedLevel) {
      this.triggerWanted(def.triggerWantedLevel);
    }

    this.audio.playUiChime('success');
    this.showToast(`Mission Started: ${def.title}`);
    this.pushHudSnapshot();
  }

  public abandonMission(): void {
    if (!this.activeMission) return;
    const title = this.activeMission.title;
    this.activeMission = null;
    this.missionTimerRemaining = null;
    this.showToast(`Mission Abandoned: ${title}`);
    this.pushHudSnapshot();
  }

  public async persistSave(notify = false): Promise<void> {
    this.saveData.playerPos = [
      Number(this.playerX.toFixed(2)),
      Number(this.playerY.toFixed(2)),
      Number(this.playerZ.toFixed(2)),
    ];
    this.saveData.playerYaw = Number(this.playerYaw.toFixed(3));
    this.saveData.collectedIds = Array.from(this.collectedSet);
    this.saveData.completedMissions = Array.from(this.completedMissionsSet);
    this.saveData.discoveredDistricts = Array.from(this.discoveredSet);

    if (this.activeVehicle) {
      const owned = this.saveData.ownedVehicles.find(
        (v) => v.specId === this.activeVehicle!.state.spec.id
      );
      if (owned) owned.health = Math.round(this.activeVehicle.state.health);
    }

    await writeSaveSlot(this.saveData);
    if (notify) this.callbacks.onSaveUpdated({ ...this.saveData });
  }

  public syncProgressionFromUi(next: SaveSlotData): void {
    this.saveData.cash = next.cash;
    this.saveData.ownedVehicles = next.ownedVehicles;
    this.saveData.activeVehicleId = next.activeVehicleId;
    this.persistSave(true);
  }

  public getCurrentSaveSnapshot(): SaveSlotData {
    this.saveData.playerPos = [this.playerX, this.playerY, this.playerZ];
    this.saveData.playerYaw = this.playerYaw;
    return { ...this.saveData };
  }

  public showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.6;
  }

  private bindEvents(): void {
    this.onKeyDownBound = (e: KeyboardEvent) => {
      this.audio.initOnGesture(this.settings.audio);
      if (this.paused) return;

      if (!e.repeat) {
        this.justPressed.add(e.code);
        if (e.code === 'Space' && this.controlMode === ControlMode.OnFoot) {
          this.jumpBufferTimer = 0.14;
        }
      }
      this.keysHeld.add(e.code);

      if (e.code === 'Escape') {
        this.callbacks.onPauseRequested();
      } else if (e.code === 'KeyM') {
        this.callbacks.onMapRequested();
      } else if (e.code === 'KeyC') {
        this.cameraModeIdx = (this.cameraModeIdx + 1) % CAMERA_MODES.length;
        this.showToast(`Camera: ${CAMERA_MODES[this.cameraModeIdx]}`);
      } else if (e.code === 'KeyL' && this.activeVehicle) {
        this.activeVehicle.state.headlightsOn = !this.activeVehicle.state.headlightsOn;
        this.audio.playUiChime('click');
      } else if (e.code === 'KeyQ' && this.activeVehicle) {
        this.activeVehicle.state.leftIndicator = !this.activeVehicle.state.leftIndicator;
        if (this.activeVehicle.state.leftIndicator) this.activeVehicle.state.rightIndicator = false;
      } else if (e.code === 'KeyR' && this.activeVehicle) {
        this.activeVehicle.state.rightIndicator = !this.activeVehicle.state.rightIndicator;
        if (this.activeVehicle.state.rightIndicator) this.activeVehicle.state.leftIndicator = false;
      } else if (e.code === 'KeyH' && this.activeVehicle) {
        this.hornActive = true;
        this.audio.playHorn();
      }
    };

    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keysHeld.delete(e.code);
      if (e.code === 'KeyH') this.hornActive = false;
    };

    this.onMouseDownBound = (e: MouseEvent) => {
      this.audio.initOnGesture(this.settings.audio);
      if (this.paused) return;
      if (e.button === 0 || e.button === 2) {
        this.mouseDragging = true;
      }
    };

    this.onMouseUpBound = () => {
      this.mouseDragging = false;
    };

    this.onMouseMoveBound = (e: MouseEvent) => {
      if (this.paused) return;
      if (this.pointerLocked || this.mouseDragging) {
        const sens = 0.0032 * this.settings.controls.mouseSensitivity;
        const ySign = this.settings.controls.invertY ? -1 : 1;
        this.cameraYaw -= e.movementX * sens;
        this.cameraPitch = THREE.MathUtils.clamp(
          this.cameraPitch + e.movementY * sens * ySign,
          0.08,
          1.15
        );
      }
    };

    this.onBlurBound = () => {
      this.keysHeld.clear();
      this.justPressed.clear();
      this.mouseDragging = false;
      this.hornActive = false;
    };

    this.onVisChangeBound = () => {
      const hidden = document.visibilityState === 'hidden';
      this.audio.setTabSuspended(hidden);
      if (hidden) {
        this.keysHeld.clear();
        this.justPressed.clear();
        this.mouseDragging = false;
        this.persistSave(false);
      }
    };

    this.onPointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      if (!this.pointerLocked) {
        this.keysHeld.clear();
      }
    };

    this.onResizeBound = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisChangeBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.addEventListener('resize', this.onResizeBound);
  }

  public requestPointerLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Optional in iframe environments
    }
  }

  private startLoop(): void {
    this.running = true;
    this.lastTimeMs = performance.now();
    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (rawDt > 0.001) {
        this.fpsSmooth = this.fpsSmooth * 0.9 + (1 / rawDt) * 0.1;
      }

      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.capability.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.capability.isSoftwareGl) {
      this.frameId = requestAnimationFrame(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateFrame(dt: number): void {
    this.elapsed += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    // Always advance Day/Night & AI gently on Title Screen for a living backdrop
    if (this.titlePreviewMode) {
      this.updateDayNightAndWeather(dt * 0.4);
      const sig = this.ai.updateTrafficSignals(dt);
      this.city.setTrafficSignalPhase(sig.nsGreen, sig.yellow);
      this.ai.update({
        dt,
        elapsed: this.elapsed,
        playerX: 0,
        playerZ: 0,
        playerVx: 0,
        playerVz: 0,
        playerInVehicle: false,
        playerRadius: 0.4,
        playerHorn: false,
        nightFactor: this.computeNightFactor(),
        trafficDensity: 0.8,
        pedestrianDensity: 0.65,
        wantedLevel: 0,
        onHitTrafficOrPed: () => {},
        onPlayerBump: () => {},
      });

      // Cinematic sweeping flyover over Downtown & Suncoast Marina
      const panAngle = this.elapsed * 0.11;
      const camX = Math.cos(panAngle) * 145 + 30;
      const camZ = Math.sin(panAngle) * 145 - 20;
      this.camera.position.set(camX, 56 + Math.sin(this.elapsed * 0.25) * 6, camZ);
      this.camera.lookAt(15, 12, -10);
      this.city.updateEnvironmentVisuals({
        nightFactor: this.computeNightFactor(),
        wetness: this.wetness,
        elapsed: this.elapsed,
        playerX: 0,
        playerZ: 0,
        viewDistance: 460,
        collectedIds: this.collectedSet,
        missionTarget: null,
        waypoint: null,
      });
      return;
    }

    if (this.paused) {
      return;
    }

    // Active Gameplay Simulation
    this.saveData.stats.playtimeSec += dt;
    this.updateDayNightAndWeather(dt);
    this.blinkTimer += dt;
    if (this.wantedCooldown > 0) this.wantedCooldown -= dt;

    // Poll Gamepad if connected
    const pad = this.pollGamepad();

    // Fixed-step physics accumulator (1/60s, max 3 catch-up steps)
    const FIXED_DT = 1 / 60;
    this.physicsAccumulator = Math.min(this.physicsAccumulator + dt, FIXED_DT * 3);
    while (this.physicsAccumulator >= FIXED_DT) {
      this.fixedStep(FIXED_DT, pad);
      this.physicsAccumulator -= FIXED_DT;
    }

    const alpha = this.physicsAccumulator / FIXED_DT;
    this.syncTransforms(alpha);
    this.updateCamera(dt, pad);

    // Update Traffic Signals, Traffic, Pedestrians & Police AI
    const sig = this.ai.updateTrafficSignals(dt);
    this.city.setTrafficSignalPhase(sig.nsGreen, sig.yellow);
    const nightFactor = this.computeNightFactor();

    const pX = this.activeVehicle ? this.activeVehicle.state.x : this.playerX;
    const pZ = this.activeVehicle ? this.activeVehicle.state.z : this.playerZ;
    const pVx = this.activeVehicle ? this.activeVehicle.state.vx : this.playerVx;
    const pVz = this.activeVehicle ? this.activeVehicle.state.vz : this.playerVz;

    const aiRes = this.ai.update({
      dt,
      elapsed: this.elapsed,
      playerX: pX,
      playerZ: pZ,
      playerVx: pVx,
      playerVz: pVz,
      playerInVehicle: this.controlMode === ControlMode.Driving,
      playerRadius: this.activeVehicle ? 1.4 : 0.45,
      playerHorn: this.hornActive,
      nightFactor,
      trafficDensity: this.settings.graphics.trafficDensity,
      pedestrianDensity: this.settings.graphics.pedestrianDensity,
      wantedLevel: this.wantedLevel,
      onHitTrafficOrPed: (kind, speedKmh) => {
        this.cameraShake = Math.max(this.cameraShake, Math.min(1, speedKmh / 90));
        this.audio.playCollision(Math.min(1, speedKmh / 90));
        if (this.wantedCooldown <= 0 && speedKmh > 26) {
          this.triggerWanted(kind === 'pedestrian' ? Math.max(2, this.wantedLevel + 1) : Math.max(1, this.wantedLevel));
          this.wantedCooldown = 4.0;
        }
      },
      onPlayerBump: (pushX, pushZ) => {
        if (this.activeVehicle) {
          this.activeVehicle.state.x += pushX;
          this.activeVehicle.state.z += pushZ;
          this.activeVehicle.state.vx *= 0.86;
          this.activeVehicle.state.vz *= 0.86;
        } else {
          this.playerX += pushX;
          this.playerZ += pushZ;
        }
      },
    });

    this.updateWantedLogic(dt, aiRes.anyPoliceLineOfSight);
    this.updateCollectiblesAndDiscovery(pX, pZ);
    this.updateMissionLogic(dt, pX, pZ);

    // Update continuous Web Audio
    const throttle =
      this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') || pad.throttle > 0.1
        ? 1
        : 0;
    this.audio.updateContinuous({
      inVehicle: this.controlMode === ControlMode.Driving,
      rpm: this.activeVehicle ? this.activeVehicle.state.rpm : 850,
      throttle,
      skidIntensity: this.activeVehicle ? this.activeVehicle.state.skidIntensity : 0,
      wetness: this.wetness,
      policeActive: this.wantedLevel > 0,
      nearestPoliceDist: aiRes.nearestPoliceDist,
      elapsed: this.elapsed,
    });

    // Update city visuals & beacons
    const mTarget = this.getMissionTargetCoords();
    this.city.updateEnvironmentVisuals({
      nightFactor,
      wetness: this.wetness,
      elapsed: this.elapsed,
      playerX: pX,
      playerZ: pZ,
      viewDistance: this.settings.graphics.viewDistance,
      collectedIds: this.collectedSet,
      missionTarget: mTarget,
      waypoint: this.waypoint,
    });

    // Update Rain particle volume around camera
    this.updateRain(dt, pX, pZ);

    // Clear edge-triggered inputs
    this.justPressed.clear();

    // Autosave every 45 seconds
    this.autosaveTimer += dt;
    if (this.autosaveTimer > 45) {
      this.autosaveTimer = 0;
      this.persistSave(false);
    }

    // Push throttled HUD snapshot (~18Hz)
    this.hudPushTimer += dt;
    if (this.hudPushTimer >= 0.055) {
      this.hudPushTimer = 0;
      this.pushHudSnapshot();
    }
  }

  private fixedStep(dt: number, pad: ReturnType<DriveUnboundEngine['pollGamepad']>): void {
    // Handle Contextual Interaction [E]
    if (this.justPressed.has('KeyE') || pad.interactJustPressed) {
      this.handleContextualAction();
    }

    if (this.controlMode === ControlMode.OnFoot) {
      this.stepOnFoot(dt, pad);
    } else if (this.controlMode === ControlMode.EnteringVehicle) {
      this.transitionTimer -= dt;
      if (this.transitionTargetVehicle) {
        const tx = this.transitionTargetVehicle.state.x;
        const tz = this.transitionTargetVehicle.state.z;
        this.playerX += (tx - this.playerX) * Math.min(1, 14 * dt);
        this.playerZ += (tz - this.playerZ) * Math.min(1, 14 * dt);
      }
      if (this.transitionTimer <= 0 && this.transitionTargetVehicle) {
        this.activeVehicle = this.transitionTargetVehicle;
        this.transitionTargetVehicle = null;
        this.controlMode = ControlMode.Driving;
        this.playerRig.root.visible = false;
        this.saveData.activeVehicleId = this.activeVehicle.state.spec.id;
        // Auto-turn headlights on at dusk/night
        if (this.computeNightFactor() > 0.45) {
          this.activeVehicle.state.headlightsOn = true;
        }
      }
    } else if (this.controlMode === ControlMode.ExitingVehicle) {
      this.transitionTimer -= dt;
      this.playerX += (this.transitionExitPos.x - this.playerX) * Math.min(1, 16 * dt);
      this.playerZ += (this.transitionExitPos.z - this.playerZ) * Math.min(1, 16 * dt);
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      if (this.transitionTimer <= 0) {
        this.controlMode = ControlMode.OnFoot;
        this.activeVehicle = null;
      }
    }

    // Step all world vehicles (active driven one + rolling parked ones)
    for (let i = 0; i < this.worldVehicles.length; i++) {
      const wv = this.worldVehicles[i];
      const isDriven =
        this.controlMode === ControlMode.Driving && this.activeVehicle === wv;

      let throttle = 0;
      let brake = 0;
      let steer = 0;
      let handbrake = false;

      if (isDriven) {
        if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) throttle = 1;
        if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) brake = 1;
        if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steer -= 1;
        if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steer += 1;
        handbrake = this.keysHeld.has('Space') || pad.handbrake;

        if (pad.throttle > throttle) throttle = pad.throttle;
        if (pad.brake > brake) brake = pad.brake;
        if (Math.abs(pad.steer) > 0.12) steer = pad.steer;
      }

      const prevX = wv.state.x;
      const prevZ = wv.state.z;
      stepVehiclePhysics(
        wv.state,
        {
          throttle,
          brake,
          steer,
          handbrake,
          steeringAssist: this.settings.controls.steeringAssist,
        },
        dt,
        this.wetness,
        (impactKmh) => {
          if (isDriven) {
            this.cameraShake = Math.max(this.cameraShake, Math.min(1, impactKmh / 85));
            this.audio.playCollision(Math.min(1, impactKmh / 85));
            if (impactKmh > 65 && this.wantedCooldown <= 0) {
              this.triggerWanted(1);
              this.wantedCooldown = 5;
            }
          }
        }
      );

      if (isDriven) {
        this.saveData.stats.distanceDrivenM += Math.hypot(wv.state.x - prevX, wv.state.z - prevZ);
        this.playerX = wv.state.x;
        this.playerY = wv.state.y;
        this.playerZ = wv.state.z;
      }
    }
  }

  private stepOnFoot(dt: number, pad: ReturnType<DriveUnboundEngine['pollGamepad']>): void {
    let moveX = 0;
    let moveZ = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveZ += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveZ -= 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveX -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveX += 1;

    if (Math.abs(pad.moveX) > 0.15) moveX = pad.moveX;
    if (Math.abs(pad.moveY) > 0.15) moveZ = -pad.moveY;

    this.playerCrouching = this.keysHeld.has('KeyC') || this.keysHeld.has('ControlLeft');
    const wantsSprint =
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight')) &&
      this.stamina > 3 &&
      !this.playerCrouching;

    const len = Math.hypot(moveX, moveZ);
    const hasMove = len > 0.05;
    if (hasMove) {
      moveX /= len;
      moveZ /= len;
    }

    if (wantsSprint && hasMove) {
      this.stamina = Math.max(0, this.stamina - 24 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 18 * dt);
    }

    const targetSpeed = !hasMove
      ? 0
      : this.playerCrouching
        ? 2.8
        : wantsSprint
          ? 9.6
          : 5.4;

    // Camera-relative world direction
    // Camera looks in direction (-sin(cameraYaw), 0, -cos(cameraYaw))
    const camFwdX = -Math.sin(this.cameraYaw);
    const camFwdZ = -Math.cos(this.cameraYaw);
    const camRightX = Math.cos(this.cameraYaw);
    const camRightZ = -Math.sin(this.cameraYaw);

    const worldDirX = camFwdX * moveZ + camRightX * moveX;
    const worldDirZ = camFwdZ * moveZ + camRightZ * moveX;

    const accel = hasMove ? 28 : 22;
    this.playerVx += (worldDirX * targetSpeed - this.playerVx) * Math.min(1, accel * dt);
    this.playerVz += (worldDirZ * targetSpeed - this.playerVz) * Math.min(1, accel * dt);

    if (hasMove) {
      const targetYaw = Math.atan2(worldDirX, worldDirZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, 14 * dt);
      if (this.playerGrounded) {
        this.audio.playFootstep(wantsSprint);
      }
    }

    // Coyote time + Jump buffer
    if (this.playerGrounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;

    if ((this.jumpBufferTimer > 0 || pad.jumpJustPressed) && this.coyoteTimer > 0) {
      this.playerVy = 6.8;
      this.playerGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    // Gravity
    this.playerVy -= 19.6 * dt;
    const prevX = this.playerX;
    const prevZ = this.playerZ;
    this.playerX += this.playerVx * dt;
    this.playerZ += this.playerVz * dt;
    this.playerY += this.playerVy * dt;

    // Building & Perimeter Collision
    const res = resolveCircleVsBuildings(this.playerX, this.playerZ, 0.48, _colRes);
    this.playerX = res.x;
    this.playerZ = res.z;

    // Parked Vehicle Capsule Collision
    for (let i = 0; i < this.worldVehicles.length; i++) {
      const v = this.worldVehicles[i].state;
      const dx = this.playerX - v.x;
      const dz = this.playerZ - v.z;
      const minR = v.spec.dimensions.width * 0.62;
      const d = Math.hypot(dx, dz);
      if (d < minR && d > 0.001) {
        const push = minR - d;
        this.playerX += (dx / d) * push;
        this.playerZ += (dz / d) * push;
      }
    }

    const groundY = groundHeightAt(this.playerX, this.playerZ);
    if (this.playerY <= groundY) {
      this.playerY = groundY;
      this.playerVy = 0;
      this.playerGrounded = true;
    } else {
      this.playerGrounded = false;
    }

    this.saveData.stats.distanceWalkedM += Math.hypot(this.playerX - prevX, this.playerZ - prevZ);
  }

  private handleContextualAction(): void {
    const prompt = this.computeInteractionPrompt();
    if (!prompt) return;

    if (prompt.type === 'vehicle') {
      if (this.controlMode === ControlMode.Driving && this.activeVehicle) {
        this.tryExitVehicle();
      } else if (this.controlMode === ControlMode.OnFoot) {
        const nearby = this.findNearestEnterableVehicle();
        if (nearby) this.beginEnterVehicle(nearby);
      }
      return;
    }

    if (prompt.type === 'location') {
      const loc = WORLD_LOCATIONS.find((l) => l.id === prompt.id);
      if (!loc) return;
      if (loc.type === 'repair') {
        this.repairActiveVehicle(150);
      } else {
        this.callbacks.onOpenLocation(loc);
      }
      return;
    }

    if (prompt.type === 'mission') {
      const loc = WORLD_LOCATIONS.find((l) => l.id === prompt.id);
      if (loc?.missionId) {
        this.startMission(loc.missionId);
      }
    }
  }

  private beginEnterVehicle(target: WorldVehicleEntity): void {
    if (target.state.speedKmh > 18) {
      this.showToast('Vehicle is moving too fast to enter');
      return;
    }
    this.controlMode = ControlMode.EnteringVehicle;
    this.transitionTimer = 0.22;
    this.transitionTargetVehicle = target;
    this.audio.playDoorTransition(true);
    this.showToast(`Entered ${target.state.spec.name}`);
  }

  private tryExitVehicle(): void {
    const v = this.activeVehicle;
    if (!v) return;
    if (v.state.speedKmh > 26) {
      this.showToast('Slow down below 25 km/h to exit safely');
      return;
    }

    // Try Left Door -> Right Door -> Rear Fallback with Building Clearance Validation
    const sinY = Math.sin(v.state.yaw);
    const cosY = Math.cos(v.state.yaw);
    const rightX = cosY;
    const rightZ = -sinY;
    const offset = v.state.spec.dimensions.width * 0.5 + 0.95;

    const candidates: [number, number][] = [
      [v.state.x - rightX * offset, v.state.z - rightZ * offset], // Driver left
      [v.state.x + rightX * offset, v.state.z + rightZ * offset], // Passenger right
      [v.state.x - sinY * (v.state.spec.dimensions.length * 0.65), v.state.z - cosY * (v.state.spec.dimensions.length * 0.65)], // Rear
    ];

    let chosen: [number, number] | null = null;
    for (const [cx, cz] of candidates) {
      if (isPointClearOfBuildings(cx, cz, 0.55)) {
        chosen = [cx, cz];
        break;
      }
    }

    if (!chosen) {
      this.showToast('Exit blocked — move away from obstacle to exit');
      this.audio.playUiChime('alert');
      return;
    }

    this.transitionExitPos.set(chosen[0], groundHeightAt(chosen[0], chosen[1]), chosen[1]);
    this.playerX = v.state.x;
    this.playerZ = v.state.z;
    this.playerYaw = v.state.yaw;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerRig.root.visible = true;
    this.controlMode = ControlMode.ExitingVehicle;
    this.transitionTimer = 0.18;
    this.audio.playDoorTransition(false);
  }

  private findNearestEnterableVehicle(): WorldVehicleEntity | null {
    let best: WorldVehicleEntity | null = null;
    let bestD = 4.2;
    for (let i = 0; i < this.worldVehicles.length; i++) {
      const wv = this.worldVehicles[i];
      const d = Math.hypot(wv.state.x - this.playerX, wv.state.z - this.playerZ);
      if (d < bestD) {
        bestD = d;
        best = wv;
      }
    }
    return best;
  }

  private computeInteractionPrompt(): InteractionPromptState | null {
    if (this.controlMode === ControlMode.Driving && this.activeVehicle) {
      // Check nearby service bays / repair / garage even while driving
      const pX = this.activeVehicle.state.x;
      const pZ = this.activeVehicle.state.z;
      for (const loc of WORLD_LOCATIONS) {
        if (loc.type === 'garage' || loc.type === 'dealership' || loc.type === 'repair') {
          if (Math.hypot(loc.x - pX, loc.z - pZ) <= loc.radius) {
            return {
              id: loc.id,
              label: loc.promptText,
              sublabel: loc.name,
              keyHint: 'E',
              type: 'location',
            };
          }
        }
      }
      return {
        id: 'exit_veh',
        label: `Exit ${this.activeVehicle.state.spec.name}`,
        keyHint: 'E',
        type: 'vehicle',
      };
    }

    if (this.controlMode !== ControlMode.OnFoot) return null;

    // Prioritize nearby vehicles first, then world locations / missions
    const nearVeh = this.findNearestEnterableVehicle();
    if (nearVeh) {
      return {
        id: nearVeh.state.id,
        label: `Enter ${nearVeh.state.spec.name}`,
        sublabel: nearVeh.state.spec.category,
        keyHint: 'E',
        type: 'vehicle',
      };
    }

    for (const loc of WORLD_LOCATIONS) {
      if (Math.hypot(loc.x - this.playerX, loc.z - this.playerZ) <= loc.radius) {
        return {
          id: loc.id,
          label: loc.promptText,
          sublabel: loc.name,
          keyHint: 'E',
          type: loc.type === 'mission_hub' ? 'mission' : 'location',
        };
      }
    }
    return null;
  }

  private syncTransforms(alpha: number): void {
    // Sync Vehicles
    const blinkOn = Math.floor(this.blinkTimer * 2.4) % 2 === 0;
    for (let i = 0; i < this.worldVehicles.length; i++) {
      const { state, rig } = this.worldVehicles[i];
      const ix = THREE.MathUtils.lerp(state.prevX, state.x, alpha);
      const iy = THREE.MathUtils.lerp(state.prevY, state.y, alpha);
      const iz = THREE.MathUtils.lerp(state.prevZ, state.z, alpha);
      rig.root.position.set(ix, iy, iz);
      rig.root.rotation.y = state.yaw;
      rig.updateVisuals({
        steerAngle: state.steerAngle,
        wheelSpin: state.wheelSpin,
        roll: state.roll,
        pitch: state.pitch,
        headlightsOn: state.headlightsOn,
        braking: state.braking,
        reversing: state.reversing,
        leftBlink: state.leftIndicator && blinkOn,
        rightBlink: state.rightIndicator && blinkOn,
        damagedRatio: 1 - state.health / 100,
      });
    }

    // Sync Character Rig
    if (this.controlMode !== ControlMode.Driving) {
      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.root.rotation.y = this.playerYaw;
      const spd = Math.hypot(this.playerVx, this.playerVz);
      const poseState = !this.playerGrounded
        ? 'jump'
        : this.playerCrouching
          ? 'crouch'
          : spd > 7.5
            ? 'sprint'
            : spd > 4.2
              ? 'run'
              : spd > 0.4
                ? 'walk'
                : 'idle';
      this.playerRig.updatePose(poseState, this.elapsed, Math.min(1, spd / 9.6));
    }
  }

  private updateCamera(dt: number, pad: ReturnType<DriveUnboundEngine['pollGamepad']>): void {
    // Right stick gamepad camera orbit
    if (Math.abs(pad.camX) > 0.15 || Math.abs(pad.camY) > 0.15) {
      const sens = 2.4 * this.settings.controls.mouseSensitivity;
      this.cameraYaw -= pad.camX * sens * dt;
      this.cameraPitch = THREE.MathUtils.clamp(
        this.cameraPitch + pad.camY * sens * 0.7 * dt,
        0.08,
        1.15
      );
    }

    // Decaying camera shake
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    const shakeAmt = this.cameraShake * 0.35 * this.settings.controls.cameraShake;

    if (this.controlMode === ControlMode.Driving && this.activeVehicle) {
      const v = this.activeVehicle.state;
      const mode = CAMERA_MODES[this.cameraModeIdx];
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);

      // Gentle auto-align behind vehicle when driving & not dragging mouse
      if (!this.mouseDragging && !this.pointerLocked && v.speedKmh > 14 && mode !== 'Cinematic') {
        const desiredYaw = v.yaw + Math.PI;
        let diff = desiredYaw - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.cameraYaw += diff * Math.min(1, 2.2 * dt);
      }

      if (mode === 'Hood') {
        _v3a.set(
          v.x + fwdX * 0.5,
          v.y + v.spec.dimensions.height + 0.15,
          v.z + fwdZ * 0.5
        );
        _v3b.set(v.x + fwdX * 22, v.y + 1.0, v.z + fwdZ * 22);
        this.camCurrentPos.copy(_v3a);
        this.camCurrentLook.copy(_v3b);
      } else {
        const dist = mode === 'Far Chase' ? 10.5 : mode === 'Cinematic' ? 12.5 : 7.2;
        const height = mode === 'Far Chase' ? 4.2 : mode === 'Cinematic' ? 4.8 : 2.9;
        const yawUse = mode === 'Cinematic' ? this.elapsed * 0.35 : this.cameraYaw;

        _v3a.set(
          v.x + Math.sin(yawUse) * Math.cos(this.cameraPitch * 0.5) * dist,
          v.y + height + Math.sin(this.cameraPitch) * 2.4,
          v.z + Math.cos(yawUse) * Math.cos(this.cameraPitch * 0.5) * dist
        );
        _v3b.set(v.x + fwdX * 2.5, v.y + 1.1, v.z + fwdZ * 2.5);

        const damp = 1 - Math.exp(-10 * dt);
        this.camCurrentPos.lerp(_v3a, damp);
        this.camCurrentLook.lerp(_v3b, damp);
      }

      // Dynamic speed FOV punch
      const targetFov = 62 + Math.min(16, (v.speedKmh / 220) * 16);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    } else {
      // On-Foot Third-Person Orbit Camera
      const dist = 4.6;
      const targetX = this.playerX + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * dist;
      const targetY =
        this.playerY + 1.55 + Math.sin(this.cameraPitch) * dist * 0.85;
      const targetZ = this.playerZ + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * dist;

      // Simple camera collision clamp above ground
      const minGroundY = groundHeightAt(targetX, targetZ) + 0.65;
      _v3a.set(targetX, Math.max(minGroundY, targetY), targetZ);
      _v3b.set(this.playerX, this.playerY + 1.35, this.playerZ);

      const damp = 1 - Math.exp(-14 * dt);
      this.camCurrentPos.lerp(_v3a, damp);
      this.camCurrentLook.lerp(_v3b, damp);

      const sprintFov = this.keysHeld.has('ShiftLeft') && Math.hypot(this.playerVx, this.playerVz) > 6 ? 67 : 62;
      if (Math.abs(this.camera.fov - sprintFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, sprintFov, 8, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    this.camera.position.set(
      this.camCurrentPos.x + (Math.random() - 0.5) * shakeAmt,
      this.camCurrentPos.y + (Math.random() - 0.5) * shakeAmt,
      this.camCurrentPos.z + (Math.random() - 0.5) * shakeAmt
    );
    this.camera.lookAt(this.camCurrentLook);

    // Keep shadow frustum centered on player for crisp shadows everywhere!
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ);
    const sunAngle = ((this.saveData.timeOfDay - 6) / 12) * Math.PI;
    const sunY = Math.max(24, Math.sin(sunAngle) * 140);
    const sunX = Math.cos(sunAngle) * 120;
    this.sunLight.position.set(this.playerX + sunX, sunY, this.playerZ + 65);
  }

  private computeNightFactor(): number {
    const t = this.saveData.timeOfDay;
    // Noon (12) = 0, Midnight (0/24) = 1
    if (t >= 7 && t <= 17) return 0;
    if (t > 17 && t < 20) return (t - 17) / 3;
    if (t > 5 && t < 7) return (7 - t) / 2;
    return 1;
  }

  private updateDayNightAndWeather(dt: number): void {
    // 1 game hour per ~30 real seconds at 1.0x speed
    this.saveData.timeOfDay =
      (this.saveData.timeOfDay + (dt / 30) * this.settings.graphics.timeCycleSpeed) % 24;

    const targetWet = this.saveData.weather === WeatherType.Rain ? 1 : 0;
    this.wetness += (targetWet - this.wetness) * Math.min(1, 0.5 * dt);

    const night = this.computeNightFactor();
    const isFog = this.saveData.weather === WeatherType.Fog;
    const isRainOrCloud =
      this.saveData.weather === WeatherType.Rain || this.saveData.weather === WeatherType.Cloudy;

    const dayColor = new THREE.Color(isRainOrCloud ? 0x64748b : isFog ? 0x94a3b8 : 0x7dd3fc);
    const duskColor = new THREE.Color(0xf97316);
    const nightColor = new THREE.Color(0x090d1a);

    const t = this.saveData.timeOfDay;
    const sky = dayColor.clone();
    if ((t >= 17 && t <= 19.5) || (t >= 5.2 && t <= 7.2)) {
      sky.lerp(duskColor, 0.45);
    }
    sky.lerp(nightColor, night);

    this.scene.background = sky;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(sky);
    fog.density = isFog ? 0.0085 : isRainOrCloud ? 0.0034 : THREE.MathUtils.lerp(0.0014, 0.0024, night);

    this.sunLight.intensity = THREE.MathUtils.lerp(isRainOrCloud ? 0.85 : 1.9, 0.28, night);
    this.sunLight.color.setHex(night > 0.6 ? 0x93c5fd : 0xfffbeb);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.75, 0.25, night);
  }

  private updateRain(dt: number, px: number, pz: number): void {
    const active = this.wetness > 0.15;
    this.rainPoints.visible = active;
    if (!active) return;

    this.rainPoints.position.set(px, 0, pz);
    const arr = this.rainPositions;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= 34 * dt;
      if (arr[i + 1] < 0) {
        arr[i + 1] = 28 + Math.random() * 4;
      }
    }
    (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private triggerWanted(level: number): void {
    const next = Math.min(5, Math.max(this.wantedLevel, level));
    if (next > this.wantedLevel) {
      this.wantedLevel = next;
      this.wantedState = 'pursuit';
      this.wantedSearchTimer = 14;
      this.showToast(`WANTED LEVEL ${next} — Evade MBPD Pursuit`);
      this.audio.playUiChime('alert');
    }
  }

  private updateWantedLogic(dt: number, anyLos: boolean): void {
    if (this.wantedLevel <= 0) {
      this.wantedState = 'none';
      return;
    }

    if (anyLos) {
      this.wantedState = 'pursuit';
      this.wantedSearchTimer = 12 + this.wantedLevel * 2;
    } else {
      this.wantedState = 'searching';
      this.wantedSearchTimer -= dt;
      if (this.wantedSearchTimer <= 0) {
        this.wantedLevel = 0;
        this.wantedState = 'none';
        this.saveData.stats.pursuitsEvaded += 1;
        this.saveData.xp += 150;
        this.audio.playUiChime('success');
        this.showToast('Pursuit Evaded! (+150 XP)');
      }
    }
  }

  private updateCollectiblesAndDiscovery(px: number, pz: number): void {
    const distDef = getDistrictAt(px, pz);
    if (!this.discoveredSet.has(distDef.id)) {
      this.discoveredSet.add(distDef.id);
      this.saveData.xp += 100;
      this.showToast(`Discovered ${distDef.name} (+100 XP)`);
      this.audio.playUiChime('reward');
    }

    // Check restricted Harbor entrance for subtle wanted trigger if inside deep yard
    for (const c of COLLECTIBLES) {
      if (this.collectedSet.has(c.id)) continue;
      if (Math.hypot(c.x - px, c.z - pz) < 3.6) {
        this.collectedSet.add(c.id);
        this.saveData.cash += c.rewardCash;
        this.saveData.xp += 120;
        this.saveData.stats.collectiblesFound = this.collectedSet.size;
        this.audio.playUiChime('reward');
        this.showToast(`Collected ${c.name}! +$${c.rewardCash}`);
        this.persistSave(true);
      }
    }
  }

  private getMissionTargetCoords(): [number, number] | null {
    if (!this.activeMission) return null;
    const step = this.activeMission.steps[this.missionStepIdx];
    if (!step) return null;
    if (step.type === 'checkpoints' && step.checkpoints) {
      const cp = step.checkpoints[this.missionCheckpointIdx];
      return cp ? [cp.x, cp.z] : null;
    }
    if (step.targetX !== undefined && step.targetZ !== undefined) {
      return [step.targetX, step.targetZ];
    }
    return null;
  }

  private updateMissionLogic(dt: number, px: number, pz: number): void {
    if (!this.activeMission) return;
    this.missionElapsed += dt;

    if (this.missionTimerRemaining !== null) {
      this.missionTimerRemaining -= dt;
      if (this.missionTimerRemaining <= 0) {
        const failed = this.activeMission;
        this.activeMission = null;
        this.missionTimerRemaining = null;
        this.audio.playUiChime('alert');
        this.callbacks.onMissionComplete({
          missionId: failed.id,
          title: failed.title,
          success: false,
          reason: 'Time limit expired before reaching the objective.',
          timeElapsedSec: this.missionElapsed,
          rewardCash: 0,
          rewardXp: 0,
          firstTimeBonus: false,
        });
        return;
      }
    }

    const step = this.activeMission.steps[this.missionStepIdx];
    if (!step) return;

    let stepDone = false;
    if (step.type === 'enter_vehicle') {
      stepDone = this.controlMode === ControlMode.Driving;
    } else if (step.type === 'reach_location' || step.type === 'deliver_package') {
      if (step.targetX !== undefined && step.targetZ !== undefined) {
        const r = step.radius ?? 10;
        if (Math.hypot(step.targetX - px, step.targetZ - pz) <= r) {
          stepDone = true;
        }
      }
    } else if (step.type === 'checkpoints' && step.checkpoints) {
      const cp = step.checkpoints[this.missionCheckpointIdx];
      if (cp && Math.hypot(cp.x - px, cp.z - pz) <= cp.radius) {
        this.audio.playUiChime('click');
        this.missionCheckpointIdx += 1;
        if (this.missionCheckpointIdx >= step.checkpoints.length) {
          stepDone = true;
        } else {
          this.showToast(`Checkpoint ${this.missionCheckpointIdx}/${step.checkpoints.length}`);
        }
      }
    } else if (step.type === 'evade_police') {
      if (this.wantedLevel === 0) {
        stepDone = true;
      }
    }

    if (stepDone) {
      this.missionStepIdx += 1;
      this.missionCheckpointIdx = 0;
      if (this.missionStepIdx >= this.activeMission.steps.length) {
        // Mission Completed!
        const completed = this.activeMission;
        this.activeMission = null;
        this.missionTimerRemaining = null;

        const firstTime = !this.completedMissionsSet.has(completed.id);
        this.completedMissionsSet.add(completed.id);
        const cashReward = firstTime ? completed.rewardCash : Math.round(completed.rewardCash * 0.45);
        const xpReward = firstTime ? completed.rewardXp : Math.round(completed.rewardXp * 0.4);
        this.saveData.cash += cashReward;
        this.saveData.xp += xpReward;
        this.saveData.stats.missionsCompleted = this.completedMissionsSet.size;
        this.audio.playUiChime('reward');
        this.persistSave(true);

        this.callbacks.onMissionComplete({
          missionId: completed.id,
          title: completed.title,
          success: true,
          reason: 'All objectives cleared.',
          timeElapsedSec: this.missionElapsed,
          rewardCash: cashReward,
          rewardXp: xpReward,
          firstTimeBonus: firstTime,
        });
      } else {
        this.audio.playUiChime('success');
      }
    }
  }

  private pollGamepad() {
    const res = {
      moveX: 0,
      moveY: 0,
      camX: 0,
      camY: 0,
      throttle: 0,
      brake: 0,
      steer: 0,
      handbrake: false,
      jumpJustPressed: false,
      interactJustPressed: false,
    };
    const pads = navigator.getGamepads?.();
    const gp = pads?.[0];
    if (!gp) return res;

    res.moveX = Math.abs(gp.axes[0] ?? 0) > 0.15 ? gp.axes[0] : 0;
    res.moveY = Math.abs(gp.axes[1] ?? 0) > 0.15 ? gp.axes[1] : 0;
    res.camX = Math.abs(gp.axes[2] ?? 0) > 0.15 ? gp.axes[2] : 0;
    res.camY = Math.abs(gp.axes[3] ?? 0) > 0.15 ? gp.axes[3] : 0;
    res.steer = res.moveX;
    res.throttle = gp.buttons[7]?.value ?? 0;
    res.brake = gp.buttons[6]?.value ?? 0;
    res.handbrake = Boolean(gp.buttons[0]?.pressed);
    return res;
  }

  private pushHudSnapshot(): void {
    const pX = this.activeVehicle ? this.activeVehicle.state.x : this.playerX;
    const pY = this.activeVehicle ? this.activeVehicle.state.y : this.playerY;
    const pZ = this.activeVehicle ? this.activeVehicle.state.z : this.playerZ;
    const pYaw = this.activeVehicle ? this.activeVehicle.state.yaw : this.playerYaw;
    const distDef = getDistrictAt(pX, pZ);

    const step = this.activeMission?.steps[this.missionStepIdx];
    const target = this.getMissionTargetCoords();

    this.callbacks.onHudUpdate({
      controlMode: this.controlMode,
      playerX: pX,
      playerY: pY,
      playerZ: pZ,
      playerYaw: pYaw,
      stamina: this.stamina,
      health: this.health,
      cash: this.saveData.cash,
      xp: this.saveData.xp,
      districtId: distDef.id,
      districtName: distDef.name,
      timeOfDay: this.saveData.timeOfDay,
      weather: this.saveData.weather,
      speedKmh: this.activeVehicle ? this.activeVehicle.state.speedKmh : 0,
      rpm: this.activeVehicle ? this.activeVehicle.state.rpm : 850,
      gear: this.activeVehicle ? this.activeVehicle.state.gear : 0,
      vehicleName: this.activeVehicle ? this.activeVehicle.state.spec.name : '',
      vehicleHealth: this.activeVehicle ? this.activeVehicle.state.health : 100,
      headlightsOn: this.activeVehicle ? this.activeVehicle.state.headlightsOn : false,
      leftIndicator: this.activeVehicle ? this.activeVehicle.state.leftIndicator : false,
      rightIndicator: this.activeVehicle ? this.activeVehicle.state.rightIndicator : false,
      cameraModeName: CAMERA_MODES[this.cameraModeIdx],
      wantedLevel: this.wantedLevel,
      wantedState: this.wantedState,
      wantedSearchProgress:
        this.wantedState === 'searching'
          ? Math.max(0, Math.min(1, 1 - this.wantedSearchTimer / (12 + this.wantedLevel * 2)))
          : 0,
      activeMission: this.activeMission
        ? {
            id: this.activeMission.id,
            title: this.activeMission.title,
            stepDescription: step?.description ?? '',
            stepIndex: this.missionStepIdx,
            totalSteps: this.activeMission.steps.length,
            timeRemainingSec: this.missionTimerRemaining,
            targetX: target ? target[0] : null,
            targetZ: target ? target[1] : null,
            checkpointProgress:
              step?.type === 'checkpoints' && step.checkpoints
                ? `${this.missionCheckpointIdx}/${step.checkpoints.length}`
                : undefined,
          }
        : null,
      waypoint: this.waypoint,
      interactionPrompt: this.computeInteractionPrompt(),
      toastMessage: this.toastMessage,
      fps: Math.round(this.fpsSmooth),
      pointerLocked: this.pointerLocked,
      nearbyVehicleId: this.findNearestEnterableVehicle()?.state.id ?? null,
    });
  }

  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisChangeBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.removeEventListener('resize', this.onResizeBound);

    this.worldVehicles.forEach((wv) => wv.rig.dispose());
    this.playerRig.dispose();
    this.ai.dispose();
    this.city.dispose();
    this.textures.dispose();
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}

function saveSettingsSafe(s: GameSettings) {
  try {
    localStorage.setItem('drive_unbound_settings_v1', JSON.stringify(s));
  } catch {
    // ignore
  }
}
