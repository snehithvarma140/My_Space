import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { getLocalDateString } from '../utils/dates.ts';

const router = Router();
router.use(attachWorkspaceUser);

const createTaskSchema = z.object({
  trackId: z.enum(['ai', 'java', 'web', 'other']),
  topicId: z.string().nullable().optional(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).default(''),
  expectedMinutes: z.number().int().min(5).max(360).default(45),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  resourceUrl: z.string().max(500).optional(),
  resourceTitle: z.string().max(200).optional(),
});

const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  expectedMinutes: z.number().int().min(5).max(360).optional(),
  actualMinutes: z.number().int().min(0).max(600).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  status: z.enum(['not_started', 'in_progress', 'completed', 'missed']).optional(),
  notes: z.string().max(5000).optional(),
  resourceUrl: z.string().max(500).optional(),
});

router.post('/', async (req: WorkspaceRequest, res) => {
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid task payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  if (!activeCycle) {
    res.status(400).json({ error: 'No active learning cycle. Click START THIS DAY first.' });
    return;
  }

  const settings = await db.prepare('SELECT timezone FROM user_settings WHERE user_id = ?').get(userId) as {
    timezone: string;
  };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');

  let plan = await db
    .prepare('SELECT id FROM daily_plans WHERE user_id = ? AND cycle_id = ? AND plan_date = ? AND is_primary = 1')
    .get(userId, activeCycle.id, localDate) as { id: string } | undefined;

  if (!plan) {
    const planId = crypto.randomUUID();
    await db.prepare(`
      INSERT INTO daily_plans (id, user_id, cycle_id, plan_date, day_number, version, is_primary, status, main_goal)
      VALUES (?, ?, ?, ?, 1, 1, 1, 'accepted', 'Custom Daily Mission')
    `).run(planId, userId, activeCycle.id, localDate);
    plan = { id: planId };
  }

  const taskId = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO daily_tasks (
      id, user_id, cycle_id, daily_plan_id, track_id, topic_id, task_date,
      title, description, task_type, expected_minutes, priority, difficulty,
      resource_title, resource_url, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'learn', ?, ?, ?, ?, ?, 'not_started')
  `).run(
    taskId,
    userId,
    activeCycle.id,
    plan.id,
    parsed.data.trackId,
    parsed.data.topicId || null,
    localDate,
    parsed.data.title,
    parsed.data.description,
    parsed.data.expectedMinutes,
    parsed.data.priority,
    parsed.data.difficulty,
    parsed.data.resourceTitle || '',
    parsed.data.resourceUrl || '',
  );

  const created = await db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(taskId);
  res.status(201).json({ task: created });
});

router.patch('/:taskId', async (req: WorkspaceRequest, res) => {
  const parsed = updateTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid task update', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const taskId = String(req.params.taskId);

  const existing = await db
    .prepare('SELECT * FROM daily_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as
    | {
        id: string;
        cycle_id: string;
        track_id: string;
        topic_id: string | null;
        task_date: string;
        title: string;
        description: string;
        expected_minutes: number;
        actual_minutes: number;
        priority: string;
        difficulty: string;
        status: string;
        notes: string;
        resource_url: string;
        started_at: string | null;
        completed_at: string | null;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const nowIso = new Date().toISOString();
  const startedAt =
    nextStatus === 'in_progress' && !existing.started_at ? nowIso : existing.started_at;
  const completedAt =
    nextStatus === 'completed'
      ? existing.completed_at || nowIso
      : nextStatus !== 'completed'
        ? null
        : existing.completed_at;

  const actualMins =
    parsed.data.actualMinutes !== undefined
      ? parsed.data.actualMinutes
      : nextStatus === 'completed' && existing.actual_minutes === 0
        ? parsed.data.expectedMinutes ?? existing.expected_minutes
        : existing.actual_minutes;

  await db.transaction(async (transaction) => {
    await transaction.prepare(`
      UPDATE daily_tasks SET
        title = ?, description = ?, expected_minutes = ?, actual_minutes = ?,
        priority = ?, difficulty = ?, status = ?, notes = ?, resource_url = ?,
        started_at = ?, completed_at = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(
      parsed.data.title ?? existing.title,
      parsed.data.description ?? existing.description,
      parsed.data.expectedMinutes ?? existing.expected_minutes,
      actualMins,
      parsed.data.priority ?? existing.priority,
      parsed.data.difficulty ?? existing.difficulty,
      nextStatus,
      parsed.data.notes ?? existing.notes,
      parsed.data.resourceUrl ?? existing.resource_url,
      startedAt,
      completedAt,
      taskId,
      userId,
    );

    if (parsed.data.status && parsed.data.status !== existing.status) {
      await transaction.prepare(`
        INSERT INTO task_history (id, user_id, cycle_id, task_id, previous_status, new_status, event_type)
        VALUES (?, ?, ?, ?, ?, ?, 'user_status_change')
      `).run(crypto.randomUUID(), userId, existing.cycle_id, taskId, existing.status, nextStatus);

      // When transitioning into completed for the first time, record study session + update topic progress (if linked)
      if (nextStatus === 'completed' && existing.status !== 'completed') {
        await transaction.prepare(`
          INSERT INTO study_sessions (id, user_id, cycle_id, track_id, topic_id, task_id, session_date, duration_minutes, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          crypto.randomUUID(),
          userId,
          existing.cycle_id,
          existing.track_id,
          existing.topic_id,
          taskId,
          existing.task_date,
          actualMins,
          `Completed: ${parsed.data.title ?? existing.title}`,
        );

        if (existing.topic_id) {
          await transaction.prepare(`
            INSERT INTO topic_progress (id, user_id, cycle_id, topic_id, status, time_spent_minutes, confidence, updated_at)
            VALUES (?, ?, ?, ?, 'practicing', ?, 3, datetime('now'))
            ON CONFLICT(user_id, cycle_id, topic_id) DO UPDATE SET
              time_spent_minutes = topic_progress.time_spent_minutes + excluded.time_spent_minutes,
              status = CASE WHEN topic_progress.status = 'not_started' THEN 'learning' ELSE topic_progress.status END,
              updated_at = datetime('now')
          `).run(crypto.randomUUID(), userId, existing.cycle_id, existing.topic_id, actualMins);
        }
      }
    }

    });

  const updated = await db.prepare('SELECT * FROM daily_tasks WHERE id = ?').get(taskId);
  res.json({ task: updated });
});

export default router;
