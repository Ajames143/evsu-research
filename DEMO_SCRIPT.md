# 🎬 EVSU RMEIMS Live Demonstration & Defense Script
> **Official Title:** Eastern Visayas State University — Research Monitoring & Evaluation Information Management System (RMEIMS)  
> **Target Audience:** Academic Defense Panel, University Research Council, IT Evaluators  
> **Format:** 2-Screen Side-by-Side Live System Run (Faculty vs. Coordinator/Director)

---

## 📋 Pre-Demo Preparation Checklist

| Step | Item | Details |
|---|---|---|
| 1 | **Local Servers** | Siguraduhing running ang Node backend (`http://localhost:3001`) at Vite frontend (`http://localhost:5173`). |
| 2 | **Dummy Files** | Maglagay ng dalawang (2) sample PDF files sa Desktop: <br/>1. `Sample_Research_Proposal.pdf` <br/>2. `College_Endorsement_Letter.pdf` *(Kinakailangan ito ng Atomic Submission Gate)* |
| 3 | **Two Windows** | I-arrange ang screen ng 50/50 side-by-side: |

### 🔑 Verified Demonstration Accounts

| Window | Mode | Email | Password | Role & Profile |
|---|---|---|---|---|
| **Left Window (50%)** | Regular Browser | `daniel.amida@evsu.edu.ph` | `Faculty@2026` | **Faculty Researcher** (Assoc. Prof II, College of Engineering) |
| **Right Window (50%)** | Incognito / Edge | `jeffrey.negros@evsu.edu.ph` | `Faculty@2026` | **Research Coordinator** (Reviews, Approvals, Budgeting) |
| *Alternative (Right)* | Incognito | `roseanna.refuerzo@evsu.edu.ph` | `Faculty@2026` | **Research Director** (Executive Oversight & Compliance) |
| *Alternative (Right)* | Incognito | `jastenkenneth.trecene@evsu.edu.ph` | `Admin@2026` | **System Administrator** (Settings, Policy, Audit Log) |

---

## 🗺️ Demonstration Flowchart

```mermaid
flowchart LR
    A["Act 1: Institutional Policy<br/>(Quotas & Open Q3 Call)"] --> B["Act 2: Proponent Journey<br/>(Compliance Card & SDG Catalog)"]
    B --> C["Act 3: Peer Review & Hearing<br/>(Panel Seating & Rubric)"]
    C --> D["Act 4: Post-Approval M&E<br/>(Ethics & Hero BUR % Tracker)"]
    D --> E["Act 5: Dissemination & IP<br/>(Publications & Commercialization)"]
    E --> F["Act 6: Executive Analytics<br/>(Aligned Reports & Audit Log)"]
    F --> G["Act 7: Real-Time Sync Climax<br/>(Socket.IO Live Push)"]
```

---

## ⏱️ Act 0: The Executive Hook (1 Minute)
> **Goal:** Kunin agad ang atensyon ng panel. Linawin na ang RMEIMS ay hindi simpleng file storage, kundi isang automated governance platform.

* **Screen Setup:** Parehong nakabukas ang Left at Right windows sa kani-kanilang Dashboard.
* **Speaking Script (Spoken Taglish / English):**
  > *"Magandang araw po sa ating mga panelists at evaluators. Sa karaniwang pamamalakad ng pananaliksik sa unibersidad, kalimitang nagiging 'digital filing cabinet' lamang ang mga portal—tumatanggap ng PDF, ngunit ang tunay na proseso tulad ng quota compliance, review rubrics, ethics, budget utilization, at CHED accreditation reports ay bumabalik pa rin sa manu-manong spreadsheet at paper trails.*
  >
  > *Ngayong araw, ikinagagalak naming ipakita ang **EVSU Research Monitoring & Evaluation Information Management System (RMEIMS)**. Ang RMEIMS ay isang automated governance engine na sumusubaybay sa buong research lifecycle: mula sa institutional quotas batay sa academic rank at UN SDG alignment, hanggang sa multi-stage peer review, ethics certification, live budget burn rate, at executive analytics."*

