# RMEIMS UI System Navigation Flowchart

Generated from `client/src/App.jsx`, `client/src/components/layout/Sidebar.jsx`, and `client/src/config/features.js` on October 26, 2026.

## Legend

| Code | Role |
|---|---|
| A | Administrator |
| C | Research Coordinator |
| F | Faculty |
| S | Staff |
| D | Director |
| E | Executive |
| R | External Reviewer |

Solid nodes are active in the current UI. Dashed nodes are implemented but hidden by a feature flag.

## 1. Application entry and role routing

```mermaid
flowchart TD
    START([Open RMEIMS]) --> LOGIN[Login<br/>/login]
    LOGIN -->|Forgot password| FORGOT[Forgot Password<br/>/forgot-password]
    FORGOT --> RESET[Reset Password<br/>/reset-password]
    LOGIN -->|New faculty account| REGISTER[Register<br/>/register]
    REGISTER --> VERIFY[Verify Email<br/>/verify-email]
    LOGIN --> AUTH{Authenticated?}
    AUTH -->|No| LOGIN
    AUTH -->|Yes| ROLE{User role}

    ROLE -->|External Reviewer| REVIEW_HOME[My Review Assignments<br/>/reviews]
    ROLE -->|All other roles| DASH[Dashboard<br/>/dashboard]

    REVIEW_HOME --> FLAG{Evaluator scoring enabled?}
    FLAG -->|Yes| REVIEW_QUEUE[Assigned papers and PDFs]
    FLAG -->|No - current config| ACCESS_CONFLICT[Route guard conflict<br/>reviewer cannot enter scoring page]

    DASH --> NAV[Role-aware sidebar navigation]
    ACCESS_CONFLICT -. requires feature or guard alignment .-> REVIEW_QUEUE

    classDef gated fill:#fff7ed,stroke:#f59e0b,stroke-dasharray:5 5,color:#92400e;
    class ACCESS_CONFLICT gated;
```

## 2. Main navigation hierarchy

```mermaid
flowchart LR
    NAV([Authenticated UI]) --> ADMINSEC[Administrative]
    NAV --> MGMT[Management]
    NAV --> SETTINGS[User Settings]

    subgraph ADMINISTRATIVE[Administrative section - hidden for External Reviewer]
      ADMINSEC --> DASH[Dashboard<br/>/dashboard]
      ADMINSEC --> RESEARCH[Research]
      RESEARCH --> ALL_RESEARCH[All Research<br/>/research]
      ALL_RESEARCH --> RESEARCH_DETAIL[Research Detail<br/>/research/:id]
      RESEARCH_DETAIL --> RESEARCH_EDIT[Edit Research<br/>/research/:id/edit<br/>A C F]
      ALL_RESEARCH --> NEW_SUBMISSION[New Submission<br/>/research/create<br/>F]
      ADMINSEC --> REQUIREMENTS[Set Requirements<br/>/research-requirements<br/>A D]
      ADMINSEC --> MY_REQ[My Requirements<br/>/research-output<br/>F]
      ADMINSEC --> PROFILE[My Profile<br/>role-specific profile]
      ADMINSEC --> FACULTY[Faculty Directory<br/>/faculty<br/>A]
      ADMINSEC --> MY_UPDATE[Research Update<br/>/my-update<br/>F]
      ADMINSEC --> CERTS[Certifications<br/>/certificates]
      ADMINSEC -. feature gated .-> COMPLIANCE[Compliance]
      COMPLIANCE -.-> OUTCOMES[Outcomes<br/>/compliance?view=outcomes]
      COMPLIANCE -.-> BUDGET[Budget<br/>/compliance?view=budget]
      COMPLIANCE -.-> ETHICS[Ethics<br/>/compliance?view=ethics]
    end

    subgraph MANAGEMENT[Management section]
      MGMT --> HEARING[Hearing and In-House<br/>A C]
      HEARING --> CALLS[Set Call Schedule<br/>/research/call<br/>A]
      HEARING --> SUBMISSIONS[View Submissions<br/>/reviews?view=submissions<br/>A C]
      HEARING --> ASSIGN[Assign Reviewers<br/>/reviews?view=assign<br/>A C]
      HEARING --> RESULTS[Results<br/>/reviews?view=results<br/>A C]
      MGMT --> MY_REVIEWS[My Review Assignments<br/>/reviews<br/>assigned reviewers]
      MGMT --> ME[Monitoring and Evaluation<br/>A S]
      ME --> ATTENTION[Needs Attention<br/>/needs-attention<br/>A S]
      ME --> CYCLES[Update Cycles<br/>/update-cycles<br/>A S]
      ME --> VERIFICATION[Verification<br/>/verification<br/>A S]
      ME --> MONITORING[M and E Dashboard<br/>/monitoring<br/>A]
      MGMT --> DSS[Decision Support<br/>/decision-support<br/>A C S D E]
      MGMT --> ANALYTICS[Analytics<br/>/reports<br/>A C S D E]
    end

    subgraph USER_SETTINGS[User Settings section]
      SETTINGS --> SYSCONFIG[System Configuration<br/>/system-configuration<br/>A]
      SYSCONFIG --> CAMPUSES[Campuses]
      SYSCONFIG --> SCHOOLS[Schools]
      SYSCONFIG --> PROGRAMS[Programs]
      SYSCONFIG --> PERIODS[Reporting Periods]
      SYSCONFIG --> RULES[Monitoring Rules]
      SYSCONFIG --> USERS[Users]
      SYSCONFIG --> CATEGORIES[Categories]
      SYSCONFIG --> FORMS[Form Options]
      SYSCONFIG --> INSTRUCTIONS[Form Instructions]
      SYSCONFIG -. feature gated .-> RUBRICS[Review Rubrics]
      SETTINGS --> NOTIFICATIONS[Notifications<br/>/notifications]
      SETTINGS --> ACCOUNT[Account Settings<br/>/settings<br/>not R]
      SETTINGS --> AUDIT[Audit Log<br/>/audit<br/>A D]
    end

    classDef gated fill:#f8fafc,stroke:#94a3b8,stroke-dasharray:5 5,color:#64748b;
    class COMPLIANCE,OUTCOMES,BUDGET,ETHICS,RUBRICS gated;
```

