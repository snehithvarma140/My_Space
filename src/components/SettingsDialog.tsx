import React, { useEffect, useState } from 'react';
import { X, Download, RotateCcw, Archive, Trash2, Shield, KeyRound } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useToast } from './ToastProvider';
import type { LearningCycle, UserProfile, UserSettings } from '../types/skillforge';

interface SettingsDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement>;
  user: UserProfile;
  settings: UserSettings;
  keyStatus: { geminiConfigured: boolean; openaiConfigured: boolean; youtubeConfigured: boolean };
  activeCycle: LearningCycle | null;
  archivedCycles: LearningCycle[];
  onRefreshAll: () => Promise<void>;
  onLoggedOut: () => void;
}

export function SettingsDialog({
  dialogRef,
  user,
  settings,
  keyStatus,
  activeCycle,
  archivedCycles,
  onRefreshAll,
  onLoggedOut,
}: SettingsDialogProps) {
  const { pushToast } = useToast();
  const [fullName, setFullName] = useState(user.full_name);
  const [targetRole, setTargetRole] = useState(user.target_role);
  const [dailyMins, setDailyMins] = useState(settings.daily_study_minutes);
  const [dist, setDist] = useState(settings.distribution);
  const [preferredHours, setPreferredHours] = useState(settings.preferred_study_hours);
  const [waterGoal, setWaterGoal] = useState(settings.water_goal_glasses);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [theme, setTheme] = useState(settings.theme);
  const [notificationsEnabled, setNotificationsEnabled] = useState(settings.notifications_enabled);
  const [aiProvider, setAiProvider] = useState(settings.ai_provider);
  const [revisionIntervalsText, setRevisionIntervalsText] = useState(settings.revision_intervals.join(', '));

  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [youtubeKey, setYoutubeKey] = useState('');

  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [restartReason, setRestartReason] = useState('');
  const [deleteEmailInput, setDeleteEmailInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user.full_name);
    setTargetRole(user.target_role);
    setDailyMins(settings.daily_study_minutes);
    setDist(settings.distribution);
    setPreferredHours(settings.preferred_study_hours);
    setWaterGoal(settings.water_goal_glasses);
    setTimezone(settings.timezone);
    setTheme(settings.theme);
    setNotificationsEnabled(settings.notifications_enabled);
    setAiProvider(settings.ai_provider);
    setRevisionIntervalsText(settings.revision_intervals.join(', '));
  }, [user, settings]);

  const distSum = dist.ai + dist.java + dist.web + dist.other;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (distSum !== 100) {
      pushToast(`Track distribution must sum to 100% (currently ${distSum}%).`, 'error');
      return;
    }

    const intervals = revisionIntervalsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 180);

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        fullName,
        targetRole,
        dailyStudyMinutes: Number(dailyMins),
        distribution: dist,
        preferredStudyHours: preferredHours,
        waterGoalGlasses: Number(waterGoal),
        timezone,
        theme,
        notificationsEnabled,
        aiProvider,
        ...(intervals.length >= 2 ? { revisionIntervals: intervals } : {}),
      };

      if (geminiKey.trim()) payload.geminiApiKey = geminiKey.trim();
      if (openaiKey.trim()) payload.openaiApiKey = openaiKey.trim();
      if (youtubeKey.trim()) payload.youtubeApiKey = youtubeKey.trim();

      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setGeminiKey('');
      setOpenaiKey('');
      setYoutubeKey('');
      await onRefreshAll();
      pushToast('Settings saved securely.', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    window.open('/api/settings/export', '_blank', 'noopener,noreferrer');
  };

  const handleArchiveCycle = async () => {
    try {
      await apiRequest('/api/cycles/archive', { method: 'POST' });
      await onRefreshAll();
      pushToast('Active cycle archived. All history preserved.', 'info');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleRestartJourney = async () => {
    try {
      await apiRequest('/api/cycles/restart', {
        method: 'POST',
        body: JSON.stringify({ confirm: true, reason: restartReason }),
      });
      setConfirmRestartOpen(false);
      setRestartReason('');
      await onRefreshAll();
      dialogRef.current?.close();
      pushToast('Previous cycle archived. New Learning Cycle started at Day 1!', 'success');
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await apiRequest('/api/settings/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirmEmail: deleteEmailInput }),
      });
      dialogRef.current?.close();
      onLoggedOut();
    } catch (err) {
      pushToast((err as Error).message, 'error');
    }
  };

  return (
    <dialog ref={dialogRef} aria-labelledby="settings-dialog-title" closedby="any" className="w-full max-w-2xl">
      <div className="flex flex-col max-h-[86dvh]">
        <div className="p-5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h1 id="settings-dialog-title" className="text-lg font-bold">
              Settings &amp; Learning Configuration
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Profile, AI provider keys (encrypted server-side), cycle lifecycle &amp; data controls
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close settings"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          <form onSubmit={handleSave} className="space-y-5">
            {/* Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-name" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Full Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="sf-input w-full text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-role" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Target Role
                </label>
                <input
                  id="set-role"
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="sf-input w-full text-sm"
                />
              </div>
            </div>

            {/* Schedule & Goals */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="set-mins" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Daily Study Time (mins)
                </label>
                <input
                  id="set-mins"
                  type="number"
                  min={30}
                  max={960}
                  value={dailyMins}
                  onChange={(e) => setDailyMins(Number(e.target.value))}
                  className="sf-input w-full text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-water" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Water Goal (glasses)
                </label>
                <input
                  id="set-water"
                  type="number"
                  min={1}
                  max={30}
                  value={waterGoal}
                  onChange={(e) => setWaterGoal(Number(e.target.value))}
                  className="sf-input w-full text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-tz" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Timezone
                </label>
                <input
                  id="set-tz"
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="sf-input w-full text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-hours" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Preferred Study Hours
                </label>
                <input
                  id="set-hours"
                  type="text"
                  value={preferredHours}
                  onChange={(e) => setPreferredHours(e.target.value)}
                  className="sf-input w-full text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-rev" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Spaced Revision Intervals (days)
                </label>
                <input
                  id="set-rev"
                  type="text"
                  value={revisionIntervalsText}
                  onChange={(e) => setRevisionIntervalsText(e.target.value)}
                  className="sf-input w-full text-sm"
                />
              </div>
            </div>

            {/* Track Distribution */}
            <div className="sf-elevated p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Track Distribution (%)</span>
                <span className={distSum === 100 ? 'text-[#35C98B] font-semibold' : 'text-[#FF647C] font-semibold'}>
                  Total: {distSum}%
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['ai', 'AI %'],
                    ['java', 'JAVA %'],
                    ['web', 'Web %'],
                    ['other', 'OTHER %'],
                  ] as const
                ).map(([k, lbl]) => (
                  <div key={k}>
                    <label htmlFor={`dist-${k}`} className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      {lbl}
                    </label>
                    <input
                      id={`dist-${k}`}
                      type="number"
                      min={0}
                      max={100}
                      value={dist[k]}
                      onChange={(e) => setDist((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                      className="sf-input w-full text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Theme & Notifications */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label htmlFor="set-theme" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Theme Preference (Dark default)
                </label>
                <select
                  id="set-theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as UserSettings['theme'])}
                  className="sf-input w-full text-sm"
                >
                  <option value="dark">Dark (SkillForge Default)</option>
                  <option value="light">Light</option>
                  <option value="system">System Preference</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                <span>Enable learning reminders &amp; notifications</span>
              </label>
            </div>

            {/* AI Provider & Server-side Encrypted Credentials */}
            <div className="sf-elevated p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#65B7FF]">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>AI Provider &amp; Discovery Keys (Encrypted Server-Side)</span>
              </div>
              <div>
                <label htmlFor="set-ai-prov" className="block text-xs text-[var(--text-secondary)] mb-1">
                  AI Provider Mode
                </label>
                <select
                  id="set-ai-prov"
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value as UserSettings['ai_provider'])}
                  className="sf-input w-full text-sm"
                >
                  <option value="auto">Auto (Gemini → OpenAI → Local Adaptive)</option>
                  <option value="gemini">Google Gemini API</option>
                  <option value="openai">OpenAI API</option>
                  <option value="local_adaptive">Local Adaptive Engine (No External Key)</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label htmlFor="set-gem-key" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Gemini Key ({keyStatus.geminiConfigured ? 'Configured ✓' : 'Not set'})
                  </label>
                  <input
                    id="set-gem-key"
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="Enter to set/update"
                    className="sf-input w-full text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="set-oai-key" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    OpenAI Key ({keyStatus.openaiConfigured ? 'Configured ✓' : 'Not set'})
                  </label>
                  <input
                    id="set-oai-key"
                    type="password"
                    value={openaiKey}
                    onChange={(e) => setOpenaiKey(e.target.value)}
                    placeholder="Enter to set/update"
                    className="sf-input w-full text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="set-yt-key" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    YouTube Key ({keyStatus.youtubeConfigured ? 'Configured ✓' : 'Not set'})
                  </label>
                  <input
                    id="set-yt-key"
                    type="password"
                    value={youtubeKey}
                    onChange={(e) => setYoutubeKey(e.target.value)}
                    placeholder="Enter to set/update"
                    className="sf-input w-full text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="sf-btn-primary px-5 py-2.5 text-xs">
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>

          {/* Data Export & Learning Cycle Management */}
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#35C98B]" aria-hidden="true" />
              <span>Data Export &amp; Cycle Lifecycle</span>
            </h2>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleExport} className="sf-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export Full JSON Backup</span>
              </button>

              {activeCycle && (
                <button
                  type="button"
                  onClick={handleArchiveCycle}
                  className="sf-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
                >
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Archive Current Cycle</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmRestartOpen((v) => !v)}
                className="px-3 py-2 rounded-lg bg-[#F3B84B]/15 border border-[#F3B84B]/40 text-[#F3B84B] text-xs font-semibold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restart Journey</span>
              </button>
            </div>

            {confirmRestartOpen && (
              <div className="p-4 rounded-xl bg-[#F3B84B]/10 border border-[#F3B84B]/40 space-y-2.5 text-xs">
                <p className="font-semibold text-[#F3B84B]">
                  Confirm Restart Journey: This archives your active cycle (preserving all completed tasks, sessions, and notes) and starts a brand-new cycle at Day 1.
                </p>
                <input
                  type="text"
                  value={restartReason}
                  onChange={(e) => setRestartReason(e.target.value)}
                  placeholder="Optional reason for archiving current cycle..."
                  aria-label="Restart reason"
                  className="sf-input w-full text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRestartOpen(false)}
                    className="sf-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartJourney}
                    className="px-3 py-1.5 rounded-lg bg-[#F3B84B] text-[#080B12] font-bold text-xs"
                  >
                    Confirm Archive &amp; Start New Cycle
                  </button>
                </div>
              </div>
            )}

            {archivedCycles.length > 0 && (
              <div className="text-xs space-y-1.5">
                <div className="font-semibold text-[var(--text-secondary)]">
                  Archived Cycles ({archivedCycles.length})
                </div>
                {archivedCycles.map((c) => (
                  <div key={c.id} className="sf-elevated p-2.5 flex justify-between">
                    <span>
                      {c.title} · Started {c.start_date}
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      Archived {c.archived_at ? c.archived_at.slice(0, 10) : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Account Deletion */}
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-bold text-[#FF647C] flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Danger Zone — Delete Account &amp; All Data</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={deleteEmailInput}
                onChange={(e) => setDeleteEmailInput(e.target.value)}
                placeholder={`Type ${user.email} to confirm deletion`}
                aria-label="Confirm email for account deletion"
                className="sf-input flex-1 text-xs"
              />
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="px-3 py-2 rounded-lg bg-[#FF647C]/20 border border-[#FF647C]/40 text-[#FF647C] text-xs font-semibold"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
