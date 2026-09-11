# 🎬 EVSU RMEIMS Live Demonstration & Defense Script

> **Official Title:** Eastern Visayas State University — Research Monitoring & Evaluation Information Management System (RMEIMS)  
> **Target Audience:** Academic Defense Panel, University Research Council, IT Evaluators  
> **Format:** 2-Screen Side-by-Side Live System Run (Faculty Proponent vs. Coordinator / Director)  
> **Estimated Runtime:** 20–25 minutes + Panel Q&A  

> ⚠️ **Integrity Note:** Every capability, workflow, and metric presented in this demonstration script has been directly verified against the active source code and live database schema. Please follow the script closely and review the *What NOT to Say* section to avoid unverified overclaims during panel questioning.

---

## 📋 Pre-Demo Preparation Checklist

| # | Item | Execution Details |
|---|---|---|
| 1 | **Application Servers** | Ensure backend is live at `http://localhost:3001` and Vite frontend is running at `http://localhost:5173`. |
| 2 | **Database Migrations** | Run `cd server && node migrations/migrate.js` (requires migration `065` for the mandatory Voucher / Receipt No. field). |
| 3 | **Database Cleanup** | Remove any test categories (such as `"ZZ Claude Smoke Test"`) from the active database before presenting. |
| 4 | **Sample Files** | Prepare two clean PDF documents on the desktop following university naming conventions:<br/>1. `Amida_CBA_FloodRiskModeling_Proposal.pdf`<br/>2. `Amida_CBA_FloodRiskModeling_Endorse.pdf` |
| 5 | **Verify Compliance Card** | Log in as `daniel.amida@evsu.edu.ph` to ensure the **"Research Output Commitment"** hero card renders with Associate Professor II quotas. |
| 6 | **Browser Arrangement** | Set up a 50/50 split-screen layout (Left Window: Faculty Researcher; Right Window: Research Coordinator / Director). |

### 🔑 Verified Demonstration Accounts

| Window | Mode | Email | Role & Profile |
|---|---|---|---|
| **Left Screen (50%)** | Regular Browser | `daniel.amida@evsu.edu.ph` | **Faculty Researcher** — Associate Professor II, College of Business Administration |
| **Right Screen (50%)** | Incognito / Edge | `jeffrey.negros@evsu.edu.ph` | **Research Coordinator** — Reviews, Approvals, Budget Execution |
| *Alternate (Right)* | Incognito | `roseanna.refuerzo@evsu.edu.ph` | **Research Director** — Strategic Oversight, Compliance Matrix |
| *Alternate (Right)* | Incognito | `jastenkenneth.trecene@evsu.edu.ph` | **System Administrator** — Form Options, Audit Trail |

> 📌 **Key Detail:** Dr. Daniel Amida belongs to the **College of Business Administration (CBA)**, not Engineering. Ensure institutional references remain accurate.

---

## 🗺️ Demonstration Architecture & Lifecycle Flowchart

```mermaid
flowchart LR
    A["Act 1: Strategic Governance<br/>(Rank Quotas & Q3 Call Window)"] --> B["Act 2: Proponent Journey<br/>(Compliance Card & SDG Engine)"]
    B --> C["Act 3: Hearing & Peer Review<br/>(Stage Gate → Panel → Rubric)"]
    C --> D["Act 4: Post-Approval M&E<br/>(Ethics & BUR Tracker)"]
    D --> E["Act 5: Dissemination & IP<br/>(Publications & Tech Transfer)"]
    E --> F["Act 6: Executive Analytics<br/>(Reports & Audit Trail)"]
    F --> G["Act 7: Real-Time Sync<br/>(Socket.IO Reactive Push)"]
```

---

## ⏱️ Act 0: The Executive Hook & System Overview (1–2 Minutes)

> **Objective:** Establish immediately that RMEIMS is a comprehensive research governance engine rather than a passive file repository.

* **Screen Setup:** Both Left (Faculty) and Right (Coordinator) windows are open to their respective Dashboards.
* **Spoken Presentation Script:**

