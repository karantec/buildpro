'use client';

import { startTransition, useActionState, useEffect, useRef } from 'react';
import { Loader2, Printer } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ActionState = { error?: string; ok?: string } | null;
type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Form that runs a server action, shows errors/success inline and keeps what you typed on error. */
export function ActionForm({
  action, children, submitLabel = 'Save', resetOnSuccess = false, className, footer, submitClass = 'btn-primary', hideSubmit,
}: {
  action: Action; children: React.ReactNode; submitLabel?: string; resetOnSuccess?: boolean; className?: string;
  footer?: React.ReactNode; submitClass?: string; hideSubmit?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => run(fd));
      }}
    >
      {state?.error && <div className="alert-error mb-4" role="alert">{state.error}</div>}
      {state?.ok && !state.error && <div className="alert-ok mb-4" role="status">{state.ok}</div>}
      {children}
      {!hideSubmit && (
        <div className="mt-5 flex items-center gap-3">
          <button type="submit" disabled={pending} className={submitClass}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitLabel}
          </button>
          {footer}
        </div>
      )}
    </form>
  );
}

/** Small inline delete/action button that confirms first and alerts on errors. */
export function DeleteButton({
  action, id, label = 'Delete', message = 'Delete this record? This cannot be undone.', className,
}: { action: Action; id: number | string; label?: string; message?: string; className?: string }) {
  const [state, run, pending] = useActionState(action, null);
  useEffect(() => {
    if (state?.error) window.alert(state.error);
  }, [state]);
  return (
    <button
      type="button"
      disabled={pending}
      className={cn('link-danger', className)}
      onClick={() => {
        if (!window.confirm(message)) return;
        const fd = new FormData();
        fd.set('id', String(id));
        startTransition(() => run(fd));
      }}
    >
      {pending ? '…' : label}
    </button>
  );
}

export function PrintButton({ label = 'Print / Save as PDF' }: { label?: string }) {
  return (
    <button type="button" className="btn-dark no-print" onClick={() => window.print()}>
      <Printer className="h-4 w-4" /> {label}
    </button>
  );
}
