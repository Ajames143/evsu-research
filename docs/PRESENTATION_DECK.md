# EVSU RMEIMS — Presentation & Defense Deck (12 Slides)
## Research Monitoring and Evaluation Information Management System for Eastern Visayas State University

> **Institutional Affiliation:** Eastern Visayas State University – Tanauan Campus  
> **Presenters:** Cubilla, Aaron James · Garcia, John Michael B. · Salapang, Kim Christian C.  
> **Scope:** 6 Campuses (Tacloban Main, Tanauan, Ormoc, Carigara, Burauen, Dulag) · 5 User Roles  
> **Format:** **12 Slides Only — 100% Grounded in UI-Visible Pages & Workflows**  
> **Tech Stack:** React 18 SPA (Vite, CSS Custom Properties), Node.js / Express 4 REST API, MySQL 8 Database

---

## 📑 Slide Overview (1 to 12)

```mermaid
flowchart LR
    S1["1. Title & Cover"] --> S2["2. Problem Statement"]
    S2 --> S3["3. Objectives of the Study"]
    S3 --> S4["4. Solution Overview (Part 1)"]
    S4 --> S5["5. Solution Overview (Part 2)"]
    S5 --> S6["6. Research Gap Analysis"]
    S6 --> S7["7. Methodology (ADDIE + Agile)"]
    S7 --> S8["8. System Architecture"]
    S8 --> S9["9. Key Research Workflow"]
    S9 --> S10["10. Significance (Operational)"]
    S10 --> S11["11. Significance (Institutional)"]
    S11 --> S12["12. Thank You & Panel Q&A"]
```

---

## Slide 1: Title Slide (Cover)
* **Title:** Project RMEIMS
* **Subtitle:** Research Monitoring and Evaluation Information Management System for Eastern Visayas State University
* **Institutional Header:** Eastern Visayas State University – Tanauan Campus
* **Scope Badge:** 6 Campuses · 5 User Roles
* **Presenters:**
  - Cubilla, Aaron James
  - Garcia, John Michael B.
  - Salapang, Kim Christian C.
* **Visual Theme:** EVSU Crimson/Maroon background (`#7A1C28`), clean gold/warm ochre typography, minimalist university crest placement.
* **Presenter Notes / Script:**
  > *"Good day, distinguished members of the panel, university administrators, and faculty colleagues. We are proud to present Project RMEIMS—the Research Monitoring and Evaluation Information Management System for Eastern Visayas State University. This platform transitions EVSU from fragmented paper routing and manual spreadsheets into a unified, transparent, and policy-driven digital research governance ecosystem across all six EVSU campuses."*

---

## Slide 2: Problem Statement
* **Header:** Problem
* **01 — Manual, Paper-Based Research Records & Campus Silos:**
  - Physical submission packets, manual endorsement routing, and isolated spreadsheets scattered across 6 external campuses.
  - High risk of lost documents, lack of institutional memory, and uncoordinated call intake.
* **02 — Opaque Hearing & Review Coordination:**
  - Zero real-time visibility for faculty proponents into review stages, evaluation bottlenecks, or coordinator actions.
  - Unsynchronized reviewer assignments, manual tabulation of hearing results, and lack of an automated call calendar.
* **03 — Disconnected Output Verification, Rank Compliance & Certification:**
  - Faculty-reported publications and IP assets lack a centralized evidence-verification queue before counting toward institutional credentials.
  - Inability to benchmark faculty research commitments against academic rank quotas (NBC 461 / SUC Leveling).
  - Slow, manual paper processing of official research certificates required for faculty promotion and tenure.
* **Presenter Notes / Script:**
  > *"State Universities and Colleges face three persistent administrative bottlenecks: first, paper-heavy, decentralized recordkeeping that causes lost documentation across external campuses; second, an opaque peer review process where researchers have no real-time visibility into their submission status; and third, the absence of centralized verification queues for research outputs, automated rank compliance tracking, and streamlined research certification."*

---

## Slide 3: Objectives of the Study
* **Header:** Objectives of the Study
* **General Objective:**
  - To develop a web-based Research Monitoring and Evaluation Information Management System (RMEIMS) for Eastern Visayas State University to streamline research intake, monitor review workflows, verify outputs, and track institutional compliance.