---

## ⏱️ Act 1: Strategic Governance & Institutional Setup (Right Window — Coordinator/Admin)
> **Goal:** Ipakita na ang research sa unibersidad ay nakatali sa official institutional policy at scheduled windows.  
> **Primary Routes:** `/research-requirements` ➔ `/research/call`

### Step 1.1: Academic Rank Thresholds (`/research-requirements`)
1. Sa **Right Window**, pumunta sa **Research Requirements** sa sidebar.
2. Ipakita ang configurable threshold matrix per academic rank:
   - **Professor:** (hal. Min 2 Proposals, 2 Publications, 1 Completed Paper).
   - **Associate Professor:** (hal. Min 2 Proposals, 1 Publication).
   - **Instructor:** (hal. Min 1 Proposal).
3. **What to Say:**
   > *"Dito sa RMEIMS, ang research expectations ay naka-angkla sa academic rank ng faculty alinsunod sa NBC 461 at SUC Leveling guidelines. Hindi kailangang manghula ng faculty kung ano ang kanilang taunang deliverables—ang sistema mismo ang nagpapatupad nito."*

### Step 1.2: The Cycle Call for Proposals (`/research/call`)
1. I-click ang **Call for Proposals** sa sidebar.
2. Ipakita ang aktibong **Q3 2026 Call Window** (bukas hanggang October 31, 2026) para sa parehong **R&D Proposals** at **In-House Reviews**.
3. Ipakita ang visual indicators: host campus, category badges, at countdown status.
4. **What to Say:**
   > *"Hindi maaaring magpasa ang proponent nang walang opisyal na call window. Ang lahat ng pagsusumite ay istriktong nakatali sa active quarterly call schedule upang maiwasan ang uncoordinated submissions."*

---

## ⏱️ Act 2: The Proponent Journey & Submission Gate (Left Window — Faculty)
> **Goal:** Ipakita ang researcher UX, personalized compliance card, UN SDG 1–17 engine, at ang atomic validation gate.  
> **Primary Routes:** `/dashboard` ➔ `/research/create`

### Step 2.1: The Clean Research Requirement Tracker (`/dashboard`)
1. Lumipat sa **Left Window** (Daniel Amida - Assoc. Prof II).
2. Ituro ang **Research Requirement Tracker** card sa itaas ng Dashboard:
   - Makikita ang malinis, uncluttered na layout: walang distracting colored borders, natural na naka-integrate sa EVSU design system.
   - Naka-display ang rank: *"Associate Professor II"*.
   - Target vs. Actual: *"2 Proposals (You have X), 1 Publication"*.
   - Status badge: `met` o `not_met`.
3. I-click ang **"View Requirements"** link upang ipakita ang breakdown.
4. **What to Say:**
   > *"Sa sandaling mag-login ang faculty, agad niyang nakikita ang kanyang customized compliance card. Alam niya agad kung ilang proposals at publications pa ang kailangan niyang maipasa bago magtapos ang evaluation cycle."*

### Step 2.2: Proposal Formulation & UN SDG 1–17 Catalog
1. I-click ang **New Submission** ➔ Piliin ang **R&D Proposal**.
2. I-fill in ang sample data:
   - **Title:** `AI-Driven Flood Risk Predictive Modeling for Eastern Visayas Coastal Basins`
   - **Research Priority:** DOST Priority Clusters / Disaster Risk Reduction.
3. **HIGHLIGHT FEATURE — UN SDG Selector:**
   - Buksan ang **UN SDG Agenda Selector**.
   - Ipakita sa panel na kumpleto ang **17 UN Sustainable Development Goals** (hindi lang SDG 1).
   - Pumili ng **SDG 11 (Sustainable Cities & Communities)** o **SDG 13 (Climate Action)**.
   - Ipakita ang dynamic drill-down: awtomatikong lumalabas ang official UN sub-targets at indicator codes mula sa `sdgCatalog.js`.
