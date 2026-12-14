import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RajasthaniAudio } from './audio';
import { CharacterRig, createCharacterRig, createVehicleMesh, VehicleVisual } from './models';
import { MultiplayerClient, RemotePlayerPayload } from './multiplayer';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  ActiveMissionState,
  CameraMode,
  CareerSave,
  ChatMessage,
  GameMode,
  HudSnapshot,
  MissionDef,
  MultiplayerStatus,
  RadarBlip,
  RadarSnapshot,
  RadioStation,
  TimeOfDay,
  VehicleType,
  WeaponMode,
} from './types';
import {
  buildRajasthaniWorld,
  getDistrictAt,
  groundHeightAt,
  LandmarkPoint,
  WORLD_BOUND,
  WorldData,
} from './world';

const STORAGE_KEY = 'gta_rajasthan_career_v1';

const VEHICLE_SPECS: Record<
  VehicleType,
  { name: string; maxSpeed: number; accel: number; turnSpeed: number; radius: number; eyeY: number; dashZ: number }
> = {
  auto: { name: 'Jaipur Auto-Rickshaw', maxSpeed: 25, accel: 21, turnSpeed: 2.8, radius: 1.4, eyeY: 1.45, dashZ: 0.72 },
  bullet: { name: 'Royal Bullet 350', maxSpeed: 38, accel: 29, turnSpeed: 3.1, radius: 1.1, eyeY: 1.42, dashZ: 0.35 },
  thar: { name: 'Thar Desert 4x4', maxSpeed: 35, accel: 25, turnSpeed: 2.25, radius: 1.9, eyeY: 1.56, dashZ: 0.45 },
  ambassador: { name: 'Heritage Ambassador', maxSpeed: 32, accel: 22, turnSpeed: 2.35, radius: 1.9, eyeY: 1.32, dashZ: 0.52 },
  camel: { name: 'Marwari Camel Mount', maxSpeed: 18, accel: 16, turnSpeed: 2.9, radius: 1.3, eyeY: 2.45, dashZ: 0.25 },
  police: { name: 'Rajasthan Police Gypsy', maxSpeed: 36, accel: 26, turnSpeed: 2.45, radius: 1.9, eyeY: 1.56, dashZ: 0.45 },
};

interface VehicleEntity {
  id: number;
  type: VehicleType;
  visual: VehicleVisual;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  speed: number;
  prevSpeed: number;
  steerAngle: number;
  fuel: number;
  isTraffic: boolean;
  isPolice: boolean;
  trafficDir: number;
  occupiedByPlayer: boolean;
}

interface NpcEntity {
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  walkPhase: number;
  panicTimer: number;
  wanderTimer: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface RemoteEntity {
  id: string;
  name: string;
  color: number;
  district: string;
  rig: CharacterRig;
  labelSprite: THREE.Sprite;
  vehicleVisual: VehicleVisual | null;
  vehicleType: VehicleType | null;
  vehicleColor: number | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  speed: number;
  inVehicle: boolean;
  walkPhase: number;
  boosting: boolean;
}

// Module-scoped zero-GC scratch vectors
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _zenithTmp = new THREE.Color();
const _horizonTmp = new THREE.Color();
const _sunColTmp = new THREE.Color();

function detectSoftwareGl(): boolean {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class GtaRajasthanEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;
  private world: WorldData;
  public audio: RajasthaniAudio;

  // Lighting
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private headlightL: THREE.SpotLight;
  private headlightR: THREE.SpotLight;
  private headlightsOn = false;

  // Cockpit Simulator Rig
  private cockpitGroup: THREE.Group;
  private steeringWheel: THREE.Group;

  // Player state
  private playerRig: CharacterRig;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 66; // Start near Patrika Gate / Jawahar Circle facing North!
  private playerVy = 0;
  private playerYaw = Math.PI;
  private playerWalkPhase = 0;
  private playerHealth = 100;
  private readonly maxHealth = 100;
  private stamina = 100;
  private playerPunchTimer = 0;
  private weapon: WeaponMode = 'patakha';
  private fireCooldown = 0;
  private chaiCooldown = 0;
  private refuelCooldown = 0;

  // Camera & 360 Look-Around
  private cameraYaw = Math.PI;
  private cameraPitch = 0.24;
  private camDistanceOffset = 0;
  private cameraMode: CameraMode = 'chase';
  private lookPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private manualLookCooldown = 0;

  // Game & Simulator Telemetry
  private started = false;
  private paused = false;
  private wasted = false;
  private wastedTimer = 0;
  private cash = 1800;
  private missionsCompleted = 0;
  private bestSpeedKmh = 0;
  private collectedIds = new Set<string>();
  private wantedLevel = 0;
  private wantedHeat = 0;
  private wantedEvadeTimer = 0;
  private timeOfDay: TimeOfDay = 'golden';
  private autoTimeCycle = true;
  private gameTimeHours = 17.5; // 17:30 Golden Hour Jaipur
  private radioStation: RadioStation = 'off';
  private rpm = 850;
  private gear = 'N';
  private nitro = 100;
  private vehicleAirTime = 0;
  private nitroExhaustAccum = 0;
  private speedTrapCooldown = 0;

  // Entities
  private vehicles: VehicleEntity[] = [];
  private activeVehicle: VehicleEntity | null = null;
  private deliveredVehicleId: number | null = null;
  private npcs: NpcEntity[] = [];
  private projectiles: Projectile[] = [];
  private particles: BurstParticle[] = [];

  // Mission, Taxi Fare & Waypoint 3D Beacons
  private activeMission: ActiveMissionState | null = null;
  private missionBeacons: THREE.Mesh[] = [];
  private checkpointRing: THREE.Group;
  private taxiRing: THREE.Group;
  private taxiFare: {
    stage: 'pickup' | 'dropoff';
    passengerName: string;
    pickup: LandmarkPoint;
    dropoff: LandmarkPoint;
    reward: number;
  } | null = null;
  private missionBanner: HudSnapshot['missionBanner'] = null;
  private missionBannerTimer = 0;
  private sprayCooldown = 0;

  // Input
  private keys: Record<string, boolean> = {};
  private joyX = 0;
  private joyY = 0;
  private virtualSprint = false;
  private virtualBoost = false;

  // Loop & Multiplayer
  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private hudEmitAccum = 0;
  private mpSendAccum = 0;
  private disposed = false;
  private gameMode: GameMode = 'single';
  private roomCode = 'JAIPUR-1';
  private playerName = 'Veer';
  private playerColor = 0x38bdf8;
  private mpStatus: MultiplayerStatus = 'disconnected';
  private mpClient: MultiplayerClient;
  private remotePlayers = new Map<string, RemoteEntity>();
  private chatMessages: ChatMessage[] = [];
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onContextLost?: (lost: boolean) => void;
  public radarSnapshot: RadarSnapshot = {
    playerX: 0,
    playerZ: 66,
    playerYaw: Math.PI,
    cameraYaw: Math.PI,
    blips: [],
  };

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onContextLost?: (lost: boolean) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLost = onContextLost;
    this.audio = new RajasthaniAudio();

    this.loadCareer();

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.style.outline = 'none';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.18,
      520
    );
    this.camera.position.set(0, 12, 108);

    // 3-Point Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xfde68a, 0x92400e, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffedd5, 2.2);
    this.sunLight.position.set(85, 110, 60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 300;
    const d = 115;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-70, 50, -80);
    this.scene.add(this.rimLight);