* **Specific Objectives (1 to 6 — Aligned with UI Modules):**
  1. **Manage Multi-Track Research Intake:** Automate ingestion for both R&D Proposals (with dean endorsements) and In-House Review Completed Papers with DOST survey integration and 17 UN SDG cataloging.
  2. **Implement Automated Cycle Scheduling & Submission Gates:** Enforce scheduled call windows (Q1–Q4), activity date ranges, deadline countdowns, and atomic submission gates.
  3. **Orchestrate Hearing & In-House Review Coordination:** Provide structured review queues, panel seating interfaces, and official outcome recording (Approve, Revision, Reject).
  4. **Establish Evidence Verification & "Needs Attention" Monitoring:** Build an ORME Verification Queue to validate faculty-reported outputs and a proactive queue to flag stalled research.
  5. **Automate Academic Rank Compliance & Period Clearance:** Benchmark faculty output commitments against configurable rank quotas (Instructor to Professor II) and compute period clearance verdicts.
  6. **Empirical Evaluation & Certification:** Automate computer-generated Research Certificates with unique IDs and evaluate system usability using ISO 9241-210:2019 and the Technology Acceptance Model (TAM).
* **Presenter Notes / Script:**
  > *"Our primary objective is to deliver an end-to-end research governance platform. The six specific objectives systematically address each phase of the research lifecycle: dual-track digital intake, scheduled call management, review coordination, output evidence verification, academic rank compliance with period clearance, and automated research certification with empirical ISO/TAM evaluation."*

---

## Slide 4: Proposed Solution (Part 1: Intake & Review Operations)
* **Header:** Solution
* **1. Secure Multi-Campus Access:**
  - Role-based access control across 6 EVSU campuses for 5 user roles (Admin, Coordinator, Faculty, Staff, Director) with institutional `@evsu.edu.ph` domain verification and secure session management.
* **2. Research Hub & Dual-Track Digital Intake (`/research/hub`):**
  - **Track A (R&D Proposals):** Proponent metadata, dean endorsement PDF, and reference code `PROP-YYYY-QX-XXXX`.
  - **Track B (Completed Papers):** Integrates DOST National R&D Survey metrics (qualifications, discipline, % time in R&D, funding sources & amounts in PHP) and reference code `CP-YYYY-QX-XXXX`.
  - **Universal SDG Engine:** Interactive classification of all 17 UN Sustainable Development Goals with cascading target drill-down + Waray Culture and the Arts priority.
* **3. Hearing & In-House Review Management (`/research/call` & `/reviews`):**
  - Automated Call Calendar for Q1–Q4 cycles with dynamic countdowns.
  - Review queue displaying submissions awaiting action, panel seating interface for eligible reviewers, and official hearing results recording.
* **Presenter Notes / Script:**
  > *"RMEIMS is built upon comprehensive operational pillars. First, secure multi-campus access tailored to five user roles. Second, our Research Hub provides dual-track intake: Track A handles R&D proposals with dean endorsements, while Track B captures completed studies with complete DOST survey compliance and UN SDG mapping. Third, the Hearing and Review module allows coordinators to schedule calls, assign review panels, and record official results."*

---

## Slide 5: Proposed Solution (Part 2: M&E, Verification & Certification)
* **Header:** Solution
* **4. Output Evidence Verification & "Needs Attention" Queue:**
  - **Verification Queue (`/verification`):** Centralized evidence check for faculty-reported publications, presentations, tech transfer, commercialization, and policies. Only verified records count in university statistics; bars self-verification.
  - **Needs Attention Queue (`/needs-attention`):** Proactively highlights research requiring follow-up (ORME backlog vs. faculty follow-up), longest-waiting first.
* **5. Faculty Update Cycles & Progress Tracking (`/update-cycles` & `/my-update`):**
  - ORME initiates periodic progress calls; faculty receive alert badges in their sidebar to log active milestones and completion percentages.
* **6. Academic Rank Compliance, Clearance & Certification:**
  - **Research Requirements (`/research-requirements`):** Configurable rank threshold matrix (Instructor I to Professor II), university-wide 5-way compliance matrix, and automated period clearance verdicts.
  - **Research Certification (`/certificates`):** Automated requests, administrative approvals, and printable digital certificates with unique verification IDs and instant PDF downloads.
