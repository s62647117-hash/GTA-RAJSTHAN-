import { ChatMessage, MultiplayerStatus, VehicleType } from './types';

export interface RemotePlayerPayload {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  inVehicle: boolean;
  vehicleType: VehicleType | null;
  vehicleColor: number | null;
  walkPhase: number;
  boosting: boolean;
  district: string;
}

export interface MultiplayerCallbacks {
  onStatusChange: (status: MultiplayerStatus) => void;
  onWelcome: (playerId: string, roomId: string, players: RemotePlayerPayload[]) => void;
  onPlayerJoined: (player: RemotePlayerPayload) => void;
  onPlayerUpdate: (player: RemotePlayerPayload) => void;
  onPlayerLeft: (playerId: string) => void;
  onChat: (msg: ChatMessage) => void;
  onRemoteHorn: (playerId: string, vehicleType: VehicleType) => void;
  onRemoteFire: (playerId: string, x: number, y: number, z: number, vx: number, vy: number, vz: number) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private roomId = 'JAIPUR-1';
  private playerName = 'Rathore';
  private playerColor = 0x38bdf8;
  private active = false;
  private reconnectTimer: number | null = null;
  public localPlayerId: string | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(roomId: string, playerName: string, color: number, initialPos: { x: number; y: number; z: number; yaw: number }) {
    this.disconnect();
    this.active = true;
    this.roomId = roomId;
    this.playerName = playerName;
    this.playerColor = color;
    this.openSocket(initialPos);
  }

  private openSocket(initialPos: { x: number; y: number; z: number; yaw: number }) {
    if (!this.active) return;
    this.callbacks.onStatusChange('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this.callbacks.onStatusChange('offline');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (!this.active) {
        ws.close();
        return;
      }
      ws.send(
        JSON.stringify({
          type: 'join',
          roomId: this.roomId,
          name: this.playerName,
          color: this.playerColor,
          x: initialPos.x,
          y: initialPos.y,
          z: initialPos.z,
          yaw: initialPos.yaw,
        })
      );
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'welcome') {
        this.localPlayerId = String(msg.playerId || '');
        this.callbacks.onStatusChange('connected');
        this.callbacks.onWelcome(
          this.localPlayerId,
          String(msg.roomId || this.roomId),
          (msg.players as RemotePlayerPayload[]) || []
        );
      } else if (msg.type === 'player:joined') {
        this.callbacks.onPlayerJoined(msg.player as RemotePlayerPayload);
      } else if (msg.type === 'player:update') {
        this.callbacks.onPlayerUpdate(msg.player as RemotePlayerPayload);
      } else if (msg.type === 'player:left') {
        this.callbacks.onPlayerLeft(String(msg.playerId || ''));
      } else if (msg.type === 'chat:msg') {
        this.callbacks.onChat(msg as unknown as ChatMessage);
      } else if (msg.type === 'horn:sfx') {
        this.callbacks.onRemoteHorn(
          String(msg.playerId || ''),
          (msg.vehicleType as VehicleType) || 'auto'
        );
      } else if (msg.type === 'fire:fx') {
        this.callbacks.onRemoteFire(
          String(msg.playerId || ''),
          Number(msg.x || 0),
          Number(msg.y || 1),
          Number(msg.z || 0),
          Number(msg.vx || 0),
          Number(msg.vy || 0),
          Number(msg.vz || 0)
        );
      }
    };

    ws.onerror = () => {
      // Handled by onclose
    };

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      if (!this.active) {
        this.callbacks.onStatusChange('disconnected');
        return;
      }
      this.callbacks.onStatusChange('offline');
      if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => {
        if (this.active) this.openSocket(initialPos);
      }, 3000);
    };
  }

  public sendState(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    inVehicle: boolean;
    vehicleType: VehicleType | null;
    vehicleColor: number | null;
    walkPhase: number;
    boosting: boolean;
    district: string;
  }) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'state', ...payload }));
    }
  }

  public sendChat(text: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'chat', text }));
    }
  }

  public sendHorn(vehicleType: VehicleType) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'horn', vehicleType }));
    }
  }

  public sendFire(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'fire', x, y, z, vx, vy, vz }));
    }
  }

  public disconnect() {
    this.active = false;
    this.localPlayerId = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onStatusChange('disconnected');
  }
}
