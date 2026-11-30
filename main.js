'use strict';

const { app, BrowserWindow, dialog, ipcMain, net, protocol, session } = require('electron');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const APP_ORIGIN = 'voxmiko://bundle';
const RENDERER_ROOT = path.join(__dirname, 'renderer');
const UPDATE_REPOSITORY = 'Kadjiru/VoxMiko-Studio';
const UPDATE_API = `https://api.github.com/repos/${UPDATE_REPOSITORY}/releases?per_page=10`;
let mainWindow;
let mikoWindow;
let availableUpdate;
let downloadedUpdate;
let updateDownloadPromise;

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

function parseVersion(value) {
  const match = String(value || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    raw: match[0],
    numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function compareVersions(leftValue, rightValue) {
  const left = parseVersion(leftValue);
  const right = parseVersion(rightValue);
  if (!left || !right) return 0;
  for (let index = 0; index < 3; index += 1) {
    if (left.numbers[index] !== right.numbers[index]) return left.numbers[index] > right.numbers[index] ? 1 : -1;
  }
  if (!left.prerelease.length && right.prerelease.length) return 1;
  if (left.prerelease.length && !right.prerelease.length) return -1;
  const length = Math.max(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    if (left.prerelease[index] === undefined) return -1;
    if (right.prerelease[index] === undefined) return 1;
    const leftNumber = /^\d+$/.test(left.prerelease[index]) ? Number(left.prerelease[index]) : null;
    const rightNumber = /^\d+$/.test(right.prerelease[index]) ? Number(right.prerelease[index]) : null;
    if (leftNumber !== null && rightNumber !== null && leftNumber !== rightNumber) return leftNumber > rightNumber ? 1 : -1;
    if (leftNumber !== null && rightNumber === null) return -1;
    if (leftNumber === null && rightNumber !== null) return 1;
    const comparison = left.prerelease[index].localeCompare(right.prerelease[index]);
    if (comparison) return comparison > 0 ? 1 : -1;
  }
  return 0;
}

async function fetchGithub(url) {
  const response = await net.fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `VoxMiko-Studio/${app.getVersion()}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok) throw new Error(`GitHub ответил ${response.status}.`);
  return response;
}

async function checkForUpdates() {
  const currentVersion = app.getVersion();
  const response = await fetchGithub(UPDATE_API);
  const releases = await response.json();
  if (!Array.isArray(releases)) throw new Error('Некорректный ответ сервера обновлений.');
  const release = releases
    .filter((item) => !item.draft && parseVersion(item.tag_name))
    .sort((a, b) => compareVersions(b.tag_name, a.tag_name))[0];
  if (!release || compareVersions(release.tag_name, currentVersion) <= 0) {
    availableUpdate = undefined;
    return { status: 'up-to-date', currentVersion };
  }

  const assets = Array.isArray(release.assets) ? release.assets : [];
  const installer = assets.find((asset) => /win-x64-setup\.exe$/i.test(asset.name));
  const checksums = assets.find((asset) => /^SHA256SUMS\.txt$/i.test(asset.name));
  if (!installer || !checksums) throw new Error('Релиз найден, но установщик или SHA256SUMS.txt отсутствует.');

  availableUpdate = {
    version: parseVersion(release.tag_name).raw,
    tag: release.tag_name,
    notes: String(release.body || '').slice(0, 4000),
    publishedAt: release.published_at,
    installer: { name: installer.name, url: installer.browser_download_url, size: installer.size },
    checksumsUrl: checksums.browser_download_url,
  };
  return {
    status: 'available',
    currentVersion,
    version: availableUpdate.version,
    tag: availableUpdate.tag,
    notes: availableUpdate.notes,
    publishedAt: availableUpdate.publishedAt,
    assetName: availableUpdate.installer.name,
    size: availableUpdate.installer.size,
  };
}

async function downloadUpdate() {
  if (downloadedUpdate && downloadedUpdate.version === availableUpdate?.version) {
    return { ok: true, version: downloadedUpdate.version, ready: true };
  }
  if (!availableUpdate) throw new Error('Сначала проверьте наличие обновлений.');
  if (updateDownloadPromise) return updateDownloadPromise;

  updateDownloadPromise = (async () => {
    const checksumResponse = await fetchGithub(availableUpdate.checksumsUrl);
    const checksumText = await checksumResponse.text();
    const checksumLine = checksumText.split(/\r?\n/).find((line) => line.trim().endsWith(availableUpdate.installer.name));
    const expectedHash = checksumLine?.trim().split(/\s+/)[0]?.toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(expectedHash || '')) throw new Error('Не найден корректный SHA-256 установщика.');

    const updateDir = path.join(app.getPath('temp'), 'VoxMiko-Updates');
    await fs.mkdir(updateDir, { recursive: true });
    const finalPath = path.join(updateDir, safeName(availableUpdate.installer.name, 'VoxMiko-update.exe'));
    const partialPath = `${finalPath}.download`;
    await fs.rm(partialPath, { force: true });

    const response = await fetchGithub(availableUpdate.installer.url);
    if (!response.body) throw new Error('Сервер не передал данные установщика.');
    const total = Number(response.headers.get('content-length')) || availableUpdate.installer.size || 0;
    const file = await fs.open(partialPath, 'w');
    const hash = crypto.createHash('sha256');
    const reader = response.body.getReader();
    let received = 0;
    let streamError;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        await file.write(chunk);
        hash.update(chunk);
        received += chunk.length;
        mainWindow?.webContents.send('update:progress', {
          received,
          total,
          percent: total ? Math.min(100, Math.round((received / total) * 100)) : 0,
        });
      }
    } catch (error) {
      streamError = error;
    } finally {
      await file.close();
    }
    if (streamError) {
      await fs.rm(partialPath, { force: true });
      throw streamError;
    }

    const actualHash = hash.digest('hex');
    if (actualHash !== expectedHash) {
      await fs.rm(partialPath, { force: true });
      throw new Error('SHA-256 не совпал. Обновление удалено и не будет запущено.');
    }
    await fs.rm(finalPath, { force: true });
    await fs.rename(partialPath, finalPath);
    downloadedUpdate = { path: finalPath, version: availableUpdate.version, hash: actualHash };
    return { ok: true, version: downloadedUpdate.version, ready: true };
  })();

  try {
    return await updateDownloadPromise;
  } finally {
    updateDownloadPromise = undefined;
  }
}

async function installDownloadedUpdate() {
  if (!downloadedUpdate) throw new Error('Проверенное обновление ещё не скачано.');
  const allowedRoot = path.resolve(app.getPath('temp'), 'VoxMiko-Updates');
  const installerPath = path.resolve(downloadedUpdate.path);
  const relation = path.relative(allowedRoot, installerPath);
  if (relation.startsWith('..') || path.isAbsolute(relation) || path.extname(installerPath).toLowerCase() !== '.exe') {
    throw new Error('Недопустимый путь установщика.');
  }
  const stat = await fs.stat(installerPath);
  if (!stat.isFile() || stat.size < 1024 * 1024) throw new Error('Файл обновления повреждён.');
  const child = spawn(installerPath, ['/CLOSEAPPLICATIONS', '/NORESTART'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();
  setTimeout(() => app.quit(), 350);
  return { ok: true };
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
    if (mikoWindow && !mikoWindow.isDestroyed()) mikoWindow.close();
    mainWindow = undefined;
  });
}

function createMikoWindow() {
  if (mikoWindow && !mikoWindow.isDestroyed()) {
    if (mikoWindow.isMinimized()) mikoWindow.restore();
    mikoWindow.show();
    mikoWindow.focus();
    return;
  }
  mikoWindow = new BrowserWindow({
    width: 430,
    height: 680,
    minWidth: 380,
    minHeight: 540,
    show: false,
    frame: false,
    backgroundColor: '#090a12',
    title: 'Мико · VoxMiko',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  mikoWindow.setMenu(null);
  mikoWindow.loadURL(`${APP_ORIGIN}/miko.html`);
  mikoWindow.once('ready-to-show', () => { mikoWindow?.center(); mikoWindow?.show(); });
  mikoWindow.webContents.on('will-navigate', (event, url) => { if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault(); });
  mikoWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mikoWindow.on('closed', () => { mikoWindow = undefined; });
}

function registerIpc() {
  ipcMain.on('window:control', (event, action) => {
    if (!isTrustedSender(event) || !mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
    if (action === 'close') mainWindow.close();
  });

  ipcMain.on('miko:open', (event) => {
    if (isTrustedSender(event)) createMikoWindow();
  });

  ipcMain.on('miko:window-control', (event, action) => {
    if (!isTrustedSender(event) || !mikoWindow || mikoWindow.isDestroyed()) return;
    if (action === 'minimize') mikoWindow.minimize();
    if (action === 'close') mikoWindow.close();
  });

  ipcMain.handle('app:version', (event) => (isTrustedSender(event) ? app.getVersion() : ''));

  ipcMain.handle('update:check', async (event) => {
    if (!isTrustedSender(event)) return { status: 'error', message: 'Недоверенный источник.' };
    try {
      return await checkForUpdates();
    } catch (error) {
      return { status: 'error', currentVersion: app.getVersion(), message: error.message || 'Проверка обновлений не удалась.' };
    }
  });

  ipcMain.handle('update:download', async (event) => {
    if (!isTrustedSender(event)) return { ok: false, message: 'Недоверенный источник.' };
    try {
      return await downloadUpdate();
    } catch (error) {
      return { ok: false, message: error.message || 'Загрузка обновления не удалась.' };
    }
  });

  ipcMain.handle('update:install', async (event) => {
    if (!isTrustedSender(event)) return { ok: false, message: 'Недоверенный источник.' };
    try {
      return await installDownloadedUpdate();
    } catch (error) {
      return { ok: false, message: error.message || 'Не удалось запустить установщик.' };
    }
  });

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

