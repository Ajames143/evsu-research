# Spec: Reviewer Assignment & Scored Evaluation Instrument

Status: proposed
Targets: Research Hearing (`research_hearing`) and In-House Review (`in_house_review`) stages.

## Problem

`routes/reviews.js` records a review as `decision` + free-text `comments`, and the whole
router is gated to `requireRole('admin','coordinator')`. Consequences today:

- Any admin or coordinator can decide any proposal. There is no notion of *who was
  assigned* to review it.
- A hearing produces a verdict, not a score sheet. The system cannot reproduce or
  defend *how* a decision was reached.
- No multi-reviewer aggregation, no quorum, no conflict-of-interest guard, no blind review.
- Mentors (`faculty.is_mentor = 1`) cannot review at all — they lack the role.

## Core design decision

**Split the individual review from the panel decision.** These are two different acts that
`POST /api/reviews` currently conflates.

| Act | Who | Effect on `stage` |
|---|---|---|
| Scored review against a rubric | An assigned reviewer | none |
| Panel decision | Chair (admin/coordinator) | drives the transition |

This keeps `constants/workflow.js` **completely unchanged** — the state machine still owns
transitions, and only the decision endpoint calls `canTransition`. Reviewer scoring is a new
layer that feeds the chair's decision without touching the workflow.

---

## 1. Schema — `migrations/034_review_rubric.sql`

Follows the 029 style: `IF NOT EXISTS`, `INT UNSIGNED` keys, InnoDB/utf8mb4, FKs to
`research_proposals(id) ON DELETE CASCADE` and `users(id) ON DELETE SET NULL`.

### `review_rubrics` — the versioned instrument

```
id              INT UNSIGNED PK
name            VARCHAR(150) NOT NULL
submission_type VARCHAR(20)  NOT NULL   -- 'proposal' | 'complete_paper' (mirrors SUBMISSION_TYPES)
version         INT UNSIGNED NOT NULL DEFAULT 1
is_active       TINYINT(1)   NOT NULL DEFAULT 0
created_by      INT UNSIGNED NULL FK users
created_at / updated_at
UNIQUE KEY uq_rubric_version (submission_type, version)
```

Rubrics are **versioned, never edited in place** once used. Editing an active rubric that
already has scores against it would silently rewrite history — the API forks a new version
instead (see §2.5). At most one `is_active = 1` per `submission_type`.

### `review_criteria` — the rows of one rubric

```
id          INT UNSIGNED PK
rubric_id   INT UNSIGNED NOT NULL FK review_rubrics ON DELETE CASCADE
sort_order  INT UNSIGNED NOT NULL DEFAULT 0
label       VARCHAR(150) NOT NULL
description VARCHAR(500) NULL          -- the scoring guide shown under the label
weight      DECIMAL(5,2) NOT NULL      -- percent; the rubric's weights must sum to 100
max_score   INT UNSIGNED NOT NULL DEFAULT 5
CHECK (weight > 0 AND max_score BETWEEN 1 AND 100)
```

Weights summing to 100 is validated in the route, not the DB — MySQL cannot express a
cross-row CHECK, and a partially-built rubric must be allowed to exist as a draft.

### `review_assignments` — panel membership

```
id            INT UNSIGNED PK
proposal_id   INT UNSIGNED NOT NULL FK research_proposals ON DELETE CASCADE
reviewer_id   INT UNSIGNED NOT NULL FK users ON DELETE CASCADE
stage         VARCHAR(30)  NOT NULL     -- 'research_hearing' | 'in_house_review'
round         INT UNSIGNED NOT NULL DEFAULT 1
status        VARCHAR(20)  NOT NULL DEFAULT 'pending'
                                        -- pending | declined | submitted
coi_declared  TINYINT(1)   NOT NULL DEFAULT 0
coi_remarks   VARCHAR(500) NULL
due_date      DATE NULL
assigned_by   INT UNSIGNED NULL FK users
assigned_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
submitted_at  TIMESTAMP NULL
UNIQUE KEY uq_assignment (proposal_id, reviewer_id, stage, round)
INDEX idx_assignment_reviewer (reviewer_id, status)
```

