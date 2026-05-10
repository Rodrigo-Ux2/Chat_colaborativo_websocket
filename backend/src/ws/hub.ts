import { WebSocket } from 'ws';

type RoomId = string;

// roomId → set of open WebSocket connections in that room
const rooms = new Map<RoomId, Set<WebSocket>>();

export const hub = {
  join(roomId: RoomId, ws: WebSocket): void {
    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    rooms.get(roomId)!.add(ws);
  },

  leave(roomId: RoomId, ws: WebSocket): void {
    rooms.get(roomId)?.delete(ws);
    if (rooms.get(roomId)?.size === 0) rooms.delete(roomId);
  },

  broadcast(roomId: RoomId, payload: object, exclude?: WebSocket): void {
    const text = JSON.stringify(payload);
    rooms.get(roomId)?.forEach((client) => {
      if (client !== exclude && client.readyState === WebSocket.OPEN) {
        client.send(text);
      }
    });
  },

  send(ws: WebSocket, payload: object): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
  },
};
