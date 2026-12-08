# Secure E-Learning & Online Test Platform

A production-ready web app for a coaching institute: students watch protected recorded classes and take timed MCQ tests; the admin controls who has access, on which device, and until when.

Built with **Next.js 16 (App Router) · TypeScript · PostgreSQL (Drizzle ORM) · Redis · Google sign-in · Bunny Stream / VdoCipher DRM**.

---

## What it does

**Student portal** (phone or laptop browser)
- Sign in with Google — no OTP/SMS costs.
- Account works on **one device**. A new device shows a “request a device change” screen; the admin approves it.
- Course dashboard with access end dates and “days left” warnings.
- **Protected video classes**: short-lived signed stream URLs, moving name/email/time watermark, our own fullscreen so the watermark can't be escaped, optional Widevine/FairPlay DRM (screen recordings come out black).
- **Timed MCQ tests**: server-controlled timer that survives refreshes, autosave on every answer (works through brief connection drops), OMR-style answer sheet, mark-for-review, auto-submit at zero, instant marks. Optional negative marking, answer review with explanations, question/option shuffling, attempt limits, open/close windows.

**Admin dashboard**
- Give course access by Gmail address after an offline payment (1/3/6/12-month presets). Access stops automatically on the end date.
- **Kill switches**: block a student (signs them out everywhere instantly) or turn off a single class.
- Device requests: approve (old device removed + new one registered in one step) or reject.
- Courses, classes, tests, questions (with images), **bulk CSV import** (all-or-nothing with row-level errors).
- Results per test with **CSV export**, per-student attempt history, and a full **activity log** (sign-ins, classes watched, tests, admin changes, IPs).

---

## Architecture

```
Browser ──HTTPS──► Cloudflare edge (TLS, WAF, DDoS)
                     │  outbound-only tunnel (no open ports on the VPS)
                     ▼
                  nginx  ── edge rate limits, gzip, static caching, least-conn load balancing
                     │
          ┌──────────┼──────────┐
          ▼          ▼          ▼
       app #1     app #2  …  app #N     Next.js (stateless; scale with --scale app=N)
          │          │          │
          ├──────────┴──────────┤
          ▼                     ▼
     PostgreSQL              Redis       (shared rate-limit counters across replicas)
          
  app ──► Google OAuth · Bunny Stream (signed embeds) · VdoCipher (DRM OTP)
```

### Code layout

```
src/
  proxy.ts                 Per-request CSP nonce, request id, no-store caching
  app/                     Routes (UI only — no business logic)
    (student)/…            Dashboard, course, class player, test, exam, result
    admin/…                Overview, students, device requests, courses, tests, results, activity
    api/auth/google/…      OAuth start + callback
    api/health             Liveness/readiness for nginx & Docker
  server/                  Server-only code (imports `server-only`)
    env.ts                 Validated configuration (fails fast)
    db/                    Drizzle schema + pooled client
    auth/                  Google OAuth, sessions, device binding, guards (Data Access Layer)
    security/              Crypto helpers, Redis rate limiter, client IP
    services/              Business logic: access, videos, test engine, admin, audit
    actions/               Server Actions: validate → authorize → call service
    video/                 Bunny / VdoCipher providers
  lib/                     Pure shared code: scoring engine, validators, formatting
  components/              UI (ui/, student/, admin/, protection/)
drizzle/                   SQL migrations (committed, applied on deploy)
deploy/                    nginx config, backup script
```

Every page, Server Action and route handler authorizes **itself** through `server/auth/guards.ts`; layouts are never trusted as a security boundary.

---

## Security model

