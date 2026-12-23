const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { hashPassword } = require('../src/auth');
const { addMonths } = require('../src/utils');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'society-'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let server, db, base, admin, member, memberId;
const mail = [];
let mailFails = false;

async function call(method, url, { token, json, form, cookie } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (json) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + url, { method, headers, body: form || (json && JSON.stringify(json)) });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : await res.arrayBuffer() };
}
function form(fields, fileField, buffer = PNG) {
  const f = new FormData();
  for (const [k, val] of Object.entries(fields)) f.append(k, val);
  if (fileField) f.append(fileField, new Blob([buffer], { type: 'image/png' }), 'x.png');
  return f;
}
const login = (email, password) => call('POST', '/api/auth/login', { json: { email, password } });

before(async () => {
  const created = createApp({ dataDir, currency: 'NZD', timeZone: 'Pacific/Auckland', allowRegistration: true, production: false, authRateLimit: 100, enquiryRateLimit: 4, societyName: 'Test Society' }, {
    mailer: async (m) => {
      if (mailFails) throw new Error('smtp down');
      mail.push(m);
      return 'sent';
    },
  });
  db = created.db;
  db.prepare("INSERT INTO members (full_name,email,password_hash,role,status) VALUES ('Admin','admin@test.org',?,'admin','active')")
    .run(await hashPassword('admin-password-1'));
  server = created.app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
  admin = (await login('admin@test.org', 'admin-password-1')).body.token;
});
after(() => {
  server.close();
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('register, approve and log in; role cannot be self-assigned', async () => {
  const reg = await call('POST', '/api/auth/register', {
    form: form({ fullName: 'Jane Doe', email: 'Jane@Test.org', password: 'jane-password-1', role: 'admin', status: 'active' }, 'photo'),
  });
  assert.equal(reg.status, 201);
  memberId = reg.body.id;
  assert.equal((await login('jane@test.org', 'jane-password-1')).status, 403);
  const ok = await call('PATCH', `/api/members/${memberId}`, { token: admin, json: { status: 'active', designation: 'Secretary' } });
  assert.equal(ok.body.role, 'member');
  const res = await login('jane@test.org', 'jane-password-1');
  assert.equal(res.status, 200);
  assert.equal(res.body.member.password_hash, undefined);
  member = res.body.token;
});

test('photos need login, and cookie auth works', async () => {
  const me = (await call('GET', '/api/members/me', { token: member })).body;
  assert.equal((await call('GET', me.photoUrl)).status, 401);
  assert.equal((await call('GET', me.photoUrl, { cookie: `session=${member}` })).status, 200);
  assert.equal((await call('GET', '/api/files/missing.png', { token: member })).status, 404);
});

test('permissions and directory privacy', async () => {
  assert.equal((await call('GET', '/api/dashboard/admin', { token: member })).status, 403);
  assert.equal((await call('POST', '/api/notices', { token: member, json: { title: 'a', body: 'b' } })).status, 403);
  assert.equal((await call('PATCH', '/api/members/1', { token: member, json: { fullName: 'x' } })).status, 403);
  const self = await call('PATCH', '/api/members/me', { token: member, json: { role: 'admin', phone: '021' } });
  assert.equal(self.body.role, 'member');
  assert.equal(self.body.phone, '021');
  const list = (await call('GET', '/api/members', { token: member })).body;
  assert.equal(list.total, 2);
  assert.ok(list.items.every((m) => m.email === undefined && m.phone === undefined));
});

test('notices with images', async () => {
  const bad = await call('POST', '/api/notices', { token: admin, form: form({ title: 't', body: 'b' }, 'image', Buffer.from('<svg/>')) });
  assert.equal(bad.status, 400);
  const big = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]);
  assert.equal((await call('POST', '/api/notices', { token: admin, form: form({ title: 't', body: 'b' }, 'image', big) })).status, 413);
  const made = await call('POST', '/api/notices', { token: admin, form: form({ title: 'AGM', body: 'Friday', pinned: 'true' }, 'image') });
  assert.equal(made.status, 201);
  assert.equal((await call('GET', made.body.imageUrl, { token: member })).status, 200);
  const edited = await call('PATCH', `/api/notices/${made.body.id}`, { token: admin, json: { removeImage: true } });
  assert.equal(edited.body.imageUrl, null);
  assert.equal((await call('GET', made.body.imageUrl, { token: member })).status, 404);
  await call('POST', '/api/notices', { token: admin, json: { title: 'Old', body: 'x', expiresOn: '2000-01-01' } });
  assert.equal((await call('GET', '/api/notices', { token: member })).body.total, 1);
});

