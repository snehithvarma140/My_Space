import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  CheckCircle2,
  Clock,
  Flame,
  Droplets,
  Dumbbell,
  ListChecks,
  Plus,
  Trash2,
  Edit3,
  RefreshCw,
  Youtube,
  Podcast,
  ExternalLink,
  StickyNote,
  ChevronRight,
  AlertCircle,
  Sparkles,
  BookOpen,
  X,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { useToast } from './ToastProvider';
import type {
  AnalyticsData,
  DailyPlan,
  DailyTask,
  ExerciseItem,
  HabitItem,
  LearningCycle,
  ResourceItem,
  RevisionItem,
  SectionId,
  SyllabusTopic,
  TrackId,
} from '../types/skillforge';

const PODCAST_CATEGORIES = [
  'AI',
  'Generative AI',
  'Agentic AI',
  'Machine Learning',
  'Software engineering',
  'Programming',
  'Technology',
  'Startups',
  'Career development',
  'Computer Science',
] as const;

const TRACK_COLORS: Record<TrackId, string> = {
  ai: '#35C98B',
  java: '#398BFF',
  web: '#F3B84B',
  other: '#A78BFA',
};

const TRACK_LABELS: Record<TrackId, string> = {
  ai: 'AI & Python',
  java: 'JAVA & DSA',
  web: 'Web Dev',
  other: 'OTHER CS',
};

interface DashboardViewProps {
  activeCycle: LearningCycle | null;
  dayNumber: number;
  localDate: string;
  todayPlan: DailyPlan | null;
  todayTasks: DailyTask[];
  topics: SyllabusTopic[];
  analytics: AnalyticsData | null;
  analyticsRange: string;
  onChangeAnalyticsRange: (r: string) => void;
  water: { glasses: number; goal_glasses: number };
  waterHistory: Array<{ log_date: string; glasses: number; goal_glasses: number }>;
  habits: HabitItem[];
  exercises: ExerciseItem[];
  weekExerciseSummary: { weekly_minutes: number; weekly_sessions: number };
  resources: ResourceItem[];
  revisions: RevisionItem[];
  onRefreshAll: () => Promise<void>;
  onNavigateToTopic: (trackId: TrackId, topicId: string) => void;
  onNavigateSection: (section: SectionId) => void;
}

