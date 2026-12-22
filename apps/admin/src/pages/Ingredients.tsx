import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { INGREDIENT_KINDS, type Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useLanguages, useSources } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { BackLink, Empty, ErrorBox, Field, LangStatus, PageHeader, Pager } from '../components/ui';

interface Ingredient {
  id: string;
  key: string;
  eNumber: string | null;
  kind: string;
  isAllergen: boolean;
  flags: string[];
  synonyms: string[];
  sourceId: string | null;
  languages?: Record<string, string>;
}
interface Unknown {
  id: string;
  key: string;
  seenCount: number;
  lastSeen: string;
}

const FLAGS = [
  ['added_sugar', 'Counts as added sugar'],
  ['sodium', 'Source of sodium'],
  ['saturated_fat', 'High in saturated fat'],
] as const;

export function Ingredients() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data: langs } = useLanguages();
  const { can } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ingredients', page, search], queryFn: () => api<Paginated<Ingredient>>('/admin/ingredients', { query: { page, q: search } }) });
  const unknown = useQuery({ queryKey: ['unknown-ingredients'], queryFn: () => api<Unknown[]>('/admin/ingredients/unknown') });
  const dismiss = useMutation({
    mutationFn: (id: string) => api(`/admin/ingredients/unknown/${id}/dismiss`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['unknown-ingredients'] }),
  });

  return (
    <>
      <PageHeader
        title="Ingredients"
        sub="Reviewed explanations used by the label scanner. Ingredients without one get an automatic explanation marked “not yet reviewed”."
        actions={
          can('EDITOR', 'REVIEWER') && (
            <Link className="btn primary" to="/ingredients/new">
              Add ingredient
            </Link>
          )
        }
      />
      {!!unknown.data?.length && (
        <section className="card">
          <h2>Seen on scans, not yet explained</h2>
          <p className="muted">Most frequent first. Add the common ones so users get a reviewed explanation.</p>
          <div className="chips">
            {unknown.data.slice(0, 40).map((u) => (
              <span key={u.id} className="chip">
                <Link to={`/ingredients/new?key=${encodeURIComponent(u.key)}`}>{u.key}</Link>
                <span className="muted small">×{u.seenCount}</span>
                {can('EDITOR', 'REVIEWER') && (
                  <button className="link" aria-label={`Dismiss ${u.key}`} onClick={() => dismiss.mutate(u.id)}>
                    ✕
                  </button>
                )}
              </span>
            ))}
          </div>
        </section>
      )}
      <div className="filters">
        <input placeholder="Search name, synonym or E-number" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      <ErrorBox error={q.error} />
      {q.data && !q.data.items.length && <Empty>No ingredients match.</Empty>}
      {!!q.data?.items.length && (
        <table className="table">
          <thead>
            <tr>
              <th>Ingredient</th>
              <th>E-number</th>
              <th>Kind</th>
              <th>Allergen</th>
              <th>Languages</th>
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((i) => (
              <tr key={i.id}>
                <td>
                  <Link to={`/ingredients/${i.id}`}>{i.key}</Link>
                  {i.synonyms.length > 0 && <div className="muted small">{i.synonyms.join(', ')}</div>}
                </td>
                <td>{i.eNumber}</td>
                <td>{i.kind.toLowerCase()}</td>
                <td>{i.isAllergen ? 'Yes' : ''}</td>
                <td>
                  <LangStatus languages={i.languages ?? {}} codes={langCodes(langs)} />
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

export function IngredientEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { data: sources } = useSources();
  const q = useQuery({ queryKey: ['ingredient', id], queryFn: () => api<Ingredient>(`/admin/ingredients/${id}`), enabled: !isNew });
  const [f, setF] = useState({ key: params.get('key') ?? '', eNumber: '', kind: 'OTHER', isAllergen: false, flags: [] as string[], synonyms: '', sourceId: '', name: '', purpose: '', relevance: '' });
  useEffect(() => {
    if (q.data) setF((x) => ({ ...x, key: q.data.key, eNumber: q.data.eNumber ?? '', kind: q.data.kind, isAllergen: q.data.isAllergen, flags: q.data.flags, synonyms: q.data.synonyms.join(', '), sourceId: q.data.sourceId ?? '' }));
  }, [q.data]);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        key: f.key,
        eNumber: f.eNumber || null,
        kind: f.kind,
        isAllergen: f.isAllergen,
        flags: f.flags,
        synonyms: f.synonyms.split(',').map((s) => s.trim()).filter(Boolean),
        sourceId: f.sourceId || null,
      };
      return isNew ? api<Ingredient>('/admin/ingredients', { body: { ...body, name: f.name, purpose: f.purpose, relevance: f.relevance } }) : api<Ingredient>(`/admin/ingredients/${id}`, { method: 'PATCH', body });
    },
    onSuccess: (i) => {
      void qc.invalidateQueries({ queryKey: ['ingredients'] });
      void qc.invalidateQueries({ queryKey: ['unknown-ingredients'] });
      if (isNew) nav(`/ingredients/${i.id}`, { replace: true });
    },
  });
  const editable = can('EDITOR', 'REVIEWER');

  return (
    <>
      <BackLink to="/ingredients" label="Ingredients" />
      <PageHeader title={isNew ? 'Add ingredient' : f.key} />
      <ErrorBox error={q.error} />
      <section className="card form-grid">
        <Field label="Name as found on labels" hint="Lowercase, e.g. sodium benzoate">
          <input value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} disabled={!editable} />
        </Field>
        <Field label="Other spellings" hint="Comma-separated, e.g. benzoate of soda">
          <input value={f.synonyms} onChange={(e) => setF({ ...f, synonyms: e.target.value })} disabled={!editable} />
        </Field>
        <Field label="E-number" hint="e.g. E211">
          <input value={f.eNumber} onChange={(e) => setF({ ...f, eNumber: e.target.value })} disabled={!editable} />
        </Field>
        <Field label="Kind">
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} disabled={!editable}>
            {INGREDIENT_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Source">
          <select value={f.sourceId} onChange={(e) => setF({ ...f, sourceId: e.target.value })} disabled={!editable}>
            <option value="">None</option>
            {sources?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </Field>
        <div className="field">
          <span className="field-label">Flags</span>
          <label className="row">
            <input type="checkbox" checked={f.isAllergen} onChange={(e) => setF({ ...f, isAllergen: e.target.checked })} disabled={!editable} /> Common allergen
          </label>
          {FLAGS.map(([k, label]) => (
            <label key={k} className="row">
              <input
                type="checkbox"
                checked={f.flags.includes(k)}
                disabled={!editable}
                onChange={(e) => setF({ ...f, flags: e.target.checked ? [...f.flags, k] : f.flags.filter((x) => x !== k) })}
              />
              {label}
            </label>
          ))}
        </div>
        {isNew && (
          <>
            <Field label="Display name (English)">
              <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label="What it is used for (English)">
              <textarea rows={2} value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} />
            </Field>
            <Field label="Nutritional or health relevance (English)" hint="Neutral and factual. Never say an ingredient causes or cures disease.">
              <textarea rows={3} value={f.relevance} onChange={(e) => setF({ ...f, relevance: e.target.value })} />
            </Field>
          </>
        )}
        <ErrorBox error={save.error} />
        {editable && (
          <div className="span-2">
            <button className="btn primary" disabled={save.isPending || !f.key || (isNew && (!f.name || !f.purpose || !f.relevance))} onClick={() => save.mutate()}>
              {isNew ? 'Add ingredient' : 'Save'}
            </button>
          </div>
        )}
      </section>
      {!isNew && id && (
        <>
          <h2>Explanation and translations</h2>
          <TranslationEditor
            entity="ingredient"
            id={id}
            fields={[
              { name: 'name', label: 'Display name' },
              { name: 'purpose', label: 'What it is used for', multiline: true, rows: 2 },
              { name: 'relevance', label: 'Nutritional or health relevance', multiline: true, rows: 3 },
            ]}
          />
        </>
      )}
    </>
  );
}
