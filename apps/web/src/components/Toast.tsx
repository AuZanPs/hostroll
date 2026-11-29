import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertIcon, CheckCircleIcon } from './icons';

type Tone = 'success' | 'error';
type Toast = { id: number; message: string; tone: Tone };
type Notify = (message: string, tone?: Tone) => void;

const ToastContext = createContext<Notify>(() => {});

/** `const toast = useToast(); toast('Saved.')`. */
export const useToast = () => useContext(ToastContext);

const LIFETIME = 4200;

/**
 * Short confirmations after a save, a delete or a copy. One polite live
 * region, ink on canvas, bottom centre above the phone dock, gone after a few
 * seconds or on a tap. Errors that need reading stay inline in the form.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const notify = useCallback<Notify>((message, tone = 'success') => {
    const id = next.current++;
    setToasts((list) => [...list.slice(-2), { id, message, tone }]);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toast-region" role="region" aria-label="Notifications" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDone={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDone(toast.id), LIFETIME);
    return () => window.clearTimeout(timer);
  }, [paused, toast.id, onDone]);
  const Icon = toast.tone === 'error' ? AlertIcon : CheckCircleIcon;
  return (
    <button
      type="button"
      className="toast"
      data-tone={toast.tone}
      onClick={() => onDone(toast.id)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon size={18} className="toast__icon" />
      <span>{toast.message}</span>
      <span className="sr-only">. Tap to dismiss.</span>
    </button>
  );
}
