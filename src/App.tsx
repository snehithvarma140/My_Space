import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ToastProvider, useToast } from './components/ToastProvider';
import { AppShell } from './components/AppShell';
import { TrackSectionView } from './components/TrackSectionView';
import { NotesView } from './components/NotesView';
import { AiTutorDialog } from './components/AiTutorDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { apiRequest } from './lib/api';
import type {
  AnalyticsData,
  CodingProblem,
  DailyPlan,
  DailyTask,
  ExerciseItem,
  HabitItem,
  LearningCycle,
  NoteItem,
  NotificationItem,
  ProjectItem,
  ResourceItem,
  RevisionItem,
  SectionId,
  SyllabusTopic,
  TrackId,
  TutorMode,
  UserProfile,
  UserSettings,
} from './types/skillforge';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then(({ DashboardView: view }) => ({ default: view })),
);

function SkillForgeAppInner() {
  const { pushToast } = useToast();
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [keyStatus, setKeyStatus] = useState({
    geminiConfigured: false,
    openaiConfigured: false,
    youtubeConfigured: false,
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [activeSection, setActiveSection] = useState<SectionId>('dashboard');
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Domain state
  const [activeCycle, setActiveCycle] = useState<LearningCycle | null>(null);
  const [archivedCycles, setArchivedCycles] = useState<LearningCycle[]>([]);
  const [dayNumber, setDayNumber] = useState(0);
  const [localDate, setLocalDate] = useState('');
  const [todayPlan, setTodayPlan] = useState<DailyPlan | null>(null);
  const [todayTasks, setTodayTasks] = useState<DailyTask[]>([]);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [problems, setProblems] = useState<CodingProblem[]>([]);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);

  const [water, setWater] = useState({ glasses: 0, goal_glasses: 8 });
  const [waterHistory, setWaterHistory] = useState<Array<{ log_date: string; glasses: number; goal_glasses: number }>>([]);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [weekExerciseSummary, setWeekExerciseSummary] = useState({ weekly_minutes: 0, weekly_sessions: 0 });

  const [analyticsRange, setAnalyticsRange] = useState('30d');
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);

  // Modals
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const tutorDialogRef = useRef<HTMLDialogElement>(null);
  const [tutorInit, setTutorInit] = useState<{ mode: TutorMode; trackId: TrackId | null; topicId: string | null }>({
    mode: 'learn',
    trackId: null,
    topicId: null,
  });

  // Apply theme to <html>
  useEffect(() => {
    const theme = settings?.theme || 'dark';
    const root = document.documentElement;
    if (theme === 'system') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const apply = () => root.setAttribute('data-theme', mql.matches ? 'dark' : 'light');
      apply();
      mql.addEventListener('change', apply);
      return () => mql.removeEventListener('change', apply);
    }
    root.setAttribute('data-theme', theme);
  }, [settings?.theme]);

  const loadAnalytics = useCallback(async (range: string) => {
    const res = await apiRequest<AnalyticsData>(`/api/analytics?range=${encodeURIComponent(range)}`);
    setAnalytics(res);
  }, []);

  const refreshNotesOnly = useCallback(async () => {
    const res = await apiRequest<{ notes: NoteItem[] }>('/api/notes');
    setNotes(res.notes);
  }, []);

  const loadAll = useCallback(async () => {
    setLoadingData(true);
    setLoadError('');
    try {
      const [settingsRes, cycleRes, syllabusRes, healthRes, notesRes, dsaRes, projRes, revRes, discRes, analyticsRes] =
        await Promise.all([
          apiRequest<{
            profile: UserProfile;
            settings: UserSettings;
            keyStatus: { geminiConfigured: boolean; openaiConfigured: boolean; youtubeConfigured: boolean };
            notifications: NotificationItem[];
          }>('/api/settings'),
          apiRequest<{
            activeCycle: LearningCycle | null;
            archivedCycles: LearningCycle[];
            dayNumber: number;
            localDate: string;
            todayPlan: DailyPlan | null;
            todayTasks: DailyTask[];
          }>('/api/cycles/current'),
          apiRequest<{ topics: SyllabusTopic[] }>('/api/syllabus'),
          apiRequest<{
            water: { glasses: number; goal_glasses: number };
            waterHistory: Array<{ log_date: string; glasses: number; goal_glasses: number }>;
            habits: HabitItem[];
            exercises: ExerciseItem[];
            weekExerciseSummary: { weekly_minutes: number; weekly_sessions: number };
          }>('/api/health/today'),
          apiRequest<{ notes: NoteItem[] }>('/api/notes'),
          apiRequest<{ problems: CodingProblem[] }>('/api/dsa'),
          apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
          apiRequest<{ revisions: RevisionItem[] }>('/api/revisions'),
          apiRequest<{ resources: ResourceItem[] }>('/api/discovery/resources'),
          apiRequest<AnalyticsData>(`/api/analytics?range=${encodeURIComponent(analyticsRange)}`),
        ]);

      setUser(settingsRes.profile);
      setSettings(settingsRes.settings);
      setKeyStatus(settingsRes.keyStatus);
      setNotifications(settingsRes.notifications);

      setActiveCycle(cycleRes.activeCycle);
      setArchivedCycles(cycleRes.archivedCycles);
      setDayNumber(cycleRes.dayNumber);
      setLocalDate(cycleRes.localDate);
      setTodayPlan(cycleRes.todayPlan);
      setTodayTasks(cycleRes.todayTasks);

      setTopics(syllabusRes.topics);
      setWater(healthRes.water);
      setWaterHistory(healthRes.waterHistory);
      setHabits(healthRes.habits);
      setExercises(healthRes.exercises);
      setWeekExerciseSummary(healthRes.weekExerciseSummary);
      setNotes(notesRes.notes);
      setProblems(dsaRes.problems);
      setProjects(projRes.projects);
      setRevisions(revRes.revisions);
      setResources(discRes.resources);
      setAnalytics(analyticsRes);
    } catch (err) {
      setLoadError((err as Error).message);
      pushToast((err as Error).message, 'error');
    } finally {
      setLoadingData(false);
      setWorkspaceLoaded(true);
    }
  }, [analyticsRange, pushToast]);

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (user) {
      loadAnalytics(analyticsRange).catch((err: Error) => pushToast(err.message, 'error'));
    }
  }, [analyticsRange, user, loadAnalytics, pushToast]);

  const handleNavigateToTopic = (trackId: TrackId, topicId: string) => {
    setActiveSection(trackId);
    setFocusedTopicId(topicId);
  };

  const handleOpenTutorWithTopic = (mode: TutorMode, trackId: TrackId, topicId: string) => {
    setTutorInit({ mode, trackId, topicId });
    tutorDialogRef.current?.showModal();
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await apiRequest('/api/settings/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  if (!workspaceLoaded) {
    return (
      <div className="min-h-screen bg-[var(--bg-main)] p-6 space-y-4">
        <div className="sf-skeleton h-14 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <div className="sf-skeleton h-96" />
          <div className="sf-skeleton h-96 lg:col-span-3" />
        </div>
      </div>
    );
  }

  if (!user || !settings) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[var(--bg-main)] p-6 text-center">
        <p className="text-sm text-[var(--text-secondary)]">
          {loadError || 'Unable to load your learning workspace.'}
        </p>
        <button type="button" className="sf-btn-primary px-4 py-2 text-sm" onClick={() => void loadAll()}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={(sec) => setActiveSection(sec)}
      user={user}
      activeCycle={activeCycle}
      dayNumber={dayNumber}
      localDate={localDate}
      overallProgressPct={analytics?.overallProgressPct ?? 0}
      notifications={notifications}
      onOpenSettings={() => settingsDialogRef.current?.showModal()}
      onOpenTutor={() => {
        setTutorInit({ mode: 'learn', trackId: null, topicId: null });
        tutorDialogRef.current?.showModal();
      }}
      onMarkNotificationsRead={handleMarkNotificationsRead}
    >
      {loadingData && topics.length === 0 ? (
        <div className="space-y-4">
          <div className="sf-skeleton h-32 w-full" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sf-skeleton h-24" />
            <div className="sf-skeleton h-24" />
            <div className="sf-skeleton h-24" />
            <div className="sf-skeleton h-24" />
          </div>
          <div className="sf-skeleton h-80 w-full" />
        </div>
      ) : activeSection === 'dashboard' ? (
        <Suspense
          fallback={
            <div className="space-y-4" aria-label="Loading dashboard">
              <div className="sf-skeleton h-32 w-full" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="sf-skeleton h-24" />
                <div className="sf-skeleton h-24" />
                <div className="sf-skeleton h-24" />
                <div className="sf-skeleton h-24" />
              </div>
              <div className="sf-skeleton h-80 w-full" />
            </div>
          }
        >
        <DashboardView
          activeCycle={activeCycle}
          dayNumber={dayNumber}
          localDate={localDate}
          todayPlan={todayPlan}
          todayTasks={todayTasks}
          topics={topics}
          analytics={analytics}
          analyticsRange={analyticsRange}
          onChangeAnalyticsRange={setAnalyticsRange}
          water={water}
          waterHistory={waterHistory}
          habits={habits}
          exercises={exercises}
          weekExerciseSummary={weekExerciseSummary}
          resources={resources}
          revisions={revisions}
          onRefreshAll={loadAll}
          onNavigateToTopic={handleNavigateToTopic}
          onNavigateSection={setActiveSection}
        />
        </Suspense>
      ) : activeSection === 'notes' ? (
        <NotesView notes={notes} topics={topics} onRefreshNotes={refreshNotesOnly} />
      ) : (
        <TrackSectionView
          trackId={activeSection}
          topics={topics}
          focusedTopicId={focusedTopicId}
          onSelectTopicId={setFocusedTopicId}
          projects={projects}
          problems={problems}
          revisions={revisions}
          onRefreshAll={loadAll}
          onOpenTutorWithTopic={handleOpenTutorWithTopic}
        />
      )}

      <AiTutorDialog
        dialogRef={tutorDialogRef}
        initialMode={tutorInit.mode}
        initialTrackId={tutorInit.trackId}
        initialTopicId={tutorInit.topicId}
        topics={topics}
        onRefreshNotes={refreshNotesOnly}
      />

      <SettingsDialog
        dialogRef={settingsDialogRef}
        user={user}
        settings={settings}
        keyStatus={keyStatus}
        activeCycle={activeCycle}
        archivedCycles={archivedCycles}
        onRefreshAll={loadAll}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <SkillForgeAppInner />
    </ToastProvider>
  );
}
