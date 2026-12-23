import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { SOURCE_TYPES } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useSources, type SourceRow } from '../hooks';
import { ErrorBox, Field, PageHeader, Pager } from '../components/ui';
import { useClientPage } from '../components/motion';

const blank = { title: '', type: 'LEGISLATION', publisher: '', year: '', url: '', citation: '' };

export function Sources() {
  const { data, error } = useSources();
  const { can } = useAuth();
  const qc = useQueryClient();
  const paged = useClientPage(data, 20);
  const [editing, setEditing] = useState<string | null>(null);
  const [f, setF] = useState(blank);
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, year: f.year ? Number(f.year) : null, publisher: f.publisher || null, url: f.url || null, citation: f.citation || null };
      return editing ? api(`/admin/sources/${editing}`, { method: 'PATCH', body }) : api('/admin/sources', { body });
    },
    onSuccess: () => {
      setF(blank);
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['sources'] });
    },
  });
  const edit = (s: SourceRow) => {
    setEditing(s.id);
    setF({ title: s.title, type: s.type, publisher: s.publisher ?? '', year: s.year?.toString() ?? '', url: s.url ?? '', citation: s.citation ?? '' });
  };
  const editable = can('EDITOR', 'REVIEWER');

  return (
    <>
      <PageHeader title="Sources & laws" sub="The Food Safety Act, Public Health Act, WHO guidance, standards and the food composition table. Guides, questions and alerts cite these." />
      <ErrorBox error={error} />
      <table className="table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Type</th>
            <th>Publisher</th>
            <th>Year</th>
            <th />
          </tr>
        </thead>
        <tbody key={paged.page} className="page-fade">
          {paged.pageItems.map((s) => (
            <tr key={s.id}>
              <td>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</td>
              <td>{s.type.replaceAll('_', ' ').toLowerCase()}</td>
              <td>{s.publisher}</td>
              <td>{s.year}</td>
              <td>
                {editable && (
                  <button className="btn ghost" onClick={() => edit(s)}>
                    Edit
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager page={paged.page} pageSize={paged.pageSize} total={paged.total} onPage={paged.setPage} />
      {editable && (
        <section className="card form-grid">
          <h2 className="span-2">{editing ? 'Edit source' : 'Add a source'}</h2>
          <Field label="Title">
            <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          <Field label="Type">
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              {SOURCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replaceAll('_', ' ').toLowerCase()}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Publisher">
            <input value={f.publisher} onChange={(e) => setF({ ...f, publisher: e.target.value })} />
          </Field>
          <Field label="Year">
            <input type="number" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} />
          </Field>
          <Field label="Link">
            <input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" />
          </Field>
          <Field label="Full citation (optional)">
            <input value={f.citation} onChange={(e) => setF({ ...f, citation: e.target.value })} />
          </Field>
          <ErrorBox error={save.error} />
          <div className="row span-2">
            <button className="btn primary" disabled={!f.title || save.isPending} onClick={() => save.mutate()}>
              {editing ? 'Save changes' : 'Add source'}
            </button>
            {editing && (
              <button className="btn ghost" onClick={() => { setEditing(null); setF(blank); }}>
                Cancel
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
