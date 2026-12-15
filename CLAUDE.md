# EVSU RMEIMS

Research Monitoring and Evaluation Information Management System — a full-stack
MERN-SQL application.

- **Backend**: Node.js + Express + MySQL (mysql2) on port 3001
- **Frontend**: React 18 + Vite + React Router v6 on port 5173

## Running

```bash
cd server && npm install && npm run dev   # API on :3001
cd client && npm install && npm run dev   # Vite on :5173
```

Vite proxies `/api`, `/uploads`, and the Socket.IO WebSocket to `http://localhost:3001`.
Debug the server with `DEBUG=evsu-research:* npm run dev`.

## Backend architecture

Requests flow through layers; keep each layer's job separate.

```
routes/ -> controllers/ -> services/ -> repositories/ -> data/BaseRepository -> MySQL
```

| Layer | Path | Responsibility |
|---|---|---|
| Routes | `server/routes/` | Path, HTTP verb, and middleware wiring only |
| Controllers | `server/controllers/` | Parse the request, call a service, shape the response |
| Services | `server/services/` | Business rules, permissions, cross-entity coordination |
| Repositories | `server/repositories/` | SQL, built on `server/data/BaseRepository.js` |
| Domain | `server/domain/` | Entity field schemas and validation |
| Core | `server/core/` | `AppError`, HTTP helpers, ids, pagination, SQL patch builder |

Other backend conventions:

- Middleware in `server/middleware/` — `auth.js` (`verifyToken`), `roles.js`
  (`requireRole`), `auditLog.js`, `errorHandler.js`, `upload.js` (multer).
- DB connection in `server/config/db.js`; environment variables in `server/.env`.
- Always use parameterized `mysql2` queries.
- JWT auth with cookie-parser for session management.
- Schema changes go in numbered files under `server/migrations/`.
- Per-record ownership checks belong in the service, not in a route-level role guard.

## Frontend conventions

- Pages in `client/src/pages/`, shared components in `client/src/components/`.
- Styling uses CSS custom properties (`var(--color-primary)`, `var(--bg-card-hover)`)
  defined in `client/src/index.css`; component styles in `client/src/styles/components.css`.
- API calls go through the Axios instance in `client/src/api/axios.js`.
- Auth state via `client/src/contexts/AuthContext.jsx`; data fetching via the
  `useFetch` hook in `client/src/hooks/useFetch.js`.
- Status badges use the class `badge badge--{status}`.

## Database

- MySQL database `EVSU_RMEIMS_DB` (`DB_NAME` in `server/.env`).
- Proposal status values: `draft`, `submitted`, `under_review`, `approved`,
  `revision`, `rejected`, `ongoing`, `completed`.

## Logging in (development)

There are no shared default credentials. The generic `admin@evsu.edu.ph`,
`roberto.lim@…` and `ana.reyes@…` seed accounts were soft-retired by migrations
022–025, which transferred each role to a real roster member:

| Role | Account |
|---|---|
| Admin | administrator@evsu.edu.ph (Jasten Kenneth Treceñe's admin login; his research is on his faculty account, jastenkenneth.trecene@evsu.edu.ph, split by `scripts/split-faculty-account.js`) |
| Coordinator | james.pedrera@evsu.edu.ph, jeffrey.negros@evsu.edu.ph |
| Director | roseanna.refuerzo@evsu.edu.ph |
| Faculty | `<given-name>.<surname>@evsu.edu.ph` (46 roster accounts) |

Their passwords are not in the repo. For a local database, make your own admin:

```bash
cd server && node scripts/create-admin.js you@evsu.edu.ph 'Your-Pass1'
```

The password must be 8+ characters with an uppercase letter, a lowercase letter
and a digit, matching the policy the API enforces. The script refuses an email
that already exists, so pick an unused one; log in and create the rest from
User Management. Accounts created by `migrations/seed_faculty_from_presenters.js`
start on the temporary password named in that file and are expected to change it.

Note that the role column is `faculty`, not `instructor`.

The M&E Officer is the role `monitoring_viewer`. The officer monitors and
evaluates only: they record evaluations and run the follow-up loop
(`server/domain/evaluationFollowUp.js`), see accomplishments read-only, and
never verify or import them; ORME (admin, staff) verifies. Create one from User Management.
The officer works in a restricted workspace: its pages are listed in
`client/src/config/officerWorkspace.js` and its allowed API calls in
`server/domain/meOfficerAccess.js`. Keep the two in step.

## Claude Code configuration

- `.claude/agents/claude-orchestrator.md` — parallel full-stack orchestrator
- `.claude/commands/` — `/debug`, `/plan`
- `.claude/skills/evsu-research/SKILL.md` — project knowledge skill
- `.claude/plan.md` — development plan and status