* **Presenter Notes / Script:**
  > *"Continuing our solution: fourth, the Evidence Verification Queue ensures that reported publications and IP assets are validated before counting in institutional credentials, while 'Needs Attention' flags stalled projects. Fifth, periodic update cycles track active research milestones. Sixth, our Academic Rank Compliance Engine tracks NBC 461 quotas, computes faculty clearances, and issues computer-generated research certificates."*

---

## Slide 6: Research Gap & Comparative Analysis
* **Header:** Research Gap
* **Comparative Evaluation Matrix:**
  | System | Solves | Missing |
  |---|---|---|
  | **DPMIS (DOST)** | National grant funding & external proposals | No multi-campus SUC governance, no internal rank quotas, no clearance |
  | **OPTIS** | Single-university review tracking | No multi-campus filtering, no dual-track intake, no verification queue |
  | **SPMS** | Departmental project dashboards | No institutional review workflows, no SUC rank benchmarking |
  | **DSpace 7** | Post-publication archiving | No proposal intake, no call calendars, no hearing coordination |
  | **OJS** | Editorial journal peer review | Not built for institutional research administration, rank quotas, or clearances |
  | **EVSU RMEIMS** | **Unified Multi-Campus SUC Governance** | **Fully Integrates Dual Intake, Call Schedules, Verification, Rank Compliance & Certification** |
* **Key Conclusion:**
  > *"No available system is designed for multi-campus use in a Philippine SUC's research office. RMEIMS fills that gap."*
* **Presenter Notes / Script:**
  > *"When comparing RMEIMS against existing platforms, a critical gap is evident: DOST DPMIS focuses solely on national grants; DSpace is a passive repository; OJS serves journal publishing. None provide multi-campus SUC governance, dual-track intake, evidence verification queues, and automated rank clearance. RMEIMS fulfills these exact requirements."*

---

## Slide 7: Methodology: ADDIE + Agile Framework
* **Header:** Methodology: ADDIE + Agile
* **01 — Analysis:**
  - Stakeholder interviews with EVSU Research Directors, Campus Coordinators, and faculty researchers.
  - Review of institutional research manuals, NBC 461 guidelines, SUC Leveling instruments, and DOST survey requirements.
* **02 — Design:**
  - UI wireframes and pure CSS design token system for fast rendering and institutional aesthetics.
  - Data Flow Diagrams (DFDs), Finite State Machine (FSM) workflows, and 3NF relational database schema design.
* **03 — Development:**
  - Iterative full-stack sprints: Layered REST architecture in Node.js/Express 4, React 18 Single Page Application with Vite, and MySQL 8 database.
* **04 — Implementation:**
  - Multi-campus deployment, account seeding with 46 verified faculty roster members, and pilot orientation across colleges.
* **05 — Evaluation:**
  - Usability testing using ISO 9241-210:2019 human-centered design standards, Technology Acceptance Model (TAM) survey evaluation, and automated end-to-end testing suites.
* **Presenter Notes / Script:**
  > *"We combined the structured ADDIE framework with Agile iterative sprints. Stakeholder consultations directly informed the user experience, followed by component-driven UI design, layered backend development, multi-campus pilot deployment, and empirical ISO 9241 and TAM usability evaluations."*

---

## Slide 8: System Architecture
* **Header:** System Architecture
* **Client Layer:**
  - React 18 SPA · Vite 5 · Pure **CSS Custom Properties (CSS Design Tokens — *no Tailwind CSS*)** · Role-tailored dashboards · Chart.js visual analytics · FontAwesome icons · html2pdf.js certificate generation.
* **API / Server Layer:**
  - Node.js + Express 4 REST API · Layered Architecture: `routes/` ➔ `controllers/` ➔ `services/` ➔ `repositories/` · JWT authentication with `httpOnly` secure cookies · Socket.IO real-time notification push · node-cron automated background tasks.
* **Data Layer:**
  - MySQL 8.0 · 3NF normalized schema · **40+ relational tables across 94 migrations** · ACID transactions with row-level locking · Strict foreign key referential integrity (`CASCADE`, `RESTRICT`, `SET NULL`).
* **Presenter Notes / Script:**
  > *"Our system architecture enforces a clean separation of concerns across three tiers: a lightweight React 18 client styled using pure CSS design tokens; an Express 4 REST API strictly separating routes, controllers, services, and repositories; and a normalized MySQL 8 data layer spanning over 40 relational tables backed by ACID transaction safety."*

