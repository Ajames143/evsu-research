/**
 * EVSU RMEIMS — Electron desktop shell.
 *
 * Boots the existing Express/Socket.IO API as a child process, tells it to also
 * serve the built React SPA (SERVE_CLIENT=true), then points a BrowserWindow at
 * it. Client, API, /uploads and /socket.io therefore share one http://127.0.0.1
 * origin, so the httpOnly session cookie and the websocket work unchanged.
 *
 * MySQL is NOT bundled — the app connects to whatever DB_HOST the server's .env
 * points at (XAMPP/MySQL on this machine by default).
 */
const { app, BrowserWindow, shell, dialog, Menu } = require('electron');
const { fork } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const os = require('os');

// A packaged Windows app has no console, so a crash before the window exists is
// otherwise invisible. Record it somewhere predictable and surface it.
const CRASH_LOG = path.join(os.tmpdir(), 'evsu-rmeims-desktop-crash.log');
process.on('uncaughtException', (err) => {
  try {
    fs.appendFileSync(CRASH_LOG, `\n[${new Date().toISOString()}] ${err.stack || err}\n`);
  } catch { /* nothing more we can do */ }
  try { dialog.showErrorBox('EVSU RMEIMS — unexpected error', String(err.stack || err)); } catch { /* pre-ready */ }
  app.exit(1);
});

const isPackaged = app.isPackaged;

// In development everything sits next to the repo; when packaged, electron-builder
// copies server/ and client/dist into the resources directory.
const ROOT        = isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const SERVER_DIR  = path.join(ROOT, 'server');
const SERVER_ENTRY = path.join(SERVER_DIR, 'index.js');
const CLIENT_DIST = path.join(ROOT, 'client', 'dist');

// Uploads and logs must live somewhere writable — the install directory is not.
const DATA_DIR   = isPackaged ? path.join(app.getPath('userData'), 'data') : SERVER_DIR;
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

let serverProcess = null;
let mainWindow = null;
let serverPort = null;
const serverLog = [];

// A packaged Windows app has no console, so mirror everything to a file the
// user (or support) can read after a failed launch.
const DESKTOP_LOG = path.join(DATA_DIR, 'logs', 'desktop.log');
function recordLog(chunk) {
  const text = chunk.toString();
  process.stdout.write(text);
  serverLog.push(text);
  if (serverLog.length > 200) serverLog.shift();
  try {
    fs.mkdirSync(path.dirname(DESKTOP_LOG), { recursive: true });
    fs.appendFileSync(DESKTOP_LOG, text);
  } catch { /* logging must never break startup */ }
}

/** Ask the OS for a free port so a second instance / running dev server can't clash. */
function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function startServer(port) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  const env = {
    ...process.env,
    NODE_ENV: process.env.NODE_ENV || 'production',
    DEPLOYMENT_TARGET: 'desktop',
    PORT: String(port),
    SERVE_CLIENT: 'true',
    CLIENT_DIST_PATH: CLIENT_DIST,
    CLIENT_URL: `http://127.0.0.1:${port}`,
    APP_URL: `http://127.0.0.1:${port}`,
    UPLOAD_PATH: UPLOAD_DIR,
    LOG_DIR: path.join(DATA_DIR, 'logs'),
    // fork() below runs Electron's own binary in pure-Node mode, so no separate
    // Node.js installation is required on the target machine.
    ELECTRON_RUN_AS_NODE: '1',
  };

  serverProcess = fork(SERVER_ENTRY, [], {
    cwd: SERVER_DIR,
    env,
    execPath: process.execPath,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });

  serverProcess.stdout.on('data', recordLog);
  serverProcess.stderr.on('data', recordLog);
  serverProcess.on('error', (err) => recordLog(`[server spawn error] ${err.stack || err}\n`));

  serverProcess.on('exit', (code, signal) => {
    serverProcess = null;
    if (app.isQuitting || code === 0) return;
    dialog.showErrorBox(
      'EVSU RMEIMS — server stopped',
      `The application server exited unexpectedly (code ${code}, signal ${signal}).\n\n` +
      `Last output:\n${serverLog.slice(-20).join('')}`
    );
    app.quit();
  });
}

/** Poll /api/health until the API answers, or give up after ~30s. */
function waitForServer(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (!serverProcess) return reject(new Error('Server process exited during startup.'));
      const req = http.get(
        { host: '127.0.0.1', port, path: '/api/health', timeout: 2000 },
        (res) => {
          res.resume();
          if (res.statusCode === 200) return resolve();
          retry();
        }
      );
      req.on('timeout', () => req.destroy());
      req.on('error', retry);
    };
    const retry = () => {
      if (Date.now() > deadline) {
        return reject(new Error('Timed out waiting for the application server to start.'));
      }
      setTimeout(attempt, 400);
    };
    attempt();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: '#0f172a',
    title: 'EVSU RMEIMS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  // Anything the app tries to open in a new window (external links, downloads
  // opened via target=_blank) goes to the user's real browser instead.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Keep in-window navigation on our own origin.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${serverPort}`)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  return mainWindow.loadURL(`http://127.0.0.1:${serverPort}/`);
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [{ role: 'quit' }],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' }, { role: 'forceReload' }, { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
        { role: 'togglefullscreen' }, { role: 'toggleDevTools' },
      ],
    },
  ]));
}

// One running instance only — a second launch focuses the existing window
// instead of starting a second API server against the same database.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    buildMenu();
    try {
      recordLog(`\n[${new Date().toISOString()}] starting — packaged=${isPackaged} root=${ROOT}\n`);
      if (!fs.existsSync(SERVER_ENTRY)) {
        throw new Error(`Server not found at ${SERVER_ENTRY}`);
      }
      if (!fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
        throw new Error(
          `Built client not found at ${CLIENT_DIST}.\n\nRun "npm run build" in the project root first.`
        );
      }
      serverPort = await findFreePort();
      startServer(serverPort);
      await waitForServer(serverPort);
      await createWindow();
    } catch (err) {
      dialog.showErrorBox(
        'EVSU RMEIMS — startup failed',
        `${err.message}\n\nCheck that MySQL is running and server/.env is configured.\n\n` +
        `Server output:\n${serverLog.slice(-20).join('')}`
      );
      app.quit();
    }
  });
}

app.on('window-all-closed', () => app.quit());

app.on('before-quit', () => { app.isQuitting = true; });

// Make sure the API child never outlives the app.
const stopServer = () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
};
app.on('will-quit', stopServer);
process.on('exit', stopServer);
