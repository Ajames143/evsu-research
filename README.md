# EVSU Research Portal

A full-stack Research Proposal Profiling & Monitoring System built with the MERN-SQL stack (MySQL in place of MongoDB).

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router v6, Axios, Chart.js, FontAwesome |
| **Backend** | Node.js, Express 4, mysql2 |
| **Database** | MySQL (via XAMPP) |
| **Auth** | JWT (jsonwebtoken), bcrypt, cookie-parser |
| **Dev** | nodemon (server), Vite dev server (client) |

## Project Structure

```
evsu-research/
├── .kilo/                  # Kilo config, agents, commands, skills
├── client/                 # React SPA (port 5173, Vite dev server)
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── hooks/
│   │   └── pages/
│   └── vite.config.js
├── scripts/                # One-time setup / maintenance scripts
│   ├── fix-mysql-permissions.sql
│   └── rehash-passwords.js
├── server/                 # Express API (port 3001)
│   ├── config/db.js
│   ├── migrations/
│   ├── middleware/
│   ├── routes/
│   ├── services/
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
Ensure XAMPP MySQL is running. The existing `evsu_research` database from the PHP project is reused.

```sql
-- Fix permissions if needed
source scripts/fix-mysql-permissions.sql;
```

### 2. Server
```bash
cd server
npm install
cp .env.example .env    # configure DB credentials
npm run dev             # starts on http://localhost:3001
```

### 3. Client
```bash
cd client
npm install
npm run dev             # starts on http://localhost:5173
```

Vite proxies `/api` and `/uploads` to `http://localhost:3001`.

## Default Credentials

| Role        | Email                   | Password  |
|-------------|-------------------------|-----------|
| Admin       | admin@evsu.edu.ph       | admin123  |
| Coordinator | coordinator@evsu.edu.ph | coord123  |
| Instructor  | instructor@evsu.edu.ph  | instr123  |

## Key Features

- Research proposal CRUD with status tracking (Draft, Submitted, Under Review, Approved, Revision, Rejected, Ongoing, Completed)
- Role-based access control (admin, coordinator, instructor)
- JWT authentication with cookie support
- File uploads (multer)
- Real-time progress tracking per proposal
- Budget management and reporting
- Filter chips with live counts on the proposals list page
- Responsive table layout with pagination

## Debug Mode

Run the server with debug logging:

```bash
cd server
DEBUG=evsu-research:* npm run dev
```

The client Vite dev server includes source maps by default in dev mode.

## License

EVSU Research Portal — Internal Use Only