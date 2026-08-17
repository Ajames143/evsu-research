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
│   │   ├── components/     # chat/, layout/, ui/
│   │   ├── contexts/       # AuthContext, SocketContext
│   │   ├── hooks/          # useDashboardStats, useFetch, usePermissions
│   │   └── pages/          # Dashboard, Progress, Proposals, Reports, Reviews, Chat, Users, Instructors, Settings, ...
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
Ensure XAMPP MySQL is running. Create a database named `evsu_research_db`.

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
| `DB_NAME` | `evsu_research_db` | Must match your XAMPP database |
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
| Instructor  | maria.santos@evsu.edu.ph     |
| Instructor  | juan.delacruz@evsu.edu.ph    |
| Instructor  | pedro.garcia@evsu.edu.ph     |
| Instructor  | lucia.tan@evsu.edu.ph        |
| Instructor  | carlos.mendoza@evsu.edu.ph   |
| Instructor  | elena.cruz@evsu.edu.ph       |
| Instructor  | salapangkim@evsu.edu.ph      |

> **Note:** Accounts will be temporarily locked for 15 minutes after 5 consecutive failed login attempts.

## Key Features

- Research proposal CRUD with full status lifecycle: Draft → Submitted → Under Review → Approved / Revision / Rejected → Ongoing → Completed
- Role-based access control (admin, coordinator, instructor)
- JWT authentication with HTTP-only cookie support and account lockout
- File uploads with magic byte validation (multer)
- Real-time progress tracking per proposal (milestone + percentage)
- Budget management and analytics reporting (CSV / PDF export)
- In-app notifications + optional email notifications (SMTP)
- Real-time chat (Socket.IO) — 1:1 and group conversations
- Responsive UI with filter chips, live status counts, and pagination
- Audit log for all create / update / delete / status-change actions
- Password reset via email token (1-hour expiry)

## Debug Mode

Run the server with debug logging:

```bash
cd server
DEBUG=evsu-research:* npm run dev
```

The client Vite dev server includes source maps by default in dev mode.

## License

EVSU Research Portal — Internal Use Only