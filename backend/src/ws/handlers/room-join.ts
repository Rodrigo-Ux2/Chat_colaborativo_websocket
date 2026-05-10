import type { Connection } from '../connection';
import type { RoomJoin } from '../protocol';
import { hub } from '../hub';
import { roomService } from '../../rooms/room.service';

export async function handleRoomJoin(conn: Connection, msg: RoomJoin): Promise<void> {
  const room = await roomService.findById(msg.roomId);

  if (!room) {
    hub.send(conn.ws, { type: 'error', code: 'INVALID_PAYLOAD', message: 'Room not found' });
    return;
  }

  if (!room.isPublic && conn.user.isGuest) {
    hub.send(conn.ws, {
      type: 'error',
      code: 'ROOM_FORBIDDEN',
      message: 'Guests cannot join private rooms',
    });
    return;
  }

  // Leave current room before switching
  if (conn.currentRoomId && conn.currentRoomId !== msg.roomId) {
    hub.leave(conn.currentRoomId, conn.ws);
    hub.broadcast(
      conn.currentRoomId,
      { type: 'user:left', roomId: conn.currentRoomId, user: { id: conn.user.id, displayName: conn.user.displayName } },
      conn.ws,
    );
  }

  conn.currentRoomId = msg.roomId;
  hub.join(msg.roomId, conn.ws);

  hub.broadcast(
    msg.roomId,
    { type: 'user:joined', roomId: msg.roomId, user: { id: conn.user.id, displayName: conn.user.displayName } },
    conn.ws,
  );
}
