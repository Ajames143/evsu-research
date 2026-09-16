# EVSU RMEIMS — System Workflow & Process Flowcharts

Eastern Visayas State University (EVSU)  
**Research Monitoring and Evaluation Information Management System (RMEIMS)**

This document outlines the complete operational workflows, review tracks, role responsibilities, and financial/milestone monitoring processes governing EVSU RMEIMS.

---

## 1. High-Level Proposal & Paper Lifecycle Flowchart (Flow C1)

![Flowchart C1: End-to-End Proposal & Paper Lifecycle Workflow](flowchart_c1_lifecycle.png)

```text
               ┌──────────────────────────────────────────────────┐
               │         CALL FOR PROPOSALS & PAPERS              │
               │ (Admin / Director opens Cycle Year & Quarter)    │
               └─────────────────────────┬────────────────────────┘

                                         │
                                         ▼
               ┌──────────────────────────────────────────────────┐
               │             FACULTY RESEARCHER                   │
               │  - Creates Draft Submission                      │
               │  - Selects Submission Type:                      │
               │    * Research Proposal OR Complete Paper         │
               │  - Fills Title, Abstract, Objectives, Budget     │
               │  - Adds Lead & Co-Authors roster                 │
               │  - Classifies SDGs, Agenda, & Research Cluster   │
               │  - Uploads Supporting Documents / Capsule        │
               └─────────────────────────┬────────────────────────┘
                                         │
                                         │ Status: DRAFT
                                         ▼
                              [ Submit Proposal? ]
                                   /        \
                            NO    /          \  YES
                                 ▼            ▼
                   ┌──────────────────┐   ┌───────────────────────────┐
                   │  Saved in Drafts │   │     SUBMITTED PROPOSAL    │
                   │ (Faculty editable│   │   (Locked from editing)   │
                   └──────────────────┘   └─────────────┬─────────────┘
                                                        │
                                                        ▼
                                          [ Check Submission Type ]
                                                /           \
                           PROPOSAL            /             \   COMPLETE PAPER
                                              ▼               ▼
                        ┌────────────────────────┐  ┌────────────────────────┐
                        │ TRACK A: PROP. HEARING │  │ TRACK B: IN-HOUSE REV. │
                        │ Stage: research_hearing│  │ Stage: in_house_review │
                        └───────────┬────────────┘  └───────────┬────────────┘
                                    │                           │
                                    └─────────────┬─────────────┘
                                                  │
                                                  ▼
                                ┌───────────────────────────────────┐
                                │   PANEL REVIEW & EVALUATION       │
                                │ (Reviewers evaluate using rubric) │
                                │ - Technical Merit & Feasibility   │
                                │ - Budget Justification            │
                                │ - Ethics & Protocol Clearance     │
                                └─────────────────┬─────────────────┘
                                                  │
                                                  ▼
                                      [ Evaluation Decision ]
                                          /       |       \
               ┌─────────────────────────┘        |        └────────────────────────┐
   REVISE      │                        APPROVE   │                                 │ REJECT
               ▼                                  ▼                                 ▼
┌──────────────────────────────┐    ┌──────────────────────────┐    ┌───────────────────────────┐
│     STAGE: REVISION          │    │     STAGE: APPROVED      │    │      STAGE: REJECTED      │
│ - Comments & Rubric sent     │    │ - Official Approval Date │    │ - Rejection Remarks       │
│ - Unlocks proposal to edit   │    │ - Budget allocation set  │    │ - Can be reopened by      │
│ - Faculty re-submits revision│    │ - Moves to Active R&D    │    │   Director if appealed    │
└──────────────┬───────────────┘    └─────────────┬────────────┘    └───────────────────────────┘
               │                                  │
               └──────► (Loop back to Review)     ▼
                                    ┌──────────────────────────┐
                                    │      STAGE: ONGOING      │
                                    │ (Active Implementation)  │
                                    └─────────────┬────────────┘
                                                  │
                                                  ▼
                         ┌─────────────────────────────────────────────────┐
                         │      MONITORING & EVALUATION PHASE              │
                         │                                                 │
                         │  [Financial Tracking]     [Progress Milestones] │
                         │  - Budget lines           - Target deliverables │
                         │  - Expenditures recorded  - Progress percent    │
                         │  - Disbursement approvals - Milestone sign-off │
                         └────────────────────────┬────────────────────────┘
                                                  │
                                                  ▼
                                     [ Deliverables Completed? ]
                                            /           \
                                    NO     /             \  YES
                                          ▼               ▼
                            ┌──────────────────┐  ┌────────────────────────┐
                            │ Milestone Alerts │  │    STAGE: COMPLETED    │
                            │ & Deadline Logs  │  │ - Final Output Verif.  │
                            └──────────────────┘  └───────────┬────────────┘
                                                              │
                                                              ▼
                         ┌─────────────────────────────────────────────────┐
                         │        DISSEMINATION & UTILIZATION              │
                         │  - Publication in Scopus / WOS / Peer-reviewed  │
                         │  - Conference Presentation & Tech Transfer      │
                         │  - Issuance of Research Certificate             │
                         └─────────────────────────────────────────────────┘
```

