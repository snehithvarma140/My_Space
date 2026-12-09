import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { addDaysToDateString, getLocalDateString } from '../utils/dates.ts';

const router = Router();
router.use(attachWorkspaceUser);

async function getContext(userId: string) {
  const db = getDb();
  const settings = await db
    .prepare('SELECT timezone, water_goal_glasses FROM user_settings WHERE user_id = ?')
    .get(userId) as { timezone: string; water_goal_glasses: number } | undefined;
  const tz = settings?.timezone || 'Asia/Kolkata';
  const localDate = getLocalDateString(tz);
  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;
  return { localDate, waterGoal: settings?.water_goal_glasses || 8, cycleId: activeCycle?.id || null };
}

router.get('/today', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const ctx = await getContext(userId);

  const water = await db
    .prepare('SELECT * FROM water_logs WHERE user_id = ? AND log_date = ?')
    .get(userId, ctx.localDate) as { glasses: number; goal_glasses: number } | undefined;

  const waterHistory = await db
    .prepare('SELECT log_date, glasses, goal_glasses FROM water_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 14')
    .all(userId);

  const habits = await db
    .prepare(`
      SELECT h.*, COALESCE(hl.completed, 0) AS completed, COALESCE(hl.notes, '') AS log_notes
      FROM habits h
      LEFT JOIN habit_logs hl ON hl.habit_id = h.id AND hl.user_id = ? AND hl.log_date = ?
      WHERE h.user_id = ? AND h.is_active = 1
      ORDER BY h.sort_order ASC, h.created_at ASC
    `)
    .all(userId, ctx.localDate, userId);

  const weekStart = addDaysToDateString(ctx.localDate, -6);
  const exercises = await db
    .prepare('SELECT * FROM exercise_logs WHERE user_id = ? ORDER BY log_date DESC, created_at DESC LIMIT 30')
    .all(userId);
  const weekExerciseSummary = await db
    .prepare(`
      SELECT COALESCE(SUM(duration_minutes), 0) AS weekly_minutes, COUNT(*) AS weekly_sessions
      FROM exercise_logs
      WHERE user_id = ? AND log_date >= ? AND log_date <= ?
    `)
    .get(userId, weekStart, ctx.localDate);

  res.json({
    localDate: ctx.localDate,
    water: water || { log_date: ctx.localDate, glasses: 0, goal_glasses: ctx.waterGoal },
    waterHistory,
    habits,
    exercises,
    weekExerciseSummary,
  });
});

const waterSchema = z.object({
  delta: z.number().int().min(-10).max(10).optional(),
  glasses: z.number().int().min(0).max(40).optional(),
  goalGlasses: z.number().int().min(1).max(30).optional(),
});

router.post('/water', async (req: WorkspaceRequest, res) => {
  const parsed = waterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid water update' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const ctx = await getContext(userId);

  const existing = await db
    .prepare('SELECT glasses, goal_glasses FROM water_logs WHERE user_id = ? AND log_date = ?')
    .get(userId, ctx.localDate) as { glasses: number; goal_glasses: number } | undefined;

  const goal = parsed.data.goalGlasses ?? existing?.goal_glasses ?? ctx.waterGoal;
  const nextGlasses =
    parsed.data.glasses !== undefined
      ? parsed.data.glasses
      : Math.max(0, (existing?.glasses || 0) + (parsed.data.delta || 0));

  await db.prepare(`
    INSERT INTO water_logs (id, user_id, cycle_id, log_date, glasses, goal_glasses, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, log_date) DO UPDATE SET
      glasses = excluded.glasses,
      goal_glasses = excluded.goal_glasses,
      updated_at = datetime('now')
  `).run(crypto.randomUUID(), userId, ctx.cycleId, ctx.localDate, nextGlasses, goal);

  if (parsed.data.goalGlasses !== undefined) {
    await db.prepare('UPDATE user_settings SET water_goal_glasses = ?, updated_at = datetime(\'now\') WHERE user_id = ?').run(
      goal,
      userId,
    );
  }

  const updated = await db.prepare('SELECT * FROM water_logs WHERE user_id = ? AND log_date = ?').get(userId, ctx.localDate);
  res.json({ water: updated });
});

const habitCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(40).default('custom'),
});

router.post('/habits', async (req: WorkspaceRequest, res) => {
  const parsed = habitCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid habit name' });
    return;
  }
  const db = getDb();
  const userId = req.user!.id;
  const maxOrder = await db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM habits WHERE user_id = ?')
    .get(userId) as { m: number };
  const id = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO habits (id, user_id, name, category, is_default, is_active, sort_order)
    VALUES (?, ?, ?, ?, 0, 1, ?)
  `).run(id, userId, parsed.data.name, parsed.data.category, (maxOrder?.m || 0) + 1);

  const habit = await db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
  res.status(201).json({ habit });
});

router.patch('/habits/:habitId', async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    category: z.string().trim().min(2).max(40).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid habit update' });
    return;
  }
  const db = getDb();
  const userId = req.user!.id;
  const habitId = String(req.params.habitId);
  const existing = await db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(habitId, userId) as
    | { name: string; category: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Habit not found' });
    return;
  }
  await db.prepare('UPDATE habits SET name = ?, category = ? WHERE id = ? AND user_id = ?').run(
    parsed.data.name ?? existing.name,
    parsed.data.category ?? existing.category,
    habitId,
    userId,
  );
  res.json({ ok: true });
});

router.delete('/habits/:habitId', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(String(req.params.habitId), req.user!.id);
  res.json({ ok: true });
});

router.post('/habits/:habitId/toggle', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const habitId = String(req.params.habitId);
  const ctx = await getContext(userId);
  const habit = await db.prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?').get(habitId, userId);
  if (!habit) {
    res.status(404).json({ error: 'Habit not found' });
    return;
  }

  const existing = await db
    .prepare('SELECT completed FROM habit_logs WHERE user_id = ? AND habit_id = ? AND log_date = ?')
    .get(userId, habitId, ctx.localDate) as { completed: number } | undefined;

  const nextCompleted = existing?.completed ? 0 : 1;
  await db.prepare(`
    INSERT INTO habit_logs (id, user_id, cycle_id, habit_id, log_date, completed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, habit_id, log_date) DO UPDATE SET
      completed = excluded.completed,
      updated_at = datetime('now')
  `).run(crypto.randomUUID(), userId, ctx.cycleId, habitId, ctx.localDate, nextCompleted);

  res.json({ habitId, completed: Boolean(nextCompleted) });
});

const exerciseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  exerciseType: z.string().trim().min(2).max(60),
  durationMinutes: z.number().int().min(1).max(600),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).optional(),
});

router.post('/exercises', async (req: WorkspaceRequest, res) => {
  const parsed = exerciseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exercise log' });
    return;
  }
  const db = getDb();
  const userId = req.user!.id;
  const ctx = await getContext(userId);
  const id = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO exercise_logs (id, user_id, cycle_id, name, exercise_type, duration_minutes, log_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    ctx.cycleId,
    parsed.data.name,
    parsed.data.exerciseType,
    parsed.data.durationMinutes,
    parsed.data.logDate || ctx.localDate,
    parsed.data.notes || '',
  );
  const exercise = await db.prepare('SELECT * FROM exercise_logs WHERE id = ?').get(id);
  res.status(201).json({ exercise });
});

router.delete('/exercises/:id', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM exercise_logs WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

export default router;
