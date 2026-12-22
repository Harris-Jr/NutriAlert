import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import type { TranslatableEntity, TranslationRow } from '@nutrialert/shared';
import { api, errMsg } from '../api';
import { useAuth } from '../auth';
import { useLanguages } from '../hooks';
import { Status } from './ui';

export interface FieldDef {
  name: string;
  label: string;
  multiline?: boolean;
  rows?: number;
  hint?: string;
  list?: boolean; // comma-separated array (food aliases)
}

type Row = TranslationRow & { machineTranslated?: boolean };

/**
 * Edit every language version of one item, side by side with English.
 * Workflow: Save (draft) → Submit for review → a reviewer Verifies or Rejects.
 * Any edit resets the status to draft, so verified text can't change silently.
 */
export function TranslationEditor({
  entity,
  id,
  fields,
  options,
}: {
  entity: TranslatableEntity;
  id: string;
  fields: FieldDef[];
  options?: { id: string; isCorrect: boolean }[]; // question answer options
}) {
  const { data: languages = [] } = useLanguages();
  const { user, can, canVerify } = useAuth();
  const qc = useQueryClient();
  const [lang, setLang] = useState('en');
  const key = ['translations', entity, id];
  const rows = useQuery({ queryKey: key, queryFn: () => api<Row[]>(`/admin/translations/${entity}/${id}`) });
  const byLang = useMemo(() => Object.fromEntries((rows.data ?? []).map((r) => [r.languageCode, r])), [rows.data]);
  const current = byLang[lang];
  const english = byLang.en;

  const [draft, setDraft] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [optionDraft, setOptionDraft] = useState<Record<string, string>>({});
  useEffect(() => {
    const f = current?.fields ?? {};
    setDraft(
      Object.fromEntries(
        fields.map((d) => [
          d.name,
          Array.isArray(f[d.name]) ? (f[d.name] as string[]).join(', ') : ((f[d.name] as string) ?? ''),
        ]),
      ),
    );
    setFeedback({ ...((f.feedback as Record<string, string>) ?? {}) });
    setOptionDraft({ ...((f.options as Record<string, string>) ?? {}) });
  }, [current, fields, lang]);

  const onDone = (data: Row[]) => {
    qc.setQueryData(key, data);
    void qc.invalidateQueries({ queryKey: ['review-queue'] });
  };
  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = { ...draft };
      for (const f of fields)
        if (f.list)
          payload[f.name] = draft[f.name]
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      if (options) {
        payload.options = optionDraft;
        payload.feedback = feedback;
      }
      return api<Row[]>(`/admin/translations/${entity}/${id}/${lang}`, {
        method: 'PUT',
        body: { fields: payload },
      });
    },
    onSuccess: onDone,
  });
  const action = useMutation({
    mutationFn: ({ act, note }: { act: 'submit' | 'verify' | 'reject' | 'ai-draft'; note?: string }) =>
      api<Row[]>(`/admin/translations/${entity}/${id}/${lang}/${act}`, {
        method: 'POST',
        body: act === 'verify' || act === 'reject' ? { note } : undefined,
      }),
    onSuccess: onDone,
  });

  const isBase = lang === 'en';
  const canEdit = isBase ? can('EDITOR', 'REVIEWER') : can('TRANSLATOR', 'EDITOR', 'REVIEWER');
  const ownText = current?.translatedById === user?.id && user?.role !== 'ADMIN';
  const dirty =
    fields.some((f) => {
      const v = current?.fields?.[f.name];
      return (draft[f.name] ?? '') !== (Array.isArray(v) ? v.join(', ') : ((v as string) ?? ''));
    }) ||
    (options && JSON.stringify(feedback) !== JSON.stringify(current?.fields?.feedback ?? {})) ||
    (options && JSON.stringify(optionDraft) !== JSON.stringify(current?.fields?.options ?? {}));
  const err = save.error || action.error;

  return (
    <section className="card translation-editor">
      <div className="tabs" role="tablist">
        {languages.map((l) => {
          const r = byLang[l.code];
          return (
            <button
              key={l.code}
              role="tab"
              aria-selected={lang === l.code}
              className={`tab ${lang === l.code ? 'active' : ''}`}
              onClick={() => setLang(l.code)}
            >
              {l.name}
              <span
                className={`dot ${r ? r.status.toLowerCase() : 'missing'}`}
                aria-label={r ? r.status : 'missing'}
              />
            </button>
          );
        })}
      </div>

      <div className="row space">
        <div className="row">
          {current ? <Status value={current.status} /> : <span className="badge muted">not started</span>}
          {current?.machineTranslated && <span className="badge info">machine draft — check carefully</span>}
          {current?.verifiedAt && (
            <span className="muted small">verified {new Date(current.verifiedAt).toLocaleDateString()}</span>
          )}
        </div>
        {!isBase && english && canEdit && (
          <button
            className="btn ghost"
            disabled={action.isPending}
            onClick={() => {
              if (!current || confirm('Replace this text with a new machine draft?'))
                action.mutate({ act: 'ai-draft' });
            }}
          >
            {action.isPending && action.variables?.act === 'ai-draft' ? 'Drafting…' : 'Machine draft from English'}
          </button>
        )}
      </div>
      {current?.status === 'REJECTED' && current.reviewNote && (
        <div className="note bad">Reviewer note: {current.reviewNote}</div>
      )}
      {current?.status === 'VERIFIED' && current.reviewNote && (
        <div className="note">Note: {current.reviewNote}</div>
      )}

      <div className={!isBase ? 'side-by-side' : ''}>
        {!isBase && (
          <div className="reference" aria-label="English reference">
            <h4>English (reference)</h4>
            {fields.map((f) => (
              <div key={f.name} className="ref-field">
                <span className="field-label">{f.label}</span>
                <div className="ref-text">{fmt(english?.fields?.[f.name]) || <em className="muted">—</em>}</div>
              </div>
            ))}
            {options && (
              <div className="ref-field">
                <span className="field-label">Answer options</span>
                {options.map((o) => (
                  <div key={o.id} className="ref-text">
                    {o.isCorrect ? '✓ ' : ''}
                    {(english?.fields?.options as Record<string, string>)?.[o.id] ?? '—'}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="edit">
          {!isBase && <h4>{languages.find((l) => l.code === lang)?.name}</h4>}
          {fields.map((f) => (
            <label key={f.name} className="field">
              <span className="field-label">{f.label}</span>
              {f.multiline ? (
                <textarea
                  rows={f.rows ?? 4}
                  value={draft[f.name] ?? ''}
                  disabled={!canEdit}
                  onChange={(e) => setDraft({ ...draft, [f.name]: e.target.value })}
                />
              ) : (
                <input
                  value={draft[f.name] ?? ''}
                  disabled={!canEdit}
                  onChange={(e) => setDraft({ ...draft, [f.name]: e.target.value })}
                />
              )}
              {f.hint && <span className="hint">{f.hint}</span>}
            </label>
          ))}
          {options && (
            <div className="field">
              <span className="field-label">Answer options</span>
              {options.map((o, i) => (
                <div key={o.id} className="row">
                  <span className={`badge ${o.isCorrect ? 'ok' : 'muted'}`}>
                    {o.isCorrect ? 'correct' : String.fromCharCode(65 + i)}
                  </span>
                  <div style={{ display: 'grid', gap: 6, flex: 1 }}>
                    <input
                      style={{ flex: 1 }}
                      value={optionDraft[o.id] ?? ''}
                      disabled={!canEdit}
                      onChange={(e) => setOptionDraft({ ...optionDraft, [o.id]: e.target.value })}
                    />
                    <input
                      placeholder="Feedback after choosing this answer"
                      aria-label={'Feedback for option ' + (i + 1)}
                      maxLength={500}
                      disabled={!canEdit}
                      value={feedback[o.id] ?? ''}
                      onChange={(e) => setFeedback({ ...feedback, [o.id]: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {err && <div className="error-box">{errMsg(err)}</div>}

      <div className="row actions">
        {canEdit && (
          <button className="btn primary" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save draft'}
          </button>
        )}
        {canEdit && current && ['DRAFT', 'REJECTED'].includes(current.status) && !dirty && (
          <button className="btn" onClick={() => action.mutate({ act: 'submit' })}>
            Submit for review
          </button>
        )}
        {canVerify && current && current.status !== 'VERIFIED' && !dirty && (
          <>
            <button
              className="btn ok"
              disabled={ownText}
              title={ownText ? 'A different reviewer must verify your own text' : undefined}
              onClick={() => {
                const note =
                  prompt('Optional note for the record (e.g. "Checked against Food Safety Act s.12")') ??
                  undefined;
                action.mutate({ act: 'verify', note: note || undefined });
              }}
            >
              Verify
            </button>
            <button
              className="btn danger"
              onClick={() => {
                const note = prompt('What needs to change?');
                if (note) action.mutate({ act: 'reject', note });
              }}
            >
              Reject
            </button>
          </>
        )}
        {dirty && <span className="muted small">Unsaved changes. Saving sets the status back to draft.</span>}
      </div>
    </section>
  );
}

const fmt = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '');
