import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Paginated } from '@nutrialert/shared';
import { api, errMsg } from '../api';
import { useAuth } from '../auth';
import { langCodes, useCategories, useLanguages, useSources } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { BackLink, Empty, ErrorBox, Field, LangStatus, PageHeader, Pager, Status } from '../components/ui';

interface ArticleListItem {
  id: string;
  slug: string;
  categoryId: string;
  status: string;
  title: string;
  updatedAt: string;
  languages: Record<string, string>;
}
interface Article {
  id: string;
  slug: string;
  categoryId: string;
  coverImageUrl: string | null;
  readMinutes: number;
  status: string;
  publishedAt: string | null;
  sources: { sourceId: string; section: string | null }[];
}

export function Articles() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const { data: langs } = useLanguages();
  const { data: cats } = useCategories();
  const q = useQuery({
    queryKey: ['articles', page, status, search],
    queryFn: () => api<Paginated<ArticleListItem>>('/admin/articles', { query: { page, status, q: search } }),
  });
  return (
    <>
      <PageHeader
        title="Guides"
        sub="Short articles in the Learn section. English must be verified before a guide can be published."
        actions={
          <Link className="btn primary" to="/articles/new">
            New guide
          </Link>
        }
      />
      <div className="filters">
        <input placeholder="Search titles" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'].map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ').toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox error={q.error} />
      {q.data && !q.data.items.length && <Empty>No guides match.</Empty>}
      {!!q.data?.items.length && (
        <table className="table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Topic</th>
              <th>Status</th>
              <th>Languages</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((a) => (
              <tr key={a.id}>
                <td>
                  <Link to={`/articles/${a.id}`}>{a.title}</Link>
                </td>
                <td>{cats?.find((c) => c.id === a.categoryId)?.name}</td>
                <td>
                  <Status value={a.status} />
                </td>
                <td>
                  <LangStatus languages={a.languages} codes={langCodes(langs)} />
                </td>
                <td className="muted">{new Date(a.updatedAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.data && <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}

export function ArticleEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can, canVerify } = useAuth();
  const { data: cats } = useCategories();
  const { data: sources } = useSources();
  const q = useQuery({ queryKey: ['article', id], queryFn: () => api<Article>(`/admin/articles/${id}`), enabled: !isNew });

  const [form, setForm] = useState({ slug: '', categoryId: '', coverImageUrl: '', readMinutes: 3, title: '', summary: '', body: '' });
  const [srcs, setSrcs] = useState<{ sourceId: string; section: string }[]>([]);
  useEffect(() => {
    if (q.data) {
      setForm((f) => ({ ...f, slug: q.data.slug, categoryId: q.data.categoryId, coverImageUrl: q.data.coverImageUrl ?? '', readMinutes: q.data.readMinutes }));
      setSrcs(q.data.sources.map((s) => ({ sourceId: s.sourceId, section: s.section ?? '' })));
    }
  }, [q.data]);

  const payload = () => ({
    slug: form.slug,
    categoryId: form.categoryId,
    coverImageUrl: form.coverImageUrl || null,
    readMinutes: Number(form.readMinutes),
    sources: srcs.filter((s) => s.sourceId).map((s) => ({ sourceId: s.sourceId, section: s.section || null })),
  });
  const save = useMutation({
    mutationFn: () =>
      isNew
        ? api<Article>('/admin/articles', { body: { ...payload(), title: form.title, summary: form.summary, body: form.body } })
        : api<Article>(`/admin/articles/${id}`, { method: 'PATCH', body: payload() }),
    onSuccess: (a) => {
      void qc.invalidateQueries({ queryKey: ['articles'] });
      void qc.invalidateQueries({ queryKey: ['article', a.id] });
      if (isNew) nav(`/articles/${a.id}`, { replace: true });
    },
  });
  const publish = useMutation({
    mutationFn: () => api(`/admin/articles/${id}/publish`, { method: 'POST' }),
    onSuccess: () => q.refetch(),
  });
  const setStatus = useMutation({
    mutationFn: (status: string) => api(`/admin/articles/${id}/status`, { body: { status } }),
    onSuccess: () => q.refetch(),
  });
  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ url: string }>('/admin/uploads', { form: fd });
    },
    onSuccess: (r) => setForm((f) => ({ ...f, coverImageUrl: r.url })),
  });

  const editable = can('EDITOR', 'REVIEWER');
  return (
    <>
      <BackLink to="/articles" label="Guides" />
      <PageHeader
        title={isNew ? 'New guide' : form.slug}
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

      <section className="card form-grid">
        <Field label="Web address (slug)" hint="Lowercase letters, numbers and dashes, e.g. safe-water-at-home">
          <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} disabled={!editable} />
        </Field>
        <Field label="Topic">
          <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} disabled={!editable}>
            <option value="">Choose a topic</option>
            {cats?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reading time (minutes)">
          <input type="number" min={1} max={60} value={form.readMinutes} onChange={(e) => setForm({ ...form, readMinutes: Number(e.target.value) })} disabled={!editable} />
        </Field>
        <Field label="Cover image" hint="Optional. JPEG, PNG or WebP under 5 MB. Keep it small — many users pay for data.">
          <div className="row">
            {form.coverImageUrl && <img src={form.coverImageUrl} alt="" className="thumb" />}
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={!editable} onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
          </div>
          {upload.error && <span className="error-text">{errMsg(upload.error)}</span>}
        </Field>

        <div className="field span-2">
          <span className="field-label">Sources</span>
          <span className="hint">Laws, standards and guidelines this guide is based on. Shown to readers.</span>
          {srcs.map((s, i) => (
            <div className="row" key={i}>
              <select value={s.sourceId} onChange={(e) => setSrcs(srcs.map((x, j) => (j === i ? { ...x, sourceId: e.target.value } : x)))} disabled={!editable}>
                <option value="">Choose source</option>
                {sources?.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.title}
                  </option>
                ))}
              </select>
              <input placeholder="Section (optional), e.g. Part III, s.12" value={s.section} onChange={(e) => setSrcs(srcs.map((x, j) => (j === i ? { ...x, section: e.target.value } : x)))} disabled={!editable} />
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
            <Field label="Title (English)">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Summary (English)">
              <input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            </Field>
            <Field label="Body (English, Markdown)" hint="Use ## for headings, - for bullet points, **bold** for emphasis.">
              <textarea rows={14} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </Field>
          </>
        )}
        <ErrorBox error={save.error} />
        {editable && (
          <div className="row span-2">
            <button className="btn primary" onClick={() => save.mutate()} disabled={save.isPending || !form.slug || !form.categoryId}>
              {save.isPending ? 'Saving…' : isNew ? 'Create guide' : 'Save settings'}
            </button>
          </div>
        )}
      </section>

      {!isNew && id && (
        <>
          <h2>Text and translations</h2>
          <TranslationEditor
            entity="article"
            id={id}
            fields={[
              { name: 'title', label: 'Title' },
              { name: 'summary', label: 'Summary', multiline: true, rows: 2 },
              { name: 'body', label: 'Body (Markdown)', multiline: true, rows: 16, hint: '## heading · - bullet · **bold**' },
            ]}
          />
        </>
      )}
    </>
  );
}
