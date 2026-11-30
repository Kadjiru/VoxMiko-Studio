'use strict';

const { app, BrowserWindow, dialog, ipcMain, net, protocol, session } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_ORIGIN = 'voxmiko://bundle';
const RENDERER_ROOT = path.join(__dirname, 'renderer');
let mainWindow;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'voxmiko',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function isTrustedSender(event) {
  const senderUrl = event.senderFrame?.url ?? '';
  return senderUrl === `${APP_ORIGIN}/index.html` || senderUrl.startsWith(`${APP_ORIGIN}/`);
}

function safeName(value, fallback) {
  const cleaned = String(value ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\.+$/g, '')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

async function serveApp(request) {
  const requestUrl = new URL(request.url);
  if (requestUrl.host !== 'bundle') {
    return new Response('Not found', { status: 404 });
  }

  let relativePath = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, '') || 'index.html';
  const resolvedPath = path.resolve(RENDERER_ROOT, relativePath);
  const relation = path.relative(RENDERER_ROOT, resolvedPath);

  if (relation.startsWith('..') || path.isAbsolute(relation)) {
    return new Response('Forbidden', { status: 403 });
  }

  try {
    return await net.fetch(pathToFileURL(resolvedPath).toString());
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

function configurePermissions() {
  const appSession = session.defaultSession;
  const isAppOrigin = (origin) => origin === APP_ORIGIN || origin.startsWith(`${APP_ORIGIN}/`);

  appSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return permission === 'media' && isAppOrigin(requestingOrigin);
  });

  appSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details.requestingUrl || webContents.getURL();
    callback(permission === 'media' && isAppOrigin(origin));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1180,
    minHeight: 740,
    show: false,
    frame: false,
    backgroundColor: '#090a12',
    title: 'VoxMiko Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.setMenu(null);
  mainWindow.loadURL(`${APP_ORIGIN}/index.html`);
  mainWindow.once('ready-to-show', () => mainWindow?.show());

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:maximized', false));
  mainWindow.on('closed', () => {
    mainWindow = undefined;
  });
}

function registerIpc() {
  ipcMain.on('window:control', (event, action) => {
    if (!isTrustedSender(event) || !mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    if (action === 'close') mainWindow.close();
  });

  ipcMain.handle('app:version', (event) => (isTrustedSender(event) ? app.getVersion() : ''));

  ipcMain.handle('preset:save', async (event, payload) => {
    if (!isTrustedSender(event)) return { ok: false };
    const fileName = `${safeName(payload?.name, 'VoxMiko-preset')}.voxmiko.json`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Экспорт пресета VoxMiko',
      defaultPath: fileName,
      filters: [{ name: 'VoxMiko preset', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    await fs.writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { ok: true, filePath: result.filePath };
  });

  ipcMain.handle('preset:open', async (event) => {
    if (!isTrustedSender(event)) return { ok: false };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Импорт пресета VoxMiko',
      properties: ['openFile'],
      filters: [{ name: 'VoxMiko preset', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths[0]) return { ok: false, canceled: true };
    const stat = await fs.stat(result.filePaths[0]);
    if (stat.size > 256 * 1024) throw new Error('Файл пресета слишком большой.');
    const content = await fs.readFile(result.filePaths[0], 'utf8');
    return { ok: true, content, filePath: result.filePaths[0] };
  });

  ipcMain.handle('recording:save', async (event, bytes, suggestedName) => {
    if (!isTrustedSender(event)) return { ok: false };
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > 1024 * 1024 * 1024) {
      throw new Error('Некорректные данные записи.');
    }
    const fileName = `${safeName(suggestedName, 'VoxMiko-recording')}.webm`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Сохранить обработанную запись',
      defaultPath: fileName,
      filters: [{ name: 'WebM Opus audio', extensions: ['webm'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    await fs.writeFile(result.filePath, Buffer.from(bytes));
    return { ok: true, filePath: result.filePath };
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    await protocol.handle('voxmiko', serveApp);
    configurePermissions();
    registerIpc();
    createWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