> *"Good Morning Everyone, I am here to present the **Research Monitoring and Evaluation Information Management System (RMEIMS)**.*
>
> *First, to have an overview of the system:*
>
> *The Research Monitoring & Evaluation Information Management System (RMEIMS) is not merely a document repository or a 'digital filing cabinet.' It is an end-to-end research governance platform that monitors and manages the complete research lifecycle.*
>
> *In traditional university research administration, institutional portals often devolve into passive storage where faculty simply upload PDFs. The actual governance—monitoring annual faculty research quotas based on academic rank, tracking UN SDG alignments, enforcing multi-stage peer reviews, administering research ethics clearances, monitoring live budget utilization rates against COA guidelines, and compiling accreditation reports—still happens through fragmented spreadsheets, paper routing slips, and manual coordination.*
>
> *EVSU RMEIMS replaces that fragmented workflow with a unified, policy-driven digital ecosystem. Today, we will demonstrate this system through a live, side-by-side run: on the left, a Faculty Proponent; on the right, the Research Directorate and Evaluation Panel."*

---

## ⏱️ Act 1: Strategic Governance & Institutional Policy Setup
> **Screen:** Right Window (Research Director / Admin)  
> **Routes:** `/research-requirements` ➔ `/research/call`

### Step 1.1: Academic Rank Thresholds (`/research-requirements`)

1. In the **Right Window**, navigate to **Research Requirements** in the sidebar.
   > ⚠️ *Access Control Note:* This route is strictly restricted to **Admin** and **Director** roles. If logged in as `jeffrey.negros` (Coordinator), switch to `roseanna.refuerzo` (Director) or `jastenkenneth.trecene` (Admin) to view this page.
2. Highlight the configurable institutional threshold matrix seeded into the database:

   | Academic Rank | Research Proposals | Publications | Completed Papers |
   |---|:---:|:---:|:---:|
   | Instructor I / II / III | 1 | 0 | 0 |
   | Assistant Professor I / II / III | 1 | 1 | 0 |
   | Associate Professor I | 2 | 1 | 0 |
   | **Associate Professor II** *(Daniel Amida)* | **2** | **1** | **1** |
   | Professor I | 2 | 2 | 1 |
   | Professor II | 3 | 2 | 1 |

3. **What to Say:**
   > *"Institutional research expectations at EVSU are anchored to academic ranks, adhering to NBC 461 and SUC Leveling guidelines. These thresholds are fully configurable by the Research Monitoring & Evaluation Office through the administrative interface. When university policy evolves, parameters are updated directly without requiring code changes or database migrations."*

### Step 1.2: The Cycle Call for Proposals (`/research/call`)

1. In the sidebar, click on **Calendar** (labeled **"Call for Proposals"** when viewed by Faculty).
2. Point out the active **Q3 2026 Call Window** — submission deadline **October 31, 2026**, accepting both **R&D Proposals** and **In-House Review (Complete Papers)**.
3. Show the host campus, cycle badges, activity date range, and dynamic countdown badge.
4. **What to Say:**
   > *"Faculty cannot submit proposals arbitrarily without an active, published call window. The submission form dynamically validates against active cycles; if no call is open, the form remains securely locked. This prevents uncoordinated submissions and guarantees that every research project is tied to an authorized academic quarter."*

---

## ⏱️ Act 2: The Proponent Journey & Submission Gate
> **Screen:** Left Window (Faculty Proponent — Dr. Daniel Amida)  
> **Routes:** `/dashboard` ➔ `/research/create`

### Step 2.1: Research Output Commitment Hero Card (`/dashboard`)

1. Switch attention to the **Left Window** (logged in as `daniel.amida@evsu.edu.ph`).
2. Point out the hero overview card at the top of the Faculty Dashboard:
   > **Exact UI Heading:** `Research Output Commitment — Associate Professor II (2026)`
3. Present the **three metric rows** corresponding to the rank threshold:
   - **Research Proposals** — Target: 2
   - **Publications** — Target: 1
   - **Completed Papers** — Target: 1
