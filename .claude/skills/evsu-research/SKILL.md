---
name: evsu-research
description: EVSU RMEIMS — full-stack MERN-SQL development knowledge and workflows
---

# EVSU RMEIMS Skill

## Overview

Full-stack Research Monitoring and Evaluation Information Management System (RMEIMS).

- **Backend**: Node.js + Express + MySQL (mysql2) on port 3001
- **Frontend**: React 18 + Vite + React Router v6 on port 5173

## Key Patterns

### Frontend
- React components in `client/src/pages/`
- Inline styles using CSS custom properties (`var(--color-primary)`, `var(--bg-card-hover)`)
- API calls via `client/src/api/axios.js` (Axios instance)
- Auth state via `client/src/contexts/AuthContext.jsx`
- Custom hook `useFetch` in `client/src/hooks/useFetch.js`
- Status badges use class `badge badge--{status}` with CSS in `index.css`
- Filter chips on ProposalList compute counts from `status_counts` API response

### Backend
- Express routes in `server/routes/`
- Middleware in `server/middleware/` (auth, roles, errorHandler, upload)
- DB connection in `server/config/db.js`
- Environment variables in `server/.env`
- File uploads via multer (`server/middleware/upload.js`)
- JWT auth with cookie-parser for session management

### Database
- MySQL database `evsu_research` (reused from PHP project)
- Tables managed via `fix-mysql-permissions.sql`
- Status values: draft, submitted, under_review, approved, revision, rejected, ongoing, completed

## Setup

```bash
# Server
cd server && npm install && npm run dev

# Client
cd client && npm install && npm run dev
```

## Default Credentials

| Role | Email | Password |
|---|---|---|
| Admin | admin@evsu.edu.ph | admin123 |
| Coordinator | coordinator@evsu.edu.ph | coord123 |
| Instructor | instructor@evsu.edu.ph | instr123 |