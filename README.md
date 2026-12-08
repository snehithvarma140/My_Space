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

The server serves the built frontend from `dist/` when that directory exists. Configure a persistent writable disk for the SQLite database (`SQLITE_DB_PATH`) on hosting platforms; ephemeral filesystems will lose user data when the instance restarts. Set `NODE_ENV=production` and a strong `SESSION_SECRET` in the hosting environment. The Render Blueprint below configures these production requirements.

## Deploy on Render

This repository includes a Render Blueprint in `render.yaml`. It creates a single Node web service in Singapore, builds the frontend, serves the API and frontend from the same origin, generates a persistent session secret, and mounts a 1 GB persistent disk for SQLite. A paid web service is required for persistent disks; do not switch this to a free instance or remove the disk, or user accounts and data will not persist.

1. Sign in to Render and open the [New Blueprint](https://dashboard.render.com/blueprint/new?repo=https://github.com/snehithvarma140/My_Space) page.
2. Connect `snehithvarma140/My_Space`, review the `skillforge` service and its paid plan, and apply the Blueprint.
3. Wait until the service is **Live**, then open its `onrender.com` URL and create an account. No demo credentials are configured.
4. Keep Render's generated `SESSION_SECRET` unchanged between deploys. The app uses same-origin, HTTP-only, secure session cookies; the Render service serves both frontend and API on the same HTTPS domain.
5. To enable hosted backups or recovery, use Render's persistent-disk snapshots. For external AI integrations, add provider keys in Settings or as Render environment variables.

After deployment, the service health check is available at `/api/health-check`. The hosting account must authorize GitHub access and accept Render's current service and disk charges before the public URL can be created.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
