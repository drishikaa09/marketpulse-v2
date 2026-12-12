import { useCallback, useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ToastContext } from './toastContext';

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback((message, tone = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => dismiss(id), 4200);
  }, [dismiss]);

  const value = useMemo(() => ({ success: (message) => push(message, 'success'), error: (message) => push(message, 'error') }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[70] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => (
          <button
            type="button"
            key={toast.id}
            onClick={() => dismiss(toast.id)}
            className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm shadow-2xl backdrop-blur-xl ${
              toast.tone === 'error'
                ? 'border-red-400/20 bg-[#24131a]/95 text-red-100'
                : 'border-emerald-400/20 bg-[#10251f]/95 text-emerald-100'
            }`}
          >
            {toast.tone === 'error' ? <XCircle size={17} /> : <CheckCircle2 size={17} />}
            <span>{toast.message}</span>
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
