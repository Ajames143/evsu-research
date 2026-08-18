# EVSU Research Monitoring & Evaluation Information Management System (RMEIMS)

A full-stack Research Monitoring and Evaluation Information Management System for EVSU.

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router v6, Axios, Chart.js, FontAwesome |
| **Backend** | Node.js, Express 4, mysql2, Socket.IO |
| **Database** | MySQL (via XAMPP) |
| **Auth & Security** | JWT (jsonwebtoken), bcrypt, cookie-parser, helmet, express-rate-limit, express-validator, xss |
| **Reporting** | ExcelJS (spreadsheet export) |
| **Email** | Nodemailer (SMTP) |
| **Logging** | Winston |
| **Testing** | Jest, Supertest |
| **Dev** | nodemon (server), Vite dev server (client), concurrently (monorepo) |

## Project Structure

```
RMEIMS/
├── client/                 # React SPA (port 5173, Vite dev server)
│   ├── src/
│   │   ├── api/            # Axios service layer
│   │   ├── components/     # chat/ (ChatConversationList, ChatInfoPanel, NewChatModal), layout/ (AppLayout, Sidebar, Topbar), ui/ (ChatWidget, Modal, Toast, CategorySelector, CoInvestigatorPanel, ...)
│   │   ├── contexts/       # AuthContext, SocketContext
│   │   ├── hooks/          # useDashboardStats, useFetch, usePermissions
│   │   └── pages/          # Dashboard, Progress, Proposals, Reports, Reviews, Chat, Notifications, Categories, Users, Instructors, Settings, ...
│   └── vite.config.js
├── scripts/                # One-time setup / maintenance scripts
│   ├── fix-mysql-permissions.sql
│   └── rehash-passwords.js
├── server/                 # Express API (port 3001)
│   ├── config/db.js
│   ├── migrations/         # Versioned SQL migrations + migrate.js runner
│   ├── middleware/         # auth, roles, auditLog, rateLimiter, sanitize, upload, socketAuth, errorHandler
│   ├── routes/             # auth, proposals, progress, reviews, reports, chat, notifications, users, instructors, coInvestigators, categories, settings, dashboard
│   ├── services/           # auditService, emailService, notificationService, socketHandlers
│   └── index.js
├── docker-compose.yml
├── package.json            # Monorepo root (concurrently)
└── README.md
```

## Setup

### Prerequisites
- XAMPP (MySQL + Apache)
- Node.js 18+

### 1. Database
Ensure XAMPP MySQL is running. Create a database named `EVSU_RMEIMS_DB`.

```sql
-- Fix permissions if needed
source scripts/fix-mysql-permissions.sql;
```

### 2. Server
```bash
cd server
npm install
cp .env.example .env    # configure DB credentials and JWT_SECRET
npm run db:migrate      # apply schema migrations (server/migrations/*.sql)
npm run dev             # starts on http://localhost:3001
```

Key `.env` values to set:

| Variable | Default | Notes |
|---|---|---|
| `DB_NAME` | `EVSU_RMEIMS_DB` | Must match your XAMPP database |
| `DB_USER` | `root` | XAMPP default |
| `DB_PASSWORD` | *(empty)* | XAMPP default has no root password |
| `JWT_SECRET` | `CHANGE_ME_…` | **Generate a strong secret before use** |
| `EMAIL_ENABLED` | `false` | Set to `true` and fill SMTP fields to enable emails |

### 3. Client
```bash
cd client
npm install
npm run dev             # starts on http://localhost:5173
```

Vite proxies `/api` and `/uploads` to `http://localhost:3001`.

### 4. Rehash Passwords (first-time only)
If the database was migrated from the legacy PHP project, run this once to convert PHP `$2y$` bcrypt hashes to Node.js compatible `$2b$` hashes:

```bash
node scripts/rehash-passwords.js
```

## Default Credentials

> **Default password for all seed accounts: `password`**

| Role        | Email                        |
|-------------|------------------------------|
| Admin       | admin@evsu.edu.ph            |
| Coordinator | roberto.lim@evsu.edu.ph      |
| Coordinator | ana.reyes@evsu.edu.ph        |
| Faculty     | maria.santos@evsu.edu.ph     |
| Faculty     | juan.delacruz@evsu.edu.ph    |
| Faculty     | pedro.garcia@evsu.edu.ph     |
| Faculty     | lucia.tan@evsu.edu.ph        |
| Faculty     | carlos.mendoza@evsu.edu.ph   |
| Faculty     | elena.cruz@evsu.edu.ph       |
| Faculty     | salapangkim@evsu.edu.ph      |

> **Note:** Accounts will be temporarily locked for 15 minutes after 5 consecutive failed login attempts.
> Staff and Director accounts aren't seeded — create them from User Management (Admin only) after logging in.

## Roles & Responsibilities

| Role | Responsibilities |
|---|---|
| **Faculty** | Submit proposals and completed papers, update their own profile, add/update research publications. May be flagged as a **Mentor** on their profile. |
| **Admin** (position: Head or RMEO) | Full system administration — manage users, categories, and oversee all proposals. Head and RMEO are titles under the same Admin role, not separate permission levels. |
| **Research Coordinator** | Review and decide on submitted proposals, manage proposal workflow status, run reports. |
| **Staff** | Administrative support — view proposals, the faculty directory, and reports (read-only). |
| **Director** | Executive oversight — view the dashboard, reports, and proposal status across the institution (read-only); included in new-submission notifications. |

## Key Features

- Research proposal CRUD with full status lifecycle: Draft → Submitted → Under Review → Approved / Revision / Rejected → Ongoing → Completed
- Co-investigator management per proposal, and admin-managed research categories
- Role-based access control (admin, coordinator, faculty, staff, director)
- JWT authentication (HTTP-only cookie or Bearer token) with account lockout after 5 failed attempts
- Authenticated file serving — uploaded proposal/chat files require a valid session and are protected against path traversal
- File uploads with magic byte validation (multer)
- Real-time progress tracking per proposal (milestone + percentage)
- Budget management and analytics reporting: by department, status, year, monthly trend, turnaround time, and Excel (.xlsx) export
- In-app notifications (mark read / read-all / delete) with per-user notification preferences + optional email notifications (SMTP)
- Real-time chat (Socket.IO) — 1:1 and group conversations, file attachments, participant management, and a floating draggable chat widget available app-wide
- User profile management with photo upload and password change
- Responsive UI with filter chips, live status counts, and pagination
- Audit log for all create / update / delete / status-change actions
- Password reset via email token (1-hour expiry)
- Hardened HTTP layer: helmet security headers with a strict CSP in production, per-route rate limiting, global XSS input sanitization, and structured request logging (Winston)

## Debug Mode

Run the server with debug logging:

```bash
cd server
DEBUG=evsu-research:* npm run dev
```

The client Vite dev server includes source maps by default in dev mode.

## License

EVSU Research Portal — Internal Use Only