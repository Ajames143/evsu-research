# EVSU Research Portal — Development Plan

## Status

| # | Task | Status |
|---|---|---|
| 1 | Project setup: README, .claude config, agents, commands, skills | Completed |
| 2 | Frontend: React 18 SPA with Vite, React Router v6, Axios | Completed |
| 3 | Backend: Express API with MySQL (layered: routes/controllers/services/repositories) | Completed |
| 4 | Proposal CRUD with full workflow (draft → submitted → review → approved → ongoing → completed) | Completed |
| 5 | Two submission tracks: `proposal` (research_hearing) and `complete_paper` (in_house_review) | Completed |
| 6 | Filter chips with live counts on ProposalList | Completed |
| 7 | Role-based access control (admin, coordinator, faculty, staff, director) | Completed |
| 8 | File upload support (multer — proposals, chat, photos, policies, presentations) | Completed |
| 9 | Authorized file serving (`/uploads` requires auth + file-level ownership check) | Completed |
| 10 | Progress tracking per proposal | Completed |
| 11 | Budget management and expenditure tracking | Completed |
| 12 | Ethics review tracking | Completed |
| 13 | Outcomes tracking | Completed |
| 14 | Publications (journal articles, books, book chapters) | Completed |
| 15 | Conference presentations / dissemination tracking | Completed |
| 16 | Technology transfer records | Completed |
| 17 | Commercialization records | Completed |
| 18 | Research policies register | Completed |
| 19 | Call for Proposals management with scheduled email send | Completed |
| 20 | Review rubric system | Completed |
| 21 | Faculty directory and researcher profiles | Completed |
| 22 | Real-time chat (Socket.IO + REST fallback) | Completed |
| 23 | In-app notification inbox with Socket.IO push | Completed |
| 24 | Deadline reminder background service | Completed |
| 25 | JWT auth with httpOnly cookie + session revocation | Completed |
| 26 | Email verification flow | Completed |
| 27 | Forgot/reset password flow | Completed |
| 28 | Cloudflare Turnstile CAPTCHA on register/login | Completed |
| 29 | Audit log (append-only, admin viewer) | Completed |
| 30 | Dynamic form options (admin-managed dropdowns) | Completed |
| 31 | Categories management | Completed |
| 32 | User management (admin) | Completed |
| 33 | Dashboard with role-scoped KPIs and charts | Completed |
| 34 | Reports export (XLSX) | Completed |
| 35 | Monitoring page (admin) | Completed |
| 36 | Settings page (per-user + site-wide) | Completed |
| 37 | Debug mode configuration | Completed |
| 38 | Database migrations (000–059) | Completed |
| 39 | Real roster seed accounts (migrations 022–025) | Completed |
| 40 | Docker Compose for local dev | Completed |
| 41 | Desktop client build mode (`SERVE_CLIENT=true`) | Completed |
| 42 | Rate limiting, XSS sanitization, helmet CSP | Completed |
| 43 | Testing (unit + integration) | Pending |
| 44 | CI/CD pipeline (GitHub Actions) | Pending |
| 45 | Production deployment config (PM2 / nginx) | Pending |

## Next Steps

1. **Testing**: Expand Jest test coverage for services and repositories; add Vitest component tests for the client
2. **CI/CD**: Configure GitHub Actions — lint, test, build on PR
3. **Production**: Configure nginx reverse proxy, PM2 process manager, SSL
4. **E2E**: Add Playwright or Cypress end-to-end tests for critical flows (login, proposal submit, review)