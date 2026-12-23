import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { langCodes, useCategories, useLanguages } from '../hooks';
import { TranslationEditor } from '../components/TranslationEditor';
import { ErrorBox, Field, LangStatus, PageHeader } from '../components/ui';
import { SuccessTick } from '../components/motion';

type Row = NonNullable<ReturnType<typeof useCategories>['data']>[number];

export function Categories() {
  const { data: cats, error } = useCategories();
  const { data: langs } = useLanguages();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ slug: '', name: '', description: '', icon: 'leaf', order: 0 });
  const create = useMutation({
    mutationFn: () => api('/admin/categories', { body: { ...form, order: cats?.length ?? 0 } }),
    onSuccess: () => {
      setForm({ slug: '', name: '', description: '', icon: 'leaf', order: 0 });
      void qc.invalidateQueries({ queryKey: ['categories'] });
    },
  });
  const save = useMutation({
    mutationFn: (ids: string[]) => api('/admin/categories/order', { method: 'PUT', body: { ids } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['categories'] }),
  });
  const editable = can('EDITOR', 'REVIEWER');

  return (
    <>
      <PageHeader
        title="Topics"
        sub="Topics group guides and quiz questions, and appear in the app in this order. Drag a topic by its handle to move it, or focus the handle and use the arrow keys."
      />
      <ErrorBox error={error || save.error} />
      {cats && (
        <ReorderList
          rows={cats}
          editable={editable}
          onDragStart={() => setOpen(null)}
          onReorder={(ids) => save.mutate(ids)}
          header={
            <div className="reorder-row head" aria-hidden="true">
              <span />
              <span>Topic</span>
              <span className="hide-narrow">Slug</span>
              <span className="hide-narrow">Guides</span>
              <span className="hide-narrow">Questions</span>
              <span className="hide-narrow">Languages</span>
              <span />
            </div>
          }
          renderRow={(c) => (
            <>
              <span>{c.name}</span>
              <span className="mono hide-narrow">{c.slug}</span>
              <span className="hide-narrow">{c._count.articles}</span>
              <span className="hide-narrow">{c._count.questions}</span>
              <span className="hide-narrow">
                <LangStatus languages={c.languages} codes={langCodes(langs)} />
              </span>
              <button className="btn ghost expand-toggle" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                {open === c.id ? 'Close' : 'Edit text'}
              </button>
              <div className={`expand reorder-editor-wrap${open === c.id ? ' open' : ''}`} style={{ gridColumn: '1 / -1' }}>
                <div className="expand-inner">
                  {open === c.id && (
                    <div className="reorder-editor">
                      <TranslationEditor
                        entity="category"
                        id={c.id}
                        fields={[{ name: 'name', label: 'Name' }, { name: 'description', label: 'Description', multiline: true, rows: 2 }]}
                      />
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        />
      )}
      {save.isSuccess && !save.isPending && (
        <p className="saved" role="status">
          <SuccessTick /> Order saved
        </p>
      )}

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

/**
 * 04 Drag to reorder. The lifted row grows to 105% and follows the pointer;
 * the rows it passes slide out of the way. On release it settles into its new
 * place. Keyboard: focus a handle and press the up or down arrow.
 */
function ReorderList({
  rows,
  editable,
  header,
  renderRow,
  onReorder,
  onDragStart,
}: {
  rows: Row[];
  editable: boolean;
  header: ReactNode;
  renderRow: (r: Row) => ReactNode;
  onReorder: (ids: string[]) => void;
  onDragStart: () => void;
}) {
  const [order, setOrder] = useState(() => rows.map((r) => r.id));
  const [drag, setDrag] = useState<{ from: number; dy: number; slot: number; h: number } | null>(null);
  const [settle, setSettle] = useState<{ id: string; dy: number } | null>(null);
  const [announce, setAnnounce] = useState('');
  // True for the frame where the new order lands, so rows don't animate from their old offsets.
  const [instant, setInstant] = useState(false);
  const start = useRef(0);
  const byId = new Map(rows.map((r) => [r.id, r]));
  // New or removed topics from the server: keep our order, add any new ones at the end.
  const ids = [...order.filter((id) => byId.has(id)), ...rows.filter((r) => !order.includes(r.id)).map((r) => r.id)];

  const commit = (next: string[]) => {
    setOrder(next);
    onReorder(next);
  };
  const move = (from: number, to: number) => {
    const next = [...ids];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    return next;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (!editable || e.button !== 0) return;
    const row = (e.currentTarget.closest('.reorder-row') as HTMLElement | null)!;
    const gap = 8; // matches .reorder gap
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = e.clientY;
    onDragStart();
    setSettle(null);
    setDrag({ from: index, dy: 0, slot: index, h: row.offsetHeight + gap });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - start.current;
    const slot = Math.max(0, Math.min(ids.length - 1, drag.from + Math.round(dy / drag.h)));
    setDrag({ ...drag, dy, slot });
  };
  const onPointerUp = () => {
    if (!drag) return;
    const { from, slot, dy, h } = drag;
    const id = ids[from];
    setInstant(true);
    setDrag(null);
    if (slot !== from) commit(move(from, slot));
    // FLIP: start the settle from where the row was let go, then spring home.
    setSettle({ id, dy: dy - (slot - from) * h });
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setInstant(false);
        setSettle({ id, dy: 0 });
      }),
    );
    setAnnounce(`${byId.get(id)?.name} moved to position ${slot + 1} of ${ids.length}.`);
  };
  const onKey = (e: React.KeyboardEvent, index: number) => {
    if (!editable) return;
    const to = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : -1;
    if (to < 0 || to >= ids.length) return;
    e.preventDefault();
    commit(move(index, to));
    setAnnounce(`${byId.get(ids[index])?.name} moved to position ${to + 1} of ${ids.length}.`);
    requestAnimationFrame(() => (document.querySelectorAll<HTMLButtonElement>('.drag-handle')[to] as HTMLButtonElement | undefined)?.focus());
  };

  const styleFor = (index: number, id: string): React.CSSProperties | undefined => {
    if (drag) {
      if (index === drag.from) return { transform: `translateY(${drag.dy}px) scale(1.05)` };
      // Rows between the start and the current slot slide one place to make room.
      if (drag.slot > drag.from && index > drag.from && index <= drag.slot) return { transform: `translateY(${-drag.h}px)` };
      if (drag.slot < drag.from && index < drag.from && index >= drag.slot) return { transform: `translateY(${drag.h}px)` };
      return undefined;
    }
    if (settle?.id === id) return { transform: `translateY(${settle.dy}px) scale(${settle.dy === 0 ? 1 : 1.05})` };
    return undefined;
  };

  return (
    <div className={`reorder${instant ? ' instant' : ''}`} role="list" aria-label="Topics in app order">
      {header}
      {ids.map((id, index) => {
        const r = byId.get(id)!;
        const lifted = drag?.from === index || (settle?.id === id && settle.dy !== 0);
        const settling = settle?.id === id && settle.dy === 0;
        return (
          <div key={id} role="listitem" className={`reorder-row${lifted ? ' lifted' : ''}${settling ? ' settling' : ''}`} style={styleFor(index, id)}>
            {editable ? (
              <button
                type="button"
                className="drag-handle"
                aria-label={`Move ${r.name}. Position ${index + 1} of ${ids.length}. Use the arrow keys.`}
                onPointerDown={(e) => onPointerDown(e, index)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={(e) => onKey(e, index)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                  {[6, 12, 18].map((y) => (
                    <g key={y}>
                      <circle cx="9" cy={y} r="1.6" />
                      <circle cx="15" cy={y} r="1.6" />
                    </g>
                  ))}
                </svg>
              </button>
            ) : (
              <span className="muted">{index + 1}</span>
            )}
            {renderRow(r)}
          </div>
        );
      })}
      <span className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}
