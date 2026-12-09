import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { diffLocalDays, getLocalDateString } from '../utils/dates.ts';
import { generateDailyPlanData, saveDailyPlan } from '../services/ai/planner.ts';
import { generateEndOfDayFeedback, runAiTutor } from '../services/ai/tutor.ts';

const router = Router();
router.use(attachWorkspaceUser);

const aiRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 20, label: 'AI Endpoints' });

router.post('/plan/generate', aiRateLimit, async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    feedback: z.string().max(600).optional(),
    asProposal: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid plan request' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const activeCycle = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string; start_date: string } | undefined;

  if (!activeCycle) {
    res.status(400).json({ error: 'Start your learning journey first using START THIS DAY.' });
    return;
  }

  const settings = await db.prepare('SELECT timezone FROM user_settings WHERE user_id = ?').get(userId) as {
    timezone: string;
  };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');
  const dayNumber = diffLocalDays(activeCycle.start_date, localDate) + 1;

  try {
    const generated = await generateDailyPlanData(db, {
      userId,
      cycleId: activeCycle.id,
      startDate: activeCycle.start_date,
      planDate: localDate,
      dayNumber,
      feedback: parsed.data.feedback,
    });

    const saved = await saveDailyPlan(db, {
      userId,
      cycleId: activeCycle.id,
      planDate: localDate,
      dayNumber,
      plan: generated.plan,
      distribution: generated.distribution,
      status: parsed.data.asProposal ? 'proposed' : 'accepted',
      supersedeExisting: true,
    });

    const tasks = await db
      .prepare('SELECT * FROM daily_tasks WHERE user_id = ? AND cycle_id = ? AND task_date = ?')
      .all(userId, activeCycle.id, localDate);

    res.json({ plan: saved, tasks, provider: generated.provider });
  } catch (err) {
    res.status(502).json({
      error: `AI Daily Plan generation failed without touching your saved progress: ${(err as Error).message}`,
    });
  }
});

router.post('/plan/:planId/decision', async (req: WorkspaceRequest, res) => {
  const schema = z.object({ decision: z.enum(['accepted', 'rejected']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid decision' });
    return;
  }
  const db = getDb();
  const planId = String(req.params.planId);
  const plan = await db
    .prepare('SELECT id FROM daily_plans WHERE id = ? AND user_id = ?')
    .get(planId, req.user!.id);
  if (!plan) {
    res.status(404).json({ error: 'Plan not found' });
    return;
  }
  await db.prepare("UPDATE daily_plans SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.decision,
    planId,
  );
  res.json({ ok: true, status: parsed.data.decision });
});

router.get('/tutor/history', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const messages = await db
    .prepare('SELECT * FROM ai_conversations WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(req.user!.id);
  res.json({ messages: messages.reverse() });
});

router.post('/tutor', aiRateLimit, async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    mode: z.enum(['learn', 'explain', 'practice', 'debug', 'quiz', 'revise']),
    prompt: z.string().trim().min(1).max(8000),
    trackId: z.enum(['ai', 'java', 'web', 'other']).nullable().optional(),
    topicId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Prompt is required (max 8000 chars).' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;

  try {
    const out = await runAiTutor(db, {
      userId,
      mode: parsed.data.mode,
      prompt: parsed.data.prompt,
      trackId: parsed.data.trackId || undefined,
      topicId: parsed.data.topicId || undefined,
    });

    const userMsgId = crypto.randomUUID();
    const botMsgId = crypto.randomUUID();
    const insertMsg = db.prepare(`
      INSERT INTO ai_conversations (id, user_id, mode, track_id, topic_id, role, content, provider)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    await insertMsg.run(
      userMsgId,
      userId,
      parsed.data.mode,
      parsed.data.trackId || null,
      parsed.data.topicId || null,
      'user',
      parsed.data.prompt,
      out.provider,
    );
    await insertMsg.run(
      botMsgId,
      userId,
      parsed.data.mode,
      parsed.data.trackId || null,
      parsed.data.topicId || null,
      'assistant',
      out.reply,
      out.provider,
    );

    res.json({ reply: out.reply, provider: out.provider });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

router.post('/review', aiRateLimit, async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    energyRating: z.number().int().min(1).max(5),
    focusRating: z.number().int().min(1).max(5),
    reflection: z.string().trim().min(2).max(3000),
    blockers: z.string().max(1500).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide ratings and reflection.' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const activeCycle = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string; start_date: string } | undefined;

  if (!activeCycle) {
    res.status(400).json({ error: 'No active learning cycle.' });
    return;
  }

  const settings = await db.prepare('SELECT timezone FROM user_settings WHERE user_id = ?').get(userId) as {
    timezone: string;
  };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');
  const dayNumber = diffLocalDays(activeCycle.start_date, localDate) + 1;

  const counts = await db
    .prepare(`
      SELECT
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
        SUM(CASE WHEN status != 'completed' THEN 1 ELSE 0 END) AS remaining_count
      FROM daily_tasks
      WHERE user_id = ? AND cycle_id = ? AND task_date = ?
    `)
    .get(userId, activeCycle.id, localDate) as { completed_count: number; remaining_count: number };

  const study = await db
    .prepare('SELECT COALESCE(SUM(duration_minutes), 0) AS mins FROM study_sessions WHERE user_id = ? AND session_date = ?')
    .get(userId, localDate) as { mins: number };

  try {
    const aiOut = await generateEndOfDayFeedback(db, {
      userId,
      dayNumber,
      completedCount: counts?.completed_count || 0,
      missedCount: counts?.remaining_count || 0,
      studyMinutes: study?.mins || 0,
      reflection: parsed.data.reflection,
      blockers: parsed.data.blockers,
    });

    const nextPreview = await generateDailyPlanData(db, {
      userId,
      cycleId: activeCycle.id,
      startDate: activeCycle.start_date,
      planDate: localDate,
      dayNumber: dayNumber + 1,
    });

    await db.prepare(`
      INSERT INTO daily_reviews (
        id, user_id, cycle_id, review_date, completed_count, missed_count, study_minutes,
        energy_rating, focus_rating, reflection, blockers, ai_feedback, next_day_preview
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, cycle_id, review_date) DO UPDATE SET
        completed_count = excluded.completed_count,
        missed_count = excluded.missed_count,
        study_minutes = excluded.study_minutes,
        energy_rating = excluded.energy_rating,
        focus_rating = excluded.focus_rating,
        reflection = excluded.reflection,
        blockers = excluded.blockers,
        ai_feedback = excluded.ai_feedback,
        next_day_preview = excluded.next_day_preview
    `).run(
      crypto.randomUUID(),
      userId,
      activeCycle.id,
      localDate,
      counts?.completed_count || 0,
      counts?.remaining_count || 0,
      study?.mins || 0,
      parsed.data.energyRating,
      parsed.data.focusRating,
      parsed.data.reflection,
      parsed.data.blockers,
      aiOut.feedback,
      JSON.stringify(nextPreview.plan),
    );

    res.json({
      feedback: aiOut.feedback,
      provider: aiOut.provider,
      nextDayPreview: nextPreview.plan,
    });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

router.get('/reviews', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const reviews = await db
    .prepare('SELECT * FROM daily_reviews WHERE user_id = ? ORDER BY review_date DESC LIMIT 14')
    .all(req.user!.id);
  res.json({ reviews });
});

export default router;
