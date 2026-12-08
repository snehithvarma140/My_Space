import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Pin,
  Star,
  Archive,
  Trash2,
  Sparkles,
  Check,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useToast } from './ToastProvider';
import type { NoteItem, SyllabusTopic, TrackId } from '../types/skillforge';

interface NotesViewProps {
  notes: NoteItem[];
  topics: SyllabusTopic[];
  onRefreshNotes: () => Promise<void>;
}

export function NotesView({ notes, topics, onRefreshNotes }: NotesViewProps) {
  const { pushToast } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id || null);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('General');
  const [tagsText, setTagsText] = useState('');
  const [trackId, setTrackId] = useState<string>('');
  const [topicId, setTopicId] = useState<string>('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [previewMode, setPreviewMode] = useState(false);

  const [aiOutput, setAiOutput] = useState<{ action: string; text: string; provider: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const autosaveTimer = useRef<number | null>(null);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (showArchived ? !n.is_archived : n.is_archived) return false;
      if (!q) return true;
      return `${n.title} ${n.content} ${n.category} ${n.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [notes, search, showArchived]);

  const activeNote = useMemo(() => notes.find((n) => n.id === selectedId) || null, [notes, selectedId]);

  useEffect(() => {
    if (!activeNote && filteredNotes.length > 0) {
      setSelectedId(filteredNotes[0].id);
    }
  }, [filteredNotes.length]);

  useEffect(() => {
    if (activeNote) {
      setTitle(activeNote.title);
      setContent(activeNote.content);
      setCategory(activeNote.category);
      setTagsText(activeNote.tags.join(', '));
      setTrackId(activeNote.track_id || '');
      setTopicId(activeNote.topic_id || '');
      setSaveState('saved');
      setAiOutput(null);
    }
  }, [activeNote?.id]);

  const persistNote = async (
    id: string,
    fields: {
      title: string;
      content: string;
      category: string;
      tags: string[];
      trackId: TrackId | null;
      topicId: string | null;
    },
  ) => {
    setSaveState('saving');
    try {
      await apiRequest(`/api/notes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(fields),
      });
      setSaveState('saved');
      await onRefreshNotes();
    } catch (err) {
      setSaveState('idle');
      pushToast((err as Error).message, 'error');
    }
  };

  const scheduleAutosave = (
    nextTitle: string,
    nextContent: string,
    nextCategory: string,
    nextTags: string,
    nextTrack: string,
    nextTopic: string,
  ) => {
    if (!activeNote) return;
    setSaveState('saving');
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    const id = activeNote.id;
    autosaveTimer.current = window.setTimeout(() => {
      const tags = nextTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      persistNote(id, {
        title: nextTitle.trim() || 'Untitled Note',
        content: nextContent,
        category: nextCategory.trim() || 'General',
        tags,
        trackId: (nextTrack as TrackId) || null,
        topicId: nextTopic || null,
      });
    }, 900);
  };

  const handleCreateNote = async () => {
    try {
      const res = await apiRequest<{ note: NoteItem }>('/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Untitled Study Note',
          content: '# Key Takeaways\n\n- [ ] Write summary\n- [ ] Add code snippet\n',
          category: 'Study Note',
          tags: ['revision'],
        }),
      });
      await onRefreshNotes();
      setSelectedId(res.note.id);
      pushToast('Created new note.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleToggleFlag = async (note: NoteItem, flag: 'isPinned' | 'isFavorite' | 'isArchived') => {
    try {
      const map = {
        isPinned: !note.is_pinned,
        isFavorite: !note.is_favorite,
        isArchived: !note.is_archived,
      };
      await apiRequest(`/api/notes/${note.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [flag]: map[flag] }),
      });
      await onRefreshNotes();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await apiRequest(`/api/notes/${id}`, { method: 'DELETE' });
      if (selectedId === id) setSelectedId(null);
      await onRefreshNotes();
      pushToast('Note deleted.', 'info');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleAiTool = async (
    action: 'summarize' | 'simplify' | 'flashcards' | 'quiz' | 'key_concepts' | 'revision_notes',
  ) => {
    if (!activeNote) return;
    setAiLoading(true);
    try {
      const res = await apiRequest<{ result: string; provider: string }>(`/api/notes/${activeNote.id}/ai`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setAiOutput({ action, text: res.result, provider: res.provider });
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const trackTopics = useMemo(
    () => (trackId ? topics.filter((t) => t.track_id === trackId) : topics.slice(0, 60)),
    [topics, trackId],
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-5 items-start">
      {/* Notes List Sidebar */}
      <section className="sf-card p-4 space-y-3" aria-label="Notes list">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-bold flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#65B7FF]" aria-hidden="true" />
            <span>Notes &amp; Knowledge</span>
          </h1>
          <button type="button" onClick={handleCreateNote} className="sf-btn-primary px-3 py-1.5 text-xs flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, tags..."
            aria-label="Search notes"
            className="sf-input w-full pl-8 text-xs"
          />
        </div>

        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`flex-1 py-1.5 rounded-lg font-medium ${
              !showArchived ? 'bg-[#398BFF]/20 text-[#65B7FF]' : 'text-[var(--text-secondary)]'
            }`}
          >
            Active ({notes.filter((n) => !n.is_archived).length})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`flex-1 py-1.5 rounded-lg font-medium ${
              showArchived ? 'bg-[#398BFF]/20 text-[#65B7FF]' : 'text-[var(--text-secondary)]'
            }`}
          >
            Archived ({notes.filter((n) => n.is_archived).length})
          </button>
        </div>

        <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
          {filteredNotes.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] text-center py-6">No notes found. Click New to create one.</p>
          ) : (
            filteredNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  activeNote?.id === n.id
                    ? 'bg-[#398BFF]/15 border-[#398BFF]/50'
                    : 'bg-[var(--bg-elevated)]/60 border-transparent hover:border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{n.title}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {n.is_pinned && <Pin className="w-3 h-3 text-[#65B7FF]" aria-hidden="true" />}
                    {n.is_favorite && <Star className="w-3 h-3 text-[#F3B84B] fill-current" aria-hidden="true" />}
                  </div>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-1 truncate">
                  {n.category} · {n.updated_at.slice(0, 10)}
                </div>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Active Note Editor */}
      <section className="sf-card p-5 space-y-4 min-w-0" aria-label="Note editor">
        {!activeNote ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">Select a note or create a new markdown study note.</p>
            <button type="button" onClick={handleCreateNote} className="sf-btn-primary px-4 py-2 text-xs">
              Create Your First Note
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span className="flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 text-[#35C98B]" aria-hidden="true" />
                  {saveState === 'saving' ? 'Autosaving...' : 'Saved to DB'}
                </span>
                <span>· Created {activeNote.created_at.slice(0, 10)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="sf-btn-secondary px-2.5 py-1.5 text-xs"
                >
                  {previewMode ? 'Edit Markdown' : 'Preview'}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleFlag(activeNote, 'isPinned')}
                  aria-label="Pin note"
                  className={`p-1.5 rounded-lg border border-[var(--border-subtle)] ${
                    activeNote.is_pinned ? 'text-[#65B7FF] bg-[#398BFF]/15' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleFlag(activeNote, 'isFavorite')}
                  aria-label="Favorite note"
                  className={`p-1.5 rounded-lg border border-[var(--border-subtle)] ${
                    activeNote.is_favorite ? 'text-[#F3B84B] bg-[#F3B84B]/15' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleFlag(activeNote, 'isArchived')}
                  aria-label="Archive note"
                  className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                >
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteNote(activeNote.id)}
                  aria-label="Delete note"
                  className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#FF647C]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <input
              type="text"
              value={title}
              aria-label="Note title"
              onChange={(e) => {
                setTitle(e.target.value);
                scheduleAutosave(e.target.value, content, category, tagsText, trackId, topicId);
              }}
              className="sf-input w-full text-base font-bold"
            />

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={category}
                aria-label="Note category"
                placeholder="Category"
                onChange={(e) => {
                  setCategory(e.target.value);
                  scheduleAutosave(title, content, e.target.value, tagsText, trackId, topicId);
                }}
                className="sf-input text-xs"
              />
              <input
                type="text"
                value={tagsText}
                aria-label="Note tags comma separated"
                placeholder="Tags (comma separated)"
                onChange={(e) => {
                  setTagsText(e.target.value);
                  scheduleAutosave(title, content, category, e.target.value, trackId, topicId);
                }}
                className="sf-input text-xs"
              />
              <select
                aria-label="Related learning track"
                value={trackId}
                onChange={(e) => {
                  setTrackId(e.target.value);
                  setTopicId('');
                  scheduleAutosave(title, content, category, tagsText, e.target.value, '');
                }}
                className="sf-input text-xs"
              >
                <option value="">No Track</option>
                <option value="ai">AI</option>
                <option value="java">JAVA</option>
                <option value="web">Web Development</option>
                <option value="other">OTHER</option>
              </select>
              <select
                aria-label="Related syllabus topic"
                value={topicId}
                onChange={(e) => {
                  setTopicId(e.target.value);
                  scheduleAutosave(title, content, category, tagsText, trackId, e.target.value);
                }}
                className="sf-input text-xs"
              >
                <option value="">No Topic</option>
                {trackTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {previewMode ? (
              <div className="sf-elevated p-4 min-h-[260px] whitespace-pre-wrap text-sm leading-relaxed font-mono">
                {content}
              </div>
            ) : (
              <textarea
                rows={12}
                value={content}
                aria-label="Markdown note content"
                placeholder="Write Markdown notes, ```code blocks```, - [ ] checklists, and links..."
                onChange={(e) => {
                  setContent(e.target.value);
                  scheduleAutosave(title, e.target.value, category, tagsText, trackId, topicId);
                }}
                className="sf-input w-full font-mono text-xs sm:text-sm leading-relaxed"
              />
            )}

            {/* AI Note Tools */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#65B7FF] flex items-center gap-1 mr-1">
                  <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                  AI Note Tools:
                </span>
                {(
                  [
                    ['summarize', 'Summarize'],
                    ['simplify', 'Simplify'],
                    ['flashcards', 'Flashcards'],
                    ['quiz', 'Generate Quiz'],
                    ['key_concepts', 'Key Concepts'],
                    ['revision_notes', 'Revision Notes'],
                  ] as const
                ).map(([action, label]) => (
                  <button
                    key={action}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleAiTool(action)}
                    className="sf-btn-secondary px-2.5 py-1 text-xs flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3 text-[#65B7FF]" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {aiOutput && (
                <div className="sf-elevated p-4 space-y-2 border-[#398BFF]/40">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#65B7FF] uppercase">
                      AI {aiOutput.action.replace('_', ' ')} ({aiOutput.provider})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = `${content}\n\n---\n${aiOutput.text}`;
                        setContent(updated);
                        scheduleAutosave(title, updated, category, tagsText, trackId, topicId);
                        pushToast('Appended AI output to note.', 'success');
                      }}
                      className="text-[#35C98B] hover:underline font-medium"
                    >
                      Append to Note
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap text-xs leading-relaxed font-sans">{aiOutput.text}</pre>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
