import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useApi } from '../lib.js';
import { Alert, Badge, Empty, Field, Input, Loading, Modal, PageHeader } from '../components/ui.jsx';

function SlideForm({ slide, onDone }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (slide.id) form.set('active', form.has('active') ? 'true' : 'false');
    run(async () => {
      await api(slide.id ? `/gallery/${slide.id}` : '/gallery', { method: slide.id ? 'PATCH' : 'POST', body: form });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert>{error}</Alert>
      <Field label={slide.id ? 'Replace photo' : 'Photo (landscape works best, up to 5 MB)'}>
        <input className="input" type="file" name="image" required={!slide.id} accept="image/jpeg,image/png,image/webp" />
      </Field>
      <Input label="Caption" name="caption" defaultValue={slide.caption} required maxLength={200} />
      <Input label="Order (lower shows first)" name="sortOrder" type="number" min={0} max={999} defaultValue={slide.sortOrder ?? 0} />
      {slide.id && <label className="flex gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={slide.active} /> Show on website</label>}
      <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save slide'}</button>
    </form>
  );
}

export default function Website() {
  const { data, error, reload } = useApi('/gallery');
  const [editing, setEditing] = useState(null);
  const action = useAction();
  const remove = (slide) => {
    if (!window.confirm(`Delete "${slide.caption}"?`)) return;
    action.run(async () => {
      await api(`/gallery/${slide.id}`, { method: 'DELETE' });
      reload();
    });
  };
  return (
    <>
      <PageHeader title="Website carousel">
        <div className="flex gap-2">
          <a href="#/home" className="btn btn-light">View public page</a>
          <button className="btn" onClick={() => setEditing({})}>Add photo</button>
        </div>
      </PageHeader>
      <p className="text-sm text-slate-500">
        These photos are public. To show a notice publicly, edit it under Notices. An admin chooses executive members under Members.
      </p>
      <Alert>{action.error}</Alert>
      {!data ? <Loading error={error} /> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {data.map((s) => (
            <li key={s.id} className="card p-4">
              <img src={s.imageUrl} alt="" className="aspect-video w-full rounded-lg object-cover" />
              <p className="mt-2 font-medium">{s.caption}</p>
              <div className="mt-2 flex items-center gap-2">
                <Badge value={s.active ? 'active' : 'hidden'} />
                <button className="btn btn-light btn-sm" onClick={() => setEditing(s)}>Edit</button>
                <button className="btn btn-danger btn-sm" disabled={action.busy} onClick={() => remove(s)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && !data.length && <Empty>No photos yet.</Empty>}
      {editing && (
        <Modal title={editing.id ? 'Edit slide' : 'Add photo'} onClose={() => setEditing(null)}>
          <SlideForm slide={editing} onDone={() => { setEditing(null); reload(); }} />
        </Modal>
      )}
    </>
  );
}
