import React, { useEffect, useState } from 'react';
import { Bot, Send, X, BookmarkPlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useToast } from './ToastProvider';
import type { SyllabusTopic, TrackId, TutorMode } from '../types/skillforge';

const TUTOR_MODES: Array<{ id: TutorMode; label: string; hint: string }> = [
  { id: 'learn', label: 'Learn', hint: 'Step-by-step concept teaching' },
  { id: 'explain', label: 'Explain', hint: 'Line-by-line code or math simplification' },
  { id: 'practice', label: 'Practice', hint: 'Exercises with hints' },
  { id: 'debug', label: 'Debug', hint: 'Debug Python, Java, or JS code' },
  { id: 'quiz', label: 'Quiz', hint: 'Active recall check' },
  { id: 'revise', label: 'Revise', hint: 'High-yield revision sheet' },
];

interface AiTutorDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement>;
  initialMode: TutorMode;
  initialTrackId: TrackId | null;
  initialTopicId: string | null;
  topics: SyllabusTopic[];
  onRefreshNotes: () => Promise<void>;
}

interface TutorMessage {
  id: string;
  mode: TutorMode;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
}

export function AiTutorDialog({
  dialogRef,
  initialMode,
  initialTrackId,
  initialTopicId,
  topics,
  onRefreshNotes,
}: AiTutorDialogProps) {
  const { pushToast } = useToast();
  const [mode, setMode] = useState<TutorMode>(initialMode);
  const [trackId, setTrackId] = useState<string>(initialTrackId || '');
  const [topicId, setTopicId] = useState<string>(initialTopicId || '');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    if (initialTrackId) setTrackId(initialTrackId);
    if (initialTopicId) setTopicId(initialTopicId);
  }, [initialMode, initialTrackId, initialTopicId]);

  useEffect(() => {
    apiRequest<{ messages: TutorMessage[] }>('/api/ai/tutor/history')
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    const text = prompt.trim();
    setPrompt('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, mode, role: 'user', content: text }]);
    setLoading(true);
    try {
      const res = await apiRequest<{ reply: string; provider: string }>('/api/ai/tutor', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          prompt: text,
          trackId: trackId || null,
          topicId: topicId || null,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, mode, role: 'assistant', content: res.reply, provider: res.provider },
      ]);
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToNote = async (content: string) => {
    try {
      const topicObj = topics.find((t) => t.id === topicId);
      await apiRequest('/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: `AI Tutor (${mode.toUpperCase()}): ${topicObj?.name || 'Study Session'}`,
          content,
          category: 'AI Tutor',
          tags: ['ai-tutor', mode],
          trackId: (trackId as TrackId) || null,
          topicId: topicId || null,
        }),
      });
      await onRefreshNotes();
      pushToast('Saved AI Tutor response to Notes.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const filteredTopics = trackId ? topics.filter((t) => t.track_id === trackId) : topics.slice(0, 80);

  return (
    <dialog ref={dialogRef} aria-labelledby="tutor-dialog-title" closedby="any" className="w-full max-w-3xl">
      <div className="flex flex-col h-[82dvh] max-h-[760px]">
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#398BFF]/20 flex items-center justify-center text-[#65B7FF]">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h1 id="tutor-dialog-title" className="text-base font-bold">
                SkillForge AI Tutor
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Server-secured tutor · Learn, Explain, Practice, Debug, Quiz &amp; Revise
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close AI Tutor"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode & Topic Context */}
        <div className="p-3 sm:px-5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {TUTOR_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  mode === m.id
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              aria-label="Tutor Track Context"
              value={trackId}
              onChange={(e) => {
                setTrackId(e.target.value);
                setTopicId('');
              }}
              className="sf-input text-xs py-1.5"
            >
              <option value="">All Tracks</option>
              <option value="ai">AI</option>
              <option value="java">JAVA</option>
              <option value="web">Web Development</option>
              <option value="other">OTHER</option>
            </select>
            <select
              aria-label="Tutor Topic Context"
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="sf-input text-xs py-1.5"
            >
              <option value="">Optional: Link syllabus topic...</option>
              {filteredTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.module_name} · {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {messages.length === 0 ? (
            <div className="text-center py-10 text-xs text-[var(--text-secondary)] space-y-2">
              <p className="font-semibold text-[var(--text-main)]">
                Mode: {TUTOR_MODES.find((m) => m.id === mode)?.label} — {TUTOR_MODES.find((m) => m.id === mode)?.hint}
              </p>
              <p>Ask a question, paste Python/Java code to debug, or request a quiz on your active topic.</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl text-xs sm:text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#398BFF]/15 border border-[#398BFF]/35 ml-8'
                    : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] mr-4'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  <span>
                    {msg.role === 'user' ? 'You' : `SkillForge AI (${msg.provider || 'adaptive'})`} · {msg.mode}
                  </span>
                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => handleSaveToNote(msg.content)}
                      className="text-[#65B7FF] hover:underline flex items-center gap-1 normal-case"
                    >
                      <BookmarkPlus className="w-3 h-3" aria-hidden="true" />
                      <span>Save to Notes</span>
                    </button>
                  )}
                </div>
                <pre className="whitespace-pre-wrap font-sans leading-relaxed">{msg.content}</pre>
              </div>
            ))
          )}
        </div>

        {/* Input */}
        <form onSubmit={handleSend} className="p-3 sm:p-4 border-t border-[var(--border-subtle)] flex gap-2">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Ask in ${mode.toUpperCase()} mode (paste code, topic question, or math concept)...`}
            aria-label="Prompt for AI Tutor"
            className="sf-input flex-1 text-xs sm:text-sm resize-none"
          />
          <button type="submit" disabled={loading || !prompt.trim()} className="sf-btn-primary px-4 flex items-center gap-1.5 text-xs">
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? '...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </dialog>
  );
}
