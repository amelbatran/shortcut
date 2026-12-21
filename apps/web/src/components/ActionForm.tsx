'use client';

import { useActionState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { ActionState } from '@/lib/actions';
import { useI18n } from '@/lib/i18n-client';

type Action = (state: ActionState, data: FormData) => Promise<ActionState>;

/** A form bound to a server action that shows its error or success message. */
export function ActionForm({ action, children, className }: { action: Action; children: ReactNode; className?: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className={className ?? 'stack'}>
      {children}
      {state.error ? <p className="alert alert-error" role="alert">{state.error}</p> : null}
      {state.ok ? <p className="alert alert-ok" role="status">{state.ok}</p> : null}
    </form>
  );
}

export function Submit({ children, className = 'btn btn-dark', pending, name, value }: { children: ReactNode; className?: string; pending?: string; name?: string; value?: string }) {
  const { pending: busy } = useFormStatus();
  const { t } = useI18n();
  return (
    <button type="submit" className={className} disabled={busy} name={name} value={value}>
      {busy ? (pending ?? t('Saving…')) : children}
    </button>
  );
}
