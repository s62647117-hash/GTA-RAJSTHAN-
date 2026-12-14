export type VehicleType = 'auto' | 'bullet' | 'thar' | 'ambassador' | 'camel' | 'police';

export type TimeOfDay = 'golden' | 'noon' | 'night';

export type CameraMode = 'chase' | 'cockpit' | 'cinematic';

export type RadioStation = 'off' | 'mirchi' | 'jaipur' | 'thar';

export type WeaponMode = 'fists' | 'patakha';

export interface MissionDef {
  id: string;
  title: string;
  district: string;
  description: string;
  reward: number;
  type: 'delivery' | 'heist' | 'stunt' | 'bounty';
  startPos: { x: number; z: number };
  timeLimit: number;
  checkpoints: Array<{ x: number; z: number; label: string }>;
}

export interface ActiveMissionState {
  def: MissionDef;
  checkpointIndex: number;
  timeRemaining: number;
  progress: number;
  totalTargets: number;
}

export type GameMode = 'single' | 'multi';

export type MultiplayerStatus = 'disconnected' | 'connecting' | 'connected' | 'offline';

export interface RemotePlayerSummary {
  id: string;
  name: string;
  color: number;
  district: string;
  inVehicle: boolean;
  vehicleType: VehicleType | null;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  color: number;
  text: string;
  ts: number;
}

export interface HudSnapshot {
  started: boolean;
  gameMode: GameMode;
  roomCode: string;
  playerName: string;
  mpStatus: MultiplayerStatus;
  onlinePlayers: RemotePlayerSummary[];
  chatMessages: ChatMessage[];
  paused: boolean;
  cash: number;
  health: number;
  maxHealth: number;
  stamina: number;
  fuel: number;
  wantedLevel: number;
  wantedCooldown: number;
  inVehicle: boolean;
  vehicleType: VehicleType | null;
  vehicleName: string | null;
  speedKmh: number;
  rpm: number;
  gear: string;
  nitro: number;
  headlightsOn: boolean;
  weapon: WeaponMode;
  district: string;
  nearbyVehicleName: string | null;
  nearbyMission: MissionDef | null;
  nearbyChaiStall: boolean;
  nearbyFuelPump: boolean;
  activeMission: ActiveMissionState | null;
  taxiFare: {
    stage: 'pickup' | 'dropoff';
    passengerName: string;
    targetLabel: string;
    reward: number;
    distMeters: number;
  } | null;
  missionBanner: { title: string; subtitle: string; tone: 'gold' | 'crimson' | 'emerald' } | null;
  timeOfDay: TimeOfDay;
  autoTimeCycle: boolean;
  clockText: string;
  cameraMode: CameraMode;
  radioStation: RadioStation;
  collectiblesFound: number;
  totalCollectibles: number;
  missionsCompleted: number;
  wasted: boolean;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'vehicle' | 'camel' | 'police' | 'mission' | 'checkpoint' | 'collectible' | 'spray' | 'fuel' | 'patrika' | 'taxi' | 'remote';
}

export interface RadarSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  blips: RadarBlip[];
}

export interface CareerSave {
  cash: number;
  missionsCompleted: number;
  collectiblesIds: string[];
  bestSpeedKmh: number;
}
