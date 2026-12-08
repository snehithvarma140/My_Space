import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { hashPassword, signSessionToken, verifyPassword } from '../utils/crypto.ts';
import { bootstrapNewUser } from '../services/userBootstrap.ts';
import { requireAuth, SESSION_COOKIE_NAME, type AuthenticatedRequest } from '../middleware/auth.ts';
import { isValidTimezone } from '../utils/dates.ts';

const router = Router();

const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(128),
  fullName: z.string().trim().min(1).max(100),
  timezone: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function setSessionCookie(res: import('express').Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = crypto.randomUUID();
  const tz = parsed.data.timezone && isValidTimezone(parsed.data.timezone) ? parsed.data.timezone : 'Asia/Kolkata';

  db.exec('BEGIN');
  try {
    bootstrapNewUser(db, {
      userId,
      email,
      passwordHash: hashPassword(parsed.data.password),
      fullName: parsed.data.fullName,
      timezone: tz,
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const token = signSessionToken({ userId, email });
  setSessionCookie(res, token);

  res.status(201).json({
    user: { id: userId, email, fullName: parsed.data.fullName },
  });
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const user = db
    .prepare('SELECT id, email, password_hash, full_name FROM profiles WHERE email = ?')
    .get(email) as { id: string; email: string; password_hash: string; full_name: string } | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken({ userId: user.id, email: user.email });
  setSessionCookie(res, token);

  res.json({
    user: { id: user.id, email: user.email, fullName: user.full_name },
  });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const profile = db
    .prepare('SELECT id, email, full_name, target_role, created_at FROM profiles WHERE id = ?')
    .get(req.user!.id);
  const settings = db
    .prepare('SELECT * FROM user_settings WHERE user_id = ?')
    .get(req.user!.id);
  res.json({ user: profile, settings });
});

export default router;
