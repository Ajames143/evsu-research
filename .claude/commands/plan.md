---
description: "View or update the development plan, or produce a structured implementation plan for a new task. Use this before starting any non-trivial feature or change."
argument-hint: (empty) | show | add <description> | task <description>
---

View or update the development plan, or plan a new implementation task.

Action: $ARGUMENTS
- (empty) or `show` — display the current development plan at `.claude/plan.md`
- `add <description>` — append a new task row to `.claude/plan.md`
- `task <description>` — produce a structured implementation plan for the described task

The plan is stored at `.claude/plan.md` in the project root.

---

## Planning Chain-of-Thought (for `task <description>`)

When asked to plan a task, think through it in this order:

**Step 1 — Classify the task**
> Is this: (a) a new feature, (b) a bug fix, (c) a refactor, (d) a database schema change?
> Does it cross the client/server boundary? Does it require a migration?

**Step 2 — Identify affected layers**
> Work from bottom to top: database → repositories → services → controllers → routes → frontend.
> A change in a lower layer always propagates upward. Never skip a layer.

**Step 3 — Identify risks**
> Will this break any existing workflow transitions?
> Does it affect auth/permissions?
> Does any role constant need updating in two places?

**Step 4 — Order the work**
> If a migration is needed, it goes first — always.
> If the API contract changes, finalize it before touching the frontend.
> Independent workstreams (e.g., CSS + new DB column) can be parallel.

**Step 5 — Write the plan**
> Use the template below.

---

## Implementation Plan Template

When producing a plan for a task, always use this format:

```markdown
## Plan: [Task Name]

### Classification
- Type: [feature | bugfix | refactor | schema change]
- Layers affected: [database | service | controller | route | frontend | realtime]
- Migration needed: [Yes / No]
- Roles affected: [list roles, or "None"]

### Risks
- [e.g., "Changes canTransition — must verify no existing proposals get stuck"]
- [e.g., "New role must be synced in two constants files"]

### API Contract (if applicable)
- Method + Path: [e.g., POST /api/ethics/records]
- Request body: { field: type, ... }
- Response: { id, field, ... }

### Execution Order
1. Migration: `server/migrations/0XX_[name].sql`
2. Domain: `server/domain/[entity].js`
3. Repository: `server/repositories/[entity]Repository.js`
4. Service: `server/services/[entity]Service.js`
5. Controller: `server/controllers/[entity]Controller.js`
6. Route: `server/routes/[entity].js`
7. Frontend: `client/src/pages/[Feature].jsx`

### Anti-patterns to avoid
- [specific ones relevant to this task]

### Validation steps
- Run migration
- Test API with curl or Postman
- Check frontend renders correctly
- Run `npm test` in server
```

---

## Database Migrations

Migrations live in `server/migrations/` and run via:

```bash
cd server && node migrations/migrate.js
```

Each file is a numbered `.sql` or `.js` file. The next number after the current
last migration (059) is `060`. Always use the next sequential number — never reuse
or skip numbers.