`round` exists because the `revision` loop returns a proposal to the *same* stage
(`revision -> submitted -> research_hearing`). Without it, a re-review after revision
collides with the first-round row. `round` increments each time the proposal re-enters a
review stage.

### `review_scores` — one reviewer's score on one criterion

```
id           INT UNSIGNED PK
review_id    INT UNSIGNED NOT NULL FK reviews ON DELETE CASCADE
criterion_id INT UNSIGNED NOT NULL FK review_criteria ON DELETE CASCADE
score        DECIMAL(5,2) NOT NULL
remarks      VARCHAR(500) NULL
UNIQUE KEY uq_score (review_id, criterion_id)
```

### `ALTER TABLE reviews`

```
ADD COLUMN assignment_id     INT UNSIGNED NULL FK review_assignments ON DELETE SET NULL
ADD COLUMN rubric_id         INT UNSIGNED NULL FK review_rubrics     ON DELETE SET NULL
ADD COLUMN total_score       DECIMAL(6,2) NULL
ADD COLUMN recommendation    VARCHAR(20)  NULL   -- approve | revise | reject (advisory)
ADD COLUMN round             INT UNSIGNED NOT NULL DEFAULT 1
ADD COLUMN is_panel_decision TINYINT(1)   NOT NULL DEFAULT 0
```

Existing rows get `assignment_id = NULL`, `is_panel_decision = 1`, `round = 1` — they are
legacy chair decisions and render as *"recorded before the rubric was introduced"*. The
existing `chk_reviews_decision` CHECK and the `decision` / `stage` / `comments` columns are
untouched, so `reports.js` and the dashboard keep working unmodified.

### Seed

The migration seeds one active rubric per submission type so the feature is usable on
first deploy. Proposed default (proposal track, weights sum to 100):

| Criterion | Weight | Max |
|---|---|---|
| Relevance & significance to institutional/national agenda | 20 | 5 |
| Objectives & research questions | 15 | 5 |
| Methodology & research design | 25 | 5 |
| Feasibility (timeline, capability, resources) | 15 | 5 |
| Budget reasonableness | 15 | 5 |
| Expected outputs & SDG alignment | 10 | 5 |

The complete-paper track substitutes *Results & discussion*, *Contribution to the field*,
and *Technical writing quality* for the budget/feasibility rows. **Confirm both sets with
the RMEO before the migration is written** — these are placeholders modeled on typical CHED
instruments, not the institution's actual form.

### New `system_settings` keys (INSERT IGNORE, per the 011 pattern)

```
review_min_reviewers   '2'      Minimum submitted reviews before a panel decision
review_blind           'false'  Hide proponent identity from assigned reviewers
review_band_approve    '80'     Weighted score at/above which 'approve' is suggested
review_band_revise     '60'     Weighted score at/above which 'revise' is suggested
```

---

## 2. Backend — `routes/reviews.js`

The blanket `router.use(verifyToken, requireRole('admin','coordinator'))` must go. Reviewers
include mentors. Replace with `router.use(verifyToken)` plus per-endpoint guards.

**Eligible reviewer pool:** users with role `admin`, `coordinator`, or `director`, plus
users joined to `faculty` where `is_mentor = 1`.

### 2.1 Panel management (admin/coordinator)

```
GET    /api/reviews/eligible-reviewers?proposal_id=   -> pool, with COI conflicts flagged
POST   /api/reviews/:proposalId/assignments           -> { reviewer_ids[], due_date }
DELETE /api/reviews/assignments/:id                   -> unassign (blocked once submitted)
GET    /api/reviews/:proposalId/panel                 -> roster + per-reviewer status + scores
```

**COI enforcement at assignment time** — reject with 409 if the candidate reviewer is:

