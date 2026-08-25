---
description: View or update the development plan for EVSU RMEIMS
argument-hint: (empty) | show | status <task> | add <description>
---

View or update the development plan for the EVSU RMEIMS project.

Action: $ARGUMENTS
- (empty) — display the current development plan
- `status <task>` — mark a task as in_progress or completed
- `add <description>` — add a new task to the plan
- `show` — show the full plan with all tasks and statuses

The plan is stored at `.claude/plan.md` in the project root.