4. **Author Team:** Lead Proponent: Daniel Amida; magdagdag ng Co-Investigator.
5. **Document Uploads:**
   - I-upload ang `Sample_Research_Proposal.pdf`.
   - I-upload ang `College_Endorsement_Letter.pdf`.
   - *Technical note to mention:* Ang server ay gumagamit ng **magic-byte inspection** (file signature verification) upang harangin ang mga pekeng extension o executable scripts.

### Step 2.3: Triggering the Atomic Submit Gate
1. I-click ang **Submit Proposal**.
2. **What to Say:**
   > *"Bago tanggapin ang proposal, pinatatakbo ng system ang aming atomic validation gate (`findMissingForSubmission`). Sinisigurado nitong kumpleto ang call schedule, author allocation, at mandatory college endorsement bago mag-commit sa database. Kapag na-verify, nag-iisyu ito ng unique, tamper-proof reference code (e.g. 2026-Q3-00XX)."*

---

## ⏱️ Act 3: Peer Review & Research Hearing (Right Window — Coordinator)
> **Goal:** Ipakita ang evaluation rigor, quorum enforcement, senior reviewer pool, at state machine transitions.  
> **Primary Routes:** `/reviews` ➔ `/research/:id`

### Step 3.1: Panel Seating from Senior Reviewer Pool
1. Lumipat sa **Right Window** (Jeffrey Negros - Coordinator).
2. Buksan ang **Reviews** (`/reviews`) at buksan ang bagong submit na proposal.
3. Ipakita ang **Panel Seating Section**:
   - I-demonstrate ang dropdown ng **Eligible Reviewers**.
   - *Technical highlight:* Ang sistema ay may naka-pre-seed na 26 verified senior faculty mentors. May automated checking ito laban sa conflict of interest (hindi maaaring i-assign ang proponent bilang sarili niyang reviewer).
   - Pumili ng reviewer at i-assign.

### Step 3.2: Rubric Evaluation & ScoreSheet
1. Buksan ang **Rubric Evaluation**:
   - Ipakita ang weighted institutional criteria: *Technical Feasibility, Socioeconomic Impact, Methodology, Budget Realism*.
   - Maglagay ng sample scores (e.g. 92/100) at panel recommendations.
   - I-submit ang evaluation.

### Step 3.3: Finite State Machine Transition via Stepper
1. Sa itaas ng proposal, ituro ang **Stage Stepper**:
   $$\text{Draft} \longrightarrow \text{Submitted} \longrightarrow \text{Research Hearing} \longrightarrow \text{Approved}$$
2. I-click ang **"Start Research Hearing"** button (lumilipat ang state sa `research_hearing`).
3. Pagkatapos, i-click ang **"Approve Proposal"**.
4. **What to Say:**
   > *"Ang workflow transitions ay pinoprotektahan ng finite state machine logic sa database level. Hindi maaaring lumaktaw ng stages o aprubahan ang proposal nang hindi dumadaan sa review hearing."*

---

## ⏱️ Act 4: Post-Approval M&E, Ethics & Budget Execution (Both Windows)
> **Goal:** Patunayan na ang RMEIMS ay aktibong sumusubaybay sa implementasyon at pondo—hindi lang basta submission.  
> **Primary Routes:** Sub-tabs sa Proposal o `/budget`, `/ethics`

### Step 4.1: Research Ethics Clearance (`/ethics`)
1. Pumunta sa **Ethics** tab o `/ethics`.
2. Ipakita ang protocol review classifications:
   - **Exempt from Review**
   - **Expedited Review**
   - **Full Board Review**
3. Ipakita ang issuance ng **Ethics Clearance Certification** na may official protocol control number.

### Step 4.2: Hero BUR % (Budget Utilization Rate) Tracker (`/budget`)
1. Buksan ang **Budget** page (`/budget`).
2. **HIGHLIGHT FEATURE — Hero Overview Card:**
   - Ituro ang bagong **Hero Utilization Rate Progress Bar**: malinaw na ipinapakita ang percentage ng pondo na nagastos vs. kabuuang allocation.
   - Ituro ang tatlong **Quick Category Pills**:
     - **PS** (Personnel Services)
     - **MOOE** (Maintenance and Other Operating Expenses)
     - **CO** (Capital Outlay)
