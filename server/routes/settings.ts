import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { requireAuth, SESSION_COOKIE_NAME, type AuthenticatedRequest } from '../middleware/auth.ts';
import { decryptSecret, encryptSecret } from '../utils/crypto.ts';
import { isValidTimezone } from '../utils/dates.ts';

const router = Router();
router.use(requireAuth);

router.get('/', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const profile = db
    .prepare('SELECT id, email, full_name, target_role, created_at FROM profiles WHERE id = ?')
    .get(userId);
  const settings = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as Record<
    string,
    unknown
  >;
  const secrets = db
    .prepare('SELECT gemini_api_key_enc, openai_api_key_enc, youtube_api_key_enc FROM user_secrets WHERE user_id = ?')
    .get(userId) as
    | { gemini_api_key_enc?: string; openai_api_key_enc?: string; youtube_api_key_enc?: string }
    | undefined;

  // Never expose raw secrets to frontend — only boolean configured flags
  const keyStatus = {
    geminiConfigured: Boolean(decryptSecret(secrets?.gemini_api_key_enc) || process.env.GEMINI_API_KEY),
    openaiConfigured: Boolean(decryptSecret(secrets?.openai_api_key_enc) || process.env.OPENAI_API_KEY),
    youtubeConfigured: Boolean(decryptSecret(secrets?.youtube_api_key_enc) || process.env.YOUTUBE_API_KEY),
  };

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(userId);

  res.json({
    profile,
    settings: {
      ...settings,
      distribution: JSON.parse(String(settings?.distribution || '{"ai":30,"java":40,"web":20,"other":10}')),
      revision_intervals: JSON.parse(String(settings?.revision_intervals || '[1,3,7,14,30]')),
      notifications_enabled: Boolean(settings?.notifications_enabled),
    },
    keyStatus,
    notifications,
  });
});

const updateSettingsSchema = z.object({
  fullName: z.string().trim().min(1).max(100).optional(),
  targetRole: z.string().trim().min(1).max(150).optional(),
  dailyStudyMinutes: z.number().int().min(30).max(960).optional(),
  distribution: z
    .object({
      ai: z.number().int().min(0).max(100),
      java: z.number().int().min(0).max(100),
      web: z.number().int().min(0).max(100),
      other: z.number().int().min(0).max(100),
    })
    .refine((d) => d.ai + d.java + d.web + d.other === 100, 'Distribution percentages must sum to 100%')
    .optional(),
  preferredStudyHours: z.string().max(120).optional(),
  waterGoalGlasses: z.number().int().min(1).max(30).optional(),
  timezone: z.string().optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  notificationsEnabled: z.boolean().optional(),
  aiProvider: z.enum(['auto', 'gemini', 'openai', 'local_adaptive']).optional(),
  revisionIntervals: z.array(z.number().int().min(1).max(180)).min(2).max(10).optional(),
  geminiApiKey: z.string().max(300).optional(),
  openaiApiKey: z.string().max(300).optional(),
  youtubeApiKey: z.string().max(300).optional(),
});

