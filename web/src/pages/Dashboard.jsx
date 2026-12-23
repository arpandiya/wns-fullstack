import { formatDate, money, useApi } from '../lib.js';
import { Avatar, Badge, Empty, Loading, NoticeCard, PageHeader } from '../components/ui.jsx';

function AdminSummary() {
  const { data, error } = useApi('/dashboard/admin');
  if (!data) return <Loading error={error} />;
  const stats = [
    ['Active members', data.members.active, '#/members'],
    ['Awaiting approval', data.members.pendingApproval, '#/members'],
    ['New enquiries', data.newEnquiries, '#/enquiries'],
    ['Pending renewals', data.pendingRenewals, '#/renewals'],
    ['Expiring in 30 days', data.members.expiringIn30Days, '#/members'],
    ['Approved revenue', money(data.approvedRevenueCents, data.currency), '#/renewals'],
  ];
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {stats.map(([label, value, href]) => (
        <a key={label} href={href} className="card p-4 hover:border-indigo-300">
          <p className="text-xs text-slate-500">{label}</p>
          <p className="mt-1 text-xl font-semibold">{value}</p>
        </a>
      ))}
    </section>
  );
}

export default function Dashboard({ isAdmin }) {
  const { data, error } = useApi('/dashboard');
  if (!data) return <Loading error={error} />;
  const { profile, membership, latestNotices, recentRenewals } = data;
  const { daysLeft } = membership;
  const summary = daysLeft === null ? 'No membership yet'
    : daysLeft < 0 ? `Expired ${formatDate(membership.expiresOn)}`
    : daysLeft === 0 ? 'Expires today'
    : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left, until ${formatDate(membership.expiresOn)}`;

  return (
    <>
      <PageHeader title="Dashboard" />
      {isAdmin && <AdminSummary />}
      <section className="card flex flex-wrap items-center gap-4">
        <Avatar member={profile} size="size-16" />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{profile.fullName}</h2>
          <p className="text-sm text-slate-500 capitalize">{profile.designation || profile.role}</p>
        </div>
        <div className="text-sm sm:text-right">
          <Badge value={profile.membershipState === 'none' ? 'not a paid member' : profile.membershipState} />
          <p className="mt-1">{summary}</p>
        </div>
        {membership.renewalDue && <a href="#/renewals" className="btn">Renew now</a>}
      </section>

      <div className="grid gap-5 md:grid-cols-3">
        <section className="space-y-3 md:col-span-2">
          <h2 className="font-semibold">Latest notices</h2>
          {latestNotices.map((n) => <NoticeCard key={n.id} notice={n} />)}
          {!latestNotices.length && <Empty>No notices yet.</Empty>}
        </section>
        <section className="space-y-3">
          <h2 className="font-semibold">My recent renewals</h2>
          {recentRenewals.map((r) => (
            <div key={r.id} className="card flex items-center justify-between p-4 text-sm">
              <div>
                <p className="font-medium">{r.planName}</p>
                <p className="text-slate-500">{money(r.amountCents, r.currency)}</p>
              </div>
              <Badge value={r.status} />
            </div>
          ))}
          {!recentRenewals.length && <Empty>No renewals yet.</Empty>}
        </section>
      </div>
    </>
  );
}
