# SkillForge — Personal Learning OS

SkillForge is a React, TypeScript, Vite, and Express learning tracker. It includes a dashboard, learning tracks, daily plans, analytics, habits, notes, an AI tutor, and resource discovery.

## Important: shared public workspace

The login page and account system have been removed. Every visitor uses the same workspace and can view or change its data. Do not deploy this version publicly if the learning data or configured AI keys must remain private. Use Vercel Deployment Protection or another access-control layer if the site should only be available to you.

## Deploy to Vercel

1. Create a Supabase project.
2. In Supabase, open **Project Settings → Database → Connection string** and copy a PostgreSQL connection URI. Use the pooler connection URI for serverless deployments, and keep it private.
3. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql).
4. Import this repository into Vercel. Vercel uses [`vercel.json`](./vercel.json) to build the Vite frontend and route `/api/*` to the Express serverless function in [`api/[...path].ts`](./api/[...path].ts).
5. Add these Vercel environment variables for Production, Preview, and Development:
   - `SUPABASE_DB_URL` — the Supabase PostgreSQL connection URI.
   - `APP_SECRET` — a random secret of at least 32 characters, used to encrypt provider keys saved in Settings. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
6. Deploy. The API initializes the schema and default learning workspace on its first request.

Never put the database connection URI, `APP_SECRET`, or provider API keys in frontend code or public Vite variables. This backend connects directly to PostgreSQL; it does not expose a Supabase anon or service-role key to the browser.

## Run locally

Requirements: Node.js 22.13 or newer and npm.

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend runs at `http://localhost:5173`, with API requests proxied to `http://localhost:4000`. Without `SUPABASE_DB_URL`, local development uses SQLite at `data/skillforge.db`.

## Optional integrations

The app works without external API keys. Add these to `.env` for local development or to Vercel's server-side environment variables:

- `GEMINI_API_KEY` — Gemini AI
- `OPENAI_API_KEY` — OpenAI
- `YOUTUBE_API_KEY` — YouTube Data API v3

Provider keys may also be entered in Settings. Since the workspace is shared and has no login, anyone who can access the deployed site can use and change those settings.

## Validate locally

```bash
npm run typecheck
npm test
npm run build
```