router.put('/', (req: AuthenticatedRequest, res) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings values', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const d = parsed.data;

  if (d.timezone && !isValidTimezone(d.timezone)) {
    res.status(400).json({ error: 'Invalid IANA timezone identifier' });
    return;
  }

  if (d.fullName || d.targetRole) {
    const prof = db.prepare('SELECT full_name, target_role FROM profiles WHERE id = ?').get(userId) as {
      full_name: string;
      target_role: string;
    };
    db.prepare("UPDATE profiles SET full_name = ?, target_role = ?, updated_at = datetime('now') WHERE id = ?").run(
      d.fullName ?? prof.full_name,
      d.targetRole ?? prof.target_role,
      userId,
    );
  }

  const cur = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as {
    daily_study_minutes: number;
    distribution: string;
    preferred_study_hours: string;
    water_goal_glasses: number;
    timezone: string;
    theme: string;
    notifications_enabled: number;
    ai_provider: string;
    revision_intervals: string;
  };
  db.prepare(`
    UPDATE user_settings SET
      daily_study_minutes = ?,
      distribution = ?,
      preferred_study_hours = ?,
      water_goal_glasses = ?,
      timezone = ?,
      theme = ?,
      notifications_enabled = ?,
      ai_provider = ?,
      revision_intervals = ?,
      updated_at = datetime('now')
    WHERE user_id = ?
  `).run(
    d.dailyStudyMinutes ?? cur.daily_study_minutes,
    d.distribution ? JSON.stringify(d.distribution) : cur.distribution,
    d.preferredStudyHours ?? cur.preferred_study_hours,
    d.waterGoalGlasses ?? cur.water_goal_glasses,
    d.timezone ?? cur.timezone,
    d.theme ?? cur.theme,
    d.notificationsEnabled !== undefined ? (d.notificationsEnabled ? 1 : 0) : cur.notifications_enabled,
    d.aiProvider ?? cur.ai_provider,
    d.revisionIntervals ? JSON.stringify(d.revisionIntervals) : cur.revision_intervals,
    userId,
  );

  // Securely store encrypted API keys if provided (empty string clears the stored user key)
  if (d.geminiApiKey !== undefined || d.openaiApiKey !== undefined || d.youtubeApiKey !== undefined) {
    const sec = db.prepare('SELECT * FROM user_secrets WHERE user_id = ?').get(userId) as
      | { gemini_api_key_enc?: string; openai_api_key_enc?: string; youtube_api_key_enc?: string }
      | undefined;

    const nextGem =
      d.geminiApiKey === undefined
        ? sec?.gemini_api_key_enc || null
        : d.geminiApiKey.trim() === ''
          ? null
          : encryptSecret(d.geminiApiKey.trim());
    const nextOai =
      d.openaiApiKey === undefined
        ? sec?.openai_api_key_enc || null
        : d.openaiApiKey.trim() === ''
          ? null
          : encryptSecret(d.openaiApiKey.trim());
    const nextYt =
      d.youtubeApiKey === undefined
        ? sec?.youtube_api_key_enc || null
        : d.youtubeApiKey.trim() === ''
          ? null
          : encryptSecret(d.youtubeApiKey.trim());

    db.prepare(`
      INSERT INTO user_secrets (user_id, gemini_api_key_enc, openai_api_key_enc, youtube_api_key_enc, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        gemini_api_key_enc = excluded.gemini_api_key_enc,
        openai_api_key_enc = excluded.openai_api_key_enc,
        youtube_api_key_enc = excluded.youtube_api_key_enc,
        updated_at = datetime('now')
    `).run(userId, nextGem, nextOai, nextYt);
  }

  res.json({ ok: true });
});

router.post('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

router.get('/export', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const tables = [
    'learning_cycles',
    'topic_progress',
    'daily_plans',
    'daily_tasks',
    'task_history',
    'study_sessions',
    'coding_problems',
    'projects',
    'habits',
    'habit_logs',
    'water_logs',
    'exercise_logs',
    'notes',
    'resources',
    'resource_history',
    'revisions',
    'daily_reviews',
    'ai_conversations',
  ];

  const payload: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    profile: db.prepare('SELECT id, email, full_name, target_role, created_at FROM profiles WHERE id = ?').get(userId),
    settings: db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId),
  };

  for (const tbl of tables) {
    payload[tbl] = db.prepare(`SELECT * FROM ${tbl} WHERE user_id = ?`).all(userId);
  }

  res.setHeader('Content-Disposition', 'attachment; filename="skillforge-export.json"');
  res.json(payload);
});

router.delete('/account', (req: AuthenticatedRequest, res) => {
  const schema = z.object({ confirmEmail: z.string().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || parsed.data.confirmEmail.trim().toLowerCase() !== req.user!.email.toLowerCase()) {
    res.status(400).json({ error: 'Please type your exact account email to confirm deletion.' });
    return;
  }
  const db = getDb();
  db.prepare('DELETE FROM profiles WHERE id = ?').run(req.user!.id);
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

export default router;
