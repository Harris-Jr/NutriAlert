import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { AuthUser } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorBox, Field, PageHeader } from '../components/ui';
import { SuccessTick } from '../components/motion';

const ROLE_HELP: Record<string, string> = {
  ADMIN: 'Administrator: can manage people, roles, settings and health worker checks, and do everything below.',
  REVIEWER: 'Reviewer: can verify and publish content and translations.',
  EDITOR: 'Editor: can write and edit content and send it for review.',
  TRANSLATOR: 'Translator: can write translations for review.',
};

export function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const save = useMutation({
    mutationFn: () => api<AuthUser>('/me', { method: 'PATCH', body: { name: name.trim() } }),
    onSuccess: (u) => setUser(u),
  });
  const change = useMutation({
    mutationFn: () => api('/auth/password/change', { body: { current: pw.current, next: pw.next } }),
    onSuccess: () => setPw({ current: '', next: '', confirm: '' }),
  });
  if (!user) return null;
  const mismatch = pw.confirm.length > 0 && pw.next !== pw.confirm;
  return (
    <>
      <PageHeader title="My profile" sub="Your name appears in the activity log next to the changes you make." />
      <section className="card form-grid">
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Sign-in" hint="Contact another administrator to change your sign-in email or phone.">
          <input value={user.email ?? user.phone ?? ''} disabled />
        </Field>
        <Field label="Role">
          <p className="muted" style={{ margin: 0 }}>
            {ROLE_HELP[user.role] ?? user.role}
          </p>
        </Field>
        <ErrorBox error={save.error} />
        <div className="row span-2">
          <button className="btn primary" disabled={!name.trim() || name.trim() === (user.name ?? '') || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save name'}
          </button>
          {save.isSuccess && (
            <span className="saved" role="status">
              <SuccessTick /> Saved
            </span>
          )}
        </div>
      </section>

      <h2>Password</h2>
      <section className="card form-grid">
        <Field label="Current password">
          <input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" />
        </Field>
        <span />
        <Field label="New password" hint="At least 8 characters.">
          <input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
        </Field>
        <Field label="Repeat new password">
          <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" aria-invalid={mismatch} />
          {mismatch && <span className="error-text">The two passwords don’t match.</span>}
        </Field>
        <ErrorBox error={change.error} />
        <div className="row span-2">
          <button className="btn" disabled={!pw.current || pw.next.length < 8 || pw.next !== pw.confirm || change.isPending} onClick={() => change.mutate()}>
            Change password
          </button>
          {change.isSuccess && (
            <span className="saved" role="status">
              <SuccessTick /> Password changed
            </span>
          )}
        </div>
      </section>
    </>
  );
}
