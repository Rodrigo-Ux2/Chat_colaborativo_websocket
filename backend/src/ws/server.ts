import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';

import { verifyToken } from '../auth/jwt';
import { createConnection, isRateLimited } from './connection';
import type { AuthenticatedUser } from './connection';
import { hub } from './hub';
import { ClientMessageSchema } from './protocol';
import { handleMessageSend } from './handlers/message-send';
import { handleRoomJoin } from './handlers/room-join';
import { handleRoomLeave } from './handlers/room-leave';
import { roomService } from '../rooms/room.service';
import { logger } from '../config/logger';

// WeakMap avoids storing auth state on the ws instance itself
const pendingAuth = new WeakMap<WebSocket, AuthenticatedUser>();

const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_TIMEOUT_MS = 60_000;

export function attachWebSocketServer(httpServer: http.Server): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  httpServer.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith('/ws')) {
      socket.destroy();
      return;
    }

    const url = new URL(req.url!, `http://localhost`);
    const token = url.searchParams.get('token') ?? undefined;
    const user = token ? verifyToken(token) : null;

    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      pendingAuth.set(ws, user);
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws) => {
    const user = pendingAuth.get(ws);
    if (!user) { ws.terminate(); return; }
    pendingAuth.delete(ws);

    const conn = createConnection(ws, user);

    // Heartbeat — terminates zombie connections after HEARTBEAT_TIMEOUT_MS
    let lastPong = Date.now();
    ws.on('pong', () => { lastPong = Date.now(); });
    const heartbeat = setInterval(() => {
      if (Date.now() - lastPong > HEARTBEAT_TIMEOUT_MS) {
        ws.terminate();
        return;
      }
      ws.ping();
    }, HEARTBEAT_INTERVAL_MS);

    ws.on('close', () => {
      clearInterval(heartbeat);
      if (conn.currentRoomId) {
        hub.leave(conn.currentRoomId, ws);
        hub.broadcast(
          conn.currentRoomId,
          { type: 'user:left', roomId: conn.currentRoomId, user: { id: user.id, displayName: user.displayName } },
          ws,
        );
      }
      logger.info({ userId: user.id }, 'WS disconnected');
    });

    ws.on('message', async (raw) => {
      let parsed: ReturnType<typeof ClientMessageSchema.safeParse>;
      try {
        parsed = ClientMessageSchema.safeParse(JSON.parse(raw.toString()));
      } catch {
        hub.send(ws, { type: 'error', code: 'INVALID_PAYLOAD', message: 'Invalid JSON' });
        return;
      }

      if (!parsed.success) {
        hub.send(ws, { type: 'error', code: 'INVALID_PAYLOAD', message: parsed.error.message });
        return;
      }

      const msg = parsed.data;

      if (msg.type === 'ping') {
        hub.send(ws, { type: 'pong' });
        return;
      }

      if (isRateLimited(conn)) {
        hub.send(ws, { type: 'error', code: 'RATE_LIMITED', message: 'Too many messages' });
        return;
      }

      switch (msg.type) {
        case 'message:send': await handleMessageSend(conn, msg); break;
        case 'room:join':    await handleRoomJoin(conn, msg);    break;
        case 'room:leave':   handleRoomLeave(conn, msg);          break;
      }
    });

    // Send connected event with accessible rooms
    try {
      const rooms = await roomService.list(user.isGuest);
      hub.send(ws, {
        type: 'connected',
        user: { id: user.id, displayName: user.displayName, isGuest: user.isGuest },
        rooms: rooms.map((r) => ({ id: r.id, name: r.name, isPublic: r.isPublic })),
      });
    } catch (err) {
      logger.error({ err }, 'Failed to send connected event');
      ws.terminate();
    }

    logger.info({ userId: user.id }, 'WS connected');
  });

  logger.info('WebSocket server attached');
}
