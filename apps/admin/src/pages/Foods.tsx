import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useLanguages, useSources } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { CsvImport } from '../components/CsvImport';
import { BackLink, Empty, ErrorBox, Field, LangStatus, PageHeader, Pager } from '../components/ui';

interface Food {
  id: string;
  code: string | null;
  group: string | null;
  kcalPer100g: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fibreG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  defaultPortionG: number;
  portionUnits: { label: string; grams: number }[];
  sourceId: string | null;
  name?: string;
  languages?: Record<string, string>;
  source?: { title: string } | null;
}

export function Foods() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data: langs } = useLanguages();
  const { can } = useAuth();
  const q = useQuery({ queryKey: ['foods', page, search], queryFn: () => api<Paginated<Food>>('/admin/foods', { query: { page, q: search } }) });
  return (
    <>
      <PageHeader
        title="Food table"
        sub="Energy and nutrients per 100 g, used for meal estimates. Load the official Zambian food composition table here — the seeded values are placeholders."
        actions={
          can('EDITOR', 'REVIEWER') && (
            <>
              <Link className="btn" to="/foods/import">
                Import CSV
              </Link>
              <Link className="btn primary" to="/foods/new">
                Add food
              </Link>
            </>
          )
        }
      />
      <div className="filters">
        <input placeholder="Search foods" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      <ErrorBox error={q.error} />
      {q.data && !q.data.items.length && <Empty>No foods match.</Empty>}
      {!!q.data?.items.length && (
        <table className="table">
          <thead>
            <tr>
              <th>Food</th>
              <th>Group</th>
              <th className="num">kcal/100 g</th>
              <th className="num">Usual portion</th>
              <th>Source</th>
              <th>Names</th>
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((f) => (
              <tr key={f.id}>
                <td>
                  <Link to={`/foods/${f.id}`}>{f.name}</Link>
                </td>
                <td>{f.group}</td>
                <td className="num">{f.kcalPer100g}</td>
                <td className="num">{f.defaultPortionG} g</td>
                <td className="muted small">{f.source?.title}</td>
                <td>
                  <LangStatus languages={f.languages ?? {}} codes={langCodes(langs)} />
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

const num = (v: string) => (v === '' ? null : Number(v));

export function FoodEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { data: sources } = useSources();
  const q = useQuery({ queryKey: ['food', id], queryFn: () => api<Food>(`/admin/foods/${id}`), enabled: !isNew });
  const [f, setF] = useState<Record<string, string>>({ name: '', aliases: '', code: '', group: '', kcalPer100g: '', proteinG: '', carbsG: '', fatG: '', fibreG: '', sugarG: '', sodiumMg: '', defaultPortionG: '100', sourceId: '' });
  const [units, setUnits] = useState<{ label: string; grams: number }[]>([]);
  useEffect(() => {
    if (!q.data) return;
    const d = q.data;
    setF((x) => ({
      ...x,
      code: d.code ?? '',
      group: d.group ?? '',
      kcalPer100g: String(d.kcalPer100g),
      proteinG: d.proteinG?.toString() ?? '',
      carbsG: d.carbsG?.toString() ?? '',
      fatG: d.fatG?.toString() ?? '',
      fibreG: d.fibreG?.toString() ?? '',
      sugarG: d.sugarG?.toString() ?? '',
      sodiumMg: d.sodiumMg?.toString() ?? '',
      defaultPortionG: String(d.defaultPortionG),
      sourceId: d.sourceId ?? '',
    }));
    setUnits(d.portionUnits ?? []);
  }, [q.data]);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        code: f.code || null,
        group: f.group || null,
        sourceId: f.sourceId || null,
        kcalPer100g: Number(f.kcalPer100g),
        proteinG: num(f.proteinG),
        carbsG: num(f.carbsG),
        fatG: num(f.fatG),
        fibreG: num(f.fibreG),
        sugarG: num(f.sugarG),
        sodiumMg: num(f.sodiumMg),
        defaultPortionG: Number(f.defaultPortionG),
        portionUnits: units.filter((u) => u.label && u.grams > 0),
      };
      return isNew
        ? api<Food>('/admin/foods', { body: { ...body, name: f.name, aliases: f.aliases.split(',').map((a) => a.trim()).filter(Boolean) } })
        : api<Food>(`/admin/foods/${id}`, { method: 'PATCH', body });
    },
    onSuccess: (food) => {
      void qc.invalidateQueries({ queryKey: ['foods'] });
      if (isNew) nav(`/foods/${food.id}`, { replace: true });
    },
  });
  const editable = can('EDITOR', 'REVIEWER');
  const input = (k: string, label: string, hint?: string, type = 'number') => (
    <Field label={label} hint={hint}>
      <input type={type} step="any" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={!editable} />
    </Field>
  );

  return (
    <>
      <BackLink to="/foods" label="Food table" />
      <PageHeader title={isNew ? 'Add food' : 'Edit food'} sub="Values per 100 g of the food as eaten (cooked where applicable)." />
      <ErrorBox error={q.error} />
      <section className="card form-grid">
        {isNew && input('name', 'Name (English)', 'e.g. Nshima', 'text')}
        {isNew && input('aliases', 'Other names', 'Comma-separated, e.g. nsima, ubwali — helps matching photos and searches', 'text')}
        {input('code', 'Code in composition table', 'Optional — lets you re-import updates', 'text')}
        {input('group', 'Food group', 'e.g. Cereals, Legumes, Fish', 'text')}
        {input('kcalPer100g', 'Energy (kcal per 100 g)')}
        {input('defaultPortionG', 'Usual portion (g)', 'Used when a food is added by hand')}
        {input('proteinG', 'Protein (g)')}
        {input('carbsG', 'Carbohydrate (g)')}
        {input('fatG', 'Fat (g)')}
        {input('fibreG', 'Fibre (g)')}
        {input('sugarG', 'Sugars (g)')}
        {input('sodiumMg', 'Sodium (mg)')}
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
        <div className="field span-2">
          <span className="field-label">Household measures</span>
          <span className="hint">Quick portion buttons in the app, e.g. "1 serving spoon" = 60 g.</span>
          {units.map((u, i) => (
            <div className="row" key={i}>
              <input value={u.label} placeholder="Label" onChange={(e) => setUnits(units.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} disabled={!editable} />
              <input type="number" value={u.grams} onChange={(e) => setUnits(units.map((x, j) => (j === i ? { ...x, grams: Number(e.target.value) } : x)))} disabled={!editable} />
              <span>g</span>
              {editable && (
                <button className="btn ghost" onClick={() => setUnits(units.filter((_, j) => j !== i))}>
                  Remove
                </button>
              )}
            </div>
          ))}
          {editable && (
            <button className="btn ghost self-start" onClick={() => setUnits([...units, { label: '', grams: 100 }])}>
              Add measure
            </button>
          )}
        </div>
        <ErrorBox error={save.error} />
        {editable && (
          <div className="span-2">
            <button className="btn primary" disabled={save.isPending || !f.kcalPer100g || (isNew && !f.name)} onClick={() => save.mutate()}>
              {isNew ? 'Add food' : 'Save values'}
            </button>
          </div>
        )}
      </section>
      {!isNew && id && (
        <>
          <h2>Names in each language</h2>
          <p className="muted">Local names help people search, and help match meal photos.</p>
          <TranslationEditor
            entity="food"
            id={id}
            fields={[
              { name: 'name', label: 'Name' },
              { name: 'aliases', label: 'Other names', list: true, hint: 'Comma-separated' },
            ]}
          />
        </>
      )}
    </>
  );
}

const EXAMPLE = `code,name,aliases,group,kcalPer100g,proteinG,carbsG,fatG,fibreG,sugarG,sodiumMg,defaultPortionG,portions,source
ZM001,Nshima,"nsima; ubwali",Cereals,118,2.5,25.5,0.6,1,,,300,"1 small lump=100; 1 plate serving=300",
`;

export function FoodImport() {
  const { canVerify } = useAuth();
  const [markVerified, setMarkVerified] = useState(false);
  return (
    <>
      <BackLink to="/foods" label="Food table" />
      <PageHeader title="Import food composition table" sub="Rows with a code that already exists are updated, so you can re-import a corrected table." />
      <CsvImport
        columns={[
          { name: 'code', hint: 'Code from the composition table (recommended)' },
          { name: 'name', hint: 'English name' },
          { name: 'aliases', hint: 'Other names separated by ;' },
          { name: 'group', hint: 'Food group' },
          { name: 'kcalPer100g', hint: 'Required' },
          { name: 'proteinG, carbsG, fatG, fibreG, sugarG, sodiumMg', hint: 'Optional, per 100 g' },
          { name: 'defaultPortionG', hint: 'Usual portion in grams' },
          { name: 'portions', hint: 'Optional: "label=grams; label=grams"' },
          { name: 'source', hint: 'Optional. Exact title from Sources & laws' },
        ]}
        example={EXAMPLE}
        toRow={(r) => {
          const n = (k: string) => (r[k] === undefined || r[k].trim() === '' ? null : Number(r[k]));
          return {
            code: r.code?.trim() || null,
            name: r.name?.trim(),
            aliases: (r.aliases ?? '').split(';').map((a) => a.trim()).filter(Boolean),
            group: r.group?.trim() || null,
            kcalPer100g: Number(r.kcalPer100g),
            proteinG: n('proteinG'),
            carbsG: n('carbsG'),
            fatG: n('fatG'),
            fibreG: n('fibreG'),
            sugarG: n('sugarG'),
            sodiumMg: n('sodiumMg'),
            defaultPortionG: Number(r.defaultPortionG || 100),
            portionUnits: (r.portions ?? '')
              .split(';')
              .map((p) => p.split('='))
              .filter((p) => p.length === 2 && p[0].trim())
              .map(([label, g]) => ({ label: label.trim(), grams: Number(g) })),
            source: r.source?.trim() || undefined,
          };
        }}
        onImport={(rows) => api('/admin/foods/import', { body: { rows, markVerified } })}
        extra={
          canVerify && (
            <label className="row">
              <input type="checkbox" checked={markVerified} onChange={(e) => setMarkVerified(e.target.checked)} />
              Values come straight from the official table — mark English names as verified.
            </label>
          )
        }
      />
    </>
  );
}
