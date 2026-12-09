import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { diffLocalDays, getLocalDateString } from '../utils/dates.ts';
import { generateDailyPlanData, saveDailyPlan } from '../services/ai/planner.ts';
import {
  discoverPodcastEpisodes,
  discoverYouTubeResources,
  recordResourcesAndHistory,
} from '../services/discovery.ts';

const router = Router();
router.use(attachWorkspaceUser);

async function getUserSettings(userId: string) {
  const db = getDb();
  return await db
    .prepare('SELECT * FROM user_settings WHERE user_id = ?')
    .get(userId) as {
      user_id: string;
      daily_study_minutes: number;
      distribution: string;
      water_goal_glasses: number;
      timezone: string;
    };
}

async function ensureDailyHabitAndWater(userId: string, cycleId: string, localDate: string, waterGoal: number) {
  const db = getDb();
  await db.prepare(`
    INSERT OR IGNORE INTO water_logs (id, user_id, cycle_id, log_date, glasses, goal_glasses)
    VALUES (?, ?, ?, ?, 0, ?)
  `).run(crypto.randomUUID(), userId, cycleId, localDate, waterGoal);

  const habits = await db
    .prepare('SELECT id FROM habits WHERE user_id = ? AND is_active = 1')
    .all(userId) as Array<{ id: string }>;

  const insertHabitLog = db.prepare(`
    INSERT OR IGNORE INTO habit_logs (id, user_id, cycle_id, habit_id, log_date, completed)
    VALUES (?, ?, ?, ?, ?, 0)
  `);
  for (const h of habits) {
    await insertHabitLog.run(crypto.randomUUID(), userId, cycleId, h.id, localDate);
  }
}

async function markPastIncompleteTasksMissed(userId: string, cycleId: string, localDate: string) {
  const db = getDb();
  const staleTasks = await db
    .prepare(`
      SELECT id, status FROM daily_tasks
      WHERE user_id = ? AND cycle_id = ? AND task_date < ? AND status IN ('not_started', 'in_progress')
    `)
    .all(userId, cycleId, localDate) as Array<{ id: string; status: string }>;

  if (staleTasks.length === 0) return;

  await db.transaction(async (transaction) => {
    const updateStmt = transaction.prepare(`
      UPDATE daily_tasks SET status = 'missed', updated_at = datetime('now') WHERE id = ?
    `);
    const histStmt = transaction.prepare(`
      INSERT INTO task_history (id, user_id, cycle_id, task_id, previous_status, new_status, event_type, details)
      VALUES (?, ?, ?, ?, ?, 'missed', 'auto_missed_day_rollover', ?)
    `);
    for (const t of staleTasks) {
      await updateStmt.run(t.id);
      await histStmt.run(
        crypto.randomUUID(),
        userId,
        cycleId,
        t.id,
        t.status,
        JSON.stringify({ rolledOverOn: localDate }),
      );
    }
  });
}

router.get('/current', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const settings = await getUserSettings(userId);
  const tz = settings?.timezone || 'Asia/Kolkata';
  const localDate = getLocalDateString(tz);

  const activeCycle = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1")
    .get(userId) as
    | {
        id: string;
        cycle_number: number;
        title: string;
        status: string;
        start_date: string;
        started_at: string;
        timezone: string;
      }
    | undefined;

  const archivedCycles = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'archived' ORDER BY cycle_number DESC")
    .all(userId);

  if (!activeCycle) {
    res.json({
      activeCycle: null,
      archivedCycles,
      localDate,
      timezone: tz,
      dayNumber: 0,
      todayPlan: null,
      todayTasks: [],
      proposedPlans: [],
    });
    return;
  }

  // Mark missed tasks from prior days without touching completed history
  await markPastIncompleteTasksMissed(userId, activeCycle.id, localDate);
  await ensureDailyHabitAndWater(userId, activeCycle.id, localDate, settings?.water_goal_glasses || 8);

  const dayNumber = diffLocalDays(activeCycle.start_date, localDate) + 1;

  const todayPlan = await db
    .prepare(`
      SELECT * FROM daily_plans
      WHERE user_id = ? AND cycle_id = ? AND plan_date = ? AND is_primary = 1
      ORDER BY version DESC LIMIT 1
    `)
    .get(userId, activeCycle.id, localDate);

  const proposedPlans = await db
    .prepare(`
      SELECT * FROM daily_plans
      WHERE user_id = ? AND cycle_id = ? AND plan_date = ? AND status = 'proposed'
      ORDER BY version DESC
    `)
    .all(userId, activeCycle.id, localDate);

  const todayTasks = await db
    .prepare(`
      SELECT dt.*, st.name AS topic_name, st.module_name
      FROM daily_tasks dt
      LEFT JOIN syllabus_topics st ON st.id = dt.topic_id
      WHERE dt.user_id = ? AND dt.cycle_id = ? AND dt.task_date = ?
      ORDER BY CASE dt.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END, dt.created_at ASC
    `)
    .all(userId, activeCycle.id, localDate);

  res.json({
    activeCycle,
    archivedCycles,
    localDate,
    timezone: tz,
    dayNumber,
    todayPlan,
    todayTasks,
    proposedPlans,
  });
});