---

## Slide 9: Key Workflow: Research Lifecycle & Review Flow
* **Header:** Key Workflow: Research Lifecycle & Review
* **Process Sequence Flow:**
  ```text
  Call Window Published (/research/call) 
      ➔ Dual-Track Intake (Proposals or Complete Papers + SDGs) 
      ➔ Review Queue & Panel Assignment (/reviews) 
      ➔ Official Hearing Results Recorded (Approve / Revise / Reject) 
      ➔ Output Dissemination & Evidence Verification (/verification) 
      ➔ Faculty Clearance & Digital Certification (/certificates)
  ```
* **Why It Matters:**
  - **Submission Gating:** Form automatically verifies active call windows, mandatory dean endorsements, and DOST survey fields.
  - **Accountability in Review:** Coordinators select verified faculty reviewers and record official hearing resolutions with timestamped remarks.
  - **Evidence-Backed Output:** Faculty-reported publications, presentations, and IP must be validated in the Verification Queue before contributing to institutional clearance.
* **Presenter Notes / Script:**
  > *"This flowchart demonstrates the end-to-end operational lifecycle: from publishing the quarterly call window and submitting proposals with dean endorsements, to coordinator panel seating, official hearing outcome recording, evidence verification of reported outputs, and automated faculty clearance and research certification."*

---

## Slide 10: Significance of the Project (Operational Stakeholders)
* **Header:** Significance of the Project
* **1. ADMIN (RMEO Head & University Directors):**
  - Unified operational platform for managing call schedules across 6 campuses.
  - Centralized evidence verification queue and real-time monitoring of stalled projects via "Needs Attention".
  - Instant compliance reporting benchmarking faculty productivity against NBC 461 and SUC Leveling quotas.
* **2. Faculty & Researchers:**
  - Streamlined digital intake with automated UN SDG mapping.
  - Real-time review status transparency, personalized rank commitment card on the dashboard, and periodic update alerts (`/my-update`).
  - Frictionless issuance of verified research certificates for tenure and promotion.
* **3. Campus Research Coordinators:**
  - Decentralized tools to manage call calendars, inspect incoming submissions, seat review panels, and record official hearing results.
  - Access to college-level Decision Support analytics to identify research bottlenecks.
* **Presenter Notes / Script:**
  > *"The operational significance of RMEIMS impacts every level: providing administrators with centralized oversight across all six campuses, giving faculty researchers complete review transparency and rapid certification, and equipping campus coordinators with decentralized evaluation and decision-support tools."*

---

## Slide 11: Significance of the Project (Institutional & Community Impact)
* **Header:** Significance of the Project
* **1. Eastern Visayas State University (EVSU):**
  - Stronger institutional research capacity and verified data integrity across all 6 campuses.
  - Automated alignment with national standards (NBC 461, SUC Leveling, CHED normative funding).
  - Eliminates paper loss, accelerates review turnaround times, and ensures audit readiness under COA and AACCUP accreditations.
* **2. Academic Research Community:**
  - Establishes a practical, scalable, and secure reference model of electronic research administration tailored for Philippine State Universities and Colleges.
  - Demonstrates how digital governance can bridge multi-campus geographic dispersion with accountability.
* **Presenter Notes / Script:**
  > *"Institutionally, RMEIMS elevates EVSU's research capacity, guarantees data integrity for CHED evaluations, and optimizes university-wide productivity. For the broader academic community, it delivers a proven, scalable blueprint for electronic research governance across Philippine higher education."*

---

## Slide 12: Thank You & Panel Q&A
* **Header:** Thank You & God bless
* **Center Branding:** **RMEIMS**
* **Eastern Visayas State University — Tanauan Campus**
* **Presenter Team:**
  - **Cubilla, Aaron James**
  - **Garcia, John Michael B.**
  - **Salapang, Kim Christian C.**
* **Institutional Contact:** Research Monitoring & Evaluation Office (RMEO), EVSU
* **Closing Prompt:**
  > *"We warmly welcome questions, insights, and recommendations from our distinguished panel of evaluators."*
* **Presenter Notes / Script:**
  > *"Thank you very much for your time and attention. We are now eager to address any questions, feedback, or recommendations from our esteemed panel."*
