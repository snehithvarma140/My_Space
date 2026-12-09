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
  const trackFilter = req.query.trackId as string | undefined;

  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  const tracks = await db.prepare('SELECT * FROM learning_tracks ORDER BY sort_order ASC').all();

  const topicsQuery = trackFilter
    ? `SELECT st.*,
              COALESCE(tp.status, 'not_started') AS progress_status,
              COALESCE(tp.time_spent_minutes, 0) AS time_spent_minutes,
              COALESCE(tp.confidence, 1) AS confidence,
              COALESCE(tp.notes, '') AS user_notes,
              tp.completed_at,
              r.next_revision_date,
              r.revision_count,
              r.last_revision_date
       FROM syllabus_topics st
       LEFT JOIN topic_progress tp ON tp.topic_id = st.id AND tp.user_id = ? AND tp.cycle_id = ?
       LEFT JOIN revisions r ON r.topic_id = st.id AND r.user_id = ? AND r.cycle_id = ?
       WHERE st.track_id = ?
       ORDER BY st.sort_order ASC`
    : `SELECT st.*,
              COALESCE(tp.status, 'not_started') AS progress_status,
              COALESCE(tp.time_spent_minutes, 0) AS time_spent_minutes,
              COALESCE(tp.confidence, 1) AS confidence,
              COALESCE(tp.notes, '') AS user_notes,
              tp.completed_at,
              r.next_revision_date,
              r.revision_count,
              r.last_revision_date
       FROM syllabus_topics st
       LEFT JOIN topic_progress tp ON tp.topic_id = st.id AND tp.user_id = ? AND tp.cycle_id = ?
       LEFT JOIN revisions r ON r.topic_id = st.id AND r.user_id = ? AND r.cycle_id = ?
       ORDER BY st.sort_order ASC`;

  const cycleId = activeCycle?.id || '__none__';
  const rows = trackFilter
    ? await db.prepare(topicsQuery).all(userId, cycleId, userId, cycleId, trackFilter)
    : await db.prepare(topicsQuery).all(userId, cycleId, userId, cycleId);

  const topics = (rows as Array<Record<string, unknown>>).map((row) => ({
    ...row,
    prerequisites: JSON.parse(String(row.prerequisites || '[]')),
    learning_objectives: JSON.parse(String(row.learning_objectives || '[]')),
    subtopics: JSON.parse(String(row.subtopics || '[]')),
    resources: JSON.parse(String(row.resources || '[]')),
    exercises: JSON.parse(String(row.exercises || '[]')),
    projects: JSON.parse(String(row.projects || '[]')),
  }));

  res.json({ tracks, topics, activeCycleId: activeCycle?.id || null });
});

const updateProgressSchema = z.object({
  status: z.enum(['not_started', 'learning', 'practicing', 'completed', 'needs_revision']),
  timeSpentMinutes: z.number().int().min(0).max(50000).optional(),
  addMinutes: z.number().int().min(1).max(600).optional(),
  confidence: z.number().int().min(1).max(5).optional(),
  notes: z.string().max(10000).optional(),
});

router.patch('/topics/:topicId/progress', async (req: WorkspaceRequest, res) => {
  const parsed = updateProgressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid topic progress payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const topicId = String(req.params.topicId);

  const topic = await db.prepare('SELECT id, track_id FROM syllabus_topics WHERE id = ?').get(topicId) as
    | { id: string; track_id: string }
    | undefined;
  if (!topic) {
    res.status(404).json({ error: 'Topic not found' });
    return;
  }

  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  if (!activeCycle) {
    res.status(400).json({ error: 'Please click START THIS DAY first to activate a learning cycle.' });
    return;
  }

  const settings = await db
    .prepare('SELECT timezone, revision_intervals FROM user_settings WHERE user_id = ?')
    .get(userId) as { timezone: string; revision_intervals: string } | undefined;
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');

  const existing = await db
    .prepare('SELECT * FROM topic_progress WHERE user_id = ? AND cycle_id = ? AND topic_id = ?')
    .get(userId, activeCycle.id, topicId) as
    | { time_spent_minutes: number; confidence: number; notes: string; completed_at: string | null }
    | undefined;

  const newTime =
    parsed.data.timeSpentMinutes !== undefined
      ? parsed.data.timeSpentMinutes
      : (existing?.time_spent_minutes || 0) + (parsed.data.addMinutes || 0);

  const newConfidence = parsed.data.confidence ?? existing?.confidence ?? 2;
  const newNotes = parsed.data.notes ?? existing?.notes ?? '';
  const completedAt =
    parsed.data.status === 'completed'
      ? existing?.completed_at || new Date().toISOString()
      : null;

  await db.prepare(`
    INSERT INTO topic_progress (id, user_id, cycle_id, topic_id, status, time_spent_minutes, confidence, notes, completed_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, cycle_id, topic_id) DO UPDATE SET
      status = excluded.status,
      time_spent_minutes = excluded.time_spent_minutes,
      confidence = excluded.confidence,
      notes = excluded.notes,
      completed_at = excluded.completed_at,
      updated_at = datetime('now')
  `).run(
    crypto.randomUUID(),
    userId,
    activeCycle.id,
    topicId,
    parsed.data.status,
    newTime,
    newConfidence,
    newNotes,
    completedAt,
  );

  if (parsed.data.addMinutes && parsed.data.addMinutes > 0) {
    await db.prepare(`
      INSERT INTO study_sessions (id, user_id, cycle_id, track_id, topic_id, session_date, duration_minutes, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Topic study log')
    `).run(crypto.randomUUID(), userId, activeCycle.id, topic.track_id, topicId, localDate, parsed.data.addMinutes);
  }

  // Schedule initial spaced revision when topic becomes completed or needs_revision
  if (parsed.data.status === 'completed' || parsed.data.status === 'needs_revision') {
    const intervals = JSON.parse(settings?.revision_intervals || '[1,3,7,14,30]') as number[];
    const firstInterval = parsed.data.status === 'needs_revision' ? 1 : intervals[0] || 3;
    const nextDate = addDaysToDateString(localDate, firstInterval);

    await db.prepare(`
      INSERT INTO revisions (id, user_id, cycle_id, topic_id, initial_learning_date, next_revision_date, revision_count, interval_days, confidence)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
      ON CONFLICT(user_id, cycle_id, topic_id) DO UPDATE SET
        confidence = excluded.confidence,
        updated_at = datetime('now')
    `).run(crypto.randomUUID(), userId, activeCycle.id, topicId, localDate, nextDate, firstInterval, newConfidence);
  }

  res.json({ ok: true, topicId, status: parsed.data.status, timeSpentMinutes: newTime, confidence: newConfidence });
});

export default router;