4. Point out the dynamic status badges:
   - Overall badge: **"In Progress (1 of 3 Complete)"** or **"Annual Quota Met"**
   - Individual metric badges: **"Met"** or **"2 more needed"**
5. **Interactive Demonstration — Clickable Metric Tiles:**
   - Hover over the **"Research Proposals"** tile to display the micro-animation lift effect.
   - Click the tile: it routes directly to the researcher's filtered proposals list (`/research`).
   - *(Publications routes to `/publications`; Completed Papers routes to `/research?stage=completed`).*
6. **What to Say:**
   > *"Upon logging in, the faculty member immediately sees their real-time standing against university commitments. This is not a static graphic—each metric card is an interactive query interface that links directly to the underlying submitted and approved records."*

> ⚠️ *Technical Note:* Faculty members do not have a "View Requirements" button because `/research-requirements` is restricted to executive roles. The compliance card itself provides their personalized view.

### Step 2.2: Proposal Formulation & Client Input Fields (`/research/create`)

1. Click **New Submission** and select **R&D Proposal**.
   - The page header updates to **"EVSU R&D Proposal Submission"**.
   - Notice the institutional banner: **"Submitting to R&D Proposal · Q3 2026"**.
2. **Form Instructions Card:**
   - Point out the numbered guidelines loaded dynamically from `site-settings` (Migration `053`). Administrators can update submission instructions and Google Drive template links directly from the settings panel.
3. **Walk through the exact client input fields and labels:**

#### A. Research Project Metadata
- **Field Label:** `Research Title *`
  - *Input Value:* `AI-Driven Flood Risk Predictive Modeling for Eastern Visayas Coastal Basins`
  - *Placeholder:* `Enter the full title of your research`

#### B. Document Uploads & Magic-Byte Verification
- **Card Title:** `R&D Proposal *`
  - *Instruction & Sample:* `Naming sample: Carnice_CAS_Radiocarbonanalysis`
  - *File Input:* Upload `Amida_CBA_FloodRiskModeling_Proposal.pdf`.
- **Card Title:** `Endorsement from College Dean / External Campus Director (PDF) *`
  - *Instruction & Sample:* `Naming sample: Carnice_CAS_Radiocarbonanalysis_Endorse`
  - *File Input:* Upload `Amida_CBA_FloodRiskModeling_Endorse.pdf`.
  - *Technical Highlight:* The server does not merely check the file extension; it validates the **magic bytes** (`0x25 0x50 0x44 0x46`) to ensure true PDF formatting and reject masqueraded executables.

#### C. Presenter Details
- **Field Label:** `Name of Presenter *` ➔ Select `Daniel Amida` from the verified faculty directory dropdown.
- **Field Label:** `Campus of Presenter *` ➔ Select `Tacloban Campus`.
- **Field Label:** `College of Presenter *` ➔ Select `College of Business Administration`.
- **Field Label:** `Proponents (optional)` ➔ Enter co-investigator names (e.g., `Engr. Maria Santos, Dr. Roberto Cruz`).

#### D. UN Sustainable Development Goals (SDG) Engine
- **Card Title:** `Sustainable Development Goal`
  - Open the interactive SDG selector containing all **17 UN Sustainable Development Goals**.
  - Select **SDG 13: Climate Action** (or **SDG 11: Sustainable Cities and Communities**).
  - Show the dynamic cascading drill-down: it immediately reveals verified UN targets and indicator codes (e.g., Target `13.1` — *Strengthen resilience and adaptive capacity to climate-related hazards*, Indicator `13.1.1`).
  - *Institutional Context:* For In-House Reviews, the system also features an 18th regional priority: **Waray Culture and the Arts**.

#### E. Institutional Classifications
- Show the three administrative classification sections:
  - **Cluster** (e.g., *Information and Communications Technology / Smart Systems*)
  - **Priority Agenda** (e.g., *Disaster Risk Reduction and Climate Change Adaptation*)
  - **Socioeconomic Objective** (e.g., *Environmental Protection and Natural Hazard Mitigation*)
  - All options are loaded from the admin-managed dynamic catalogue (`/form-options`).

---

### 💡 Alternative Track Overview: EVSU In-House Review (Complete Paper)

