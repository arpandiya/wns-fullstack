import { useState } from 'react';
import { api } from '../api.js';
import { useAction } from '../lib.js';
import { Alert, Field, Input } from '../components/ui.jsx';

export default function AuthPage({ onLogin, message }) {
  const [mode, setMode] = useState('login');
  const [success, setSuccess] = useState(message);
  const { busy, error, run } = useAction();
  const register = mode === 'register';

  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSuccess('');
    run(async () => {
      if (register) {
        const res = await api('/auth/register', { method: 'POST', body: form });
        setMode('login');
        setSuccess(res.message);
      } else {
        const res = await api('/auth/login', { method: 'POST', body: Object.fromEntries(form) });
        onLogin(res.member);
      }
    });
  };

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <form key={mode} onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-center text-2xl font-bold text-indigo-700">Society Portal</h1>
        <p className="text-center text-sm"><a href="#/" className="text-indigo-600 hover:underline">← Back to website</a></p>
        <p className="text-center text-sm text-slate-500">{register ? 'Apply for membership' : 'Log in to your account'}</p>
        <Alert tone="success">{success}</Alert>
        <Alert>{error}</Alert>
        {register && <Input label="Full name" name="fullName" required maxLength={100} autoComplete="name" />}
        <Input label="Email" name="email" type="email" required autoComplete="email" />
        <Input
          label={register ? 'Password (at least 10 characters)' : 'Password'}
          name="password" type="password" required
          minLength={register ? 10 : undefined} maxLength={128}
          autoComplete={register ? 'new-password' : 'current-password'}
        />
        {register && (
          <>
            <Input label="Phone" name="phone" type="tel" maxLength={30} />
            <Input label="Address" name="address" maxLength={300} />
            <Field label="Photo (JPG, PNG or WEBP, up to 5 MB)">
              <input className="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
            </Field>
          </>
        )}
        <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Register' : 'Log in'}</button>
        <button
          type="button"
          className="w-full cursor-pointer text-sm text-indigo-600 hover:underline"
          onClick={() => { setMode(register ? 'login' : 'register'); setSuccess(''); }}
        >
          {register ? 'Already a member? Log in' : 'New here? Register'}
        </button>
      </form>
    </div>
  );
}
