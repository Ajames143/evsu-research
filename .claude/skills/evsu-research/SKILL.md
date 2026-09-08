---
name: evsu-research
description: "EVSU RMEIMS project knowledge. Load this skill whenever working on any part of the Research Monitoring and Evaluation Information Management System — frontend, backend, database, auth, or workflow. Contains architecture rules, anti-patterns, decision guides, and reference tables."
---

# EVSU RMEIMS Skill

---

## How to Use This Skill

This file is both a **reference** and a **decision guide**. Before writing code:

1. **Set a Task Context Frame** — run `/context <describe your task>` to anchor the session
2. **Find your task type** in the Decision Guide below → follow the chain-of-thought for that type
3. **Check the Anti-Pattern list** — verify you're not about to make a known mistake
4. **Use the Reference Tables** further down for exact file paths, API routes, and constants

Think step by step. Never jump to implementation without knowing which layer owns the change.

---

## Task Context Frame — Fill This In First

> **Why**: Long sessions cause context drift, token bloat, and decision amnesia.
> A context frame prevents all three. Fill it in before writing a single line of code.

Run `/context <task description>` to auto-generate a filled-in frame.
Or fill in the template manually:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TASK CONTEXT FRAME — EVSU RMEIMS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. CURRENT OBJECTIVE
   What exactly are we solving right now?
   ▶

2. DECISIONS ALREADY MADE
   ▶ Layer order: routes → controllers → services → repositories → DB
   ▶ Auth: JWT httpOnly cookie via verifyToken
   ▶ Styling: CSS tokens only — no inline style={{}}
   ▶ Workflow moves: canTransition() + resolveTarget() only
   ▶ Roles: both server/constants/roles.js AND client/src/utils/constants.js
   ▶ SQL: parameterized mysql2 only — no concatenation
   ▶ [task-specific decisions...]

3. FILES THAT MATTER
   ▶ [list only the files relevant to this task]

4. KNOWN CONSTRAINTS
   ▶ Do not change workflow transitions without explicit approval
   ▶ Do not alter existing migration files — only add new numbered ones
   ▶ [task-specific constraints...]

5. DEFINITION OF DONE
   ▶ [ ] Migration applied (if schema change)
   ▶ [ ] API responds correctly + correct error codes
   ▶ [ ] Frontend reflects result
   ▶ [ ] `cd server && npm test` passes
   ▶ [ ] [task-specific criteria...]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

**AI rules when a frame is present:**
- Do not work on tasks outside Field 1 without explicit permission
- Treat Field 2 as settled — never re-litigate
- Do not touch files not in Field 3 without asking first
- Treat Field 4 as hard limits — no exceptions

---

## Decision Guide — Common Task Types

### Task: Add a new field to an existing entity

> Think: Does it require a schema change? → Yes → migration first.

1. Write `server/migrations/0XX_[entity]_[field].sql` — `ALTER TABLE ... ADD COLUMN`
2. Update `server/domain/[entity].js` — add field to schema
3. Update `server/repositories/[entity]Repository.js` — add to INSERT/UPDATE/SELECT
4. Update `server/services/[entity]Service.js` — pass field through; add validation if needed
5. Update `client/src/pages/` form — add input + label
6. Validate: run migration, test the route, check the form submits correctly

### Task: Add a new page to the frontend

> Think: Does it need a new API endpoint? What role can access it?

1. Check if the API endpoint already exists in `server/routes/` — if not, build it first
2. Create `client/src/pages/[Feature].jsx`
3. Add a lazy import + `<Route>` in `client/src/App.jsx`
4. If role-restricted, wrap with `<ProtectedRoute roles={[...]}>` using roles from `client/src/utils/constants.js`
5. Add nav link in the sidebar component
6. Style using only CSS tokens — no inline `style={{}}`

### Task: Add a new API endpoint

> Think: Which entity? Which layer handles what?

1. `server/routes/[entity].js` — add `router.get/post/patch/delete` + middleware
2. `server/controllers/[entity]Controller.js` — parse req, call service, send response
3. `server/services/[entity]Service.js` — business rules, ownership check, call repository
4. `server/repositories/[entity]Repository.js` — parameterized SQL only
5. Test with the running server before wiring up the frontend

### Task: Change the proposal workflow

> Think: This is the most sensitive change. Get it wrong and data integrity breaks.