If the panel inquires about submitting a finished study rather than a proposal, explain the **In-House Review Form** and its DOST survey integration:

| Client Field Label | Input Type & Validation | Institutional Purpose |
|---|---|---|
| `Start Date of Study *` | Date Picker | Project timeline verification |
| `Completion Date of Study *` | Date Picker ("If on-going, indicate today") | Validates completion window |
| `On-going? *` | Radio: `Yes` / `No` | Tracks ongoing vs completed status |
| `Published? *` | Radio: `Yes` / `No` | Best Paper Award eligibility filter |
| `Presenter #{n} *` | Dynamic Select (Add/Remove Presenter) | DOST Survey on R&D Human Resources |
| `Highest Qualifications *` | Radio: Doctoral, Master, Bachelor, etc. | DOST National S&T Survey Compliance |
| `Area of Specialization/Discipline *` | Radio: Natural Science, Engineering, etc. | SUC Leveling S&T Field Attribution |
| `Estimated % of Time Spent in R&D *` | Radio: `100%` down to `10%` | Full-Time Equivalent (FTE) Calculation |
| `Source of Funding *` | Radio: Institutional/GAA, DOST, CHED, etc. | External vs Internal Funding Ratio |
| `Source of Funding, how much in PHP?` | Numeric Input per source | DOST R&D Expenditure Reporting |
| `Type of Research *` | Radio: Basic, Applied, Experimental | CHED / DOST R&D Categorization |
| `URDEA Agenda *` | 18 Agendas (incl. Waray Culture & Arts) | EVSU Strategic Research Agenda |

---

### Step 2.3: The Atomic Submission Gate

1. Demonstrate form validation: attempt to click **Submit Proposal** without the mandatory Endorsement PDF to display the inline alert banner:
   > *"Not ready to submit yet: Attach the endorsement PDF from the college dean / external campus director."*
2. Attach `Amida_CBA_FloodRiskModeling_Endorse.pdf` and click **Submit Proposal**.
3. **What to Say:**
   > *"Before accepting any submission, the backend executes the `findMissingForSubmission` validator within a strict database transaction. It comprehensively verifies the proponent profile, active cycle window, research title, author team, presentation details, and mandatory endorsements. If any validation fails, the entire transaction rolls back cleanly."*
4. Point out the automatically generated **Reference Code**:
   > **Example Reference Code:** `PROP-2026-Q3-0042`  
   > *(Structure: `PROP` for proposal or `CP` for complete paper, Fiscal Year `2026`, Cycle `Q3`, Sequential ID `0042`).*
5. **What to Say:**
   > *"Reference codes are minted once at the moment of submission inside a row-locked transaction. Even under concurrent submissions from dozens of faculty members, code collisions are mathematically impossible, and the identifier remains permanently immutable throughout the research lifecycle."*

---

## ⏱️ Act 3: Research Hearing & Peer Review Governance
> **Screen:** Right Window (Research Coordinator — Jeffrey Negros)  
> **Routes:** `/reviews` ➔ `/research/:id`

> 🚨 **Critical Process Sequence:** Under system business rules, an evaluation panel cannot be seated while a proposal is in `submitted` status. The server returns HTTP 409 (*"A panel can only be seated once the review has started"*). Therefore, opening the hearing must occur first.

### Step 3.1: Opening the Hearing via Stage Gate

1. In the **Right Window**, open **Reviews** (`/reviews`) and click on the newly submitted proposal to navigate to its detail page (`/research/:id`).
2. Point out the **6-Stage Lifecycle Stepper** at the top of the page:
   ```
   Draft ➔ Submitted ➔ Research Hearing ➔ Approved ➔ Ongoing ➔ Completed
   ```
   *(For completed papers, Stage 3 dynamically displays as **In-House Review**).*
3. Click the dynamic stage gate button: **"Start Research Hearing"**.
4. **What to Say:**
   > *"Submission types maintain isolated evaluation tracks. R&D proposals progress through formal Research Hearings, while completed papers route through In-House Reviews. Cross-routing is strictly prevented by the Finite State Machine in our application service layer."*

