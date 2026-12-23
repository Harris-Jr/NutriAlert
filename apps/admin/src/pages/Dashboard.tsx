import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api';
import { ErrorBox, PageHeader } from '../components/ui';
import { RollingNumber } from '../components/motion';

interface Stats {
  users: number;
  newUsers30d: number;
  articles: Record<string, number>;
  questions: { total: number; published: number; target: number };
  alertsLive: number;
  scans30d: Record<string, number>;
  quizAttempts30d: number;
  pendingReview: number;
  unknownIngredients: number;
  pendingImports: number;
  aiProvider: string;
}

export function Dashboard() {
  const q = useQuery({ queryKey: ['stats'], queryFn: () => api<Stats>('/admin/stats') });
  const s = q.data;
  return (
    <>
      <PageHeader title="Overview" sub="Where the Phase 1 content stands, and what needs attention." />
      <ErrorBox error={q.error} />
      {s && (
        <>
          <section className="todo">
            {s.pendingReview > 0 && (
              <Link to="/review" className="todo-item warn">
                <strong>{s.pendingReview}</strong> texts waiting for a reviewer
              </Link>
            )}
            {s.pendingImports > 0 && (
              <Link to="/alerts/feeds" className="todo-item warn">
                <strong>{s.pendingImports}</strong> official notices to review
              </Link>
            )}
            {s.unknownIngredients > 0 && (
              <Link to="/ingredients" className="todo-item">
                <strong>{s.unknownIngredients}</strong> scanned ingredients without a reviewed explanation
              </Link>
            )}
            {s.aiProvider === 'mock' && (
              <div className="todo-item info">Camera features are in demo mode (AI_PROVIDER=mock). Set a real provider in the backend .env before launch.</div>
            )}
          </section>

          <section className="progress-card card">
            <div className="row space">
              <h2>Question bank</h2>
              <Link to="/questions/import">Import questions</Link>
            </div>
            <div className="meter" role="progressbar" aria-valuenow={s.questions.published} aria-valuemax={s.questions.target}>
              <div style={{ width: `${Math.min(100, (s.questions.published / s.questions.target) * 100)}%` }} />
            </div>
            <p className="muted">
              {s.questions.published} published of the {s.questions.target}-question Phase 1 target ({s.questions.total} in total, including drafts).
            </p>
          </section>

          <section className="stats">
            <Stat label="People using the app" value={s.users} sub={`${s.newUsers30d} new in 30 days`} />
            <Stat label="Published guides" value={s.articles.PUBLISHED ?? 0} sub={`${(s.articles.DRAFT ?? 0) + (s.articles.IN_REVIEW ?? 0)} in progress`} />
            <Stat label="Live alerts" value={s.alertsLive} />
            <Stat label="Quizzes played (30 days)" value={s.quizAttempts30d} />
            <Stat label="Label scans (30 days)" value={s.scans30d.LABEL ?? 0} />
            <Stat label="Meal scans (30 days)" value={s.scans30d.FOOD ?? 0} />
          </section>
        </>
      )}
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="stat card">
      <RollingNumber value={value} className="stat-value" />
      <span>{label}</span>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  );
}
