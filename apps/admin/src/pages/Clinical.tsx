import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CLINICAL_MAX_MONTHS, type Paginated } from '@nutrialert/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { Empty, ErrorBox, Field, PageHeader, Pager, Status } from '../components/ui';

interface Request {
  id: string;
  registeredName: string;
  profession: string;
  regulator: string;
  registrationNumber: string;
  facility: string;
  district: string | null;
  licenceExpiresOn: string | null;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'REVOKED' | 'WITHDRAWN';
  expired: boolean;
  method: string | null;
  validUntil: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  user: { email: string | null; phone: string | null; name: string | null; emailVerifiedAt: string | null; phoneVerifiedAt: string | null };
}

const PROFESSION: Record<string, string> = {
  MEDICAL_DOCTOR: 'Medical doctor',
  CLINICAL_OFFICER: 'Clinical officer',
  NURSE: 'Nurse',
  MIDWIFE: 'Midwife',
  NUTRITIONIST: 'Nutritionist',
  DIETITIAN: 'Dietitian',
  OTHER_HEALTH: 'Other health professional',
};
const METHOD: Record<string, string> = {
  REGISTER: 'Found on the council’s register',
  COUNCIL_CONTACT: 'Confirmed by the council (phone or email)',
  CERTIFICATE_SEEN: 'Saw the current practising certificate',
};
/** Where to check. Contact details as printed on each council’s registration forms. */
const REGULATOR: Record<string, { name: string; how: string }> = {
  HPCZ: {
    name: 'Health Professions Council of Zambia',
    how: 'Doctors, clinical officers, nutritionists and dietitians. Contact HPCZ on +260 211 236241 or info@hpcz.org.zm to confirm the registration and a current practising certificate.',
  },
  NMCZ: {
    name: 'Nursing and Midwifery Council of Zambia',
    how: 'Nurses and midwives. Check the yearly register NMCZ publishes, or contact NMCZ on +260 211 221284 or nmcz@nmcz.org.zm.',
  },
  OTHER: { name: 'Another council', how: 'Confirm with the council named by the applicant before approving.' },
};

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lusaka' }) : '—');
function maxDate() {
  const d = new Date();
  d.setMonth(d.getMonth() + CLINICAL_MAX_MONTHS);
  return d.toISOString().slice(0, 10);
}

export function Clinical() {
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ['clinical', status, page],
    queryFn: () => api<Paginated<Request>>('/admin/clinical', { query: { status, page } }),
  });
  if (user?.role !== 'ADMIN') {
    return <Empty>Only administrators can check health worker requests.</Empty>;
  }
  return (
    <>
      <PageHeader
        title="Health workers"
        sub="People asking for access to the clinical tools. Check each registration with the council before approving. Access ends on the date you set, at most 13 months, so it is re-checked when the practising certificate is renewed."
      />
      <div className="filters">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
          <option value="PENDING">Waiting to be checked</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Not approved</option>
          <option value="REVOKED">Revoked</option>
          <option value="WITHDRAWN">Withdrawn</option>
          <option value="">All</option>
        </select>
      </div>
      <ErrorBox error={q.error} />
      {q.data && !q.data.items.length && <Empty>{status === 'PENDING' ? 'No requests are waiting.' : 'Nothing to show.'}</Empty>}
      <div className="stack">
        {q.data?.items.map((r) => <RequestCard key={r.id} r={r} />)}
      </div>
      {q.data && <Pager page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </>
  );
}