1. Edit `server/constants/workflow.js` — update `TRANSITIONS` or `ACTIONS`
2. Edit `client/src/utils/constants.js` — mirror any label or color changes
3. Write a migration if the `stage` column needs a new CHECK constraint
4. Verify `canTransition` still rejects invalid moves
5. Update UI buttons/labels in `ProposalDetail.jsx` only after backend is confirmed

### Task: Add a new role

> Think: Single source of truth exists in TWO places — both MUST be updated.

1. `server/constants/roles.js` — add to `ROLES` array and `ROLE_LABELS`
2. `client/src/utils/constants.js` — add to `ROLE_LABELS` and `PERMISSIONS`
3. Review every `requireRole([...])` call in `server/routes/` — add the new role where appropriate
4. Review every `<ProtectedRoute roles={[...]}>` in `client/src/App.jsx`
5. Write a migration to add the role to the DB `ENUM` if needed

### Task: Add a real-time feature (Socket.IO)

> Think: Always authenticate first. Use REST as a fallback.

1. Define the event name as a constant (add to socketHandlers.js top)
2. `server/services/socketHandlers.js` — register `socket.on('[event]', handler)`
3. Emit from a **service**, not a repository: `io.to(room).emit('[event]', payload)`
4. `client/src/contexts/SocketContext.jsx` — add `socket.on('[event]', handler)` in a `useEffect`
5. Implement a REST fallback in the relevant controller for clients that miss the event

---

## Anti-Pattern Checklist

Before submitting any code, verify:

- [ ] No raw SQL inside a controller or service — all SQL is in a repository
- [ ] No `style={{color: '...', padding: '...'}}` in React — using CSS tokens (`var(--...)`)
- [ ] No user input concatenated into SQL — using `?` placeholders
- [ ] No role added to only `server/constants/roles.js` — also updated `client/src/utils/constants.js`
- [ ] No schema change without a migration file
- [ ] No workflow stage change without going through `canTransition()`
- [ ] No `/uploads` file served without `verifyToken` + `authorizeFileAccess`
- [ ] No Socket.IO `emit` from inside a repository
- [ ] No business logic or ownership check in a route file — belongs in a service
- [ ] No hardcoded credential, token, or secret in source code — use `server/.env`

---

## Few-Shot: Good vs. Bad Code Decisions

### ✅ Good — service does the ownership check
```js
// proposalService.js
async function updateProposal(id, data, requestingUser) {
  const proposal = await proposalRepo.findById(id);
  if (!proposal) throw new AppError('Not found', 404);
  if (proposal.owner_id !== requestingUser.id && requestingUser.role !== 'admin') {
    throw new AppError('Forbidden', 403);
  }
  return proposalRepo.update(id, data);
}
```

### ❌ Bad — ownership check in the route
```js
// proposals.js (route) — DON'T DO THIS
router.patch('/:id', verifyToken, async (req, res) => {
  const proposal = await db.query('SELECT * FROM proposals WHERE id = ?', [req.params.id]);
  if (proposal[0].owner_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  // ...
});
```

### ✅ Good — CSS token
```jsx
<span style={{ color: 'var(--color-danger)' }}>Error</span>
// or better:
<span className="badge badge--rejected">Rejected</span>
```

### ❌ Bad — hardcoded color
```jsx
<span style={{ color: '#EF4444' }}>Error</span>
```

### ✅ Good — workflow transition
```js
// proposalService.js
const { canTransition, resolveTarget } = require('../constants/workflow');
const target = resolveTarget('approve', proposal.submission_type);
if (!canTransition(proposal.submission_type, proposal.stage, target)) {
  throw new AppError('Invalid transition', 400);
}
```

### ❌ Bad — direct status update
```js
await db.query('UPDATE proposals SET status = ? WHERE id = ?', ['approved', id]);
```

---

## Overview

Full-stack **Research Monitoring and Evaluation Information Management System** for Eastern Visayas State University.

- **Backend**: Node.js + Express + MySQL (mysql2) — `server/` on port **3001**
- **Frontend**: React 18 + Vite + React Router v6 — `client/` on port **5173**
- **Real-time**: Socket.IO (polling → websocket upgrade, JWT-authenticated)
- **Database**: MySQL — `EVSU_RMEIMS_DB` (`DB_NAME` in `server/.env`)
- **Desktop build**: `SERVE_CLIENT=true` serves the built React SPA from the same Express origin

Vite proxies `/api`, `/uploads`, and `/socket.io` to `http://localhost:3001`.
Debug logging: `DEBUG=evsu-research:* npm run dev`.

---

## Backend Architecture

Requests flow through layers — keep each layer's job separate:

