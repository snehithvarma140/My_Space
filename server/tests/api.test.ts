import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../index.ts';
import { closeDb } from '../db/connection.ts';

process.env.SQLITE_DB_PATH = ':memory:';
process.env.SESSION_SECRET = 'test-session-secret-for-skillforge-suite-32chars';

let server: http.Server;
let baseUrl: string;
let cookieHeader = '';
const initialNodeEnv = process.env.NODE_ENV;

test.before(async () => {
  process.env.NODE_ENV = 'production';
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDb();
  if (initialNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = initialNodeEnv;
});

test('requires a strong session secret in production', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSessionSecret = process.env.SESSION_SECRET;
  process.env.NODE_ENV = 'production';
  delete process.env.SESSION_SECRET;

  try {
    assert.throws(() => createApp(), /SESSION_SECRET/);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previousSessionSecret;
  }
});

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      ...(init.headers || {}),
    },
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    if (path === '/api/auth/logout') cookieHeader = '';
    else cookieHeader = setCookie.split(';')[0];
  }
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

test('rejects unauthenticated requests to protected endpoints', async () => {
  const res = await api('/api/cycles/current');
  assert.equal(res.status, 401);
});

test('registers user, bootstraps habits & projects, and logs in', async () => {
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'learner@skillforge.dev',
      password: 'StrongPassword123!',
      fullName: 'Test Learner',
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.email, 'learner@skillforge.dev');
  assert.match(reg.headers.get('set-cookie') || '', /HttpOnly/i);
  assert.match(reg.headers.get('set-cookie') || '', /SameSite=Lax/i);
  assert.match(reg.headers.get('set-cookie') || '', /Secure/i);
  assert.equal((await api('/api/settings')).status, 200);

  // Verify duplicate registration is rejected
  const dup = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'learner@skillforge.dev',
      password: 'StrongPassword123!',
      fullName: 'Dup',
    }),
  });
  assert.equal(dup.status, 409);

  const logout = await api('/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  assert.equal((await api('/api/settings')).status, 401);

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'LEARNER@SKILLFORGE.DEV',
      password: 'StrongPassword123!',
    }),
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.email, 'learner@skillforge.dev');
  assert.match(login.headers.get('set-cookie') || '', /HttpOnly/i);
  assert.equal((await api('/api/settings')).status, 200);
});

test('seeds complete 4-track syllabus without aptitude section', async () => {
  const res = await api('/api/syllabus');
  assert.equal(res.status, 200);
  const trackIds = new Set(res.body.tracks.map((t: { id: string }) => t.id));
  assert.deepEqual([...trackIds].sort(), ['ai', 'java', 'other', 'web']);
  assert.ok(res.body.topics.length > 350, `Expected full syllabus (>350 topics), got ${res.body.topics.length}`);
  const hasAptitude = res.body.topics.some((t: { module_name: string }) =>
    t.module_name.toLowerCase().includes('aptitude'),
  );
  assert.equal(hasAptitude, false);
});

test('Start This Day creates Cycle #1, prevents duplicate start, and persists tasks', async () => {
  const startRes = await api('/api/cycles/start', { method: 'POST' });
  assert.equal(startRes.status, 201);
  assert.equal(startRes.body.activeCycle.cycle_number, 1);
  assert.equal(startRes.body.dayNumber, 1);
  assert.ok(startRes.body.todayTasks.length >= 4);

  // Normal Start cannot restart an active journey
  const secondStart = await api('/api/cycles/start', { method: 'POST' });
  assert.equal(secondStart.status, 409);

  // Complete first task and verify analytics updates
  const firstTask = startRes.body.todayTasks[0];
  const compRes = await api(`/api/tasks/${firstTask.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'completed', actualMinutes: 40 }),
  });
  assert.equal(compRes.status, 200);
  assert.equal(compRes.body.task.status, 'completed');

  const analyticsRes = await api('/api/analytics?range=30d');
  assert.equal(analyticsRes.status, 200);
  assert.ok(analyticsRes.body.todayStudyMinutes >= 40);
  assert.equal(analyticsRes.body.streakDays, 1);
});

test('tracks water, custom habits, exercises, DSA problems, Notes + AI, and Tutor', async () => {
  // Water
  const wRes = await api('/api/health/water', {
    method: 'POST',
    body: JSON.stringify({ delta: 2 }),
  });
  assert.equal(wRes.status, 200);
  assert.equal(wRes.body.water.glasses, 2);

  // Custom habit
  const hRes = await api('/api/health/habits', {
    method: 'POST',
    body: JSON.stringify({ name: 'Read tech docs 20m' }),
  });
  assert.equal(hRes.status, 201);

  // Exercise
  const exRes = await api('/api/health/exercises', {
    method: 'POST',
    body: JSON.stringify({ name: 'Morning Run', exerciseType: 'Cardio', durationMinutes: 35 }),
  });
  assert.equal(exRes.status, 201);

  // DSA problem
  const dsaRes = await api('/api/dsa', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Binary Tree Level Order Traversal',
      url: 'https://leetcode.com/problems/binary-tree-level-order-traversal/',
      platform: 'LeetCode',
      topic: 'Trees',
      difficulty: 'medium',
      status: 'solved',
      timeTakenMinutes: 25,
    }),
  });
  assert.equal(dsaRes.status, 201);

  // Notes + AI Note tool
  const noteRes = await api('/api/notes', {
    method: 'POST',
    body: JSON.stringify({
      title: 'BFS vs DFS',
      content: '- BFS uses a Queue for shortest path in unweighted graphs.\n- DFS uses recursion or a Stack.',
      category: 'DSA',
      tags: ['graphs'],
    }),
  });
  assert.equal(noteRes.status, 201);

  const noteAi = await api(`/api/notes/${noteRes.body.note.id}/ai`, {
    method: 'POST',
    body: JSON.stringify({ action: 'flashcards' }),
  });
  assert.equal(noteAi.status, 200);
  assert.ok(noteAi.body.result.includes('Flashcards'));

  // AI Tutor
  const tutorRes = await api('/api/ai/tutor', {
    method: 'POST',
    body: JSON.stringify({ mode: 'debug', prompt: 'Explain NullPointerException in Java LinkedList.' }),
  });
  assert.equal(tutorRes.status, 200);
  assert.ok(tutorRes.body.reply.length > 20);
});

test('Settings keeps secrets hidden and Restart Journey archives previous cycle', async () => {
  // Restart Journey archives Cycle #1 and creates Cycle #2
  const restart = await api('/api/cycles/restart', {
    method: 'POST',
    body: JSON.stringify({ confirm: true, reason: 'Testing cycle archive' }),
  });
  assert.equal(restart.status, 201);
  assert.equal(restart.body.cycleNumber, 2);

  const cur = await api('/api/cycles/current');
  assert.equal(cur.status, 200);
  assert.equal(cur.body.activeCycle.cycle_number, 2);
  assert.equal(cur.body.archivedCycles.length, 1);
  assert.equal(cur.body.archivedCycles[0].cycle_number, 1);

  const saveSet = await api('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({
      geminiApiKey: 'secret-test-key-never-return',
      dailyStudyMinutes: 300,
    }),
  });
  assert.equal(saveSet.status, 200);

  const getSet = await api('/api/settings');
  assert.equal(getSet.status, 200);
  assert.equal(getSet.body.keyStatus.geminiConfigured, true);
  assert.equal(JSON.stringify(getSet.body).includes('secret-test-key-never-return'), false);
});