| Threat | Control |
|---|---|
| Account sharing | One `ACTIVE` device per student, enforced by a partial unique index. Sessions are bound to an httpOnly device cookie; a copied session cookie alone is rejected. Device changes need admin approval. |
| Session theft / fixation | 256-bit random tokens, only SHA-256 hashes stored, `__Host-` httpOnly Secure SameSite cookies, one live session per student, server-side revocation. |
| OAuth attacks | Authorization Code + PKCE + `state`, issuer/audience/verified-email checks. |
| Expired / blocked users | Access is re-checked on every request and every video token; kill switch deletes sessions immediately. |
| Video piracy | Signed URLs valid for minutes (Bunny embed token auth) or DRM OTP (VdoCipher) issued only after an access check; viewer watermark; rate-limited token issuing; every play logged. |
| Test cheating | Deadline computed by the database clock; answer key never sent to the browser; answers validated against the attempt's own question/option set; scoring row-locked and idempotent; one open attempt per test (unique index); attempt limits checked in a transaction. |
| XSS / clickjacking | Nonce-based strict CSP (`strict-dynamic`), `frame-ancestors 'none'`, React escaping, no `dangerouslySetInnerHTML`. |
| CSRF | Server Actions' built-in Origin check, SameSite cookies, no state-changing GETs. |
| Injection | Parameterised queries only (Drizzle), Zod validation on every input, CSV export guarded against formula injection. |
| Brute force / abuse | nginx per-IP limits + Redis per-user limits (sign-in, playback, autosave, test start, device requests). |
| Info leakage | Generic error messages to clients, details only in server logs; `poweredByHeader` off; no source maps in production. |
| Infrastructure | No public ports (Cloudflare Tunnel), internal-only database network, read-only non-root containers with all capabilities dropped. |

**Honest limits:** a browser cannot fully block OS-level screenshots of text pages (test questions). The watermark makes leaks traceable, and VdoCipher DRM blacks out video in screen recordings on supported browsers. Fully blocking screenshots needs a native mobile app (Phase 2).

---

## Local development

Requirements: Node 22.12+, PostgreSQL 15+, Redis (optional locally).

```bash
cp .env.example .env              # fill in AUTH_SECRET, Google OAuth, DATABASE_URL, ADMIN_EMAILS
npm ci
npm run db:migrate
npm run db:seed                   # optional demo course + test
npm run dev                       # http://localhost:3000
```

Google OAuth client (Google Cloud Console → Credentials → OAuth client ID → Web application):
- Authorised JavaScript origin: `http://localhost:3000` (and your production domain)
- Authorised redirect URI: `http://localhost:3000/api/auth/google/callback` (and `https://your-domain/api/auth/google/callback`)

Emails in `ADMIN_EMAILS` get the admin dashboard on sign-in. Everyone else is a student.

Useful scripts: `npm run check` (typecheck + lint + tests), `npm run db:generate` (after editing `src/server/db/schema.ts`).

---

## Deploying to a Hostinger VPS

1. **VPS:** Ubuntu 24.04, 2 vCPU / 4 GB RAM or more (KVM 2). Install Docker: `curl -fsSL https://get.docker.com | sh`.
2. **Firewall:** allow only SSH (`ufw allow OpenSSH && ufw enable`). With the tunnel, ports 80/443 stay closed.
3. **Code:** `git clone` to `/opt/elearning`, `cp .env.example .env`, fill every value (`APP_URL=https://your-domain`, strong `AUTH_SECRET`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`).
4. **Cloudflare Tunnel:** add the domain to Cloudflare → Zero Trust → Networks → Tunnels → create → copy the token into `CLOUDFLARE_TUNNEL_TOKEN` → add a public hostname pointing to `http://nginx:80`.
5. **Start:** `docker compose --profile tunnel up -d --build`. Migrations run automatically before the app starts.
6. **Scale:** `docker compose up -d --scale app=4` — nginx picks up new replicas within 10 s. Keep `replicas × DATABASE_POOL_MAX` below Postgres `max_connections` (200).
7. **Backups:** add `deploy/backup.sh` to cron (see the script header) and copy `deploy/backups/` off the server regularly.
8. **Video:** in Bunny Stream → Library → Security, enable *Embed view token authentication* and set allowed referrers to your domain; or set `VDOCIPHER_API_SECRET` for DRM. Choose the service per class in the admin.

Without Cloudflare, use `docker compose --profile direct up -d` and place TLS certificates in `deploy/nginx/certs/` (see `deploy/nginx/direct-tls.conf`).

**Updating:** `git pull && docker compose --profile tunnel up -d --build` (rolling restart; migrations are idempotent and lock-protected).

---

## Open decisions from the client questionnaire

The build supports every answer, so these are configuration rather than code changes:

| Question | Where it's set |
|---|---|
| Budget vs strict DRM | Per class: *Video service* = Bunny Stream or VdoCipher |
| Image questions / negative marking | Per question image link; per test negative %|
| Show only marks or also answers | Per test: *After submitting, students see* |
| Single or multiple attempts | Per test: *Attempts allowed* (0 = unlimited) |
| One course or separate batches | Create one course per batch; each student's access has its own end date |
| Branding | `APP_NAME` env var; colours in `src/app/globals.css` (`@theme`) |
