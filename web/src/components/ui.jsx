import { useEffect, useRef } from 'react';

export const Field = ({ label, children }) => (
  <label className="label">
    {label}
    {children}
  </label>
);

export const Input = ({ label, ...props }) => (
  <Field label={label}>
    <input className="input" {...props} />
  </Field>
);

export const Alert = ({ children, tone = 'error' }) =>
  children ? (
    <p role="alert" className={`rounded-lg px-3 py-2 text-sm ${tone === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`}>
      {children}
    </p>
  ) : null;

const TONES = {
  active: 'bg-green-100 text-green-800', approved: 'bg-green-100 text-green-800', current: 'bg-green-100 text-green-800',
  pending: 'bg-amber-100 text-amber-800',
  suspended: 'bg-red-100 text-red-800', rejected: 'bg-red-100 text-red-800', expired: 'bg-red-100 text-red-800',
};

export const Badge = ({ value }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium capitalize ${TONES[value] || 'bg-slate-100 text-slate-700'}`}>
    {value}
  </span>
);

export function Avatar({ member, size = 'size-12' }) {
  return member.photoUrl ? (
    <img src={member.photoUrl} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <div aria-hidden className={`${size} grid shrink-0 place-items-center rounded-full bg-indigo-100 font-semibold text-indigo-700`}>
      {member.fullName.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
    </div>
  );
}

export const PageHeader = ({ title, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {children}
  </div>
);

export const Loading = ({ error }) =>
  error ? <Alert>{error}</Alert> : <p className="text-sm text-slate-500">Loading…</p>;

export const Empty = ({ children }) => <p className="text-sm text-slate-500">{children}</p>;

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto max-h-[90vh] w-[min(32rem,calc(100%-2rem))] rounded-xl p-6 shadow-xl backdrop:bg-slate-900/50"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" className="btn btn-light btn-sm" onClick={onClose}>Close</button>
      </div>
      {children}
    </dialog>
  );
}

export function Pagination({ data, onPage }) {
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  if (pages === 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 text-sm">
      <button className="btn btn-light btn-sm" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button>
      <span>Page {data.page} of {pages}</span>
      <button className="btn btn-light btn-sm" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>Next</button>
    </div>
  );
}

export const NoticeCard = ({ notice, children }) => (
  <article className="card overflow-hidden">
    {notice.imageUrl && <img src={notice.imageUrl} alt="" className="mb-3 max-h-80 w-full rounded-lg object-contain bg-slate-100" />}
    <div className="flex items-start justify-between gap-2">
      <h3 className="font-semibold">{notice.title}</h3>
      {notice.pinned && <Badge value="pinned" />}
    </div>
    <p className="mt-1 text-sm break-words whitespace-pre-line text-slate-600">{notice.body}</p>
    <p className="mt-3 text-xs text-slate-400">
      {notice.author && `${notice.author} · `}
      {new Date(`${notice.createdAt.replace(' ', 'T')}Z`).toLocaleDateString()}
    </p>
    {children}
  </article>
);
