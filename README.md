# Society App Backend

Express API with a local SQLite database. Needs **Node.js 22.13 or newer**.

## Run

```bash
npm install
cp .env.example .env    # set ADMIN_EMAIL and your own ADMIN_PASSWORD
npm start               # http://localhost:3000
npm test
```

Data is stored in `data/` (`society.db` and `uploads/`). Back up the whole folder, with the server stopped.

## Frontend (React, Vite, Tailwind)

With the API running, start the frontend in a second terminal:

```bash
cd web
npm install
npm run dev             # http://localhost:5173 (proxies /api to port 3000)
```

For production, run `npm run build` in `web/`, then restart the API. It serves `web/dist` itself at http://localhost:3000. If you change `PORT`, update the proxy in `web/vite.config.js`.

## Public website and email

Visitors see the landing page at `/`. Members log in from **Member login**. Nothing is public until you choose it:

| Section | How to fill it |
|---|---|
| Carousel | **Website** page (admin, committee): add photo and caption |
| Executive members | **Members** → Edit → "Show on public website as executive" (admin) |
| Notices | **Notices** → edit → "Show on public website" (admin, committee) |
| Contact form | Submissions appear under **Enquiries** (admin) and are emailed |

For email, set these in `.env` and restart:

```
SOCIETY_NAME=Whanganui Nepalese Society Inc.
NOTIFY_EMAIL=secretary@example.org
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=yourname@gmail.com
SMTP_PASS=your-app-password
MAIL_FROM=yourname@gmail.com
```

Gmail needs an app password (with 2-Step Verification on), not your normal password. Any SMTP provider works. If sending fails, the request is still saved and marked "Email failed"; it is not retried.

Public endpoints: `GET /api/public/landing`, `GET /api/public/images/:name`, `POST /api/public/enquiries` (type, name, email, phone, message; 5 per hour per IP). Managed through `/api/gallery` (admin, committee) and `/api/enquiries` (admin).

## Docker, Docker Hub and Dockploy

Test locally (needs `.env`): `docker compose up --build`, then open http://localhost:3000.

GitHub Actions builds and publishes a multi-platform image (`linux/amd64`, `linux/arm64`) on every branch or tag push. It publishes branch/tag and commit-SHA tags, plus `latest` for the default branch. Before the first run, create the `arpandiya/wns-fullstack` repository on Docker Hub with your preferred visibility, then add a Docker Hub access token with write permission as the GitHub repository Actions secret `DOCKERHUB_TOKEN` (Settings → Secrets and variables → Actions). The workflow is `.github/workflows/docker-publish.yml`.

For a manual publish, use your server's platform:

```bash
docker login
docker buildx build --platform linux/amd64 -t YOURNAME/society-app:1.0.0 --push .
```

Dockploy: create an **Application**, then

1. **General** → provider **Docker**: image `YOURNAME/society-app:1.0.0` (add Docker Hub username and access token if private).
2. **Environment**:
   ```
   NODE_ENV=production
   TRUST_PROXY=true
   SOCIETY_NAME=Your Society
   CURRENCY=NZD
   APP_TIMEZONE=Pacific/Auckland
   ADMIN_EMAIL=you@example.org
   ADMIN_PASSWORD=a-long-password-of-your-own
   NOTIFY_EMAIL=you@example.org
   SMTP_HOST=
   SMTP_PORT=587
   SMTP_USER=
   SMTP_PASS=
   MAIL_FROM=
   ```
3. **Advanced → Volumes**: a *volume* mount named `society-data` at `/app/data`. **Without it, data is lost on redeploy.** A bind mount must be writable by user id 1000.
4. **Domains**: your host, container port `3000`, HTTPS on, Let's Encrypt. Login needs HTTPS in production.
5. **Deploy**. Keep replicas at 1 (SQLite and the rate limiter are single-instance).

To update, push a new tag, change the image tag in Dockploy and deploy. Back up the `society-data` volume first.

## Roles and accounts

| Role | Can do |
|---|---|
| `member` | Own profile and photo, directory, notices, plans, renewals, dashboard |
| `committee` | Member abilities, plus create, edit and delete notices |
| `admin` | Everything: members, roles, plans, payment approval, admin dashboard |

`designation` is a free-text title (President, Treasurer) and grants no permissions.

Status is `pending` (self-registered, awaiting approval), `active` or `suspended`. Only active members can log in. Members with an expired membership can still log in so they can renew.

## Authentication

`POST /api/auth/login` returns a `token` and also sets an HttpOnly `session` cookie. Send either `Authorization: Bearer <token>` or the cookie. Sessions last 7 days. Images also require login.

The cookie is `SameSite=Strict`, so serve your frontend from the same site. A frontend on a different site needs CORS and CSRF protection added.

## Endpoints

All paths start with `/api`. Lists accept `?page=1&limit=20` (except plans).

| Method and path | Who | Body / query |
|---|---|---|
| POST `/auth/register` | public | fullName, email, password, phone, address, file `photo` |
| POST `/auth/login` | public | email, password |
| POST `/auth/logout` | logged in | |
| POST `/auth/change-password` | logged in | currentPassword, newPassword |
| GET `/dashboard` | member | profile, expiry, days left, notices, renewals, plans |
| GET `/dashboard/admin` | admin | counts and approved revenue |
| GET `/members` | member | `?search=&role=` (admin also `status=`) |
| GET `/members/me`, `/members/:id` | member | |
| PATCH `/members/me` | member | fullName, phone, address, file `photo` |
| POST `/members` | admin | fullName, email, password, role, designation, phone, address, file `photo` |
| PATCH `/members/:id` | admin | above (not password), status, membershipExpiresOn |
| DELETE `/members/:id` | admin | refused if the member has payment history |
| GET `/notices`, `/notices/:id` | member | |
| POST, PATCH, DELETE `/notices` | committee, admin | title, body, pinned, expiresOn, file `image`, removeImage |
| GET `/plans` | member | |
| POST `/plans`, PATCH `/plans/:id` | admin | name, durationMonths, priceCents, description, active |
| POST `/renewals` | member | planId, paymentMethod (`cash`, `bank_transfer`, `card`, `other`), paymentReference |
| GET `/renewals` | member (own), admin (all) | `?status=&memberId=` |
| POST `/renewals/:id/approve` | admin | note |
| POST `/renewals/:id/reject` | admin | note (required) |
| POST `/renewals/:id/cancel` | owner | |
| GET `/files/:name` | member | photo or notice image |

Endpoints with a file field accept `multipart/form-data` or plain JSON. Images must be JPG, PNG or WEBP, up to 5 MB.

## Examples

```bash
TOKEN=$(curl -s localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.org","password":"YOUR_PASSWORD"}' \
  | node -p "JSON.parse(require('fs').readFileSync(0)).token")

curl localhost:3000/api/notices -H "Authorization: Bearer $TOKEN" \
  -F title="AGM" -F body="Friday 7pm" -F pinned=true -F image=@poster.jpg
```

## Renewals

No online payment is taken. A member records how they paid, and an admin approves once the money arrives. Early renewal adds time to the current expiry; a lapsed membership restarts from the approval date. The three seeded plans have sample prices, so change them before use.

## Before going live

- Run behind HTTPS with `NODE_ENV=production`.
- Behind a reverse proxy, set Express `trust proxy`, or all users share one login rate limit.
- There is no email-based password reset or admin password reset yet.
- Login rate limiting is held in memory, so it suits a single server process.
