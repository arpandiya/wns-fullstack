import { useState } from 'react';
import { api } from '../api.js';
import { METHODS, formatDate, money, useAction, useApi } from '../lib.js';
import { Alert, Badge, Empty, Field, Input, Loading, PageHeader, Pagination } from '../components/ui.jsx';

function RenewForm({ onDone }) {
  const { data: plans, error: loadError } = useApi('/plans');
  const { busy, error, run } = useAction();
  if (!plans) return <Loading error={loadError} />;
  const active = plans.filter((p) => p.active);
  if (!active.length) return <Empty>No renewal plans are available right now.</Empty>;

  const submit = (e) => {
    e.preventDefault();
    const element = e.currentTarget;
    const body = Object.fromEntries(new FormData(element));
    body.planId = Number(body.planId);
    run(async () => {
      await api('/renewals', { method: 'POST', body });
      element.reset();
      onDone();
    });
  };

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold">Renew my membership</h2>
      <Alert>{error}</Alert>
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="sr-only">Plan</legend>
        {active.map((p) => (
          <label key={p.id} className="cursor-pointer rounded-lg border border-slate-200 p-4 has-checked:border-indigo-600 has-checked:bg-indigo-50">
            <input type="radio" name="planId" value={p.id} required className="mr-2" />
            <span className="font-medium">{p.name}</span>
            <span className="mt-1 block text-xl font-semibold">{money(p.priceCents, p.currency)}</span>
            <span className="block text-xs text-slate-500">{p.durationMonths} month{p.durationMonths > 1 ? 's' : ''}</span>
            {p.description && <span className="block text-xs text-slate-500">{p.description}</span>}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="How did you pay?">
          <select className="input" name="paymentMethod">
            {Object.entries(METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Input label="Payment reference (optional)" name="paymentReference" maxLength={100} />
      </div>
      <p className="text-xs text-slate-500">No money is taken here. An admin approves your renewal after confirming payment.</p>
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Submit renewal'}</button>
    </form>
  );
}

export default function Renewals({ isAdmin }) {
  const [filter, setFilter] = useState({ status: '', page: 1 });
  const { data, error, reload } = useApi(`/renewals?page=${filter.page}${filter.status ? `&status=${filter.status}` : ''}`);
  const action = useAction();

  const act = (renewal, verb) => {
    let body;
    if (verb === 'reject') {
      const note = window.prompt('Reason for rejecting:');
      if (!note?.trim()) return;
      body = { note };
    } else if (!window.confirm(verb === 'approve'
      ? `Confirm ${money(renewal.amountCents, renewal.currency)} was received from ${renewal.memberName}?`
      : 'Cancel this renewal request?')) return;
    action.run(async () => {
      await api(`/renewals/${renewal.id}/${verb}`, { method: 'POST', body });
      reload();
    });
  };

  return (
    <>
      <PageHeader title="Renewals">
        <select className="input mt-0 w-auto" aria-label="Filter by status" value={filter.status}
          onChange={(e) => setFilter({ status: e.target.value, page: 1 })}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </PageHeader>
      <RenewForm onDone={reload} />
      <Alert>{action.error}</Alert>
      <h2 className="font-semibold">{isAdmin ? 'All renewals' : 'My history'}</h2>
      {!data ? <Loading error={error} /> : (
        <>
          <ul className="space-y-3">
            {data.items.map((r) => (
              <li key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-medium">
                    {isAdmin && `${r.memberName} · `}{r.planName} · {money(r.amountCents, r.currency)}
                  </p>
                  <p className="text-slate-500">
                    {METHODS[r.paymentMethod]}{r.paymentReference && ` (${r.paymentReference})`} · requested {formatDate(r.createdAt)}
                  </p>
                  {r.periodEnd && <p className="text-slate-500">Covers {formatDate(r.periodStart)} to {formatDate(r.periodEnd)}</p>}
                  {r.note && <p className="text-slate-500">Note: {r.note}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge value={r.status} />
                  {r.status === 'pending' && isAdmin && (
                    <>
                      <button className="btn btn-sm" disabled={action.busy} onClick={() => act(r, 'approve')}>Approve</button>
                      <button className="btn btn-danger btn-sm" disabled={action.busy} onClick={() => act(r, 'reject')}>Reject</button>
                    </>
                  )}
                  {r.status === 'pending' && !isAdmin && (
                    <button className="btn btn-light btn-sm" disabled={action.busy} onClick={() => act(r, 'cancel')}>Cancel</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!data.items.length && <Empty>No renewals to show.</Empty>}
          <Pagination data={data} onPage={(page) => setFilter({ ...filter, page })} />
        </>
      )}
    </>
  );
}
