import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_HABITS, DEFAULT_PROJECTS } from '../db/syllabusSeed.ts';

export function bootstrapNewUser(
  db: DatabaseSync,
  params: {
    userId: string;
    email: string;
    passwordHash: string;
    fullName: string;
    timezone?: string;
  },
): void {
  const tz = params.timezone || 'Asia/Kolkata';

  db.prepare(`
    INSERT INTO profiles (id, email, password_hash, full_name)
    VALUES (?, ?, ?, ?)
  `).run(params.userId, params.email, params.passwordHash, params.fullName);

  db.prepare(`
    INSERT INTO user_settings (user_id, timezone)
    VALUES (?, ?)
  `).run(params.userId, tz);

  db.prepare(`
    INSERT INTO user_secrets (user_id)
    VALUES (?)
  `).run(params.userId);

  const insertHabit = db.prepare(`
    INSERT INTO habits (id, user_id, name, category, is_default, is_active, sort_order)
    VALUES (?, ?, ?, ?, 1, 1, ?)
  `);
  DEFAULT_HABITS.forEach((h, idx) => {
    insertHabit.run(crypto.randomUUID(), params.userId, h.name, h.category, idx + 1);
  });

  const insertProject = db.prepare(`
    INSERT INTO projects (id, user_id, track_id, title, description, status, tech_stack, progress_pct)
    VALUES (?, ?, ?, ?, ?, 'planned', ?, 0)
  `);
  DEFAULT_PROJECTS.forEach((p) => {
    insertProject.run(
      crypto.randomUUID(),
      params.userId,
      p.trackId,
      p.title,
      p.description,
      JSON.stringify(p.techStack),
    );
  });

  db.prepare(`
    INSERT INTO notifications (id, user_id, title, message, kind)
    VALUES (?, ?, ?, ?, 'info')
  `).run(
    crypto.randomUUID(),
    params.userId,
    'Welcome to SkillForge',
    'Click START THIS DAY on your Dashboard to initialize Cycle #1, generate your first AI daily plan, and unlock live tracking.',
  );
}