```
routes/ → controllers/ → services/ → repositories/ → data/BaseRepository → MySQL
```

| Layer | Path | Responsibility |
|---|---|---|
| Routes | `server/routes/` | Path, HTTP verb, middleware wiring only |
| Controllers | `server/controllers/` | Parse request, call service, shape response |
| Services | `server/services/` | Business rules, permissions, cross-entity coordination |
| Repositories | `server/repositories/` | SQL queries, built on `server/data/BaseRepository.js` |
| Domain | `server/domain/` | Entity field schemas and validation |
| Core | `server/core/` | `AppError`, HTTP helpers, IDs, pagination, SQL patch builder |
| Constants | `server/constants/` | `roles.js` (ROLES, ROLE_LABELS), `workflow.js` (STAGE_STATUS, TRANSITIONS, ACTIONS, SDG_LIST, CAMPUS_OPTIONS, ACADEMIC_RANKS) |
| Utils | `server/utils/` | `logger.js`, `password.js`, `scope.js`, `referenceCode.js`, `response.js`, `parseId.js`, `callWindow.js`, `reviewPanel.js` |
| Infrastructure | `server/infrastructure/` | `fileStore.js`, `reportWorkbook.js` |

### Middleware (`server/middleware/`)

| File | Purpose |
|---|---|
| `auth.js` | `verifyToken` — JWT + cookie session guard |
| `roles.js` | `requireRole` — role-based access enforcement |
| `auditLog.js` | Writes to `audit_log` on every mutating request |
| `errorHandler.js` | Central error handler for `AppError` and unexpected errors |
| `upload.js` | multer for proposal file attachments |
| `chatUpload.js` | multer for chat attachments |
| `photoUpload.js` | multer for faculty profile photos |
| `policyUpload.js` | multer for policy documents |
| `presentationUpload.js` | multer for conference presentation files |
| `fileAccess.js` | `authorizeFileAccess` — guards `/uploads` by ownership |
| `rateLimiter.js` | `apiLimiter` on all `/api` routes |
| `sanitize.js` | XSS sanitization on all inputs (`sanitizeInput`) |
| `socketAuth.js` | JWT auth middleware for Socket.IO connections |
| `turnstile.js` | Cloudflare Turnstile CAPTCHA verification |
| `validate.js` | express-validator helper |

### Key conventions

- Always use **parameterized mysql2 queries**.
- Per-record ownership checks belong in the **service**, not in a route-level role guard.
- Schema changes go in numbered files under `server/migrations/` (`.sql` or `.js`).
- The `data/transaction.js` helper wraps multi-step writes in a MySQL transaction.
- `server/core/AppError.js` — throw `new AppError(message, statusCode)` for handled errors.
- `server/core/ids.js` — ID generation helpers.
- `server/core/sqlPatch.js` — builds `SET col = ?` fragments for PATCH operations.
- `server/core/pagination.js` — standard `LIMIT/OFFSET` pagination.

---

## API Routes (all under `/api`)

| Route prefix | Module |
|---|---|
| `/auth` | Login, logout, register, forgot/reset password, email verify |
| `/dashboard` | Role-scoped stats and chart data |
| `/faculty` | Faculty directory, profiles, campus |
| `/proposals` | Proposal CRUD + workflow transitions |
| `/call-schedules` | Call for Proposals management |
| `/reviews` | Review panel assignment and scoring |
| `/rubrics` | Review rubric templates |
| `/progress` | Research progress reports |
| `/monitoring` | Admin monitoring dashboard |
| `/reports` | Exportable reports (XLSX via reportWorkbook) |
| `/notifications` | In-app notification inbox |
| `/users` | User management (admin) |
| `/settings` | Per-user settings |
| `/site-settings` | Site-wide settings (admin) |
| `/categories` | Research categories (admin) |
| `/form-options` | Dynamic form dropdown options (admin) |
| `/authors` | Co-investigator/author management |
| `/chat` | Real-time chat REST fallback |
| `/publications` | Journal/book/chapter publications |
| `/outcomes` | Research outcomes tracking |
| `/budget` | Budget allocation and expenditures |
| `/ethics` | Ethics review tracking |
| `/policies` | Research policies register |
| `/dissemination` | Conference presentations / dissemination |
| `/tech-transfers` | Technology transfer records |
| `/commercialization` | Commercialization records |
| `/reminders` | Deadline reminder jobs |
| `/audit` | Audit log viewer (admin) |

---

## Proposal Workflow

### Statuses (legacy `status` column)

