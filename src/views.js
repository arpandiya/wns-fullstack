const { fileUrl } = require('./upload');

/** Everything the member themselves, or an admin, may see. Never includes the password hash. */
function fullMember(m, today) {
  return {
    id: m.id,
    fullName: m.full_name,
    email: m.email,
    phone: m.phone,
    address: m.address,
    role: m.role,
    designation: m.designation,
    photoUrl: fileUrl(m.photo),
    isExecutive: !!m.is_executive,
    displayOrder: m.display_order,
    status: m.status,
    membershipExpiresOn: m.membership_expires_on,
    membershipState: !m.membership_expires_on ? 'none' : m.membership_expires_on >= today ? 'current' : 'expired',
    joinedAt: m.created_at,
  };
}

/** What other members see in the directory. */
const directoryMember = (m) => ({
  id: m.id,
  fullName: m.full_name,
  role: m.role,
  designation: m.designation,
  photoUrl: fileUrl(m.photo),
});

const notice = (n) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  imageUrl: fileUrl(n.image),
  pinned: !!n.pinned,
  isPublic: !!n.is_public,
  expiresOn: n.expires_on,
  author: n.author_name ?? null,
  createdAt: n.created_at,
  updatedAt: n.updated_at,
});

const plan = (p, currency) => ({
  id: p.id,
  name: p.name,
  durationMonths: p.duration_months,
  priceCents: p.price_cents,
  currency,
  description: p.description,
  active: !!p.active,
});

const renewal = (r, currency) => ({
  id: r.id,
  memberId: r.member_id,
  memberName: r.member_name,
  planName: r.plan_name,
  amountCents: r.amount_cents,
  currency,
  durationMonths: r.duration_months,
  paymentMethod: r.payment_method,
  paymentReference: r.payment_reference,
  status: r.status,
  periodStart: r.period_start,
  periodEnd: r.period_end,
  reviewedAt: r.reviewed_at,
  note: r.note,
  createdAt: r.created_at,
});

module.exports = { fullMember, directoryMember, notice, plan, renewal };
