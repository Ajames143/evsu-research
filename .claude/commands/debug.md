---
description: Run server or client in debug mode with verbose logging
argument-hint: server | client | all
---

Run the EVSU RMEIMS portal in debug mode.

Target: $ARGUMENTS
- `server` — start the Express API with debug logging
- `client` — start the Vite dev server with source maps
- `all` — start both server and client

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

Vite serves on `http://localhost:5173` with source maps enabled by default in dev
mode, and proxies `/api`, `/uploads`, and the Socket.IO WebSocket to
`http://localhost:3001`.
