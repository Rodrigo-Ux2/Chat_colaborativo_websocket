import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from './jwt';
import type { AuthenticatedUser } from '../ws/connection';

export interface RequestWithUser extends Request {
  user: AuthenticatedUser;
}

export function requireUser(req: Request, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing token' } });
    return;
  }

  const user = verifyToken(auth.slice(7));
  if (!user) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
    return;
  }

  (req as RequestWithUser).user = user;
  next();
}
