import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { getLocalDateString } from '../utils/dates.ts';
import {
  discoverPodcastEpisodes,
  discoverYouTubeResources,
  recordResourcesAndHistory,
} from '../services/discovery.ts';

const router = Router();
router.use(attachWorkspaceUser);

const discoveryLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 12, label: 'Resource Discovery' });

router.get('/resources', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const resources = await db
    .prepare('SELECT * FROM resources WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(userId);
  const history = await db
    .prepare('SELECT * FROM resource_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(userId);
  res.json({ resources, history });
});

router.post('/discover', discoveryLimit, async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    category: z
      .enum([
        'AI',
        'Generative AI',
        'Agentic AI',
        'Machine Learning',
        'Software engineering',
        'Programming',
        'Technology',
        'Startups',
        'Career development',
        'Computer Science',
      ])
      .optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid discovery category' });
    return;
  }

  const db = getDb();
  const userId = req.user!.id;
  const settings = await db.prepare('SELECT timezone FROM user_settings WHERE user_id = ?').get(userId) as {
    timezone: string;
  };
  const localDate = getLocalDateString(settings?.timezone || 'Asia/Kolkata');
  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  const activeTasks = await db
    .prepare(`
      SELECT DISTINCT dt.track_id, dt.topic_id, COALESCE(st.name, dt.title) AS name
      FROM daily_tasks dt
      LEFT JOIN syllabus_topics st ON st.id = dt.topic_id
      WHERE dt.user_id = ? AND dt.task_date = ?
      LIMIT 4
    `)
    .all(userId, localDate) as Array<{ track_id: string; topic_id: string | null; name: string }>;

  const topics =
    activeTasks.length > 0
      ? activeTasks.map((t) => ({ id: t.topic_id, name: t.name, trackId: t.track_id }))
      : [
          { id: null, name: 'Python & Machine Learning', trackId: 'ai' },
          { id: null, name: 'Java DSA Trees & Graphs', trackId: 'java' },
          { id: null, name: 'React & Full-Stack APIs', trackId: 'web' },
        ];

  const [yt, pods] = await Promise.all([
    discoverYouTubeResources(db, {
      userId,
      topics,
      cycleId: activeCycle?.id || null,
      localDate,
    }),
    discoverPodcastEpisodes(db, {
      userId,
      category: parsed.data.category,
      activeTopicNames: topics.map((t) => t.name),
    }),
  ]);

  const combined = [...yt.items, ...pods.items];
  await recordResourcesAndHistory(db, {
    userId,
    cycleId: activeCycle?.id || null,
    localDate,
    items: combined,
  });

  res.json({
    youtube: yt.items,
    youtubeMode: yt.mode,
    podcasts: pods.items,
    liveVerifiedPodcasts: pods.liveVerifiedCount,
    feedErrors: pods.errors,
  });
});

router.post('/history/:id/open', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  await db.prepare(`
    UPDATE resource_history SET opened_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

export default router;
