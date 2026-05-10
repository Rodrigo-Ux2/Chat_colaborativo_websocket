import type { Connection } from '../connection';
import type { MessageSend } from '../protocol';
import { hub } from '../hub';
import { messageService } from '../../messages/message.service';

export async function handleMessageSend(conn: Connection, msg: MessageSend): Promise<void> {
  if (!conn.currentRoomId) {
    hub.send(conn.ws, {
      type: 'error',
      code: 'INVALID_PAYLOAD',
      message: 'You must join a room before sending messages',
    });
    return;
  }

  const message = await messageService.create({
    content: msg.content,
    roomId: conn.currentRoomId,
    userId: conn.user.id,
  });

  hub.broadcast(conn.currentRoomId, {
    type: 'message:new',
    message: {
      id: message.id,
      roomId: message.roomId,
      content: message.content,
      user: { id: conn.user.id, displayName: conn.user.displayName },
      createdAt: message.createdAt.toISOString(),
    },
  });
}