### Step 3.2: Reviewer Pool & Automated Conflict of Interest Detection

1. Return to the **Reviews Queue** (`/reviews`) where the **"Assign Panel"** action button is now enabled.
2. Click **Assign Panel** to open the panel seating modal.
3. **Technical Highlight:**
   > *"The institutional reviewer pool consists of **26 eligible academic evaluators**, including **24 verified senior faculty mentors**, plus the administrator, coordinator, and director. The system automatically inspects every assignment for conflict of interest."*
4. Point out the two-tier Conflict of Interest (COI) engine:
   - 🔴 **Hard Block:** The lead proponent or any listed co-investigator is permanently barred from being assigned (HTTP 409 rejection).
   - 🟡 **Soft Warning:** Reviewers sharing the same academic department are flagged with a visual advisory alert, allowing the chair discretion when cross-departmental panels are constrained.
5. Select eligible panelists and confirm assignment.

### Step 3.3: Versioned Rubric Scoring & Evaluation Sheet

1. Open the scoring modal. Display the active **"EVSU Research Hearing Rubric 2026"**:

   | Criterion | Weight | Score Range | Evaluation Focus |
   |---|:---:|:---:|---|
   | **Relevance and Significance** | 25% | 0–10 | Alignment with regional needs & institutional priorities |
   | **Objectives and Research Design** | 25% | 0–10 | Methodological rigor and scientific validity |
   | **Feasibility and Timeline** | 20% | 0–10 | Work plan, resource availability, and milestones |
   | **Budget Justification** | 15% | 0–10 | Cost-efficiency and compliance with procurement rules |
   | **Expected Output and Impact** | 15% | 0–10 | Publications, IP potential, and community impact |

2. Enter criterion scores (0–10). Show that the system dynamically calculates the **weighted composite score** in real time.
3. Highlight the automated advisory decision bands:
   - **Score ≥ 80%:** *Recommend Approval*
   - **Score ≥ 60%:** *Recommend Revision*
   - **Score < 60%:** *Substantial Revision Required*
4. Submit the evaluation.
5. **What to Say:**
   > *"There is a deliberate separation of duties: individual panel members submit independent, scored evaluations that do not directly alter the proposal state. The Panel Chair or Director synthesizes these scores to render the institutional decision. Furthermore, rubrics are strictly versioned. Once scores are recorded, the rubric is locked; any criteria modifications fork a new version to preserve historical audit validity."*

### Step 3.4: Panel Decision & Quorum Enforcement

1. Open the Decision modal and review the action options:
   - `Approve`
   - `Request Revision`
   - `Mark Ongoing`
   - `Mark Completed`
2. **Explain Quorum Enforcement:**
   > *"The system enforces a minimum reviewer quorum before an approval can be finalized. If attempted without sufficient submitted evaluations, the server rejects the request with HTTP 409 Quorum Error. An executive override exists for emergency circumstances, but it mandates an explicit, logged written justification."*
3. Select **"Approve"** and confirm. The proposal advances to **Approved**.

---

## ⏱️ Act 4: Post-Approval M&E — Ethics & Budget Execution
> **Screens:** Both Left (Faculty) and Right (Coordinator)  
> **Routes:** `/ethics`, `/budget`

### Step 4.1: Research Ethics Clearance (`/ethics`)

1. In the sidebar, navigate to **Compliance ➔ Ethics**.
2. Show the ethics oversight record linked to the approved proposal:
   - **Protocol Number:** Official institutional control number (e.g., `EVSU-REC-2026-0038`)
   - **Submission Date**
   - **Assigned Ethics Reviewer**
   - **Status:** `pending` · `approved` · `revision_required` · `rejected`
   - **Decision Remarks & Clearance History**
3. **What to Say:**
   > *"No approved project can commence disbursements or field activities without certified ethics clearance. Every review decision, revision request, and clearance certificate is stamped with reviewer identity and timestamp, guaranteeing an immutable institutional compliance trail."*

### Step 4.2: Budget Utilization Rate (BUR) Tracker (`/budget`)

