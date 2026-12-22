import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ALERT_KINDS, ALERT_SEVERITIES, type Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useLanguages, useSources } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { BackLink, Empty, ErrorBox, Field, LangStatus, PageHeader, Pager, Status } from '../components/ui';

interface AlertRow {
  id: string;
  kind: string;
  severity: string;
  status: string;
  title: string;
  sourceName: string;
  sourceUrl: string | null;
  sourceId: string | null;
  issuedAt: string;
  expiresAt: string | null;
  productName: string | null;
  batchInfo: string | null;
  region: string | null;
  pushSentAt: string | null;
  languages?: Record<string, string>;
}

export function Alerts() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data: langs } = useLanguages();
  const { can } = useAuth();
  const q = useQuery({ queryKey: ['alerts', page, status], queryFn: () => api<Paginated<AlertRow>>('/admin/alerts', { query: { page, status } }) });
  return (
    <>
      <PageHeader
        title="Alerts"
        sub="Official notices must name their source and date. Warnings and critical alerts are sent as notifications when published."
        actions={
          can('EDITOR', 'REVIEWER') && (
            <Link className="btn primary" to="/alerts/new">
              New alert
            </Link>
          )
        }
      />
      <div className="filters">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <ErrorBox error={q.error} />
      {q.data && !q.data.items.length && <Empty>No alerts yet.</Empty>}
      {!!q.data?.items.length && (
        <table className="table">
          <thead>
            <tr>
              <th>Alert</th>
              <th>Kind</th>
              <th>Source</th>
              <th>Issued</th>
              <th>Status</th>
              <th>Languages</th>
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((a) => (
              <tr key={a.id}>
                <td>
                  <Link to={`/alerts/${a.id}`}>{a.title}</Link>
                  {a.severity !== 'INFO' && <span className={`badge ${a.severity === 'CRITICAL' ? 'bad' : 'warn'}`}>{a.severity.toLowerCase()}</span>}
                </td>
                <td>{a.kind === 'OFFICIAL' ? 'Official notice' : 'Safety tip'}</td>
                <td>{a.sourceName}</td>
                <td className="muted">{new Date(a.issuedAt).toLocaleDateString()}</td>
                <td>
                  <Status value={a.status} />
                </td>
                <td>
                  <LangStatus languages={a.languages ?? {}} codes={langCodes(langs)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.data && <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}

const toInputDate = (d?: string | null) => (d ? d.slice(0, 10) : '');

export function AlertEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can, canVerify } = useAuth();
  const { data: sources } = useSources();
  const q = useQuery({ queryKey: ['alert', id], queryFn: () => api<AlertRow>(`/admin/alerts/${id}`), enabled: !isNew });
  const [f, setF] = useState({
    kind: 'OFFICIAL',
    severity: 'WARNING',
    sourceId: '',
    sourceName: '',
    sourceUrl: '',
    issuedAt: new Date().toISOString().slice(0, 10),
    expiresAt: '',
    productName: '',
    batchInfo: '',
    region: '',
    title: '',
    body: '',
  });
  useEffect(() => {
    if (q.data)
      setF((x) => ({
        ...x,
        kind: q.data.kind,
        severity: q.data.severity,
        sourceId: q.data.sourceId ?? '',
        sourceName: q.data.sourceName,
        sourceUrl: q.data.sourceUrl ?? '',
        issuedAt: toInputDate(q.data.issuedAt),
        expiresAt: toInputDate(q.data.expiresAt),
        productName: q.data.productName ?? '',
        batchInfo: q.data.batchInfo ?? '',
        region: q.data.region ?? '',
      }));
  }, [q.data]);

  const save = useMutation({
    mutationFn: () => {
      const base = {
        kind: f.kind,
        severity: f.severity,
        sourceId: f.sourceId || null,
        sourceName: f.sourceName,
        sourceUrl: f.sourceUrl || null,
        issuedAt: f.issuedAt,
        expiresAt: f.expiresAt || null,
        productName: f.productName || null,
        batchInfo: f.batchInfo || null,
        region: f.region || null,
      };
      return isNew ? api<AlertRow>('/admin/alerts', { body: { ...base, title: f.title, body: f.body } }) : api<AlertRow>(`/admin/alerts/${id}`, { method: 'PATCH', body: base });
    },
    onSuccess: (a) => {
      void qc.invalidateQueries({ queryKey: ['alerts'] });
      if (isNew) nav(`/alerts/${a.id}`, { replace: true });
      else void q.refetch();
    },
  });
  const publish = useMutation({
    mutationFn: (notify: boolean) => api<{ pushed: number }>(`/admin/alerts/${id}/publish`, { body: { notify } }),
    onSuccess: (r) => {
      if (r.pushed) alert(`Published and sent to ${r.pushed} devices.`);
      void q.refetch();
    },
  });
  const setStatus = useMutation({ mutationFn: (status: string) => api(`/admin/alerts/${id}/status`, { body: { status } }), onSuccess: () => q.refetch() });
  const editable = can('EDITOR', 'REVIEWER');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <BackLink to="/alerts" label="Alerts" />
      <PageHeader
        title={isNew ? 'New alert' : 'Edit alert'}
        actions={
          q.data && (
            <>
              <Status value={q.data.status} />
              {q.data.pushSentAt && <span className="badge info">notified {new Date(q.data.pushSentAt).toLocaleDateString()}</span>}
              {canVerify && q.data.status !== 'PUBLISHED' && (
                <button
                  className="btn ok"
                  onClick={() => {
                    const notify = q.data.severity !== 'INFO' && !q.data.pushSentAt ? confirm('Send a notification to all opted-in devices too?') : false;
                    publish.mutate(notify);
                  }}>
                  Publish
                </button>
              )}
              {editable && q.data.status === 'PUBLISHED' && (
                <button className="btn ghost" onClick={() => setStatus.mutate('ARCHIVED')}>
                  Withdraw
                </button>
              )}
            </>
          )
        }
      />
      <ErrorBox error={q.error || publish.error || setStatus.error} />
      <section className="card form-grid">
        <Field label="Kind" hint="Official notices come from an authority. Safety tips are general education.">
          <select value={f.kind} onChange={set('kind')} disabled={!editable}>
            {ALERT_KINDS.map((k) => (
              <option key={k} value={k}>
                {k === 'OFFICIAL' ? 'Official notice' : 'Safety tip (educational)'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Severity" hint="Warning and critical alerts can be sent as notifications.">
          <select value={f.severity} onChange={set('severity')} disabled={!editable}>
            {ALERT_SEVERITIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Source name" hint="Shown to users, e.g. Ministry of Health, ZABS, Lusaka City Council">
          <input value={f.sourceName} onChange={set('sourceName')} disabled={!editable} />
        </Field>
        <Field label="Source link">
          <input value={f.sourceUrl} onChange={set('sourceUrl')} placeholder="https://" disabled={!editable} />
        </Field>
        <Field label="Linked reference (optional)">
          <select value={f.sourceId} onChange={set('sourceId')} disabled={!editable}>
            <option value="">None</option>
            {sources?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date issued">
          <input type="date" value={f.issuedAt} onChange={set('issuedAt')} disabled={!editable} />
        </Field>
        <Field label="Hide after (optional)">
          <input type="date" value={f.expiresAt} onChange={set('expiresAt')} disabled={!editable} />
        </Field>
        <Field label="Product (recalls)">
          <input value={f.productName} onChange={set('productName')} disabled={!editable} />
        </Field>
        <Field label="Batch / lot details">
          <input value={f.batchInfo} onChange={set('batchInfo')} disabled={!editable} />
        </Field>
        <Field label="Area affected">
          <input value={f.region} onChange={set('region')} placeholder="e.g. Nationwide, Lusaka Province" disabled={!editable} />
        </Field>
        {isNew && (
          <>
            <Field label="Title (English)">
              <input value={f.title} onChange={set('title')} />
            </Field>
            <Field label="Message (English)">
              <textarea rows={5} value={f.body} onChange={set('body')} />
            </Field>
          </>
        )}
        <ErrorBox error={save.error} />
        {editable && (
          <div className="span-2">
            <button className="btn primary" onClick={() => save.mutate()} disabled={save.isPending || !f.sourceName || (isNew && (!f.title || !f.body))}>
              {isNew ? 'Create alert' : 'Save details'}
            </button>
          </div>
        )}
      </section>
      {!isNew && id && (
        <>
          <h2>Text and translations</h2>
          <TranslationEditor entity="alert" id={id} fields={[{ name: 'title', label: 'Title' }, { name: 'body', label: 'Message', multiline: true, rows: 5 }]} />
        </>
      )}
    </>
  );
}

interface Feed {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  lastFetchedAt: string | null;
  lastError: string | null;
  _count: { imports: number };
}
interface Import {
  id: string;
  title: string;
  summary: string | null;
  url: string | null;
  publishedAt: string | null;
  feed: { name: string };
}

export function AlertFeeds() {
  const { can } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const feeds = useQuery({ queryKey: ['feeds'], queryFn: () => api<Feed[]>('/admin/alert-feeds') });
  const imports = useQuery({ queryKey: ['imports'], queryFn: () => api<Import[]>('/admin/alert-imports') });
  const [nf, setNf] = useState({ name: '', url: '' });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['feeds'] });
    void qc.invalidateQueries({ queryKey: ['imports'] });
  };
  const add = useMutation({ mutationFn: () => api('/admin/alert-feeds', { body: { ...nf, enabled: true } }), onSuccess: () => { setNf({ name: '', url: '' }); refresh(); } });
  const toggle = useMutation({ mutationFn: (f: Feed) => api(`/admin/alert-feeds/${f.id}`, { method: 'PATCH', body: { enabled: !f.enabled } }), onSuccess: refresh });
  const fetchNow = useMutation({ mutationFn: () => api<{ added: number }>('/admin/alert-feeds/fetch', { method: 'POST' }), onSuccess: refresh });
  const approve = useMutation({ mutationFn: (id: string) => api<{ id: string }>(`/admin/alert-imports/${id}/approve`, { method: 'POST' }), onSuccess: (a) => nav(`/alerts/${a.id}`) });
  const reject = useMutation({ mutationFn: (id: string) => api(`/admin/alert-imports/${id}/reject`, { method: 'POST' }), onSuccess: refresh });

  return (
    <>
      <PageHeader
        title="Official feeds"
        sub="News or notice feeds (RSS/Atom) from authorities are checked every few hours. New items wait here — nothing reaches users until someone approves, verifies and publishes it."
        actions={
          can('EDITOR', 'REVIEWER') && (
            <button className="btn" onClick={() => fetchNow.mutate()} disabled={fetchNow.isPending}>
              {fetchNow.isPending ? 'Checking…' : 'Check feeds now'}
            </button>
          )
        }
      />
      <ErrorBox error={feeds.error || imports.error || approve.error || fetchNow.error} />
      <h2>Waiting for review</h2>
      {imports.data && !imports.data.length && <Empty>No new notices.</Empty>}
      {imports.data?.map((i) => (
        <div key={i.id} className="card import">
          <div className="row space">
            <strong>{i.title}</strong>
            <span className="muted small">
              {i.feed.name}
              {i.publishedAt && ` · ${new Date(i.publishedAt).toLocaleDateString()}`}
            </span>
          </div>
          {i.summary && <p className="muted">{i.summary}</p>}
          <div className="row">
            {i.url && (
              <a href={i.url} target="_blank" rel="noreferrer">
                Open original
              </a>
            )}
            {can('EDITOR', 'REVIEWER') && (
              <>
                <button className="btn primary" onClick={() => approve.mutate(i.id)}>
                  Turn into draft alert
                </button>
                <button className="btn ghost" onClick={() => reject.mutate(i.id)}>
                  Not relevant
                </button>
              </>
            )}
          </div>
        </div>
      ))}

      <h2>Feeds</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Address</th>
            <th>Last checked</th>
            <th>Waiting</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {feeds.data?.map((f) => (
            <tr key={f.id}>
              <td>{f.name}</td>
              <td className="mono small">{f.url}</td>
              <td className="muted">
                {f.lastFetchedAt ? new Date(f.lastFetchedAt).toLocaleString() : 'never'}
                {f.lastError && <div className="error-text">{f.lastError}</div>}
              </td>
              <td>{f._count.imports}</td>
              <td>
                {can('ADMIN') && (
                  <button className="btn ghost" onClick={() => toggle.mutate(f)}>
                    {f.enabled ? 'Pause' : 'Resume'}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {can('ADMIN') && (
        <section className="card form-grid">
          <Field label="Feed name" hint="Shown as the alert source, e.g. Zambia Bureau of Standards">
            <input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
          </Field>
          <Field label="Feed address (RSS or Atom)">
            <input value={nf.url} onChange={(e) => setNf({ ...nf, url: e.target.value })} placeholder="https://…/feed" />
          </Field>
          <ErrorBox error={add.error} />
          <div className="span-2">
            <button className="btn primary" disabled={!nf.name || !nf.url} onClick={() => add.mutate()}>
              Add feed
            </button>
          </div>
        </section>
      )}
    </>
  );
}
