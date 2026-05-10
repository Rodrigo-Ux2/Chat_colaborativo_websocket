import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'http';
import WebSocket from 'ws';
import { createApp } from '../src/app';
import { attachWebSocketServer } from '../src/ws/server';

// vi.mock is hoisted — mocks prisma before any module imports it
vi.mock('../src/config/prisma', () => ({
  prisma: {
    room: { findMany: vi.fn().mockResolvedValue([]) },
    user: { findUnique: vi.fn().mockResolvedValue(null) },
  },
}));

let server: http.Server;
let wsBase: string;

beforeAll(async () => {
  const app = createApp();
  server = http.createServer(app);
  attachWebSocketServer(server);
  await new Promise<void>((res) => server.listen(0, res));
  const addr = server.address() as { port: number };
  wsBase = `ws://localhost:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((res) => server.close(() => res()));
});

describe('WebSocket handshake', () => {
  it('rejects connection without token', async () => {
    const ws = new WebSocket(`${wsBase}/ws`);
    await new Promise<void>((resolve) => {
      ws.on('error', () => resolve());
      ws.on('close', () => resolve());
    });
    expect([WebSocket.CLOSED, WebSocket.CLOSING]).toContain(ws.readyState);
  });

  it('rejects connection with invalid token', async () => {
    const ws = new WebSocket(`${wsBase}/ws?token=invalid.jwt.token`);
    await new Promise<void>((resolve) => {
      ws.on('error', () => resolve());
      ws.on('close', () => resolve());
    });
    expect([WebSocket.CLOSED, WebSocket.CLOSING]).toContain(ws.readyState);
  });

  it.todo('accepts connection with valid guest token and receives connected event');
  it.todo('broadcasts message:new to all members of a room');
  it.todo('returns ROOM_FORBIDDEN for guest joining private room');
  it.todo('returns RATE_LIMITED after 5 messages in 1 second');
  it.todo('broadcasts user:joined / user:left events on room transitions');
});