    // Vehicle SpotLight Headlights
    this.headlightL = new THREE.SpotLight(0xfffbeb, 0, 42, Math.PI / 5.5, 0.45, 1.3);
    this.headlightR = new THREE.SpotLight(0xfffbeb, 0, 42, Math.PI / 5.5, 0.45, 1.3);
    this.scene.add(this.headlightL, this.headlightL.target, this.headlightR, this.headlightR.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildRajasthaniWorld(this.scene, this.textures);

    for (const c of this.world.collectibles) {
      if (this.collectedIds.has(c.id)) {
        c.collected = true;
        c.mesh.visible = false;
      }
    }

    // Player Rig (spawned just south of Patrika Gate & Jawahar Circle)
    this.playerRig = createCharacterRig(this.textures, 'player');
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.scene.add(this.playerRig.group);

    // Cockpit Dashboard & Steering Wheel Overlay Rig
    const { cockpitGroup, steeringWheel } = this.createCockpitRig();
    this.cockpitGroup = cockpitGroup;
    this.steeringWheel = steeringWheel;
    this.cockpitGroup.visible = false;
    this.scene.add(this.cockpitGroup);

    // Spawn Parked Vehicles & Camels
    let vid = 1;
    for (const sp of this.world.vehicleSpawns) {
      this.spawnVehicle(vid++, sp.type, sp.x, sp.z, sp.yaw, false, false);
    }

    // Spawn Ambient Roaming Traffic
    const trafficRoutes: Array<{ type: VehicleType; x: number; z: number; dir: number }> = [
      { type: 'auto', x: -70, z: -40, dir: 0 },
      { type: 'ambassador', x: 70, z: 30, dir: 2 },
      { type: 'auto', x: -35, z: -70, dir: 1 },
      { type: 'thar', x: 40, z: 70, dir: 3 },
      { type: 'bullet', x: 0, z: -90, dir: 0 },
      { type: 'auto', x: 125, z: -10, dir: 2 },
    ];
    for (const tr of trafficRoutes) {
      const yaw = tr.dir === 0 ? 0 : tr.dir === 1 ? Math.PI / 2 : tr.dir === 2 ? Math.PI : -Math.PI / 2;
      const v = this.spawnVehicle(vid++, tr.type, tr.x, tr.z, yaw, true, false);
      v.trafficDir = tr.dir;
    }

    // Spawn Pedestrians around Patrika Gate, Johari Bazaar & Ghat
    const npcSpots: Array<[number, number]> = [
      [-14, -10],
      [14, -10],
      [-14, 10],
      [14, 10],
      [-12, 78],
      [12, 78],
      [-12, 92],
      [12, 92],
      [-28, 8],
      [28, -8],
      [-8, 30],
      [8, -30],
      [82, 82],
      [95, 76],
      [-78, 80],
      [-60, -25],
      [60, 25],
      [-105, -105],
    ];
    for (const [nx, nz] of npcSpots) {
      const rig = createCharacterRig(this.textures, 'citizen');
      const ny = groundHeightAt(nx, nz);
      rig.group.position.set(nx, ny, nz);
      this.scene.add(rig.group);
      this.npcs.push({
        rig,
        x: nx,
        y: ny,
        z: nz,
        yaw: Math.random() * Math.PI * 2,
        walkPhase: Math.random() * 6,
        panicTimer: 0,
        wanderTimer: 2 + Math.random() * 3,
      });
    }

    // Mission Start Beacons
    const beaconGeo = new THREE.CylinderGeometry(1.4, 1.4, 0.25, 20);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.75,
    });
    for (const m of this.world.missions) {
      const bm = new THREE.Mesh(beaconGeo, beaconMat);
      bm.position.set(m.startPos.x, groundHeightAt(m.startPos.x, m.startPos.z) + 0.16, m.startPos.z);
      this.scene.add(bm);
      this.missionBeacons.push(bm);
    }

    // Active Mission Checkpoint Ring
    this.checkpointRing = new THREE.Group();
    const ringBase = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.3, 28),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
    );
    ringBase.rotation.x = -Math.PI / 2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.4, 16, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 8;
    this.checkpointRing.add(ringBase, beam);
    this.checkpointRing.visible = false;
    this.scene.add(this.checkpointRing);

    // Jaipur Taxi / Auto Fare Pickup & Dropoff Ring
    this.taxiRing = new THREE.Group();
    const tRingBase = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.1, 28),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
    );
    tRingBase.rotation.x = -Math.PI / 2;
    const tBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 1.25, 14, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      })
    );
    tBeam.position.y = 7;
    this.taxiRing.add(tRingBase, tBeam);
    this.taxiRing.visible = false;
    this.scene.add(this.taxiRing);

    this.applyTimeOfDay('golden');

    this.mpClient = new MultiplayerClient({
      onStatusChange: (status) => {
        this.mpStatus = status;
        this.emitHud();
      },
      onWelcome: (localId, roomId, players) => {
        this.roomCode = roomId;
        this.clearRemotePlayers();
        for (const p of players) {
          if (p.id !== localId) {
            this.upsertRemotePlayer(p);
          }
        }
        this.showBanner(`Room ${roomId}`, `${players.length} player(s) in Jaipur Online`, 'emerald');
        this.emitHud();
      },
      onPlayerJoined: (player) => {
        if (player.id === this.mpClient.localPlayerId) return;
        const isNew = !this.remotePlayers.has(player.id);
        this.upsertRemotePlayer(player);
        if (isNew) {
          this.showBanner(`${player.name} Joined`, `Arrived in ${this.roomCode}`, 'emerald');
        }
        this.emitHud();
      },
      onPlayerUpdate: (player) => {
        if (player.id === this.mpClient.localPlayerId) return;
        this.upsertRemotePlayer(player);
      },
      onPlayerLeft: (playerId) => {
        const rp = this.remotePlayers.get(playerId);
        if (rp) {
          this.showBanner(`${rp.name} Left`, 'Disconnected from room', 'crimson');
        }
        this.removeRemotePlayer(playerId);
        this.emitHud();
      },
      onChat: (msg) => {
        this.chatMessages = [...this.chatMessages.slice(-24), msg];
        this.emitHud();
      },
      onRemoteHorn: (playerId, vehicleType) => {
        const rp = this.remotePlayers.get(playerId);
        if (rp && Math.hypot(rp.x - this.playerX, rp.z - this.playerZ) < 60) {
          this.audio.playHorn(vehicleType);
        }
      },
      onRemoteFire: (_playerId, x, y, z, vx, vy, vz) => {
        const projMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        projMesh.position.set(x, y, z);
        this.scene.add(projMesh);
        this.projectiles.push({ mesh: projMesh, x, y, z, vx, vy, vz, life: 1.8 });
      },
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.tick();
  }

  private createCockpitRig(): { cockpitGroup: THREE.Group; steeringWheel: THREE.Group } {
    const cockpitGroup = new THREE.Group();
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.68, metalness: 0.18 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.72, metalness: 0.08 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.2, metalness: 0.9 });

    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.45), dashMat);
    dash.position.set(0, -0.34, -0.56);
    cockpitGroup.add(dash);

    const binnacle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 14), dashMat);
    binnacle.rotation.x = Math.PI / 2;
    binnacle.position.set(0, -0.22, -0.5);
    cockpitGroup.add(binnacle);

    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    dial.position.set(0, -0.22, -0.425);
    cockpitGroup.add(dial);

    const steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, -0.26, -0.36);
    steeringWheel.rotation.x = -0.36;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 10, 24), leatherMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), chromeMat);
    hub.rotation.x = Math.PI / 2;
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.02), chromeMat);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.02), chromeMat);
    spoke2.position.y = -0.08;
    steeringWheel.add(rim, hub, spoke1, spoke2);
    cockpitGroup.add(steeringWheel);

    return { cockpitGroup, steeringWheel };
  }

  private spawnVehicle(
    id: number,
    type: VehicleType,
    x: number,
    z: number,
    yaw: number,
    isTraffic: boolean,
    isPolice: boolean
  ): VehicleEntity {
    const visual = createVehicleMesh(type, this.textures);
    const y = groundHeightAt(x, z);
    visual.group.position.set(x, y, z);
    visual.group.rotation.y = yaw;
    this.scene.add(visual.group);

    const entity: VehicleEntity = {
      id,
      type,
      visual,
      x,
      y,
      z,
      vy: 0,
      yaw,
      speed: isTraffic ? 8 : 0,
      prevSpeed: 0,
      steerAngle: 0,
      fuel: 100,
      isTraffic,
      isPolice,
      trafficDir: 0,
      occupiedByPlayer: false,
    };
    this.vehicles.push(entity);
    return entity;
  }

  private loadCareer() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<CareerSave>;
      if (typeof parsed.cash === 'number') this.cash = parsed.cash;
      if (typeof parsed.missionsCompleted === 'number') this.missionsCompleted = parsed.missionsCompleted;
      if (typeof parsed.bestSpeedKmh === 'number') this.bestSpeedKmh = parsed.bestSpeedKmh;
      if (Array.isArray(parsed.collectiblesIds)) {
        this.collectedIds = new Set(parsed.collectiblesIds);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private saveCareer() {
    try {
      const save: CareerSave = {
        cash: this.cash,
        missionsCompleted: this.missionsCompleted,
        collectiblesIds: Array.from(this.collectedIds),
        bestSpeedKmh: this.bestSpeedKmh,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage errors
    }
  }

  private createNameLabelSprite(name: string, colorHex: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(18, 14, 11, 0.85)';
    ctx.fillRect(16, 10, 224, 44);
    ctx.strokeStyle = `#${colorHex.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 10, 224, 44);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 14), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.4, 0.6, 1);
    return sprite;
  }

  private upsertRemotePlayer(p: RemotePlayerPayload) {
    let rp = this.remotePlayers.get(p.id);
    if (!rp) {
      const rig = createCharacterRig(this.textures, 'citizen');
      rig.group.position.set(p.x, p.y, p.z);
      this.scene.add(rig.group);

      const labelSprite = this.createNameLabelSprite(p.name, p.color || 0x38bdf8);
      labelSprite.position.set(p.x, p.y + 2.6, p.z);
      this.scene.add(labelSprite);

      rp = {
        id: p.id,
        name: p.name,
        color: p.color || 0x38bdf8,
        district: p.district || 'Jaipur',
        rig,
        labelSprite,
        vehicleVisual: null,
        vehicleType: null,
        vehicleColor: null,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        targetX: p.x,
        targetY: p.y,
        targetZ: p.z,
        targetYaw: p.yaw,
        speed: p.speed,
        inVehicle: p.inVehicle,
        walkPhase: p.walkPhase,
        boosting: p.boosting,
      };
      this.remotePlayers.set(p.id, rp);
    }

    rp.name = p.name;
    rp.district = p.district || rp.district;
    rp.targetX = p.x;
    rp.targetY = p.y;
    rp.targetZ = p.z;
    rp.targetYaw = p.yaw;
    rp.speed = p.speed;
    rp.inVehicle = p.inVehicle;
    rp.walkPhase = p.walkPhase;
    rp.boosting = p.boosting;

    if (p.inVehicle && p.vehicleType) {
      if (rp.vehicleType !== p.vehicleType) {
        if (rp.vehicleVisual) {
          this.scene.remove(rp.vehicleVisual.group);
        }
        rp.vehicleVisual = createVehicleMesh(p.vehicleType, this.textures);
        rp.vehicleType = p.vehicleType;
        rp.vehicleVisual.group.position.set(rp.x, rp.y, rp.z);
        this.scene.add(rp.vehicleVisual.group);
      }
      if (rp.vehicleVisual && p.vehicleColor !== null && rp.vehicleColor !== p.vehicleColor) {
        rp.vehicleColor = p.vehicleColor;
        rp.vehicleVisual.paintMaterials?.forEach((m) => m.color.setHex(p.vehicleColor!));
      }
      rp.rig.group.visible = false;
      if (rp.vehicleVisual) rp.vehicleVisual.group.visible = true;
    } else {
      rp.rig.group.visible = true;
      if (rp.vehicleVisual) rp.vehicleVisual.group.visible = false;
    }
  }

  private removeRemotePlayer(playerId: string) {
    const rp = this.remotePlayers.get(playerId);
    if (!rp) return;
    this.scene.remove(rp.rig.group);
    this.scene.remove(rp.labelSprite);
    (rp.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
    rp.labelSprite.material.dispose();
    if (rp.vehicleVisual) {
      this.scene.remove(rp.vehicleVisual.group);
    }
    this.remotePlayers.delete(playerId);
  }

  private clearRemotePlayers() {
    for (const id of Array.from(this.remotePlayers.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  public startSinglePlayer() {
    this.mpClient.disconnect();
    this.clearRemotePlayers();
    this.chatMessages = [];
    this.gameMode = 'single';
    this.startGameInternal('Padharo Jaipur · Single Player', 'Free-roam Patrika Gate, Hawa Mahal & Nahargarh Fort');
  }

  public startMultiplayer(playerName: string, roomCode: string) {
    this.gameMode = 'multi';
    this.playerName = playerName.trim() || 'Veer';
    this.roomCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'JAIPUR-1';
    this.chatMessages = [];
    this.clearRemotePlayers();
    this.startGameInternal(`Jaipur Online · ${this.roomCode}`, `Connecting as ${this.playerName}...`);
    this.mpClient.connect(this.roomCode, this.playerName, this.playerColor, {
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      yaw: this.playerYaw,
    });
  }

  public returnToMenu() {
    this.mpClient.disconnect();
    this.clearRemotePlayers();
    this.started = false;
    this.paused = false;
    this.activeMission = null;
    this.taxiFare = null;
    this.checkpointRing.visible = false;
    this.taxiRing.visible = false;
    this.emitHud();
  }

  public sendChatMessage(text: string) {
    const clean = text.trim();
    if (!clean || this.gameMode !== 'multi') return;
    this.mpClient.sendChat(clean);
  }

  private startGameInternal(title: string, subtitle: string) {
    this.audio.unlock();
    this.started = true;
    this.paused = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.focus();
    this.renderer.domElement.focus();
    this.showBanner(title, subtitle, 'gold');
    this.emitHud();
  }

  public startGame() {
    this.startSinglePlayer();
  }

  public setPaused(p: boolean) {
    this.paused = p;
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode !== 'cockpit' && !this.activeVehicle) {
      this.playerRig.group.visible = true;
    }
    this.emitHud();
  }

  public cycleCameraMode() {
    const order: CameraMode[] = ['chase', 'cockpit', 'cinematic'];
    this.setCameraMode(order[(order.indexOf(this.cameraMode) + 1) % order.length]);
  }

  public setWeapon(w: WeaponMode) {
    this.weapon = w;
    this.emitHud();
  }

  public toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.emitHud();
  }

  public toggleAutoTimeCycle() {
    this.autoTimeCycle = !this.autoTimeCycle;
    this.emitHud();
  }

  public cycleRadio() {
    const order: RadioStation[] = ['off', 'mirchi', 'jaipur', 'thar'];
    const next = order[(order.indexOf(this.radioStation) + 1) % order.length];
    this.setRadioStation(next);
  }

  public setRadioStation(station: RadioStation) {
    this.radioStation = station;
    this.audio.setRadioStation(station);
    this.emitHud();
  }

  public rotateCamera(dx: number, dy: number) {
    this.cameraYaw -= dx * 0.0068;
    const minPitch = this.cameraMode === 'cockpit' ? -0.45 : 0.04;
    const maxPitch = this.cameraMode === 'cockpit' ? 0.55 : 0.92;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0052, minPitch, maxPitch);
    this.manualLookCooldown = 2.8;
  }

  public applyTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    if (tod === 'golden') this.gameTimeHours = 17.5;
    else if (tod === 'noon') this.gameTimeHours = 12.5;
    else this.gameTimeHours = 22.0;

    this.headlightsOn = tod === 'night';
    this.syncLightingToHour();
    this.emitHud();
  }

  private syncLightingToHour() {
    const h = ((this.gameTimeHours % 24) + 24) % 24;
    // Day intensity factor: 0 at night, 1 at noon
    const daySin = Math.sin(((h - 6) / 12) * Math.PI);
    const nightMix = THREE.MathUtils.clamp(1 - (daySin + 0.15) / 0.5, 0, 1);
    const goldenFactor = THREE.MathUtils.clamp(1 - Math.abs(daySin - 0.35) * 2.1, 0, 1) * (1 - nightMix);

    if (nightMix > 0.65) this.timeOfDay = 'night';
    else if (goldenFactor > 0.38) this.timeOfDay = 'golden';
    else this.timeOfDay = 'noon';

    const sunAngle = ((h - 6) / 12) * Math.PI;
    const sunY = Math.max(18, Math.sin(sunAngle) * 140);
    const sunX = Math.cos(sunAngle) * 120;
    this.sunLight.position.set(sunX, nightMix > 0.7 ? 95 : sunY, 55);

    // Sky & Fog colors
    const skyU = this.world.skyMaterial.uniforms;
    if (nightMix > 0.5) {
      const t = (nightMix - 0.5) * 2;
      _zenithTmp.setHex(0x28558c).lerp(new THREE.Color(0x060714), t);
      _horizonTmp.setHex(0xf4a261).lerp(new THREE.Color(0x17142b), t);
      _sunColTmp.setHex(0xffd6a5).lerp(new THREE.Color(0xa5b4fc), t);
      this.sunLight.intensity = THREE.MathUtils.lerp(2.2, 0.92, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.75, 0.58, t);
      this.rimLight.intensity = THREE.MathUtils.lerp(0.55, 0.78, t);
    } else {
      const noonMix = THREE.MathUtils.clamp(daySin, 0, 1);
      _zenithTmp.setHex(0x28558c).lerp(new THREE.Color(0x1d68c4), noonMix);
      _horizonTmp.setHex(0xf4a261).lerp(new THREE.Color(0xbfe2ff), noonMix);
      _sunColTmp.setHex(0xffd6a5).lerp(new THREE.Color(0xfffbeb), noonMix);
      this.sunLight.intensity = THREE.MathUtils.lerp(2.25, 2.55, noonMix);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.76, 0.88, noonMix);
      this.rimLight.intensity = 0.5;
    }

    this.sunLight.color.copy(_sunColTmp);
    skyU.uZenithColor.value.copy(_zenithTmp);
    skyU.uHorizonColor.value.copy(_horizonTmp);
    skyU.uNightMix.value = nightMix;
    skyU.uSunDir.value.copy(this.sunLight.position).normalize();

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_horizonTmp);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0024, 0.0042, nightMix);
    }

    const lanternGlow = nightMix > 0.45 ? 2.8 : goldenFactor > 0.3 ? 0.55 : 0.12;
    this.setNightLanterns(lanternGlow);
  }

  private setNightLanterns(intensity: number) {
    for (const pl of this.world.nightLights) {
      pl.intensity = intensity;
    }
    for (const m of this.world.lanternMeshes) {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = intensity > 1 ? 2.5 : 0.6;
    }
  }

  private formatClock(): string {
    const h = Math.floor(((this.gameTimeHours % 24) + 24) % 24);
    const m = Math.floor((this.gameTimeHours - Math.floor(this.gameTimeHours)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  public teleportToLandmark(id: string) {
    const lm = this.world.landmarks.find((l) => l.id === id);
    if (!lm) return;
    this.audio.unlock();
    const ty = groundHeightAt(lm.x, lm.z);
    if (this.activeVehicle) {
      this.activeVehicle.x = lm.x;
      this.activeVehicle.z = lm.z;
      this.activeVehicle.y = ty;
      this.activeVehicle.vy = 0;
      this.activeVehicle.speed = 0;
      this.activeVehicle.visual.group.position.set(lm.x, ty, lm.z);
    }
    this.playerX = lm.x;
    this.playerZ = lm.z;
    this.playerY = ty;
    this.playerVy = 0;
    this.playerRig.group.position.set(lm.x, ty, lm.z);
    this.showBanner(lm.name, 'Jaipur GPS Fast-Travel Complete', 'gold');
    this.emitHud();
  }

  public drinkChai() {
    if (!this.started || this.paused || this.wasted) return;
    if (!this.isNearChaiStall() || this.chaiCooldown > 0) return;
    if (this.cash < 20) {
      this.showBanner('Not Enough Cash', 'Need ₹20 for Jaipur Masala Chai', 'crimson');
      return;
    }
    this.cash -= 20;
    this.chaiCooldown = 4;
    this.playerHealth = Math.min(this.maxHealth, this.playerHealth + 40);
    this.stamina = 100;
    this.audio.playPickup();
    this.showBanner('Kulhad Masala Chai', '+40 HP & Full Stamina Restored (-₹20)', 'emerald');
    this.saveCareer();
    this.emitHud();
  }

  public refuelNow() {
    if (!this.activeVehicle || this.activeVehicle.type === 'camel') return;
    if (!this.isNearFuelPump() || this.refuelCooldown > 0) return;
    if (this.cash < 100) {
      this.showBanner('Not Enough Cash', 'Need ₹100 to top up fuel tank', 'crimson');
      return;
    }
    this.cash -= 100;
    this.refuelCooldown = 4;
    this.activeVehicle.fuel = 100;
    this.audio.playPickup();
    this.showBanner('Tank Full · Jaipur IndianOil', '100% Fuel Restored (-₹100)', 'emerald');
    this.saveCareer();
    this.emitHud();
  }

  public startMissionById(id: string) {
    const def = this.world.missions.find((m) => m.id === id);
    if (!def) return;
    this.beginMission(def);
  }

  public cancelMission() {
    if (!this.activeMission) return;
    this.activeMission = null;
    this.checkpointRing.visible = false;
    this.showBanner('Mission Cancelled', 'Free-roam Jaipur at your own pace', 'crimson');
    this.emitHud();
  }

  public setVirtualBoost(on: boolean) {
    this.virtualBoost = on;
  }

  public deliverVehicle(type: VehicleType) {
    if (!this.started || this.wasted) return;
    this.audio.unlock();
    const spawnDist = 5.4;
    const fx = Math.sin(this.cameraYaw);
    const fz = Math.cos(this.cameraYaw);
    const rawX = this.playerX + fx * spawnDist;
    const rawZ = this.playerZ + fz * spawnDist;
    const safe = this.resolveBuildingCollision(rawX, this.playerY, rawZ, 2.0);
    const yaw = this.cameraYaw;

    // Recycle previous garage-delivered unoccupied vehicle to keep world tidy
    if (this.deliveredVehicleId !== null) {
      const oldIdx = this.vehicles.findIndex((v) => v.id === this.deliveredVehicleId && !v.occupiedByPlayer);
      if (oldIdx !== -1) {
        this.scene.remove(this.vehicles[oldIdx].visual.group);
        this.vehicles.splice(oldIdx, 1);
      }
    }

    const newId = 5000 + Math.floor(Math.random() * 4000);
    const spawned = this.spawnVehicle(newId, type, safe.x, safe.z, yaw, false, false);
    this.deliveredVehicleId = spawned.id;
    this.spawnBurst(safe.x, groundHeightAt(safe.x, safe.z) + 1.0, safe.z, 0xf59e0b, 14);
    this.audio.playPickup();
    this.showBanner(`${VEHICLE_SPECS[type].name}`, 'Delivered right ahead of you!', 'gold');
    this.emitHud();
  }

  public paintActiveVehicle(colorHex: number) {
    if (!this.activeVehicle || !this.activeVehicle.visual.paintMaterials?.length) {
      this.showBanner('Garage Respray', 'Hop into an Auto, Bullet, Thar, or Ambassador first', 'crimson');
      return;
    }
    for (const mat of this.activeVehicle.visual.paintMaterials) {
      mat.color.setHex(colorHex);
    }
    this.audio.playPickup();
    this.spawnBurst(this.playerX, this.playerY + 1.2, this.playerZ, colorHex, 12);
    this.showBanner('Custom Jaipur Paint', `${VEHICLE_SPECS[this.activeVehicle.type].name} resprayed`, 'emerald');
    this.emitHud();
  }

  public startTaxiFare() {
    if (!this.started || this.wasted) return;
    this.audio.unlock();
    const lms = this.world.landmarks;
    if (lms.length < 2) return;
    const i1 = Math.floor(Math.random() * lms.length);
    let i2 = Math.floor(Math.random() * lms.length);
    if (i2 === i1) i2 = (i1 + 1) % lms.length;
    const pickup = lms[i1];
    const dropoff = lms[i2];
    const names = ['Aarav', 'Priya', 'Vikram', 'Meera', 'Kabir', 'Ananya'];
    const passengerName = names[Math.floor(Math.random() * names.length)];
    const dist = Math.hypot(dropoff.x - pickup.x, dropoff.z - pickup.z);
    const reward = Math.max(450, Math.round(dist * 7.5));

    this.taxiFare = {
      stage: 'pickup',
      passengerName,
      pickup,
      dropoff,
      reward,
    };
    this.taxiRing.position.set(pickup.x, groundHeightAt(pickup.x, pickup.z) + 0.14, pickup.z);
    this.taxiRing.visible = true;
    this.audio.playPickup();
    this.showBanner(`Jaipur Fare: ${passengerName}`, `Pick up at ${pickup.name} (₹${reward})`, 'emerald');
    this.emitHud();
  }

  public cancelTaxiFare() {
    if (!this.taxiFare) return;
    this.taxiFare = null;
    this.taxiRing.visible = false;
    this.showBanner('Fare Cancelled', 'Taxi meter cleared', 'crimson');
    this.emitHud();
  }

  public capturePhoto() {
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `gta-rajasthan-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.audio.playPickup();
    this.showBanner('Jaipur Snapshot Saved', 'Photo captured to your downloads', 'gold');
    this.emitHud();
  }

  private beginMission(def: MissionDef) {
    if (def.type === 'bounty') {
      for (const c of this.world.crates) {
        c.broken = false;
        c.mesh.visible = true;
      }
    }
    this.activeMission = {
      def,
      checkpointIndex: 0,
      timeRemaining: def.timeLimit,
      progress: 0,
      totalTargets: def.type === 'bounty' ? 5 : def.checkpoints.length,
    };
    const cp = def.checkpoints[0];
    this.checkpointRing.position.set(cp.x, groundHeightAt(cp.x, cp.z) + 0.12, cp.z);
    this.checkpointRing.visible = true;
    this.showBanner(def.title, def.description, 'gold');
    this.emitHud();
  }

  public triggerActionPrimary() {
    if (!this.started || this.paused || this.wasted) return;
    this.audio.unlock();
    if (this.activeVehicle) {
      this.audio.playHorn(this.activeVehicle.type);
      if (this.gameMode === 'multi') {
        this.mpClient.sendHorn(this.activeVehicle.type);
      }
      for (const npc of this.npcs) {
        if (Math.hypot(npc.x - this.playerX, npc.z - this.playerZ) < 16) {
          npc.panicTimer = 4;
        }
      }
    } else {
      this.performOnFootAttack();
    }
  }

  public triggerEnterExit() {
    if (!this.started || this.paused || this.wasted) return;
    this.audio.unlock();
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      v.occupiedByPlayer = false;
      this.activeVehicle = null;
      this.cockpitGroup.visible = false;
      const sideX = Math.cos(v.yaw) * 2.2;
      const sideZ = -Math.sin(v.yaw) * 2.2;
      this.playerX = THREE.MathUtils.clamp(v.x + sideX, -WORLD_BOUND, WORLD_BOUND);
      this.playerZ = THREE.MathUtils.clamp(v.z + sideZ, -WORLD_BOUND, WORLD_BOUND);
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.group.visible = this.cameraMode !== 'cockpit';
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.emitHud();
      return;
    }

    let closest: VehicleEntity | null = null;
    let minDist = 5.8;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < minDist) {
        minDist = d;
        closest = v;
      }
    }
    if (closest) {
      if (closest.isPolice && this.wantedLevel === 0) {
        this.addHeat(1.1);
      }
      closest.isTraffic = false;
      closest.occupiedByPlayer = true;
      this.activeVehicle = closest;
      this.playerRig.group.visible = false;
      this.cameraYaw = closest.yaw;
      this.manualLookCooldown = 0;
      this.audio.playHorn(closest.type);
      this.emitHud();
    }
  }

  public setJoystick(jx: number, jy: number) {
    this.joyX = jx;
    this.joyY = jy;
  }

  public setVirtualSprint(on: boolean) {
    this.virtualSprint = on;
  }

  public setVirtualKey(code: string, down: boolean) {
    this.keys[code] = down;
  }

  private performOnFootAttack() {
    if (this.fireCooldown > 0) return;
    if (this.weapon === 'fists') {
      this.fireCooldown = 0.35;
      this.playerPunchTimer = 0.25;
      this.audio.playImpact();
      const fx = Math.sin(this.playerYaw);
      const fz = Math.cos(this.playerYaw);
      for (const c of this.world.crates) {
        if (c.broken) continue;
        const dx = c.x - (this.playerX + fx * 1.4);
        const dz = c.z - (this.playerZ + fz * 1.4);
        if (Math.hypot(dx, dz) < 2.2) {
          this.breakCrate(c);
        }
      }
      for (const n of this.npcs) {
        if (Math.hypot(n.x - this.playerX, n.z - this.playerZ) < 4.5) {
          n.panicTimer = 5;
          this.addHeat(0.45);
        }
      }
    } else {
      this.fireCooldown = 0.42;
      this.playerPunchTimer = 0.2;
      this.audio.playPatakha();
      const shootYaw = this.cameraMode === 'cockpit' ? this.cameraYaw : this.playerYaw;
      const fx = Math.sin(shootYaw);
      const fz = Math.cos(shootYaw);
      const projMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      projMesh.position.set(this.playerX + fx * 0.9, this.playerY + 1.35, this.playerZ + fz * 0.9);
      this.scene.add(projMesh);
      this.projectiles.push({
        mesh: projMesh,
        x: projMesh.position.x,
        y: projMesh.position.y,
        z: projMesh.position.z,
        vx: fx * 36,
        vy: 1.5,
        vz: fz * 36,
        life: 1.8,
      });
      if (this.gameMode === 'multi') {
        this.mpClient.sendFire(projMesh.position.x, projMesh.position.y, projMesh.position.z, fx * 36, 1.5, fz * 36);
      }
      this.addHeat(0.35);
    }
  }

  private breakCrate(c: WorldData['crates'][number]) {
    c.broken = true;
    c.mesh.visible = false;
    c.respawnTimer = 25;
    this.cash += 120;
    this.audio.playPickup();
    this.spawnBurst(c.x, groundHeightAt(c.x, c.z) + 0.8, c.z, 0xd97706, 10);
    if (this.activeMission?.def.type === 'bounty') {
      this.activeMission.progress += 1;
      if (this.activeMission.progress >= this.activeMission.totalTargets) {
        this.completeActiveMission();
      }
    }
    this.saveCareer();
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 12) {
    const geo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 14,
        vy: 3 + Math.random() * 9,
        vz: (Math.random() - 0.5) * 14,
        life: 0.6 + Math.random() * 0.4,
      });
    }
  }

  private addHeat(amount: number) {
    this.wantedHeat = Math.min(5.0, this.wantedHeat + amount);
    const newStars = Math.min(5, Math.ceil(this.wantedHeat));
    if (newStars > this.wantedLevel) {
      this.wantedLevel = newStars;
      this.ensurePoliceUnits(newStars);
    }
    this.wantedEvadeTimer = 14;
  }

  private ensurePoliceUnits(stars: number) {
    const desired = Math.min(4, stars);
    const current = this.vehicles.filter((v) => v.isPolice && !v.occupiedByPlayer).length;
    for (let i = current; i < desired; i++) {
      const angle = (i * Math.PI) / 2 + Math.random();
      const sx = THREE.MathUtils.clamp(this.playerX + Math.cos(angle) * 58, -150, 150);
      const sz = THREE.MathUtils.clamp(this.playerZ + Math.sin(angle) * 58, -150, 150);
      this.spawnVehicle(1000 + Math.floor(Math.random() * 9000), 'police', sx, sz, angle + Math.PI, false, true);
    }
  }

  private showBanner(title: string, subtitle: string, tone: 'gold' | 'crimson' | 'emerald') {
    this.missionBanner = { title, subtitle, tone };
    this.missionBannerTimer = 4.2;
  }

  private completeActiveMission() {
    if (!this.activeMission) return;
    const reward = this.activeMission.def.reward;
    const title = this.activeMission.def.title;
    this.cash += reward;
    this.missionsCompleted += 1;
    this.activeMission = null;
    this.checkpointRing.visible = false;
    this.audio.playMissionComplete();
    this.showBanner(`${title} Complete`, `+₹${reward.toLocaleString('en-IN')} Earned`, 'emerald');
    this.saveCareer();
    this.emitHud();
  }

  private bindEvents() {
    const mapKey = (e: KeyboardEvent): string => {
      const k = e.key.toLowerCase();
      if (k === 'w') return 'KeyW';
      if (k === 'a') return 'KeyA';
      if (k === 's') return 'KeyS';
      if (k === 'd') return 'KeyD';
      if (k === 'f') return 'KeyF';
      if (k === 'e') return 'KeyE';
      if (k === 'j') return 'KeyJ';
      if (k === 'h') return 'KeyH';
      if (k === 'r') return 'KeyR';
      if (k === 'c') return 'KeyC';
      if (k === 'l') return 'KeyL';
      if (k === 'b') return 'KeyB';
      if (k === 'm') return 'KeyM';
      if (k === 'q') return 'KeyQ';
      return e.code;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      const code = mapKey(e);
      const firstPress = !this.keys[code];
      this.keys[code] = true;
      this.keys[e.code] = true;

      if (!firstPress) return;

      if (code === 'KeyF' || code === 'KeyE') {
        this.triggerEnterExit();
      } else if (code === 'KeyH') {
        if (this.activeVehicle) {
          this.audio.playHorn(this.activeVehicle.type);
          if (this.gameMode === 'multi') this.mpClient.sendHorn(this.activeVehicle.type);
        }
      } else if (code === 'KeyR') {
        this.cycleRadio();
      } else if (code === 'KeyJ') {
        this.triggerActionPrimary();
      } else if (code === 'KeyL') {
        this.toggleHeadlights();
      } else if (code === 'KeyB') {
        if (this.isNearChaiStall()) this.drinkChai();
        else if (this.isNearFuelPump()) this.refuelNow();
      } else if (code === 'Digit1') {
        this.setWeapon('fists');
      } else if (code === 'Digit2') {
        this.setWeapon('patakha');
      } else if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'KeyM') {
        const nearby = this.findNearbyMission();
        if (nearby && !this.activeMission) {
          this.beginMission(nearby);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = mapKey(e);
      this.keys[code] = false;
      this.keys[e.code] = false;
    };

    const onBlur = () => {
      this.keys = {};
      this.lookPointerId = null;
    };

    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (!this.started || this.paused) return;
      this.audio.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      dom.focus();
      // Support both mouse left-drag AND mobile touch drag!
      if (this.lookPointerId === null && (e.pointerType !== 'mouse' || e.button === 0)) {
        this.lookPointerId = e.pointerId;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        try {
          dom.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture unsupported
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.lookPointerId !== e.pointerId) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.rotateCamera(dx, dy);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.lookPointerId === e.pointerId) {
        this.lookPointerId = null;
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!this.started || this.paused) return;
      this.camDistanceOffset = THREE.MathUtils.clamp(this.camDistanceOffset + e.deltaY * 0.005, -3.5, 5.5);
    };

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onLost = (e: Event) => {
      e.preventDefault();
      this.onContextLost?.(true);
    };
    const onRestored = () => {
      this.onContextLost?.(false);
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', onLost);
    dom.addEventListener('webglcontextrestored', onRestored);

    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('webglcontextlost', onLost);
      dom.removeEventListener('webglcontextrestored', onRestored);
    };
  }

  private cleanupListeners = () => {};

  private surfaceHeightAt(x: number, z: number): number {
    let h = groundHeightAt(x, z);
    for (const r of this.world.ramps) {
      const dx = x - r.cx;
      const dz = z - r.cz;
      const cos = Math.cos(-r.yaw);
      const sin = Math.sin(-r.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= r.halfW && Math.abs(lz) <= r.halfL) {
        const t = (lz + r.halfL) / (r.halfL * 2);
        h = Math.max(h, t * r.height);
      }
    }
    return h;
  }

  private resolveBuildingCollision(x: number, y: number, z: number, radius: number): { x: number; z: number; hit: boolean } {
    let nx = THREE.MathUtils.clamp(x, -WORLD_BOUND, WORLD_BOUND);
    let nz = THREE.MathUtils.clamp(z, -WORLD_BOUND, WORLD_BOUND);
    let hit = nx !== x || nz !== z;

    for (const box of this.world.colliders) {
      if (y > box.maxY) continue;
      const closestX = THREE.MathUtils.clamp(nx, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(nz, box.minZ, box.maxZ);
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = radius - dist;
        if (dist > 0.001) {
          nx += (dx / dist) * overlap;
          nz += (dz / dist) * overlap;
        } else {
          const penL = Math.abs(nx - box.minX);
          const penR = Math.abs(box.maxX - nx);
          const penT = Math.abs(nz - box.minZ);
          const penB = Math.abs(box.maxZ - nz);
          const minP = Math.min(penL, penR, penT, penB);
          if (minP === penL) nx = box.minX - radius;
          else if (minP === penR) nx = box.maxX + radius;
          else if (minP === penT) nz = box.minZ - radius;
          else nz = box.maxZ + radius;
        }
      }
    }
    return { x: nx, z: nz, hit };
  }

  private findNearbyMission(): MissionDef | null {
    for (const m of this.world.missions) {
      if (Math.hypot(m.startPos.x - this.playerX, m.startPos.z - this.playerZ) < 6.0) {
        return m;
      }
    }
    return null;
  }

  private isNearChaiStall(): boolean {
    for (const cs of this.world.chaiSpots) {
      if (Math.hypot(cs.x - this.playerX, cs.z - this.playerZ) < 5.2) return true;
    }
    return false;
  }

  private isNearFuelPump(): boolean {
    return Math.hypot(this.world.fuelPos.x - this.playerX, this.world.fuelPos.z - this.playerZ) < 5.6;
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const dt = Math.min(rawDelta, 0.05);
    this.elapsed += dt;
    this.world.skyMaterial.uniforms.uTime.value = this.elapsed;
    this.world.waterUniforms.uTime.value = this.elapsed;

    if (this.started && !this.paused) {
      this.updateSimulation(dt);
    } else {
      this.updateTitleCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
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
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateTitleCamera(dt: number) {
    // Scenic orbit showcasing Patrika Gate + Jaipur Pink City
    const angle = this.elapsed * 0.14;
    const radius = 48;
    _camDesired.set(Math.sin(angle) * radius, 17 + Math.sin(angle * 0.7) * 3, 62 + Math.cos(angle) * radius);
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
    _camTarget.set(0, 6.5, 86);
    this.camera.lookAt(_camTarget);
  }

  private updateSimulation(dt: number) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.playerPunchTimer > 0) this.playerPunchTimer -= dt;
    if (this.sprayCooldown > 0) this.sprayCooldown -= dt;
    if (this.chaiCooldown > 0) this.chaiCooldown -= dt;
    if (this.refuelCooldown > 0) this.refuelCooldown -= dt;
    if (this.speedTrapCooldown > 0) this.speedTrapCooldown -= dt;
    if (this.manualLookCooldown > 0) this.manualLookCooldown -= dt;
    if (this.missionBannerTimer > 0) {
      this.missionBannerTimer -= dt;
      if (this.missionBannerTimer <= 0) this.missionBanner = null;
    }

    // Real-time Jaipur Day/Night Simulator Cycle
    if (this.autoTimeCycle) {
      this.gameTimeHours = (this.gameTimeHours + dt * 0.06) % 24;
      this.syncLightingToHour();
    }

    if (this.wasted) {
      this.wastedTimer -= dt;
      if (this.wastedTimer <= 0) {
        this.wasted = false;
        this.playerHealth = this.maxHealth;
        this.stamina = 100;
        this.wantedLevel = 0;
        this.wantedHeat = 0;
        this.cash = Math.max(0, this.cash - 200);
        if (this.activeVehicle) {
          this.activeVehicle.occupiedByPlayer = false;
          this.activeVehicle = null;
        }
        this.playerX = 0;
        this.playerZ = 66;
        this.playerY = groundHeightAt(0, 66);
        this.playerRig.group.visible = this.cameraMode !== 'cockpit';
        this.showBanner('Discharged from SMS Hospital Jaipur', '₹200 medical bill settled', 'crimson');
      }
      this.emitHud();
      return;
    }

    const forwardIn =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
      this.joyY;
    const turnIn =
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) -
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      this.joyX;

    if (this.activeVehicle) {
      this.updatePlayerVehicle(this.activeVehicle, forwardIn, turnIn, dt);
      this.playerX = this.activeVehicle.x;
      this.playerY = this.activeVehicle.y;
      this.playerZ = this.activeVehicle.z;
      this.playerYaw = this.activeVehicle.yaw;
      const kmh = Math.round(Math.abs(this.activeVehicle.speed) * 3.6);
      if (kmh > this.bestSpeedKmh) this.bestSpeedKmh = kmh;
      this.stamina = Math.min(100, this.stamina + 18 * dt);

      // Jaipur Speed Trap Cameras (Patrika Gate & Badi Chaupar)
      if (
        kmh >= 86 &&
        this.speedTrapCooldown <= 0 &&
        ((Math.abs(this.playerX) < 8 && Math.abs(this.playerZ - 86) < 4.5) ||
          (Math.abs(this.playerX) < 8 && Math.abs(this.playerZ) < 4.5))
      ) {
        this.speedTrapCooldown = 14;
        this.cash += 250;
        this.audio.playPickup();
        this.showBanner(`Speed Trap · ${kmh} KM/H`, 'Blistering Jaipur pass (+₹250)', 'gold');
        this.saveCareer();
      }
    } else {
      this.updatePlayerOnFoot(forwardIn, turnIn, dt);
      this.rpm = 0;
      this.gear = 'N';
      this.vehicleAirTime = 0;
      this.nitro = Math.min(100, this.nitro + 12 * dt);
    }

    this.updateHeadlights();
    this.updateOtherVehicles(dt);
    this.updateRemotePlayers(dt);
    this.updateNpcs(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateWorldInteractions(dt);
    this.updateMissions(dt);

    if (this.gameMode === 'multi') {
      this.mpSendAccum += dt;
      if (this.mpSendAccum >= 0.055) {
        this.mpSendAccum = 0;
        const vColor = this.activeVehicle?.visual.paintMaterials?.[0]?.color.getHex() ?? null;
        this.mpClient.sendState({
          x: this.playerX,
          y: this.playerY,
          z: this.playerZ,
          yaw: this.playerYaw,
          speed: this.activeVehicle?.speed ?? 0,
          inVehicle: Boolean(this.activeVehicle),
          vehicleType: this.activeVehicle?.type ?? null,
          vehicleColor: vColor,
          walkPhase: this.playerWalkPhase,
          boosting: Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualBoost),
          district: getDistrictAt(this.playerX, this.playerZ),
        });
      }
    }

    if (this.wantedLevel > 0) {
      const policeNear = this.vehicles.some(
        (v) => v.isPolice && !v.occupiedByPlayer && Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 42
      );
      if (!policeNear) {
        this.wantedEvadeTimer -= dt;
        if (this.wantedEvadeTimer <= 0) {
          this.wantedLevel = 0;
          this.wantedHeat = 0;
          this.showBanner('Wanted Level Cleared', 'You slipped past Jaipur Police', 'emerald');
        }
      } else {
        this.wantedEvadeTimer = Math.min(14, this.wantedEvadeTimer + dt * 0.5);
      }
    }

    const speedNorm = this.activeVehicle
      ? Math.min(1, Math.abs(this.activeVehicle.speed) / VEHICLE_SPECS[this.activeVehicle.type].maxSpeed)
      : 0;
    this.audio.updateContinuous(
      Boolean(this.activeVehicle),
      this.activeVehicle?.type ?? null,
      speedNorm,
      this.wantedLevel,
      this.elapsed
    );

    this.updateGameplayCamera(dt, speedNorm);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ);

    this.updateRadar();
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateRemotePlayers(dt: number) {
    const alpha = 1 - Math.exp(-14 * dt);
    for (const rp of this.remotePlayers.values()) {
      rp.x = THREE.MathUtils.lerp(rp.x, rp.targetX, alpha);
      rp.y = THREE.MathUtils.lerp(rp.y, rp.targetY, alpha);
      rp.z = THREE.MathUtils.lerp(rp.z, rp.targetZ, alpha);
      let diff = rp.targetYaw - rp.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.yaw += diff * alpha;

      if (rp.inVehicle && rp.vehicleVisual) {
        rp.vehicleVisual.group.position.set(rp.x, rp.y, rp.z);
        rp.vehicleVisual.group.rotation.y = rp.yaw;
        for (const w of rp.vehicleVisual.wheels) {
          w.rotation.x += rp.speed * dt * 2.1;
        }
        if (rp.vehicleVisual.camelLegs && Math.abs(rp.speed) > 0.6) {
          const t = this.elapsed * (4 + Math.abs(rp.speed) * 0.5);
          rp.vehicleVisual.camelLegs.forEach((leg, idx) => {
            leg.rotation.x = Math.sin(t + (idx % 2 === 0 ? 0 : Math.PI)) * 0.55;
          });
        }
        rp.labelSprite.position.set(rp.x, rp.y + 2.85, rp.z);
      } else {
        rp.rig.group.position.set(rp.x, rp.y, rp.z);
        rp.rig.group.rotation.y = rp.yaw;
        const swing = Math.sin(rp.walkPhase) * 0.6;
        rp.rig.leftLeg.rotation.x = swing;
        rp.rig.rightLeg.rotation.x = -swing;
        rp.rig.leftArm.rotation.x = -swing * 0.7;
        rp.rig.rightArm.rotation.x = swing * 0.7;
        rp.labelSprite.position.set(rp.x, rp.y + 2.55, rp.z);
      }
    }
  }

  private updateHeadlights() {
    if (this.activeVehicle && this.headlightsOn && this.activeVehicle.type !== 'camel') {
      const v = this.activeVehicle;
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = Math.cos(v.yaw);
      const rz = -Math.sin(v.yaw);
      const spread = v.type === 'bullet' || v.type === 'auto' ? 0.15 : 0.65;

      this.headlightL.intensity = 38;
      this.headlightR.intensity = 38;
      this.headlightL.position.set(v.x + fx * 1.9 - rx * spread, v.y + 0.9, v.z + fz * 1.9 - rz * spread);
      this.headlightR.position.set(v.x + fx * 1.9 + rx * spread, v.y + 0.9, v.z + fz * 1.9 + rz * spread);
      this.headlightL.target.position.set(v.x + fx * 24 - rx * spread, v.y + 0.1, v.z + fz * 24 - rz * spread);
      this.headlightR.target.position.set(v.x + fx * 24 + rx * spread, v.y + 0.1, v.z + fz * 24 + rz * spread);
    } else {
      this.headlightL.intensity = 0;
      this.headlightR.intensity = 0;
    }
  }

  private updatePlayerOnFoot(forwardIn: number, turnIn: number, dt: number) {
    const wantsSprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualSprint);
    const moving = Math.abs(forwardIn) > 0.05 || Math.abs(turnIn) > 0.05;
    const sprinting = wantsSprint && moving && this.stamina > 4;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 14 * dt);
    }

    const sprintMult = sprinting ? 1.55 : 1.0;
    const speed = 10.2 * sprintMult;

    if (this.keys['KeyQ']) {
      this.cameraYaw += 1.8 * dt;
      this.manualLookCooldown = 1.5;
    }

    if (moving) {
      const moveX = forwardIn * Math.sin(this.cameraYaw) + turnIn * Math.cos(this.cameraYaw);
      const moveZ = forwardIn * Math.cos(this.cameraYaw) - turnIn * Math.sin(this.cameraYaw);
      const len = Math.hypot(moveX, moveZ) || 1;
      const nx = moveX / len;
      const nz = moveZ / len;
      const moveAngle = Math.atan2(nx, nz);

      let diff = moveAngle - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, 14 * dt);

      const res = this.resolveBuildingCollision(
        this.playerX + nx * speed * dt,
        this.playerY,
        this.playerZ + nz * speed * dt,
        0.55
      );
      this.playerX = res.x;
      this.playerZ = res.z;
      this.playerWalkPhase += dt * 11 * sprintMult;
    } else {
      this.playerWalkPhase = 0;
    }

    const groundY = this.surfaceHeightAt(this.playerX, this.playerZ);
    if (this.keys['Space'] && this.playerY <= groundY + 0.08) {
      this.playerVy = 8.4;
    }
    this.playerVy -= 22 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= groundY) {
      this.playerY = groundY;
      this.playerVy = 0;
    }

    const swing = Math.sin(this.playerWalkPhase) * 0.65;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftArm.rotation.x = -swing * 0.8;
    this.playerRig.rightArm.rotation.x = this.playerPunchTimer > 0 ? -1.4 : swing * 0.8;

    this.playerRig.group.visible = this.cameraMode !== 'cockpit';
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
  }

  private updatePlayerVehicle(v: VehicleEntity, forwardIn: number, turnIn: number, dt: number) {
    const spec = VEHICLE_SPECS[v.type];
    const handbrake = Boolean(this.keys['Space']);
    const wantsBoost = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualBoost);
    const boosting = wantsBoost && forwardIn > 0.1 && this.nitro > 3 && (v.type === 'camel' || v.fuel > 0);

    if (boosting) {
      this.nitro = Math.max(0, this.nitro - 26 * dt);
      this.nitroExhaustAccum += dt;
      if (this.nitroExhaustAccum > 0.06 && v.type !== 'camel') {
        this.nitroExhaustAccum = 0;
        const exX = v.x - Math.sin(v.yaw) * 1.9;
        const exZ = v.z - Math.cos(v.yaw) * 1.9;
        this.spawnBurst(exX, v.y + 0.45, exZ, 0x38bdf8, 2);
      }
    } else {
      this.nitro = Math.min(100, this.nitro + 11 * dt);
    }

    // Simulator Fuel Drain
    if (v.type !== 'camel' && Math.abs(forwardIn) > 0.05) {
      v.fuel = Math.max(0, v.fuel - dt * (boosting ? 1.15 : 0.65) * Math.abs(forwardIn));
    }
    const boostMult = boosting ? 1.34 : 1.0;
    const lowFuelCap = v.type !== 'camel' && v.fuel <= 0 ? 5.5 : spec.maxSpeed * boostMult;

    v.prevSpeed = v.speed;
    if (forwardIn > 0.05) {
      v.speed += spec.accel * (boosting ? 1.55 : 1.0) * forwardIn * dt;
    } else if (forwardIn < -0.05) {
      v.speed += spec.accel * 1.15 * forwardIn * dt;
    } else {
      v.speed *= Math.exp(-2.6 * dt);
    }

    if (handbrake && v.type !== 'camel') {
      v.speed *= Math.exp(-3.4 * dt);
    }

    v.speed = THREE.MathUtils.clamp(v.speed, -spec.maxSpeed * 0.42, lowFuelCap);
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, turnIn, 12, dt);

    // 5-Speed Automatic Gearbox & RPM Simulation
    const absSpd = Math.abs(v.speed);
    if (v.speed < -0.5) {
      this.gear = 'R';
      this.rpm = Math.round(1100 + (absSpd / (spec.maxSpeed * 0.42)) * 4200);
    } else if (absSpd < 0.4 && Math.abs(forwardIn) < 0.05) {
      this.gear = 'N';
      this.rpm = Math.round(850 + Math.sin(this.elapsed * 12) * 35);
    } else {
      const ratio = absSpd / Math.max(1, spec.maxSpeed);
      const gearNum = Math.min(5, Math.max(1, Math.floor(ratio * 5) + 1));
      this.gear = String(gearNum);
      const segStart = (gearNum - 1) / 5;
      const segProgress = Math.min(1, (ratio - segStart) * 5);
      this.rpm = Math.round(1400 + segProgress * 4900 + Math.abs(forwardIn) * 550);
    }

    const steerFactor = THREE.MathUtils.clamp(absSpd / 6, 0.25, 1.0);
    const dirSign = v.speed >= -0.2 ? 1 : -1;
    const driftBoost = handbrake ? 1.4 : 1.0;
    v.yaw += turnIn * spec.turnSpeed * steerFactor * dirSign * driftBoost * dt;

    const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
    const nz = v.z + Math.cos(v.yaw) * v.speed * dt;

    const col = this.resolveBuildingCollision(nx, v.y, nz, spec.radius);
    if (col.hit && absSpd > 9) {
      this.audio.playImpact();
      v.speed *= -0.25;
    } else if (col.hit) {
      v.speed *= 0.4;
    }
    v.x = col.x;
    v.z = col.z;

    const groundY = this.surfaceHeightAt(v.x, v.z);
    if (v.type === 'camel' && handbrake && v.y <= groundY + 0.08) {
      v.vy = 7.5;
    }
    v.vy -= 21 * dt;
    v.y += v.vy * dt;
    if (v.y > groundY + 0.55) {
      this.vehicleAirTime += dt;
    }
    if (v.y <= groundY) {
      if (this.vehicleAirTime > 0.52 && v.type !== 'camel') {
        const bonus = Math.min(900, Math.max(200, Math.round(this.vehicleAirTime * 360)));
        this.cash += bonus;
        this.audio.playPickup();
        this.showBanner('Jaipur Stunt Jump', `${this.vehicleAirTime.toFixed(1)}s Hang Time (+₹${bonus})`, 'gold');
        this.saveCareer();
      }
      this.vehicleAirTime = 0;
      if (groundY - v.y > 0.05 && absSpd > 10) {
        v.vy = Math.min(9.5, absSpd * 0.26);
      } else {
        v.vy = 0;
      }
      v.y = groundY;
    }

    // Realistic Suspension Pitch & Body Roll
    const accelDelta = (v.speed - v.prevSpeed) / Math.max(0.01, dt);
    const targetPitch = THREE.MathUtils.clamp(-accelDelta * 0.0028, -0.065, 0.065);
    v.visual.group.position.set(v.x, v.y, v.z);
    v.visual.group.rotation.order = 'YXZ';
    v.visual.group.rotation.y = v.yaw;
    v.visual.group.rotation.x = THREE.MathUtils.damp(v.visual.group.rotation.x, targetPitch, 9, dt);
    v.visual.group.rotation.z = THREE.MathUtils.damp(
      v.visual.group.rotation.z,
      turnIn * Math.min(1, absSpd / 18) * (v.type === 'bullet' ? 0.28 : 0.075),
      10,
      dt
    );

    const spin = v.speed * dt * 2.2;
    for (const w of v.visual.wheels) {
      w.rotation.x += spin;
    }
    if (v.visual.camelLegs && absSpd > 0.6) {
      const t = this.elapsed * (4 + absSpd * 0.5);
      v.visual.camelLegs.forEach((leg, idx) => {
        leg.rotation.x = Math.sin(t + (idx % 2 === 0 ? 0 : Math.PI)) * 0.55;
      });
    }
  }

  private updateOtherVehicles(dt: number) {
    const roadCoords = [-125, -70, 0, 70, 125];
    for (const v of this.vehicles) {
      if (v.occupiedByPlayer) continue;

      if (v.isPolice) {
        if (v.visual.sirenRed && v.visual.sirenBlue) {
          const redOn = Math.floor(this.elapsed * 8) % 2 === 0;
          (v.visual.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = redOn ? 2.5 : 0.2;
          (v.visual.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = redOn ? 0.2 : 2.5;
        }

        if (this.wantedLevel > 0) {
          const dx = this.playerX - v.x;
          const dz = this.playerZ - v.z;
          const dist = Math.hypot(dx, dz);
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - v.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.yaw += THREE.MathUtils.clamp(diff, -2.5 * dt, 2.5 * dt);
          v.speed = dist > 5 ? 21 + this.wantedLevel * 1.5 : 6;

          const col = this.resolveBuildingCollision(
            v.x + Math.sin(v.yaw) * v.speed * dt,
            v.y,
            v.z + Math.cos(v.yaw) * v.speed * dt,
            1.9
          );
          if (col.hit) v.yaw += 1.2 * dt;
          v.x = col.x;
          v.z = col.z;

          if (dist < 3.1) {
            this.playerHealth = Math.max(0, this.playerHealth - 16 * dt);
            if (this.playerHealth <= 0) {
              this.wasted = true;
              this.wastedTimer = 2.6;
            }
          }
        } else {
          v.speed *= Math.exp(-3 * dt);
        }
      } else if (v.isTraffic) {
        const distPlayer = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        v.speed = distPlayer < 9 ? 0 : 9.5;
        const stepX = Math.sin(v.yaw) * v.speed * dt;
        const stepZ = Math.cos(v.yaw) * v.speed * dt;
        const col = this.resolveBuildingCollision(v.x + stepX, v.y, v.z + stepZ, 1.6);
        v.x = col.x;
        v.z = col.z;

        const nearGridX = roadCoords.some((c) => Math.abs(v.x - c) < 1.2);
        const nearGridZ = roadCoords.some((c) => Math.abs(v.z - c) < 1.2);
        if (Math.abs(v.x) > 130 || Math.abs(v.z) > 130 || col.hit) {
          v.yaw += Math.PI / 2;
          v.x = THREE.MathUtils.clamp(v.x, -126, 126);
          v.z = THREE.MathUtils.clamp(v.z, -126, 126);
        } else if (nearGridX && nearGridZ && Math.random() < 0.015) {
          v.yaw += Math.PI / 2;
        }
      }

      if (this.activeVehicle && this.activeVehicle !== v) {
        const dx = v.x - this.activeVehicle.x;
        const dz = v.z - this.activeVehicle.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3.0 && dist > 0.01) {
          const push = (3.0 - dist) * 0.5;
          v.x += (dx / dist) * push;
          v.z += (dz / dist) * push;
          this.activeVehicle.x -= (dx / dist) * push;
          this.activeVehicle.z -= (dz / dist) * push;
          if (Math.abs(this.activeVehicle.speed) > 8) {
            this.audio.playImpact();
            this.activeVehicle.speed *= 0.65;
            if (v.isPolice) this.addHeat(1.0);
            else this.addHeat(0.35);
          }
        }
      }

      v.y = groundHeightAt(v.x, v.z);
      v.visual.group.position.set(v.x, v.y, v.z);
      v.visual.group.rotation.y = v.yaw;
      for (const w of v.visual.wheels) {
        w.rotation.x += v.speed * dt * 2.0;
      }
    }
  }

  private updateNpcs(dt: number) {
    for (const n of this.npcs) {
      const distPlayer = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
      if (distPlayer < 2.2 && this.activeVehicle && Math.abs(this.activeVehicle.speed) > 6) {
        n.panicTimer = 5;
        this.addHeat(0.65);
        this.audio.playImpact();
      }

      let speed = 2.0;
      if (n.panicTimer > 0) {
        n.panicTimer -= dt;
        speed = 6.8;
        n.yaw = Math.atan2(n.x - this.playerX, n.z - this.playerZ);
      } else {
        n.wanderTimer -= dt;
        if (n.wanderTimer <= 0) {
          n.wanderTimer = 2 + Math.random() * 4;
          n.yaw += (Math.random() - 0.5) * 2.4;
        }
      }

      const col = this.resolveBuildingCollision(
        n.x + Math.sin(n.yaw) * speed * dt,
        n.y,
        n.z + Math.cos(n.yaw) * speed * dt,
        0.5
      );
      if (col.hit) n.yaw += Math.PI * 0.75;
      n.x = col.x;
      n.z = col.z;
      n.y = groundHeightAt(n.x, n.z);

      n.walkPhase += dt * speed * 2.4;
      const swing = Math.sin(n.walkPhase) * 0.6;
      n.rig.leftLeg.rotation.x = swing;
      n.rig.rightLeg.rotation.x = -swing;
      n.rig.leftArm.rotation.x = -swing * 0.7;
      n.rig.rightArm.rotation.x = swing * 0.7;
      n.rig.group.position.set(n.x, n.y, n.z);
      n.rig.group.rotation.y = n.yaw;
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vy -= 6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let explode = p.life <= 0 || p.y <= groundHeightAt(p.x, p.z);
      for (const c of this.world.crates) {
        if (!c.broken && Math.hypot(c.x - p.x, c.z - p.z) < 1.8) {
          this.breakCrate(c);
          explode = true;
        }
      }
      if (explode) {
        this.spawnBurst(p.x, p.y + 0.3, p.z, 0xfbbf24, 14);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 18 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.05, pt.life * 1.4));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateWorldInteractions(dt: number) {
    for (const c of this.world.collectibles) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 2.4;
      if (Math.hypot(c.x - this.playerX, c.z - this.playerZ) < 2.8 && Math.abs(c.y - this.playerY) < 3.5) {
        c.collected = true;
        c.mesh.visible = false;
        this.collectedIds.add(c.id);
        this.cash += 500;
        this.audio.playPickup();
        this.spawnBurst(c.x, c.y, c.z, 0xfacc15, 10);
        this.showBanner('Golden Rupee Found', `+₹500 (${this.collectedIds.size}/${this.world.collectibles.length})`, 'gold');
        this.saveCareer();
      }
    }

    for (const cr of this.world.crates) {
      if (cr.broken) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0 && !this.activeMission) {
          cr.broken = false;
          cr.mesh.visible = true;
        }
        continue;
      }
      if (this.activeVehicle && Math.hypot(cr.x - this.playerX, cr.z - this.playerZ) < 2.4) {
        this.breakCrate(cr);
      }
    }

    const distSpray = Math.hypot(this.world.sprayPos.x - this.playerX, this.world.sprayPos.z - this.playerZ);
    if (distSpray < 4.5 && this.sprayCooldown <= 0 && (this.wantedLevel > 0 || this.playerHealth < this.maxHealth)) {
      this.sprayCooldown = 8;
      this.wantedLevel = 0;
      this.wantedHeat = 0;
      this.playerHealth = this.maxHealth;
      this.audio.playMissionComplete();
      this.showBanner('Chaukidar Safa & Paint', 'Wanted Level Cleared · Health Restored', 'emerald');
    }

    // Auto-refuel if parked on Jaipur Fuel Station pad with low fuel
    if (
      this.activeVehicle &&
      this.activeVehicle.type !== 'camel' &&
      this.activeVehicle.fuel < 92 &&
      Math.abs(this.activeVehicle.speed) < 1.2 &&
      this.isNearFuelPump() &&
      this.refuelCooldown <= 0
    ) {
      this.refuelNow();
    }

    for (const bm of this.missionBeacons) {
      bm.rotation.y += dt * 1.5;
      bm.position.y = groundHeightAt(bm.position.x, bm.position.z) + 0.25 + Math.sin(this.elapsed * 3) * 0.1;
    }

    // Active Taxi / Auto Fare Simulator Update
    if (this.taxiFare) {
      this.taxiRing.rotation.y += dt * 2.2;
      const target = this.taxiFare.stage === 'pickup' ? this.taxiFare.pickup : this.taxiFare.dropoff;
      const dist = Math.hypot(target.x - this.playerX, target.z - this.playerZ);
      if (dist < 5.8) {
        if (this.taxiFare.stage === 'pickup') {
          this.taxiFare.stage = 'dropoff';
          const drop = this.taxiFare.dropoff;
          this.taxiRing.position.set(drop.x, groundHeightAt(drop.x, drop.z) + 0.14, drop.z);
          this.audio.playPickup();
          this.showBanner(`${this.taxiFare.passengerName} On Board`, `Drive to ${drop.name}`, 'emerald');
        } else {
          const isCabBonus =
            this.activeVehicle?.type === 'auto' || this.activeVehicle?.type === 'ambassador' ? 200 : 0;
          const total = this.taxiFare.reward + isCabBonus;
          this.cash += total;
          this.missionsCompleted += 1;
          this.taxiFare = null;
          this.taxiRing.visible = false;
          this.audio.playMissionComplete();
          this.showBanner('Fare Completed', `+₹${total.toLocaleString('en-IN')} Paid!`, 'emerald');
          this.saveCareer();
        }
      }
    }
  }

  private updateMissions(dt: number) {
    if (!this.activeMission) return;
    this.activeMission.timeRemaining -= dt;
    if (this.activeMission.timeRemaining <= 0) {
      this.activeMission = null;
      this.checkpointRing.visible = false;
      this.showBanner('Mission Failed', 'Out of time — try again from the Jaipur Phone', 'crimson');
      this.emitHud();
      return;
    }

    if (this.activeMission.def.type !== 'bounty') {
      const cp = this.activeMission.def.checkpoints[this.activeMission.checkpointIndex];
      const dist = Math.hypot(cp.x - this.playerX, cp.z - this.playerZ);
      this.checkpointRing.rotation.y += dt * 2.2;
      if (dist < 5.0) {
        this.audio.playPickup();
        this.activeMission.checkpointIndex += 1;
        this.activeMission.progress += 1;
        if (this.activeMission.checkpointIndex >= this.activeMission.def.checkpoints.length) {
          this.completeActiveMission();
        } else {
          const next = this.activeMission.def.checkpoints[this.activeMission.checkpointIndex];
          this.checkpointRing.position.set(next.x, groundHeightAt(next.x, next.z) + 0.12, next.z);
        }
      }
    }
  }

  private updateGameplayCamera(dt: number, speedNorm: number) {
    // Only auto-align camera behind moving vehicle after manualLookCooldown expires!
    if (
      this.activeVehicle &&
      this.lookPointerId === null &&
      this.manualLookCooldown <= 0 &&
      Math.abs(this.activeVehicle.speed) > 1.8
    ) {
      const desiredCamYaw = this.activeVehicle.yaw;
      let diff = desiredCamYaw - this.cameraYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.cameraYaw += diff * (1 - Math.exp(-3.2 * dt));
    }

    if (this.cameraMode === 'cockpit') {
      if (this.activeVehicle) {
        const spec = VEHICLE_SPECS[this.activeVehicle.type];
        const v = this.activeVehicle;
        const eyeX = v.x + Math.sin(v.yaw) * spec.dashZ;
        const eyeY = v.y + spec.eyeY;
        const eyeZ = v.z + Math.cos(v.yaw) * spec.dashZ;
        this.camera.position.set(eyeX, eyeY, eyeZ);

        // Cockpit dashboard visible for wheeled vehicles (not camel)
        const showDash = v.type !== 'camel' && v.type !== 'bullet';
        this.cockpitGroup.visible = showDash;
        if (showDash) {
          this.cockpitGroup.position.set(eyeX, eyeY, eyeZ);
          this.cockpitGroup.rotation.y = v.yaw + Math.PI;
          this.steeringWheel.rotation.z = -v.steerAngle * 1.4;
        }
      } else {
        this.cockpitGroup.visible = false;
        this.camera.position.set(this.playerX, this.playerY + 1.66, this.playerZ);
      }

      const lookDist = 18;
      _camTarget.set(
        this.camera.position.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * lookDist,
        this.camera.position.y - Math.sin(this.cameraPitch) * lookDist,
        this.camera.position.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * lookDist
      );
      this.camera.lookAt(_camTarget);
    } else {
      this.cockpitGroup.visible = false;
      const baseDist =
        this.cameraMode === 'cinematic' ? 14.5 : this.activeVehicle ? 10.2 : 7.2;
      const dist = THREE.MathUtils.clamp(baseDist + this.camDistanceOffset, 3.8, 19.0);
      const height = this.cameraMode === 'cinematic' ? 5.6 : this.activeVehicle ? 3.5 : 2.6;

      const camAngle = this.cameraYaw;
      _camDesired.set(
        this.playerX - Math.sin(camAngle) * dist,
        this.playerY + height + this.cameraPitch * 5.2,
        this.playerZ - Math.cos(camAngle) * dist
      );
      const minGround = groundHeightAt(_camDesired.x, _camDesired.z) + 1.3;
      if (_camDesired.y < minGround) _camDesired.y = minGround;

      const dampFactor = 1 - Math.exp(-10 * dt);
      this.camera.position.lerp(_camDesired, dampFactor);

      _camTarget.set(this.playerX, this.playerY + (this.activeVehicle ? 1.55 : 1.6), this.playerZ);
      this.camera.lookAt(_camTarget);
    }

    const targetFov = (this.cameraMode === 'cockpit' ? 72 : 60) + speedNorm * 13;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateRadar() {
    const blips: RadarBlip[] = [];
    for (const v of this.vehicles) {
      if (v.occupiedByPlayer) continue;
      if (v.isPolice && this.wantedLevel > 0) {
        blips.push({ x: v.x, z: v.z, kind: 'police' });
      } else if (v.type === 'camel') {
        blips.push({ x: v.x, z: v.z, kind: 'camel' });
      } else if (!v.isTraffic) {
        blips.push({ x: v.x, z: v.z, kind: 'vehicle' });
      }
    }
    for (const m of this.world.missions) {
      blips.push({ x: m.startPos.x, z: m.startPos.z, kind: 'mission' });
    }
    if (this.activeMission && this.activeMission.def.type !== 'bounty') {
      const cp = this.activeMission.def.checkpoints[this.activeMission.checkpointIndex];
      if (cp) blips.push({ x: cp.x, z: cp.z, kind: 'checkpoint' });
    }
    for (const c of this.world.collectibles) {
      if (!c.collected) blips.push({ x: c.x, z: c.z, kind: 'collectible' });
    }
    blips.push({ x: this.world.sprayPos.x, z: this.world.sprayPos.z, kind: 'spray' });
    blips.push({ x: this.world.fuelPos.x, z: this.world.fuelPos.z, kind: 'fuel' });
    blips.push({ x: this.world.patrikaPos.x, z: this.world.patrikaPos.z, kind: 'patrika' });
    if (this.taxiFare) {
      const t = this.taxiFare.stage === 'pickup' ? this.taxiFare.pickup : this.taxiFare.dropoff;
      blips.push({ x: t.x, z: t.z, kind: 'taxi' });
    }
    for (const rp of this.remotePlayers.values()) {
      blips.push({ x: rp.x, z: rp.z, kind: 'remote' });
    }

    this.radarSnapshot.playerX = this.playerX;
    this.radarSnapshot.playerZ = this.playerZ;
    this.radarSnapshot.playerYaw = this.playerYaw;
    this.radarSnapshot.cameraYaw = this.cameraYaw;
    this.radarSnapshot.blips = blips;
  }

  private emitHud() {
    let nearbyVehicleName: string | null = null;
    if (!this.activeVehicle) {
      let bestDist = 5.8;
      for (const v of this.vehicles) {
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < bestDist) {
          bestDist = d;
          nearbyVehicleName = VEHICLE_SPECS[v.type].name;
        }
      }
    }

    const taxiTarget = this.taxiFare
      ? this.taxiFare.stage === 'pickup'
        ? this.taxiFare.pickup
        : this.taxiFare.dropoff
      : null;

    const onlinePlayers = Array.from(this.remotePlayers.values()).map((rp) => ({
      id: rp.id,
      name: rp.name,
      color: rp.color,
      district: rp.district,
      inVehicle: rp.inVehicle,
      vehicleType: rp.vehicleType,
    }));

    this.onHudUpdate({
      started: this.started,
      gameMode: this.gameMode,
      roomCode: this.roomCode,
      playerName: this.playerName,
      mpStatus: this.mpStatus,
      onlinePlayers,
      chatMessages: this.chatMessages,
      paused: this.paused,
      cash: this.cash,
      health: Math.round(this.playerHealth),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      fuel: this.activeVehicle ? Math.round(this.activeVehicle.fuel) : 100,
      wantedLevel: this.wantedLevel,
      wantedCooldown: this.wantedLevel > 0 ? this.wantedEvadeTimer / 14 : 0,
      inVehicle: Boolean(this.activeVehicle),
      vehicleType: this.activeVehicle?.type ?? null,
      vehicleName: this.activeVehicle ? VEHICLE_SPECS[this.activeVehicle.type].name : null,
      speedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6) : 0,
      rpm: this.rpm,
      gear: this.gear,
      nitro: Math.round(this.nitro),
      headlightsOn: this.headlightsOn,
      weapon: this.weapon,
      district: getDistrictAt(this.playerX, this.playerZ),
      nearbyVehicleName,
      nearbyMission: this.findNearbyMission(),
      nearbyChaiStall: this.isNearChaiStall(),
      nearbyFuelPump: this.isNearFuelPump() && Boolean(this.activeVehicle) && this.activeVehicle?.type !== 'camel',
      activeMission: this.activeMission ? { ...this.activeMission } : null,
      taxiFare:
        this.taxiFare && taxiTarget
          ? {
              stage: this.taxiFare.stage,
              passengerName: this.taxiFare.passengerName,
              targetLabel: taxiTarget.name,
              reward: this.taxiFare.reward,
              distMeters: Math.round(Math.hypot(taxiTarget.x - this.playerX, taxiTarget.z - this.playerZ)),
            }
          : null,
      missionBanner: this.missionBanner,
      timeOfDay: this.timeOfDay,
      autoTimeCycle: this.autoTimeCycle,
      clockText: this.formatClock(),
      cameraMode: this.cameraMode,
      radioStation: this.radioStation,
      collectiblesFound: this.collectedIds.size,
      totalCollectibles: this.world.collectibles.length,
      missionsCompleted: this.missionsCompleted,
      wasted: this.wasted,
    });
  }

  public getMissions(): MissionDef[] {
    return this.world.missions;
  }

  public getLandmarks(): LandmarkPoint[] {
    return this.world.landmarks;
  }

  public getBestSpeed(): number {
    return this.bestSpeedKmh;
  }

  public dispose() {
    this.disposed = true;
    this.mpClient.disconnect();
    this.clearRemotePlayers();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.cleanupListeners();
    this.audio.dispose();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
