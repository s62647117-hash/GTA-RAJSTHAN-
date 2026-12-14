import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerState {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  inVehicle: boolean;
  vehicleType: string | null;
  vehicleColor: number | null;
  walkPhase: number;
  boosting: boolean;
  district: string;
}

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomId: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const rooms = new Map<string, Map<string, PlayerState>>();
const sessions = new Map<WebSocket, ClientSession>();

function sanitizeRoomId(raw: unknown): string {
  const cleaned = String(raw || 'JAIPUR-1')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 18);
  return cleaned || 'JAIPUR-1';
}

function sanitizeName(raw: unknown): string {
  const cleaned = String(raw || 'Rathore')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned || 'Rathore';
}

function broadcastToRoom(roomId: string, payload: unknown, excludeWs?: WebSocket) {
  const msg = JSON.stringify(payload);
  for (const session of sessions.values()) {
    if (session.roomId === roomId && session.ws !== excludeWs && session.ws.readyState === WebSocket.OPEN) {
      session.ws.send(msg);
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: rooms.size,
      playersOnline: sessions.size,
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      if (type === 'join') {
        // Remove from any previous room first (idempotent join)
        const existing = sessions.get(ws);
        if (existing) {
          const oldRoom = rooms.get(existing.roomId);
          oldRoom?.delete(existing.playerId);
          broadcastToRoom(existing.roomId, { type: 'player:left', playerId: existing.playerId }, ws);
          if (oldRoom && oldRoom.size === 0) rooms.delete(existing.roomId);
        }

        const roomId = sanitizeRoomId(msg.roomId);
        const name = sanitizeName(msg.name);
        const color = typeof msg.color === 'number' ? msg.color : 0xf59e0b;

        let room = rooms.get(roomId);
        if (!room) {
          room = new Map<string, PlayerState>();
          rooms.set(roomId, room);
        }

        const initialPlayer: PlayerState = {
          id: playerId,
          name,
          color,
          x: typeof msg.x === 'number' ? msg.x : 0,
          y: typeof msg.y === 'number' ? msg.y : 0,
          z: typeof msg.z === 'number' ? msg.z : 66,
          yaw: typeof msg.yaw === 'number' ? msg.yaw : Math.PI,
          speed: 0,
          inVehicle: false,
          vehicleType: null,
          vehicleColor: null,
          walkPhase: 0,
          boosting: false,
          district: 'Patrika Gate · Jaipur',
        };

        room.set(playerId, initialPlayer);
        sessions.set(ws, { ws, playerId, roomId });

        const currentPlayers = Array.from(room.values());
        ws.send(
          JSON.stringify({
            type: 'welcome',
            playerId,
            roomId,
            players: currentPlayers,
          })
        );

        broadcastToRoom(
          roomId,
          {
            type: 'player:joined',
            player: initialPlayer,
          },
          ws
        );
        return;
      }

      const session = sessions.get(ws);
      if (!session) return;
      const room = rooms.get(session.roomId);
      if (!room) return;

      if (type === 'state') {
        const player = room.get(session.playerId);
        if (!player) return;
        player.x = typeof msg.x === 'number' ? msg.x : player.x;
        player.y = typeof msg.y === 'number' ? msg.y : player.y;
        player.z = typeof msg.z === 'number' ? msg.z : player.z;
        player.yaw = typeof msg.yaw === 'number' ? msg.yaw : player.yaw;
        player.speed = typeof msg.speed === 'number' ? msg.speed : 0;
        player.inVehicle = Boolean(msg.inVehicle);
        player.vehicleType = typeof msg.vehicleType === 'string' ? msg.vehicleType : null;
        player.vehicleColor = typeof msg.vehicleColor === 'number' ? msg.vehicleColor : null;
        player.walkPhase = typeof msg.walkPhase === 'number' ? msg.walkPhase : 0;
        player.boosting = Boolean(msg.boosting);
        player.district = typeof msg.district === 'string' ? msg.district.slice(0, 48) : player.district;

        broadcastToRoom(
          session.roomId,
          {
            type: 'player:update',
            player,
          },
          ws
        );
      } else if (type === 'chat') {
        const player = room.get(session.playerId);
        if (!player) return;
        const text = String(msg.text || '')
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, 140);
        if (!text) return;
        broadcastToRoom(session.roomId, {
          type: 'chat:msg',
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: session.playerId,
          name: player.name,
          color: player.color,
          text,
          ts: Date.now(),
        });
      } else if (type === 'horn') {
        broadcastToRoom(
          session.roomId,
          {
            type: 'horn:sfx',
            playerId: session.playerId,
            vehicleType: typeof msg.vehicleType === 'string' ? msg.vehicleType : 'auto',
          },
          ws
        );
      } else if (type === 'fire') {
        broadcastToRoom(
          session.roomId,
          {
            type: 'fire:fx',
            playerId: session.playerId,
            x: Number(msg.x || 0),
            y: Number(msg.y || 1),
            z: Number(msg.z || 0),
            vx: Number(msg.vx || 0),
            vy: Number(msg.vy || 0),
            vz: Number(msg.vz || 0),
          },
          ws
        );
      }
    });

    ws.on('close', () => {
      const session = sessions.get(ws);
      if (!session) return;
      sessions.delete(ws);
      const room = rooms.get(session.roomId);
      if (room) {
        room.delete(session.playerId);
        broadcastToRoom(session.roomId, { type: 'player:left', playerId: session.playerId });
        if (room.size === 0) {
          rooms.delete(session.roomId);
        }
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GTA Rajasthan server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
