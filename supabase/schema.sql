-- SkillForge — Complete Supabase / PostgreSQL Schema
-- Includes all 22 required tables, foreign keys, indexes, and Row Level Security (RLS) policies.

create extension if not exists "pgcrypto";

-- 1. profiles (linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default 'Learner',
  avatar_url text,
  target_role text not null default 'AI & Full-Stack Software Engineer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. learning_cycles
create table if not exists public.learning_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_number integer not null default 1,
  title text not null default 'Learning Cycle',
  status text not null check (status in ('active', 'archived')) default 'active',
  start_date date not null,
  started_at timestamptz not null default now(),
  archived_at timestamptz,
  archive_reason text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);
create index if not exists idx_learning_cycles_user on public.learning_cycles(user_id, status);

-- 3. learning_tracks
create table if not exists public.learning_tracks (
  id text primary key, -- 'ai', 'java', 'web', 'other'
  name text not null,
  slug text unique not null,
  description text not null,
  default_allocation_pct integer not null,
  sort_order integer not null
);

-- 4. syllabus_topics
create table if not exists public.syllabus_topics (
  id text primary key,
  track_id text not null references public.learning_tracks(id) on delete cascade,
  module_name text not null,
  module_order integer not null,
  name text not null,
  description text not null,
  prerequisites text[] not null default '{}',
  learning_objectives text[] not null default '{}',
  subtopics text[] not null default '{}',
  resources jsonb not null default '[]'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  projects jsonb not null default '[]'::jsonb,
  estimated_minutes integer not null default 45,
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')) default 'beginner',
  sort_order integer not null
);
create index if not exists idx_syllabus_topics_track on public.syllabus_topics(track_id, module_order, sort_order);

-- 5. topic_progress
create table if not exists public.topic_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  topic_id text not null references public.syllabus_topics(id) on delete cascade,
  status text not null check (status in ('not_started', 'learning', 'practicing', 'completed', 'needs_revision')) default 'not_started',
  time_spent_minutes integer not null default 0,
  confidence integer not null check (confidence between 1 and 5) default 1,
  notes text not null default '',
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(user_id, cycle_id, topic_id)
);
create index if not exists idx_topic_progress_cycle on public.topic_progress(user_id, cycle_id);

-- 6. daily_plans
create table if not exists public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  plan_date date not null,
  day_number integer not null,
  version integer not null default 1,
  is_primary boolean not null default true,
  status text not null check (status in ('proposed', 'accepted', 'rejected', 'superseded')) default 'accepted',
  main_goal text not null,
  total_study_minutes integer not null default 0,
  distribution jsonb not null default '{"ai":30,"java":40,"web":20,"other":10}'::jsonb,
  ai_rationale text,
  end_of_day_assessment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_daily_plans_lookup on public.daily_plans(user_id, cycle_id, plan_date, is_primary);

-- 7. daily_tasks
create table if not exists public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  daily_plan_id uuid not null references public.daily_plans(id) on delete cascade,
  track_id text not null references public.learning_tracks(id),
  topic_id text references public.syllabus_topics(id),
  task_date date not null,
  title text not null,
  description text not null,
  subtopic text,
  task_type text not null check (task_type in ('learn', 'practice', 'revision', 'project')) default 'learn',
  expected_minutes integer not null default 45,
  actual_minutes integer not null default 0,
  priority text not null check (priority in ('low', 'medium', 'high', 'critical')) default 'medium',
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')) default 'medium',
  resource_title text,
  resource_url text,
  status text not null check (status in ('not_started', 'in_progress', 'completed', 'missed')) default 'not_started',
  notes text not null default '',
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_daily_tasks_date on public.daily_tasks(user_id, cycle_id, task_date);

-- 8. task_history
create table if not exists public.task_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  task_id uuid references public.daily_tasks(id) on delete set null,
  previous_status text,
  new_status text not null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 9. study_sessions
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  track_id text references public.learning_tracks(id),
  topic_id text references public.syllabus_topics(id),
  task_id uuid references public.daily_tasks(id) on delete set null,
  session_date date not null,
  duration_minutes integer not null,
  notes text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_study_sessions_date on public.study_sessions(user_id, cycle_id, session_date);

-- 10. coding_problems
create table if not exists public.coding_problems (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid references public.learning_cycles(id) on delete set null,
  title text not null,
  url text default '',
  platform text not null default 'LeetCode',
  topic text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')) default 'medium',
  attempt_count integer not null default 1,
  status text not null check (status in ('todo', 'attempted', 'solved', 'revisit')) default 'todo',
  time_taken_minutes integer not null default 0,
  notes text default '',
  revision_date date,
  solved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 11. projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid references public.learning_cycles(id) on delete set null,
  track_id text not null references public.learning_tracks(id),
  title text not null,
  description text default '',
  status text not null check (status in ('planned', 'in_progress', 'completed')) default 'planned',
  repo_url text default '',
  live_url text default '',
  tech_stack text[] not null default '{}',
  progress_pct integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 12. habits
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  category text not null default 'routine',
  is_default boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 13. habit_logs
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid references public.learning_cycles(id) on delete set null,
  habit_id uuid not null references public.habits(id) on delete cascade,
  log_date date not null,
  completed boolean not null default false,
  notes text default '',
  updated_at timestamptz not null default now(),
  unique(user_id, habit_id, log_date)
);

