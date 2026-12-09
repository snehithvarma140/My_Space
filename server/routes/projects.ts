import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/connection.ts';
import { attachWorkspaceUser, type WorkspaceRequest } from '../middleware/workspace.ts';

const router = Router();
router.use(attachWorkspaceUser);

router.get('/', async (req: WorkspaceRequest, res) => {
  const db = getDb();
  const trackId = req.query.trackId as string | undefined;
  const rows = trackId
    ? await db
        .prepare('SELECT * FROM projects WHERE user_id = ? AND track_id = ? ORDER BY created_at ASC')
        .all(req.user!.id, trackId)
    : await db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY track_id ASC, created_at ASC').all(req.user!.id);

  const projects = (rows as Array<Record<string, unknown>>).map((p) => ({
    ...p,
    tech_stack: JSON.parse(String(p.tech_stack || '[]')),
  }));
  res.json({ projects });
});

const projectSchema = z.object({
  trackId: z.enum(['ai', 'java', 'web', 'other']),
  title: z.string().trim().min(2).max(160),
  description: z.string().max(1000).default(''),
  status: z.enum(['planned', 'in_progress', 'completed']).default('planned'),
  repoUrl: z.string().max(500).default(''),
  liveUrl: z.string().max(500).default(''),
  techStack: z.array(z.string().max(40)).max(15).default([]),
  progressPct: z.number().int().min(0).max(100).default(0),
});

router.post('/', async (req: WorkspaceRequest, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid project payload' });
    return;
  }
  const db = getDb();
  const id = crypto.randomUUID();
  const completedAt = parsed.data.status === 'completed' ? new Date().toISOString() : null;
  await db.prepare(`
    INSERT INTO projects (id, user_id, track_id, title, description, status, repo_url, live_url, tech_stack, progress_pct, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.id,
    parsed.data.trackId,
    parsed.data.title,
    parsed.data.description,
    parsed.data.status,
    parsed.data.repoUrl,
    parsed.data.liveUrl,
    JSON.stringify(parsed.data.techStack),
    parsed.data.status === 'completed' ? 100 : parsed.data.progressPct,
    completedAt,
  );
  const created = await db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ project: { ...created, tech_stack: JSON.parse(String(created.tech_stack || '[]')) } });
});

router.patch('/:id', async (req: WorkspaceRequest, res) => {
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid project update' });
    return;
  }
  const db = getDb();
  const userId = req.user!.id;
  const projectId = String(req.params.id);
  const existing = await db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(projectId, userId) as
    | {
        title: string;
        description: string;
        status: string;
        repo_url: string;
        live_url: string;
        tech_stack: string;
        progress_pct: number;
        completed_at: string | null;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const nextPct =
    nextStatus === 'completed'
      ? 100
      : parsed.data.progressPct !== undefined
        ? parsed.data.progressPct
        : existing.progress_pct;
  const completedAt = nextStatus === 'completed' ? existing.completed_at || new Date().toISOString() : null;

  await db.prepare(`
    UPDATE projects SET
      title = ?, description = ?, status = ?, repo_url = ?, live_url = ?,
      tech_stack = ?, progress_pct = ?, completed_at = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    parsed.data.title ?? existing.title,
    parsed.data.description ?? existing.description,
    nextStatus,
    parsed.data.repoUrl ?? existing.repo_url,
    parsed.data.liveUrl ?? existing.live_url,
    parsed.data.techStack !== undefined ? JSON.stringify(parsed.data.techStack) : existing.tech_stack,
    nextPct,
    completedAt,
    projectId,
    userId,
  );
  const updated = await db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown>;
  res.json({ project: { ...updated, tech_stack: JSON.parse(String(updated.tech_stack || '[]')) } });
});

export default router;