---

## 2. Interactive Mermaid Diagram

```mermaid
flowchart TD
    Start([Call for Proposals Open]) --> Draft[Faculty Prepares Draft Submission]
    Draft --> CheckSubmit{Submit Document?}
    CheckSubmit -- No --> Draft
    CheckSubmit -- Yes --> Submitted[Proposal Submitted & Locked]

    Submitted --> TrackCheck{Submission Type?}
    TrackCheck -- Proposal --> TrackA[Track A: Research Proposal Hearing]
    TrackCheck -- Complete Paper --> TrackB[Track B: In-House Paper Review]

    TrackA --> Review[Review Panel Evaluation & Rubric Scoring]
    TrackB --> Review

    Review --> Decision{Review Decision}
    Decision -- Revise --> Revision[Stage: Revision Required]
    Revision -->|Faculty Revises & Resubmits| Review
    Decision -- Reject --> Rejected[Stage: Rejected]
    Rejected -.->|Appealed & Reopened| Review
    Decision -- Approve --> Approved[Stage: Approved]

    Approved --> Ongoing[Stage: Ongoing Implementation]
    
    subgraph MonitoringPhase [Monitoring & Evaluation]
        Ongoing --> Milestones[Milestone & Progress Tracking]
        Ongoing --> Finance[Budget Lines & Expenditure Tracking]
        Milestones --> EvalCheck{All Deliverables Met?}
        Finance --> EvalCheck
    end

    EvalCheck -- Incomplete --> Ongoing
    EvalCheck -- Complete --> Completed[Stage: Completed Research]

    Completed --> Dissemination[Publication, Dissemination & Tech Transfer]
    Completed --> Cert[Issuance of Research Completion Certificate]
    Dissemination --> EndNode([Archived / University Repository])
    Cert --> EndNode
```

---

## 3. Role-Based Swimlane Flowchart (Flow C3)

![Flowchart C3: Role-Based Swimlane Workflow](flowchart_c3_swimlane.png)

```text
FACULTY RESEARCHER           RESEARCH COORDINATOR / ADMIN            REVIEW PANEL / DIRECTOR
──────────────────           ────────────────────────────            ───────────────────────

       │                                   │                                    │
       ├─► 1. Register / Log In            │                                    │
       │   (Department & Campus)           │                                    │
       │                                   │                                    │
       ├─► 2. Create Submission ───────────┼───────────────────────────────────►│
       │   - Research Proposal OR          │                                    │
       │   - Completed Paper               │                                    │
       │                                   │                                    │
       ├─► 3. Submit Document ────────────►│                                    │
       │   (Status: submitted)             ├─► 4. Validation & Intake           │
       │                                   │   - Verify completeness            │
       │                                   │   - Check author affiliations      │
       │                                   │                                    │
       │                                   ├─► 5. Assign Evaluators ───────────►│
       │                                   │   - Set Hearing / Review Date      ├─► 6. Panel Evaluation
       │                                   │   - Distribute Rubrics             │   - Score Criteria
       │                                   │                                    │   - Formulate Decision
       │                                   │◄───────────────────────────────────┼─► 7. Submit Decision
       │                                   ├─► 8. Log Review Decision           │   (Approve / Revise / Reject)
       │                                   │   (reviews table updated)          │
       │                                   │                                    │
       │◄──────────────────────────────────┼─► 9. Notification Broadcast        │
       │   Receive Decision Alert          │   (Email & In-app Notification)    │
       │                                   │                                    │
       ├─► 10. (If Revision Required)      │                                    │
       │   Update narrative, resubmit ────►│                                    │
       │                                   │                                    │
       ├─► 11. (If Approved)               │                                    │
       │   Begin Implementation            │                                    │
       │                                   │                                    │
       ├─► 12. Submit Progress Milestones  │                                    │
       │   and Expenditure Receipts ──────►├─► 13. Financial Audit & Progress   │
       │                                   │   - Verify vouchers against budget │
       │                                   │   - Sign off milestone status      │
       │                                   │                                    │
       │◄──────────────────────────────────┴────────────────────────────────────┼─► 14. Final Sign-Off
       │   Receive Completion Certificate                                       │   & Certificate Issue
```

