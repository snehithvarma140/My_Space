import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken } from '../utils/crypto.ts';
import { getDb } from '../db/connection.ts';

export const SESSION_COOKIE_NAME = 'sf_session';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    fullName: string;
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const token = cookieToken || bearerToken;

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, email, full_name FROM profiles WHERE id = ?')
    .get(payload.userId) as { id: string; email: string; full_name: string } | undefined;

  if (!user) {
    res.status(401).json({ error: 'Session no longer valid' });
    return;
  }

  req.user = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
  };
  next();
}
