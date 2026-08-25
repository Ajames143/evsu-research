# EVSU Research Monitoring & Evaluation Information Management System (RMEIMS)

A full-stack Research Monitoring and Evaluation Information Management System for Eastern Visayas State University.

> **Status:** Working development system with a live database.
> A comprehensive system-wide audit (Audit I) was carried out on **2026-08-20**; all 23 fixable
> findings were remediated.
> A second independent audit (Audit II) was carried out on **2026-08-25** as a Senior Full-Stack /
> Security / DB review of the post-remediation codebase.
> See [System Audit II — 2026-08-25](#system-audit-ii--2026-08-25) for new findings and their status.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router v6, Axios, Chart.js + react-chartjs-2, html2pdf.js, FontAwesome |
| **Backend** | Node.js, Express 4, mysql2 (promise pool), Socket.IO 4 |
| **Database** | MySQL 8 (InnoDB, utf8mb4) via XAMPP in dev |
| **Auth & Security** | JWT (httpOnly cookie or Bearer), bcrypt (cost 12), helmet, express-rate-limit, express-validator, xss |
| **CAPTCHA** | Cloudflare Turnstile (opt-in via `TURNSTILE_ENABLED`) |
| **Jobs** | node-cron (daily deadline / stall reminders) |
| **Reporting** | ExcelJS (.xlsx export) |
| **Email** | Nodemailer (SMTP, opt-in via `EMAIL_ENABLED`) |
| **Logging** | Winston (console in dev, rotating files in prod) |
| **Testing** | Jest + Supertest (server), Vitest + Testing Library (client) |
| **Dev** | nodemon, Vite dev server, concurrently |

---

## Project Structure

```
RMEIMS/
├── client/                       # React SPA — Vite dev server on :5173
│   ├── src/
│   │   ├── api/axios.js          # Axios instance, 401 -> /login interceptor
│   │   ├── components/
│   │   │   ├── chat/             # ChatConversationList, ChatInfoPanel, NewChatModal
│   │   │   ├── dashboard/        # StatCard, StatusChart, TrendChart
│   │   │   ├── faculty/          # FacultyCard, FacultyForm
│   │   │   ├── layout/           # AppLayout, Sidebar, Topbar
│   │   │   ├── proposals/        # StageStepper, ProposalCard
│   │   │   ├── publications/     # PublicationCard, PublicationForm
│   │   │   ├── reviews/          # ReviewCard, ScoreSheet
│   │   │   └── ui/               # Modal, Toast, ChatWidget, AuthorPanel, CategorySelector,
│   │   │                         #   StatusBadge, Pagination, Skeleton, ErrorBoundary,
│   │   │                         #   ConfirmDialog, TurnstileWidget, FlashMessage, ...
│   │   ├── contexts/             # AuthContext, SocketContext
│   │   ├── hooks/                # useFetch, useDashboardStats, useDashboardAnalytics,
│   │   │                         #   usePermissions, useFormOptions, useOpenCalls
│   │   ├── pages/                # 26 route pages, route-level code split via React.lazy
│   │   ├── styles/               # tokens, base, layout, components, responsive, animations
│   │   └── utils/                # constants.js (status/stage/role/permission maps)
│   └── vite.config.js            # proxies /api, /uploads, /socket.io -> :3001
├── server/                       # Express API on :3001
│   ├── config/db.js              # mysql2 pool (limit 10, keep-alive, +08:00, idleTimeout 60s)
│   ├── constants/                # roles.js, workflow.js (state machine, SDGs, campuses, ranks)
│   ├── middleware/               # auth, roles, auditLog, rateLimiter, sanitize, upload,
│   │                             #   socketAuth, errorHandler, fileAccess, turnstile
│   ├── migrations/               # 000 baseline + 001-050 + migrate.js runner
│   ├── routes/                   # 27 routers (see API Surface below)
│   ├── scripts/                  # create-admin.js, fix-mysql-permissions.sql, rehash-passwords.js
│   ├── services/                 # emailService, notificationService, reminderService,
│   │                             #   socketHandlers
│   ├── tests/                    # 15 suites
│   ├── utils/                    # logger, parseId, response, scope, password,
│   │                             #   callWindow, referenceCode, reviewPanel
│   └── index.js                  # app wiring, helmet/CORS, /uploads gate, Socket.IO
├── desktop/                      # Electron desktop packaging (self-contained)
├── docs/review-rubric-spec.md    # Spec: reviewer assignment + scored rubric
├── scripts/                      # fix-mysql-permissions.sql, rehash-passwords.js
├── docker-compose.yml            # db + migrate + server + client
└── .github/workflows/ci.yml      # server tests+coverage, client tests+coverage+build
```

---

## Setup

### Prerequisites
- XAMPP (MySQL 8) or a standalone MySQL 8 server
- Node.js 18+

### 1. Database

Create an empty database; the migration runner builds the rest.

```sql
CREATE DATABASE EVSU_RMEIMS_DB CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
source scripts/fix-mysql-permissions.sql;   -- only if root lacks grants
```

`000_baseline_schema.js` creates the full schema (32+ tables plus reference data for departments,
research categories, system settings and the presenter roster) and marks migrations 001-033 as
already applied, since their changes are folded into the baseline. On a database that already has a
schema it detects this and does nothing, so it is safe to run against existing environments.

### 2. Server

```bash
cd server
npm install
cp .env.example .env      # set DB credentials and a real JWT_SECRET
npm run db:migrate        # creates the schema on a fresh DB, or applies what's pending
npm run db:migrate:status # lists applied vs pending
npm run dev               # http://localhost:3001
```

| Variable | Default | Notes |
|---|---|---|
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | `127.0.0.1` / `root` / *(empty)* / `EVSU_RMEIMS_DB` | XAMPP defaults |
| `JWT_SECRET` | `CHANGE_ME_...` | **Generate before use:** `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime. Revocation is immediate regardless — see **A-3** |
| `NODE_ENV` | `development` | `production` enables the strict CSP and Winston file transports |
| `TRUST_PROXY` | *(unset)* | Set only behind a reverse proxy; otherwise `X-Forwarded-For` can forge the rate-limit / audit IP |
| `CLIENT_URL` / `APP_URL` | `http://localhost:5173` | CORS origin and password-reset link base |
| `RATE_LIMIT_MAX` | `100` | Per IP per 15 min across `/api` |
| `RATE_LIMIT_WINDOW` | `15` | Window in minutes, shared by all three limiters |
| `EMAIL_ENABLED` | `false` | `true` + SMTP fields to send mail |
| `TURNSTILE_ENABLED` | `false` | `true` + site/secret keys to require Cloudflare challenge on login |
| `UPLOAD_PATH` | `uploads` | Relative to `server/` or absolute path for desktop builds |
| `SERVE_CLIENT` | *(unset)* | `true` to serve the built React SPA from the same Express process (desktop mode) |
| `REMINDER_CRON` | `0 7 * * *` | Daily reminder job schedule |

### 3. First administrator

A freshly provisioned database has reference data but no accounts. Create the first admin, then make
the rest from User Management:

```bash
cd server
node scripts/create-admin.js admin@evsu.edu.ph 'Your-Strong-Pass1' Jane Cruz
```

### 4. Client

```bash
cd client
npm install
npm run dev               # http://localhost:5173
```

Vite proxies `/api`, `/uploads` and `/socket.io` to `http://localhost:3001`.

### 5. Monorepo shortcuts

```bash
npm run install:all       # installs server + client
npm run dev               # concurrently runs both dev servers
npm run build             # client production build
```

### Legacy password rehash

`node scripts/rehash-passwords.js` converts PHP `$2y$` bcrypt hashes to `$2b$`.
**Not needed on the current database** — all password hashes are already `$2b$`.

---

## Accounts

The seed-account table in earlier revisions of this README was stale — none of those addresses exist
any more. Accounts were migrated to named staff in migrations 022-025. Current non-faculty accounts:

| Role | Email | Active |
|---|---|---|
| Admin | `jastenkenneth.trecene@evsu.edu.ph` | yes |
| Research Coordinator | `james.pedrera@evsu.edu.ph` | yes |
| Research Coordinator | `jeffrey.negros@evsu.edu.ph` | yes |
| Director | `roseanna.refuerzo@evsu.edu.ph` | yes |

Plus **47 faculty accounts** (46 active). There are **no `staff` accounts**, though `staff` is a
supported role with reports access. The admin account has `position = NULL`, so the Head / RMEO
distinction is currently unused.

> Accounts lock for 15 minutes after 5 failed logins within 15 minutes (per email address), on top of
> a 5-attempt-per-15-minutes-per-IP limiter on `/api/auth/login`.

---

## Roles & Permissions

| Role | Intended responsibility |
|---|---|
| **Faculty** | Submit proposals and complete papers, maintain own profile and publications, log progress, record expenditures and dissemination, submit ethics protocols. May be flagged `is_mentor`. |
| **Research Coordinator** | Review and decide submissions, drive workflow stages, allocate budget lines, approve expenditures, record ethics decisions, run reports. |
| **Admin** (`position`: `head` / `rmeo`) | Everything a coordinator can do, plus user management, faculty records and research categories. Head and RMEO are titles on one permission level, not separate tiers. |
| **Staff** | Administrative support — **read-only** access to proposals, faculty directory and reports. |
| **Director** | Executive oversight — **read-only** dashboard, reports and proposal status; receives new-submission notifications. |

> The read-only intent for Staff and Director **is** enforced by the API. Writes are gated by
> `requireRole` on every mutating route, and record-level ownership goes through
> `utils/scope.js` (`isManager` / `isScoped`), which fails closed. The Progress, Outcomes, Budget
> and Ethics pages hide their write controls from those roles to match. This was findings **A-4**
> and **A-5**; see the audit section.

---

## Pages & Routes (client)

| Path | Page | Client role guard |
|---|---|---|
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth screens | public |
| `/dashboard` (and `/`) | Dashboard — counts, status chart, 12-month trend, recent proposals | any |
| `/research` | Proposal list — stage/status chips, search, department filter, pagination | any |
| `/research/call` | Call for Proposals / Complete Papers, per cycle year + quarter | any |
| `/research/create` | Submission form (R&D Proposal *or* In-House Review) | faculty |
| `/research/:id` | Proposal detail — stepper, documents, authors, reviews, decisions | any (server scopes) |
| `/research/:id/edit` | Proposal edit | faculty, admin, coordinator |
| `/research/files/:type` | Submitted file browser | admin, coordinator, faculty |
| `/faculty` | Faculty directory | admin |
| `/faculty/create` | Create faculty member | admin, coordinator |
| `/faculty/:id` | Faculty profile | any |
| `/reviews` | Review queue (submitted + under review); panel management + scoring | admin, coordinator |
| `/progress` | Progress updates | any; writes: faculty, admin, coordinator |
| `/outcomes` | Indicators, readings and milestones | any; writes: faculty, admin, coordinator |
| `/budget` | Budget lines, expenditures, utilisation | any; allocations: admin, coordinator |
| `/ethics` | Ethics protocol queue and decisions | any; decisions: admin, coordinator |
| `/policies` | Policy register (policy, guideline, memorandum, circular, manual) | any; write: admin/coordinator |
| `/tech-transfer` | IP disclosure, filing, licensing pipeline | any; write: faculty/admin/coordinator |
| `/publications` | Publication register (WoS / Scopus / ACI / non-indexed) | any |
| `/reports` | Analytics + Excel export | admin, coordinator, staff, director |
| `/categories` | Research category management | admin |
| `/form-options` | Form dropdown option management | admin |
| `/users` | User management | admin |
| `/audit` | Audit log viewer — filterable, with before/after values | admin |
| `/monitoring` | Institution-wide submission monitoring (stage, score, stall) | admin |
| `/notifications` | Notification inbox | any |
| `/chat` | Full-page messaging | any |
| `/settings` | Profile, photo, password, notification preferences | any |
| `/403` | Forbidden | any |
| `*` | redirects to `/` | — |

---

## API Surface (server)

All routers mount under `/api`. Every router except the public auth endpoints requires a valid JWT.

| Router | Notable Endpoints | Access |
|---|---|---|
| `auth` | `POST /login`, `POST /logout`, `GET /me`, `POST /register`, `GET /departments`, `GET /captcha-config`, `POST /forgot-password`, `POST /reset-password` | public (rate-limited) |
| `dashboard` | `GET /stats`, `GET /recent-activity`, `GET /submission-funnel`, `GET /sdg-distribution` | any (faculty-scoped) |
| `proposals` | `GET /`, `GET /meta/presenters`, `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id/submit`, `PATCH /:id/status`, `DELETE /:id` | read any (scoped); write faculty/admin/coordinator; status + delete admin/coordinator |
| `call-schedules` | `GET /`, `GET /open`, `POST /`, `PUT /:id`, `DELETE /:id`, `PATCH /:id/publish` | read any; write admin/coordinator |
| `reviews` | `GET /`, `GET /eligible-reviewers`, `GET /:proposalId/panel`, `GET /:proposalId/my-assignment`, `POST /:proposalId/assignments`, `DELETE /assignments/:id`, `PATCH /assignments/:id/decline`, `POST /:proposalId/score`, `GET /:proposalId/scores`, `PATCH /:proposalId/decision`, `PATCH /:proposalId/mark` | chair: admin/coordinator; score: assigned reviewer |
| `rubrics` | `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `POST /:id/clone`, `POST /:id/activate`, `POST /:id/deactivate` | read any (auth); write admin |
| `progress` | `GET /`, `POST /` | read any (scoped); write faculty/admin/coordinator |
| `outcomes` | indicators CRUD + readings + milestones CRUD | read any (scoped); write faculty/admin/coordinator |
| `budget` | lines CRUD, expenditures CRUD, `PATCH /expenditures/:id/approve`, `GET /summary` | mixed |
| `ethics` | `GET /`, `GET /:proposalId`, `POST /:proposalId/submit`, `PATCH /:proposalId/decision` | mixed |
| `dissemination` | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` (+ document uploads) | read any (scoped); write faculty/admin/coordinator |
| `publications` | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` | faculty create; owner/manager edit |
| `policies` | `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` | read any (auth, drafts: manager only); write admin/coordinator |
| `tech-transfers` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` | read any (scoped); write faculty/admin/coordinator |
| `commercialization` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` | read any (scoped); write faculty/admin/coordinator |
| `authors` | list / add / patch / reorder / delete submission authors | owner or manager |
| `faculty` | `GET /`, `GET /meta/departments`, `GET /:id`, `POST /`, `PATCH /:id` | read any (auth); write admin |
| `users` | `GET /`, `POST /`, `PATCH /:id`, `PATCH /:id/toggle`, `DELETE /:id` | admin |
| `categories` | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, `GET`/`PUT /proposal/:proposalId` | read any; write admin |
| `form-options` | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` | read any (auth); write admin |
| `chat` | conversations, messages, attachments, read receipts, participants, user picker | participants only |
| `notifications` | `GET /`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id` | own only |
| `settings` | `GET /`, `PATCH /profile`, `POST /photo`, `PATCH /password`, `PATCH /notifications` | own only |
| `monitoring` | `GET /`, `GET /summary` | admin only |
| `reports` | `stats`, `by-department`, `by-status`, `monthly-trend`, `budget-distribution`, `by-year`, `turnaround`, `reviewer-load`, `export-excel` | admin, coordinator, staff, director |
| `reminders` | `POST /run` (manual trigger for the cron job) | admin |
| `audit` | `GET /` — paginated, filterable audit trail | admin |
| — | `GET /api/health` | public |

### Request pipeline

```
helmet (CSP in prod only) -> CORS(credentials) -> json/urlencoded (10 MB) -> cookieParser
  -> requestLogger (Winston) -> sanitizeInput (xss, skips *password* keys)
  -> /api rate limiter (100 / 15 min / IP)
  -> /uploads/* JWT gate + ".." traversal check -> fileAccess (per-file authorization) -> express.static
  -> routers -> 404 -> errorHandler (message hidden in production)
```

Multipart bodies bypass `sanitizeInput`; `proposals.js` and `chat.js` re-apply `xss()` on their own
text fields. Uploads are stored under UUID filenames and validated by **magic bytes**, not just the
declared MIME type (`middleware/upload.js`).

### Real-time (Socket.IO)

JWT-authenticated at handshake (`middleware/socketAuth.js`, cookie or `auth.token`). Each socket
joins `user_<id>`; admins, coordinators and directors also join `role:monitors` for dashboard refresh
signals. Events: `join_conversation`, `leave_conversation`, `send_message` (<=4000 chars,
xss-sanitized, participation-checked), `typing` / `stop_typing`, `mark_read`, `online_users`,
`new_message`, `notification`, `proposal_updated`.

> **Note (B-1):** `socketAuth.js` verifies the JWT signature only — it does **not** re-read the
> database to check `is_active`, `deleted_at` or `token_version`. A deactivated user's WebSocket
> connection stays open until the client disconnects. See Audit II finding B-1.

---

## Submission Workflow

Two tracks share one table and diverge at exactly one stage (`server/constants/workflow.js`,
mirrored in `client/src/utils/constants.js`):

```
                           +--> research_hearing --+   (submission_type = proposal)
draft --> submitted -------|                       |--> approved --> ongoing --> completed
   ^          |            +--> in_house_review ---+        |
   |          |                                             +--> completed
   |          +--> revision --+
   +-------------------------+   submitted / hearing / review --> rejected
```

Every transition is validated server-side against the `TRANSITIONS` table **and** the submission
type, so a proposal can never be routed into In-House Review or vice versa. Each stage maps to
exactly one legacy `status` value (`STAGE_STATUS`) so existing reports and dashboard queries keep
working. `CHECK` constraints on `research_proposals.status` and `.stage` back this at the database
level.

**Submit gate** (`findMissingForSubmission`, runs inside the caller's transaction): profile
completeness, cycle year + quarter, title, a lead author, a document of the matching type — plus, for
proposals only, presenter name / campus / college and an endorsement PDF. A failed check rolls the
whole submission back and returns `422` with a `missing[]` array the form renders inline.

---

## Database

35+ InnoDB tables, 50 applied migrations, foreign keys throughout with deliberate delete rules
(`CASCADE` for owned children, `SET NULL` for optional references, `RESTRICT` on
`faculty.department_id` and `proposal_expenditures.recorded_by`). `audit_log` carries no FKs by
design so it survives user deletion, and migration 019 makes it append-only.

- **Core:** `users`, `faculty`, `departments`, `research_proposals`, `proposal_documents`,
  `submission_authors`, `proposal_sdgs`, `proposal_dost_entries`, `presenter_names`, `reviews`,
  `progress_updates`, `publications`, `research_categories`, `proposal_categories`
- **Monitoring (027-031):** `proposal_indicators`, `indicator_readings`, `proposal_milestones`,
  `proposal_budget_lines`, `proposal_expenditures`, `proposal_ethics_reviews`,
  `dissemination_records`, `reminder_log`
- **Review instrument (042):** `review_rubrics`, `review_criteria`, `review_assignments`,
  `review_scores`
- **Platform:** `notifications`, `user_notification_prefs`, `conversations`,
  `conversation_participants`, `messages`, `message_attachments`, `audit_log`, `login_attempts`,
  `password_reset_tokens`, `system_settings`, `_migrations`
- **Supplementary:** `policies`, `tech_transfers`, `commercialization_records`,
  `presentation_documents`, `call_schedules`, `form_options`

**Dead tables:** `chat_messages` and `co_investigators` (0 rows, no code references) are superseded by
`messages` and `submission_authors`. `messages` and `conversation_participants` each carry duplicate
foreign keys from migration 007 (see B-6).

---

## Testing

```bash
cd server && npm test              # Jest, 15 suites
cd server && npm run test:coverage
cd client && npm test              # Vitest, 2 suites (6 tests)
cd client && npm run build         # production build check
```

Server suites: `auth.integration`, `auth.middleware`, `callDeadlineReminders`,
`callSchedules.integration`, `callWindow`, `categories.integration`, `emailService`,
`notificationService`, `proposals.integration`, `reviewPanel`, `reviews.integration`, `scope`,
`security`, `socketHandlers`, `workflow`.

Server statement coverage is **~13.68 %** — security-critical middleware and utilities are well
covered, but `chat.js`, `reports.js`, `users.js`, `settings.js`, `faculty.js`, `ethics.js`,
`budget.js`, `outcomes.js`, and `reminderService.js` remain at 0 %. See **A-17**.

---

# System Audit II — 2026-08-25

**Scope:** Senior Full-Stack, UI/UX, Security, and Database Architect review of the entire
post-remediation codebase — every page, module, component, API endpoint, database interaction,
and user workflow. No assumptions about correctness.

**Method:** Line-by-line inspection of all 27 server routes, all middleware, all services, all
utilities, all client pages, components, contexts, hooks, and the database migration history.

**Result:** 7 new findings (B-1 through B-7). No critical issues introduced since Audit I.
2 confirmed holds from Audit I remain open (A-17, A-24).

---

## B-1 · Socket.IO auth does not re-validate the live account (Medium)

**What was found:** `middleware/socketAuth.js` verifies the JWT signature and attaches `socket.user`
from the token payload. It does **not** check `is_active`, `deleted_at`, or `token_version` against
the database. An account deactivated mid-session keeps its WebSocket connection alive until the
client disconnects — it can continue to receive notifications and send messages in any conversation
it was already in.

**Contrast:** The REST auth middleware (`middleware/auth.js`) re-reads the user row (15 s cache,
eagerly invalidated on deactivation/deletion/role-change) on every request. The session-revocation
fixes from A-3 work correctly for REST but not for WebSocket.

**Impact:** Low in practice (bounded by JWT expiry), but inconsistent with the documented design
intent.

**Recommendation:** On socket connect, call `loadUser(decoded.id)` and fail the handshake if the
account is inactive or `token_version` does not match. A 15 s in-memory cache is acceptable here
exactly as it is for REST.

**Status:** Open.

---

## B-2 · SDG targets/indicators are only populated for SDG 1 (Low)

**What was found:** `client/src/utils/constants.js` (`SDG_LIST`) contains full targets and indicators
for SDG 1 (No Poverty) only. SDGs 2-17 all have `targets: []`. The drill-down UI in the proposal
form silently offers no choices for any goal other than SDG 1, leaving those 16 fields effectively
unusable.

**Impact:** Faculty selecting SDG 2-17 cannot fill in target or indicator. The server-side
`setSdgs()` helper accepts arbitrary codes — the gap is purely a missing client constant.

**Recommendation:** Populate `targets` and `indicators` for all 17 SDGs from the public UN SDG
metadata.

**Status:** Open.

---

## B-3 · Publications create gate excludes managers (Medium)

**What was found:** `routes/publications.js`:
```js
router.post('/', requireRole('faculty'), ...)
```
Coordinators and administrators cannot create a publication record, even on behalf of a faculty
member. The `PATCH /:id` and `DELETE /:id` endpoints do allow managers.

**Recommendation:** Extend the create guard to `requireRole('faculty', 'admin', 'coordinator')` —
consistent with proposals, outcomes, budget, dissemination, and tech-transfer.

**Status:** Open.

---

## B-4 · `position` field (head/rmeo) is vestigial (Low)

**What was found:** The `users` table carries a `position` column. There is no UI to set it for
existing accounts. The distinction is documented as "currently unused" — the two values share
identical permissions. `ADMIN_POSITIONS` in `server/constants/roles.js` is not enforced anywhere.

**Impact:** No security risk; design debt. Causes confusion for future administrators.

**Recommendation:** Implement the Head/RMEO permission tier or drop the column.

**Status:** Open (design debt).

---

## B-5 · Email CTA links use the wrong route (Medium — confirmed bug)

**What was found:** `services/emailService.js` in both `proposalStatusChanged` and
`newProposalSubmitted`:
```js
ctaUrl: `${appUrl}/proposals/${proposalId}`,
```
The client routes proposals at `/research/:id`, not `/proposals/:id`. The CTA button in every
status-change email delivers a broken link — the catch-all redirects to the dashboard.

**Contrast:** `notificationService.js` correctly uses `/research/${proposalId}`.

**Impact:** Every proposal status-change email and new-submission notification email has a broken
"View Proposal" button. Fix: replace `/proposals/` with `/research/` in `emailService.js`.

**Status:** Open — confirmed bug requiring a one-line fix.

---

## B-6 · Duplicate foreign keys still present in schema (Low)

**What was found:** As noted in A-22 remediation, migration 007 introduced duplicate FK constraints
on `messages` and `conversation_participants`. No migration has been written to remove them. Not
harmful at runtime but represents schema noise.

**Recommendation:** Add migration 051 to drop the redundant FK names.

**Status:** Open (low priority).

---

## B-7 · `onlineUsers` Map is process-local (Low — architectural note)

**What was found:** `services/socketHandlers.js` maintains `onlineUsers` as an in-process `Map`.
Correct for a single-process deployment; would break under horizontal scaling.

**Impact:** None in the current XAMPP/desktop deployment.

**Recommendation:** Document this constraint. If scaling is required, use a Redis Socket.IO adapter.

**Status:** Open (no action required now).

---

## What holds up (confirmed clean in Audit II)

The following were inspected in detail and found correct:

- **SQL injection:** All 27 route files use parameterised queries exclusively. Dynamically
  constructed WHERE clauses build conditions from server-side literals or whitelist-validated values
  only.
- **REST auth & session revocation:** `verifyToken` re-reads the user row (15 s cache, eagerly
  invalidated), checks `is_active`, `deleted_at`, and `token_version`. Works correctly.
- **Authorization (role guards):** Every mutating route in all 27 routers carries an explicit
  `requireRole` guard. Scope utilities (`isScoped`, `scopedInstructorId`, `isManager`) used
  consistently across all scoped modules.
- **File upload security:** magic-byte validation, UUID filenames, MIME allow-list, 10 MB
  (proposals) / 20 MB (chat), cleanup of rejected files via `discardUploads` on every path.
- **File access authorization:** `middleware/fileAccess.js` resolves every `/uploads/*` path to its
  owning DB row; unrecognised paths refused 403; `..` traversal blocked.
- **Password policy:** `utils/password.js` one policy (8+ chars, upper, lower, digit) at all five
  call sites.
- **Audit log integrity:** append-only at DB level (migration 019); credentials redacted by
  key-name matching; middleware hooks on `res.finish`, logs 2xx/3xx only.
- **XSS:** `sanitizeInput` covers all REST bodies/queries/params; Socket.IO messages sanitized
  inline; multipart handlers re-sanitize their own text fields.
- **Rate limiting:** three tiers (API: 100/15 min, auth: 5/15 min, strict: 10/15 min); configurable
  window; `skipSuccessfulRequests` on auth limiter.
- **Account lockout:** 5 failures per email per 15 minutes.
- **Password reset:** SHA-256-hashed single-use tokens, 1-hour expiry, prior tokens invalidated,
  constant response, sessions revoked after reset.
- **Workflow integrity:** `canTransition()` validates directed graph and submission type; `CHECK`
  constraints at DB level; best-covered unit suite in the project.
- **Transaction discipline:** proposal create/submit, review decisions, author reorder, chat
  conversation creation all use explicit transactions with rollback.
- **CORS & cookies:** `httpOnly`, `secure` in prod, `sameSite: lax`; single configurable CORS
  origin.
- **Helmet CSP:** strict in prod only; `crossOriginEmbedderPolicy` off for document preview.
- **Excel formula injection:** `safeCell()` prefixes dangerous-leading characters in all exports.
- **Notification preference gating:** category column is whitelist-validated before insert.
- **Reference codes:** `ensureReferenceCode` generates unique `YYYY-QX-NNNN` codes idempotently
  inside the submit transaction.

---

## Still open (combined, as of 2026-08-25)

| ID | Severity | Description |
|---|---|---|
| **A-17** | Medium | Test coverage for `chat.js`, `reports.js`, `users.js`, `settings.js`, `faculty.js`, `ethics.js`, `budget.js`, `outcomes.js`, `reminderService.js` remains 0 %. |
| **A-24** | Low | Full WCAG accessibility audit (contrast, focus order, form labelling, screen-reader pass) not yet done. |
| **Rubric spec** | Low | Back-end review instrument is implemented; admin panel-seating UI and faculty score-sheet view need end-to-end verification against `docs/review-rubric-spec.md`. |
| **Docker** | Low | `docker-compose.yml` corrected in A-15 but not smoke-tested on a clean host. |
| **B-1** | Medium | `socketAuth.js` does not re-validate the live account; deactivated users keep WebSocket connections alive. |
| **B-2** | Low | SDG targets/indicators only populated for SDG 1; goals 2-17 offer no drill-down choices. |
| **B-3** | Medium | `POST /api/publications` restricted to `faculty` only — coordinators and admins cannot create on behalf of researchers. |
| **B-4** | Low | `position` field (head/rmeo) has no UI and is not enforced; vestigial feature. |
| **B-5** | Medium | Email CTAs link to `/proposals/:id` (non-existent) instead of `/research/:id`. Every status-change email delivers a broken button. |
| **B-6** | Low | Duplicate FK constraints on `messages` and `conversation_participants` still in schema. |
| **B-7** | Low | `onlineUsers` Map is process-local; would break under horizontal scaling. |

---

# System Audit I — 2026-08-20

Full review of every router, middleware, service, migration, page, component, hook and the live
database, followed by remediation. Each finding records what was wrong and what was done about it.

**Status: 26 original findings — 23 fixed, 2 corrected as inaccurate, 1 partially addressed (A-17).**
Two further defects surfaced while verifying the fixes and are recorded as A-27 and A-28.

## Critical — fixed

**A-1 · Changing a user's role permanently destroyed all their research data.**
`routes/users.js` ran `DELETE FROM faculty WHERE user_id = ?` whenever an admin moved a user to a
non-faculty role. Twelve tables cascade off `faculty` — `research_proposals`, `publications`,
`proposal_documents`, `submission_authors`, `proposal_sdgs`, `proposal_dost_entries`,
`progress_updates`, `proposal_indicators`, `proposal_milestones`, `proposal_budget_lines`,
`proposal_expenditures`, `proposal_ethics_reviews` and `dissemination_records` — so promoting one
researcher to coordinator silently destroyed their entire history, uploaded files included.
**Fixed:** the `faculty` row is retained. It is the anchor for a researcher's work; role is read from
`users.role`, never from the presence of that row.

**A-2 · A fresh environment could not be provisioned from this repository.**
Migrations began at `001_add_indexes.sql`, which indexes tables nothing creates, so
`npm run db:migrate` on an empty database failed on its first statement. Every environment depended
on an out-of-band SQL dump.
**Fixed:** `migrations/baseline_schema.sql` (32 tables plus reference data) driven by
`000_baseline_schema.js`, which creates the schema only when it is absent and marks 001-033 applied
so they are not replayed on top. `migrate.js` re-reads the applied set between files to honour that.
`server/scripts/create-admin.js` bootstraps the first account. Verified by provisioning a scratch
database from empty: 33 tables, 42 foreign keys, admin created, password policy enforced.

## High — fixed

**A-3 · Revoked access persisted for up to 7 days.**
`verifyToken` checked only the JWT signature; `role`, `is_active` and `deleted_at` were frozen into a
7-day token, so deactivating, deleting, demoting or password-resetting an account left every open
session fully valid.
**Fixed:** `users.token_version` (migration 034) is embedded in each token as `tv`. `verifyToken`
re-reads the account (15-second cache, eagerly invalidated) and rejects the request if the account is
inactive, deleted, or carries a stale version; `role` and `position` now come from the database
rather than the token, so a demotion applies on the next request. `revokeSessions()` fires on
deactivate, soft-delete, role change, email change, admin password reset and self-service password
change — the last re-issues a cookie for the current tab so the user is not logged out of the session
they are actively using. Verified end-to-end against the live database.

**A-4 · `PUT /api/proposals/:id` had no role guard.**
Ownership and status checks ran only for `role === 'faculty'`, so Staff and Director — both
documented read-only — could rewrite any proposal at any stage, including `completed`.
**Fixed:** `requireRole('faculty', 'admin', 'coordinator')`, covered by integration tests.

**A-5 · The read-only roles could write across four modules.**
`assertOwnsProposal()` opened with `if (req.user.role !== 'faculty') return true;`, which waved Staff
and Director straight through. Combined with routers that only called `verifyToken`, they could
create, edit and delete indicators, readings, milestones, expenditures and dissemination records, and
post progress updates.
**Fixed:** the helper now tests `isManager()` (admin/coordinator only), and 15 mutating routes across
`outcomes`, `budget`, `dissemination`, `progress` and `ethics` carry an explicit writer allow-list.
The Progress and Outcomes pages hide their write controls from non-writers to match.

**A-6 · Every notification link was dead.**
The server stored `link: '/proposals/<id>'`; the client routes proposals at `/research/:id`, so the
path would have fallen through to the dashboard — and it never got that far, because
`Notifications.jsx` rendered title, message and time but never read `n.link` at all.
**Fixed:** all 10 link sites emit `/research/<id>`, and a notification carrying a link is now a real
button that marks itself read and navigates.
> Note: B-5 reveals that `emailService.js` was not caught by this fix and still uses the old path.

**A-7 · A faculty user without a `faculty` row saw everything.**
Seven list endpoints scoped with `role === 'faculty' && instructor_id`. A null `instructor_id` made
that condition false, dropped the ownership filter entirely, and returned every record in the system.
**Fixed:** `utils/scope.js` centralises the rule and fails closed — `scopedInstructorId()` returns
`-1`, an id no row can have, rather than dropping the filter. Applied across proposals, dashboard,
progress, publications, outcomes, budget and dissemination, with unit and integration tests.

## Medium — fixed

**A-8 · Presence tracking never registered a socket.** `setOnline` created the user's socket `Set` but
never added the socket to it, so the first tab to close found `size === 0` and marked the user
offline everywhere. **Fixed:** the socket id is recorded; multi-tab presence is covered by tests.

**A-9 · Your own messages counted as unread.** The `unread_count` subquery lacked
`AND m.sender_id <> ?`. **Fixed.**

**A-10 · The submission form silently discarded half of what it collected.** The SDG
goal/target/indicator drill-down, Research Cluster, Priority Agenda, Socioeconomic Objective and the
On-going/Published questions were rendered as required-looking radio groups, held in React state and
never appended to the FormData — three of them had no column to land in either. The `proposal_sdgs`
table and the `setSdgs()` backend helper existed and were unreachable.
**Fixed:** migrations 035 and 036 add `research_cluster`, `priority_agenda`,
`socioeconomic_objective`, `is_ongoing_study`, `is_published_study` and SDG `target_code` /
`indicator_code`. Create and edit both submit and reload every one of them, `setSdgs()` accepts the
drill-down, and the detail endpoint returns `sdg_details`.

**A-11 · Create and edit disagreed about required fields.** `POST` stored `abstract`, `objectives` and
`methodology` as `''` because the form no longer asks for them; `PUT` rejected all three as required,
so every proposal created in the current form failed its first edit. **Fixed:** `PUT` requires only a
title, matching create; the three `required` attributes are off the edit form. Covered by tests.

**A-12 · The Excel export was formula-injectable.** Titles, names, departments and funding sources
were written unescaped, so a value starting `=`, `+`, `-` or `@` executed when the report was opened.
**Fixed:** `safeCell()` prefixes an apostrophe on those, with tests.

**A-13 · `/uploads/*` was authenticated but not authorized.** The gate checked that *a* valid JWT was
present and nothing more, so any logged-in account could fetch any proposal document or chat
attachment; only UUID entropy stood in the way. **Fixed:** `middleware/fileAccess.js` resolves the
path back to the owning row and applies the same rules as the owning API — proposal documents to the
owner, listed authors and oversight roles; chat attachments to conversation participants; anything
unrecognised refused. Verified end-to-end: owner 200, unrelated faculty 403, coordinator 200,
unauthenticated 401.

**A-14 · Chat group escalation.** Adding participants required admin or coordinator but not
membership, so either role could add themselves to any proposal group chat and read its history.
**Fixed:** the caller must be a participant.

**A-15 · The Docker stack could not start.** It set `DB_PASS` while the app reads `DB_PASSWORD`, so the
API connected with an empty password and exited; it also hardcoded a JWT secret in a committed file,
never set `NODE_ENV=production` (leaving the strict CSP and file logging off), and ran no migrations.
**Fixed:** correct variable names, `JWT_SECRET` required with no fallback, `NODE_ENV=production`,
`TRUST_PROXY=1`, and a `migrate` service the API waits on via `service_completed_successfully`.

**A-16 · The audit trail was partial, and nothing could read it.** Review decisions, author changes,
faculty records, password changes and all of `auth` wrote nothing; the ethics submit route set
`res.locals` values with no `auditLog` middleware to consume them; `services/auditService.js` was
referenced by nothing; and no endpoint or screen read `audit_log` at all.
**Fixed:** audit middleware added to reviews (decisions and review start), authors, faculty, the
settings password change and ethics submission; the dead service deleted; `GET /api/audit` plus an
admin **Audit Log** page added, with entity/action/date filters and before/after values.
**Also fixed here:** `auditLog` falls back to `req.body` when a route sets no explicit values, so
auditing any credential-accepting route would have written plaintext passwords into an append-only
table. Values are now recursively redacted on `password`, `token`, `secret`, `authorization` and
`cookie` key names, with tests.

## Low — fixed

**A-18 · Proposal category replacement was not atomic** despite a comment claiming it was, ids were
never validated as integers, and there was no delete endpoint. **Fixed:** a real transaction, integer
coercion, and `DELETE /api/categories/:id` that deactivates rather than hard-deletes (the join table
cascades).

**A-19 · Password policy was inconsistent** — registration and reset required complexity, while
self-service change, admin user creation and faculty creation required only length >= 8.
**Fixed:** `utils/password.js` applies one policy at all five call sites, with tests.

**A-20 · Profile updates silently no-opped** for users with no `faculty` row, returning
"Profile updated successfully." after updating zero rows. **Fixed:** returns 404 with a message that
says what to do about it.

**A-21 · Validation asymmetry.** `academic_rank` and `campus` were roster-checked in `settings.js` but
not in `faculty.js`; `department_id` was unvalidated in two routes, surfacing FK failures as 500s;
`faculty.js` hand-rolled id parsing. **Fixed:** shared roster validation, department existence checks,
and `parseId()` throughout.

**A-22 · Dead code and configuration.** **Fixed:** `services/auditService.js` deleted; `chat_messages`
and `co_investigators` dropped (migration 034); the duplicate foreign keys on `messages` and
`conversation_participants` removed (8 -> 4 at the application layer); `RATE_LIMIT_WINDOW` now
actually drives the limiter window; `migrate.js`'s docblock no longer claims a transaction it never
opened.

**A-23 · One 1.77 MB JavaScript chunk.** **Fixed:** route-level `React.lazy` behind a `Suspense`
boundary. The build now emits 34 chunks, initial JS is ~490 KB, and the 1 MB Reports chunk
(Chart.js + html2pdf) loads only when Reports is opened.

**A-25 · Progress could silently go backwards** — `progress_percent` was overwritten by whichever
update was logged last. **Fixed:** `GREATEST(COALESCE(progress_percent,0), ?)`.

**A-26 · Minor behavioural gaps.** **Fixed:** re-submission now emits the `proposal_updated` monitor
event; the chat user picker excludes soft-deleted users; notifications are paginated; direct-chat
targets are validated as real active users; `timeAgo()` says "1 hour ago".

## Corrections to the original audit

Two claims from the first pass did not survive verification. Recording them rather than quietly
dropping them:

**A-24 was substantially overstated.** The original text claimed "7 `<img>` elements without `alt`"
and icon-only buttons "throughout Notifications, ProposalList, UserManagement and PublicationList".
Both came from greps that mis-parsed multi-line JSX. Parsing the JSX properly: **0 of 16 `<img>` tags
lack `alt`**, and only **3 buttons** were genuinely icon-only without an `aria-label` — all three in
the chat components, and all three already carried a `title`, which assistive technology uses as the
accessible name. The real gaps were narrower: no skip link, no `aria-pressed` on filter chips, no
`main` landmark.
**Fixed anyway:** a skip-to-content link with an `.sr-only` utility, a `<main id="main-content">`
landmark, `aria-label` on the three chat buttons and the notification row actions, and `aria-pressed`
on both filter-chip rows. A full audit against WCAG — contrast, focus order, form labelling — has
**not** been done and remains open.

**A-17 is only partially addressed.** Server coverage went from **5.21 % to 13.68 %** — real progress
on the parts that matter most (`middleware/auth.js` 89 %, `auditLog.js` 94 %, `utils/scope.js` 100 %,
`utils/password.js` 92 %, `rateLimiter.js` 100 %, `proposals.js` 0 -> 27 %), with the suite growing
from 24 tests in 5 files to **89+ tests in 15 files**. But `chat.js`, `reports.js`, `users.js`,
`settings.js`, `faculty.js`, `ethics.js`, `budget.js`, `outcomes.js` and `reminderService.js` remain
at 0 %. Calling A-17 fixed would be wrong: it is better, not done.

## Found while verifying the fixes

**A-27 · File downloads had never worked.** `app.get('/uploads/*', ..., express.static(root))` does not
strip the `/uploads` prefix, so static resolved `<root>/uploads/proposals/<file>` and every download
404'd — for every user, since well before this audit. It went unnoticed because the old gate rejected
most requests earlier anyway. **Fixed:** mounted with `app.use('/uploads', ...)`, and `fileAccess` reads
`req.path`. Downloads verified working for the first time.

**A-28 · `routes/outcomes.js` referenced `requireRole` without importing it.** Introduced while fixing
A-5 and caught immediately by booting the server — the unit tests never loaded that router.
**Fixed,** and every router is now smoke-loaded as part of verification.

---

## Debug

```bash
cd server && DEBUG=evsu-research:* npm run dev   # verbose server logging
```

Winston logs to the console in development; in production it also writes rotating
`server/logs/error.log` and `combined.log` (5 MB x 5).

## License

EVSU Research Portal — Internal Use Only.

> **Status:** Working development system with a live database (33 tables, 36 migrations applied, 51 users, 8 proposals).
> A full-system audit was carried out on **2026-08-20** and its findings have since been **remediated** —
> see [System Audit](#system-audit--2026-08-20) for what each finding was, how it was fixed, and what
> remains open.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router v6, Axios, Chart.js + react-chartjs-2, html2pdf.js, FontAwesome |
| **Backend** | Node.js, Express 4, mysql2 (promise pool), Socket.IO 4 |
| **Database** | MySQL 8 (InnoDB, utf8mb4) — via XAMPP in dev |
| **Auth & Security** | JWT (httpOnly cookie or Bearer), bcrypt (cost 12), helmet, express-rate-limit, express-validator, xss |
| **Jobs** | node-cron (daily deadline / stall reminders) |
| **Reporting** | ExcelJS (.xlsx export) |
| **Email** | Nodemailer (SMTP, opt-in via `EMAIL_ENABLED`) |
| **Logging** | Winston (console in dev, rotating files in prod) |
| **Testing** | Jest + Supertest (server), Vitest + Testing Library (client) |
| **Dev** | nodemon, Vite dev server, concurrently |

---

## Project Structure

```
RMEIMS/
├── client/                       # React SPA — Vite dev server on :5173
│   ├── src/
│   │   ├── api/axios.js          # Axios instance, 401 -> /login interceptor
│   │   ├── components/
│   │   │   ├── chat/             # ChatConversationList, ChatInfoPanel, NewChatModal
│   │   │   ├── layout/           # AppLayout, Sidebar, Topbar
│   │   │   ├── proposals/        # StageStepper
│   │   │   └── ui/               # Modal, Toast, ChatWidget, AuthorPanel, CategorySelector,
│   │   │                         #   StatusBadge, Pagination, Skeleton, ErrorBoundary, ...
│   │   ├── contexts/             # AuthContext, SocketContext
│   │   ├── hooks/                # useFetch, useDashboardStats, usePermissions
│   │   ├── pages/                # 25 route pages, route-level code split
│   │   ├── styles/               # tokens, base, layout, components, responsive, animations
│   │   └── utils/                # constants.js (status/stage/role/permission maps), helpers.js
│   └── vite.config.js            # proxies /api, /uploads, /socket.io -> :3001
├── server/                       # Express API on :3001
│   ├── config/db.js              # mysql2 pool (limit 10, keep-alive, +08:00)
│   ├── constants/                # roles.js, workflow.js (state machine, SDGs, campuses, ranks)
│   ├── middleware/               # auth, roles, auditLog, rateLimiter, sanitize, upload,
│   │                             #   socketAuth, errorHandler
│   ├── middleware/fileAccess.js  # per-file authorization for /uploads
│   ├── migrations/               # 000 baseline + 001–036 + migrate.js runner
│   ├── routes/                   # 20 routers (see API Surface below)
│   ├── scripts/create-admin.js   # bootstrap the first administrator
│   ├── services/                 # emailService, notificationService, reminderService,
│   │                             #   socketHandlers
│   ├── tests/                    # 10 suites, 89 tests
│   ├── utils/                    # logger, parseId, response, scope, password
│   └── index.js                  # app wiring, helmet/CORS, /uploads gate, Socket.IO
├── docs/review-rubric-spec.md    # Proposed spec: reviewer assignment + scored rubric
├── scripts/                      # fix-mysql-permissions.sql, rehash-passwords.js
├── docker-compose.yml            # db + migrate + server + client
└── .github/workflows/ci.yml      # server tests+coverage, client tests+coverage+build
```

---

## Setup

### Prerequisites
- XAMPP (MySQL 8) or a standalone MySQL 8 server
- Node.js 18+

### 1. Database

Create an empty database; the migration runner builds the rest.

```sql
CREATE DATABASE EVSU_RMEIMS_DB CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
source scripts/fix-mysql-permissions.sql;   -- only if root lacks grants
```

`000_baseline_schema.js` creates the full schema (32 tables plus reference data for departments,
research categories, system settings and the presenter roster) and marks migrations 001–033 as
already applied, since their changes are folded into the baseline. On a database that already has a
schema it detects this and does nothing, so it is safe to run against existing environments.

### 2. Server

```bash
cd server
npm install
cp .env.example .env      # set DB credentials and a real JWT_SECRET
npm run db:migrate        # creates the schema on a fresh DB, or applies what's pending
npm run db:migrate:status # lists applied vs pending
npm run dev               # http://localhost:3001
```

| Variable | Default | Notes |
|---|---|---|
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | `127.0.0.1` / `root` / *(empty)* / `EVSU_RMEIMS_DB` | XAMPP defaults |
| `JWT_SECRET` | `CHANGE_ME_…` | **Generate before use:** `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime. Revocation is immediate regardless — see **A-3** |
| `NODE_ENV` | `development` | `production` enables the strict CSP and Winston file transports |
| `TRUST_PROXY` | *(unset)* | Set only behind a reverse proxy; otherwise `X-Forwarded-For` can forge the rate-limit / audit IP |
| `CLIENT_URL` / `APP_URL` | `http://localhost:5173` | CORS origin and password-reset link base |
| `RATE_LIMIT_MAX` | `100` | Per IP per 15 min across `/api` |
| `RATE_LIMIT_WINDOW` | `15` | Window in minutes, shared by all three limiters |
| `REMINDER_CRON` | `0 7 * * *` | Daily reminder job schedule |
| `EMAIL_ENABLED` | `false` | `true` + SMTP fields to send mail |
| `UPLOAD_PATH` | `uploads` | Relative to `server/` |

### 3. First administrator

A freshly provisioned database has reference data but no accounts. Create the first admin, then make
the rest from User Management:

```bash
cd server
node scripts/create-admin.js admin@evsu.edu.ph 'Your-Strong-Pass1' Jane Cruz
```

### 4. Client

```bash
cd client
npm install
npm run dev               # http://localhost:5173
```

Vite proxies `/api`, `/uploads` and `/socket.io` to `http://localhost:3001`.

### 5. Monorepo shortcuts

```bash
npm run install:all       # installs server + client
npm run dev               # concurrently runs both dev servers
npm run build             # client production build
```

### Legacy password rehash

`node scripts/rehash-passwords.js` converts PHP `$2y$` bcrypt hashes to `$2b$`.
**Not needed on the current database** — all 51 password hashes are already `$2b$`.

---

## Accounts

The seed-account table in earlier revisions of this README was stale — none of those addresses exist
any more. Accounts were migrated to named staff in migrations 022–025. Current non-faculty accounts:

| Role | Email | Active |
|---|---|---|
| Admin | `jastenkenneth.trecene@evsu.edu.ph` | yes |
| Research Coordinator | `james.pedrera@evsu.edu.ph` | yes |
| Research Coordinator | `jeffrey.negros@evsu.edu.ph` | yes |
| Director | `roseanna.refuerzo@evsu.edu.ph` | yes |

Plus **47 faculty accounts** (46 active). There are **no `staff` accounts**, though `staff` is a
supported role with reports access. The admin account has `position = NULL`, so the Head / RMEO
distinction is currently unused.

> Accounts lock for 15 minutes after 5 failed logins within 15 minutes (per email address), on top of
> a 5-attempt-per-15-minutes-per-IP limiter on `/api/auth/login`.

---

## Roles & Permissions

| Role | Intended responsibility |
|---|---|
| **Faculty** | Submit proposals and complete papers, maintain own profile and publications, log progress, record expenditures and dissemination, submit ethics protocols. May be flagged `is_mentor`. |
| **Research Coordinator** | Review and decide submissions, drive workflow stages, allocate budget lines, approve expenditures, record ethics decisions, run reports. |
| **Admin** (`position`: `head` / `rmeo`) | Everything a coordinator can do, plus user management, faculty records and research categories. Head and RMEO are titles on one permission level, not separate tiers. |
| **Staff** | Administrative support — **read-only** access to proposals, faculty directory and reports. |
| **Director** | Executive oversight — **read-only** dashboard, reports and proposal status; receives new-submission notifications. |

> The read-only intent for Staff and Director **is** enforced by the API. Writes are gated by
> `requireRole` on every mutating route, and record-level ownership goes through
> `utils/scope.js` (`isManager` / `isScoped`), which fails closed. The Progress, Outcomes, Budget
> and Ethics pages hide their write controls from those roles to match. This was findings **A-4**
> and **A-5**; see the audit section.

---

## Pages & Routes (client)

| Path | Page | Client role guard |
|---|---|---|
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth screens | public |
| `/dashboard` (and `/`) | Dashboard — counts, status chart, 12-month trend, recent proposals | any |
| `/research` | Proposal list — stage/status chips, search, department filter, pagination | any |
| `/research/call` | Call for Proposals / Complete Papers, per cycle year + quarter | any |
| `/research/create` | Submission form (R&D Proposal *or* In-House Review) | faculty |
| `/research/:id` | Proposal detail — stepper, documents, authors, reviews, decisions | any (server scopes) |
| `/research/:id/edit` | Proposal edit | faculty, admin, coordinator |
| `/faculty`, `/faculty/:id` | Faculty directory and profile | any |
| `/faculty/create` | Create faculty member | admin |
| `/reviews` | Review queue (submitted + under review) | admin, coordinator |
| `/progress` | Progress updates | any; writes: faculty, admin, coordinator |
| `/outcomes` | Indicators, readings and milestones | any; writes: faculty, admin, coordinator |
| `/budget` | Budget lines, expenditures, utilisation | any; allocations: admin, coordinator |
| `/ethics` | Ethics protocol queue and decisions | any; decisions: admin, coordinator |
| `/publications` | Publication register (WoS / Scopus / ACI / non-indexed) | any |
| `/reports` | Analytics + Excel export | admin, coordinator, staff, director |
| `/categories` | Research category management | admin |
| `/users` | User management | admin |
| `/audit` | Audit log viewer — filterable, with before/after values | admin |
| `/notifications` | Notification inbox | any |
| `/chat` | Full-page messaging | any |
| `/settings` | Profile, photo, password, notification preferences | any |
| `/403` | Forbidden | any |
| `*` | redirects to `/` | — |

---

## API Surface (server)

All routers mount under `/api`. Every router except the public auth endpoints requires a valid JWT.

| Router | Endpoints | Access |
|---|---|---|
| `auth` | `POST /login`, `POST /logout`, `GET /me`, `POST /register`, `GET /departments`, `POST /forgot-password`, `POST /reset-password` | public (rate-limited) |
| `dashboard` | `GET /stats` | any (faculty-scoped) |
| `proposals` | `GET /`, `GET /meta/presenters`, `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id/submit`, `PATCH /:id/status`, `DELETE /:id` | read any (scoped); write faculty/admin/coordinator; status + delete admin/coordinator |
| `reviews` | `GET /`, `POST /`, `PATCH /:proposalId/mark` | admin, coordinator |
| `progress` | `GET /`, `POST /` | read any (scoped); write faculty/admin/coordinator |
| `outcomes` | indicators CRUD + `POST /indicators/:id/readings`, milestones CRUD | read any (scoped); write faculty/admin/coordinator |
| `budget` | lines CRUD, expenditures CRUD, `PATCH /expenditures/:id/approve`, `GET /summary` | mixed |
| `ethics` | `GET /`, `GET /:proposalId`, `POST /:proposalId/submit`, `PATCH /:proposalId/decision` | mixed |
| `dissemination` | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` | read any (scoped); write faculty/admin/coordinator |
| `publications` | `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id` | faculty create; owner/manager edit |
| `authors` | list / add / patch / reorder / delete submission authors | owner or manager |
| `faculty` | `GET /`, `GET /meta/departments`, `GET /:id`, `POST /`, `PATCH /:id` | read any; write admin |
| `users` | `GET /`, `POST /`, `PATCH /:id`, `PATCH /:id/toggle`, `DELETE /:id` | admin |
| `categories` | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, `GET`/`PUT /proposal/:proposalId` | read any; write admin |
| `chat` | conversations, messages, read receipts, participants, user picker | participants only |
| `notifications` | `GET /`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id` | own only |
| `settings` | `GET /`, `PATCH /profile`, `POST /photo`, `PATCH /password`, `PATCH /notifications` | own only |
| `reports` | `stats`, `by-department`, `by-status`, `monthly-trend`, `budget-distribution`, `by-year`, `turnaround`, `export-excel` | admin, coordinator, staff, director |
| `reminders` | `POST /run` (manual trigger for the cron job) | admin |
| `audit` | `GET /` — paginated, filterable audit trail | admin |
| — | `GET /api/health` | public |

### Request pipeline

```
helmet (CSP in prod only) -> CORS(credentials) -> json/urlencoded (10 MB) -> cookieParser
  -> requestLogger (Winston) -> sanitizeInput (xss, skips *password* keys)
  -> /api rate limiter (100 / 15 min / IP)
  -> /uploads/* JWT gate + ".." traversal check -> express.static
  -> routers -> 404 -> errorHandler (message hidden in production)
```

Multipart bodies bypass `sanitizeInput`; `proposals.js` and `chat.js` re-apply `xss()` on their own
text fields. Uploads are stored under UUID filenames and validated by **magic bytes**, not just the
declared MIME type (`middleware/upload.js`).

### Real-time (Socket.IO)

JWT-authenticated at handshake (`middleware/socketAuth.js`, cookie or `auth.token`). Each socket
joins `user_<id>`; admins, coordinators and directors also join `role:monitors` for dashboard refresh
signals. Events: `join_conversation`, `leave_conversation`, `send_message` (≤4000 chars,
xss-sanitized, participation-checked), `typing` / `stop_typing`, `mark_read`, `online_users`,
`new_message`, `notification`, `proposal_updated`.

---

## Submission Workflow

Two tracks share one table and diverge at exactly one stage (`server/constants/workflow.js`,
mirrored in `client/src/utils/constants.js`):

```
                           +--> research_hearing --+   (submission_type = proposal)
draft --> submitted -------|                       |--> approved --> ongoing --> completed
   ^          |            +--> in_house_review ---+        |
   |          |                                             +--> completed
   |          +--> revision --+
   +-------------------------+   submitted / hearing / review --> rejected
```

Every transition is validated server-side against the `TRANSITIONS` table **and** the submission
type, so a proposal can never be routed into In-House Review or vice versa. Each stage maps to
exactly one legacy `status` value (`STAGE_STATUS`) so existing reports and dashboard queries keep
working. `CHECK` constraints on `research_proposals.status` and `.stage` back this at the database
level.

**Submit gate** (`findMissingForSubmission`, runs inside the caller's transaction): profile
completeness, cycle year + quarter, title, a lead author, a document of the matching type — plus, for
proposals only, presenter name / campus / college and an endorsement PDF. A failed check rolls the
whole submission back and returns `422` with a `missing[]` array the form renders inline.

---

## Database

35 InnoDB tables, 33 applied migrations, foreign keys throughout with deliberate delete rules
(`CASCADE` for owned children, `SET NULL` for optional references, `RESTRICT` on
`faculty.department_id` and `proposal_expenditures.recorded_by`). `audit_log` carries no FKs by
design so it survives user deletion, and migration 019 makes it append-only.

- **Core:** `users`, `faculty`, `departments`, `research_proposals`, `proposal_documents`,
  `submission_authors`, `proposal_sdgs`, `proposal_dost_entries`, `presenter_names`, `reviews`,
  `progress_updates`, `publications`, `research_categories`, `proposal_categories`
- **Monitoring (027–031):** `proposal_indicators`, `indicator_readings`, `proposal_milestones`,
  `proposal_budget_lines`, `proposal_expenditures`, `proposal_ethics_reviews`,
  `dissemination_records`, `reminder_log`
- **Platform:** `notifications`, `user_notification_prefs`, `conversations`,
  `conversation_participants`, `messages`, `message_attachments`, `audit_log`, `login_attempts`,
  `password_reset_tokens`, `system_settings`, `_migrations`

**Dead tables:** `chat_messages` and `co_investigators` (0 rows, no code references) are superseded by
`messages` and `submission_authors`. `messages` and `conversation_participants` each carry duplicate
foreign keys from migration 007.

---

## Testing

```bash
cd server && npm test              # 89 tests, 10 suites — all passing
cd server && npm run test:coverage
cd client && npm test              # 6 tests, 2 suites — all passing
cd client && npm run build         # succeeds; 34 chunks, ~490 KB initial JS
```

Verified on 2026-08-20 after remediation: **89 server tests in 10 suites and 6 client tests pass,
and the production build succeeds.** Server statement coverage is **13.68 %**, up from 5.21 % — the
security-critical middleware is now well covered, but several routers remain untested. See **A-17**.

---

# System Audit — 2026-08-20

Full review of every router, middleware, service, migration, page, component, hook and the live
database, followed by remediation. Each finding records what was wrong and what was done about it.

**Status: 26 original findings — 23 fixed, 2 corrected as inaccurate, 1 partially addressed (A-17).**
Two further defects surfaced while verifying the fixes and are recorded as A-27 and A-28.

## Critical — fixed

**A-1 · Changing a user's role permanently destroyed all their research data.**
`routes/users.js` ran `DELETE FROM faculty WHERE user_id = ?` whenever an admin moved a user to a
non-faculty role. Twelve tables cascade off `faculty` — `research_proposals`, `publications`,
`proposal_documents`, `submission_authors`, `proposal_sdgs`, `proposal_dost_entries`,
`progress_updates`, `proposal_indicators`, `proposal_milestones`, `proposal_budget_lines`,
`proposal_expenditures`, `proposal_ethics_reviews` and `dissemination_records` — so promoting one
researcher to coordinator silently destroyed their entire history, uploaded files included.
**Fixed:** the `faculty` row is retained. It is the anchor for a researcher's work; role is read from
`users.role`, never from the presence of that row.

**A-2 · A fresh environment could not be provisioned from this repository.**
Migrations began at `001_add_indexes.sql`, which indexes tables nothing creates, so
`npm run db:migrate` on an empty database failed on its first statement. Every environment depended
on an out-of-band SQL dump.
**Fixed:** `migrations/baseline_schema.sql` (32 tables plus reference data) driven by
`000_baseline_schema.js`, which creates the schema only when it is absent and marks 001–033 applied
so they are not replayed on top. `migrate.js` re-reads the applied set between files to honour that.
`server/scripts/create-admin.js` bootstraps the first account. Verified by provisioning a scratch
database from empty: 33 tables, 42 foreign keys, admin created, password policy enforced.

## High — fixed

**A-3 · Revoked access persisted for up to 7 days.**
`verifyToken` checked only the JWT signature; `role`, `is_active` and `deleted_at` were frozen into a
7-day token, so deactivating, deleting, demoting or password-resetting an account left every open
session fully valid.
**Fixed:** `users.token_version` (migration 034) is embedded in each token as `tv`. `verifyToken`
re-reads the account (15-second cache, eagerly invalidated) and rejects the request if the account is
inactive, deleted, or carries a stale version; `role` and `position` now come from the database
rather than the token, so a demotion applies on the next request. `revokeSessions()` fires on
deactivate, soft-delete, role change, email change, admin password reset and self-service password
change — the last re-issues a cookie for the current tab so the user is not logged out of the session
they are actively using. Verified end-to-end against the live database.

**A-4 · `PUT /api/proposals/:id` had no role guard.**
Ownership and status checks ran only for `role === 'faculty'`, so Staff and Director — both
documented read-only — could rewrite any proposal at any stage, including `completed`.
**Fixed:** `requireRole('faculty', 'admin', 'coordinator')`, covered by integration tests.

**A-5 · The read-only roles could write across four modules.**
`assertOwnsProposal()` opened with `if (req.user.role !== 'faculty') return true;`, which waved Staff
and Director straight through. Combined with routers that only called `verifyToken`, they could
create, edit and delete indicators, readings, milestones, expenditures and dissemination records, and
post progress updates.
**Fixed:** the helper now tests `isManager()` (admin/coordinator only), and 15 mutating routes across
`outcomes`, `budget`, `dissemination`, `progress` and `ethics` carry an explicit writer allow-list.
The Progress and Outcomes pages hide their write controls from non-writers to match.

**A-6 · Every notification link was dead.**
The server stored `link: '/proposals/<id>'`; the client routes proposals at `/research/:id`, so the
path would have fallen through to the dashboard — and it never got that far, because
`Notifications.jsx` rendered title, message and time but never read `n.link` at all.
**Fixed:** all 10 link sites emit `/research/<id>`, and a notification carrying a link is now a real
button that marks itself read and navigates.

**A-7 · A faculty user without a `faculty` row saw everything.**
Seven list endpoints scoped with `role === 'faculty' && instructor_id`. A null `instructor_id` made
that condition false, dropped the ownership filter entirely, and returned every record in the system.
**Fixed:** `utils/scope.js` centralises the rule and fails closed — `scopedInstructorId()` returns
`-1`, an id no row can have, rather than dropping the filter. Applied across proposals, dashboard,
progress, publications, outcomes, budget and dissemination, with unit and integration tests.

## Medium — fixed

**A-8 · Presence tracking never registered a socket.** `setOnline` created the user's socket `Set` but
never added the socket to it, so the first tab to close found `size === 0` and marked the user
offline everywhere. **Fixed:** the socket id is recorded; multi-tab presence is covered by tests.

**A-9 · Your own messages counted as unread.** The `unread_count` subquery lacked
`AND m.sender_id <> ?`. **Fixed.**

**A-10 · The submission form silently discarded half of what it collected.** The SDG
goal/target/indicator drill-down, Research Cluster, Priority Agenda, Socioeconomic Objective and the
On-going/Published questions were rendered as required-looking radio groups, held in React state and
never appended to the FormData — three of them had no column to land in either. The `proposal_sdgs`
table and the `setSdgs()` backend helper existed and were unreachable.
**Fixed:** migrations 035 and 036 add `research_cluster`, `priority_agenda`,
`socioeconomic_objective`, `is_ongoing_study`, `is_published_study` and SDG `target_code` /
`indicator_code`. Create and edit both submit and reload every one of them, `setSdgs()` accepts the
drill-down, and the detail endpoint returns `sdg_details`.

**A-11 · Create and edit disagreed about required fields.** `POST` stored `abstract`, `objectives` and
`methodology` as `''` because the form no longer asks for them; `PUT` rejected all three as required,
so every proposal created in the current form failed its first edit. **Fixed:** `PUT` requires only a
title, matching create; the three `required` attributes are off the edit form. Covered by tests.

**A-12 · The Excel export was formula-injectable.** Titles, names, departments and funding sources
were written unescaped, so a value starting `=`, `+`, `-` or `@` executed when the report was opened.
**Fixed:** `safeCell()` prefixes an apostrophe on those, with tests.

**A-13 · `/uploads/*` was authenticated but not authorized.** The gate checked that *a* valid JWT was
present and nothing more, so any logged-in account could fetch any proposal document or chat
attachment; only UUID entropy stood in the way. **Fixed:** `middleware/fileAccess.js` resolves the
path back to the owning row and applies the same rules as the owning API — proposal documents to the
owner, listed authors and oversight roles; chat attachments to conversation participants; anything
unrecognised refused. Verified end-to-end: owner 200, unrelated faculty 403, coordinator 200,
unauthenticated 401.

**A-14 · Chat group escalation.** Adding participants required admin or coordinator but not
membership, so either role could add themselves to any proposal group chat and read its history.
**Fixed:** the caller must be a participant.

**A-15 · The Docker stack could not start.** It set `DB_PASS` while the app reads `DB_PASSWORD`, so the
API connected with an empty password and exited; it also hardcoded a JWT secret in a committed file,
never set `NODE_ENV=production` (leaving the strict CSP and file logging off), and ran no migrations.
**Fixed:** correct variable names, `JWT_SECRET` required with no fallback, `NODE_ENV=production`,
`TRUST_PROXY=1`, and a `migrate` service the API waits on via `service_completed_successfully`.

**A-16 · The audit trail was partial, and nothing could read it.** Review decisions, author changes,
faculty records, password changes and all of `auth` wrote nothing; the ethics submit route set
`res.locals` values with no `auditLog` middleware to consume them; `services/auditService.js` was
referenced by nothing; and no endpoint or screen read `audit_log` at all.
**Fixed:** audit middleware added to reviews (decisions and review start), authors, faculty, the
settings password change and ethics submission; the dead service deleted; `GET /api/audit` plus an
admin **Audit Log** page added, with entity/action/date filters and before/after values.
**Also fixed here:** `auditLog` falls back to `req.body` when a route sets no explicit values, so
auditing any credential-accepting route would have written plaintext passwords into an append-only
table. Values are now recursively redacted on `password`, `token`, `secret`, `authorization` and
`cookie` key names, with tests.

## Low — fixed

**A-18 · Proposal category replacement was not atomic** despite a comment claiming it was, ids were
never validated as integers, and there was no delete endpoint. **Fixed:** a real transaction, integer
coercion, and `DELETE /api/categories/:id` that deactivates rather than hard-deletes (the join table
cascades).

**A-19 · Password policy was inconsistent** — registration and reset required complexity, while
self-service change, admin user creation and faculty creation required only length ≥ 8.
**Fixed:** `utils/password.js` applies one policy at all five call sites, with tests.

**A-20 · Profile updates silently no-opped** for users with no `faculty` row, returning
"Profile updated successfully." after updating zero rows. **Fixed:** returns 404 with a message that
says what to do about it.

**A-21 · Validation asymmetry.** `academic_rank` and `campus` were roster-checked in `settings.js` but
not in `faculty.js`; `department_id` was unvalidated in two routes, surfacing FK failures as 500s;
`faculty.js` hand-rolled id parsing. **Fixed:** shared roster validation, department existence checks,
and `parseId()` throughout.

**A-22 · Dead code and configuration.** **Fixed:** `services/auditService.js` deleted; `chat_messages`
and `co_investigators` dropped (migration 034); the duplicate foreign keys on `messages` and
`conversation_participants` removed (8 → 4); `RATE_LIMIT_WINDOW` now actually drives the limiter
window; `migrate.js`'s docblock no longer claims a transaction it never opened.

**A-23 · One 1.77 MB JavaScript chunk.** **Fixed:** route-level `React.lazy` behind a `Suspense`
boundary. The build now emits 34 chunks, initial JS is ~490 KB, and the 1 MB Reports chunk
(Chart.js + html2pdf) loads only when Reports is opened.

**A-25 · Progress could silently go backwards** — `progress_percent` was overwritten by whichever
update was logged last. **Fixed:** `GREATEST(COALESCE(progress_percent,0), ?)`.

**A-26 · Minor behavioural gaps.** **Fixed:** re-submission now emits the `proposal_updated` monitor
event; the chat user picker excludes soft-deleted users; notifications are paginated; direct-chat
targets are validated as real active users; `timeAgo()` says "1 hour ago".

## Corrections to the original audit

Two claims from the first pass did not survive verification. Recording them rather than quietly
dropping them:

**A-24 was substantially overstated.** The original text claimed "7 `<img>` elements without `alt`"
and icon-only buttons "throughout Notifications, ProposalList, UserManagement and PublicationList".
Both came from greps that mis-parsed multi-line JSX. Parsing the JSX properly: **0 of 16 `<img>` tags
lack `alt`**, and only **3 buttons** were genuinely icon-only without an `aria-label` — all three in
the chat components, and all three already carried a `title`, which assistive technology uses as the
accessible name. The real gaps were narrower: no skip link, no `aria-pressed` on filter chips, no
`main` landmark.
**Fixed anyway:** a skip-to-content link with an `.sr-only` utility, a `<main id="main-content">`
landmark, `aria-label` on the three chat buttons and the notification row actions, and `aria-pressed`
on both filter-chip rows. A full audit against WCAG — contrast, focus order, form labelling — has
**not** been done and remains open.

**A-17 is only partially addressed.** Server coverage went from **5.21 % to 13.68 %** — real progress
on the parts that matter most (`middleware/auth.js` 89 %, `auditLog.js` 94 %, `utils/scope.js` 100 %,
`utils/password.js` 92 %, `rateLimiter.js` 100 %, `proposals.js` 0 → 27 %), with the suite growing
from 24 tests in 5 files to **89 tests in 10 files**. But `chat.js`, `reports.js`, `users.js`,
`settings.js`, `faculty.js`, `ethics.js`, `budget.js`, `outcomes.js` and `reminderService.js` remain
at 0 %. Calling A-17 fixed would be wrong: it is better, not done.

## Found while verifying the fixes

**A-27 · File downloads had never worked.** `app.get('/uploads/*', …, express.static(root))` does not
strip the `/uploads` prefix, so static resolved `<root>/uploads/proposals/<file>` and every download
404'd — for every user, since well before this audit. It went unnoticed because the old gate rejected
most requests earlier anyway. **Fixed:** mounted with `app.use('/uploads', …)`, and `fileAccess` reads
`req.path`. Downloads verified working for the first time.

**A-28 · `routes/outcomes.js` referenced `requireRole` without importing it.** Introduced while fixing
A-5 and caught immediately by booting the server — the unit tests never loaded that router.
**Fixed,** and every router is now smoke-loaded as part of verification.

## What holds up

Checked specifically, and unchanged:

- **SQL injection:** no concrete risk. Every query is parameterised; the few interpolated fragments
  are built from server-side literals or a whitelist `Set`.
- **Workflow integrity:** transitions validated against one shared table from both the status route
  and the reviews route, backed by `CHECK` constraints and the best-tested unit suite in the project.
- **Upload handling:** magic-byte content validation, UUID filenames, size caps, and cleanup of
  rejected files on every path.
- **Transaction discipline:** proposal creation, submission, review decisions, author add/reorder and
  chat conversation creation all use explicit transactions with rollback; the concurrency hazards are
  handled with `GET_LOCK` and `SELECT … FOR UPDATE`.
- **Password reset:** SHA-256-hashed single-use tokens, 1-hour expiry, prior tokens invalidated, and a
  constant response that does not disclose whether an address is registered.
- **Referential integrity:** foreign keys on every relationship that needs one, with delete rules
  chosen per relationship rather than uniformly.

## Still open

1. **A-17** — test coverage for chat, reports, users, settings, faculty, ethics, budget and outcomes.
2. **A-24** — a real accessibility audit: contrast, focus order, form labelling, screen-reader pass.
3. **`docs/review-rubric-spec.md`** — reviewer assignment and scored evaluation remain unimplemented.
   Any admin or coordinator can still decide any proposal, with no assignment, quorum or
   conflict-of-interest guard.
4. **Docker** — the compose file is corrected but was not booted here; `docker compose up` on a clean
   host is still unverified.


## Debug

```bash
cd server && DEBUG=evsu-research:* npm run dev   # verbose server logging
```

Winston logs to the console in development; in production it also writes rotating
`server/logs/error.log` and `combined.log` (5 MB × 5).

## License

EVSU Research Portal — Internal Use Only.
