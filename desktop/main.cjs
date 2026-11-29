/**
 * 牛马修仙传 PC V1 — Electron Main Process
 *
 * Architecture:
 *   1. Starts a local HTTP server (game-server.cjs) serving the Cocos web-desktop build
 *   2. Creates a BrowserWindow that loads via http://127.0.0.1:PORT/index.html
 *   3. This avoids file:// protocol issues with SystemJS/fetch()
 *
 * Features:
 *   - compact portrait default window, keeping the game card close to the design reference
 *   - F11 fullscreen toggle
 *   - File-based save via storage.cjs
 *   - Lifecycle: focus/blur/minimize/restore/close all trigger save
 *   - Comprehensive diagnostics: console-message, did-fail-load, render-process-gone
 *   - DevTools auto-open in --dev mode
 *   - 15s boot timeout detection
 */

const { app, BrowserWindow, ipcMain, globalShortcut } = require('electron');
const path = require('path');
const { initStorage, saveGame, loadGame, backupSave, recoverSave } = require('./storage.cjs');
const { GameServer } = require('./game-server.cjs');
const aiBridge = require('./ai-bridge.cjs');

// ── Constants ──────────────────────────────────────────────────────────────
const GAME_TITLE = '牛马修仙传 - 上班也是渡劫';
// PC-first: 1280×720 is the hard baseline (§216); min size keeps the dashboard usable.
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const MIN_WIDTH = 360; /* V46：支持手机视口验收（H5 响应式对齐） */
const MIN_HEIGHT = 400;
const BG_COLOR = '#dfe9e8';
const AUTO_SAVE_INTERVAL_MS = 60_000;
const BOOT_TIMEOUT_MS = 30_000;

let mainWindow = null;
let autoSaveTimer = null;
let gameServer = null;
let bootTimeoutTimer = null;
let gameReady = false;
// F05: set while waiting for the renderer to flush its save on close
let closeFlushInProgress = false;
const isDev = process.argv.includes('--dev') || process.argv.includes('--debug');
const isTestMode = process.env.XIUXIAN_TEST_MODE === '1' || process.argv.includes('--test');

function resolveUserDataPath() {
  const requested = process.env.XIUXIAN_USER_DATA;
  if (!requested) {
    if (isTestMode) throw new Error('XIUXIAN_TEST_MODE requires an absolute XIUXIAN_USER_DATA directory');
    return app.getPath('userData');
  }
  const resolved = path.resolve(requested);
  if (!path.isAbsolute(requested) || path.parse(resolved).root === resolved) {
    throw new Error('XIUXIAN_USER_DATA must be an absolute, non-root directory');
  }
  return resolved;
}

const configuredUserDataPath = resolveUserDataPath();
if (process.env.XIUXIAN_USER_DATA) {
  // Must happen before storage initialization and before BrowserWindow creates
  // a session. This keeps EXE probes and tests out of the player's real data.
  app.setPath('userData', configuredUserDataPath);
}

// ── Storage Init ───────────────────────────────────────────────────────────
// XIUXIAN_USER_DATA 允许自动化烟测把存档重定向到临时目录（未设置时行为不变，
// 永不触碰真实玩家存档）。Electron 的 appData 取自系统 API，无法用 APPDATA 环境变量隔离。
initStorage(app.getPath('userData'));

// V10：NPC 长期记忆持久化到隔离的用户数据目录（绝不写进游戏存档文件）。
try { aiBridge.attachMemoryStore(app.getPath('userData')); } catch (memoryError) {
  console.warn('[ai] memory store attach failed:', memoryError && memoryError.message);
}

function getBuildDir() { return path.join(__dirname, 'build', 'web-desktop'); }
function getBuildIdentity() {
  try {
    const manifest = JSON.parse(require('node:fs').readFileSync(path.join(getBuildDir(), '.xiuxian-build-manifest.json'), 'utf8'));
    return {
      buildId: manifest.buildId || 'unknown',
      gitHead: manifest.gitHead || 'unknown',
      sourceInputsHash: manifest.sourceInputsHash || null,
      artifactHash: manifest.artifactHash || null,
    };
  } catch {
    return { buildId: 'unknown', gitHead: 'unknown', sourceInputsHash: null, artifactHash: null };
  }
}

function getRuntimeInfo() {
  const userData = app.getPath('userData');
  return {
    userData,
    storageRoot: path.join(userData, 'xiuxian-save'),
    savePath: path.join(userData, 'xiuxian-save', 'save.json'),
    renderer: {
      type: 'electron',
      url: mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.getURL ? mainWindow.webContents.getURL() : null,
      contextIsolation: true,
      nodeIntegration: false,
    },
    isPackaged: !!app.isPackaged,
    build: getBuildIdentity(),
  };
}

