# Debug Mode

This document describes the debug mode workflow for the EVSU Research Portal project.

## Purpose

Debug mode enables verbose logging and fast local development for both the backend and frontend.

## Server Debug Mode

```bash
cd server
DEBUG=evsu-research:* npm run dev
```

This starts the Express API with debug logging enabled and watches for backend changes.

## Client Debug Mode

```bash
cd client
npm run dev
```

This starts the Vite development server with source maps enabled. The client proxies `/api` and `/uploads` to the backend server.

## Combined Debug Mode

Run both the server and client in separate terminals for full-stack local debugging.