1. Navigate to **Compliance ➔ Budget**.
2. **Hero Overview Card:** *"Financial Execution & Budget Utilization"*
   - Point out the real-time **`XX% Utilization Rate`** indicator and animated progress bar.
   - Note the automated color shift and warning threshold when expenditures exceed **90%** of allocated funds.
3. **Government Accounting (COA) Alignment:**
   - Click **"New Budget Allocation"** and point out the quick-fill categories aligned with Commission on Audit (COA) and DBM classifications:
     - **Personnel Services (PS)**
     - **Maintenance and Other Operating Expenses (MOOE)**
     - **Capital Outlay (CO)**
4. **Interactive Financial Execution Demonstration:**
   - On the **Faculty Window (Left)**, click **"New Expenditure"**:
     - *Category:* `MOOE`
     - *Amount:* `₱25,000`
     - *Item Description:* `Field Testing Reagents and Sensor Supplies`
     - *Expense Date:* Today's Date
     - *Voucher / Receipt No. (Required):* `DV-2026-0451`
   - Note that submitting without the voucher number triggers a validation block. With the reference provided, the expenditure is recorded in **`pending`** status.
   - On the **Coordinator Window (Right)**, locate the pending expenditure and click **Approve**.
   - **Observe the Live Reaction:** The utilization rate recalculates instantly, the progress bar advances, and the approved funds reflect against the allocation.
5. **What to Say:**
   > *"Every single centavo disbursed must be tied to an official disbursement voucher or official receipt number. Furthermore, expenditures remain pending until validated by the research coordinator. This implements strict segregation of duties between the researcher recording expenses and the administration certifying disbursements."*

---

## ⏱️ Act 5: Tangible Outcomes, Dissemination & IP
> **Screen:** Left Window (Faculty Proponent)  
> **Routes:** `/presentations` ➔ `/tech-transfer` ➔ `/publications`

### Step 5.1: Conference Presentations Registry (`/presentations`)
- Demonstrate conference output tracking categorized across three tiers: **Regional**, **National**, and **International**, each distinguished by tier badges.
- Show the 4 dedicated supporting document slots per presentation record (Certificate of Presentation, Conference Program, Abstract Copy, Full Paper).

### Step 5.2: Technology Transfer & Intellectual Property (`/tech-transfer`)
- Present the 6-stage institutional IP commercialization pipeline:
  ```
  Disclosure ➔ IP Filed ➔ IP Granted ➔ Licensed ➔ Deployed ➔ Adopted
  ```
- **Recognized IP Categories:** Patent, Utility Model, Industrial Design, Copyright, Trademark, Trade Secret.
- **Transfer Modes:** Commercial Licensing, Assignment, Joint Venture, Public Domain / Community Adoption.

### Step 5.3: Publications & Indexing Verification (`/publications`)
- Highlight verified international indexing tiers:
  - **Web of Science (Clarivate)**
  - **Scopus (Elsevier)**
  - **ASEAN Citation Index (ACI)**
  - **Peer-Reviewed Non-Indexed**
- Point out the multi-select indexing capability (e.g., studies simultaneously indexed in Scopus and Web of Science).
- **What to Say:**
  > *"These outputs do not sit in isolated silos. They aggregate automatically into institutional SUC Leveling, CHED normative funding, and ISO accreditation matrices without redundant data entry."*

---

## ⏱️ Act 6: Executive Oversight, Analytics & Audit Trail
> **Screen:** Right Window (Director / Admin)  
> **Routes:** `/research-requirements/compliance` ➔ `/reports` ➔ `/audit`

### Step 6.1: University-Wide Compliance Matrix (`/research-requirements/compliance`)

1. In the **Right Window**, open the **Compliance Dashboard** (Executive Access).
2. Demonstrate the **5-Way Dimensional Filters**:
   - **Fiscal Year**
   - **Academic Rank** (Instructor I through Professor II)
   - **Department**
   - **College** (e.g., *College of Engineering*, *College of Business Administration*)
   - **Campus** (*Tacloban, Ormoc, Tanauan, Dulag, Carigara, Burauen*)
