import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { errMsg } from '../api';

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}

const STATUS_TONE: Record<string, string> = {
  VERIFIED: 'ok',
  PUBLISHED: 'ok',
  APPROVED: 'ok',
  PENDING_REVIEW: 'warn',
  IN_REVIEW: 'warn',
  PENDING: 'warn',
  DRAFT: 'muted',
  REJECTED: 'bad',
  ARCHIVED: 'muted',
  REVOKED: 'bad',
  EXPIRED: 'muted',
  WITHDRAWN: 'muted',
};

export function Status({ value }: { value: string }) {
  return <span className={`badge ${STATUS_TONE[value] ?? 'muted'}`}>{value.replace('_', ' ').toLowerCase()}</span>;
}

/** Shows each language's translation status as a compact row of chips. */
export function LangStatus({ languages, codes }: { languages: Record<string, string>; codes: string[] }) {
  return (
    <span className="langs">
      {codes.map((c) => (
        <span key={c} className={`lang ${STATUS_TONE[languages[c] ?? ''] ?? 'missing'}`} title={`${c}: ${languages[c] ?? 'missing'}`}>
          {c}
        </span>
      ))}
    </span>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="error-box">{errMsg(error)}</div>;
}

export function Pager({ page, pageSize, total, onPage: setPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // Changing page brings the top of the list back into view.
  const onPage = (p: number) => {
    setPage(p);
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <span className="muted">
        {total} item{total === 1 ? '' : 's'}
      </span>
      <button className="btn ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button className="btn ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link className="back" to={to}>
      ← {label}
    </Link>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}