`draft` → `submitted` → `under_review` → `approved` → `ongoing` → `completed`
Sidelines: `revision`, `rejected`

### Stages (new `stage` column — maps to status via `STAGE_STATUS`)

| Stage | Status |
|---|---|
| `draft` | draft |
| `submitted` | submitted |
| `research_hearing` | under_review |
| `in_house_review` | under_review |
| `revision` | revision |
| `approved` | approved |
| `ongoing` | ongoing |
| `completed` | completed |
| `rejected` | rejected |

### Submission types

- `proposal` — goes through `research_hearing`
- `complete_paper` — goes through `in_house_review`

### Workflow constants (`server/constants/workflow.js`)

- `TRANSITIONS` — allowed stage-to-stage moves
- `ACTIONS` — named actions (`start_review`, `approve`, `revise`, `reject`, `reopen`, `ongoing`, `completed`)
- `canTransition(submissionType, from, to)` — validates a move
- `resolveTarget(action, submissionType)` — maps an action to its target stage

---

## Roles

Defined in `server/constants/roles.js` (backend) and mirrored in `client/src/utils/constants.js`:

| Role | Label |
|---|---|
| `admin` | Administrator |
| `coordinator` | Research Coordinator |
| `faculty` | Faculty |
| `staff` | Staff |
| `director` | Director |

> **Note**: The role column is `faculty`, not `instructor`. Legacy references to `instructor` were renamed in migration `020`.

---

## Frontend Conventions

### Directory structure

```
client/src/
  App.jsx                    # Router + providers
  main.jsx
  index.css                  # Entry CSS (imports styles/)
  api/
    axios.js                 # Axios instance (base URL, withCredentials, interceptors)
    sessionExpiredBus.js     # Event bus for 401 session-expiry
  contexts/
    AuthContext.jsx           # useAuth() — user, loading, login, logout
    SessionExpiredContext.jsx # useSessionExpired() — blocking modal on 401
    SocketContext.jsx         # useSocket() — Socket.IO client
  hooks/
    useFetch.js              # Generic data fetching hook
    useFormOptions.js        # Loads dynamic form dropdowns
    usePermissions.js        # Role-based permission helpers
    useDashboardStats.js     # Dashboard KPI data
    useDashboardAnalytics.js # Chart analytics data
    useOpenCalls.js          # Open call-for-proposals state
  pages/
    proposals/               # ProposalList, ProposalDetail, ProposalCreate, ProposalEdit, SubmittedFiles
    faculty/                 # FacultyList, FacultyProfile, FacultyCreate
    publications/            # PublicationList, Presentations, Commercialization
    users/                   # UserManagement
    Dashboard, Reviews, Progress, Outcomes, Budget, Ethics, Policies,
    TechTransfer, Reports, Notifications, Categories, FormOptions,
    AuditLog, Settings, Monitoring, ChatPage, CallForProposals,
    Login, Register, ForgotPassword, ResetPassword, VerifyEmail, Forbidden
  components/
    layout/                  # AppLayout (sidebar + topbar)
    ui/                      # Modal, Toast, ConfirmDialog, StatusBadge, Skeleton,
                             #   LoadingSpinner, FlashMessage, Pagination, ProposalComboBox,
                             #   ChatWidget, ChatBubble, AuthorPanel, CategorySelector,
                             #   SessionExpiredModal, ErrorBoundary, TurnstileWidget
    proposals/, faculty/, publications/, reviews/, chat/, dashboard/
  styles/
    tokens.css               # CSS custom properties (design tokens)
    base.css                 # Reset + body defaults
    components.css           # All shared component classes
    layout.css               # Sidebar, topbar, page wrappers
    animations.css           # Keyframes and transition utilities
    responsive.css           # Breakpoint overrides
    utilities.css            # Utility classes
  utils/
    constants.js             # STATUS_LABELS/COLORS, PUBLICATION_TYPES, ROLE_LABELS,
                             #   PERMISSIONS, CAMPUS_OPTIONS, ACADEMIC_RANKS, SDG_LIST
    helpers.js               # Misc formatting helpers
    callSchedule.js          # Call schedule display helpers
    sdgCatalog.js            # Full SDG descriptions
```

### Styling rules

- Use CSS custom properties from `styles/tokens.css`: `var(--color-primary)`, `var(--bg-card-hover)`, `var(--text-muted)`, etc.
- Component styles live in `styles/components.css` — add new component classes there.
- Status badges: `<span className="badge badge--{status}">` — classes defined in `components.css`.
- Never use inline `style={{}}` for colors/spacing — always reference a token.