-- 14. water_logs
create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid references public.learning_cycles(id) on delete set null,
  log_date date not null,
  glasses integer not null default 0,
  goal_glasses integer not null default 8,
  updated_at timestamptz not null default now(),
  unique(user_id, log_date)
);

-- 15. exercise_logs
create table if not exists public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid references public.learning_cycles(id) on delete set null,
  name text not null,
  exercise_type text not null default 'Cardio',
  duration_minutes integer not null,
  log_date date not null,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 16. notes
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null default '',
  category text not null default 'General',
  tags text[] not null default '{}',
  track_id text references public.learning_tracks(id),
  topic_id text references public.syllabus_topics(id),
  is_pinned boolean not null default false,
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 17. resources
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  track_id text references public.learning_tracks(id),
  topic_id text references public.syllabus_topics(id),
  kind text not null check (kind in ('youtube', 'podcast', 'article', 'docs', 'search')),
  title text not null,
  source_name text not null,
  host_or_guest text,
  url text not null,
  duration text,
  published_at text,
  summary text,
  relevance_explanation text,
  verification_status text not null check (verification_status in ('verified_live', 'search_link', 'curated_saved')) default 'search_link',
  verified_at timestamptz,
  category text,
  created_at timestamptz not null default now()
);

-- 18. resource_history
create table if not exists public.resource_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid references public.learning_cycles(id) on delete set null,
  resource_id uuid references public.resources(id) on delete set null,
  url text not null,
  title text not null,
  kind text not null,
  topic_id text,
  recommended_date date not null,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);

-- 19. revisions
create table if not exists public.revisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  topic_id text not null references public.syllabus_topics(id) on delete cascade,
  initial_learning_date date not null,
  last_revision_date date,
  next_revision_date date not null,
  revision_count integer not null default 0,
  interval_days integer not null default 3,
  confidence integer not null check (confidence between 1 and 5) default 2,
  notes text default '',
  updated_at timestamptz not null default now(),
  unique(user_id, cycle_id, topic_id)
);

-- 20. daily_reviews
create table if not exists public.daily_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  cycle_id uuid not null references public.learning_cycles(id) on delete cascade,
  review_date date not null,
  completed_count integer not null default 0,
  missed_count integer not null default 0,
  study_minutes integer not null default 0,
  energy_rating integer check (energy_rating between 1 and 5),
  focus_rating integer check (focus_rating between 1 and 5),
  reflection text not null default '',
  blockers text default '',
  ai_feedback text default '',
  next_day_preview jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(user_id, cycle_id, review_date)
);

-- 21. ai_conversations
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('learn', 'explain', 'practice', 'debug', 'quiz', 'revise')) default 'learn',
  track_id text references public.learning_tracks(id),
  topic_id text references public.syllabus_topics(id),
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  provider text not null default 'local_adaptive',
  created_at timestamptz not null default now()
);

-- 22. user_settings
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  daily_study_minutes integer not null default 240,
  distribution jsonb not null default '{"ai":30,"java":40,"web":20,"other":10}'::jsonb,
  preferred_study_hours text not null default '07:00 - 11:00, 19:00 - 21:00',
  water_goal_glasses integer not null default 8,
  timezone text not null default 'Asia/Kolkata',
  theme text not null check (theme in ('dark', 'light', 'system')) default 'dark',
  notifications_enabled boolean not null default true,
  ai_provider text not null check (ai_provider in ('auto', 'gemini', 'openai', 'local_adaptive')) default 'auto',
  revision_intervals jsonb not null default '[1, 3, 7, 14, 30]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security across all user-owned tables
do $$
declare tbl text;
begin
  foreach tbl in array array[
    'profiles','learning_cycles','topic_progress','daily_plans','daily_tasks',
    'task_history','study_sessions','coding_problems','projects','habits',
    'habit_logs','water_logs','exercise_logs','notes','resources',
    'resource_history','revisions','daily_reviews','ai_conversations','user_settings'
  ] loop
    execute format('alter table public.%I enable row level security;', tbl);
  end loop;
end $$;

-- Example RLS Policies (auth.uid() = user_id / id)
create policy "Users own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users own cycles" on public.learning_cycles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own topic_progress" on public.topic_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own daily_plans" on public.daily_plans for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own daily_tasks" on public.daily_tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own task_history" on public.task_history for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own study_sessions" on public.study_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own coding_problems" on public.coding_problems for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own projects" on public.projects for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own habits" on public.habits for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own habit_logs" on public.habit_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own water_logs" on public.water_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own exercise_logs" on public.exercise_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own notes" on public.notes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own resources" on public.resources for all using (user_id is null or auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own resource_history" on public.resource_history for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own revisions" on public.revisions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own daily_reviews" on public.daily_reviews for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own ai_conversations" on public.ai_conversations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own user_settings" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
