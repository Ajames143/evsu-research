# EVSU Research Portal Skills

This document captures the main repository skill set for the EVSU Research Portal project.

## Overview

- Full-stack research proposal management system
- Frontend: React 18 with Vite, React Router v6
- Backend: Node.js, Express, MySQL using `mysql2`
- Auth: JWT + cookie-based authentication, role-based access control
- Uploads: multer middleware for file handling

## Frontend Patterns

- Pages in `client/src/pages/`
- Layout components in `client/src/components/layout/`
- API utilities in `client/src/api/axios.js`
- Auth state in `client/src/contexts/AuthContext.jsx`
- Custom `useFetch` hook in `client/src/hooks/useFetch.js`
- Global styles in `client/src/index.css`

## Backend Patterns

- API routes in `server/routes/`
- Middleware in `server/middleware/`
- DB configuration in `server/config/db.js`
- Server entrypoint in `server/index.js`
- Error handling and auth middleware centralized in `server/middleware/`

## Database and Data Model

- MySQL database designed for research proposals and progress tracking
- Status values include: `draft`, `submitted`, `under_review`, `approved`, `revision`, `rejected`, `ongoing`, `completed`
- SQL permissions or initialization live in `fix-mysql-permissions.sql`

## Working Knowledge

- Start backend: `cd server && npm install && npm run dev`
- Start frontend: `cd client && npm install && npm run dev`
- Vite proxies API requests to the Express server in dev mode

## Default credentials (example)

- Admin: `admin@evsu.edu.ph` / `admin123`
- Coordinator: `coordinator@evsu.edu.ph` / `coord123`
- Instructor: `instructor@evsu.edu.ph` / `instr123`
