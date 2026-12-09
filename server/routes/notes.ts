import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { runNoteAiTool } from '../services/ai/tutor.ts';

const router = Router();
router.use(attachWorkspaceUser);

const aiLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 15, label: 'AI Note Tools' });

router.get('/', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const userId = req.user!.id;
  const rows = await db
    .prepare(`
      SELECT n.*, st.name AS topic_name
      FROM notes n
      LEFT JOIN syllabus_topics st ON st.id = n.topic_id
      WHERE n.user_id = ?
      ORDER BY n.is_pinned DESC, n.updated_at DESC
    `)
    .all(userId) as Array<Record<string, unknown>>;

  const notes = rows.map((n) => ({
    ...n,
    tags: JSON.parse(String(n.tags || '[]')),
    is_pinned: Boolean(n.is_pinned),
    is_favorite: Boolean(n.is_favorite),
    is_archived: Boolean(n.is_archived),
  }));
  res.json({ notes });
});

const noteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(100000).default(''),
  category: z.string().trim().min(1).max(60).default('General'),
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  trackId: z.enum(['ai', 'java', 'web', 'other']).nullable().optional(),
  topicId: z.string().nullable().optional(),
  isPinned: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

router.post('/', async (req: WorkspaceRequest, res) => {
  const parsed = noteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note payload', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO notes (
      id, user_id, title, content, category, tags, track_id, topic_id,
      is_pinned, is_favorite, is_archived
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.id,
    parsed.data.title,
    parsed.data.content,
    parsed.data.category,
    JSON.stringify(parsed.data.tags),
    parsed.data.trackId || null,
    parsed.data.topicId || null,
    parsed.data.isPinned ? 1 : 0,
    parsed.data.isFavorite ? 1 : 0,
    parsed.data.isArchived ? 1 : 0,
  );
  const created = await db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({
    note: {
      ...created,
      tags: JSON.parse(String(created.tags || '[]')),
      is_pinned: Boolean(created.is_pinned),
      is_favorite: Boolean(created.is_favorite),
      is_archived: Boolean(created.is_archived),
    },
  });
});

router.patch('/:id', async (req: WorkspaceRequest, res) => {
  const parsed = noteSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note update' });
    return;
  }
  const db = getDb();
  const userId = req.user!.id;
  const noteId = String(req.params.id);
  const existing = await db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(noteId, userId) as
    | {
        title: string;
        content: string;
        category: string;
        tags: string;
        track_id: string | null;
        topic_id: string | null;
        is_pinned: number;
        is_favorite: number;
        is_archived: number;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }

  await db.prepare(`
    UPDATE notes SET
      title = ?, content = ?, category = ?, tags = ?, track_id = ?, topic_id = ?,
      is_pinned = ?, is_favorite = ?, is_archived = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    parsed.data.title ?? existing.title,
    parsed.data.content ?? existing.content,
    parsed.data.category ?? existing.category,
    parsed.data.tags !== undefined ? JSON.stringify(parsed.data.tags) : existing.tags,
    parsed.data.trackId !== undefined ? parsed.data.trackId : existing.track_id,
    parsed.data.topicId !== undefined ? parsed.data.topicId : existing.topic_id,
    parsed.data.isPinned !== undefined ? (parsed.data.isPinned ? 1 : 0) : existing.is_pinned,
    parsed.data.isFavorite !== undefined ? (parsed.data.isFavorite ? 1 : 0) : existing.is_favorite,
    parsed.data.isArchived !== undefined ? (parsed.data.isArchived ? 1 : 0) : existing.is_archived,
    noteId,
    userId,
  );

  const updated = await db.prepare('SELECT * FROM notes WHERE id = ?').get(noteId) as Record<string, unknown>;
  res.json({
    note: {
      ...updated,
      tags: JSON.parse(String(updated.tags || '[]')),
      is_pinned: Boolean(updated.is_pinned),
      is_favorite: Boolean(updated.is_favorite),
      is_archived: Boolean(updated.is_archived),
    },
  });
});

router.delete('/:id', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  await db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

router.post('/:id/ai', aiLimit, async (req: WorkspaceRequest, res) => {
  const schema = z.object({
    action: z.enum(['summarize', 'simplify', 'flashcards', 'quiz', 'key_concepts', 'revision_notes']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI note action' });
    return;
  }

  const db = getDb();
  const note = await db
    .prepare('SELECT title, content FROM notes WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), req.user!.id) as { title: string; content: string } | undefined;

  if (!note) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }

  try {
    const out = await runNoteAiTool(db, {
      userId: req.user!.id,
      action: parsed.data.action,
      title: note.title,
      content: note.content,
    });
    res.json(out);
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

export default router;