// ── IPC Handlers ───────────────────────────────────────────────────────────
ipcMain.handle('storage:save', async (_event, data) => {
  try { saveGame(data); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('storage:load', async () => {
  try { return { success: true, data: loadGame() }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('storage:backup', async () => {
  try { backupSave(); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('storage:recover', async () => {
  try { const data = recoverSave(); return { success: true, data }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('app:getVersion', () => app.getVersion());
ipcMain.handle('app:getPath', (_e, name) => app.getPath(name));
ipcMain.handle('app:isElectron', () => true);
ipcMain.handle('app:getRuntimeInfo', () => getRuntimeInfo());

// F05: renderer acks the close-flush save has been written to disk
ipcMain.on('game:save-flushed', () => {
  if (closeFlushInProgress && mainWindow && !mainWindow.isDestroyed()) {
    console.log('[Electron] F05 close flush acked — closing window');
    mainWindow.close();
  }
});

// Fullscreen IPC
ipcMain.handle('window:set-fullscreen', (_e, flag) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setFullScreen(!!flag);
});
ipcMain.handle('window:is-fullscreen', () => {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow.isFullScreen();
  return false;
});
ipcMain.handle('window:minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
});
ipcMain.handle('window:maximize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  }
});
ipcMain.handle('window:close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
});

// ── V6.1 AI NPC IPC ──────────────────────────────────────────────────────────
ipcMain.handle('ai:status', async () => {
  try { return await aiBridge.getStatus(); }
  catch (e) { return { available: false, mode: 'rule', error: e.message }; }
});
ipcMain.handle('ai:chat', async (_e, personaId, message, context) => {
  try { return { success: true, ...await aiBridge.chat(personaId, message, context) }; }
  catch (e) { return { success: false, reply: '……(信号不通)', mode: 'error', error: e.message }; }
});
ipcMain.handle('ai:npc-list', () => {
  try { return { success: true, npcs: aiBridge.getNpcList() }; }
  catch (e) { return { success: false, npcs: [] }; }
});
ipcMain.handle('ai:greeting', (_e, personaId) => {
  try { return { success: true, greeting: aiBridge.getGreeting(personaId) }; }
  catch (e) { return { success: false, greeting: '……' }; }
});
ipcMain.handle('ai:clear-history', (_e, personaId) => {
  try { return aiBridge.clearHistory(personaId); }
  catch (e) { return { success: false }; }
});

// ── Game Ready Signal ──────────────────────────────────────────────────────
ipcMain.on('game:ready', () => {
  gameReady = true;
  if (bootTimeoutTimer) {
    clearTimeout(bootTimeoutTimer);
    bootTimeoutTimer = null;
  }
  console.log('[Electron] ✅ GAME_READY received from renderer');
});

// ── Window Creation ────────────────────────────────────────────────────────
async function createWindow() {
  closeFlushInProgress = false;
  // Start local game server FIRST
  const buildDir = getBuildDir();
  if (!require('fs').existsSync(buildDir)) {
    console.error(`[Electron] Build directory not found: ${buildDir}`);
    console.error('[Electron] Run: cd desktop && npm run build:copy');
    app.quit();
    return;
  }

  gameServer = new GameServer(buildDir);
  let baseUrl;
  try {
    baseUrl = await gameServer.start();
  } catch (e) {
    console.error('[Electron] Failed to start game server:', e);
    app.quit();
    return;
  }

  const gameUrl = `${baseUrl}/index.html`;
  console.log(`[Electron] Loading: ${gameUrl}`);

  mainWindow = new BrowserWindow({
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    title: GAME_TITLE,
    backgroundColor: BG_COLOR,
    resizable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: false,
      // V7.0: 挂机游戏 — 窗口被遮挡/最小化时战斗循环不得冻结（rAF 节流禁用）。
      // 此前 EXE soak 中窗口被遮挡导致 GameLoop 停摆、战斗卡在第 5 关。
      backgroundThrottling: false,
    },
    autoHideMenuBar: true,
  });

  // ── Diagnostics: console-message ────────────────────────────────────────
  // V5.9-N.10 修复:监听器必须先于 loadURL 注册 —— 此前注册在 loadURL 之后,
  // bundle 加载快时 [BOOT]/GAME_READY 日志全部丢失,启动诊断与自动化烟测失去依据。
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    const levelName = ['VERBOSE', 'INFO', 'WARNING', 'ERROR'][level] || `LEVEL${level}`;
    // Forward BOOT logs, warnings, and errors to main process console
    if (level >= 2 || message.startsWith('[BOOT]') || message.startsWith('[COCOS') || message.startsWith('[PC-PATCH]') || message.includes('GAME_READY')) {
      console.log(`[Renderer:${levelName}] ${message} (${sourceId}:${line})`);
    }
  });

  // ── Diagnostics: render-process-gone ────────────────────────────────────
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Electron] Renderer crashed:', details.reason, details.exitCode);
    showRecoveryDialog('修仙途中遭遇心魔', '游戏运行出现异常，请尝试重新启动。');
  });

  // ── Diagnostics: did-fail-load ──────────────────────────────────────────
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron] FAILED TO LOAD: ${errorCode} ${errorDescription} URL=${validatedURL}`);
  });

  // Load via HTTP (NOT file://)
  mainWindow.loadURL(gameUrl);

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    console.log('[Electron] Window shown');
  });

  // DevTools in dev mode (auto-open until black screen is fixed)
  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  // ── Diagnostics: did-finish-load ────────────────────────────────────────
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[Electron] HTML loaded successfully');
    // Start boot timeout AFTER HTML loads (Cocos engine still initializing)
    bootTimeoutTimer = setTimeout(() => {
      if (!gameReady) {
        console.error(`[Electron] GAME_BOOT_TIMEOUT: No GAME_READY signal after ${BOOT_TIMEOUT_MS / 1000}s`);
      }
    }, BOOT_TIMEOUT_MS);
    // Check game runtime state
    mainWindow.webContents.executeJavaScript(`
      (function() {
        const result = {
          readyState: document.readyState,
          title: document.title,
          href: location.href,
          gameDiv: !!document.getElementById('GameDiv'),
          canvas: !!document.querySelector('canvas'),
          canvasWidth: document.querySelector('canvas') ? document.querySelector('canvas').width : 0,
          canvasHeight: document.querySelector('canvas') ? document.querySelector('canvas').height : 0,
        };
        console.log('[Electron] Page state:', JSON.stringify(result, null, 2));
        return result;
      })()
    `).then((state) => {
      console.log(`[Electron] GAME_DIV=${state.gameDiv} CANVAS=${state.canvas} (${state.canvasWidth}x${state.canvasHeight})`);
    }).catch(() => {});
  });

  // did-fail-load listener registered before loadURL (see above)

  // ── Boot timeout (starts after HTML loads) ────────────────────────────────
  // Note: moved to did-finish-load handler below

  // ── Fullscreen toggle (F11) ────────────────────────────────────────────
  globalShortcut.register('F11', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
  });

  // ── Lifecycle save ─────────────────────────────────────────────────────
  mainWindow.on('minimize', () => { sendSaveSignal('minimize'); });
  mainWindow.on('blur', () => { sendSaveSignal('blur'); });
  mainWindow.on('close', (event) => {
    if (closeFlushInProgress) {
      // F05 second pass: flush already acked (or timed out) — allow the close
      cleanup();
      return;
    }
    // F05: intercept the first close, wait for the renderer to flush its
    // save to disk, then close. Safety timeout prevents trapping the user.
    event.preventDefault();
    closeFlushInProgress = true;
    console.log('[Electron] F05 close intercepted — requesting save flush');
    sendSaveSignal('close');
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        console.warn('[Electron] F05 flush timeout (2s) — forcing close');
        mainWindow.close();
      }
    }, 2000);
  });
  mainWindow.on('closed', () => { mainWindow = null; });

  // ── Auto-save ──────────────────────────────────────────────────────────
  autoSaveTimer = setInterval(() => {
    sendSaveSignal('autosave');
  }, AUTO_SAVE_INTERVAL_MS);
}

function sendSaveSignal(reason) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('game:save-requested', { reason, timestamp: Date.now() });
  }
}

function cleanup() {
  if (autoSaveTimer) { clearInterval(autoSaveTimer); autoSaveTimer = null; }
  if (bootTimeoutTimer) { clearTimeout(bootTimeoutTimer); bootTimeoutTimer = null; }
  globalShortcut.unregisterAll();
}

function showRecoveryDialog(title, message) {
  try {
    const { dialog } = require('electron');
    dialog.showErrorBox(title, message);
  } catch {
    console.error(`[Electron] ${title}: ${message}`);
  }
}

// ── App Lifecycle ──────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();
});

app.on('window-all-closed', () => {
  cleanup();
  if (gameServer) { gameServer.stop(); gameServer = null; }
  app.quit();
});

app.on('before-quit', () => {
  sendSaveSignal('before-quit');
  if (gameServer) { gameServer.stop(); gameServer = null; }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// ── Single Instance Lock ──────────────────────────────────────────────────
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// ── Process Error Handlers ─────────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('[Electron:uncaughtException]', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Electron:unhandledRejection]', reason);
});
