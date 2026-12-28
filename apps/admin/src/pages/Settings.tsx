import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ROLES, type Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useLanguages } from '../hooks';
import { ErrorBox, Field, PageHeader, Pager, Empty } from '../components/ui';

interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  preferredLanguage: string;
  createdAt: string;
  lastLoginAt: string | null;
}

const ROLE_HELP: Record<string, string> = {
  USER: 'App user, no admin access',
  TRANSLATOR: 'Writes Bemba, Nyanja and Tonga versions',
  EDITOR: 'Writes and edits English content',
  REVIEWER: 'Verifies text and publishes (qualified personnel)',
  ADMIN: 'Everything, including people and languages',
};

export function Users() {
  const { user } = useAuth();
  if (user?.role !== 'ADMIN') return <Empty>Only administrators can see people and roles.</Empty>;
  return <UsersAdmin />;
}

function UsersAdmin() {
  const { user, can } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['users', page, search, role], queryFn: () => api<Paginated<UserRow>>('/admin/users', { query: { page, q: search, role } }) });
  const setUserRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => api(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });
  return (
    <>
      <PageHeader title="People & roles" sub="Give content staff a role. They sign in here with the same email account they use in the app." />
      <section className="card roles-help">
        {Object.entries(ROLE_HELP).map(([r, h]) => (
          <div key={r}>
            <strong>{r.toLowerCase()}</strong> <span className="muted">{h}</span>
          </div>
        ))}
      </section>
      <div className="filters">
        <input placeholder="Search name, email or phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <ErrorBox error={q.error || setUserRole.error} />
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email / phone</th>
            <th>Language</th>
            <th>Joined</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {q.data?.items.map((u) => (
            <tr key={u.id}>
              <td>{u.name ?? '—'}</td>
              <td>{u.email ?? u.phone}</td>
              <td>{u.preferredLanguage}</td>
              <td className="muted">{new Date(u.createdAt).toLocaleDateString()}</td>
              <td>
                {can('ADMIN') && u.id !== user?.id ? (
                  <select value={u.role} onChange={(e) => confirm(`Change ${u.name ?? u.email ?? u.phone} to ${e.target.value}?`) && setUserRole.mutate({ id: u.id, role: e.target.value })}>
                    {ROLES.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                ) : (
                  u.role.toLowerCase()
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {q.data && <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}

export function Languages() {
  const { data, error } = useLanguages();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [f, setF] = useState({ code: '', name: '', nativeName: '' });
  const add = useMutation({
    mutationFn: () => api('/admin/languages', { body: { ...f, enabled: false, order: (data?.length ?? 0) } }),
    onSuccess: () => {
      setF({ code: '', name: '', nativeName: '' });
      void qc.invalidateQueries({ queryKey: ['languages'] });
    },
  });
  const toggle = useMutation({
    mutationFn: ({ code, enabled }: { code: string; enabled: boolean }) => api(`/admin/languages/${code}`, { method: 'PATCH', body: { enabled } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['languages'] }),
  });
  return (
    <>
      <PageHeader title="Languages" sub="Enabled languages appear in the app's language picker. Add new ones disabled, translate, then enable." />
      <ErrorBox error={error || toggle.error} />
      <table className="table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Name</th>
            <th>Own name</th>
            <th>In app</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((l) => (
            <tr key={l.code}>
              <td className="mono">{l.code}</td>
              <td>{l.name}</td>
              <td>{l.nativeName}</td>
              <td>
                {can('ADMIN') && l.code !== 'en' ? (
                  <label className="row">
                    <input type="checkbox" checked={l.enabled} onChange={(e) => toggle.mutate({ code: l.code, enabled: e.target.checked })} />
                    {l.enabled ? 'Shown' : 'Hidden'}
                  </label>
                ) : l.enabled ? (
                  'Shown'
                ) : (
                  'Hidden'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {can('ADMIN') && (
        <section className="card form-grid">
          <h2 className="span-2">Add a language</h2>
          <Field label="Code" hint="2–8 lowercase letters, e.g. loz for Lozi">
            <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toLowerCase() })} />
          </Field>
          <Field label="Name in English">
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Name in the language itself">
            <input value={f.nativeName} onChange={(e) => setF({ ...f, nativeName: e.target.value })} />
          </Field>
          <ErrorBox error={add.error} />
          <div className="span-2">
            <button className="btn primary" disabled={!f.code || !f.name || !f.nativeName} onClick={() => add.mutate()}>
              Add language
            </button>
          </div>
        </section>
      )}
    </>
  );
}

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  user: { name: string | null; email: string | null } | null;
}

export function Audit() {
  const { user } = useAuth();
  if (user?.role !== 'ADMIN') return <Empty>Only administrators can see the activity log.</Empty>;
  return <AuditAdmin />;
}

function AuditAdmin() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState('');
  const q = useQuery({ queryKey: ['audit', page, entity], queryFn: () => api<Paginated<AuditRow>>('/admin/audit', { query: { page, entity } }) });
  return (
    <>
      <PageHeader title="Activity log" sub="Who created, changed, verified and published what. Kept for accountability." />
      <div className="filters">
        <select value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}>
          <option value="">Everything</option>
          {['article', 'question', 'alert', 'category', 'food', 'ingredient', 'source', 'ui', 'user', 'language'].map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
      </div>
      <ErrorBox error={q.error} />
      <table className="table">
        <thead>
          <tr>
            <th>When</th>
            <th>Who</th>
            <th>Action</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {q.data?.items.map((a) => (
            <tr key={a.id}>
              <td className="muted">{new Date(a.createdAt).toLocaleString()}</td>
              <td>{a.user?.name ?? a.user?.email ?? 'system'}</td>
              <td className="mono small">{a.action}</td>
              <td className="muted small">{a.meta ? JSON.stringify(a.meta) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {q.data && <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}
