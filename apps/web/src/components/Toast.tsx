import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type ToastOptions = {
  tone?: 'default' | 'error';
  action?: { label: string; onClick: () => void };
  duration?: number;
};

type ToastItem = ToastOptions & { id: number; message: string };
type Show = (message: string, options?: ToastOptions) => void;

const ToastContext = createContext<Show>(() => undefined);

/** Up to three short notes at the foot of the screen; each is also read out once. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [spoken, setSpoken] = useState('');
  const timers = useRef(new Map<number, number>());
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const show = useCallback<Show>(
    (message, options = {}) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-2), { id, message, ...options }]);
      setSpoken(message);
      const ms = options.duration ?? (options.tone === 'error' ? 6000 : options.action ? 6000 : 3600);
      timers.current.set(id, window.setTimeout(() => dismiss(id), ms));
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="sr-only">
        {spoken}
      </div>
      {items.length > 0 ? (
        <div className="toast-stack">
          {items.map((t) => (
            <div key={t.id} className={`toast${t.tone === 'error' ? ' toast--error' : ''}`}>
              <span className="toast__dot" aria-hidden="true" />
              <span aria-hidden="true">{t.message}</span>
              {t.action ? (
                <button
                  type="button"
                  className="toast__action"
                  onClick={() => {
                    t.action?.onClick();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
