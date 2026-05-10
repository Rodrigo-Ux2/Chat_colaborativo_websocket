import type WebSocket from 'ws';

export interface AuthenticatedUser {
  id: string;
  displayName: string;
  isGuest: boolean;
}

export interface Connection {
  ws: WebSocket;
  user: AuthenticatedUser;
  currentRoomId: string | null;
  messageTimestamps: number[]; // sliding window for rate limiting
}

export function createConnection(ws: WebSocket, user: AuthenticatedUser): Connection {
  return { ws, user, currentRoomId: null, messageTimestamps: [] };
}

// Returns true when the connection has exceeded 5 messages/second
export function isRateLimited(conn: Connection): boolean {
  const now = Date.now();
  conn.messageTimestamps = conn.messageTimestamps.filter((t) => now - t < 1000);
  if (conn.messageTimestamps.length >= 5) return true;
  conn.messageTimestamps.push(now);
  return false;
}
