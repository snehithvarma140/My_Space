import { Router } from 'express';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { addDaysToDateString, getLocalDateString } from '../utils/dates.ts';

const router = Router();
router.use(attachWorkspaceUser);

router.get('/', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const range = (req.query.range as string) || '30d';

  const settings = await db
    .prepare('SELECT timezone, daily_study_minutes FROM user_settings WHERE user_id = ?')
    .get(userId) as { timezone: string; daily_study_minutes: number } | undefined;
  const tz = settings?.timezone || 'Asia/Kolkata';
  const localDate = getLocalDateString(tz);

  const activeCycle = await db
    .prepare("SELECT * FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string; start_date: string } | undefined;

  const daysBack = range === '7d' ? 6 : range === '30d' ? 29 : range === '90d' ? 89 : null;
  const startDate = daysBack !== null ? addDaysToDateString(localDate, -daysBack) : '1970-01-01';

  const cycleId = activeCycle?.id || '__none__';

  // Track-wise & overall syllabus progress (real DB)
  const trackRows = await db
    .prepare(`
      SELECT lt.id, lt.name,
             COUNT(st.id) AS total_topics,
             SUM(CASE WHEN tp.status = 'completed' THEN 1 ELSE 0 END) AS completed_topics,
             SUM(CASE WHEN tp.status IN ('learning', 'practicing', 'needs_revision') THEN 1 ELSE 0 END) AS active_topics
      FROM learning_tracks lt
      LEFT JOIN syllabus_topics st ON st.track_id = lt.id
      LEFT JOIN topic_progress tp ON tp.topic_id = st.id AND tp.user_id = ? AND tp.cycle_id = ?
      GROUP BY lt.id
      ORDER BY lt.sort_order ASC
    `)
    .all(userId, cycleId) as Array<{
      id: string;
      name: string;
      total_topics: number;
      completed_topics: number;
      active_topics: number;
    }>;

  const totalTopics = trackRows.reduce((s, r) => s + r.total_topics, 0);
  const completedTopics = trackRows.reduce((s, r) => s + (r.completed_topics || 0), 0);
  const overallProgressPct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  // Daily study hours
  const studyRows = await db
    .prepare(`
      SELECT session_date AS date, COALESCE(SUM(duration_minutes), 0) AS minutes
      FROM study_sessions
      WHERE user_id = ? AND session_date >= ? AND session_date <= ?
      GROUP BY session_date
      ORDER BY session_date ASC
    `)
    .all(userId, startDate, localDate) as Array<{ date: string; minutes: number }>;

  const todayStudyRow = await db
    .prepare(`
      SELECT COALESCE(SUM(duration_minutes), 0) AS minutes
      FROM study_sessions
      WHERE user_id = ? AND session_date = ?
    `)
    .get(userId, localDate) as { minutes: number };

  // Weekly study time aggregation
  const weeklyMap = new Map<string, number>();
  for (const row of studyRows) {
    const dt = new Date(`${row.date}T00:00:00Z`);
    const day = dt.getUTCDay();
    const diffToMon = (day + 6) % 7;
    const monday = addDaysToDateString(row.date, -diffToMon);
    weeklyMap.set(monday, (weeklyMap.get(monday) || 0) + row.minutes);
  }
  const weeklyStudy = Array.from(weeklyMap.entries()).map(([weekStart, minutes]) => ({
    weekStart,
    hours: Number((minutes / 60).toFixed(2)),
    minutes,
  }));

  // Completed and missed tasks by date
  const taskSeries = await db
    .prepare(`
      SELECT task_date AS date,
             SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
             SUM(CASE WHEN status = 'missed' THEN 1 ELSE 0 END) AS missed,
             SUM(CASE WHEN status IN ('not_started', 'in_progress') THEN 1 ELSE 0 END) AS pending
      FROM daily_tasks
      WHERE user_id = ? AND task_date >= ? AND task_date <= ?
      GROUP BY task_date
      ORDER BY task_date ASC
    `)
    .all(userId, startDate, localDate);

  // DSA problems solved stats
  const dsaStats = await db
    .prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN status = 'solved' THEN 1 ELSE 0 END) AS solved,
             SUM(CASE WHEN status = 'attempted' THEN 1 ELSE 0 END) AS attempted,
             SUM(CASE WHEN status = 'revisit' THEN 1 ELSE 0 END) AS revisit,
             SUM(CASE WHEN status = 'solved' AND difficulty = 'easy' THEN 1 ELSE 0 END) AS easy_solved,
             SUM(CASE WHEN status = 'solved' AND difficulty = 'medium' THEN 1 ELSE 0 END) AS medium_solved,
             SUM(CASE WHEN status = 'solved' AND difficulty = 'hard' THEN 1 ELSE 0 END) AS hard_solved
      FROM coding_problems
      WHERE user_id = ?
    `)
    .get(userId);

  // Habit consistency
  const activeHabitsCount = (
    await db.prepare('SELECT COUNT(*) AS cnt FROM habits WHERE user_id = ? AND is_active = 1').get(userId) as { cnt: number }
  ).cnt;

  const habitSeriesRaw = await db
    .prepare(`
      SELECT log_date AS date, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed_count
      FROM habit_logs
      WHERE user_id = ? AND log_date >= ? AND log_date <= ?
      GROUP BY log_date
      ORDER BY log_date ASC
    `)
    .all(userId, startDate, localDate) as Array<{ date: string; completed_count: number }>;

  const habitConsistency = habitSeriesRaw.map((h) => ({
    date: h.date,
    completed: h.completed_count,
    total: activeHabitsCount,
    pct: activeHabitsCount > 0 ? Math.round((h.completed_count / activeHabitsCount) * 100) : 0,
  }));

  // Water history
  const waterHistory = await db
    .prepare(`
      SELECT log_date AS date, glasses, goal_glasses
      FROM water_logs
      WHERE user_id = ? AND log_date >= ? AND log_date <= ?
      ORDER BY log_date ASC
    `)
    .all(userId, startDate, localDate);

  // Learning streak (real consecutive days with completed task OR >=15m study)
  const activeDaysRows = await db
    .prepare(`
      SELECT DISTINCT d AS active_date FROM (
        SELECT task_date AS d FROM daily_tasks WHERE user_id = ? AND status = 'completed'
        UNION
        SELECT session_date AS d FROM study_sessions WHERE user_id = ? AND duration_minutes >= 15
      )
      ORDER BY active_date DESC
    `)
    .all(userId, userId) as Array<{ active_date: string }>;

  const activeSet = new Set(activeDaysRows.map((r) => r.active_date));
  let streak = 0;
  let cursor = activeSet.has(localDate) ? localDate : addDaysToDateString(localDate, -1);
  while (activeSet.has(cursor)) {
    streak++;
    cursor = addDaysToDateString(cursor, -1);
  }

  res.json({
    range,
    localDate,
    overallProgressPct,
    totalTopics,
    completedTopics,
    todayStudyMinutes: todayStudyRow?.minutes || 0,
    dailyGoalMinutes: settings?.daily_study_minutes || 240,
    streakDays: streak,
    activeStudyDays: activeSet.size,
    tracks: trackRows.map((t) => ({
      id: t.id,
      name: t.name,
      total: t.total_topics,
      completed: t.completed_topics || 0,
      active: t.active_topics || 0,
      pct: t.total_topics > 0 ? Math.round(((t.completed_topics || 0) / t.total_topics) * 100) : 0,
    })),
    dailyStudyHours: studyRows.map((s) => ({
      date: s.date,
      hours: Number((s.minutes / 60).toFixed(2)),
      minutes: s.minutes,
    })),
    weeklyStudy,
    taskSeries,
    dsaStats,
    habitConsistency,
    waterHistory,
  });
});

export default router;
