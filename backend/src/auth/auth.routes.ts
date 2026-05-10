import { Router } from 'express';
import passport from 'passport';
import { env } from '../config/env';
import { userService } from '../users/user.service';
import { signToken } from './jwt';
import { requireUser } from './auth.middleware';
import type { RequestWithUser } from './auth.middleware';
import type { User } from '@prisma/client';

export const authRouter = Router();

authRouter.get(
  '/google',
  passport.authenticate('google', { scope: ['email', 'profile'], session: false }),
);

authRouter.get(
  '/google/callback',
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${env.FRONTEND_URL}/login?error=oauth_failed`,
  }),
  (req, res) => {
    const u = req.user as User;
    const token = signToken({ id: u.id, displayName: u.displayName, isGuest: false });
    res.redirect(`${env.FRONTEND_URL}/chat?token=${token}`);
  },
);

authRouter.post('/guest', async (_req, res) => {
  try {
    const user = await userService.createGuest();
    const token = signToken({ id: user.id, displayName: user.displayName, isGuest: true });
    res.status(201).json({ token, user: { id: user.id, displayName: user.displayName, isGuest: true } });
  } catch {
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create guest' } });
  }
});

authRouter.get('/me', requireUser, (req, res) => {
  res.json((req as RequestWithUser).user);
});