---

## 4. Financial & Disbursement Tracking Flowchart (Flow C4)

![Flowchart C4: Financial & Expenditure Disbursement Tracking](flowchart_c4_financial.png)

```text
                      ┌─────────────────────────────────┐
                      │    APPROVED RESEARCH PROPOSAL   │
                      │  (Total approved budget cap)    │
                      └────────────────┬────────────────┘
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │    PROPOSAL_BUDGET_LINES        │
                      │  - Personnel Services (PS)      │
                      │  - MOOE                         │
                      │  - Capital Outlay (CO)          │
                      └────────────────┬────────────────┘
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │      EXPENSE INCURRED           │
                      │ Faculty/Staff records expense:  │
                      │ - Amount, Date, Description     │
                      │ - Budget Line linked            │
                      │ - Receipt/Voucher reference     │
                      └────────────────┬────────────────┘
                                       │
                                       ▼
                       [ Status: Pending Approval ]
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │  ADMIN / FINANCE VERIFICATION   │
                      │ - Checks category balance       │
                      │ - Validates supporting proofs   │
                      └────────────────┬────────────────┘
                                      / \
                         APPROVED    /   \   REJECTED
                                    ▼     ▼
               ┌───────────────────────┐   ┌───────────────────────────┐
               │ PROPOSAL_EXPENDITURES │   │ Returned for correction   │
               │ - Status: approved    │   │ with remarks              │
               │ - Balance deducted    │   └───────────────────────────┘
               │ - Appended to Audit   │
               └───────────────────────┘
```

---

## 5. Status and Stage State Machine Matrix (Flow C2)

![Flowchart C2: State Machine by Stage](flowchart_c2_stages.png)

The EVSU RMEIMS database maintains both a macro `status` (for backward-compatible reporting and dashboards) and a micro `stage` (for detailed workflow progression):

| Current Status | Current Stage | Trigger / Action | Next Status | Next Stage |
|---|---|---|---|---|
| `draft` | `draft` | Faculty clicks "Submit" (Proposal) | `submitted` | `research_hearing` |
| `draft` | `draft` | Faculty clicks "Submit" (Paper) | `submitted` | `in_house_review` |
| `submitted` | `research_hearing` | Review panel requests changes | `revision` | `revision` |
| `submitted` | `in_house_review` | Review panel requests changes | `revision` | `revision` |
| `submitted` | *Any* | Review panel rejects submission | `rejected` | `rejected` |
| `revision` | `revision` | Faculty resubmits revision | `submitted` | *Hearing / Review* |
| `submitted` | *Any* | Review panel approves | `approved` | `approved` |
| `approved` | `approved` | Project commencement | `ongoing` | `ongoing` |
| `ongoing` | `ongoing` | All milestones completed & signed | `completed` | `completed` |
| `rejected` | `rejected` | Director reopens after appeal | `under_review` | `research_hearing` |

---

## 6. Output Dissemination & Completion Flow (Flow C5)

![Flowchart C5: Output Dissemination, Technology Transfer & Certificate Issuance](flowchart_c5_dissemination.png)

```text
               ┌──────────────────────────────────────┐
               │      COMPLETED RESEARCH PROJECT      │
               └──────────────────┬───────────────────┘
                                  │
         ┌────────────────────────┼────────────────────────┐
         │                        │                        │
         ▼                        ▼                        ▼
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│   PUBLICATIONS   │    │  DISSEMINATION   │    │  TECH TRANSFER   │
│ - Scopus / WOS   │    │ - Conferences    │    │ - IP / Patent    │
│ - Peer-reviewed  │    │ - Policy Briefs  │    │ - Commercialize  │
│ - Volume / Issue │    │ - Presentation   │    │ - Utilization    │
└────────┬─────────┘    └────────┬─────────┘    └────────┬─────────┘
         │                        │                        │
         └────────────────────────┼────────────────────────┘
                                  │
                                  ▼
               ┌──────────────────────────────────────┐
               │    RESEARCH CERTIFICATE ISSUANCE     │
               │ - Unique QR / Verification code      │
               │ - Signed by Director of Research     │
               │ - Added to Faculty Research Profile  │
               └──────────────────────────────────────┘
```
