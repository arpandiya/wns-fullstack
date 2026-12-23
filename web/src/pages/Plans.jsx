import { useState } from 'react';
import { api } from '../api.js';
import { money, useAction, useApi } from '../lib.js';
import { Alert, Badge, Input, Loading, Modal, PageHeader } from '../components/ui.jsx';

function PlanForm({ plan, onDone }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: f.get('name'),
      durationMonths: Number(f.get('durationMonths')),
      priceCents: Math.round(Number(f.get('price')) * 100),
      description: f.get('description'),
      ...(plan.id && { active: f.has('active') }),
    };
    run(async () => {
      await api(plan.id ? `/plans/${plan.id}` : '/plans', { method: plan.id ? 'PATCH' : 'POST', body });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert>{error}</Alert>
      <Input label="Name" name="name" defaultValue={plan.name} required maxLength={80} />
      <Input label="Duration (months)" name="durationMonths" type="number" min={1} max={120} defaultValue={plan.durationMonths ?? 12} required />
      <Input label="Price" name="price" type="number" min={0} step="0.01" defaultValue={plan.id ? plan.priceCents / 100 : ''} required />
      <Input label="Description" name="description" defaultValue={plan.description || ''} maxLength={500} />
      {plan.id && <label className="flex gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={plan.active} /> Available to members</label>}
      <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save plan'}</button>
    </form>
  );
}

export default function Plans() {
  const { data, error, reload } = useApi('/plans');
  const [editing, setEditing] = useState(null);
  return (
    <>
      <PageHeader title="Renewal plans">
        <button className="btn" onClick={() => setEditing({})}>New plan</button>
      </PageHeader>
      {!data ? <Loading error={error} /> : (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{p.name} · {money(p.priceCents, p.currency)}</p>
                <p className="text-sm text-slate-500">{p.durationMonths} month(s){p.description && ` · ${p.description}`}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge value={p.active ? 'active' : 'retired'} />
                <button className="btn btn-light btn-sm" onClick={() => setEditing(p)}>Edit</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <Modal title={editing.id ? 'Edit plan' : 'New plan'} onClose={() => setEditing(null)}>
          <PlanForm plan={editing} onDone={() => { setEditing(null); reload(); }} />
        </Modal>
      )}
    </>
  );
}