export function DashboardView({
  activeCycle,
  dayNumber,
  localDate,
  todayPlan,
  todayTasks,
  topics,
  analytics,
  analyticsRange,
  onChangeAnalyticsRange,
  water,
  habits,
  exercises,
  weekExerciseSummary,
  resources,
  revisions,
  onRefreshAll,
  onNavigateToTopic,
  onNavigateSection,
}: DashboardViewProps) {
  const { pushToast } = useToast();
  const [startingDay, setStartingDay] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [planFeedback, setPlanFeedback] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [podcastCategory, setPodcastCategory] = useState<string>('AI');
  const [showResourceHistory, setShowResourceHistory] = useState(false);

  // Task edit / create modal
  const taskModalRef = useRef<HTMLDialogElement>(null);
  const [editingTask, setEditingTask] = useState<DailyTask | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskTrack, setTaskTrack] = useState<TrackId>('java');
  const [taskMins, setTaskMins] = useState(45);
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [taskNotes, setTaskNotes] = useState('');

  // End-of-day review modal
  const reviewDialogRef = useRef<HTMLDialogElement>(null);
  const [energyRating, setEnergyRating] = useState(4);
  const [focusRating, setFocusRating] = useState(4);
  const [reflection, setReflection] = useState('');
  const [blockers, setBlockers] = useState('');
  const [reviewResult, setReviewResult] = useState<{ feedback: string; nextGoal?: string } | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  // Health & Habits state
  const [newHabitName, setNewHabitName] = useState('');
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editingHabitName, setEditingHabitName] = useState('');
  const [waterGoalInput, setWaterGoalInput] = useState(String(water.goal_glasses || 8));
  const [exName, setExName] = useState('');
  const [exType, setExType] = useState('Strength');
  const [exMins, setExMins] = useState(30);
  const [exNotes, setExNotes] = useState('');

  // Quick Note Shortcut
  const [quickNoteTitle, setQuickNoteTitle] = useState('');
  const [quickNoteBody, setQuickNoteBody] = useState('');
  const [savingQuickNote, setSavingQuickNote] = useState(false);

  const roadmapSummary = useMemo(() => {
    const completed = topics.filter((t) => t.progress_status === 'completed');
    const current =
      topics.find((t) => t.progress_status === 'learning' || t.progress_status === 'practicing') ||
      topics.find((t) => t.progress_status === 'not_started') ||
      null;
    const upcoming = topics.filter((t) => t.progress_status === 'not_started' && t.id !== current?.id).slice(0, 6);
    const nextTopic = upcoming[0] || null;
    const dueRevs = revisions.filter((r) => r.next_revision_date <= localDate);

    // Determine current stage based on % completion
    const pct = analytics?.overallProgressPct ?? 0;
    const stage =
      pct < 20
        ? 'Stage 1 · Foundations'
        : pct < 50
          ? 'Stage 2 · Core Engineering & DSA'
          : pct < 80
            ? 'Stage 3 · Applied AI & Full-Stack'
            : 'Stage 4 · Production & Placement Readiness';

    return { completed, current, nextTopic, upcoming, dueRevs, stage };
  }, [topics, revisions, localDate, analytics]);

  const handleStartThisDay = async () => {
    setStartingDay(true);
    try {
      await apiRequest('/api/cycles/start', { method: 'POST' });
      await onRefreshAll();
      pushToast('Learning Cycle #1 activated! Day 1 plan, habits, and resources are ready.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setStartingDay(false);
    }
  };

  const handleRegeneratePlan = async (asProposal = false) => {
    setRegenerating(true);
    try {
      await apiRequest('/api/ai/plan/generate', {
        method: 'POST',
        body: JSON.stringify({ feedback: planFeedback.trim() || undefined, asProposal }),
      });
      setPlanFeedback('');
      await onRefreshAll();
      pushToast(asProposal ? 'Generated proposed plan version.' : 'Daily plan updated with your progress.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handlePlanDecision = async (planId: string, decision: 'accepted' | 'rejected') => {
    try {
      await apiRequest(`/api/ai/plan/${planId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await onRefreshAll();
      pushToast(`Plan ${decision}.`, 'info');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleTaskStatus = async (task: DailyTask, status: DailyTask['status']) => {
    try {
      await apiRequest(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefreshAll();
      if (status === 'completed') pushToast(`Completed "${task.title}"`, 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const openTaskModal = (task: DailyTask | null) => {
    setEditingTask(task);
    setTaskTitle(task?.title || '');
    setTaskDesc(task?.description || '');
    setTaskTrack(task?.track_id || 'java');
    setTaskMins(task?.expected_minutes || 45);
    setTaskPriority(task?.priority || 'medium');
    setTaskNotes(task?.notes || '');
    taskModalRef.current?.showModal();
  };

  const saveTaskModal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTask) {
        await apiRequest(`/api/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: taskTitle,
            description: taskDesc,
            expectedMinutes: Number(taskMins),
            priority: taskPriority,
            notes: taskNotes,
          }),
        });
        pushToast('Task updated.', 'success');
      } else {
        await apiRequest('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            trackId: taskTrack,
            title: taskTitle,
            description: taskDesc,
            expectedMinutes: Number(taskMins),
            priority: taskPriority,
          }),
        });
        pushToast('Task added to Daily Mission.', 'success');
      }
      taskModalRef.current?.close();
      await onRefreshAll();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleDiscover = async () => {
    setDiscovering(true);
    try {
      const res = await apiRequest<{ liveVerifiedPodcasts: number; youtubeMode: string }>('/api/discovery/discover', {
        method: 'POST',
        body: JSON.stringify({ category: podcastCategory }),
      });
      await onRefreshAll();
      pushToast(
        `Discovered resources (${res.liveVerifiedPodcasts} live RSS podcast episodes, YouTube: ${
          res.youtubeMode === 'verified_api' ? 'Verified API' : 'Search Links'
        }).`,
        'success',
      );
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setDiscovering(false);
    }
  };

  const handleWater = async (delta?: number, goalGlasses?: number) => {
    try {
      await apiRequest('/api/health/water', {
        method: 'POST',
        body: JSON.stringify({ delta, goalGlasses }),
      });
      await onRefreshAll();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleToggleHabit = async (habitId: string) => {
    try {
      await apiRequest(`/api/health/habits/${habitId}/toggle`, { method: 'POST' });
      await onRefreshAll();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    try {
      await apiRequest('/api/health/habits', {
        method: 'POST',
        body: JSON.stringify({ name: newHabitName.trim() }),
      });
      setNewHabitName('');
      await onRefreshAll();
      pushToast('Habit added.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleSaveHabitEdit = async (habitId: string) => {
    if (!editingHabitName.trim()) return;
    try {
      await apiRequest(`/api/health/habits/${habitId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingHabitName.trim() }),
      });
      setEditingHabitId(null);
      await onRefreshAll();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleDeleteHabit = async (habitId: string) => {
    try {
      await apiRequest(`/api/health/habits/${habitId}`, { method: 'DELETE' });
      await onRefreshAll();
      pushToast('Habit removed.', 'info');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exName.trim()) return;
    try {
      await apiRequest('/api/health/exercises', {
        method: 'POST',
        body: JSON.stringify({ name: exName.trim(), exerciseType: exType, durationMinutes: Number(exMins), notes: exNotes }),
      });
      setExName('');
      setExNotes('');
      await onRefreshAll();
      pushToast('Exercise logged.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteTitle.trim()) return;
    setSavingQuickNote(true);
    try {
      await apiRequest('/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: quickNoteTitle.trim(),
          content: quickNoteBody,
          category: 'Quick Capture',
          tags: ['dashboard'],
        }),
      });
      setQuickNoteTitle('');
      setQuickNoteBody('');
      await onRefreshAll();
      pushToast('Saved to Notes!', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setSavingQuickNote(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{ feedback: string; nextDayPreview: { mainGoal: string } }>('/api/ai/review', {
        method: 'POST',
        body: JSON.stringify({ energyRating, focusRating, reflection, blockers }),
      });
      setReviewResult({ feedback: res.feedback, nextGoal: res.nextDayPreview?.mainGoal });
      await onRefreshAll();
      pushToast('End-of-day review saved!', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const completedToday = todayTasks.filter((t) => t.status === 'completed').length;
  const waterPct = Math.min(100, Math.round((water.glasses / Math.max(1, water.goal_glasses)) * 100));
  const youtubeResources = resources.filter((r) => r.kind === 'youtube' || (r.kind === 'search' && r.url.includes('youtube.com'))).slice(0, 4);
  const podcastResources = resources.filter((r) => r.kind === 'podcast' || (r.kind === 'search' && !r.url.includes('youtube.com'))).slice(0, 4);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
      {/* Main Dashboard Column */}
      <div className="space-y-6 min-w-0">
        {/* START THIS DAY / Active Cycle Hero */}
        {!activeCycle ? (
          <section className="sf-card p-6 sm:p-8 border-[#398BFF]/40 bg-gradient-to-br from-[#111A29] via-[#0E1420] to-[#172235]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#65B7FF]">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>{localDate} · Welcome to SkillForge</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Activate your long-term engineering journey.
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Starting activates Cycle #1, sets Day 1 from your local timezone, generates your balanced daily plan across AI, Java & DSA, Web Development, and Core CS, initializes your daily habits and water tracker, and discovers tailored resources. Once active, your journey stays continuous across refreshes and browser restarts.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartThisDay}
                disabled={startingDay}
                className="sf-btn-primary px-6 py-4 text-sm sm:text-base flex items-center justify-center gap-2.5 shrink-0"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>{startingDay ? 'Initializing Day 1...' : 'START THIS DAY'}</span>
              </button>
            </div>
          </section>
        ) : (
          <section className="sf-card p-5 border-[#398BFF]/35 bg-gradient-to-r from-[#111A29] to-[#142033]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#65B7FF] font-semibold uppercase tracking-wider">
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  <span>{activeCycle.title} · Day {dayNumber} Active</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold mt-1">
                  {todayPlan?.main_goal || `Day ${dayNumber} Mission Control`}
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Started {activeCycle.start_date} ({activeCycle.timezone}) · {completedToday}/{todayTasks.length} tasks completed today
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => reviewDialogRef.current?.showModal()}
                  className="sf-btn-secondary px-3.5 py-2 text-xs font-medium"
                >
                  End-of-Day Review
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Top KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" aria-label="Key learning metrics">
          <div className="sf-card p-4">
            <div className="text-xs text-[var(--text-secondary)]">Overall Progress</div>
            <div className="text-2xl font-bold mt-1 text-[#65B7FF]">{analytics?.overallProgressPct ?? 0}%</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-1">
              {analytics?.completedTopics ?? 0} / {analytics?.totalTopics ?? 0} topics
            </div>
          </div>
          <div className="sf-card p-4">
            <div className="text-xs text-[var(--text-secondary)]">Today&apos;s Study Time</div>
            <div className="text-2xl font-bold mt-1">{analytics?.todayStudyMinutes ?? 0}m</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-1">
              Goal: {analytics?.dailyGoalMinutes ?? 240}m
            </div>
          </div>
          <div className="sf-card p-4">
            <div className="text-xs text-[var(--text-secondary)]">Learning Streak</div>
            <div className="text-2xl font-bold mt-1 text-[#35C98B]">{analytics?.streakDays ?? 0} days</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-1">
              {analytics?.activeStudyDays ?? 0} active days total
            </div>
          </div>
          <div className="sf-card p-4">
            <div className="text-xs text-[var(--text-secondary)]">DSA Solved</div>
            <div className="text-2xl font-bold mt-1 text-[#F3B84B]">{analytics?.dsaStats?.solved ?? 0}</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-1">
              {roadmapSummary.dueRevs.length} spaced revision(s) due
            </div>
          </div>
        </section>

        {/* MODULE A: DAILY MISSION */}
        <section className="sf-card p-5 space-y-5" aria-labelledby="daily-mission-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="daily-mission-heading" className="text-lg font-bold flex items-center gap-2">
                <ListChecks className="w-5 h-5 text-[#398BFF]" aria-hidden="true" />
                <span>Daily Mission</span>
              </h2>
              {todayPlan?.ai_rationale && (
                <p className="text-xs text-[var(--text-secondary)] mt-1">{todayPlan.ai_rationale}</p>
              )}
            </div>
            {activeCycle && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openTaskModal(null)}
                  className="sf-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Task</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRegeneratePlan(false)}
                  disabled={regenerating}
                  className="sf-btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{regenerating ? 'Generating...' : 'Regenerate Plan'}</span>
                </button>
              </div>
            )}
          </div>

          {activeCycle && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={planFeedback}
                onChange={(e) => setPlanFeedback(e.target.value)}
                placeholder="Adjust today's AI plan (e.g., 'Focus more on Graphs & FastAPI today')..."
                aria-label="Feedback for AI daily plan adjustment"
                className="sf-input flex-1 text-xs"
              />
              {todayPlan?.status === 'proposed' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlanDecision(todayPlan.id, 'accepted')}
                    className="px-3 py-1.5 rounded-lg bg-[#35C98B]/20 text-[#35C98B] text-xs font-semibold"
                  >
                    Accept Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlanDecision(todayPlan.id, 'rejected')}
                    className="px-3 py-1.5 rounded-lg bg-[#FF647C]/20 text-[#FF647C] text-xs font-semibold"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          )}

          {!activeCycle ? (
            <div className="p-8 text-center border border-dashed border-[var(--border-subtle)] rounded-xl text-sm text-[var(--text-secondary)]">
              Click <strong>START THIS DAY</strong> above to generate today&apos;s personalized AI learning tasks across all 4 tracks.
            </div>
          ) : todayTasks.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-[var(--border-subtle)] rounded-xl space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">No tasks generated for {localDate} yet.</p>
              <button type="button" onClick={() => handleRegeneratePlan(false)} className="sf-btn-primary px-4 py-2 text-xs">
                Generate Day {dayNumber} Plan
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayTasks.map((task) => {
                const trackColor = TRACK_COLORS[task.track_id] || '#398BFF';
                return (
                  <article
                    key={task.id}
                    className="sf-elevated p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className="px-2 py-0.5 rounded-full font-semibold"
                          style={{ backgroundColor: `${trackColor}20`, color: trackColor }}
                        >
                          {TRACK_LABELS[task.track_id]}
                        </span>
                        <span className="text-[var(--text-secondary)] flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {task.expected_minutes}m
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] capitalize">
                          {task.priority}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] capitalize">
                          {task.difficulty}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium capitalize ${
                            task.status === 'completed'
                              ? 'bg-[#35C98B]/15 text-[#35C98B]'
                              : task.status === 'in_progress'
                                ? 'bg-[#398BFF]/20 text-[#65B7FF]'
                                : task.status === 'missed'
                                  ? 'bg-[#FF647C]/15 text-[#FF647C]'
                                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {task.status.replace('_', ' ')}
                        </span>
                      </div>

                      <h3 className={`text-sm font-semibold ${task.status === 'completed' ? 'line-through text-[var(--text-secondary)]' : ''}`}>
                        {task.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">{task.description}</p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                        {task.topic_id && (
                          <button
                            type="button"
                            onClick={() => onNavigateToTopic(task.track_id, task.topic_id!)}
                            className="text-[#65B7FF] hover:underline flex items-center gap-1"
                          >
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Open Topic: {task.topic_name || 'Syllabus'}</span>
                          </button>
                        )}
                        {task.resource_url && (
                          <a
                            href={task.resource_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#65B7FF] hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{task.resource_title || 'Resource Link'}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {task.status === 'not_started' && (
                        <button
                          type="button"
                          onClick={() => handleTaskStatus(task, 'in_progress')}
                          className="sf-btn-secondary px-3 py-1.5 text-xs"
                        >
                          Start
                        </button>
                      )}
                      {task.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleTaskStatus(task, 'completed')}
                          className="px-3 py-1.5 rounded-lg bg-[#35C98B]/20 text-[#35C98B] hover:bg-[#35C98B]/30 text-xs font-semibold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Complete</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openTaskModal(task)}
                        aria-label={`Edit task ${task.title}`}
                        className="p-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* YouTube & Podcast Discovery inside Daily Mission */}
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Podcast className="w-4 h-4 text-[#65B7FF]" aria-hidden="true" />
                  <span>YouTube &amp; Podcast Discovery</span>
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Live podcast RSS discovery &amp; YouTube resource matching (unverified links are clearly labelled).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Podcast discovery category"
                  value={podcastCategory}
                  onChange={(e) => setPodcastCategory(e.target.value)}
                  className="sf-input text-xs py-1.5"
                >
                  {PODCAST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleDiscover}
                  disabled={discovering}
                  className="sf-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${discovering ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{discovering ? 'Discovering...' : 'Discover Fresh Media'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowResourceHistory((v) => !v)}
                  className="text-xs text-[#65B7FF] hover:underline px-2"
                >
                  {showResourceHistory ? 'Show Latest' : `History (${resources.length})`}
                </button>
              </div>
            </div>

            {showResourceHistory ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
                {resources.map((r) => (
                  <a
                    key={r.id}
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sf-elevated p-3 text-xs hover:border-[#398BFF]/50 block"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{r.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] shrink-0">
                        {r.verification_status === 'verified_live' ? 'Verified' : 'Search Link'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                      {r.source_name} {r.published_at ? `· ${r.published_at}` : ''}
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* YouTube Column */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Youtube className="w-4 h-4 text-[#FF647C]" aria-hidden="true" />
                    <span>Recommended Videos</span>
                  </div>
                  {youtubeResources.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)] sf-elevated p-3">
                      Click &quot;Discover Fresh Media&quot; to match videos to your active topics.
                    </p>
                  ) : (
                    youtubeResources.map((v) => (
                      <div key={v.id} className="sf-elevated p-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <a
                            href={v.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#65B7FF] hover:underline"
                          >
                            {v.title}
                          </a>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                              v.verification_status === 'verified_live'
                                ? 'bg-[#35C98B]/15 text-[#35C98B]'
                                : 'bg-[#F3B84B]/15 text-[#F3B84B]'
                            }`}
                          >
                            {v.verification_status === 'verified_live' ? 'API Verified' : 'Search Link'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {v.source_name} · {v.duration || 'Video'} {v.verified_at ? `· Verified ${v.verified_at.slice(0, 10)}` : ''}
                        </div>
                        {v.relevance_explanation && (
                          <p className="text-[11px] text-[var(--text-secondary)]/90">{v.relevance_explanation}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Podcast Column */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Podcast className="w-4 h-4 text-[#35C98B]" aria-hidden="true" />
                    <span>Podcast Episodes</span>
                  </div>
                  {podcastResources.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)] sf-elevated p-3">
                      Click &quot;Discover Fresh Media&quot; to fetch live RSS podcast episodes.
                    </p>
                  ) : (
                    podcastResources.map((p) => (
                      <div key={p.id} className="sf-elevated p-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#65B7FF] hover:underline"
                          >
                            {p.title}
                          </a>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                              p.verification_status === 'verified_live'
                                ? 'bg-[#35C98B]/15 text-[#35C98B]'
                                : 'bg-[#F3B84B]/15 text-[#F3B84B]'
                            }`}
                          >
                            {p.verification_status === 'verified_live' ? 'Live RSS' : 'Search Link'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {p.source_name} {p.host_or_guest ? `· ${p.host_or_guest}` : ''} · {p.published_at || 'Recent'} ·{' '}
                          {p.duration || 'Episode'}
                        </div>
                        {p.summary && <p className="text-[11px] text-[var(--text-secondary)]/90 line-clamp-2">{p.summary}</p>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* MODULE B: HEALTH & HABITS */}
        <section className="sf-card p-5 space-y-5" aria-labelledby="health-habits-heading">
          <h2 id="health-habits-heading" className="text-lg font-bold flex items-center gap-2">
            <Droplets className="w-5 h-5 text-[#35C98B]" aria-hidden="true" />
            <span>Health &amp; Habits</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Water Tracker */}
            <div className="sf-elevated p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Water Intake</span>
                <span className="text-xs text-[#65B7FF] font-semibold">
                  {water.glasses} / {water.goal_glasses} glasses
                </span>
              </div>
              <div className="sf-progress-track h-2">
                <div className="sf-progress-fill" style={{ width: `${waterPct}%` }} />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleWater(-1)}
                  className="sf-btn-secondary px-3 py-1.5 text-xs flex-1"
                >
                  -1 Glass
                </button>
                <button
                  type="button"
                  onClick={() => handleWater(1)}
                  className="sf-btn-primary px-3 py-1.5 text-xs flex-1"
                >
                  +1 Glass
                </button>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label htmlFor="water-goal-input" className="text-[11px] text-[var(--text-secondary)]">
                  Goal:
                </label>
                <input
                  id="water-goal-input"
                  type="number"
                  min={1}
                  max={30}
                  value={waterGoalInput}
                  onChange={(e) => setWaterGoalInput(e.target.value)}
                  className="sf-input w-16 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleWater(undefined, Number(waterGoalInput))}
                  className="sf-btn-secondary px-2.5 py-1 text-xs"
                >
                  Save
                </button>
              </div>
            </div>

            {/* Exercise Tracker */}
            <div className="sf-elevated p-4 space-y-3 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold flex items-center gap-1.5">
                  <Dumbbell className="w-4 h-4 text-[#F3B84B]" aria-hidden="true" />
                  <span>Exercise Log</span>
                </span>
                <span className="text-xs text-[var(--text-secondary)]">
                  7-day total: <strong className="text-[var(--text-main)]">{weekExerciseSummary.weekly_minutes}m</strong> ({weekExerciseSummary.weekly_sessions} sessions)
                </span>
              </div>

              <form onSubmit={handleAddExercise} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  required
                  value={exName}
                  onChange={(e) => setExName(e.target.value)}
                  placeholder="Exercise (e.g., Run, Pushups)"
                  aria-label="Exercise name"
                  className="sf-input text-xs sm:col-span-2"
                />
                <select
                  aria-label="Exercise type"
                  value={exType}
                  onChange={(e) => setExType(e.target.value)}
                  className="sf-input text-xs"
                >
                  <option value="Strength">Strength</option>
                  <option value="Cardio">Cardio</option>
                  <option value="Mobility">Mobility</option>
                  <option value="Sports">Sports</option>
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={exMins}
                    onChange={(e) => setExMins(Number(e.target.value))}
                    aria-label="Duration minutes"
                    className="sf-input text-xs w-20"
                  />
                  <button type="submit" className="sf-btn-primary px-3 text-xs flex-1">
                    Log
                  </button>
                </div>
              </form>

              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {exercises.slice(0, 5).map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-[var(--bg-secondary)]">
                    <span>
                      <strong>{ex.name}</strong> · {ex.exercise_type} · {ex.duration_minutes}m
                    </span>
                    <span className="text-[var(--text-secondary)]">{ex.log_date}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Habit Tracker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Daily Habits</h3>
              <form onSubmit={handleAddHabit} className="flex gap-2">
                <input
                  type="text"
                  value={newHabitName}
                  onChange={(e) => setNewHabitName(e.target.value)}
                  placeholder="Add custom habit..."
                  aria-label="New custom habit name"
                  className="sf-input text-xs py-1.5"
                />
                <button type="submit" className="sf-btn-secondary px-3 py-1.5 text-xs">
                  Add Habit
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {habits.map((h) => (
                <div
                  key={h.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition ${
                    h.completed
                      ? 'bg-[#35C98B]/12 border-[#35C98B]/40'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                  }`}
                >
                  {editingHabitId === h.id ? (
                    <div className="flex items-center gap-1 flex-1">
                      <input
                        type="text"
                        value={editingHabitName}
                        onChange={(e) => setEditingHabitName(e.target.value)}
                        className="sf-input text-xs py-1 flex-1 min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveHabitEdit(h.id)}
                        className="text-xs text-[#35C98B] font-semibold px-1"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(h.completed)}
                        onChange={() => handleToggleHabit(h.id)}
                        className="w-4 h-4 rounded"
                      />
                      <span className={`truncate ${h.completed ? 'line-through text-[var(--text-secondary)]' : ''}`}>
                        {h.name}
                      </span>
                    </label>
                  )}

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHabitId(h.id);
                        setEditingHabitName(h.name);
                      }}
                      aria-label={`Edit habit ${h.name}`}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                    >
                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                    </button>
                    {!h.is_default && (
                      <button
                        type="button"
                        onClick={() => handleDeleteHabit(h.id)}
                        aria-label={`Delete habit ${h.name}`}
                        className="p-1 text-[var(--text-secondary)] hover:text-[#FF647C]"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* MODULE C: ANALYTICS */}
        <section className="sf-card p-5 space-y-5" aria-labelledby="analytics-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="analytics-heading" className="text-lg font-bold flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#65B7FF]" aria-hidden="true" />
                <span>Learning Analytics</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Live charts computed exclusively from your persisted database records.
              </p>
            </div>
            <div className="flex gap-1.5 bg-[var(--bg-secondary)] p-1 rounded-xl border border-[var(--border-subtle)]">
              {[
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
                { id: 'all', label: 'All' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeAnalyticsRange(opt.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    analyticsRange === opt.id
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Track progress bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(analytics?.tracks || []).map((t) => (
              <div key={t.id} className="sf-elevated p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">{t.name}</span>
                  <span style={{ color: TRACK_COLORS[t.id] }} className="font-bold">
                    {t.pct}%
                  </span>
                </div>
                <div className="sf-progress-track h-1.5">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${t.pct}%`, backgroundColor: TRACK_COLORS[t.id] }}
                  />
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {t.completed}/{t.total} completed · {t.active} active
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Daily Study Hours Chart */}
            <div className="sf-elevated p-4">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-3">Daily Study Hours</h3>
              <div className="h-52">
                {!analytics || analytics.dailyStudyHours.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Complete tasks or log topic minutes to populate study hours.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.dailyStudyHours}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#25344A" />
                      <XAxis dataKey="date" stroke="#9AA9BD" fontSize={11} />
                      <YAxis stroke="#9AA9BD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#111A29', borderColor: '#25344A', borderRadius: 10, fontSize: 12 }}
                      />
                      <Area type="monotone" dataKey="hours" stroke="#398BFF" fill="#398BFF33" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Completed vs Missed Tasks Chart */}
            <div className="sf-elevated p-4">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-3">Completed vs Missed Tasks</h3>
              <div className="h-52">
                {!analytics || analytics.taskSeries.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Task history will chart here as you work through daily missions.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.taskSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#25344A" />
                      <XAxis dataKey="date" stroke="#9AA9BD" fontSize={11} />
                      <YAxis stroke="#9AA9BD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#111A29', borderColor: '#25344A', borderRadius: 10, fontSize: 12 }}
                      />
                      <Bar dataKey="completed" fill="#35C98B" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="missed" fill="#FF647C" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Habit Consistency Chart */}
            <div className="sf-elevated p-4">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-3">Habit Consistency (%)</h3>
              <div className="h-52">
                {!analytics || analytics.habitConsistency.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Toggle daily habits to track consistency trends.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.habitConsistency}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#25344A" />
                      <XAxis dataKey="date" stroke="#9AA9BD" fontSize={11} />
                      <YAxis domain={[0, 100]} stroke="#9AA9BD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#111A29', borderColor: '#25344A', borderRadius: 10, fontSize: 12 }}
                      />
                      <Area type="monotone" dataKey="pct" stroke="#35C98B" fill="#35C98B33" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Water & Weekly Study Summary */}
            <div className="sf-elevated p-4">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-3">Water History (Glasses)</h3>
              <div className="h-52">
                {!analytics || analytics.waterHistory.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Log daily water intake to view hydration trends.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.waterHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#25344A" />
                      <XAxis dataKey="date" stroke="#9AA9BD" fontSize={11} />
                      <YAxis stroke="#9AA9BD" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#111A29', borderColor: '#25344A', borderRadius: 10, fontSize: 12 }}
                      />
                      <Bar dataKey="glasses" fill="#65B7FF" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* MODULE E: NOTES PAD SHORTCUT */}
        <section className="sf-card p-5 space-y-3" aria-labelledby="notes-shortcut-heading">
          <div className="flex items-center justify-between">
            <h2 id="notes-shortcut-heading" className="text-base font-bold flex items-center gap-2">
              <StickyNote className="w-4 h-4 text-[#F3B84B]" aria-hidden="true" />
              <span>Notes Pad Shortcut</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateSection('notes')}
              className="text-xs text-[#65B7FF] hover:underline flex items-center gap-1"
            >
              <span>Open Full Notes Workspace</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <form onSubmit={handleQuickNote} className="space-y-2.5">
            <input
              type="text"
              required
              value={quickNoteTitle}
              onChange={(e) => setQuickNoteTitle(e.target.value)}
              placeholder="Quick note title (e.g., Dijkstra vs Bellman-Ford)..."
              aria-label="Quick note title"
              className="sf-input w-full text-xs"
            />
            <textarea
              rows={3}
              value={quickNoteBody}
              onChange={(e) => setQuickNoteBody(e.target.value)}
              placeholder="Capture markdown notes, code snippets, or interview takeaways..."
              aria-label="Quick note content"
              className="sf-input w-full text-xs"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={savingQuickNote} className="sf-btn-primary px-4 py-2 text-xs">
                {savingQuickNote ? 'Saving...' : 'Save Quick Note'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* MODULE D: RIGHT-SIDE LEARNING ROADMAP PANEL */}
      <aside className="sf-card p-5 space-y-5 xl:sticky xl:top-20" aria-label="Learning Roadmap">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-[#65B7FF] font-semibold">Learning Roadmap</div>
          <h2 className="text-base font-bold mt-1">{roadmapSummary.stage}</h2>
        </div>

        <div className="space-y-2.5">
          {roadmapSummary.current && (
            <button
              type="button"
              onClick={() => onNavigateToTopic(roadmapSummary.current!.track_id, roadmapSummary.current!.id)}
              className="w-full text-left sf-elevated p-3 border-[#398BFF]/40 hover:border-[#65B7FF] transition"
            >
              <div className="text-[10px] uppercase tracking-wider text-[#65B7FF] font-semibold">Current Topic</div>
              <div className="text-sm font-semibold mt-0.5">{roadmapSummary.current.name}</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {TRACK_LABELS[roadmapSummary.current.track_id]} · {roadmapSummary.current.module_name}
              </div>
            </button>
          )}

          {roadmapSummary.nextTopic && (
            <button
              type="button"
              onClick={() => onNavigateToTopic(roadmapSummary.nextTopic!.track_id, roadmapSummary.nextTopic!.id)}
              className="w-full text-left sf-elevated p-3 hover:border-[#398BFF]/50 transition"
            >
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">Next Topic</div>
              <div className="text-sm font-semibold mt-0.5">{roadmapSummary.nextTopic.name}</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {TRACK_LABELS[roadmapSummary.nextTopic.track_id]} · {roadmapSummary.nextTopic.module_name}
              </div>
            </button>
          )}
        </div>

        {/* Track-wise Progress */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">Track-wise Progress</div>
          {(analytics?.tracks || []).map((t) => (
            <div key={t.id} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>{t.name}</span>
                <span className="text-[var(--text-secondary)]">
                  {t.completed}/{t.total} ({t.pct}%)
                </span>
              </div>
              <div className="sf-progress-track h-1.5">
                <div className="h-full rounded-full" style={{ width: `${t.pct}%`, backgroundColor: TRACK_COLORS[t.id] }} />
              </div>
            </div>
          ))}
        </div>

        {/* Weekly Plan & Upcoming Topics */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">Upcoming Topics (Click to Open)</div>
          <div className="space-y-1.5">
            {roadmapSummary.upcoming.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onNavigateToTopic(t.track_id, t.id)}
                className="w-full text-left px-2.5 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--bg-elevated)] text-xs flex items-center justify-between gap-2 transition"
              >
                <span className="truncate">{t.name}</span>
                <span className="text-[10px] text-[var(--text-secondary)] shrink-0">{t.track_id.toUpperCase()}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Completed & Milestones */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Recently Completed ({roadmapSummary.completed.length})
          </div>
          {roadmapSummary.completed.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">Topics you complete will appear here.</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {roadmapSummary.completed.slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onNavigateToTopic(t.track_id, t.id)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#35C98B]/10 text-[#35C98B] text-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {roadmapSummary.dueRevs.length > 0 && (
          <div className="p-3 rounded-xl bg-[#F3B84B]/12 border border-[#F3B84B]/35 space-y-1.5">
            <div className="text-xs font-semibold text-[#F3B84B] flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upcoming Milestones / Revisions ({roadmapSummary.dueRevs.length})</span>
            </div>
            {roadmapSummary.dueRevs.slice(0, 3).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onNavigateToTopic(r.track_id, r.topic_id)}
                className="block w-full text-left text-xs text-[var(--text-main)] hover:underline truncate"
              >
                • {r.topic_name} (due {r.next_revision_date})
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* Task Add/Edit Modal (<dialog>) */}
      <dialog ref={taskModalRef} aria-labelledby="task-modal-title" closedby="any" className="w-full max-w-lg">
        <form onSubmit={saveTaskModal} className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h1 id="task-modal-title" className="text-base font-bold">
              {editingTask ? 'Edit Daily Task' : 'Add Daily Task'}
            </h1>
            <button
              type="button"
              onClick={() => taskModalRef.current?.close()}
              aria-label="Close task dialog"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {!editingTask && (
            <div>
              <label htmlFor="tm-track" className="block text-xs text-[var(--text-secondary)] mb-1">
                Track
              </label>
              <select
                id="tm-track"
                value={taskTrack}
                onChange={(e) => setTaskTrack(e.target.value as TrackId)}
                className="sf-input w-full text-sm"
              >
                <option value="ai">AI</option>
                <option value="java">JAVA</option>
                <option value="web">Web Development</option>
                <option value="other">OTHER</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="tm-title" className="block text-xs text-[var(--text-secondary)] mb-1">
              Task Title
            </label>
            <input
              id="tm-title"
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="sf-input w-full text-sm"
            />
          </div>
          <div>
            <label htmlFor="tm-desc" className="block text-xs text-[var(--text-secondary)] mb-1">
              Description
            </label>
            <textarea
              id="tm-desc"
              rows={3}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              className="sf-input w-full text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tm-mins" className="block text-xs text-[var(--text-secondary)] mb-1">
                Duration (mins)
              </label>
              <input
                id="tm-mins"
                type="number"
                min={5}
                max={360}
                value={taskMins}
                onChange={(e) => setTaskMins(Number(e.target.value))}
                className="sf-input w-full text-sm"
              />
            </div>
            <div>
              <label htmlFor="tm-prio" className="block text-xs text-[var(--text-secondary)] mb-1">
                Priority
              </label>
              <select
                id="tm-prio"
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}
                className="sf-input w-full text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          {editingTask && (
            <div>
              <label htmlFor="tm-notes" className="block text-xs text-[var(--text-secondary)] mb-1">
                Task Notes
              </label>
              <textarea
                id="tm-notes"
                rows={2}
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                className="sf-input w-full text-sm"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => taskModalRef.current?.close()} className="sf-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="sf-btn-primary px-4 py-2 text-xs">
              Save Task
            </button>
          </div>
        </form>
      </dialog>

      {/* End-of-Day Review Modal (<dialog>) */}
      <dialog ref={reviewDialogRef} aria-labelledby="review-modal-title" closedby="any" className="w-full max-w-lg">
        <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h1 id="review-modal-title" className="text-base font-bold">
              End-of-Day Assessment · Day {dayNumber}
            </h1>
            <button
              type="button"
              onClick={() => reviewDialogRef.current?.close()}
              aria-label="Close review dialog"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rev-energy" className="block text-xs text-[var(--text-secondary)] mb-1">
                Energy (1-5)
              </label>
              <input
                id="rev-energy"
                type="number"
                min={1}
                max={5}
                value={energyRating}
                onChange={(e) => setEnergyRating(Number(e.target.value))}
                className="sf-input w-full text-sm"
              />
            </div>
            <div>
              <label htmlFor="rev-focus" className="block text-xs text-[var(--text-secondary)] mb-1">
                Focus (1-5)
              </label>
              <input
                id="rev-focus"
                type="number"
                min={1}
                max={5}
                value={focusRating}
                onChange={(e) => setFocusRating(Number(e.target.value))}
                className="sf-input w-full text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="rev-refl" className="block text-xs text-[var(--text-secondary)] mb-1">
              What did you learn today?
            </label>
            <textarea
              id="rev-refl"
              required
              rows={3}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="Summarize wins, solved problems, and concepts mastered..."
              className="sf-input w-full text-sm"
            />
          </div>
          <div>
            <label htmlFor="rev-block" className="block text-xs text-[var(--text-secondary)] mb-1">
              Blockers / Difficult topics
            </label>
            <input
              id="rev-block"
              type="text"
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="Optional blockers for tomorrow's AI adaptation..."
              className="sf-input w-full text-sm"
            />
          </div>

          {reviewResult && (
            <div className="sf-elevated p-3 text-xs space-y-1.5 border-[#35C98B]/40">
              <div className="font-semibold text-[#35C98B]">AI Assessment &amp; Tomorrow&apos;s Focus</div>
              <p className="text-[var(--text-main)]">{reviewResult.feedback}</p>
              {reviewResult.nextGoal && (
                <p className="text-[var(--text-secondary)]">Suggested Next Day Goal: {reviewResult.nextGoal}</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => reviewDialogRef.current?.close()} className="sf-btn-secondary px-4 py-2 text-xs">
              Close
            </button>
            <button type="submit" disabled={submittingReview} className="sf-btn-primary px-4 py-2 text-xs">
              {submittingReview ? 'Analyzing...' : 'Save Review & Preview Tomorrow'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
