import { Router } from 'express';
import { requireUser } from '../auth/auth.middleware';
import { messageService } from './message.service';
import { roomService } from '../rooms/room.service';
import type { RequestWithUser } from '../auth/auth.middleware';

export const messageRouter = Router();

messageRouter.get('/rooms/:id/messages', requireUser, async (req, res) => {
  try {
    const user = (req as RequestWithUser).user;
    const roomId = req.params['id'] as string;
    const room = await roomService.findById(roomId);

    if (!room) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Room not found' } });
      return;
    }

    if (!room.isPublic && user.isGuest) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Guests cannot access private rooms' } });
      return;
    }

    const before = req.query.before ? new Date(req.query.before as string) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;

    const messages = await messageService.listByRoom({ roomId, before, limit });
    res.json(messages);
  } catch {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch messages' } });
  }
});