### API calls

- All requests go through the Axios instance in `api/axios.js`.
- `withCredentials: true` is set globally — httpOnly JWT cookie is sent automatically.
- A 401 response fires `sessionExpiredBus`, which triggers the blocking `SessionExpiredModal`.

### Auth + Socket

- `useAuth()` — provides `user` (id, role, name), `loading`, `login()`, `logout()`.
- `useSocket()` — provides the connected Socket.IO client; must be inside `SocketProvider`.
- `SocketProvider` wraps the authenticated app layout; chat and notifications use it.

### Route protection

- `ProtectedRoute` wrapper in `App.jsx`: redirects to `/login` if unauthenticated, `/403` if wrong role.
- Role arrays come from `server/constants/roles.js` (mirrored in client constants).

---

## Styling / Design Tokens

Key CSS variables (defined in `styles/tokens.css`, consumed everywhere):

```css
--color-primary       /* main brand color */
--color-accent        /* secondary accent */
--color-success       /* green */
--color-warning       /* amber */
--color-danger        /* red */
--color-info          /* blue */
--bg-card             /* card background */
--bg-card-hover       /* card hover state */
--text-muted          /* secondary text */
--border-color-subtle /* light border */
```

---

## Database

- **DB name**: `EVSU_RMEIMS_DB` (set in `server/.env` as `DB_NAME`)
- **Connection**: `server/config/db.js` — mysql2 pool
- **Migrations**: `server/migrations/` — numbered `000`–`059`; run with `node migrations/migrate.js`
- Notable recent migrations:
  - `027` — outcomes tracking
  - `028` — budget tracking
  - `029` — ethics review
  - `031` — deadline reminders
  - `034` — session revocation and cleanup
  - `035` — submission form fields
  - `037` — call schedules
  - `042` — review rubric
  - `044` — form options (dynamic dropdowns)
  - `046` — policies
  - `047` — tech transfer
  - `048` — commercialization
  - `056` — email verification
  - `059` — expenditure cascade

---

## Authentication / Credentials

Generic seed accounts (`admin@evsu.edu.ph`, etc.) were retired by migrations 022–025. Real roster accounts are now used:

| Role | Account |
|---|---|
| Admin | jastenkenneth.trecene@evsu.edu.ph |
| Coordinator | james.pedrera@evsu.edu.ph, jeffrey.negros@evsu.edu.ph |
| Director | roseanna.refuerzo@evsu.edu.ph |
| Faculty | `<given-name>.<surname>@evsu.edu.ph` (46 roster accounts) |

Passwords are **not** in the repo. To create a local admin:

```bash
cd server && node scripts/create-admin.js you@evsu.edu.ph 'Your-Pass1'
```

Password policy: 8+ characters, at least one uppercase, one lowercase, one digit.

---

## Real-time (Socket.IO)

- Server: `server/index.js` — `Server` from `socket.io` shares the HTTP server
- Auth: `server/middleware/socketAuth.js` — validates JWT cookie on handshake
- Handlers: `server/services/socketHandlers.js` — registers per-socket events
- Client: `client/src/contexts/SocketContext.jsx` — `useSocket()` hook
- Chat: `server/services/chatService.js` + `server/repositories/chatRepository.js`
- Notifications: `server/services/notificationService.js` (has `setIO(io)` for push)

---

## Background Services

| Service | Purpose |
|---|---|
| `reminderService.js` | Polls for upcoming deadlines and sends reminder emails |
| `scheduledSendService.js` | Sends call-schedule emails at their scheduled time |
| `emailService.js` | Nodemailer wrapper for all outgoing email |

Both `reminderService` and `scheduledSendService` are started in `server/index.js` (skipped in `NODE_ENV=test`).

---

## Setup

```bash
# Server
cd server && npm install && npm run dev   # API on :3001

# Client
cd client && npm install && npm run dev   # Vite on :5173
```

Run migrations after first install:

```bash
cd server && node migrations/migrate.js
```

Create your first admin user:

```bash
cd server && node scripts/create-admin.js you@evsu.edu.ph 'YourPass1'
```

---

## .claude Config

| Path | Purpose |
|---|---|
| `.claude/agents/claude-orchestrator.md` | Parallel full-stack orchestrator agent |
| `.claude/commands/debug.md` | `/debug` slash command |
| `.claude/commands/plan.md` | `/plan` slash command |
| `.claude/skills/evsu-research/SKILL.md` | This project knowledge skill |
| `.claude/plan.md` | Development plan and status |