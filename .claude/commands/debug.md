---
description: Run server or client in debug mode with verbose logging. Also provides a step-by-step diagnostic chain-of-thought for tracing bugs across the full stack.
argument-hint: server | client | all | trace
---

Run the EVSU RMEIMS portal in debug mode, or trace a bug across layers.

Target: $ARGUMENTS
- `server` — start the Express API with debug logging
- `client` — start the Vite dev server with source maps
- `all` — start both server and client
- `trace` — follow the diagnostic chain-of-thought below

## Server Debug

```bash
cd server
DEBUG=evsu-research:* npm run dev
```

Structured logs are written by `server/utils/logger.js` (winston).
Log files land in `server/logs/` by default.

To debug MySQL queries, set `DB_DEBUG=true` in `server/.env`.

## Client Debug

```bash
cd client
npm run dev
```

Vite serves on `http://localhost:5173` with source maps enabled by default in dev
mode, and proxies `/api`, `/uploads`, and the Socket.IO WebSocket to
`http://localhost:3001`.

## Socket.IO Debug

```bash
cd server
DEBUG=socket.io:* npm run dev
```

The Socket.IO namespace is on the root path. Auth is validated in
`server/middleware/socketAuth.js` on every handshake.

---

## Diagnostic Chain-of-Thought (Bug Tracing)

When something is broken, think through the stack top-down:

**Step 1 — Frontend**
> Open DevTools Network tab. Is the request being sent? Is the URL and method correct?
> Check `client/src/api/axios.js` for the base URL and `withCredentials: true`.
> If a 401 is returned, the session cookie may have expired → check `SessionExpiredModal`.

**Step 2 — Route**
> Is the route registered in `server/index.js`? Is the prefix correct (`/api/[resource]`)?
> Is the middleware chain correct (e.g., `verifyToken` before `requireRole`)?
> Check `server/routes/[entity].js`.

**Step 3 — Controller**
> Is `req.body`, `req.params`, or `req.query` being read correctly?
> Is the service method being called? Is the response being shaped correctly?
> Check `server/controllers/[entity]Controller.js`.

**Step 4 — Service**
> Is the ownership check failing silently? Is an `AppError` being thrown with the right status?
> Is the workflow `canTransition` check blocking the move?
> Check `server/services/[entity]Service.js`.

**Step 5 — Repository**
> Is the SQL correct? Are all column names right? Is the `?` placeholder count matching the values array?
> Check `server/repositories/[entity]Repository.js`.

**Step 6 — Database**
> Did the migration run? Does the column/table exist?
> Run: `node server/migrations/migrate.js` and check `server/logs/`.

---

## Common Error Patterns

| Symptom | Likely cause | Where to look |
|---|---|---|
| `401 Unauthorized` on every request | Cookie not sent | `withCredentials: true` in `axios.js`; CORS `credentials: true` in `server/index.js` |
| `403 Forbidden` | Wrong role or ownership check fails | `requireRole` in route; ownership check in service |
| `404 Not Found` on API | Route not registered | `server/index.js` route list; route file verb/path |
| `Cannot read properties of undefined` in service | DB returned empty array, not null | Repository returns `rows[0]` — check for undefined before accessing fields |
| Socket event not received | JWT expired on handshake | `server/middleware/socketAuth.js`; re-auth and reconnect |
| File upload returns 400 | multer field name mismatch | Check `upload.single('[fieldname]')` vs `FormData.append('[fieldname]', ...)` |
| Workflow transition rejected | `canTransition` returned false | Check current `stage` value vs allowed `TRANSITIONS` in `workflow.js` |

