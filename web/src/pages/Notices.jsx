import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useApi } from '../lib.js';
import { Alert, Empty, Field, Input, Loading, Modal, NoticeCard, PageHeader, Pagination } from '../components/ui.jsx';

function NoticeForm({ notice, onDone }) {
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set('pinned', form.has('pinned') ? 'true' : 'false');
    form.set('isPublic', form.has('isPublic') ? 'true' : 'false');
    run(async () => {
      await api(notice.id ? `/notices/${notice.id}` : '/notices', { method: notice.id ? 'PATCH' : 'POST', body: form });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert>{error}</Alert>
      <Input label="Title" name="title" defaultValue={notice.title} required maxLength={150} />
      <Field label="Message">
        <textarea className="input" name="body" rows={6} defaultValue={notice.body} required maxLength={10000} />
      </Field>
      <Field label={notice.imageUrl ? 'Replace image' : 'Image (optional)'}>
        <input className="input" type="file" name="image" accept="image/jpeg,image/png,image/webp" />
      </Field>
      {notice.imageUrl && (
        <label className="flex gap-2 text-sm"><input type="checkbox" name="removeImage" value="true" /> Remove current image</label>
      )}
      <Input label="Hide after (optional)" name="expiresOn" type="date" defaultValue={notice.expiresOn || ''} />
      <label className="flex gap-2 text-sm"><input type="checkbox" name="pinned" defaultChecked={notice.pinned} /> Pin to top</label>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="isPublic" defaultChecked={notice.isPublic} /> Show on public website (anyone can see it)</label>
      <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save notice'}</button>
    </form>
  );
}

export default function Notices({ canEdit }) {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const { data, error, reload } = useApi(`/notices?page=${page}${canEdit ? '&includeExpired=true' : ''}`);
  const action = useAction();

  const remove = (notice) => {
    if (!window.confirm(`Delete "${notice.title}"?`)) return;
    action.run(async () => {
      await api(`/notices/${notice.id}`, { method: 'DELETE' });
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    });
  };

  return (
    <>
      <PageHeader title="Notices">
        {canEdit && <button className="btn" onClick={() => setEditing({})}>New notice</button>}
      </PageHeader>
      <Alert>{action.error}</Alert>
      {!data ? <Loading error={error} /> : (
        <>
          <div className="grid items-start gap-4 md:grid-cols-2">
            {data.items.map((n) => (
              <NoticeCard key={n.id} notice={n}>
                {canEdit && (
                  <div className="mt-3 flex gap-2">
                    <button className="btn btn-light btn-sm" onClick={() => setEditing(n)}>Edit</button>
                    <button className="btn btn-danger btn-sm" disabled={action.busy} onClick={() => remove(n)}>Delete</button>
                  </div>
                )}
              </NoticeCard>
            ))}
          </div>
          {!data.items.length && <Empty>No notices yet.</Empty>}
          <Pagination data={data} onPage={setPage} />
        </>
      )}
      {editing && (
        <Modal title={editing.id ? 'Edit notice' : 'New notice'} onClose={() => setEditing(null)}>
          <NoticeForm notice={editing} onDone={() => { setEditing(null); reload(); }} />
        </Modal>
      )}
    </>
  );
}
