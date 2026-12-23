import { useState } from 'react';
import { api } from '../api.js';
import { formatDate, useAction, useApi } from '../lib.js';
import { Alert, Avatar, Badge, Empty, Field, Input, Loading, Modal, PageHeader, Pagination } from '../components/ui.jsx';

const Select = ({ label, name, value, options }) => (
  <Field label={label}>
    <select className="input capitalize" name={name} defaultValue={value}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  </Field>
);

function MemberForm({ member, onDone }) {
  const { busy, error, run } = useAction();
  const isNew = !member.id;
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set('isExecutive', form.has('isExecutive') ? 'true' : 'false');
    run(async () => {
      const saved = await api(isNew ? '/members' : `/members/${member.id}`, { method: isNew ? 'POST' : 'PATCH', body: form });
      onDone(saved);
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert>{error}</Alert>
      <Input label="Full name" name="fullName" defaultValue={member.fullName} required maxLength={100} />
      <Input label="Email" name="email" type="email" defaultValue={member.email} required />
      {isNew && <Input label="Temporary password (10+ characters)" name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />}
      <Input label="Phone" name="phone" type="tel" defaultValue={member.phone || ''} maxLength={30} />
      <Input label="Address" name="address" defaultValue={member.address || ''} maxLength={300} />
      <Input label="Title (e.g. President, Treasurer)" name="designation" defaultValue={member.designation || ''} maxLength={80} />
      <Select label="Access role" name="role" value={member.role || 'member'} options={['member', 'committee', 'admin']} />
      {!isNew && (
        <>
          <Select label="Account status" name="status" value={member.status} options={['pending', 'active', 'suspended']} />
          <Input label="Membership expires" name="membershipExpiresOn" type="date" defaultValue={member.membershipExpiresOn || ''} />
        </>
      )}
      <Field label={member.photoUrl ? 'Replace photo' : 'Photo'}>
        <input className="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
      </Field>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="isExecutive" defaultChecked={member.isExecutive} />
        Show on public website as executive (name, title and photo)
      </label>
      <Input label="Website order (lower shows first)" name="displayOrder" type="number" min={0} max={999} defaultValue={member.displayOrder ?? 0} />
      <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save member'}</button>
    </form>
  );
}

export default function Members({ user, onSelfChange }) {
  const isAdmin = user.role === 'admin';
  const [filter, setFilter] = useState({ search: '', status: '', page: 1 });
  const [editing, setEditing] = useState(null);
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
  const { data, error, reload } = useApi(`/members?${query}`);
  const action = useAction();

  const change = (member, body) => action.run(async () => {
    await api(`/members/${member.id}`, { method: 'PATCH', body });
    reload();
  });
  const remove = (member) => {
    if (!window.confirm(`Permanently delete ${member.fullName}?`)) return;
    action.run(async () => {
      await api(`/members/${member.id}`, { method: 'DELETE' });
      reload();
    });
  };
  const saved = (member) => {
    setEditing(null);
    if (member.id === user.id) onSelfChange(member);
    reload();
  };

  return (
    <>
      <PageHeader title="Members">
        {isAdmin && <button className="btn" onClick={() => setEditing({})}>Add member</button>}
      </PageHeader>
      <div className="flex flex-wrap gap-3">
        <input
          className="input mt-0 max-w-xs" type="search" aria-label="Search members"
          placeholder={isAdmin ? 'Search name or email' : 'Search name'} maxLength={100}
          value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value, page: 1 })}
        />
        {isAdmin && (
          <select className="input mt-0 w-auto" aria-label="Filter by status" value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value, page: 1 })}>
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        )}
      </div>
      <Alert>{action.error}</Alert>
      {!data ? <Loading error={error} /> : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.items.map((m) => (
              <li key={m.id} className="card flex gap-3 p-4">
                <Avatar member={m} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.fullName}</p>
                  <p className="text-sm text-slate-500 capitalize">{m.designation || m.role}</p>
                  {isAdmin && (
                    <>
                      <p className="truncate text-sm text-slate-500">{m.email}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <Badge value={m.status} /><Badge value={m.role} />
                        Expires: {formatDate(m.membershipExpiresOn)}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.status === 'pending' && (
                          <button className="btn btn-sm" disabled={action.busy} onClick={() => change(m, { status: 'active' })}>Approve</button>
                        )}
                        <button className="btn btn-light btn-sm" onClick={() => setEditing(m)}>Edit</button>
                        {m.id !== user.id && (
                          <button className="btn btn-danger btn-sm" disabled={action.busy} onClick={() => remove(m)}>Delete</button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {!data.items.length && <Empty>No members found.</Empty>}
          <Pagination data={data} onPage={(page) => setFilter({ ...filter, page })} />
        </>
      )}
      {editing && (
        <Modal title={editing.id ? 'Edit member' : 'Add member'} onClose={() => setEditing(null)}>
          <MemberForm member={editing} onDone={saved} />
        </Modal>
      )}
    </>
  );
}
