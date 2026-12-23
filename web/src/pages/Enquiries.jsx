import { useState } from 'react';
import { api } from '../api.js';
import { formatDate, useAction, useApi } from '../lib.js';
import { Alert, Badge, Empty, Loading, PageHeader, Pagination } from '../components/ui.jsx';

const EMAIL = { sent: 'Emailed to admin', failed: 'Email failed', not_configured: 'Email not set up', sending: 'Sending email' };

export default function Enquiries() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useApi(`/enquiries?page=${page}`);
  const action = useAction();
  const call = (id, options) => action.run(async () => {
    await api(`/enquiries/${id}`, options);
    reload();
  });
  return (
    <>
      <PageHeader title="Enquiries" />
      <Alert>{action.error}</Alert>
      {!data ? <Loading error={error} /> : (
        <>
          <ul className="space-y-3">
            {data.items.map((e) => (
              <li key={e.id} className="card space-y-2 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{e.name}</p>
                  <Badge value={e.type === 'membership' ? 'membership request' : 'enquiry'} />
                  <Badge value={e.status} />
                  <span className="text-xs text-slate-500">{formatDate(e.createdAt)} · {EMAIL[e.emailStatus]}</span>
                </div>
                <p className="text-slate-500">{e.email}{e.phone && ` · ${e.phone}`}</p>
                <p className="break-words whitespace-pre-line">{e.message}</p>
                <div className="flex flex-wrap gap-2">
                  <a className="btn btn-sm" href={`mailto:${encodeURIComponent(e.email)}`}>Reply by email</a>
                  <button className="btn btn-light btn-sm" disabled={action.busy}
                    onClick={() => call(e.id, { method: 'PATCH', body: { status: e.status === 'new' ? 'handled' : 'new' } })}>
                    {e.status === 'new' ? 'Mark handled' : 'Reopen'}
                  </button>
                  <button className="btn btn-danger btn-sm" disabled={action.busy}
                    onClick={() => window.confirm('Delete this enquiry?') && call(e.id, { method: 'DELETE' })}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
          {!data.items.length && <Empty>No enquiries yet.</Empty>}
          <Pagination data={data} onPage={setPage} />
        </>
      )}
    </>
  );
}