3. **Interactive Demo Action:**
   - Sa Faculty window: Mag-log ng sample disbursement/voucher (e.g. ₱25,000 for Field Testing Supplies under MOOE) kalakip ang official receipt reference.
   - Sa Coordinator window: I-approve ang disbursement voucher.
   - **Panoorin:** Awtomatikong nagre-recalculate ang **BUR %** at live na gumagalaw ang progress bar nang walang manual computation!
4. **What to Say:**
   > *"Alinsunod sa Commission on Audit (COA) at DBM standards, ang pondo ay hinahati sa PS, MOOE, at CO. Sa aming Hero BUR Tracker, real-time na nakikita ng unibersidad ang disbursement velocity, iniiwasan ang underspending bago matapos ang fiscal year."*

---

## ⏱️ Act 5: Tangible Outcomes, Dissemination & IP (Left Window — Faculty)
> **Goal:** Ipakita ang output capture na kailangan para sa SUC Leveling, CHED, at QS/THE world rankings.  
> **Primary Routes:** `/presentations` ➔ `/tech-transfer` ➔ `/publications`

1. **Conference Presentations (`/presentations`):**
   - Ipakita ang registry ng regional, national, at international paper presentations.
2. **Intellectual Property & Commercialization (`/tech-transfer`):**
   - Ipakita ang IP pipeline: *Invention Disclosure, Patent/Utility Model Filing, Copyright, Commercial Licensing*.
3. **Publications (`/publications`):**
   - Ipakita ang journal indexing fields: **Scopus**, **Web of Science (WoS)**, **CHED-Recognized**, o peer-reviewed.
4. **What to Say:**
   > *"Ang lahat ng deliverables na ito ay direktang nagko-contribute sa institutional institutional accreditation ng EVSU. Walang output na mawawala sa papel o personal email."*

---

## ⏱️ Act 6: Executive Oversight, Aligned Reports & Audit Trail (Right Window — Director/Admin)
> **Goal:** Ipakita ang decision support tools ng unibersidad at ang tamper-proof security logging.  
> **Primary Routes:** `/research-requirements/compliance` ➔ `/reports` ➔ `/audit`

### Step 6.1: University-Wide Compliance Matrix (`/research-requirements/compliance`)
1. Buksan ang **Compliance Dashboard** (accessible sa Director at Admin).
2. Ipakita ang live institutional aggregation:
   - Filter by Campus (Main Campus, Ormoc, Tanauan, Burauen, Carigara, Dulag).
   - Filter by College (Engineering, Technology, Education, Arts & Sciences).
   - Filter by Academic Rank.
3. Makikita kung aling mga kolehiyo ang nangunguna o nangangailangan ng interbensyon upang maabot ang kanilang annual research targets.

### Step 6.2: Refined Analytics & Reports (`/reports`)
1. Mag-navigate papunta sa **Reports & Analytics** (`/reports`).
2. **HIGHLIGHT UI/UX ENHANCEMENTS:**
   - **Sidebar Alignment:** Ituro na ang page layout ay perpektong nakahanay sa sidebar gaya ng Dashboard (walang awkward na sobrang space o margin squeeze).
   - **Quick Jump Navigation Pills:** I-click ang `#college-sec`, `#campus-sec`, at `#rank-sec` pills upang ipakita ang smooth institutional navigation.
   - **Active Filters & 1-Click Reset:** Magpalit ng filter, at ipakita ang active filter pill kasama ang **"Reset Filters"** button.
   - **Responsive Grid:** Ipakita ang balanced 2-chart display (Bar + Donut) na sinusuportahan ng komprehensibong tabular breakdown.
3. **Safe Blob Excel Export:**
   - I-click ang **"Export to Excel (.xlsx)"**.
   - I-download ang generated `.xlsx` file.
   - *Technical highlight:* Ipaliwanag na ang export engine ay gumagamit ng **safeCell formula injection protection**—hindi maaaring ma-execute ang malicious formulas (`=cmd`, `@SUM`) kapag binuksan sa Microsoft Excel.

