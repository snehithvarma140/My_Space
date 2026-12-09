import type { DatabaseSync } from 'node:sqlite';

export function schemaSql(): string {
  return `
    -- 1. Single shared workspace profile.
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT 'Learner',
      target_role TEXT NOT NULL DEFAULT 'AI & Full-Stack Software Engineer',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 2. learning_cycles
    CREATE TABLE IF NOT EXISTS learning_cycles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL DEFAULT 'SkillForge Cycle',
      status TEXT NOT NULL CHECK (status IN ('active', 'archived')) DEFAULT 'active',
      start_date TEXT NOT NULL,
      started_at TEXT NOT NULL,
      archived_at TEXT,
      archive_reason TEXT,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_learning_cycles_user ON learning_cycles(user_id, status);

    -- 3. learning_tracks
    CREATE TABLE IF NOT EXISTS learning_tracks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL,
      default_allocation_pct INTEGER NOT NULL,
      sort_order INTEGER NOT NULL
    );

    -- 4. syllabus_topics
    CREATE TABLE IF NOT EXISTS syllabus_topics (
      id TEXT PRIMARY KEY,
      track_id TEXT NOT NULL REFERENCES learning_tracks(id) ON DELETE CASCADE,
      module_name TEXT NOT NULL,
      module_order INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      prerequisites TEXT NOT NULL DEFAULT '[]',
      learning_objectives TEXT NOT NULL DEFAULT '[]',
      subtopics TEXT NOT NULL DEFAULT '[]',
      resources TEXT NOT NULL DEFAULT '[]',
      exercises TEXT NOT NULL DEFAULT '[]',
      projects TEXT NOT NULL DEFAULT '[]',
      estimated_minutes INTEGER NOT NULL DEFAULT 45,
      difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')) DEFAULT 'beginner',
      sort_order INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_syllabus_topics_track ON syllabus_topics(track_id, module_order, sort_order);

    -- 5. topic_progress
    CREATE TABLE IF NOT EXISTS topic_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES syllabus_topics(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('not_started', 'learning', 'practicing', 'completed', 'needs_revision')) DEFAULT 'not_started',
      time_spent_minutes INTEGER NOT NULL DEFAULT 0,
      confidence INTEGER NOT NULL CHECK (confidence BETWEEN 1 AND 5) DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, cycle_id, topic_id)
    );
    CREATE INDEX IF NOT EXISTS idx_topic_progress_cycle ON topic_progress(user_id, cycle_id);

    -- 6. daily_plans
    CREATE TABLE IF NOT EXISTS daily_plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      plan_date TEXT NOT NULL,
      day_number INTEGER NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      is_primary INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK (status IN ('proposed', 'accepted', 'rejected', 'superseded')) DEFAULT 'accepted',
      main_goal TEXT NOT NULL,
      total_study_minutes INTEGER NOT NULL DEFAULT 0,
      distribution TEXT NOT NULL DEFAULT '{"ai":30,"java":40,"web":20,"other":10}',
      ai_rationale TEXT,
      end_of_day_assessment TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_daily_plans_lookup ON daily_plans(user_id, cycle_id, plan_date, is_primary);

    -- 7. daily_tasks
    CREATE TABLE IF NOT EXISTS daily_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      daily_plan_id TEXT NOT NULL REFERENCES daily_plans(id) ON DELETE CASCADE,
      track_id TEXT NOT NULL REFERENCES learning_tracks(id),
      topic_id TEXT REFERENCES syllabus_topics(id),
      task_date TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      subtopic TEXT,
      task_type TEXT NOT NULL CHECK (task_type IN ('learn', 'practice', 'revision', 'project')) DEFAULT 'learn',
      expected_minutes INTEGER NOT NULL DEFAULT 45,
      actual_minutes INTEGER NOT NULL DEFAULT 0,
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
      difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')) DEFAULT 'medium',
      resource_title TEXT,
      resource_url TEXT,
      status TEXT NOT NULL CHECK (status IN ('not_started', 'in_progress', 'completed', 'missed')) DEFAULT 'not_started',
      notes TEXT NOT NULL DEFAULT '',
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_daily_tasks_date ON daily_tasks(user_id, cycle_id, task_date);

    -- 8. task_history
    CREATE TABLE IF NOT EXISTS task_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      task_id TEXT REFERENCES daily_tasks(id) ON DELETE SET NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      event_type TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 9. study_sessions
    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      track_id TEXT REFERENCES learning_tracks(id),
      topic_id TEXT REFERENCES syllabus_topics(id),
      task_id TEXT REFERENCES daily_tasks(id) ON DELETE SET NULL,
      session_date TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_study_sessions_date ON study_sessions(user_id, cycle_id, session_date);

    -- 10. coding_problems
    CREATE TABLE IF NOT EXISTS coding_problems (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT REFERENCES learning_cycles(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      url TEXT DEFAULT '',
      platform TEXT NOT NULL DEFAULT 'LeetCode',
      topic TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')) DEFAULT 'medium',
      attempt_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK (status IN ('todo', 'attempted', 'solved', 'revisit')) DEFAULT 'todo',
      time_taken_minutes INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      revision_date TEXT,
      solved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_coding_problems_user ON coding_problems(user_id, status);

    -- 11. projects
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT REFERENCES learning_cycles(id) ON DELETE SET NULL,
      track_id TEXT NOT NULL REFERENCES learning_tracks(id),
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('planned', 'in_progress', 'completed')) DEFAULT 'planned',
      repo_url TEXT DEFAULT '',
      live_url TEXT DEFAULT '',
      tech_stack TEXT NOT NULL DEFAULT '[]',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 12. habits
    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'routine',
      is_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 13. habit_logs
    CREATE TABLE IF NOT EXISTS habit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT REFERENCES learning_cycles(id) ON DELETE SET NULL,
      habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, habit_id, log_date)
    );

    -- 14. water_logs
    CREATE TABLE IF NOT EXISTS water_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT REFERENCES learning_cycles(id) ON DELETE SET NULL,
      log_date TEXT NOT NULL,
      glasses INTEGER NOT NULL DEFAULT 0,
      goal_glasses INTEGER NOT NULL DEFAULT 8,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, log_date)
    );

    -- 15. exercise_logs
    CREATE TABLE IF NOT EXISTS exercise_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT REFERENCES learning_cycles(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      exercise_type TEXT NOT NULL DEFAULT 'Cardio',
      duration_minutes INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 16. notes
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      tags TEXT NOT NULL DEFAULT '[]',
      track_id TEXT REFERENCES learning_tracks(id),
      topic_id TEXT REFERENCES syllabus_topics(id),
      is_pinned INTEGER NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(user_id, is_archived, is_pinned);

    -- 17. resources
    CREATE TABLE IF NOT EXISTS resources (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
      track_id TEXT REFERENCES learning_tracks(id),
      topic_id TEXT REFERENCES syllabus_topics(id),
      kind TEXT NOT NULL CHECK (kind IN ('youtube', 'podcast', 'article', 'docs', 'search')),
      title TEXT NOT NULL,
      source_name TEXT NOT NULL,
      host_or_guest TEXT,
      url TEXT NOT NULL,
      duration TEXT,
      published_at TEXT,
      summary TEXT,
      relevance_explanation TEXT,
      verification_status TEXT NOT NULL CHECK (verification_status IN ('verified_live', 'search_link', 'curated_saved')) DEFAULT 'search_link',
      verified_at TEXT,
      category TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 18. resource_history
    CREATE TABLE IF NOT EXISTS resource_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT REFERENCES learning_cycles(id) ON DELETE SET NULL,
      resource_id TEXT REFERENCES resources(id) ON DELETE SET NULL,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      topic_id TEXT,
      recommended_date TEXT NOT NULL,
      opened_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 19. revisions
    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      topic_id TEXT NOT NULL REFERENCES syllabus_topics(id) ON DELETE CASCADE,
      initial_learning_date TEXT NOT NULL,
      last_revision_date TEXT,
      next_revision_date TEXT NOT NULL,
      revision_count INTEGER NOT NULL DEFAULT 0,
      interval_days INTEGER NOT NULL DEFAULT 3,
      confidence INTEGER NOT NULL CHECK (confidence BETWEEN 1 AND 5) DEFAULT 2,
      notes TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, cycle_id, topic_id)
    );

    -- 20. daily_reviews
    CREATE TABLE IF NOT EXISTS daily_reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      cycle_id TEXT NOT NULL REFERENCES learning_cycles(id) ON DELETE CASCADE,
      review_date TEXT NOT NULL,
      completed_count INTEGER NOT NULL DEFAULT 0,
      missed_count INTEGER NOT NULL DEFAULT 0,
      study_minutes INTEGER NOT NULL DEFAULT 0,
      energy_rating INTEGER,
      focus_rating INTEGER,
      reflection TEXT NOT NULL DEFAULT '',
      blockers TEXT DEFAULT '',
      ai_feedback TEXT DEFAULT '',
      next_day_preview TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, cycle_id, review_date)
    );

    -- 21. ai_conversations
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      mode TEXT NOT NULL CHECK (mode IN ('learn', 'explain', 'practice', 'debug', 'quiz', 'revise')) DEFAULT 'learn',
      track_id TEXT REFERENCES learning_tracks(id),
      topic_id TEXT REFERENCES syllabus_topics(id),
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'local_adaptive',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 22. user_settings
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      daily_study_minutes INTEGER NOT NULL DEFAULT 240,
      distribution TEXT NOT NULL DEFAULT '{"ai":30,"java":40,"web":20,"other":10}',
      preferred_study_hours TEXT NOT NULL DEFAULT '07:00 - 11:00, 19:00 - 21:00',
      water_goal_glasses INTEGER NOT NULL DEFAULT 8,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      theme TEXT NOT NULL CHECK (theme IN ('dark', 'light', 'system')) DEFAULT 'dark',
      notifications_enabled INTEGER NOT NULL DEFAULT 1,
      ai_provider TEXT NOT NULL CHECK (ai_provider IN ('auto', 'gemini', 'openai', 'local_adaptive')) DEFAULT 'auto',
      revision_intervals TEXT NOT NULL DEFAULT '[1, 3, 7, 14, 30]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Server-side encrypted API credentials per user (never exposed to browser)
    CREATE TABLE IF NOT EXISTS user_secrets (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      gemini_api_key_enc TEXT,
      openai_api_key_enc TEXT,
      youtube_api_key_enc TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Persistent user notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);
  `;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(schemaSql());
}
