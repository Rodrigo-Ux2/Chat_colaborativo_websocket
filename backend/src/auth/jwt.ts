import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { AuthenticatedUser } from '../ws/connection';

interface JwtPayload {
  sub: string;
  name: string;
  guest: boolean;
  iat?: number;
  exp?: number;
}

export function signToken(user: AuthenticatedUser): string {
  const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
    sub: user.id,
    name: user.displayName,
    guest: user.isGuest,
  };
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: (user.isGuest ? env.GUEST_JWT_EXPIRES_IN : env.JWT_EXPIRES_IN) as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthenticatedUser | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    return { id: payload.sub, displayName: payload.name, isGuest: payload.guest };
  } catch {
    return null;
  }
}
