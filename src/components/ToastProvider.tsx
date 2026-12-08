import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue {
  pushToast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({ pushToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setLiveAnnouncement(message);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <p className="visually-hidden" id="toast-sr-context">
        Notification announcements
      </p>
      <div aria-live="polite" aria-labelledby="toast-sr-context" className="visually-hidden">
        {liveAnnouncement}
      </div>
      <div role="region" aria-label="Notifications" className="sf-toast-region">
        {toasts.map((t) => (
          <div key={t.id} className="sf-toast flex items-start gap-2.5 text-sm">
            {t.kind === 'success' && <CheckCircle2 className="w-4 h-4 text-[#35C98B] shrink-0 mt-0.5" aria-hidden="true" />}
            {t.kind === 'error' && <AlertTriangle className="w-4 h-4 text-[#FF647C] shrink-0 mt-0.5" aria-hidden="true" />}
            {t.kind === 'warning' && <AlertTriangle className="w-4 h-4 text-[#F3B84B] shrink-0 mt-0.5" aria-hidden="true" />}
            {t.kind === 'info' && <Info className="w-4 h-4 text-[#65B7FF] shrink-0 mt-0.5" aria-hidden="true" />}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[var(--text-secondary)] hover:text-[var(--text-main)] p-0.5 rounded"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
