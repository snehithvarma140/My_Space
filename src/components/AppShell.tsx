import React, { useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Sparkles,
  Code2,
  Globe,
  Cpu,
  FileText,
  Bell,
  Settings,
  Bot,
  Menu,
  X,
  Flame,
  LogOut,
} from 'lucide-react';
import type { LearningCycle, NotificationItem, SectionId, UserProfile } from '../types/skillforge';

const NAV_ITEMS: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ai', label: 'AI', icon: Sparkles },
  { id: 'java', label: 'JAVA', icon: Code2 },
  { id: 'web', label: 'Web Development', icon: Globe },
  { id: 'other', label: 'OTHER', icon: Cpu },
  { id: 'notes', label: 'Notes', icon: FileText },
];

interface AppShellProps {
  activeSection: SectionId;
  onSelectSection: (section: SectionId) => void;
  user: UserProfile;
  activeCycle: LearningCycle | null;
  dayNumber: number;
  localDate: string;
  overallProgressPct: number;
  notifications: NotificationItem[];
  onOpenSettings: () => void;
  onOpenTutor: () => void;
  onMarkNotificationsRead: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatReadableDate(dateStr: string): string {
  if (!dateStr) return new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  const dt = new Date(`${dateStr}T12:00:00`);
  return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
}

export function AppShell({
  activeSection,
  onSelectSection,
  user,
  activeCycle,
  dayNumber,
  localDate,
  overallProgressPct,
  notifications,
  onOpenSettings,
  onOpenTutor,
  onMarkNotificationsRead,
  onLogout,
  children,
}: AppShellProps) {
  const mobileDrawerRef = useRef<HTMLDialogElement>(null);
  const notifDialogRef = useRef<HTMLDialogElement>(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const openMobileDrawer = () => {
    mobileDrawerRef.current?.showModal();
  };

  const closeMobileDrawer = () => {
    mobileDrawerRef.current?.close();
  };

  useEffect(() => {
    const dlg = notifDialogRef.current;
    if (!dlg) return;
    const onCancel = () => {
      dlg.returnValue = '';
    };
    dlg.addEventListener('cancel', onCancel);
    return () => dlg.removeEventListener('cancel', onCancel);
  }, []);

  const renderNavButtons = (onAfterClick?: () => void) => (
    <nav aria-label="Primary" className="flex flex-col gap-1.5">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectSection(item.id);
              onAfterClick?.();
            }}
            aria-current={active ? 'page' : undefined}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition text-left ${
              active
                ? 'bg-[#398BFF]/15 text-[#F5F8FF] border border-[#398BFF]/45 shadow-[0_0_20px_rgba(57,139,255,0.16)]'
                : 'text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#65B7FF]' : ''}`} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-main)] text-[var(--text-main)]">
      <a href="#main-content" className="visually-hidden">
        Skip to main content
      </a>

      {/* Desktop Sidebar — Strictly 6 sections */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] sticky top-0 h-screen p-4">
        <div className="flex items-center gap-3 px-2 py-2 mb-6">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#398BFF] to-[#65B7FF] flex items-center justify-center shadow-[0_0_20px_rgba(57,139,255,0.35)]">
            <Flame className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="font-display font-bold tracking-tight text-base leading-none">SkillForge</div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-1">Personal Learning OS</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{renderNavButtons()}</div>

        <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-3">
          <div className="p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[var(--text-secondary)]">Overall Mastery</span>
              <span className="font-semibold text-[#65B7FF]">{overallProgressPct}%</span>
            </div>
            <div className="sf-progress-track h-1.5">
              <div className="sf-progress-fill" style={{ width: `${overallProgressPct}%` }} />
            </div>
            <div className="mt-2 text-[11px] text-[var(--text-secondary)]">
              {activeCycle ? `Cycle #${activeCycle.cycle_number} · Day ${dayNumber}` : 'Cycle inactive — Start on Dashboard'}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[var(--text-secondary)] hover:text-[#FF647C] hover:bg-[#FF647C]/10 transition"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out ({user.email})</span>
          </button>
        </div>
      </aside>

      {/* Mobile Collapsible Navigation Drawer (<dialog>) */}
      <dialog
        ref={mobileDrawerRef}
        aria-label="Mobile navigation"
        closedby="any"
        className="m-0 h-full max-h-none w-72 max-w-[82vw] rounded-none border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      >
        <div className="flex flex-col h-full p-4">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#398BFF] to-[#65B7FF] flex items-center justify-center">
                <Flame className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <span className="font-display font-bold text-base">SkillForge</span>
            </div>
            <button
              type="button"
              onClick={closeMobileDrawer}
              aria-label="Close navigation menu"
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1">{renderNavButtons(closeMobileDrawer)}</div>
          <button
            type="button"
            onClick={() => {
              closeMobileDrawer();
              onLogout();
            }}
            className="mt-4 flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs text-[var(--text-secondary)] hover:text-[#FF647C] border border-[var(--border-subtle)]"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </dialog>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/90 backdrop-blur-md px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={openMobileDrawer}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)]"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm sm:text-base font-semibold truncate">
                    {getGreeting()}, {user.full_name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                      activeCycle
                        ? 'bg-[#35C98B]/12 text-[#35C98B] border-[#35C98B]/35'
                        : 'bg-[#F3B84B]/12 text-[#F3B84B] border-[#F3B84B]/35'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${activeCycle ? 'bg-[#35C98B]' : 'bg-[#F3B84B]'}`} />
                    {activeCycle ? `Cycle #${activeCycle.cycle_number} · Day ${dayNumber}` : 'Ready to Start'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {formatReadableDate(localDate)} · Overall Progress {overallProgressPct}%
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenTutor}
                className="sf-btn-secondary px-3 py-2 text-xs sm:text-sm flex items-center gap-1.5 border-[#398BFF]/40 text-[#65B7FF]"
              >
                <Bot className="w-4 h-4" aria-hidden="true" />
                <span>AI Tutor</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  notifDialogRef.current?.showModal();
                  if (unreadCount > 0) onMarkNotificationsRead();
                }}
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative p-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[#398BFF]/50 transition"
              >
                <Bell className="w-4 h-4 text-[var(--text-main)]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#398BFF] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Settings and Profile"
                className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[#398BFF]/50 text-xs sm:text-sm flex items-center gap-1.5 transition"
              >
                <Settings className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <span className="hidden sm:inline">Settings</span>
              </button>
            </div>
          </div>
        </header>

        {/* Notifications Modal (<dialog>) */}
        <dialog ref={notifDialogRef} aria-labelledby="notif-title" closedby="any" className="w-full max-w-md">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h1 id="notif-title" className="text-base font-bold">
                Notifications
              </h1>
              <button
                type="button"
                onClick={() => notifDialogRef.current?.close()}
                aria-label="Close notifications"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] py-6 text-center">No notifications yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {notifications.map((n) => (
                  <div key={n.id} className="sf-elevated p-3 text-sm">
                    <div className="font-semibold text-xs text-[#65B7FF]">{n.title}</div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">{n.message}</p>
                    <div className="text-[10px] text-[var(--text-secondary)]/70 mt-1.5">
                      {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </dialog>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
