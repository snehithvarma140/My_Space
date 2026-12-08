import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Search,
  CheckCircle2,
  Clock,
  ExternalLink,
  Bot,
  FolderGit2,
  Code2,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useToast } from './ToastProvider';
import type {
  CodingProblem,
  ProjectItem,
  RevisionItem,
  SyllabusTopic,
  TopicStatus,
  TrackId,
  TutorMode,
} from '../types/skillforge';

const STATUS_META: Record<TopicStatus, { label: string; color: string }> = {
  not_started: { label: 'Not started', color: '#9AA9BD' },
  learning: { label: 'Learning', color: '#65B7FF' },
  practicing: { label: 'Practicing', color: '#F3B84B' },
  completed: { label: 'Completed', color: '#35C98B' },
  needs_revision: { label: 'Needs revision', color: '#FF647C' },
};

const TRACK_TITLES: Record<TrackId, { title: string; subtitle: string }> = {
  ai: {
    title: 'AI Engineering & Data Science',
    subtitle: 'Python → Data Science → Mathematics → ML → Deep Learning → NLP → LLMs → GenAI → Agentic AI → Production',
  },
  java: {
    title: 'JAVA & Data Structures / Algorithms',
    subtitle: 'Java Fundamentals → OOP → Advanced Java → Complete DSA → Placement Practice & Problem Tracker',
  },
  web: {
    title: 'Web Development',
    subtitle: 'HTML → CSS → JavaScript → React → Tailwind → Backend → Databases → Full Stack → Testing & Deployment',
  },
  other: {
    title: 'OTHER — Core Computer Science',
    subtitle: 'OOP → DBMS → SQL → Operating Systems → Computer Networks → Software Eng → Dev Tools → Cloud/DevOps → System Design → Placement Prep',
  },
};

interface TrackSectionViewProps {
  trackId: TrackId;
  topics: SyllabusTopic[];
  focusedTopicId: string | null;
  onSelectTopicId: (id: string | null) => void;
  projects: ProjectItem[];
  problems: CodingProblem[];
  revisions: RevisionItem[];
  onRefreshAll: () => Promise<void>;
  onOpenTutorWithTopic: (mode: TutorMode, trackId: TrackId, topicId: string) => void;
}

