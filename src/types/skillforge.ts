export type SectionId = 'dashboard' | 'ai' | 'java' | 'web' | 'other' | 'notes';
export type TrackId = 'ai' | 'java' | 'web' | 'other';
export type TopicStatus = 'not_started' | 'learning' | 'practicing' | 'completed' | 'needs_revision';
export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'missed';
export type TutorMode = 'learn' | 'explain' | 'practice' | 'debug' | 'quiz' | 'revise';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  target_role: string;
  created_at: string;
}

export interface UserSettings {
  user_id: string;
  daily_study_minutes: number;
  distribution: { ai: number; java: number; web: number; other: number };
  preferred_study_hours: string;
  water_goal_glasses: number;
  timezone: string;
  theme: 'dark' | 'light' | 'system';
  notifications_enabled: boolean;
  ai_provider: 'auto' | 'gemini' | 'openai' | 'local_adaptive';
  revision_intervals: number[];
}

export interface LearningCycle {
  id: string;
  cycle_number: number;
  title: string;
  status: 'active' | 'archived';
  start_date: string;
  started_at: string;
  archived_at: string | null;
  archive_reason: string | null;
  timezone: string;
}

export interface DailyPlan {
  id: string;
  plan_date: string;
  day_number: number;
  version: number;
  is_primary: number;
  status: 'proposed' | 'accepted' | 'rejected' | 'superseded';
  main_goal: string;
  total_study_minutes: number;
  distribution: string;
  ai_rationale: string;
}

export interface DailyTask {
  id: string;
  track_id: TrackId;
  topic_id: string | null;
  topic_name?: string | null;
  module_name?: string | null;
  task_date: string;
  title: string;
  description: string;
  subtopic: string;
  task_type: 'learn' | 'practice' | 'revision' | 'project';
  expected_minutes: number;
  actual_minutes: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  difficulty: 'easy' | 'medium' | 'hard';
  resource_title: string;
  resource_url: string;
  status: TaskStatus;
  notes: string;
}

export interface SyllabusTopic {
  id: string;
  track_id: TrackId;
  module_name: string;
  module_order: number;
  name: string;
  description: string;
  prerequisites: string[];
  learning_objectives: string[];
  subtopics: string[];
  resources: Array<{ title: string; url: string; type: string }>;
  exercises: string[];
  projects: string[];
  estimated_minutes: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  sort_order: number;
  progress_status: TopicStatus;
  time_spent_minutes: number;
  confidence: number;
  user_notes: string;
  completed_at: string | null;
  next_revision_date: string | null;
  revision_count: number | null;
  last_revision_date: string | null;
}

export interface CodingProblem {
  id: string;
  title: string;
  url: string;
  platform: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  attempt_count: number;
  status: 'todo' | 'attempted' | 'solved' | 'revisit';
  time_taken_minutes: number;
  notes: string;
  revision_date: string | null;
  solved_at: string | null;
}

export interface ProjectItem {
  id: string;
  track_id: TrackId;
  title: string;
  description: string;
  status: 'planned' | 'in_progress' | 'completed';
  repo_url: string;
  live_url: string;
  tech_stack: string[];
  progress_pct: number;
}

export interface HabitItem {
  id: string;
  name: string;
  category: string;
  is_default: number;
  completed: number;
  log_notes: string;
}

export interface ExerciseItem {
  id: string;
  name: string;
  exercise_type: string;
  duration_minutes: number;
  log_date: string;
  notes: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  track_id: TrackId | null;
  topic_id: string | null;
  topic_name?: string | null;
  is_pinned: boolean;
  is_favorite: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResourceItem {
  id: string;
  kind: 'youtube' | 'podcast' | 'article' | 'docs' | 'search';
  title: string;
  source_name: string;
  host_or_guest?: string | null;
  url: string;
  duration?: string | null;
  published_at?: string | null;
  summary?: string | null;
  relevance_explanation?: string | null;
  verification_status: 'verified_live' | 'search_link' | 'curated_saved';
  verified_at?: string | null;
  category?: string | null;
  topic_id?: string | null;
}

export interface RevisionItem {
  id: string;
  topic_id: string;
  topic_name: string;
  module_name: string;
  track_id: TrackId;
  initial_learning_date: string;
  last_revision_date: string | null;
  next_revision_date: string;
  revision_count: number;
  interval_days: number;
  confidence: number;
  notes: string;
}

export interface AnalyticsData {
  range: string;
  localDate: string;
  overallProgressPct: number;
  totalTopics: number;
  completedTopics: number;
  todayStudyMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  activeStudyDays: number;
  tracks: Array<{ id: TrackId; name: string; total: number; completed: number; active: number; pct: number }>;
  dailyStudyHours: Array<{ date: string; hours: number; minutes: number }>;
  weeklyStudy: Array<{ weekStart: string; hours: number; minutes: number }>;
  taskSeries: Array<{ date: string; completed: number; missed: number; pending: number }>;
  dsaStats: {
    total: number;
    solved: number;
    attempted: number;
    revisit: number;
    easy_solved: number;
    medium_solved: number;
    hard_solved: number;
  };
  habitConsistency: Array<{ date: string; completed: number; total: number; pct: number }>;
  waterHistory: Array<{ date: string; glasses: number; goal_glasses: number }>;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  kind: string;
  is_read: number;
  created_at: string;
}
