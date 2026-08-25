# EVSU RMEIMS — Desktop App

An Electron shell that turns RMEIMS into a Windows desktop application.

## How it works

The shell does not reimplement anything. On launch it:

1. Picks a free localhost port.
2. Starts the existing `server/index.js` (Express + Socket.IO) as a child
   process, with `SERVE_CLIENT=true` so Express also serves the built React SPA
   from `client/dist`.
3. Waits for `GET /api/health` to answer, then opens a `BrowserWindow` on it.

Because the SPA, `/api`, `/uploads` and `/socket.io` all come from the same
`http://127.0.0.1:<port>` origin, the httpOnly session cookie, file downloads and
the chat websocket work exactly as they do in the browser — no client code
changes were needed.

The child process runs on Electron's bundled Node (`ELECTRON_RUN_AS_NODE`), so
the target machine does **not** need Node.js installed.

## What is NOT bundled

**MySQL.** The app connects to whatever `DB_HOST` in `server/.env` points at —
XAMPP/MySQL on the local machine by default. MySQL must be running before you
launch the app, or startup fails with a dialog.

## Commands

Run from the repository root:

| Command                | What it does                                              |
| ---------------------- | --------------------------------------------------------- |
| `npm run desktop`      | Build the client, then launch the app (development)        |
| `npm run desktop:start`| Launch without rebuilding the client                       |
| `npm run desktop:pack` | Build an unpacked app into `desktop/release/win-unpacked/` |
| `npm run desktop:dist` | Build the portable `.exe` into `desktop/release/`          |

The distributable is `desktop/release/EVSU-RMEIMS-<version>-portable.exe` — a
single self-contained file, no installer, no admin rights.

## Where the app keeps its data

Packaged builds write to `%APPDATA%\EVSU RMEIMS\data\`:

- `uploads/` — proposal documents, profile photos, chat attachments
- `logs/desktop.log` — combined shell + server output; read this first when a
  launch fails
- `logs/error.log`, `logs/combined.log` — the server's own winston logs

In development (`npm run desktop`) these stay in `server/uploads` and
`server/logs`, matching the normal web setup.

## Configuration

Settings come from `server/.env` as usual, with these overridden by the shell:
`PORT`, `SERVE_CLIENT`, `CLIENT_DIST_PATH`, `CLIENT_URL`, `APP_URL`,
`UPLOAD_PATH`, `LOG_DIR`.

**Note:** `server/.env` is copied into the packaged app, so the built `.exe`
contains your `JWT_SECRET` and database credentials. Treat the executable as
internal — do not publish it. For a wider rollout, ship an `.env` with
deployment-specific values instead.

## Build prerequisite (one-time, Windows)

electron-builder needs to extract its `winCodeSign` toolchain, which contains
macOS symlinks that Windows refuses to create without permission. If a build
fails with `Cannot create symbolic link : A required privilege is not held`,
either enable **Windows Developer Mode** (Settings → System → For developers) or
seed the cache manually:

```sh
C="$LOCALAPPDATA/electron-builder/Cache/winCodeSign"
curl -L -o /tmp/wcs.7z https://github.com/electron-userland/electron-builder-binaries/releases/download/winCodeSign-2.6.0/winCodeSign-2.6.0.7z
"desktop/node_modules/7zip-bin/win/x64/7za.exe" x -snld -y -o"$C/winCodeSign-2.6.0" /tmp/wcs.7z
```

The two symlink errors it reports are macOS-only files and are safe to ignore.

## Troubleshooting

**"Timed out waiting for the application server to start"** — MySQL is not
running, or `server/.env` has wrong credentials. Check
`%APPDATA%\EVSU RMEIMS\data\logs\desktop.log`.

**Nothing happens on launch** — the app allows only one instance; an existing
window is focused instead. Check the taskbar.

**Fonts/icons look wrong** — the UI loads Google Fonts and Font Awesome from a
CDN, so it needs internet access to render fully.
