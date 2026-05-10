import { Router } from 'express';
import { requireUser } from '../auth/auth.middleware';
import { roomService } from './room.service';
import type { RequestWithUser } from '../auth/auth.middleware';

export const roomRouter = Router();

roomRouter.get('/rooms', requireUser, async (req, res) => {
  try {
    const rooms = await roomService.list((req as RequestWithUser).user.isGuest);
    res.json(rooms);
  } catch {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch rooms' } });
  }
});
