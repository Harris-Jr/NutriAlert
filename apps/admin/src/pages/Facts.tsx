import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { FACT_VERDICTS, type Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useLanguages, useSources } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { BackLink, Empty, ErrorBox, Field, LangStatus, PageHeader, Pager, Status } from '../components/ui';
import { SuccessTick } from '../components/motion';

interface FactListItem {
  id: string;
  slug: string;
  kind: 'DID_YOU_KNOW' | 'MYTH_BUSTER';
  verdict: string | null;
  context: string | null;
  topic: string | null;
  refCode: string | null;
  origin: string;
  status: string;
  sourceCount: number;
  title: string;
  updatedAt: string;
  languages: Record<string, string>;
}
interface Fact {
  id: string;
  slug: string;
  kind: 'DID_YOU_KNOW' | 'MYTH_BUSTER';
  verdict: string | null;
  context: string | null;
  topic: string | null;
  audience: string | null;
  refCode: string | null;
  origin: string;
  status: string;
  reviewNote: string | null;
  sources: { sourceId: string; section: string | null }[];
}

export const KIND_LABEL = { DID_YOU_KNOW: 'Did you know?', MYTH_BUSTER: 'Myth Buster' } as const;
export const VERDICT_LABEL: Record<string, string> = {
  FALSE: 'False',
  NEEDS_CONTEXT: 'Needs context',
  TRUE: 'True',
  FOOD_SAFETY: 'Food-safety concern',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  CULTURAL_PRACTICE: 'Cultural practice',
};
const ORIGIN_LABEL: Record<string, string> = { CLIENT: 'Evidence bank', RESEARCH: 'Launch research', STAFF: 'Written here' };

