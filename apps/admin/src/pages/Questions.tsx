import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { DIFFICULTIES, QUESTION_TYPES, type Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useCategories, useLanguages, useSources } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { CsvImport } from '../components/CsvImport';
import { BackLink, Empty, ErrorBox, Field, LangStatus, PageHeader, Pager, Status } from '../components/ui';

interface QItem {
  id: string;
  categoryId: string;
  type: string;
  difficulty: string;
  status: string;
  prompt: string;
  languages: Record<string, string>;
}
interface Question {
  id: string;
  categoryId: string;
  type: string;
  difficulty: string;
  status: string;
  sourceId: string | null;
  sourceSection: string | null;
  options: { id: string; order: number; isCorrect: boolean; translations: { text: string }[] }[];
}

export function Questions() {
  const [filters, setFilters] = useState({ page: 1, status: '', categoryId: '', difficulty: '', q: '' });
  const { data: langs } = useLanguages();
  const { data: cats } = useCategories();
  const { canVerify, can } = useAuth();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ['questions', filters],
    queryFn: () => api<Paginated<QItem>>('/admin/questions', { query: filters }),
  });
  const bulk = useMutation({
    mutationFn: () => api<{ published: number }>('/admin/questions/publish-verified', { method: 'POST' }),
    onSuccess: (r) => {
      alert(`${r.published} questions published.`);
      void qc.invalidateQueries({ queryKey: ['questions'] });
    },
  });
  const set = (k: string, v: string | number) =>
    setFilters({ ...filters, [k]: v, page: k === 'page' ? Number(v) : 1 });

  return (
    <>
      <PageHeader
        title="Question bank"
        sub="Quiz questions with instant explanations. Each needs a verified English version before it can be published."
        actions={
          <>
            {canVerify && (
              <button className="btn ok" onClick={() => bulk.mutate()} disabled={bulk.isPending}>
                Publish all verified
              </button>
            )}
            {can('EDITOR', 'REVIEWER') && (
              <>
                <Link className="btn" to="/questions/import">
                  Import CSV
                </Link>
                <Link className="btn primary" to="/questions/new">
                  New question
                </Link>
              </>
            )}
          </>
        }
      />
      <div className="filters">
        <input placeholder="Search questions" value={filters.q} onChange={(e) => set('q', e.target.value)} />
        <select value={filters.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
          <option value="">All topics</option>
          {cats?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={filters.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
          <option value="">Any difficulty</option>
          {DIFFICULTIES.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select value={filters.status} onChange={(e) => set('status', e.target.value)}>
          <option value="">All statuses</option>
          {['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <ErrorBox error={list.error || bulk.error} />
      {list.data && !list.data.items.length && <Empty>No questions match.</Empty>}
      {!!list.data?.items.length && (
        <table className="table">
          <thead>
            <tr>
              <th>Question</th>
              <th>Topic</th>
              <th>Level</th>
              <th>Status</th>
              <th>Languages</th>
            </tr>
          </thead>
          <tbody>
            {list.data.items.map((q) => (
              <tr key={q.id}>
                <td>
                  <Link to={`/questions/${q.id}`}>{q.prompt}</Link>
                  {q.type === 'TRUE_FALSE' && <span className="badge muted">true/false</span>}
                </td>
                <td>{cats?.find((c) => c.id === q.categoryId)?.name}</td>
                <td>{q.difficulty.toLowerCase()}</td>
                <td>
                  <Status value={q.status} />
                </td>
                <td>
                  <LangStatus languages={q.languages} codes={langCodes(langs)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {list.data && (
        <Pager
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          onPage={(p) => set('page', p)}
        />
      )}
    </>
  );
}

export function QuestionEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can, canVerify } = useAuth();
  const { data: cats } = useCategories();
  const { data: sources } = useSources();
  const q = useQuery({
    queryKey: ['question', id],
    queryFn: () => api<Question>(`/admin/questions/${id}`),
    enabled: !isNew,
  });
  const [form, setForm] = useState({
    categoryId: '',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    sourceId: '',
    sourceSection: '',
    prompt: '',
    explanation: '',
  });
  const [options, setOptions] = useState<{ id?: string; isCorrect: boolean; text: string; feedback?: string }[]>([
    { isCorrect: true, text: '' },
    { isCorrect: false, text: '' },
  ]);

  useEffect(() => {
    if (!q.data) return;
    setForm((f) => ({
      ...f,
      categoryId: q.data.categoryId,
      type: q.data.type,
      difficulty: q.data.difficulty,
      sourceId: q.data.sourceId ?? '',
      sourceSection: q.data.sourceSection ?? '',
    }));
    setOptions(
      q.data.options.map((o) => ({ id: o.id, isCorrect: o.isCorrect, text: o.translations[0]?.text ?? '' })),
    );
  }, [q.data]);

  const setType = (type: string) => {
    setForm({ ...form, type });
    if (type === 'TRUE_FALSE' && isNew)
      setOptions([
        { isCorrect: true, text: 'True' },
        { isCorrect: false, text: 'False' },
      ]);
  };

  const providers = useQuery({
    queryKey: ['draft-providers'],
    queryFn: () => api<{gemini:boolean}>('/admin/questions/draft-providers'),
    enabled: isNew && can('EDITOR','REVIEWER'),
    staleTime: 0,
  });
  const [useGemini, setGemini] = useState(false);
  const [confirmedAdult, confirmAdult] = useState(false);
  const cloud = !!providers.data?.gemini && useGemini;
  const [aiDraft, setAiDraft] = useState(false);
  const [reviewed, setReviewed] = useState('');
  const snapshot = JSON.stringify({form, options});
  const generate = useMutation({
    onSettled: () => confirmAdult(false),
    mutationFn: () =>
      api<{
        prompt: string;
        explanation: string;
        sourceId: string;
        sourceSection: string;
        lessonText: string;
        sourceUrl: string | null;
        options: typeof options;
      }>('/admin/questions/generate', {
        body: { categoryId: form.categoryId, type: form.type, difficulty: form.difficulty, useGemini:cloud, confirmedAdult:cloud && confirmedAdult },
      }),
    onSuccess: ({ options: choices, lessonText, sourceUrl, ...draft }) => {
      setForm((f) => ({ ...f, ...draft }));
      setOptions(choices);
      setAiDraft(true);
      setReviewed('');
    },
  });
  const save = useMutation({
    mutationFn: () => {
      const base = {
        categoryId: form.categoryId,
        type: form.type,
        difficulty: form.difficulty,
        sourceId: form.sourceId || null,
        sourceSection: form.sourceSection || null,
      };
      return isNew
        ? api<{ id: string }>('/admin/questions', {
            body: {
              ...base,
              prompt: form.prompt,
              explanation: form.explanation,
              options: options.map((o) => ({ isCorrect: o.isCorrect })),
              feedback: options.map((o) => o.feedback ?? ''),
              optionTexts: options.map((o) => o.text),
            },
          })
        : api<{ id: string }>(`/admin/questions/${id}`, {
            method: 'PATCH',
            body: { ...base, options: options.map((o) => ({ id: o.id, isCorrect: o.isCorrect })) },
          });
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['questions'] });
      void qc.invalidateQueries({ queryKey: ['translations', 'question', r.id] });
      if (isNew) nav(`/questions/${r.id}`, { replace: true });
      else void q.refetch();
    },
  });
  const publish = useMutation({
    mutationFn: () => api(`/admin/questions/${id}/publish`, { method: 'POST' }),
    onSuccess: () => q.refetch(),
  });
  const setStatus = useMutation({
    mutationFn: (status: string) => api(`/admin/questions/${id}/status`, { body: { status } }),
    onSuccess: () => q.refetch(),
  });
  const editable = can('EDITOR', 'REVIEWER');

  return (
    <>
      <BackLink to="/questions" label="Question bank" />
      <PageHeader
        title={isNew ? 'New question' : 'Edit question'}
        actions={
          q.data && (
            <>
              <Status value={q.data.status} />
              {canVerify && q.data.status !== 'PUBLISHED' && (
                <button className="btn ok" onClick={() => publish.mutate()}>
                  Publish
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
      <fieldset disabled={generate.isPending || save.isPending} className="card form-grid" style={{ minWidth: 0 }}>
        <Field label="Topic">
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            disabled={!editable}
          >
            <option value="">Choose</option>
            {cats?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Type">
          <select value={form.type} onChange={(e) => setType(e.target.value)} disabled={!editable || !isNew}>
            {QUESTION_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Difficulty">
          <select
            value={form.difficulty}
            onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
            disabled={!editable}
          >
            {DIFFICULTIES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
        {isNew && editable && (
          <div className="span-2">
            {providers.data?.gemini && <div style={{marginBottom:12}}>
              <label>Draft provider
                <select value={cloud?'gemini':'local'} onChange={e=>{setGemini(e.target.value==='gemini');confirmAdult(false)}}>
                  <option value="local">Qwen · local</option>
                  <option value="gemini">Gemini · approved adult staff</option>
                </select>
              </label>
              {cloud && <label><input type="checkbox" checked={confirmedAdult} onChange={e=>confirmAdult(e.target.checked)} /> I am 18 or older and agree to send this lesson and quiz instructions to Google for this draft. No learner details are included.</label>}
            </div>}
            <button
              type="button"
              className="btn ghost"
              disabled={!form.categoryId || (cloud && !confirmedAdult)}
              onClick={() => {
                if (
                  (form.prompt ||
                    form.explanation ||
                    options.some((o) => o.feedback || (form.type !== 'TRUE_FALSE' && o.text))) &&
                  !window.confirm('Replace this draft and its source?')
                )
                  return;
                generate.mutate();
              }}
            >
              {generate.isPending ? 'Drafting…' : cloud ? 'Draft with Gemini' : 'Draft with local Qwen'}
            </button>
            <p className="hint">
              Uses the bundled lesson for this topic. Check the source, answer key and feedback before saving.
            </p>
            {generate.data && (
              <details>
                <summary>Check the lesson used for this draft</summary>
                <p style={{ whiteSpace: 'pre-line', maxWidth: '72ch' }}>
                  {generate.data.lessonText.replace(/^## /gm, '')}
                </p>
                {generate.data.sourceUrl && (
                  <a href={generate.data.sourceUrl} target="_blank" rel="noreferrer">
                    Read the original source
                  </a>
                )}
              </details>
            )}
            <ErrorBox error={generate.error} />
          </div>
        )}
        <Field label="Source">
          <select
            value={form.sourceId}
            onChange={(e) => setForm({ ...form, sourceId: e.target.value })}
            disabled={!editable}
          >
            <option value="">None</option>
            {sources?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Section of source" hint="Optional, e.g. Part IV, s.21">
          <input
            value={form.sourceSection}
            onChange={(e) => setForm({ ...form, sourceSection: e.target.value })}
            disabled={!editable}
          />
        </Field>
        {isNew && (
          <>
            <Field label="Question (English)">
              <textarea
                rows={2}
                value={form.prompt}
                onChange={(e) => setForm({ ...form, prompt: e.target.value })}
              />
            </Field>
            <Field label="Explanation shown after answering (English)">
              <textarea
                rows={3}
                value={form.explanation}
                onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              />
            </Field>
          </>
        )}
        <div className="field span-2">
          <span className="field-label">Answer options</span>
          <span className="hint">
            Select the one correct answer.
            {!isNew && ' Changing the answer key sends a published question back to review.'}
          </span>
          {options.map((o, i) => (
            <div className="row" key={o.id ?? i}>
              <input
                type="radio"
                name="correct"
                checked={o.isCorrect}
                disabled={!editable}
                onChange={() => setOptions(options.map((x, j) => ({ ...x, isCorrect: i === j })))}
                aria-label={`Option ${i + 1} is correct`}
              />
              {isNew ? (
                <div style={{ display: 'grid', flex: 1, gap: 6 }}>
                  <input
                    style={{ flex: 1 }}
                    value={o.text}
                    onChange={(e) =>
                      setOptions(options.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))
                    }
                    placeholder={`Option ${i + 1}`}
                  />
                  <input
                    placeholder="Feedback after choosing this answer"
                    aria-label={'Feedback for option ' + (i + 1)}
                    maxLength={500}
                    value={o.feedback ?? ''}
                    onChange={(e) =>
                      setOptions(options.map((x, j) => (j === i ? { ...x, feedback: e.target.value } : x)))
                    }
                  />
                </div>
              ) : (
                <span style={{ flex: 1 }}>
                  {o.text || <em className="muted">new option — add its text below</em>}
                </span>
              )}
              {editable && form.type !== 'TRUE_FALSE' && options.length > 2 && (
                <button className="btn ghost" onClick={() => setOptions(options.filter((_, j) => j !== i))}>
                  Remove
                </button>
              )}
            </div>
          ))}
          {editable && form.type !== 'TRUE_FALSE' && options.length < 6 && (
            <button
              className="btn ghost self-start"
              onClick={() => setOptions([...options, { isCorrect: false, text: '' }])}
            >
              Add option
            </button>
          )}
        </div>
        {isNew && aiDraft && <label className="span-2">
          <input type="checkbox" checked={reviewed===snapshot} onChange={e=>setReviewed(e.target.checked?snapshot:'')} />
          {' '}I checked the answer key and feedback against the source.
        </label>}
        <ErrorBox error={save.error} />
        {editable && (
          <div className="span-2">
            <button
              className="btn primary"
              disabled={
                save.isPending || (isNew && aiDraft && reviewed !== snapshot) ||
                !form.categoryId ||
                (isNew &&
                  (!form.prompt ||
                    !form.explanation ||
                    !options.some((o) => o.isCorrect) ||
                    options.some((o) => !o.text)))
              }
              onClick={() => save.mutate()}
            >
              {save.isPending ? 'Saving…' : isNew ? 'Create question' : 'Save settings'}
            </button>
          </div>
        )}
      </fieldset>

      {!isNew && id && q.data && (
        <>
          <h2>Text and translations</h2>
          <TranslationEditor
            entity="question"
            id={id}
            fields={[
              { name: 'prompt', label: 'Question', multiline: true, rows: 2 },
              { name: 'explanation', label: 'Explanation', multiline: true, rows: 3 },
            ]}
            options={q.data.options.map((o) => ({ id: o.id, isCorrect: o.isCorrect }))}
          />
        </>
      )}
    </>
  );
}

const EXAMPLE = `category,type,difficulty,prompt,explanation,option1,option2,option3,option4,correct,source,sourceSection
food-safety,MULTIPLE_CHOICE,EASY,How long can cooked food stay at room temperature?,Refrigerate or eat cooked food within 2 hours.,Up to 2 hours,Up to 6 hours,Until the next day,,1,WHO Five Keys to Safer Food,
reading-labels,TRUE_FALSE,EASY,"""Best before"" means the food is unsafe after that date.","""Best before"" is about quality; ""use by"" is about safety.",True,False,,,2,,
`;

export function QuestionImport() {
  const { user } = useAuth();
  const [markVerified, setMarkVerified] = useState(false);
  return (
    <>
      <BackLink to="/questions" label="Question bank" />
      <PageHeader
        title="Import questions"
        sub="Bring in the question bank from the client's document. Save the spreadsheet as CSV first."
      />
      <CsvImport
        columns={[
          { name: 'category', hint: 'Topic slug, e.g. food-safety (see Topics page)' },
          { name: 'type', hint: 'MULTIPLE_CHOICE or TRUE_FALSE' },
          { name: 'difficulty', hint: 'EASY, MEDIUM or HARD' },
          { name: 'prompt', hint: 'The question' },
          { name: 'explanation', hint: 'Shown after answering' },
          { name: 'option1 … option6', hint: 'Answer options (2–6). For TRUE_FALSE use True, False' },
          { name: 'correct', hint: 'Number of the correct option (1 = option1)' },
          { name: 'source', hint: 'Optional. Exact title from Sources & laws' },
          { name: 'sourceSection', hint: 'Optional, e.g. s.12' },
        ]}
        example={EXAMPLE}
        toRow={(r) => {
          const options = [1, 2, 3, 4, 5, 6].map((i) => (r[`option${i}`] ?? '').trim()).filter(Boolean);
          return {
            category: (r.category ?? '').trim(),
            type: (r.type ?? '').trim().toUpperCase(),
            difficulty: (r.difficulty ?? '').trim().toUpperCase(),
            prompt: (r.prompt ?? '').trim(),
            explanation: (r.explanation ?? '').trim(),
            options,
            correctIndex: Number(r.correct) - 1,
            source: r.source?.trim() || undefined,
            sourceSection: r.sourceSection?.trim() || undefined,
          };
        }}
        onImport={(rows) => api('/admin/questions/import', { body: { rows, markVerified } })}
        extra={
          user?.role === 'ADMIN' && (
            <label className="row">
              <input type="checkbox" checked={markVerified} onChange={(e) => setMarkVerified(e.target.checked)} />
              These questions were already vetted by qualified reviewers outside the system — import as verified
              (recorded in the activity log).
            </label>
          )
        }
      />
    </>
  );
}