3. Show the real-time matrix comparing actual faculty output versus rank quotas.
4. **Interactive Action:** Filter by **College of Business Administration** to locate Dr. Daniel Amida's record, demonstrating how administrators instantly detect faculty cohorts requiring research support.

### Step 6.2: Institutional Analytics & Secure Reports (`/reports`)

1. Navigate to **Reports**.
2. Show the smooth-scroll Quick Navigation pills: `Overview`, `Colleges`, `Campuses`, `Ranks`, `Publications`, `Stalled`, `Outcomes`, `Funding`.
3. Present the live dashboard visual charts:
   - **"Monthly Submission Trend"** (Time-series line chart)
   - **"Proposals by Department"** (Comparative bar chart)
   - **"Budget Distribution"** (PS vs MOOE vs CO doughnut chart)
   - **"Research Output by Campus"** (Cross-campus productivity breakdown)
4. **Export Engine & Formula Injection Protection:**
   - Point out the two export buttons: **"Export Excel"** and **"Export PDF"**.
   - **Technical Highlight:**
     > *"The Excel generation engine implements `safeCell` formula-injection sanitization. Any cell data beginning with `=`, `+`, `-`, or `@` is automatically sanitized to prevent remote code execution or CSV injection when opened in spreadsheet software. Reports stream directly from server memory without relying on third-party cloud converters."*

### Step 6.3: Tamper-Evident Audit Trail (`/audit`)

1. Open the **Audit Log** (`/audit`).
2. Filter by entity `proposal` or enter the reference code `PROP-2026-Q3-0042`.
3. Display the exact audit schema:
   - **Timestamp · Actor · Action · Entity · Entity ID · Old State (JSON) · New State (JSON) · IP Address · User Agent**
4. Highlight the before-and-after JSON delta of the approval action performed in Act 3.
5. **What to Say:**
   > *"The audit trail is strictly append-only at the API architecture level. There are no delete or update endpoints in the backend service, even for system administrators. Every state transition, financial approval, and document submission records a forensic snapshot."*

---

## ⏱️ Act 7: Real-Time Reactive Climax & Closing (The "Wow" Moment)
> **Screen Setup:** Place Left (Faculty) and Right (Coordinator) windows side-by-side with unobstructed views.

> 🚨 **Presenter Rule:** Trigger this moment using a **Workflow Status Change**, not a chat message. Status transitions generate authenticated system notifications across all active sockets.

1. Ensure the **Faculty Window (Left)** is resting on the Dashboard without touching the keyboard or mouse.
2. On the **Coordinator Window (Right)**, execute an administrative status action on Dr. Amida's proposal (e.g., advance to **"Mark Ongoing"** or trigger **"Request Revision"**).
3. **OBSERVE THE LEFT WINDOW (Zero Page Refresh):**
   - Instant slide-in **Notification Toast** in the top-right corner.
   - Real-time increment of the **Sidebar Bell Counter**.
   - Immediate population of the **Topbar Notification Menu**.
4. **Demonstrate Dedicated Team Chat:**
   - Click the **Team Chat** floating button to showcase the private real-time consultation channel between researchers and the RMEO evaluation panel.
5. **Spoken Conclusion:**
   > *"Through EVSU RMEIMS, we have transformed university research administration from a manual, fragmented paper chase into an automated, transparent, and policy-driven governance ecosystem. From faculty quota tracking and UN SDG alignment to financial integrity and real-time reactive sync, the platform empowers Eastern Visayas State University to elevate its research productivity with absolute accountability.*
   >
   > *Thank you very much, and we are now ready to address questions from our distinguished panel."*

---

## 🛡️ Panel Defense & Technical Q&A Cheatsheet

