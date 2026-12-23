import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api';
import { useLanguages } from '../hooks';
import { Empty, ErrorBox, PageHeader, Pager } from '../components/ui';
import { useClientPage } from '../components/motion';

interface Item {
  entity: string;
  parentId: string;
  languageCode: string;
  title: string;
  machineTranslated: boolean;
  updatedAt: string;
}

const LINK: Record<string, (id: string) => string> = {
  article: (id) => `/articles/${id}`,
  question: (id) => `/questions/${id}`,
  alert: (id) => `/alerts/${id}`,
  category: () => `/categories`,
  ingredient: (id) => `/ingredients/${id}`,
  food: (id) => `/foods/${id}`,
  ui: (key) => `/ui-strings?q=${encodeURIComponent(key)}`,
};
const LABEL: Record<string, string> = { article: 'Guide', question: 'Question', alert: 'Alert', category: 'Topic', ingredient: 'Ingredient', food: 'Food', ui: 'App text' };

export function ReviewQueue() {
  const q = useQuery({ queryKey: ['review-queue'], queryFn: () => api<Item[]>('/admin/translations/queue') });
  const paged = useClientPage(q.data, 20);
  const { data: langs } = useLanguages();
  const name = (c: string) => langs?.find((l) => l.code === c)?.name ?? c;
  return (
    <>
      <PageHeader title="Review queue" sub="Texts submitted for checking. Oldest first. You cannot verify text you wrote yourself." />
      <ErrorBox error={q.error} />
      {q.data && !q.data.length && <Empty>Nothing waiting for review.</Empty>}
      {!!q.data?.length && (
        <>
        <table className="table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Language</th>
              <th>Text</th>
              <th>Submitted</th>
            </tr>
          </thead>
          <tbody key={paged.page} className="page-fade">
            {paged.pageItems.map((i) => (
              <tr key={`${i.entity}-${i.parentId}-${i.languageCode}`}>
                <td>{LABEL[i.entity] ?? i.entity}</td>
                <td>
                  {name(i.languageCode)}
                  {i.machineTranslated && <span className="badge info">machine</span>}
                </td>
                <td>
                  <Link to={LINK[i.entity]?.(i.parentId) ?? '#'}>{i.title || '(empty)'}</Link>
                </td>
                <td className="muted">{new Date(i.updatedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
          <Pager page={paged.page} pageSize={paged.pageSize} total={paged.total} onPage={paged.setPage} />
        </>
      )}
    </>
  );
}
