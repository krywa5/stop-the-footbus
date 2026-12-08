import type React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';
import { cn } from '@/lib/utils';

export const ToastViewport: React.FC = () => {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role="alert"
          className={cn(
            'pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-2xl backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-3',
            item.variant === 'destructive' &&
              'border-red-500/60 bg-red-950/90 text-red-100',
            item.variant === 'success' &&
              'border-emerald-500/60 bg-emerald-950/90 text-emerald-100',
            (!item.variant || item.variant === 'default') &&
              'border-border bg-card/95 text-foreground',
          )}
        >
          {item.variant === 'destructive' ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
          ) : item.variant === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-primary mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold leading-snug">{item.title}</p>
            {item.description && (
              <p className="mt-1 text-xs opacity-85 leading-relaxed">
                {item.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(item.id)}
            className="rounded-md p-1 opacity-70 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
