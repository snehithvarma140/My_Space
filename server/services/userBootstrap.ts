import crypto from 'node:crypto';
import type { Database } from '../db/connection.ts';
import { DEFAULT_HABITS, DEFAULT_PROJECTS } from '../db/syllabusSeed.ts';

export async function bootstrapNewUser(
  db: Database,
  params: {
    userId: string;
    email: string;
    passwordHash: string;
    fullName: string;
    timezone?: string;
  },
): Promise<void> {
  const tz = params.timezone || 'Asia/Kolkata';

  await db.prepare(`
    INSERT INTO profiles (id, email, password_hash, full_name)
    VALUES (?, ?, ?, ?)
  `).run(params.userId, params.email, params.passwordHash, params.fullName);

  await db.prepare(`
    INSERT INTO user_settings (user_id, timezone)
    VALUES (?, ?)
  `).run(params.userId, tz);

  await db.prepare(`
    INSERT INTO user_secrets (user_id)
    VALUES (?)
  `).run(params.userId);

  const insertHabit = db.prepare(`
    INSERT INTO habits (id, user_id, name, category, is_default, is_active, sort_order)
    VALUES (?, ?, ?, ?, 1, 1, ?)
  `);
  for (const [idx, h] of DEFAULT_HABITS.entries()) {
    await insertHabit.run(crypto.randomUUID(), params.userId, h.name, h.category, idx + 1);
  }

  const insertProject = db.prepare(`
    INSERT INTO projects (id, user_id, track_id, title, description, status, tech_stack, progress_pct)
    VALUES (?, ?, ?, ?, ?, 'planned', ?, 0)
  `);
  for (const p of DEFAULT_PROJECTS) {
    await insertProject.run(
      crypto.randomUUID(),
      params.userId,
      p.trackId,
      p.title,
      p.description,
      JSON.stringify(p.techStack),
    );
  }

  await db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, kind)
    VALUES (?, ?, ?, ?, 'info')
  `).run(
    crypto.randomUUID(),
    params.userId,
    'Welcome to SkillForge',
    'Click START THIS DAY on your Dashboard to initialize Cycle #1, generate your first AI daily plan, and unlock live tracking.',
  );
}
