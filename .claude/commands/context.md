---
description: "Generate a Task Context Frame before starting any non-trivial task. Prevents scope creep, context drift, and ambiguous completion. Run this first — before writing any code."
argument-hint: <describe the task in plain English>
---

Generate a **Task Context Frame** for the following task:

> $ARGUMENTS

---

## Instructions

Read the task description above. Then produce a filled-out Task Context Frame using
the template below. Think carefully about each field before filling it in.

Use your knowledge of the EVSU RMEIMS codebase (from `CLAUDE.md` and
`.claude/skills/evsu-research/SKILL.md`) to fill in project-specific details:
exact file paths, layer names, role names, API prefixes, and constraint sources.

Do **not** start writing code yet. The frame comes first.

---

## Task Context Frame Template

Fill in every field. If a field is genuinely not applicable, write `N/A` and
briefly explain why.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TASK CONTEXT FRAME — EVSU RMEIMS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. CURRENT OBJECTIVE
   What exactly are we solving right now?
   (One or two sentences. Be precise — vague objectives produce vague code.)

   ▶

2. DECISIONS ALREADY MADE
   Architecture, libraries, and approaches already established in this project
   that apply to this task. Do not re-litigate these.

   ▶ Layer pattern:  routes → controllers → services → repositories → DB
   ▶ Auth:          JWT httpOnly cookie via verifyToken middleware
   ▶ Styling:       CSS custom properties (var(--...)) — no inline styles
   ▶ Workflow:      canTransition() / resolveTarget() in server/constants/workflow.js
   ▶ Roles source:  server/constants/roles.js + client/src/utils/constants.js (both)
   ▶ SQL:           Parameterized mysql2 queries only — no concatenation
   ▶ [Add any task-specific decisions already made, e.g. chosen library, agreed API shape]

3. FILES THAT MATTER
   Only the files directly relevant to this task. Stop here — do not load others.

   Backend:
   ▶ server/routes/
   ▶ server/controllers/
   ▶ server/services/
   ▶ server/repositories/
   ▶ server/migrations/   (if schema change needed)
   ▶ server/domain/       (if entity schema change needed)

   Frontend:
   ▶ client/src/pages/
   ▶ client/src/components/
   ▶ client/src/styles/   (if new component classes needed)

   Constants (if roles or workflow touched):
   ▶ server/constants/roles.js
   ▶ server/constants/workflow.js
   ▶ client/src/utils/constants.js

4. KNOWN CONSTRAINTS
   What must NOT change, break, or be removed during this task?

   Always present:
   ▶ Do not change the proposal workflow transitions without explicit approval
   ▶ Do not modify server/middleware/auth.js or fileAccess.js behaviour
   ▶ Do not alter existing migration files — only add new numbered ones
   ▶ Do not add SQL to controllers or services — repositories only
   ▶ Do not use inline style={{}} for colors or spacing

   Task-specific constraints:
   ▶ [List anything the user mentioned must not change]
   ▶ [List any files that must not be touched]
   ▶ [List any roles or permissions that must remain unchanged]

5. DEFINITION OF DONE
   What evidence proves this task is actually complete?
   Be specific — vague definitions lead to "it works on my machine."

   ▶ [ ] Migration applied without errors (if schema change)
   ▶ [ ] API endpoint responds correctly to all expected inputs (curl / Postman)
   ▶ [ ] API returns correct error codes for invalid inputs (400, 403, 404)
   ▶ [ ] Frontend form submits and reflects the result without a page refresh
   ▶ [ ] Role restrictions enforced — wrong role gets 403 on both API and UI
   ▶ [ ] No inline styles introduced — all classes use CSS tokens
   ▶ [ ] `cd server && npm test` passes
   ▶ [ ] [Add task-specific acceptance criteria]

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## After the Frame

Once the frame is confirmed:

1. If a migration is needed → write it first, run it, verify the schema
2. Define the API contract (method, path, request body, response shape)
3. Build backend top-down: route → controller → service → repository
4. Build frontend: page → API hook → form → route entry in `App.jsx`
5. Tick off each item in the Definition of Done before declaring complete

If the task is large enough to fan out across workstreams, use the
`claude-orchestrator` agent after confirming the frame.
