import { useState } from 'react';
import { api } from '../api.js';
import { useAction } from '../lib.js';
import { Alert, Avatar, Field, Input, PageHeader } from '../components/ui.jsx';

export default function Profile({ user, onSaved, onPasswordChanged }) {
  const details = useAction();
  const password = useAction();
  const [saved, setSaved] = useState('');

  const saveDetails = (e) => {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    setSaved('');
    details.run(async () => {
      onSaved(await api('/members/me', { method: 'PATCH', body: form }));
      element.elements.photo.value = '';
      setSaved('Profile saved');
    });
  };
  const changePassword = (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    password.run(async () => {
      const res = await api('/auth/change-password', { method: 'POST', body });
      onPasswordChanged(res.message);
    });
  };

  return (
    <>
      <PageHeader title="My profile" />
      <div className="grid items-start gap-5 md:grid-cols-2">
        <form onSubmit={saveDetails} className="card space-y-4">
          <div className="flex items-center gap-3">
            <Avatar member={user} size="size-20" />
            <div className="min-w-0 text-sm text-slate-500">
              <p className="truncate">{user.email}</p>
              <p className="capitalize">{user.designation || user.role}</p>
            </div>
          </div>
          <Alert>{details.error}</Alert>
          <Alert tone="success">{saved}</Alert>
          <Input label="Full name" name="fullName" defaultValue={user.fullName} required maxLength={100} />
          <Input label="Phone" name="phone" type="tel" defaultValue={user.phone || ''} maxLength={30} />
          <Input label="Address" name="address" defaultValue={user.address || ''} maxLength={300} />
          <Field label="New photo">
            <input className="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          </Field>
          <button className="btn" disabled={details.busy}>Save profile</button>
        </form>
        <form onSubmit={changePassword} className="card space-y-4">
          <h2 className="font-semibold">Change password</h2>
          <Alert>{password.error}</Alert>
          <Input label="Current password" name="currentPassword" type="password" required autoComplete="current-password" />
          <Input label="New password (10+ characters)" name="newPassword" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
          <button className="btn" disabled={password.busy}>Change password</button>
        </form>
      </div>
    </>
  );
}
