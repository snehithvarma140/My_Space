import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';

const router = Router();
router.use(attachWorkspaceUser);

const problemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  url: z.string().max(500).default(''),
  platform: z.string().trim().min(1).max(60).default('LeetCode'),
  topic: z.string().trim().min(1).max(100),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  attemptCount: z.number().int().min(0).max(999).default(1),
  status: z.enum(['todo', 'attempted', 'solved', 'revisit']).default('todo'),
  timeTakenMinutes: z.number().int().min(0).max(600).default(0),
  notes: z.string().max(5000).default(''),
  revisionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

router.get('/', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const problems = await db
    .prepare('SELECT * FROM coding_problems WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC')
    .all(req.user!.id);
  res.json({ problems });
});

router.post('/', async (req: WorkspaceRequest, res) => {
  const parsed = problemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coding problem payload', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(req.user!.id) as { id: string } | undefined;

  const id = crypto.randomUUID();
  const solvedAt = parsed.data.status === 'solved' ? new Date().toISOString() : null;
  await db.prepare(`
    INSERT INTO coding_problems (
      id, user_id, cycle_id, title, url, platform, topic, difficulty,
      attempt_count, status, time_taken_minutes, notes, revision_date, solved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.id,
    activeCycle?.id || null,
    parsed.data.title,
    parsed.data.url,
    parsed.data.platform,
    parsed.data.topic,
    parsed.data.difficulty,
    parsed.data.attemptCount,
    parsed.data.status,
    parsed.data.timeTakenMinutes,
    parsed.data.notes,
    parsed.data.revisionDate || null,
    solvedAt,
  );
  const problem = await db.prepare('SELECT * FROM coding_problems WHERE id = ?').get(id);
  res.status(201).json({ problem });
});

router.patch('/:id', async (req: WorkspaceRequest, res) => {
  const parsed = problemSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid problem update' });
    return;
  }
  const db = getDb();
  const userId = req.user!.id;
  const problemId = String(req.params.id);
  const existing = await db
    .prepare('SELECT * FROM coding_problems WHERE id = ? AND user_id = ?')
    .get(problemId, userId) as
    | {
        title: string;
        url: string;
        platform: string;
        topic: string;
        difficulty: string;
        attempt_count: number;
        status: string;
        time_taken_minutes: number;
        notes: string;
        revision_date: string | null;
        solved_at: string | null;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Problem not found' });
    return;
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const solvedAt =
    nextStatus === 'solved' ? existing.solved_at || new Date().toISOString() : null;

  await db.prepare(`
    UPDATE coding_problems SET
      title = ?, url = ?, platform = ?, topic = ?, difficulty = ?,
      attempt_count = ?, status = ?, time_taken_minutes = ?, notes = ?,
      revision_date = ?, solved_at = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    parsed.data.title ?? existing.title,
    parsed.data.url ?? existing.url,
    parsed.data.platform ?? existing.platform,
    parsed.data.topic ?? existing.topic,
    parsed.data.difficulty ?? existing.difficulty,
    parsed.data.attemptCount ?? existing.attempt_count,
    nextStatus,
    parsed.data.timeTakenMinutes ?? existing.time_taken_minutes,
    parsed.data.notes ?? existing.notes,
    parsed.data.revisionDate !== undefined ? parsed.data.revisionDate : existing.revision_date,
    solvedAt,
    problemId,
    userId,
  );

  const updated = await db.prepare('SELECT * FROM coding_problems WHERE id = ?').get(problemId);
  res.json({ problem: updated });
});

router.delete('/:id', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM coding_problems WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

router.post('/starter-sheet', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const existingCount = await db
    .prepare('SELECT COUNT(*) AS cnt FROM coding_problems WHERE user_id = ?')
    .get(userId) as { cnt: number };

  if (existingCount.cnt > 0) {
    res.json({ added: 0, message: 'Starter problems already present or custom problems exist.' });
    return;
  }

  const activeCycle = await db
    .prepare("SELECT id FROM learning_cycles WHERE user_id = ? AND status = 'active' LIMIT 1")
    .get(userId) as { id: string } | undefined;

  const starter = [
    { title: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/', platform: 'LeetCode', topic: 'Arrays & Hashing', difficulty: 'easy' },
    { title: 'Best Time to Buy and Sell Stock', url: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/', platform: 'LeetCode', topic: 'Sliding Window', difficulty: 'easy' },
    { title: 'Valid Parentheses', url: 'https://leetcode.com/problems/valid-parentheses/', platform: 'LeetCode', topic: 'Stacks', difficulty: 'easy' },
    { title: 'Binary Search', url: 'https://leetcode.com/problems/binary-search/', platform: 'LeetCode', topic: 'Binary search', difficulty: 'easy' },
    { title: '3Sum', url: 'https://leetcode.com/problems/3sum/', platform: 'LeetCode', topic: 'Two pointers', difficulty: 'medium' },
    { title: 'Longest Substring Without Repeating Characters', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', platform: 'LeetCode', topic: 'Sliding window', difficulty: 'medium' },
    { title: 'Merge Intervals', url: 'https://leetcode.com/problems/merge-intervals/', platform: 'LeetCode', topic: 'Sorting', difficulty: 'medium' },
    { title: 'Binary Tree Level Order Traversal', url: 'https://leetcode.com/problems/binary-tree-level-order-traversal/', platform: 'LeetCode', topic: 'Trees', difficulty: 'medium' },
    { title: 'Number of Islands', url: 'https://leetcode.com/problems/number-of-islands/', platform: 'LeetCode', topic: 'Graphs', difficulty: 'medium' },
    { title: 'Coin Change', url: 'https://leetcode.com/problems/coin-change/', platform: 'LeetCode', topic: 'Dynamic programming', difficulty: 'medium' },
    { title: 'Course Schedule', url: 'https://leetcode.com/problems/course-schedule/', platform: 'LeetCode', topic: 'Topological sort', difficulty: 'medium' },
    { title: 'Median of Two Sorted Arrays', url: 'https://leetcode.com/problems/median-of-two-sorted-arrays/', platform: 'LeetCode', topic: 'Binary search', difficulty: 'hard' },
  ];

  await db.transaction(async (transaction) => {
    const stmt = transaction.prepare(`
      INSERT INTO coding_problems (id, user_id, cycle_id, title, url, platform, topic, difficulty, attempt_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'todo')
    `);
    for (const p of starter) {
      await stmt.run(crypto.randomUUID(), userId, activeCycle?.id || null, p.title, p.url, p.platform, p.topic, p.difficulty);
    }
  });

  res.status(201).json({ added: starter.length });
});

export default router;