export function TrackSectionView({
  trackId,
  topics,
  focusedTopicId,
  onSelectTopicId,
  projects,
  problems,
  revisions,
  onRefreshAll,
  onOpenTutorWithTopic,
}: TrackSectionViewProps) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus>('all');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [topicNotesDraft, setTopicNotesDraft] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);

  // DSA Problem form
  const [probTitle, setProbTitle] = useState('');
  const [probUrl, setProbUrl] = useState('');
  const [probPlatform, setProbPlatform] = useState('LeetCode');
  const [probTopic, setProbTopic] = useState('Arrays');
  const [probDiff, setProbDiff] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [probFilter, setProbFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');

  // Project add form
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');

  const trackTopics = useMemo(() => topics.filter((t) => t.track_id === trackId), [topics, trackId]);

  const modules = useMemo(() => {
    const map = new Map<string, SyllabusTopic[]>();
    for (const t of trackTopics) {
      const matchesQuery =
        !search.trim() ||
        `${t.name} ${t.module_name} ${t.subtopics.join(' ')}`.toLowerCase().includes(search.trim().toLowerCase());
      const matchesStatus = statusFilter === 'all' || t.progress_status === statusFilter;
      if (!matchesQuery || !matchesStatus) continue;
      const list = map.get(t.module_name) || [];
      list.push(t);
      map.set(t.module_name, list);
    }
    return Array.from(map.entries());
  }, [trackTopics, search, statusFilter]);

  const selectedTopic = useMemo(
    () => trackTopics.find((t) => t.id === focusedTopicId) || trackTopics[0] || null,
    [trackTopics, focusedTopicId],
  );

  useEffect(() => {
    if (selectedTopic) {
      setTopicNotesDraft(selectedTopic.user_notes || '');
      setExpandedModules((prev) => ({ ...prev, [selectedTopic.module_name]: true }));
    }
  }, [selectedTopic?.id]);

  // Expand first module by default
  useEffect(() => {
    if (modules.length > 0 && Object.keys(expandedModules).length === 0) {
      setExpandedModules({ [modules[0][0]]: true });
    }
  }, [trackId]);

  const completedCount = trackTopics.filter((t) => t.progress_status === 'completed').length;
  const pct = trackTopics.length > 0 ? Math.round((completedCount / trackTopics.length) * 100) : 0;

  const updateTopic = async (
    topic: SyllabusTopic,
    patch: { status?: TopicStatus; confidence?: number; addMinutes?: number; notes?: string },
  ) => {
    setSavingTopic(true);
    try {
      await apiRequest(`/api/syllabus/topics/${topic.id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: patch.status ?? topic.progress_status,
          confidence: patch.confidence ?? topic.confidence,
          addMinutes: patch.addMinutes,
          notes: patch.notes ?? topicNotesDraft,
        }),
      });
      await onRefreshAll();
      pushToast(`Updated "${topic.name}"`, 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setSavingTopic(false);
    }
  };

  const handleCompleteRevision = async (rev: RevisionItem, confidence: number) => {
    try {
      await apiRequest(`/api/revisions/${rev.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ confidence }),
      });
      await onRefreshAll();
      pushToast('Revision logged & next spaced review scheduled.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleAddProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probTitle.trim()) return;
    try {
      await apiRequest('/api/dsa', {
        method: 'POST',
        body: JSON.stringify({
          title: probTitle.trim(),
          url: probUrl.trim(),
          platform: probPlatform,
          topic: probTopic,
          difficulty: probDiff,
          status: 'todo',
        }),
      });
      setProbTitle('');
      setProbUrl('');
      await onRefreshAll();
      pushToast('DSA problem added to tracker.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleLoadStarterSheet = async () => {
    try {
      const res = await apiRequest<{ added: number; message?: string }>('/api/dsa/starter-sheet', { method: 'POST' });
      await onRefreshAll();
      pushToast(res.added ? `Loaded ${res.added} starter DSA problems.` : res.message || 'Already loaded.', 'info');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleUpdateProblem = async (id: string, patch: Partial<CodingProblem>) => {
    try {
      await apiRequest(`/api/dsa/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: patch.status,
          attemptCount: patch.attempt_count,
          timeTakenMinutes: patch.time_taken_minutes,
          notes: patch.notes,
        }),
      });
      await onRefreshAll();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projTitle.trim()) return;
    try {
      await apiRequest('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ trackId, title: projTitle.trim(), description: projDesc.trim() }),
      });
      setProjTitle('');
      setProjDesc('');
      await onRefreshAll();
      pushToast('Project added.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleUpdateProject = async (p: ProjectItem, status: ProjectItem['status']) => {
    try {
      await apiRequest(`/api/projects/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          progressPct: status === 'completed' ? 100 : status === 'in_progress' ? 50 : 0,
        }),
      });
      await onRefreshAll();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const trackProjects = projects.filter((p) => p.track_id === trackId);
  const selectedRevision = selectedTopic ? revisions.find((r) => r.topic_id === selectedTopic.id) : null;
  const filteredProblems = problems.filter((p) => probFilter === 'all' || p.difficulty === probFilter);

  return (
    <div className="space-y-6">
      {/* Track Header */}
      <section className="sf-card p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">{TRACK_TITLES[trackId].title}</h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">{TRACK_TITLES[trackId].subtitle}</p>
          </div>
          <div className="min-w-[200px]">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[var(--text-secondary)]">Track Completion</span>
              <span className="font-bold text-[#65B7FF]">
                {completedCount}/{trackTopics.length} ({pct}%)
              </span>
            </div>
            <div className="sf-progress-track h-2">
              <div className="sf-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${trackTopics.length} topics in ${TRACK_TITLES[trackId].title}...`}
              aria-label="Search syllabus topics"
              className="sf-input w-full pl-9 text-xs sm:text-sm"
            />
          </div>
          <select
            aria-label="Filter topics by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="sf-input text-xs sm:text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="not_started">Not started</option>
            <option value="learning">Learning</option>
            <option value="practicing">Practicing</option>
            <option value="completed">Completed</option>
            <option value="needs_revision">Needs revision</option>
          </select>
        </div>
      </section>

      {/* Syllabus Accordion + Topic Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] gap-6 items-start">
        <div className="space-y-3">
          {modules.length === 0 ? (
            <div className="sf-card p-8 text-center text-sm text-[var(--text-secondary)]">
              No syllabus topics match your current filter.
            </div>
          ) : (
            modules.map(([modName, modTopics]) => {
              const isOpen = Boolean(expandedModules[modName]) || Boolean(search.trim());
              const modDone = modTopics.filter((t) => t.progress_status === 'completed').length;
              return (
                <section key={modName} className="sf-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedModules((prev) => ({ ...prev, [modName]: !isOpen }))}
                    aria-expanded={isOpen}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)] text-left transition"
                  >
                    <div className="flex items-center gap-2.5">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[#65B7FF]" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                      )}
                      <span className="text-sm font-bold">{modName}</span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {modDone}/{modTopics.length} completed
                    </span>
                  </button>

                  {isOpen && (
                    <div className="p-2.5 space-y-1">
                      {modTopics.map((topic) => {
                        const meta = STATUS_META[topic.progress_status];
                        const isSelected = selectedTopic?.id === topic.id;
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => onSelectTopicId(topic.id)}
                            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-3 transition ${
                              isSelected
                                ? 'bg-[#398BFF]/15 border border-[#398BFF]/50'
                                : 'hover:bg-[var(--bg-elevated)] border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span className="text-xs sm:text-sm font-medium truncate">{topic.name}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-[11px]">
                              {topic.time_spent_minutes > 0 && (
                                <span className="text-[var(--text-secondary)]">{topic.time_spent_minutes}m</span>
                              )}
                              <span style={{ color: meta.color }}>{meta.label}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>

        {/* Topic Workspace Inspector */}
        {selectedTopic && (
          <aside className="sf-card p-5 space-y-4 lg:sticky lg:top-20" aria-label="Topic details">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#65B7FF] font-semibold">
                {selectedTopic.module_name} · {selectedTopic.difficulty}
              </div>
              <h2 className="text-lg font-bold mt-1">{selectedTopic.name}</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">{selectedTopic.description}</p>
            </div>

            {/* Status & Confidence */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="topic-status-sel" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Status
                </label>
                <select
                  id="topic-status-sel"
                  value={selectedTopic.progress_status}
                  disabled={savingTopic}
                  onChange={(e) => updateTopic(selectedTopic, { status: e.target.value as TopicStatus })}
                  className="sf-input w-full text-xs"
                >
                  <option value="not_started">Not started</option>
                  <option value="learning">Learning</option>
                  <option value="practicing">Practicing</option>
                  <option value="completed">Completed</option>
                  <option value="needs_revision">Needs revision</option>
                </select>
              </div>
              <div>
                <label htmlFor="topic-conf-sel" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Confidence (1–5)
                </label>
                <select
                  id="topic-conf-sel"
                  value={selectedTopic.confidence}
                  disabled={savingTopic}
                  onChange={(e) => updateTopic(selectedTopic, { confidence: Number(e.target.value) })}
                  className="sf-input w-full text-xs"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Time Spent & Tutor Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2 sf-elevated p-3">
              <div className="text-xs flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#65B7FF]" aria-hidden="true" />
                <span>
                  Time spent: <strong>{selectedTopic.time_spent_minutes}m</strong>
                </span>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => updateTopic(selectedTopic, { addMinutes: 15 })}
                  className="sf-btn-secondary px-2 py-1 text-[11px]"
                >
                  +15m
                </button>
                <button
                  type="button"
                  onClick={() => updateTopic(selectedTopic, { addMinutes: 30 })}
                  className="sf-btn-secondary px-2 py-1 text-[11px]"
                >
                  +30m
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTutorWithTopic('learn', trackId, selectedTopic.id)}
                  className="sf-btn-primary px-2.5 py-1 text-[11px] flex items-center gap-1"
                >
                  <Bot className="w-3 h-3" aria-hidden="true" />
                  <span>AI Tutor</span>
                </button>
              </div>
            </div>

            {/* Spaced Revision Status */}
            {selectedRevision && (
              <div className="p-3 rounded-xl bg-[#398BFF]/10 border border-[#398BFF]/30 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1.5 text-[#65B7FF]">
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Spaced Revision</span>
                  </span>
                  <span>Count: {selectedRevision.revision_count}</span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Learned: {selectedRevision.initial_learning_date} · Last: {selectedRevision.last_revision_date || '—'} ·
                  Next: <strong className="text-[var(--text-main)]">{selectedRevision.next_revision_date}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => handleCompleteRevision(selectedRevision, Math.min(5, selectedTopic.confidence + 1))}
                  className="sf-btn-secondary px-3 py-1 text-[11px] w-full"
                >
                  Mark Revision Completed Today
                </button>
              </div>
            )}

            {/* Objectives, Subtopics, Exercises, Resources */}
            <div className="space-y-3 text-xs">
              <div>
                <h3 className="font-semibold text-[var(--text-secondary)] mb-1">Learning Objectives</h3>
                <ul className="list-disc pl-4 space-y-1 text-[var(--text-main)]/90">
                  {selectedTopic.learning_objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-[var(--text-secondary)] mb-1">Subtopics</h3>
                <div className="flex flex-wrap gap-1.5">
                  {selectedTopic.subtopics.map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-[var(--text-secondary)] mb-1">Exercises</h3>
                <ul className="list-disc pl-4 space-y-1">
                  {selectedTopic.exercises.map((ex) => (
                    <li key={ex}>{ex}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-[var(--text-secondary)] mb-1">Resources</h3>
                <div className="space-y-1">
                  {selectedTopic.resources.map((r) => (
                    <a
                      key={r.url}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-[#65B7FF] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{r.title}</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Topic Notes */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <label htmlFor="topic-notes-box" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Topic Study Notes
              </label>
              <textarea
                id="topic-notes-box"
                rows={3}
                value={topicNotesDraft}
                onChange={(e) => setTopicNotesDraft(e.target.value)}
                placeholder="Write key takeaways, syntax gotchas, or revision cues..."
                className="sf-input w-full text-xs"
              />
              <button
                type="button"
                disabled={savingTopic}
                onClick={() => updateTopic(selectedTopic, { notes: topicNotesDraft })}
                className="sf-btn-primary w-full py-2 text-xs"
              >
                Save Topic Notes
              </button>
            </div>

            {selectedTopic.completed_at && (
              <div className="text-[11px] text-[#35C98B] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Completed on {selectedTopic.completed_at.slice(0, 10)}</span>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* JAVA SECTION: DSA PROBLEM TRACKER */}
      {trackId === 'java' && (
        <section className="sf-card p-5 space-y-4" aria-labelledby="dsa-tracker-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="dsa-tracker-heading" className="text-lg font-bold flex items-center gap-2">
                <Code2 className="w-5 h-5 text-[#398BFF]" aria-hidden="true" />
                <span>DSA Placement Problem Tracker</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Track problem URL, platform, topic, difficulty, attempts, time taken, notes, and revision dates.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter DSA problems by difficulty"
                value={probFilter}
                onChange={(e) => setProbFilter(e.target.value as typeof probFilter)}
                className="sf-input text-xs"
              >
                <option value="all">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              {problems.length === 0 && (
                <button type="button" onClick={handleLoadStarterSheet} className="sf-btn-secondary px-3 py-1.5 text-xs">
                  Load Starter DSA Sheet
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleAddProblem} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <input
              type="text"
              required
              value={probTitle}
              onChange={(e) => setProbTitle(e.target.value)}
              placeholder="Problem title (e.g., LRU Cache)"
              aria-label="Problem title"
              className="sf-input text-xs sm:col-span-2"
            />
            <input
              type="url"
              value={probUrl}
              onChange={(e) => setProbUrl(e.target.value)}
              placeholder="Problem URL"
              aria-label="Problem URL"
              className="sf-input text-xs"
            />
            <input
              type="text"
              value={probPlatform}
              onChange={(e) => setProbPlatform(e.target.value)}
              placeholder="Platform"
              aria-label="Platform"
              className="sf-input text-xs"
            />
            <input
              type="text"
              value={probTopic}
              onChange={(e) => setProbTopic(e.target.value)}
              placeholder="Topic"
              aria-label="DSA topic"
              className="sf-input text-xs"
            />
            <div className="flex gap-1.5">
              <select
                aria-label="Difficulty"
                value={probDiff}
                onChange={(e) => setProbDiff(e.target.value as typeof probDiff)}
                className="sf-input text-xs flex-1"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <button type="submit" className="sf-btn-primary px-3 text-xs">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span className="visually-hidden">Add problem</span>
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <caption className="visually-hidden">DSA Coding Problems Tracker</caption>
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th scope="col" className="py-2.5 pr-3">Problem</th>
                  <th scope="col" className="py-2.5 pr-3">Platform</th>
                  <th scope="col" className="py-2.5 pr-3">Topic</th>
                  <th scope="col" className="py-2.5 pr-3">Difficulty</th>
                  <th scope="col" className="py-2.5 pr-3">Attempts</th>
                  <th scope="col" className="py-2.5 pr-3">Time (m)</th>
                  <th scope="col" className="py-2.5 pr-3">Status</th>
                  <th scope="col" className="py-2.5 pr-3">Revision</th>
                </tr>
              </thead>
              <tbody>
                {filteredProblems.map((p) => (
                  <tr key={p.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2.5 pr-3 font-medium">
                      {p.url ? (
                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-[#65B7FF] hover:underline">
                          {p.title}
                        </a>
                      ) : (
                        p.title
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{p.platform}</td>
                    <td className="py-2.5 pr-3">{p.topic}</td>
                    <td className="py-2.5 pr-3 capitalize">
                      <span
                        className={
                          p.difficulty === 'easy'
                            ? 'text-[#35C98B]'
                            : p.difficulty === 'medium'
                              ? 'text-[#F3B84B]'
                              : 'text-[#FF647C]'
                        }
                      >
                        {p.difficulty}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        min={0}
                        max={99}
                        aria-label={`Attempts for ${p.title}`}
                        value={p.attempt_count}
                        onChange={(e) => handleUpdateProblem(p.id, { attempt_count: Number(e.target.value) })}
                        className="sf-input w-14 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        min={0}
                        max={300}
                        aria-label={`Time taken for ${p.title}`}
                        value={p.time_taken_minutes}
                        onChange={(e) => handleUpdateProblem(p.id, { time_taken_minutes: Number(e.target.value) })}
                        className="sf-input w-16 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`Status for ${p.title}`}
                        value={p.status}
                        onChange={(e) => handleUpdateProblem(p.id, { status: e.target.value as CodingProblem['status'] })}
                        className="sf-input py-1 text-xs"
                      >
                        <option value="todo">Todo</option>
                        <option value="attempted">Attempted</option>
                        <option value="solved">Solved</option>
                        <option value="revisit">Revisit</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{p.revision_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* AI & WEB PROJECT TRACKER */}
      {(trackId === 'ai' || trackId === 'web') && (
        <section className="sf-card p-5 space-y-4" aria-labelledby="project-tracker-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="project-tracker-heading" className="text-lg font-bold flex items-center gap-2">
              <FolderGit2 className="w-5 h-5 text-[#35C98B]" aria-hidden="true" />
              <span>{trackId === 'ai' ? 'AI Project Tracker' : 'Web Development Projects'}</span>
            </h2>
          </div>

          <form onSubmit={handleAddProject} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              placeholder="New project title..."
              aria-label="New project title"
              className="sf-input text-xs"
            />
            <input
              type="text"
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Short project goal..."
              aria-label="New project description"
              className="sf-input text-xs"
            />
            <button type="submit" className="sf-btn-secondary px-3 py-2 text-xs flex items-center justify-center gap-1">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Project</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {trackProjects.map((proj) => (
              <article key={proj.id} className="sf-elevated p-4 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold">{proj.title}</h3>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        proj.status === 'completed'
                          ? 'bg-[#35C98B]/15 text-[#35C98B]'
                          : proj.status === 'in_progress'
                            ? 'bg-[#398BFF]/20 text-[#65B7FF]'
                            : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {proj.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{proj.description}</p>
                </div>
                <div className="space-y-2 pt-2">
                  <div className="sf-progress-track h-1.5">
                    <div className="sf-progress-fill" style={{ width: `${proj.progress_pct}%` }} />
                  </div>
                  <select
                    aria-label={`Project status for ${proj.title}`}
                    value={proj.status}
                    onChange={(e) => handleUpdateProject(proj, e.target.value as ProjectItem['status'])}
                    className="sf-input w-full text-xs py-1"
                  >
                    <option value="planned">Planned</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
