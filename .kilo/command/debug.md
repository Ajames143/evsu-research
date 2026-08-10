---
description: Run server or client in debug mode with verbose logging
agent: claude-orchestrator
---

Run the EVSU Research Portal in debug mode.

Use $ARGUMENTS to specify the target:
- `debug server` — start the Express API with debug logging
- `debug client` — start the Vite dev server with source maps
- `debug all` — start both server and client

## Server Debug

```bash
cd server
DEBUG=evsu-research:* npm run dev
```

## Client Debug

```bash
cd client
npm run dev
```

Vite serves on `http://localhost:5173` with source maps enabled by default in dev mode.
The Vite dev server proxies `/api` and `/uploads` to `http://localhost:3001`.