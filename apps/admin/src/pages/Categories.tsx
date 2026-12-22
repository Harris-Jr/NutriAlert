import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useCategories, useLanguages } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { ErrorBox, Field, LangStatus, PageHeader } from '../components/ui';

export function Categories() {
  const { data: cats, error } = useCategories();
  const { data: langs } = useLanguages();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ slug: '', name: '', description: '', icon: 'leaf', order: 0 });
  const create = useMutation({
    mutationFn: () => api('/admin/categories', { body: { ...form, order: Number(form.order) } }),
    onSuccess: () => {
      setForm({ slug: '', name: '', description: '', icon: 'leaf', order: 0 });
      void qc.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  return (
    <>
      <PageHeader title="Topics" sub="Topics group guides and quiz questions. Their names are translated like any other text." />
      <ErrorBox error={error} />
      <table className="table">
        <thead>
          <tr>
            <th>Topic</th>
            <th>Slug</th>
            <th>Guides</th>
            <th>Questions</th>
            <th>Languages</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {cats?.map((c) => (
            <Fragment key={c.id}>
              <tr>
                <td>{c.name}</td>
                <td className="mono">{c.slug}</td>
                <td>{c._count.articles}</td>
                <td>{c._count.questions}</td>
                <td>
                  <LangStatus languages={c.languages} codes={langCodes(langs)} />
                </td>
                <td>
                  <button className="btn ghost" onClick={() => setOpen(open === c.id ? null : c.id)}>
                    {open === c.id ? 'Close' : 'Edit text'}
                  </button>
                </td>
              </tr>
              {open === c.id && (
                <tr>
                  <td colSpan={6}>
                    <TranslationEditor entity="category" id={c.id} fields={[{ name: 'name', label: 'Name' }, { name: 'description', label: 'Description', multiline: true, rows: 2 }]} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>

      {can('EDITOR', 'REVIEWER') && (
        <section className="card form-grid">
          <h2 className="span-2">Add a topic</h2>
          <Field label="Name (English)">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Slug" hint="e.g. infant-feeding">
            <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </Field>
          <Field label="Description (English)">
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Icon" hint="An Ionicons name, e.g. leaf, nutrition, water, shield-checkmark">
            <input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
          </Field>
          <Field label="Order">
            <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} />
          </Field>
          <ErrorBox error={create.error} />
          <div className="span-2">
            <button className="btn primary" disabled={!form.name || !form.slug || create.isPending} onClick={() => create.mutate()}>
              Add topic
            </button>
          </div>
        </section>
      )}
    </>
  );
}