router.post('/start', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const settings = await getUserSettings(userId);
  const tz = settings?.timezone || 'Asia/Kolkata';
  const localDate = getLocalDateString(tz);

  const existingActive = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId);

  if (existingActive) {
    res.status(409).json({
      error: 'A learning cycle is already active. Use Settings -> Restart Journey only if you want to archive this cycle and begin a new one.',
    });
    return;
  }

  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(cycle_number), 0) AS max_num FROM learning_cycles WHERE user_id = ?')
    .get(userId) as { max_num: number };
  const nextCycleNum = (maxRow?.max_num || 0) + 1;

  const cycleId = crypto.randomUUID();
  const startedAt = new Date().toISOString();

  await db.prepare(`
    INSERT INTO learning_cycles (id, user_id, cycle_number, title, status, start_date, started_at, timezone)
    VALUES (?, ?, ?, ?, 'active', ?, ?, ?)
  `).run(cycleId, userId, nextCycleNum, `Learning Cycle #${nextCycleNum}`, localDate, startedAt, tz);

  await ensureDailyHabitAndWater(userId, cycleId, localDate, settings?.water_goal_glasses || 8);

  const generated = await generateDailyPlanData(db, {
    userId,
    cycleId,
    startDate: localDate,
    planDate: localDate,
    dayNumber: 1,
  });

  const savedPlan = await saveDailyPlan(db, {
    userId,
    cycleId,
    planDate: localDate,
    dayNumber: 1,
    plan: generated.plan,
    distribution: generated.distribution,
    status: 'accepted',
  });

  // Discover initial learning resources (YouTube & Podcasts)
  const topicInputs = generated.plan.tasks.slice(0, 4).map((t) => ({
    id: t.topicId || null,
    name: t.title.replace(/^[^:]+:\s*/, ''),
    trackId: t.trackId,
  }));

  const [yt, pods] = await Promise.all([
    discoverYouTubeResources(db, { userId, topics: topicInputs, cycleId, localDate }),
    discoverPodcastEpisodes(db, {
      userId,
      activeTopicNames: topicInputs.map((t) => t.name),
    }),
  ]);
  await recordResourcesAndHistory(db, {
    userId,
    cycleId,
    localDate,
    items: [...yt.items, ...pods.items],
  });

  await db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, kind)
    VALUES (?, ?, ?, ?, 'success')
  `).run(
    crypto.randomUUID(),
    userId,
    `Cycle #${nextCycleNum} Activated — Day 1`,
    `Your Day 1 mission (${generated.plan.tasks.length} tasks) and initial learning resources are ready.`,
  );

  const cycle = await db.prepare('SELECT * FROM learning_cycles WHERE id = ?').get(cycleId);
  const tasks = await db
    .prepare('SELECT * FROM daily_tasks WHERE user_id = ? AND cycle_id = ? AND task_date = ?')
    .all(userId, cycleId, localDate);

  res.status(201).json({
    activeCycle: cycle,
    dayNumber: 1,
    localDate,
    todayPlan: savedPlan,
    todayTasks: tasks,
    discoveredCount: yt.items.length + pods.items.length,
  });
});

const restartSchema = z.object({
  confirm: z.literal(true),
  reason: z.string().max(300).optional(),
});

router.post('/restart', async (req: WorkspaceRequest, res) => {
  const parsed = restartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Explicit confirmation is required to restart your learning journey.' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const settings = await getUserSettings(userId);
  const tz = settings?.timezone || 'Asia/Kolkata';
  const localDate = getLocalDateString(tz);

  const active = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string; cycle_number: number } | undefined;

  if (active) {
    await db.prepare(`
      UPDATE learning_cycles
      SET status = 'archived', archived_at = ?, archive_reason = ?
      WHERE id = ? AND user_id = ?
    `).run(new Date().toISOString(), parsed.data.reason || 'Restarted by user from Settings', active.id, userId);
  }

  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(cycle_number), 0) AS max_num FROM learning_cycles WHERE user_id = ?')
    .get(userId) as { max_num: number };
  const nextNum = (maxRow?.max_num || 0) + 1;
  const newCycleId = crypto.randomUUID();
  const startedAt = new Date().toISOString();

  await db.prepare(`
    INSERT INTO learning_cycles (id, user_id, cycle_number, title, status, start_date, started_at, timezone)
    VALUES (?, ?, ?, ?, 'active', ?, ?, ?)
  `).run(newCycleId, userId, nextNum, `Learning Cycle #${nextNum}`, localDate, startedAt, tz);

  await ensureDailyHabitAndWater(userId, newCycleId, localDate, settings?.water_goal_glasses || 8);

  const generated = await generateDailyPlanData(db, {
    userId,
    cycleId: newCycleId,
    startDate: localDate,
    planDate: localDate,
    dayNumber: 1,
  });

  await saveDailyPlan(db, {
    userId,
    cycleId: newCycleId,
    planDate: localDate,
    dayNumber: 1,
    plan: generated.plan,
    distribution: generated.distribution,
    status: 'accepted',
  });

  await db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, kind)
    VALUES (?, ?, ?, ?, 'info')
  `).run(
    crypto.randomUUID(),
    userId,
    `Started Cycle #${nextNum}`,
    `Previous cycle was archived with all history preserved. Cycle #${nextNum} begins at Day 1.`,
  );

  res.status(201).json({ ok: true, newCycleId, cycleNumber: nextNum });
});

router.post('/archive', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const result = await db
    .prepare(`
      UPDATE learning_cycles
      SET status = 'archived', archived_at = ?, archive_reason = 'Archived by user'
      WHERE user_id = ? AND status = 'active'
    `)
    .run(new Date().toISOString(), userId);

  res.json({ archived: Number(result.changes) });
});

export default router;
