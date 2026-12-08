import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db/connection.ts';
import { initSchema } from './db/schema.ts';
import { seedTracksAndSyllabus } from './db/syllabusSeed.ts';

import authRoutes from './routes/auth.ts';
import cyclesRoutes from './routes/cycles.ts';
import syllabusRoutes from './routes/syllabus.ts';
import tasksRoutes from './routes/tasks.ts';
import healthRoutes from './routes/health.ts';
import notesRoutes from './routes/notes.ts';
import dsaRoutes from './routes/dsa.ts';
import projectsRoutes from './routes/projects.ts';
import revisionsRoutes from './routes/revisions.ts';
import analyticsRoutes from './routes/analytics.ts';
import aiRoutes from './routes/ai.ts';
import discoveryRoutes from './routes/discovery.ts';
import settingsRoutes from './routes/settings.ts';

export function createApp() {
  const sessionSecret = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production' && (!sessionSecret || sessionSecret.length < 32)) {
    throw new Error('Production requires SESSION_SECRET to contain at least 32 characters.');
  }

  const db = getDb();
  initSchema(db);
  seedTracksAndSyllabus(db);

  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health-check', (_req, res) => {
    res.json({ ok: true, service: 'SkillForge API' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/cycles', cyclesRoutes);
  app.use('/api/syllabus', syllabusRoutes);
  app.use('/api/tasks', tasksRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/api/notes', notesRoutes);
  app.use('/api/dsa', dsaRoutes);
  app.use('/api/projects', projectsRoutes);
  app.use('/api/revisions', revisionsRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/discovery', discoveryRoutes);
  app.use('/api/settings', settingsRoutes);

  // Serve built frontend in production when dist/ exists
  const distPath = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Safe error handler (never leaks stack traces or secrets)
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[SkillForge Error]', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

// Start server when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith('index.ts');
if (isMain) {
  const app = createApp();
  const port = Number(process.env.PORT || 4000);
  app.listen(port, () => {
    console.log(`SkillForge API listening on http://localhost:${port}`);
  });
}