- the proposal owner (`faculty.user_id` for the proposal's `instructor_id`), or
- listed in `submission_authors` for that proposal.

This is a hard block, not a warning; it is the one conflict the system can prove. Softer
conflicts (same department, prior collaboration) are surfaced as a flag on the pool listing
for the chair to weigh, and the reviewer can still self-declare via `coi_declared`.

Assignment fires `NotificationService.notify({ userId, title, message, link, category })`
per reviewer — the existing method, no new plumbing.

### 2.2 Reviewer-facing (any authenticated user, scoped to own assignments)

```
GET   /api/reviews/my-assignments?status=      -> reviewer's queue
GET   /api/reviews/assignments/:id             -> proposal detail + rubric criteria
POST  /api/reviews/assignments/:id/decline     -> { coi_remarks } sets status='declined'
POST  /api/reviews/assignments/:id/submit      -> the score sheet
```

Every one of these re-checks `assignment.reviewer_id === req.user.id` — assignment
ownership, not role, is the authorization. `GET /assignments/:id` omits proponent name,
department, and author list when `review_blind` is true.

**`POST /assignments/:id/submit`** — transactional, mirroring the existing
`getConnection` / `beginTransaction` / `rollback` / `release` pattern in this file:

1. 403 unless the assignment belongs to the caller; 409 if `status !== 'pending'`.
2. 400 unless every criterion of the active rubric has a score in `0..max_score`.
3. Insert into `reviews` with `is_panel_decision = 0`, `rubric_id`, `round`, the computed
   `total_score`, and `recommendation`.
4. Bulk-insert `review_scores`.
5. Set assignment `status='submitted'`, `submitted_at=NOW()`.
6. Notify the chair (`assigned_by`) that a review landed.

It must **not** touch `research_proposals.stage`.

**Scoring formula** — weighted percentage, so rubrics with different max_scores stay
comparable:

```
total_score = Σ over criteria of ( score / max_score × weight )     -> 0..100
```

Panel score = unweighted mean of submitted reviewers' `total_score`. The banded
recommendation (`review_band_*`) is **advisory** and displayed as a suggestion; the chair's
decision is always free.

### 2.3 Panel decision (admin/coordinator) — replaces today's `POST /api/reviews`

```
POST /api/reviews/:proposalId/decision   { decision, comments, override_reason? }
```

The body of the existing `POST /` handler is reused verbatim: `resolveTarget`,
`canTransition`, the `reviews` insert (now with `is_panel_decision = 1`), the
`research_proposals` update, and `NotificationService.notifyProposalStatusChange`. Two
things are added ahead of it:

- **Quorum check.** Count assignments with `status='submitted'` for this
  proposal/stage/round. If below `review_min_reviewers`, return **409** with the shortfall —
  unless `override_reason` is supplied, in which case proceed and persist the reason in the
  decision's `comments` (prefixed `[Quorum override] …`) so `audit_log` and the proposal
  history both carry it.
- **Round bump.** On a `revise` decision, increment the proposal's review round so the next
  pass gets fresh assignment rows.

Keep `POST /api/reviews` as a thin alias forwarding to the new handler for one release so
the currently deployed `Reviews.jsx` build does not break mid-deploy.

`PATCH /api/reviews/:proposalId/mark` is unchanged.

### 2.4 Reminders

`services/reminderService.js` already runs a nightly `node-cron` job and dedupes through
`reminder_log(reminder_type, entity_type, entity_id, reminder_date)`. Add two types
alongside `milestone_upcoming | milestone_overdue | ethics_pending | stage_stalled`:

- `review_due` — assignment `due_date` within 2 days, `status='pending'`
- `review_overdue` — `due_date` past, `status='pending'`

Entity type is `review_assignment`. No schema change; `reminder_type` is already VARCHAR(40).

### 2.5 Rubric administration (admin only) — `routes/rubrics.js`

```
GET    /api/rubrics?submission_type=       -> list with criteria
POST   /api/rubrics                        -> create draft
PUT    /api/rubrics/:id                    -> edit; 409 if any review references it
POST   /api/rubrics/:id/activate           -> validates Σweight == 100, deactivates the prior
POST   /api/rubrics/:id/clone              -> fork to version+1 (the edit path for a used rubric)
```

All mutations wrapped in `auditLog('create'|'update', 'rubric')`, matching `outcomes.js`.

---

## 3. Frontend

### `pages/Reviews.jsx` — two tabs

- **My Assignments** (visible to anyone with ≥1 assignment) — queue from `my-assignments`,
  each row showing proposal title, stage, due date, an overdue badge, and *Score* / *Decline*.
- **Panel Management** (admin/coordinator) — today's pending list, each row gaining a panel
  column (`2/3 reviews in`) plus *Assign Panel*. The decision modal is unchanged except that
  it now shows the aggregated panel score, each reviewer's total and recommendation, and a
  quorum warning with the override-reason field when short.

### New components

- `components/reviews/RubricScoreSheet.jsx` — criteria table (label + guide + weight + score
  input + per-criterion remarks), a live running total, and an overall-comments box. Submit
  is disabled until every criterion is scored.
- `components/reviews/AssignPanelModal.jsx` — multi-select over `eligible-reviewers` with
  COI-conflicted entries disabled and labeled, plus a shared due-date picker.
- `components/reviews/PanelSummary.jsx` — read-only aggregate, reused in the decision modal
  and on `ProposalDetail.jsx`.

### `pages/proposals/ProposalDetail.jsx`

A *Review* section rendering `PanelSummary`. **Proponents never see reviewer identities** —
the API omits them for any requester who is not admin/coordinator — and see criterion scores
only after the panel decision is recorded, so partial results cannot leak mid-review.

### `pages/Settings.jsx`

A *Review Rubrics* panel: pick submission type, edit criteria (label, guide, weight, max
score), a live weight-sum indicator that blocks activation off 100, and clone-to-new-version
when the rubric is already in use.

### `utils/constants.js`

Add `REVIEW_RECOMMENDATIONS` and `ASSIGNMENT_STATUS` label maps next to the existing
`STAGE_LABELS` / `SUBMISSION_TYPES`, and mirror them in `constants/workflow.js` if the
backend needs to render them.

---

## 4. Reporting

- `reports.js /stats` — add average panel score and mean days-to-review-completion.
- `/export-excel` — extra columns: panel score, reviewer count, decision, quorum-override flag.
- New `GET /api/reports/reviewer-load` — assignments per reviewer, submitted vs pending,
  average turnaround. This is what makes panel workload distribution visible, and it is the
  report a research office actually gets asked for.

---

## 5. Rollout

| Phase | Contents | Ships independently? |
|---|---|---|
| 1 | Migration 034 + seeded rubrics + `routes/rubrics.js` + Settings panel | yes — inert until phase 2 |
| 2 | Assignment endpoints + `AssignPanelModal` + assignment notifications | yes — assignment without scoring is already an improvement |
| 3 | Score sheet submit + `RubricScoreSheet` + `PanelSummary` | yes |
| 4 | Quorum gate on the decision endpoint + override + reminder types | last, so the gate turns on only once panels are actually populated |
| 5 | Reporting columns + reviewer-load report | yes |

Rough size: 1 migration, 2 route files (one new, one substantially rewritten), 1 service
edit, 3 new components, 3 page edits.

## 6. Open questions for the RMEO

1. The seeded criteria and weights in §1 are placeholders — what is the actual hearing
   instrument, and does the complete-paper track use a different one?
2. Is the default quorum 2 or 3, and may a coordinator override it at all?
3. Should mentors (`is_mentor = 1`) be review-eligible by default, or opt-in per person?
4. Is blind review required, and if so — single-blind (reviewer sees proponent, proponent
   does not see reviewer) or double-blind?
5. Does a `revise` round re-use the same panel, or is it reassigned from scratch?
