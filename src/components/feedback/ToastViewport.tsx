import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import React from 'react';
import { useAppStore } from '../../stores/appStore';

export const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {toast.type === 'success' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
          {toast.type === 'error' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
          {toast.type === 'info' && <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{toast.title}</p>
            {toast.detail && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{toast.detail}</p>}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