| Panel Question | Code-Verified Institutional & Technical Answer |
|---|---|
| **"How does the system enforce security and data privacy?"** | *We implement a 5-tier Role-Based Access Control model (Faculty, Coordinator, Admin, Staff, Director). All database queries enforce fail-closed row-level scoping (`utils/scope.js`). Furthermore, the system employs magic-byte file signature validation, SHA-256 token hashing, JWT token versioning (`token_version`) for instantaneous global session revocation, and strict login rate limiting.* |
| **"How are academic rank quotas determined and updated?"** | *Rank quotas are governed by a dedicated database matrix (`research_requirements`, Migration `063`) specifying unique thresholds for proposals, publications, and completed papers across all academic ranks. The RMEO can adjust thresholds directly through the administrative interface, and the engine calculates compliance dynamically against verified outputs for the fiscal year.* |
| **"What prevents incomplete or fraudulent submissions?"** | *The atomic submission gate (`findMissingForSubmission`) runs inside a transactional boundary. It evaluates user profile completeness, cycle scheduling, title, author roster, required documents, and mandatory Dean endorsement letters. If any element is missing, the entire transaction rolls back and returns specific validation errors.* |
| **"How is financial accountability ensured?"** | *Financial tracking strictly adheres to COA and DBM classifications: PS, MOOE, and CO. Every expense record requires an official disbursement voucher or receipt number, is logged in pending status, and mandates independent coordinator approval before updating the Budget Utilization Rate. This enforces strict segregation of duties.* |
| **"Why can't reviewers be assigned before starting the hearing?"** | *Review panels are scoped to specific evaluation stages and review rounds. Assigning reviewers prior to formally opening a hearing stage would generate orphaned evaluation records without a valid lifecycle state. Staging reviews sequentially also prevents revision rounds from colliding with preliminary scores.* |
| **"Can an active rubric be modified while reviews are ongoing?"** | *No. Rubrics are immutable once evaluations have commenced. Attempting to update an active rubric automatically forks a new version in the database. Modifying an active rubric in place would distort historical scoring baselines and invalidate previous panel decisions.* |
| **"Why is there no 'Reject' status for proposals?"** | *The system deliberately utilizes 'Request Revision' in place of outright rejection. This reflects the developmental mandate of the university research office—guiding faculty to elevate methodologies through iterative feedback rather than terminating promising research abruptly.* |

---

## 🚫 What NOT to Say — Defense Overclaim Guardrails

Avoid the following common misstatements during panel questioning:

| ❌ Do NOT Say | ✅ Verified System Reality |
|---|---|
| *"The Finite State Machine is enforced at the database level."* | The FSM is enforced in the **application service layer** (`canTransition()` in `server/constants/workflow.js`). The database provides CHECK constraints on valid enum values. |
| *"The system has Exempt, Expedited, and Full Board ethics review tiers."* | Ethics records track status (`pending`, `approved`, `revision_required`, `rejected`) and decision remarks. Board classification tiers are part of the future development roadmap. |
| *"Publications support CHED-Recognized category."* | Indexing options are strictly: **Web of Science**, **Scopus**, **ASEAN Citation Index (ACI)**, and **Non-indexed**. |
| *"Click the View Requirements button on the faculty dashboard."* | There is no View Requirements button for faculty (the route is restricted). Faculty interact directly with the **clickable metric tiles** on their compliance card. |
| *"There are 26 pre-seeded faculty mentors."* | There are **24 senior faculty mentors**, making up an overall eligible reviewer pool of **26** when including the admin and coordinator. |
| *"Reference codes follow `2026-Q3-00XX` format."* | The exact format is **`PROP-2026-Q3-0042`** (or `CP-` for complete papers). |
| *"The audit log is physically impossible to delete."* | It is **append-only at the API level** (no DELETE/PUT endpoints exist). A direct MySQL root user could technically alter rows, but no application pathway exists. |
| *"Sending a chat message triggers the notification bell."* | Real-time chat operates on an independent socket room. The notification bell and toasts are triggered by **workflow status events and formal assignments**. |
| *"Rubric criteria include Technical Feasibility, Socioeconomic Impact..."* | The exact 5 criteria are: **Relevance and Significance**, **Objectives and Research Design**, **Feasibility and Timeline**, **Budget Justification**, and **Expected Output and Impact**. |
| *"Dr. Daniel Amida is from the College of Engineering."* | Dr. Daniel Amida is an Associate Professor II in the **College of Business Administration (CBA)**. |