### Step 6.3: Tamper-Proof Audit Trail (`/audit`)
1. Buksan ang **Audit Log** (`/audit`).
2. I-filter gamit ang entity `proposal` o ang specific reference code mula sa Act 2.
3. Ipakita ang bawat record: *User, Action, Timestamp, Client IP address, at ang **exact before/after JSON delta**.*
4. **What to Say:**
   > *"Ang aming Audit Log ay append-only. Kahit ang system administrator ay hindi maaaring mag-delete o magbago ng audit history. Ito ay sumusunod sa ISO 27001 at COA audit guidelines."*

---

## ⏱️ Act 7: Real-Time Reactive Climax (The "Wow" Moment)
> **Goal:** Patunayan sa harap ng panel na ang system ay buhay at real-time reactive sa pamamagitan ng WebSockets (Socket.IO).  
> **Screens:** Side-by-Side Windows (Left: Faculty; Right: Coordinator)

1. Tiyaking magkatabi ang dalawang bintana.
2. Sa **Right Window (Coordinator)**, gumawa ng aksyon—magpadala ng mensahe sa proposal chat o mag-update ng isang review status.
3. **PANOORIN ANG LEFT WINDOW (Faculty):**
   - **Walang reload o manual F5!**
   - Agad na lalabas ang **Notification Toast** sa itaas.
   - Agad na mag-a-update ang **Notification Bell Badge counter** sa navbar.
4. Buksan ang **Live Chat Page (`/chat`)** upang ipakita ang real-time consultation channel sa pagitan ng researcher at research directorate.
5. **Closing Statement:**
   > *"Sa pamamagitan ng RMEIMS, binago natin ang research management ng EVSU mula sa mabagal, watak-watak na papel tungo sa isang moderno, transparent, data-driven, at real-time ecosystem. Maraming salamat po, at handa na po kaming sagutin ang inyong mga katanungan."*

---

## 🛡️ Panel Defense & Technical Q&A Cheatsheet

| Madalas Itanong ng Panel | Pinakamagandang Isagot (Technical & Institutional) |
|---|---|
| **"Paano pinangangalagaan ang seguridad at data privacy?"** | *Gumagamit ang RMEIMS ng strict 5-tier Role-Based Access Control (Faculty, Coordinator, Admin, Staff, Director). Ang database queries ay nagpapatupad ng row-level scoping (`utils/scope.js`). May magic-byte inspection sa file uploads, SHA-256 tokens sa verification, JWT token versioning para sa agarang session revocation, at rate-limiting laban sa brute force.* |
| **"Paano kinakalkula ang Academic Rank Quotas?"** | *Naka-code ito sa database engine (`063_research_requirements.sql`). Ang bawat rank (mula Instructor hanggang Full Professor) ay may assigned annual quota alinsunod sa NBC 461/QCE. Kinakalkula ito dynamically laban sa mga naipasa at na-publish na gawa ng faculty sa kasalukuyang fiscal year.* |
| **"Ano ang mangyayari kung may sumubok magpasa ng incomplete files?"** | *Mayroon tayong Atomic Submission Gate (`findMissingForSubmission`). Kung kulang ang research abstract, team allocation, o college endorsement letter, awtomatikong magro-rollback ang transaksyon at magpapakita ng specific inline warnings.* |
| **"Paano nasisiguro ang financial accountability sa budget?"** | *Ang budget breakdown ay nakasunod sa official COA government expenditure classifications: PS (Personnel Services), MOOE (Operating Expenses), at CO (Capital Outlay). Ang bawat expense ay nangangailangan ng official voucher at supporting receipt bago i-credit sa utilization bar.* |
| **"Paano kung mag-crash ang internet habang nag-e-export ng reports?"** | *Ang report generation ay gumagamit ng server-side memory streams na may client-side Blob downlinks at formula sanitization (`safeCell`). Hindi ito nagre-rely sa unstable third-party CDNs.* |
