import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AppScreen,
  CameraMode,
  CarState,
  DriveInput,
  GameMode,
  HudSnapshot,
  LevelDef,
  LightingPreset,
  ScoringResult,
  SettingsState,
  VehicleId,
  VehicleUpgradeLevels,
  WheelStyleId,
} from './types';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { buildCarModel, type CarRig } from './carBuilder';
import { buildEnvironment, type BuiltEnvironment } from './environmentBuilder';
import {
  calculateScore,
  createInitialCarState,
  evaluateParking,
  resolveCarCollisions,
  stepCarPhysics,
} from './physics';
import { VEHICLE_SPECS } from './vehicles';
import { ALL_LEVELS, FREE_DRIVE_LEVEL } from './levels';
import { SoundEngine } from './audio';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMissionComplete: (result: ScoringResult) => void;
  onScreenShortcut: (action: 'pause' | 'restart' | 'mute' | 'start') => void;
  onContextLost: (lost: boolean) => void;
}

const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'bumper', 'topdown'];

const PARTICLE_COUNT = 36;

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

// Reusable scratch math objects (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ParkingGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private sound = new SoundEngine();

  private currentEnv: BuiltEnvironment | null = null;
  private playerRig: CarRig | null = null;
  private currentLevel: LevelDef = ALL_LEVELS[0];
  private currentVehicleId: VehicleId = 'hatchback';
  private currentPaintHex = VEHICLE_SPECS.hatchback.defaultColor;
  private currentWheelStyle: WheelStyleId = 'standard';
  private currentUpgrades: VehicleUpgradeLevels = { engine: 0, brakes: 0, handling: 0 };

  private carState: CarState;
  private screen: AppScreen = 'title';
  private gameMode: GameMode = 'career';
  private cameraMode: CameraMode = 'chase';
  private settings: SettingsState;

  // Input state
  private keys = new Set<string>();
  private uiThrottle = 0;
  private uiBrake = 0;
  private uiSteer = 0;
  private uiHandbrake = false;
  private reverseToggle = false;
  private shiftUpPending = false;
  private shiftDownPending = false;

  // Camera smoothing & shake state
  private camPos = new THREE.Vector3(0, 6, -12);
  private camLook = new THREE.Vector3(0, 1, 2);
  private camTrauma = 0;
  private garageOrbitAngle = 0.72;
  private isDraggingGarage = false;
  private lastDragX = 0;
  private titleOrbitTime = 0;
  private animTime = 0;

  // Mission runtime state
  private elapsedTime = 0;
  private collisions = 0;
  private collisionCooldown = 0;
  private collisionFlash = 0;
  private holdProgress = 0;
  private parkingAlignment = 0;
  private lastHudPush = 0;
  private missionEnded = false;

  // Particle pool (sparks on collision)
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialSettings: SettingsState,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.sound.setVolume(initialSettings.volume, initialSettings.muted);

    // 1. Modern Renderer with ACESFilmic tone mapping & software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'parking-canvas');
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene & Studio Environment Map (PMREM + RoomEnvironment)
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Camera
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth);
    const height = Math.max(1, rect.height || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 280);
    this.renderer.setSize(width, height, false);

    // 4. Warm / Cool 3-Point Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xb8d4f4, 0x45494f, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    this.sunLight.position.set(22, 34, -18);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 95;
      const d = 32;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-20, 14, 24);
    this.scene.add(this.rimLight);

    // 5. Procedural PBR Textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // 6. Pooled Spark/Dust Collision Particles
    const pGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.particleMesh);

    // 7. Build Initial Car & Level
    this.carState = createInitialCarState(0, -4, 0);
    this.loadLevel(ALL_LEVELS[0], 'career', false);
    this.setVehicle(this.currentVehicleId, this.currentPaintHex, this.currentWheelStyle, this.currentUpgrades);
    this.applyLighting(this.settings.lighting);
    this.setScreen('title');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 8. Event Listeners & ResizeObserver
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Start loop
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.sound.unlock();

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (this.screen === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.callbacks.onScreenShortcut('start');
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing' || this.screen === 'paused') {
        this.callbacks.onScreenShortcut('pause');
      }
      return;
    }

    if (code === 'KeyM') {
      this.callbacks.onScreenShortcut('mute');
      return;
    }

    if (this.screen === 'playing') {
      if (code === 'KeyC' && !e.repeat) {
        this.cycleCamera();
      } else if (code === 'KeyR' && !e.repeat) {
        this.callbacks.onScreenShortcut('restart');
      } else if ((code === 'KeyG' || code === 'Tab') && !e.repeat) {
        e.preventDefault();
        this.toggleReverseGear();
      } else if (code === 'KeyE' && !e.repeat) {
        this.shiftUpPending = true;
      } else if (code === 'KeyQ' && !e.repeat) {
        this.shiftDownPending = true;
      }
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.clearInputs();
  };

  private handleVisibility = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (this.screen === 'garage') {
      this.isDraggingGarage = true;
      this.lastDragX = e.clientX;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.screen === 'garage' && this.isDraggingGarage) {
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.garageOrbitAngle -= dx * 0.008;
    }
  };

  private handlePointerUp = (): void => {
    this.isDraggingGarage = false;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  clearInputs(): void {
    this.keys.clear();
    this.uiThrottle = 0;
    this.uiBrake = 0;
    this.uiSteer = 0;
    this.uiHandbrake = false;
  }

  // Public API called by UI controls
  unlockAudio(): void {
    this.sound.unlock();
  }

  playClickSound(): void {
    this.sound.unlock();
    this.sound.playClick();
  }

  setScreen(screen: AppScreen): void {
    this.screen = screen;
    if (screen === 'playing') {
      this.clearInputs();
      this.snapCameraImmediate();
    } else if (screen === 'garage') {
      this.garageOrbitAngle = 0.72;
      this.clearInputs();
      const c = this.carState;
      this.camPos.set(c.x + Math.sin(0.72) * 6.4, 1.95, c.z + Math.cos(0.72) * 6.4);
      this.camLook.set(c.x, 0.78, c.z);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else if (screen === 'title') {
      this.clearInputs();
      const c = this.carState;
      this.titleOrbitTime = 0;
      this.camPos.set(c.x + Math.sin(0.68) * 7.6, 2.35, c.z + Math.cos(0.68) * 7.6);
      this.camLook.set(c.x, 0.88, c.z + 0.5);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else {
      this.clearInputs();
    }
  }

  updateSettings(settings: SettingsState): void {
    const lightingChanged = settings.lighting !== this.settings.lighting;
    this.settings = { ...settings };
    this.sound.setVolume(settings.volume, settings.muted);
    if (lightingChanged) {
      this.applyLighting(settings.lighting);
    }
  }

  setDriveControls(partial: {
    throttle?: number;
    brake?: number;
    steer?: number;
    handbrake?: boolean;
  }): void {
    if (partial.throttle !== undefined) this.uiThrottle = partial.throttle;
    if (partial.brake !== undefined) this.uiBrake = partial.brake;
    if (partial.steer !== undefined) this.uiSteer = partial.steer;
    if (partial.handbrake !== undefined) this.uiHandbrake = partial.handbrake;
  }

  toggleReverseGear(): void {
    if (this.settings.transmission === 'manual') {
      this.carState.gear = this.carState.gear === -1 ? 1 : -1;
    } else {
      this.reverseToggle = !this.reverseToggle;
      if (this.reverseToggle) this.carState.gear = -1;
      else if (this.carState.gear === -1) this.carState.gear = 1;
    }
    this.sound.playClick();
    this.pushHudSnapshot(true);
  }

  shiftGear(delta: 1 | -1): void {
    if (delta === 1) this.shiftUpPending = true;
    else this.shiftDownPending = true;
    this.sound.playClick();
  }

  cycleCamera(): CameraMode {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.sound.playClick();
    this.pushHudSnapshot(true);
    return this.cameraMode;
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.pushHudSnapshot(true);
  }

  setVehicle(
    vehicleId: VehicleId,
    paintHex: string,
    wheelStyle: WheelStyleId,
    upgrades: VehicleUpgradeLevels,
  ): void {
    const needsRebuild = !this.playerRig || this.currentVehicleId !== vehicleId;
    this.currentVehicleId = vehicleId;
    this.currentPaintHex = paintHex;
    this.currentWheelStyle = wheelStyle;
    this.currentUpgrades = { ...upgrades };

    if (needsRebuild) {
      if (this.playerRig) {
        this.scene.remove(this.playerRig.root);
        this.playerRig.dispose();
      }
      const spec = VEHICLE_SPECS[vehicleId];
      this.playerRig = buildCarModel(spec, this.textures, {
        paintColor: paintHex,
        wheelStyle,
        isPlayer: true,
        isSoftwareGl: this.isSoftwareGl,
      });
      this.scene.add(this.playerRig.root);
      this.syncCarVisuals();
      this.applyHeadlightStrength(this.getActiveLighting());
    } else if (this.playerRig) {
      this.playerRig.updateAppearance(paintHex, wheelStyle);
    }
  }

  loadLevel(level: LevelDef, mode: GameMode, overrideLighting = false): void {
    this.currentLevel = level;
    this.gameMode = mode;

    if (this.currentEnv) {
      this.scene.remove(this.currentEnv.group);
      this.currentEnv.dispose();
    }
    this.currentEnv = buildEnvironment(
      mode === 'freedrive' ? FREE_DRIVE_LEVEL : level,
      this.textures,
      this.isSoftwareGl,
    );
    this.scene.add(this.currentEnv.group);

    this.restartMission();
    this.applyLighting(overrideLighting ? this.settings.lighting : level.defaultLighting);
  }

  restartMission(): void {
    const lv = this.gameMode === 'freedrive' ? FREE_DRIVE_LEVEL : this.currentLevel;
    this.carState = createInitialCarState(lv.spawn.x, lv.spawn.z, lv.spawn.heading);
    this.elapsedTime = 0;
    this.collisions = 0;
    this.collisionCooldown = 0;
    this.collisionFlash = 0;
    this.holdProgress = 0;
    this.parkingAlignment = 0;
    this.reverseToggle = false;
    this.missionEnded = false;
    this.camTrauma = 0;
    this.syncCarVisuals();
    this.snapCameraImmediate();
    this.pushHudSnapshot(true);
  }

  private getActiveLighting(): LightingPreset {
    if (this.currentLevel.theme === 'underground' || this.currentLevel.theme === 'multi_level') {
      return 'garage';
    }
    return this.settings.lighting;
  }

  applyLighting(preset: LightingPreset): void {
    const isIndoor =
      this.currentLevel.theme === 'underground' || this.currentLevel.theme === 'multi_level';
    const effective = isIndoor ? 'garage' : preset;

    if (effective === 'daylight') {
      this.scene.background = new THREE.Color(0x7fb0d9);
      this.scene.fog = new THREE.Fog(0x95bfe0, 54, 170);
      this.hemiLight.color.setHex(0xbcd8f5);
      this.hemiLight.groundColor.setHex(0x2a2f36);
      this.hemiLight.intensity = 0.62;
      this.sunLight.color.setHex(0xfff0d1);
      this.sunLight.intensity = 1.75;
      this.sunLight.position.set(22, 32, -16);
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 0.96;
    } else if (effective === 'dusk') {
      this.scene.background = new THREE.Color(0xd99b72);
      this.scene.fog = new THREE.Fog(0xc48a6b, 44, 145);
      this.hemiLight.color.setHex(0xf2b591);
      this.hemiLight.groundColor.setHex(0x363440);
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.setHex(0xffb36b);
      this.sunLight.intensity = 1.9;
      this.sunLight.position.set(36, 12, 18);
      this.rimLight.color.setHex(0x7c8cf8);
      this.rimLight.intensity = 0.65;
      this.renderer.toneMappingExposure = 1.1;
    } else if (effective === 'night') {
      this.scene.background = new THREE.Color(0x0d1526);
      this.scene.fog = new THREE.Fog(0x0f182a, 34, 120);
      this.hemiLight.color.setHex(0x415a85);
      this.hemiLight.groundColor.setHex(0x161920);
      this.hemiLight.intensity = 0.6;
      this.sunLight.color.setHex(0x9cb9e8);
      this.sunLight.intensity = 0.9;
      this.sunLight.position.set(-18, 28, 12);
      this.rimLight.color.setHex(0xf5b971);
      this.rimLight.intensity = 0.55;
      this.renderer.toneMappingExposure = 1.25;
    } else {
      // Indoor garage
      this.scene.background = new THREE.Color(0x1c2129);
      this.scene.fog = new THREE.Fog(0x1e232c, 32, 96);
      this.hemiLight.color.setHex(0xd6e4f5);
      this.hemiLight.groundColor.setHex(0x2c3038);
      this.hemiLight.intensity = 0.95;
      this.sunLight.color.setHex(0xf0f6ff);
      this.sunLight.intensity = 1.35;
      this.sunLight.position.set(10, 26, -12);
      this.rimLight.color.setHex(0xfbbf24);
      this.rimLight.intensity = 0.35;
      this.renderer.toneMappingExposure = 1.18;
    }

    this.currentEnv?.applyLighting(effective);
    this.applyHeadlightStrength(effective);
  }

  private applyHeadlightStrength(preset: LightingPreset): void {
    if (!this.playerRig) return;
    const isDark = preset === 'night' || preset === 'dusk' || preset === 'garage';
    this.playerRig.headlightMat.emissiveIntensity = isDark ? 2.2 : 0.9;
    const spotInt = preset === 'night' ? 28 : preset === 'dusk' ? 14 : preset === 'garage' ? 12 : 0;
    if (this.playerRig.headlightSpotLeft) this.playerRig.headlightSpotLeft.intensity = spotInt;
    if (this.playerRig.headlightSpotRight) this.playerRig.headlightSpotRight.intensity = spotInt;
  }

  private spawnParticles(wx: number, wz: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      p.x = wx;
      p.y = 0.45 + Math.random() * 0.35;
      p.z = wz;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 3.8;
      p.vx = Math.cos(ang) * spd;
      p.vy = 1.8 + Math.random() * 2.6;
      p.vz = Math.sin(ang) * spd;
      p.maxLife = 0.28 + Math.random() * 0.24;
      p.life = p.maxLife;
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 9.8 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.05, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const s = Math.max(0, p.life / p.maxLife);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.scale.set(s, s, s);
        _dummy.rotation.set(p.life * 6, p.life * 4, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        anyChanged = true;
      }
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private gatherInput(): DriveInput {
    const keyFwd = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const keyBack = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const keyLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const keyRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const keyBrake = this.keys.has('Space');

    const throttle = Math.max(keyFwd, this.uiThrottle);
    const brake = Math.max(keyBack, this.uiBrake);
    const steer = Math.max(-1, Math.min(1, keyLeft - keyRight + this.uiSteer));
    const handbrake = keyBrake || this.uiHandbrake;

    const shiftUp = this.shiftUpPending;
    const shiftDown = this.shiftDownPending;
    this.shiftUpPending = false;
    this.shiftDownPending = false;

    return {
      throttle,
      brake,
      steer,
      handbrake,
      reverseGear: this.reverseToggle,
      shiftUp,
      shiftDown,
    };
  }

  private syncCarVisuals(): void {
    if (!this.playerRig) return;
    const c = this.carState;
    this.playerRig.root.position.set(c.x, 0, c.z);
    this.playerRig.root.rotation.y = c.heading;

    // Suspension pitch, roll & bounce on chassis body
    this.playerRig.bodyGroup.rotation.x = c.pitch;
    this.playerRig.bodyGroup.rotation.z = c.roll;
    this.playerRig.bodyGroup.position.y = c.bounce;

    // Steering wheel rotation (driver perspective: +steerAngle turns wheel CCW/left)
    this.playerRig.steeringWheel.rotation.z = c.steerAngle * 3.1;

    // Wheels steer (FL, FR) and spin (all 4)
    this.playerRig.wheelPivots[0].rotation.y = c.steerAngle;
    this.playerRig.wheelPivots[1].rotation.y = c.steerAngle;
    for (let i = 0; i < 4; i++) {
      this.playerRig.wheelSpinners[i].rotation.x = c.wheelSpin;
    }

    // Dynamic brake & reverse lamps
    this.playerRig.brakeLightMat.emissiveIntensity = c.braking || c.handbraking ? 2.4 : 0.42;
    this.playerRig.reverseLightMat.emissiveIntensity = c.reversing ? 2.2 : 0.0;
  }

  private snapCameraImmediate(): void {
    const c = this.carState;
    const fwdX = Math.sin(c.heading);
    const fwdZ = Math.cos(c.heading);
    this.camPos.set(c.x - fwdX * 7.6, 3.6, c.z - fwdZ * 7.6);
    this.camLook.set(c.x + fwdX * 2.5, 1.1, c.z + fwdZ * 2.5);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateCamera(dt: number): void {
    const c = this.carState;
    const fwdX = Math.sin(c.heading);
    const fwdZ = Math.cos(c.heading);

    if (this.screen === 'title' || this.screen === 'levels' || this.screen === 'settings' || this.screen === 'exit') {
      this.titleOrbitTime += dt * 0.16;
      const dist = 8.4;
      _vecA.set(
        c.x + Math.sin(this.titleOrbitTime + 0.65) * dist,
        2.75 + Math.sin(this.titleOrbitTime * 0.7) * 0.25,
        c.z + Math.cos(this.titleOrbitTime + 0.65) * dist,
      );
      _vecB.set(c.x, 0.95, c.z + 0.35);
      const damp = 1 - Math.exp(-4.5 * dt);
      this.camPos.lerp(_vecA, damp);
      this.camLook.lerp(_vecB, damp);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.screen === 'garage') {
      if (!this.isDraggingGarage) {
        this.garageOrbitAngle += dt * 0.22;
      }
      const dist = 6.6;
      _vecA.set(
        c.x + Math.sin(this.garageOrbitAngle) * dist,
        2.05,
        c.z + Math.cos(this.garageOrbitAngle) * dist,
      );
      _vecB.set(c.x, 0.82, c.z);
      const damp = 1 - Math.exp(-7 * dt);
      this.camPos.lerp(_vecA, damp);
      this.camLook.lerp(_vecB, damp);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Active Gameplay / Pause / Results Camera Modes
    const sens = this.settings.cameraSensitivity;
    const isIndoor =
      this.currentLevel.theme === 'underground' || this.currentLevel.theme === 'multi_level';

    if (this.cameraMode === 'cockpit' && this.playerRig) {
      _vecA.copy(this.playerRig.cockpitAnchor);
      _vecA.applyMatrix4(this.playerRig.root.matrixWorld);
      this.camera.position.copy(_vecA);
      _vecB.set(c.x + fwdX * 14, 1.15, c.z + fwdZ * 14);
      this.camera.lookAt(_vecB);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 66, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'bumper' && this.playerRig) {
      _vecA.copy(this.playerRig.bumperAnchor);
      _vecA.applyMatrix4(this.playerRig.root.matrixWorld);
      this.camera.position.copy(_vecA);
      _vecB.set(c.x + fwdX * 16, 0.58, c.z + fwdZ * 16);
      this.camera.lookAt(_vecB);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'topdown') {
      const h = isIndoor ? 3.9 : 19.5;
      _vecA.set(c.x, h, c.z - (isIndoor ? 2.5 : 0.8));
      _vecB.set(c.x, 0.2, c.z + 0.5);
      const damp = 1 - Math.exp(-8 * dt);
      this.camPos.lerp(_vecA, damp);
      this.camLook.lerp(_vecB, damp);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, isIndoor ? 78 : 54, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Default: Third-person smooth chase camera
    const speedFrac = Math.min(1, Math.abs(c.speed) / 20);
    const lookSign = c.reversing && c.speed < -0.5 ? -1 : 1;
    const chaseDist = (isIndoor ? 6.2 : 6.9) + speedFrac * 1.4;
    const chaseHeight = isIndoor ? 2.45 : 2.75;
    _vecA.set(
      c.x - fwdX * chaseDist * lookSign,
      chaseHeight,
      c.z - fwdZ * chaseDist * lookSign,
    );
    // Keep camera inside garage bounds softly
    const hw = this.currentLevel.arenaWidth * 0.5 - 0.8;
    const hl = this.currentLevel.arenaLength * 0.5 - 0.8;
    if (isIndoor) {
      _vecA.x = Math.max(-hw, Math.min(hw, _vecA.x));
      _vecA.z = Math.max(-hl, Math.min(hl, _vecA.z));
    }

    _vecB.set(c.x + fwdX * 3.0 * lookSign, 1.08, c.z + fwdZ * 3.0 * lookSign);
    const damp = 1 - Math.exp(-(6.2 * sens) * dt);
    this.camPos.lerp(_vecA, damp);
    this.camLook.lerp(_vecB, damp);

    // Subtle decaying trauma camera shake on collision impact
    if (this.camTrauma > 0.001) {
      this.camTrauma = Math.max(0, this.camTrauma - dt * 2.2);
      const shake = this.camTrauma * this.camTrauma * 0.28;
      _vecC.set(
        (Math.random() - 0.5) * shake,
        (Math.random() - 0.5) * shake,
        (Math.random() - 0.5) * shake,
      );
      this.camera.position.copy(this.camPos).add(_vecC);
    } else {
      this.camera.position.copy(this.camPos);
    }
    this.camera.lookAt(this.camLook);

    const targetFov = 58 + speedFrac * 7;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private updateParkingVisuals(parkingState: HudSnapshot['parkingState'], dt: number): void {
    if (!this.currentEnv) return;
    this.animTime += dt;
    // Animate floating directional arrow bobbing smoothly above parking bay
    this.currentEnv.arrowGroup.position.y = 2.25 + Math.sin(this.animTime * 3.2) * 0.2;
    this.currentEnv.arrowGroup.rotation.y += dt * 1.4;

    if (parkingState === 'hold' || parkingState === 'parked') {
      _color.setHex(0x10b981); // emerald lock-in
    } else if (parkingState === 'wrong_dir') {
      _color.setHex(0xef4444); // red wrong direction
    } else if (parkingState === 'aligning') {
      _color.setHex(0x06b6d4); // cyan aligning
    } else {
      _color.setHex(0xf59e0b); // amber default target
    }
    this.currentEnv.parkingZoneFrameMat.color.copy(_color);
    this.currentEnv.parkingZoneFrameMat.emissive.copy(_color);
    this.currentEnv.parkingZoneFillMat.color.copy(_color);
  }

  private pushHudSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 95) return; // <= 10 Hz throttled HUD update
    this.lastHudPush = now;

    const lv = this.gameMode === 'freedrive' ? FREE_DRIVE_LEVEL : this.currentLevel;
    const spec = VEHICLE_SPECS[this.currentVehicleId];
    const park = evaluateParking(
      this.carState,
      spec,
      lv.parkingZone,
      this.holdProgress,
      0,
      this.gameMode === 'freedrive',
    );

    let parkingState: HudSnapshot['parkingState'] = 'far';
    if (this.missionEnded && park.completed) parkingState = 'parked';
    else if (park.wrongDirection && park.distanceToZone < 8) parkingState = 'wrong_dir';
    else if (park.progress > 0.02) parkingState = 'hold';
    else if (park.inside) parkingState = 'aligning';
    else if (park.distanceToZone < 10) parkingState = 'approaching';

    const gearLabel =
      this.carState.gear === -1
        ? 'R'
        : this.carState.gear === 0
          ? 'N'
          : this.settings.transmission === 'manual'
            ? String(this.carState.gear)
            : 'D';

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(Math.abs(this.carState.speed) * 3.6),
      gearLabel,
      rpm: this.carState.rpm,
      timeRemaining:
        this.gameMode === 'freedrive' ? 0 : Math.max(0, lv.timeLimit - this.elapsedTime),
      elapsedTime: this.elapsedTime,
      collisions: this.collisions,
      damage: Math.round(this.carState.damage),
      distanceToZone: Math.round(park.distanceToZone * 10) / 10,
      alignmentScore: this.parkingAlignment,
      parkingProgress: this.holdProgress,
      parkingState,
      cameraMode: this.cameraMode,
      braking: this.carState.braking,
      reversing: this.carState.reversing,
      handbraking: this.carState.handbraking,
      steerAngle: this.carState.steerAngle,
      levelId: lv.id,
      levelTitle: lv.title,
      hintText: lv.description,
      carX: this.carState.x,
      carZ: this.carState.z,
      carHeading: this.carState.heading,
      zoneX: lv.parkingZone.x,
      zoneZ: lv.parkingZone.z,
      zoneHeading: lv.parkingZone.heading,
      collisionFlash: this.collisionFlash,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = now;

    const lv = this.gameMode === 'freedrive' ? FREE_DRIVE_LEVEL : this.currentLevel;
    const spec = VEHICLE_SPECS[this.currentVehicleId];

    if (this.screen === 'playing' && !this.missionEnded) {
      const input = this.gatherInput();
      stepCarPhysics(
        this.carState,
        input,
        spec,
        dt,
        this.settings.transmission,
        this.currentUpgrades,
      );

      // Update collision detection & impact juice
      this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
      this.collisionFlash = Math.max(0, this.collisionFlash - dt * 2.5);
      const hits = resolveCarCollisions(this.carState, spec, lv);
      if (hits.length > 0 && this.collisionCooldown <= 0) {
        const biggest = hits[0];
        this.collisions += 1;
        this.collisionCooldown = 0.5;
        this.collisionFlash = 1.0;
        this.camTrauma = Math.min(1, this.camTrauma + Math.min(0.85, biggest.impactSpeed * 0.16 + 0.2));
        this.sound.playCollision(biggest.impactSpeed);
        this.spawnParticles(biggest.contactX, biggest.contactZ, 12);
      }

      // Mission timer & parking detection
      this.elapsedTime += dt;
      const park = evaluateParking(
        this.carState,
        spec,
        lv.parkingZone,
        this.holdProgress,
        dt,
        this.gameMode === 'freedrive',
      );
      this.holdProgress = park.progress;
      this.parkingAlignment = park.alignmentScore;

      let pState: HudSnapshot['parkingState'] = 'far';
      if (park.wrongDirection && park.distanceToZone < 8) pState = 'wrong_dir';
      else if (park.progress > 0.02) pState = 'hold';
      else if (park.inside) pState = 'aligning';
      else if (park.distanceToZone < 10) pState = 'approaching';
      this.updateParkingVisuals(pState, dt);

      // Audio synthesis
      this.sound.updateDriving(
        true,
        this.carState.rpm,
        this.carState.throttle,
        this.carState.speed,
        this.carState.handbraking,
        Math.abs(this.carState.steerAngle),
        this.carState.reversing,
        dt,
      );

      // Check completion (or time up in timed modes)
      if (park.completed && this.gameMode !== 'freedrive') {
        this.missionEnded = true;
        this.sound.playSuccess();
        const result = calculateScore(
          lv,
          this.elapsedTime,
          this.collisions,
          park.alignmentScore,
          this.carState.steeringSmoothness,
          true,
        );
        this.callbacks.onMissionComplete(result);
      } else if (this.gameMode !== 'freedrive' && this.elapsedTime >= lv.timeLimit) {
        this.missionEnded = true;
        const result = calculateScore(
          lv,
          lv.timeLimit,
          this.collisions,
          park.alignmentScore,
          this.carState.steeringSmoothness,
          false,
        );
        this.callbacks.onMissionComplete(result);
      }

      this.syncCarVisuals();
      this.pushHudSnapshot(false);
    } else {
      this.sound.updateDriving(false, 0, 0, 0, false, 0, false, dt);
      this.updateParkingVisuals('far', dt);
      this.syncCarVisuals();
    }

    this.updateParticles(dt);
    this.updateCamera(dt);

    // Move shadow light target softly with the player car for crisp close-up shadows
    if (!this.isSoftwareGl) {
      this.sunLight.target.position.set(this.carState.x, 0, this.carState.z);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.currentEnv?.dispose();
    this.playerRig?.dispose();
    this.textures.dispose();
    this.sound.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
