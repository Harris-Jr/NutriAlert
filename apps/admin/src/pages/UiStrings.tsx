import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api';
import { useAuth } from '../auth';
import { useLanguages } from '../hooks';
import { ErrorBox, PageHeader, Pager, Status } from '../components/ui';
import { useClientPage } from '../components/motion';

interface Cell {
  value: string;
  status: string;
  machineTranslated: boolean;
  reviewNote: string | null;
  translatedById: string | null;
}
interface Row {
  key: string;
  default: string | null;
  langs: Record<string, Cell>;
}

export function UiStrings() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const { data: langs } = useLanguages();
  const others = (langs ?? []).filter((l) => l.code !== 'en');
  const [lang, setLang] = useState('bem');
  const { user, can, canVerify } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ui-strings', search], queryFn: () => api<Row[]>('/admin/ui-strings', { query: { q: search } }) });
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['ui-strings'] });
    void qc.invalidateQueries({ queryKey: ['review-queue'] });
  };
  const draft = useMutation({ mutationFn: () => api<{ created: number }>(`/admin/ui-strings/ai-draft/${lang}`, { method: 'POST' }), onSuccess: (r) => { alert(`${r.created} machine drafts created. Check each one before submitting.`); invalidate(); } });
  const paged = useClientPage(q.data, 20);
  const pending = (q.data ?? []).filter((r) => r.langs[lang]?.status === 'PENDING_REVIEW').length;
  const missing = (q.data ?? []).filter((r) => !r.langs[lang]).length;

  return (
    <>
      <PageHeader
        title="App text"
        sub="Every button, label and notice in the app. Users only see a translation once it is verified; until then they see English."
        actions={
          can('EDITOR', 'REVIEWER') &&
          missing > 0 && (
            <button className="btn" onClick={() => confirm(`Create machine drafts for ${missing} missing texts?`) && draft.mutate()} disabled={draft.isPending}>
              {draft.isPending ? 'Drafting…' : `Machine-draft ${missing} missing`}
            </button>
          )
        }
      />
      <div className="filters">
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
          {others.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
        <input placeholder="Search key or text" value={search} onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {})} />
        <span className="muted">
          {missing} missing · {pending} waiting for review
        </span>
      </div>
      <ErrorBox error={q.error || draft.error} />
      <table className="table ui-table">
        <thead>
          <tr>
            <th style={{ width: '22%' }}>Key</th>
            <th style={{ width: '30%' }}>English</th>
            <th>{others.find((l) => l.code === lang)?.name}</th>
          </tr>
        </thead>
        <tbody key={paged.page} className="page-fade">
          {paged.pageItems.map((r) => (
            <UiRow key={r.key} row={r} lang={lang} userId={user?.id} canEdit={can('TRANSLATOR', 'EDITOR', 'REVIEWER')} canVerify={canVerify} isAdmin={user?.role === 'ADMIN'} onChange={invalidate} />
          ))}
        </tbody>
      </table>
      <Pager page={paged.page} pageSize={paged.pageSize} total={paged.total} onPage={paged.setPage} />
    </>
  );
}

function UiRow({ row, lang, userId, canEdit, canVerify, isAdmin, onChange }: { row: Row; lang: string; userId?: string; canEdit: boolean; canVerify: boolean; isAdmin: boolean; onChange: () => void }) {
  const cell = row.langs[lang];
  const [value, setValue] = useState<string | null>(null);
  const current = value ?? cell?.value ?? '';
  const base = `/admin/ui-strings/${encodeURIComponent(row.key)}/${lang}`;
  const act = useMutation({
    mutationFn: async (a: 'save' | 'submit' | 'verify' | 'reject') => {
      if (a === 'save') return api(base, { method: 'PUT', body: { value: current } });
      if (a === 'reject') {
        const note = prompt('What needs to change?');
        if (!note) return;
        return api(`${base}/reject`, { body: { note } });
      }
      return api(`${base}/${a}`, { method: 'POST' });
    },
    onSuccess: () => {
      setValue(null);
      onChange();
    },
  });
  const dirty = value !== null && value !== (cell?.value ?? '');
  const own = cell?.translatedById === userId && !isAdmin;
  return (
    <tr>
      <td className="mono small">{row.key}</td>
      <td>{row.langs.en?.value ?? row.default}</td>
      <td>
        <textarea rows={Math.min(4, Math.ceil(current.length / 60) || 1)} value={current} onChange={(e) => setValue(e.target.value)} disabled={!canEdit} aria-label={`${row.key} in ${lang}`} />
        <div className="row small">
          {cell ? <Status value={cell.status} /> : <span className="badge muted">missing</span>}
          {cell?.machineTranslated && <span className="badge info">machine</span>}
          {cell?.reviewNote && cell.status === 'REJECTED' && <span className="error-text">{cell.reviewNote}</span>}
          {dirty && (
            <button className="btn primary small" onClick={() => act.mutate('save')}>
              Save
            </button>
          )}
          {!dirty && cell && ['DRAFT', 'REJECTED'].includes(cell.status) && canEdit && (
            <button className="btn small" onClick={() => act.mutate('submit')}>
              Submit
            </button>
          )}
          {!dirty && cell && cell.status !== 'VERIFIED' && canVerify && (
            <>
              <button className="btn ok small" disabled={own} title={own ? 'A different reviewer must verify your own text' : undefined} onClick={() => act.mutate('verify')}>
                Verify
              </button>
              <button className="btn danger small" onClick={() => act.mutate('reject')}>
                Reject
              </button>
            </>
          )}
          {act.error && <span className="error-text">{(act.error as Error).message}</span>}
        </div>
      </td>
    </tr>
  );
}