## 3. Research submission lifecycle navigation

```mermaid
flowchart TD
    FACULTY([Faculty]) --> CALL[View call and schedule]
    CALL --> CREATE[Create research submission<br/>/research/create]
    CREATE --> DRAFT[Draft]
    DRAFT --> SUBMIT[Submit]
    SUBMIT --> TYPE{Submission type}

    TYPE -->|Proposal| HEARING[Research Hearing queue]
    TYPE -->|Complete Paper| INHOUSE[In-House Review queue]

    HEARING --> ADMIN_REVIEW[Admin or Coordinator<br/>View Submissions]
    INHOUSE --> ADMIN_REVIEW
    ADMIN_REVIEW --> ASSIGN[Assign Reviewers]
    ASSIGN --> RESULT[Record Result]

    RESULT -->|Proposal approved| ONGOING[Ongoing Research]
    RESULT -->|Revision| REVISION[Return for Revision]
    RESULT -->|Rejected or deferred| CLOSED[Closed or Deferred]
    ONGOING --> UPDATES[Faculty Research Updates]
    UPDATES --> COMPLETE[Complete Paper submission]
    COMPLETE --> INHOUSE
    RESULT -->|Complete paper accepted| COMPLETED[Completed Research]
```

## 4. External reviewer creation and paper-access flow

```mermaid
flowchart TD
    ADMIN([Administrator]) --> ASSIGN_PAGE[Hearing and In-House<br/>Assign Reviewers]
    ASSIGN_PAGE --> ADD[Add External Reviewer]
    ADD --> ACCOUNT[Step 1 - Create Reviewer<br/>Name, institution, rank,<br/>username, initial password]
    ACCOUNT --> TAG[Step 2 - Tag Papers]
    TAG --> SCHEDULE{Select schedule}
    SCHEDULE -->|Research Hearing| PROPOSALS[Show proposal submissions<br/>matching year and quarter]
    SCHEDULE -->|In-House Review| PAPERS[Show complete papers<br/>matching year and quarter]
    PROPOSALS --> SELECT[Select papers and due date]
    PAPERS --> SELECT
    SELECT --> VALIDATE{Server validation}
    VALIDATE -->|Mismatch or closed stage| ERROR[Reject assignment]
    VALIDATE -->|Valid| ASSIGNED[Create review assignments]
    ASSIGNED --> ACCESS[Step 3 - Give Access<br/>Copy login link, username,<br/>and initial password]
    ACCESS --> REVIEWER([External Reviewer])
    REVIEWER --> LOGIN[Login with admin-provided credentials]
    LOGIN --> MY_ASSIGN[My Review Assignments]
    MY_ASSIGN --> OPEN[Review PDF and Score]
    OPEN --> OWNERSHIP{Assignment belongs<br/>to logged-in reviewer?}
    OWNERSHIP -->|No| DENY[Access denied]
    OWNERSHIP -->|Yes| PDF[View assigned PDF]
    PDF --> SCORE[Complete score sheet]
    SCORE --> SUBMIT_REVIEW[Submit review]
    SUBMIT_REVIEW --> RESULTS[Admin sees review result]

    classDef gated fill:#fff7ed,stroke:#f59e0b,stroke-dasharray:5 5,color:#92400e;
    class MY_ASSIGN,OPEN,OWNERSHIP,DENY,PDF,SCORE,SUBMIT_REVIEW gated;
```

## 5. Role navigation summary

| Navigation area | A | C | F | S | D | E | R |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Dashboard and research register | Yes | Yes | Yes | Yes | Yes | Yes | No |
| Create research submission | No | No | Yes | No | No | No | No |
| Hearing and In-House management | Yes | Yes | No | No | No | No | No |
| Create external reviewer | Yes | No | No | No | No | No | No |
| Assigned-reviewer workspace | Gated* | Gated* | Gated* | Gated* | Gated* | Gated* | Gated* |
| Monitoring and verification | Yes | No | No | Yes | No | No | No |
| Decision support and analytics | Yes | Yes | No | Yes | Yes | Yes | No |
| System configuration | Yes | No | No | No | No | No | No |
| Audit log | Yes | No | No | No | Yes | No | No |
| Notifications | Yes | Yes | Yes | Yes | Yes | Yes | Yes |

\* The assigned-reviewer destination is implemented, but the current `evaluatorScoring: false` route configuration limits `/reviews` to administrators and coordinators in management mode. Align the feature flag and route guard before treating reviewer scoring as active in production.

## Current feature-gate status

| Feature | Current value | UI impact |
|---|---:|---|
| Evaluator scoring | Off | Review rubrics and normal reviewer scoring navigation are hidden; external-reviewer route access conflicts with the intended login flow. |
| Chat | Off | Chat page and chat widget are hidden. |
| Outcome indicators | Off | Indicator readings are hidden; milestones remain. |
| Compliance | Off | Compliance navigation is hidden. |
| Ethics | Off | Ethics navigation is hidden. |
| Budget | Off | Budget navigation is hidden. |