function RequestCard({ r }: { r: Request }) {
  const qc = useQueryClient();
  const [method, setMethod] = useState('');
  // Pre-fill with the reported certificate expiry, if it is within the allowed window.
  const [until, setUntil] = useState(r.licenceExpiresOn && r.licenceExpiresOn.slice(0, 10) <= maxDate() ? r.licenceExpiresOn.slice(0, 10) : '');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const done = () => void qc.invalidateQueries({ queryKey: ['clinical'] });
  const approve = useMutation({
    mutationFn: () => api(`/admin/clinical/${r.id}/approve`, { body: { method, validUntil: until, note: note || null } }),
    onSuccess: done,
  });
  const reject = useMutation({ mutationFn: () => api(`/admin/clinical/${r.id}/reject`, { body: { reason } }), onSuccess: done });
  const revoke = useMutation({ mutationFn: () => api(`/admin/clinical/${r.id}/revoke`, { body: { reason } }), onSuccess: done });
  const reg = REGULATOR[r.regulator] ?? REGULATOR.OTHER;
  const contact = [r.user.phone && `${r.user.phone}${r.user.phoneVerifiedAt ? ' (confirmed)' : ''}`, r.user.email && `${r.user.email}${r.user.emailVerifiedAt ? ' (confirmed)' : ''}`]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className="card">
      <div className="row space">
        <h2 className="card-title">{r.registeredName}</h2>
        <Status value={r.expired ? 'EXPIRED' : r.status} />
      </div>
      <dl className="facts">
        <dt>Profession</dt>
        <dd>{PROFESSION[r.profession] ?? r.profession}</dd>
        <dt>Council</dt>
        <dd>{reg.name}</dd>
        <dt>Registration number</dt>
        <dd className="mono">{r.registrationNumber}</dd>
        <dt>Practising certificate expires</dt>
        <dd>{fmt(r.licenceExpiresOn)}</dd>
        <dt>Works at</dt>
        <dd>{[r.facility, r.district].filter(Boolean).join(', ')}</dd>
        <dt>Account contact</dt>
        <dd>{contact || '—'}</dd>
        <dt>Requested</dt>
        <dd>{fmt(r.createdAt)}</dd>
        {r.status === 'VERIFIED' && (
          <>
            <dt>How it was checked</dt>
            <dd>{r.method ? METHOD[r.method] : '—'}</dd>
            <dt>Access until</dt>
            <dd>{fmt(r.validUntil)}</dd>
          </>
        )}
        {r.decisionNote && (
          <>
            <dt>{r.status === 'VERIFIED' ? 'Note' : 'Reason given'}</dt>
            <dd>{r.decisionNote}</dd>
          </>
        )}
      </dl>

      {r.status === 'PENDING' && (
        <>
          <p className="notice info">{reg.how} Make sure the name and number match exactly.</p>
          <div className="form-grid">
            <Field label="How did you confirm the registration?">
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">Choose one</option>
                {Object.entries(METHOD).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Access until" hint="Usually the practising certificate’s expiry date.">
              <input type="date" value={until} min={new Date().toISOString().slice(0, 10)} max={maxDate()} onChange={(e) => setUntil(e.target.value)} />
            </Field>
            <Field label="Note (optional)" hint="For example which register year you checked.">
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          <ErrorBox error={approve.error || reject.error} />
          <div className="row">
            <button className="btn ok" disabled={!method || !until || approve.isPending} onClick={() => approve.mutate()}>
              Approve access
            </button>
          </div>
          <div className="form-grid reject">
            <Field label="Or don’t approve" hint="The applicant sees this reason, so say what to fix.">
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Registration number not found on the register" />
            </Field>
          </div>
          <div className="row">
            <button className="btn danger" disabled={reason.trim().length < 5 || reject.isPending} onClick={() => reject.mutate()}>
              Don’t approve
            </button>
          </div>
        </>
      )}
      {r.status === 'VERIFIED' && !r.expired && (
        <>
          <div className="form-grid reject">
            <Field label="Revoke access" hint="For example if the council suspends the registration. The person sees this reason.">
              <input value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
          <ErrorBox error={revoke.error} />
          <div className="row">
            <button className="btn danger" disabled={reason.trim().length < 5 || revoke.isPending} onClick={() => revoke.mutate()}>
              Revoke access
            </button>
          </div>
        </>
      )}
    </section>
  );
}
