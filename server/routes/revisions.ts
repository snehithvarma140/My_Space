import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { addDaysToDateString, getLocalDateString } from '../utils/dates.ts';

const router = Router();
router.use(attachWorkspaceUser);

router.get('/', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  if (!activeCycle) {
    res.json({ revisions: [], dueCount: 0 });
    return;
  }

  const settings = await db.prepare('SELECT timezone FROM user_settings WHERE user_id = ?').get(userId) as {
    timezone: string;
  };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');

  const revisions = await db
    .prepare(`
      SELECT r.*, st.name AS topic_name, st.module_name, st.track_id
      FROM revisions r
      JOIN syllabus_topics st ON st.id = r.topic_id
      WHERE r.user_id = ? AND r.cycle_id = ?
      ORDER BY r.next_revision_date ASC
    `)
    .all(userId, activeCycle.id) as Array<{ next_revision_date: string }>;

  const dueCount = revisions.filter((r) => r.next_revision_date <= localDate).length;
  res.json({ revisions, dueCount, localDate });
});

router.post('/schedule', async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    topicId: z.string(),
    confidence: z.number().int().min(1).max(5).default(3),
    intervalDays: z.number().int().min(1).max(180).optional(),
    notes: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid revision schedule request' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  if (!activeCycle) {
    res.status(400).json({ error: 'Start a learning cycle first.' });
    return;
  }

  const settings = await db
    .prepare('SELECT timezone, revision_intervals FROM user_settings WHERE user_id = ?')
    .get(userId) as { timezone: string; revision_intervals: string };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');
  const intervals = JSON.parse(settings?.revision_intervals || '[1,3,7,14,30]') as number[];
  const interval = parsed.data.intervalDays || intervals[0] || 3;
  const nextDate = addDaysToDateString(localDate, interval);

  await db.prepare(`
    INSERT INTO revisions (id, user_id, cycle_id, topic_id, initial_learning_date, next_revision_date, revision_count, interval_days, confidence, notes)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    ON CONFLICT(user_id, cycle_id, topic_id) DO UPDATE SET
      next_revision_date = excluded.next_revision_date,
      interval_days = excluded.interval_days,
      confidence = excluded.confidence,
      notes = COALESCE(excluded.notes, revisions.notes),
      updated_at = datetime('now')
  `).run(
    crypto.randomUUID(),
    userId,
    activeCycle.id,
    parsed.data.topicId,
    localDate,
    nextDate,
    interval,
    parsed.data.confidence,
    parsed.data.notes || '',
  );

  res.json({ ok: true, nextRevisionDate: nextDate });
});

router.post('/:id/complete', async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    confidence: z.number().int().min(1).max(5),
    notes: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid revision completion payload' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const rev = await db
    .prepare('SELECT * FROM revisions WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), userId) as
    | { id: string; cycle_id: string; topic_id: string; revision_count: number; notes: string }
    | undefined;

  if (!rev) {
    res.status(404).json({ error: 'Revision record not found' });
    return;
  }

  const settings = await db
    .prepare('SELECT timezone, revision_intervals FROM user_settings WHERE user_id = ?')
    .get(userId) as { timezone: string; revision_intervals: string };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');
  const intervals = JSON.parse(settings?.revision_intervals || '[1,3,7,14,30]') as number[];

  const nextCount = rev.revision_count + 1;
  const intervalIdx = parsed.data.confidence <= 2 ? 0 : Math.min(intervals.length - 1, nextCount);
  const nextInterval = intervals[intervalIdx] || 7;
  const nextDate = addDaysToDateString(localDate, nextInterval);

  await db.prepare(`
    UPDATE revisions SET
      last_revision_date = ?,
      next_revision_date = ?,
      revision_count = ?,
      interval_days = ?,
      confidence = ?,
      notes = ?,
      updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    localDate,
    nextDate,
    nextCount,
    nextInterval,
    parsed.data.confidence,
    parsed.data.notes ?? rev.notes,
    rev.id,
    userId,
  );

  await db.prepare(`
    UPDATE topic_progress
    SET confidence = ?,
        status = CASE WHEN ? >= 4 AND status = 'needs_revision' THEN 'completed' ELSE status END,
        updated_at = datetime('now')
    WHERE user_id = ? AND cycle_id = ? AND topic_id = ?
  `).run(parsed.data.confidence, parsed.data.confidence, userId, rev.cycle_id, rev.topic_id);

  res.json({ ok: true, nextRevisionDate: nextDate, revisionCount: nextCount });
});

export default router;
