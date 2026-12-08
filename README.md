# SkillForge — Personal Learning OS

SkillForge is a full-stack learning tracker built with React, TypeScript, Vite, Express, and SQLite. It includes a dashboard, learning tracks, daily tasks and plans, analytics, habit tracking, notes, an AI tutor, and resource discovery.

## Requirements

- Node.js 22.13 or newer (the server uses the built-in `node:sqlite` module)
- npm

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell, copy the environment file with:

```powershell
Copy-Item .env.example .env
```

Set `SESSION_SECRET` in `.env` to a unique random value before using the app beyond local development. For example, generate one with:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

The Vite frontend is available at `http://localhost:5173` and the API at `http://localhost:4000`. The SQLite database is created at `data/skillforge.db` by default; this local data directory is intentionally excluded from Git.

## Optional integrations

The app runs without external API keys. Add these to `.env`, or configure supported provider keys through the app's Settings:

- `GEMINI_API_KEY` — Gemini AI
- `OPENAI_API_KEY` — OpenAI
- `YOUTUBE_API_KEY` — YouTube Data API v3

Never commit `.env` or paste secret keys into frontend code. `.env.example` contains placeholders only. `supabase/schema.sql` provides a PostgreSQL schema reference; the running server currently uses SQLite.

## Production build

```bash
npm ci
npm run typecheck
npm test
npm run build
npm start
```

The server serves the built frontend from `dist/` when that directory exists. Configure a persistent writable disk for the SQLite database (`SQLITE_DB_PATH`) on hosting platforms; ephemeral filesystems will lose user data when the instance restarts. Set `NODE_ENV=production` and a strong `SESSION_SECRET` in the hosting environment. No hosting provider or automated deployment is configured by this repository.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
