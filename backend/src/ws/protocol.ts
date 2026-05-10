import { z } from 'zod';

// ─── Client → Server ──────────────────────────────────────────────────────────

export const MessageSendSchema = z.object({
  type: z.literal('message:send'),
  content: z.string().min(1).max(2000),
});

export const RoomJoinSchema = z.object({
  type: z.literal('room:join'),
  roomId: z.string().min(1),
});

export const RoomLeaveSchema = z.object({
  type: z.literal('room:leave'),
  roomId: z.string().min(1),
});

export const PingSchema = z.object({
  type: z.literal('ping'),
});

export const ClientMessageSchema = z.discriminatedUnion('type', [
  MessageSendSchema,
  RoomJoinSchema,
  RoomLeaveSchema,
  PingSchema,
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type MessageSend = z.infer<typeof MessageSendSchema>;
export type RoomJoin = z.infer<typeof RoomJoinSchema>;
export type RoomLeave = z.infer<typeof RoomLeaveSchema>;

// ─── Server → Client ──────────────────────────────────────────────────────────

export type UserShape = { id: string; displayName: string };

export type ConnectedEvent = {
  type: 'connected';
  user: UserShape & { isGuest: boolean };
  rooms: Array<{ id: string; name: string; isPublic: boolean }>;
};

export type MessageNewEvent = {
  type: 'message:new';
  message: {
    id: string;
    roomId: string;
    content: string;
    user: UserShape;
    createdAt: string;
  };
};

export type UserJoinedEvent = {
  type: 'user:joined';
  roomId: string;
  user: UserShape;
};

export type UserLeftEvent = {
  type: 'user:left';
  roomId: string;
  user: UserShape;
};

export type ErrorCode = 'ROOM_FORBIDDEN' | 'INVALID_PAYLOAD' | 'RATE_LIMITED';

export type ErrorEvent = {
  type: 'error';
  code: ErrorCode;
  message: string;
};

export type PongEvent = { type: 'pong' };

export type ServerMessage =
  | ConnectedEvent
  | MessageNewEvent
  | UserJoinedEvent
  | UserLeftEvent
  | ErrorEvent
  | PongEvent;
