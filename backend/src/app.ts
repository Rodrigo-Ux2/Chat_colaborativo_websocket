import express from 'express';
import cors from 'cors';
import passport from 'passport';
import { env } from './config/env';
import { configureGoogleStrategy } from './auth/google.strategy';
import { authRouter } from './auth/auth.routes';
import { roomRouter } from './rooms/room.routes';
import { messageRouter } from './messages/message.routes';

configureGoogleStrategy();

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(passport.initialize());

  app.use('/auth', authRouter);
  app.use('/api', roomRouter);
  app.use('/api', messageRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  return app;
}