export function Facts() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [origin, setOrigin] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const { canVerify } = useAuth();
  const { data: langs } = useLanguages();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['facts', page, status, kind, origin, search],
    queryFn: () =>
      api<Paginated<FactListItem>>('/admin/facts', { query: { page, status, kind, origin, q: search, pageSize: 20 } }),
  });
  const bulk = useMutation({
    mutationFn: (action: 'approve' | 'in_review' | 'archive') =>
      api<{ count: number }>('/admin/facts/bulk', { body: { ids: selected, action } }),
    onSuccess: (r, action) => {
      setDone(`${r.count} card${r.count === 1 ? '' : 's'} ${action === 'approve' ? 'published' : action === 'archive' ? 'archived' : 'sent back to review'}`);
      setSelected([]);
      void qc.invalidateQueries({ queryKey: ['facts'] });
    },
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
    setSelected([]);
  };
  const ids = q.data?.items.map((f) => f.id) ?? [];
  const all = ids.length > 0 && ids.every((id) => selected.includes(id));
  return (
    <>
      <PageHeader
        title="Myths & facts"
        sub="Short “Did you know?” and “Myth Buster” cards for Learn and the reminders. Every card needs a source, and a reviewer must approve the English before it is published."
        actions={
          <Link className="btn primary" to="/facts/new">
            New card
          </Link>
        }
      />
      <div className="filters">
        <input placeholder="Search text, topic, place or EB number" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
        <select value={kind} onChange={(e) => reset(setKind)(e.target.value)} aria-label="Type">
          <option value="">All types</option>
          <option value="DID_YOU_KNOW">Did you know?</option>
          <option value="MYTH_BUSTER">Myth Buster</option>
        </select>
        <select value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'].map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ').toLowerCase()}
            </option>
          ))}
        </select>
        <select value={origin} onChange={(e) => reset(setOrigin)(e.target.value)} aria-label="Origin">
          <option value="">All origins</option>
          {Object.entries(ORIGIN_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {canVerify && selected.length > 0 && (
        <div className="bulk-bar" role="region" aria-label="Selected cards">
          <span>
            <strong>{selected.length}</strong> selected
          </span>
          <button className="btn ok" onClick={() => bulk.mutate('approve')} disabled={bulk.isPending}>
            Approve English and publish
          </button>
          <button className="btn" onClick={() => bulk.mutate('in_review')} disabled={bulk.isPending}>
            Back to review
          </button>
          <button className="btn ghost" onClick={() => bulk.mutate('archive')} disabled={bulk.isPending}>
            Archive
          </button>
        </div>
      )}
      <ErrorBox error={q.error || bulk.error} />
      {done && !selected.length && (
        <p className="saved" role="status" key={done}>
          <SuccessTick /> {done}
        </p>
      )}
      {q.data && !q.data.items.length && <Empty>No cards match.</Empty>}
      {!!q.data?.items.length && (
        <table className="table">
          <thead>
            <tr>
              {canVerify && (
                <th className="check">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={all}
                    onChange={() => setSelected(all ? [] : ids)}
                  />
                </th>
              )}
              <th>Card</th>
              <th>Type</th>
              <th>Where</th>
              <th>Status</th>
              <th>Languages</th>
            </tr>
          </thead>
          <tbody key={page} className="page-fade">
            {q.data.items.map((f) => (
              <tr key={f.id}>
                {canVerify && (
                  <td className="check">
                    <input
                      type="checkbox"
                      aria-label={`Select ${f.title}`}
                      checked={selected.includes(f.id)}
                      onChange={() =>
                        setSelected((s) => (s.includes(f.id) ? s.filter((x) => x !== f.id) : [...s, f.id]))
                      }
                    />
                  </td>
                )}
                <td>
                  <Link to={`/facts/${f.id}`}>{f.title}</Link>
                  <div className="muted small">
                    {[f.refCode, ORIGIN_LABEL[f.origin], f.topic, f.sourceCount ? `${f.sourceCount} source${f.sourceCount > 1 ? 's' : ''}` : 'No source']
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                </td>
                <td>
                  {KIND_LABEL[f.kind]}
                  {f.verdict && <div className="muted small">{VERDICT_LABEL[f.verdict]}</div>}
                </td>
                <td>{f.context ?? <span className="muted">General</span>}</td>
                <td>
                  <Status value={f.status} />
                </td>
                <td>
                  <LangStatus languages={f.languages} codes={langCodes(langs)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.data && <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={(p) => { setPage(p); setSelected([]); }} />}
    </>
  );
}

const blank = { slug: '', kind: 'MYTH_BUSTER' as Fact['kind'], verdict: 'FALSE', context: '', topic: '', audience: '', refCode: '', title: '', body: '', detail: '' };

export function FactEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can, canVerify } = useAuth();
  const { data: sources } = useSources();
  const q = useQuery({ queryKey: ['fact', id], queryFn: () => api<Fact>(`/admin/facts/${id}`), enabled: !isNew });
  const [form, setForm] = useState(blank);
  const [srcs, setSrcs] = useState<{ sourceId: string; section: string }[]>([{ sourceId: '', section: '' }]);
  useEffect(() => {
    if (!q.data) return;
    const f = q.data;
    setForm((x) => ({
      ...x,
      slug: f.slug,
      kind: f.kind,
      verdict: f.verdict ?? '',
      context: f.context ?? '',
      topic: f.topic ?? '',
      audience: f.audience ?? '',
      refCode: f.refCode ?? '',
    }));
    setSrcs(f.sources.map((s) => ({ sourceId: s.sourceId, section: s.section ?? '' })));
  }, [q.data]);

  const payload = () => ({
    slug: form.slug,
    kind: form.kind,
    verdict: form.kind === 'MYTH_BUSTER' ? form.verdict || null : null,
    context: form.context || null,
    topic: form.topic || null,
    audience: form.audience || null,
    refCode: form.refCode || null,
    sources: srcs.filter((s) => s.sourceId).map((s) => ({ sourceId: s.sourceId, section: s.section || null })),
  });
  const save = useMutation({
    mutationFn: () =>
      isNew
        ? api<Fact>('/admin/facts', { body: { ...payload(), title: form.title, body: form.body, detail: form.detail || null } })
        : api<Fact>(`/admin/facts/${id}`, { method: 'PATCH', body: payload() }),
    onSuccess: (f) => {
      void qc.invalidateQueries({ queryKey: ['facts'] });
      void qc.invalidateQueries({ queryKey: ['fact', f.id] });
      if (isNew) nav(`/facts/${f.id}`, { replace: true });
    },
  });
  const publish = useMutation({ mutationFn: () => api(`/admin/facts/${id}/publish`, { method: 'POST' }), onSuccess: () => q.refetch() });
  const setStatus = useMutation({
    mutationFn: (status: string) => api(`/admin/facts/${id}/status`, { body: { status } }),
    onSuccess: () => q.refetch(),
  });
  const editable = can('EDITOR', 'REVIEWER');
  const myth = form.kind === 'MYTH_BUSTER';
  return (
    <>
      <BackLink to="/facts" label="Myths & facts" />
      <PageHeader
        title={isNew ? 'New card' : KIND_LABEL[form.kind]}
        sub={q.data?.refCode ? `${q.data.refCode} in the client’s evidence bank` : undefined}
        actions={
          !isNew &&
          q.data && (
            <>
              <Status value={q.data.status} />
              {canVerify && q.data.status !== 'PUBLISHED' && (
                <button className="btn ok" onClick={() => publish.mutate()} disabled={publish.isPending}>
                  Publish
                </button>
              )}
              {editable && q.data.status === 'DRAFT' && (
                <button className="btn" onClick={() => setStatus.mutate('IN_REVIEW')}>
                  Mark ready for review
                </button>
              )}
              {editable && q.data.status !== 'ARCHIVED' && (
                <button className="btn ghost" onClick={() => setStatus.mutate('ARCHIVED')}>
                  Archive
                </button>
              )}
            </>
          )
        }
      />
      <ErrorBox error={q.error || publish.error || setStatus.error} />
      {q.data?.reviewNote && (
        <p className="notice info" role="note">
          {q.data.reviewNote}
        </p>
      )}

      <section className="card form-grid">
        <Field label="Type">
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Fact['kind'] })} disabled={!editable}>
            <option value="MYTH_BUSTER">Myth Buster</option>
            <option value="DID_YOU_KNOW">Did you know?</option>
          </select>
        </Field>
        {myth && (
          <Field label="Verdict">
            <select value={form.verdict} onChange={(e) => setForm({ ...form, verdict: e.target.value })} disabled={!editable}>
              {FACT_VERDICTS.map((v) => (
                <option key={v} value={v}>
                  {VERDICT_LABEL[v]}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Where the belief is documented" hint="Country or community named in the source. Leave empty for general facts. Don’t attribute a belief to a whole tribe or province without evidence.">
          <input value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} disabled={!editable} />
        </Field>
        <Field label="Topic or food" hint="For example Eggs, Cassava or Food safety.">
          <input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} disabled={!editable} />
        </Field>
        <Field label="Most relevant to">
          <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} disabled={!editable}>
            <option value="">Everyone</option>
            <option value="PREGNANCY">Pregnancy and new mothers</option>
            <option value="CHILDREN">Babies and children</option>
          </select>
        </Field>
        <Field label="Web address (slug)" hint="Lowercase letters, numbers and dashes.">
          <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} disabled={!editable} />
        </Field>

        <div className="field span-2">
          <span className="field-label">Sources</span>
          <span className="hint">At least one is required before publishing. Shown to readers under the card.</span>
          {srcs.map((s, i) => (
            <div className="row" key={i}>
              <select
                aria-label={`Source ${i + 1}`}
                value={s.sourceId}
                onChange={(e) => setSrcs(srcs.map((x, j) => (j === i ? { ...x, sourceId: e.target.value } : x)))}
                disabled={!editable}
              >
                <option value="">Choose source</option>
                {sources?.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.title}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Section of source ${i + 1}`}
                placeholder="Section or page (optional)"
                value={s.section}
                onChange={(e) => setSrcs(srcs.map((x, j) => (j === i ? { ...x, section: e.target.value } : x)))}
                disabled={!editable}
              />
              {editable && (
                <button className="btn ghost" onClick={() => setSrcs(srcs.filter((_, j) => j !== i))}>
                  Remove
                </button>
              )}
            </div>
          ))}
          {editable && (
            <button className="btn ghost self-start" onClick={() => setSrcs([...srcs, { sourceId: '', section: '' }])}>
              Add source
            </button>
          )}
        </div>

        {isNew && (
          <>
            <Field label={myth ? 'The myth, as people say it (English)' : 'The fact (English)'}>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="What the evidence says (English)">
              <textarea rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </Field>
            <Field label="Extra detail (optional)" hint="For example the nutrients involved.">
              <textarea rows={2} value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} />
            </Field>
          </>
        )}
        <ErrorBox error={save.error} />
        {editable && (
          <div className="row span-2">
            <button
              className="btn primary"
              onClick={() => save.mutate()}
              disabled={save.isPending || !form.slug || (isNew && (!form.title || !form.body))}
            >
              {save.isPending ? 'Saving…' : isNew ? 'Create card' : 'Save settings'}
            </button>
          </div>
        )}
      </section>

      {!isNew && id && (
        <>
          <h2>Text and translations</h2>
          <TranslationEditor
            entity="fact"
            id={id}
            fields={[
              { name: 'title', label: myth ? 'The myth' : 'The fact' },
              { name: 'body', label: 'What the evidence says', multiline: true, rows: 5 },
              { name: 'detail', label: 'Extra detail (optional)', multiline: true, rows: 2 },
            ]}
          />
        </>
      )}
    </>
  );
}