test('renewal approval extends membership, once', async () => {
  const plans = (await call('GET', '/api/plans', { token: member })).body;
  const annual = plans.find((p) => p.name === 'Annual');
  const json = { planId: annual.id, paymentMethod: 'bank_transfer', paymentReference: 'ABC', amountCents: 1 };
  const first = await call('POST', '/api/renewals', { token: member, json });
  assert.equal(first.body.amountCents, annual.priceCents);
  assert.equal((await call('POST', '/api/renewals', { token: member, json })).status, 409);
  const url = `/api/renewals/${first.body.id}/approve`;
  assert.equal((await call('POST', url, { token: member })).status, 403);
  const approved = (await call('POST', url, { token: admin })).body;
  assert.equal(approved.periodEnd, addMonths(approved.periodStart, 12));
  assert.equal((await call('POST', url, { token: admin })).status, 409);
  const second = (await call('POST', '/api/renewals', { token: member, json })).body;
  const next = (await call('POST', `/api/renewals/${second.id}/approve`, { token: admin })).body;
  assert.equal(next.periodStart, approved.periodEnd);
  const dash = (await call('GET', '/api/dashboard', { token: member })).body;
  assert.equal(dash.membership.expiresOn, next.periodEnd);
  assert.equal(dash.membership.renewalDue, false);
  assert.equal((await call('DELETE', `/api/members/${memberId}`, { token: admin })).status, 409);
});

test('public page shows only what was opted in', async () => {
  const empty = (await call('GET', '/api/public/landing')).body;
  assert.deepEqual([empty.slides, empty.executives, empty.notices], [[], [], []]);
  const photo = (await call('GET', '/api/members/me', { token: member })).body.photoUrl;
  const publicPhoto = photo.replace('/api/files/', '/api/public/images/');
  assert.equal((await call('GET', publicPhoto)).status, 404);
  await call('PATCH', `/api/members/${memberId}`, { token: admin, json: { isExecutive: true } });
  assert.equal((await call('GET', publicPhoto)).status, 200);
  await call('POST', '/api/notices', { token: admin, form: form({ title: 'Open day', body: 'All welcome', isPublic: 'true' }, 'image') });
  const slide = (await call('POST', '/api/gallery', { token: admin, form: form({ caption: 'Picnic' }, 'image') })).body;
  assert.equal((await call('GET', '/api/gallery', { token: member })).status, 403);
  const page = (await call('GET', '/api/public/landing')).body;
  assert.deepEqual(page.notices.map((n) => n.title), ['Open day']);
  assert.deepEqual(Object.keys(page.executives[0]).sort(), ['designation', 'fullName', 'id', 'photoUrl']);
  assert.equal((await call('GET', page.slides[0].imageUrl)).status, 200);
  await call('PATCH', `/api/gallery/${slide.id}`, { token: admin, json: { active: false } });
  assert.equal((await call('GET', page.slides[0].imageUrl)).status, 404);
});

test('enquiries are saved, emailed, private and rate limited', async () => {
  const json = { type: 'membership', name: 'New\r\nPerson', email: 'new@test.org', message: 'I want to join' };
  assert.equal((await call('POST', '/api/public/enquiries', { json })).status, 201);
  assert.equal(mail[0].replyTo, 'new@test.org');
  assert.equal(mail[0].subject, '[Test Society] Membership request from New Person');
  mailFails = true;
  assert.equal((await call('POST', '/api/public/enquiries', { json })).status, 201);
  assert.equal((await call('POST', '/api/public/enquiries', { json: { ...json, website: 'spam' } })).status, 201);
  assert.equal((await call('POST', '/api/public/enquiries', { json: { ...json, email: 'bad' } })).status, 400);
  assert.equal((await call('POST', '/api/public/enquiries', { json })).status, 429);
  assert.equal((await call('GET', '/api/enquiries', { token: member })).status, 403);
  const list = (await call('GET', '/api/enquiries', { token: admin })).body;
  assert.deepEqual(list.items.map((e) => e.emailStatus), ['failed', 'sent']);
});

test('month-end dates', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
});

test('last admin is protected; suspension and logout end sessions', async () => {
  assert.equal((await call('PATCH', '/api/members/1', { token: admin, json: { role: 'member' } })).status, 409);
  assert.equal((await call('DELETE', '/api/members/1', { token: admin })).status, 409);
  await call('PATCH', `/api/members/${memberId}`, { token: admin, json: { status: 'suspended' } });
  assert.equal((await call('GET', '/api/dashboard', { token: member })).status, 401);
  assert.equal((await call('POST', '/api/auth/logout', { token: admin })).status, 204);
  assert.equal((await call('GET', '/api/members/me', { token: admin })).status, 401);
});
