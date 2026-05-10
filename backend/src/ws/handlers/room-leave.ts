import type { Connection } from '../connection';
import type { RoomLeave } from '../protocol';
import { hub } from '../hub';

export function handleRoomLeave(conn: Connection, msg: RoomLeave): void {
  if (conn.currentRoomId !== msg.roomId) return;

  hub.leave(msg.roomId, conn.ws);
  hub.broadcast(
    msg.roomId,
    { type: 'user:left', roomId: msg.roomId, user: { id: conn.user.id, displayName: conn.user.displayName } },
    conn.ws,
  );

  conn.currentRoomId = null;
}
