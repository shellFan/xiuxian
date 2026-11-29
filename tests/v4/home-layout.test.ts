import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ELECTRON_CHILD_FLAG = '--desktop-ui-repair-child';

if (!process.versions.electron || process.env.ELECTRON_RUN_AS_NODE) {
  const electron = require(join(process.cwd(), 'desktop', 'node_modules', 'electron')) as string;
  const childEnv = { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: 'true' } as Record<string, string | undefined>;

  delete childEnv.ELECTRON_RUN_AS_NODE;
  const result = spawnSync(electron, [__filename, ELECTRON_CHILD_FLAG, '--enable-logging'], {
    cwd: process.cwd(),  env: childEnv,
    encoding: 'utf8',
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert.equal(result.status, 0, `home layout contract exited with ${result.status}`);
} else {
  void runInElectron();
}

async function runInElectron(): Promise<void> {
  const { app, BrowserWindow } = require('electron') as {
    app: { disableHardwareAcceleration(): void; whenReady(): Promise<void>; quit(): void; exit(code: number): void };
    BrowserWindow: new (options: Record<string, unknown>) => ElectronWindow;
  };
  try {
    app.disableHardwareAcceleration();
    await app.whenReady();
    const css = readFileSync(join(process.cwd(), 'desktop', 'ui-overlay.css'), 'utf8');
    const overlay = readFileSync(join(process.cwd(), 'desktop', 'ui-overlay.js'), 'utf8');

    const win = new BrowserWindow({
      width: 1280,
      height: 720,
      useContentSize: true,
      show: false,
      webPreferences: { contextIsolation: false, sandbox: false, nodeIntegration: true },
    });
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(
      `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div id="UiOverlay"></div></body></html>`,
    )}`);

    await win.webContents.executeJavaScript(`(function () { try {
      window.__home = {
        clock: { dayNumber: 1, hour: 10, minute: 0, weekday: 1, isWeekend: false, isWorkingHours: true },
        work: { countdownMs: 8 * 3600 * 1000, standardWorkSeconds: 3600, overtimeSeconds: 0, freeOvertimeSeconds: 0, paidFishingSalary: 0, timeline: [] },
        overtime: null,
        overtimeStatus: null,
        workMode: 'WORK',
        cultivateCalls: 0,
        modeCalls: [],
        cultivateCooldown: 0,
      };
      window.V2UI = { init: function () {} };
      window.__GAME_FACADE__ = {
        snapshot: function () { return { careerLevel: 1, salary: 288, performance: 35, cultivationExp: 166, spiritStones: 42, mind: 86, maxMind: 100, workMode: window.__home.workMode, isFishingMode: false, salaryEfficiency: 1, cultivationEfficiency: 1 }; },
        queryCareer: function () { return { name: '实习牛马', realm: '炼气一层', requiredExp: 1000 }; },
        queryKpi: function () { return { items: [] }; },
        queryGameClock: function () { return Object.assign({}, window.__home.clock); },
        queryWorkToday: function () { return Object.assign({}, window.__home.work); },
        queryOvertime: function () { return window.__home.overtime ? Object.assign({}, window.__home.overtime) : null; },
        queryOvertimeStatus: function () { return window.__home.overtimeStatus ? Object.assign({}, window.__home.overtimeStatus) : null; },
        queryGameDay: function () { return { dayIndex: 1, income: { salary: 3.2 }, settlementInputs: { paidFishingSalary: 0 } }; },
        queryCanSettleDay: function () { return window.__home.clock.hour >= 18; },
        queryCultivationCooldown: function () { return window.__home.cultivateCooldown; },
        cultivate: function () { window.__home.cultivateCalls += 1; return { cultivationExp: 4, totalExp: 170, cooldownSeconds: 5, cooldownRemaining: 0, mindEfficiency: 1 }; },
        changeWorkMode: function (mode) { window.__home.modeCalls.push(mode); window.__home.workMode = mode; return { success: true }; },
        queryAutoBattle: function () { return null; },
        queryRealmState: function () { return null; },
        queryCharacterCreation: function () { return null; },
        queryCharacterOnboarding: function () { return { step: 'COMPLETE' }; },
        queryAssignedTasks: function () { return { top: [], all: [], openCount: 0 }; },
        queryBattle: function () { return null; },
        queryIncidentState: function () { return { active: null, recent: [], risk: 0 }; },
        queryOfflineDecisions: function () { return { session: null, current: null, items: [], overflowSummary: null }; },
        queryV2CurrentEvent: function () { return null; },
        queryWeekendChosen: function () { return true; },
        queryWeekendOptions: function () { return []; },
        queryCurrentEvent: function () { return null; },
        queryFinishedBattle: function () { return null; },
        queryNextPresentation: function () { return null; },
        queryTutorial: function () { return { currentStep: window.__home.tutorialStep || 'WELCOME', isCompleted: !!window.__home.tutorialCompleted, steps: ['WELCOME', 'FIRST_WORK', 'FIRST_FISH', 'FIRST_CULTIVATE', 'FIRST_TASK'], stepIndex: 0 }; },
        queryMessengerBadge: function () { return { totalUnread: 0, hasCritical: false }; },
        queryConversations: function () { return []; },
        queryDailySituation: function () { return null; },
        queryTodayCapacity: function () { return null; },
        queryCompany: function () { return null; },
        queryTodaySituation: function () { return null; },
        queryFatigueView: function () { return null; },
        queryBurnout: function () { return null; },
        queryNowGoal: function () { return null; },
        queryGoals: function () { return []; },
        queryTomorrowHook: function () { return ''; },
        queryEvidence: function () { return []; },
        queryNpcViews: function () { return []; },
        queryTaskConfigs: function () { return []; },
        queryActiveTasks: function () { return []; },
        queryRates: function () { return { salaryPerMin: 3.2, cultivationPerMin: 1.2, mindPerMin: 0.1 }; },
        queryProfessionDepth: function () { return null; }
      };
      return { ok: true };
    } catch (error) { return { ok: false, message: error && error.stack ? error.stack : String(error) }; } })()`);
    await win.webContents.executeJavaScript(`(function () { try { (0, eval)(${JSON.stringify(overlay)}); return { ok: true }; } catch (error) { return { ok: false, message: error && error.stack ? error.stack : String(error) }; } })()`);
    await waitFor(win, `document.querySelector('.ux47-act-card[data-action="mode"][data-mode="WORK"]') !== null`);

    /* 1. 三个分辨率均为单列布局，无横向溢出，底部导航可达（V46 五 Tab）。 */
    const viewports: Array<[string, number, number]> = [['1280', 1280, 720], ['1600', 1600, 900], ['1920', 1920, 1080]];
    for (const [name, width, height] of viewports) {
      await win.setContentSize(width, height);
      await delay(320);
      const state = await win.webContents.executeJavaScript(`({
        layout: !!document.querySelector('.ux47-layout'),
        horizontalOverflow: document.querySelector('#UiBody').scrollWidth > document.querySelector('#UiBody').clientWidth,
        bottomNav: document.querySelector('.ux-nav').getBoundingClientRect().bottom <= innerHeight + 1,
        navTabs: document.querySelectorAll('.ux-nav [data-nav]').length,
        modeCards: document.querySelectorAll('.ux47-act-card[data-action="mode"]').length
      })`);
      assert.equal(state.horizontalOverflow, false, `${name}×${height} home has no horizontal overflow`);
      assert.equal(state.layout, true, `${name}×${width} home renders the V47 four-block layout`);
      assert.equal(state.bottomNav, true, `${name} bottom navigation stays inside the viewport`);
      assert.equal(state.navTabs, 5, `${name} bottom navigation stays at the V46 five-tab architecture`);
      assert.equal(state.modeCards, 4, `${name} mode cards are rendered`);
    }
    await win.setContentSize(1280, 720);
    await delay(320);

    /* 2. 行动卡点击会直接切换实际工作模式，并同步详情卡与选中态。 */
    for (const action of ['FISHING', 'CULTIVATING', 'SOCIAL', 'WORK'].map(fix)) {
      await win.webContents.executeJavaScript(`document.querySelector('.ux47-act-card[data-action="mode"][data-mode="${action}"]').click()`);
      const detail = await win.webContents.executeJavaScript(`({
        head: (document.querySelector('.ux47-detail-head b') || {}).textContent || '',
        mode: window.__home.workMode,
        selected: (document.querySelector('.ux47-act-card.is-active') || {}).getAttribute ? document.querySelector('.ux47-act-card.is-active').getAttribute('data-mode') : null,
        calls: window.__home.modeCalls.slice()
      })`);
      assert.equal(detail.mode, action, `clicking ${action} calls the facade to change the mode`);
      assert.equal(detail.selected, action, `clicking ${action} marks the active mode card`);
      assert.equal(detail.calls[detail.calls.length - 1], action, `clicking ${action} records one mode change`);
      assert.match(detail.head, new RegExp(ACTION_LABELS[action]), `clicking ${action} updates the detail card label`);
    }

    /* 3. 修炼 CTA 调用真实 facade.cultivate()（§32）。 */
    await win.webContents.executeJavaScript(`document.querySelector('.ux47-act-card[data-action="mode"][data-mode="CULTIVATING"]').click()`);
    await win.webContents.executeJavaScript(`document.querySelector('.ux47-detail-cta [data-action="cultivate"]').click()`);
    const cultivateState = await win.webContents.executeJavaScript(`({ calls: window.__home.cultivateCalls })`);
    assert.equal(cultivateState.calls, 1, '开始修炼 must invoke the real facade.cultivate() (§32)');

    /* 4. 冷却中的修炼按钮要说明原因（§85）。 */
    await win.webContents.executeJavaScript(`
      window.__home.cultivateCooldown = 30;
      window.__home.cultivateCalls = 0;
      window.UiOverlay.refresh();
    `);
    const cdBtn = await win.webContents.executeJavaScript(`({
      label: (document.querySelector('.ux47-detail-cta [data-action="cultivate"]') || {}).textContent || ''
    })`);
    assert.match(cdBtn.label, /冷却中/, 'cooldown is announced on the button (§85)');
    await win.webContents.executeJavaScript(`window.__home.cultivateCooldown = 0;`);

    /* 5. FISHING 默认选中跟随工作状态（§88~§91）。 */
    const win2 = new BrowserWindow({
      width: 1280,
      height: 720,
      useContentSize: true,
      show: false,
      webPreferences: { contextIsolation: false, sandbox: false, nodeIntegration: true },
    });
    await win2.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(
      `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div id="UiOverlay"></div></body></html>`,
    )}`);
    await win2.webContents.executeJavaScript(`(function () {
      window.__home = {
        clock: { dayNumber: 1, hour: 10, minute: 0, weekday: 1, isWeekend: false, isWorkingHours: true },
        work: { countdownMs: 8 * 3600 * 1000, standardWorkSeconds: 3600, overtimeSeconds: 0, freeOvertimeSeconds: 0, paidFishingSalary: 1.23, timeline: [] },
        overtime: null, overtimeStatus: null, workMode: 'FISHING',
        cultivateCalls: 0, modeCalls: [], cultivateCooldown: 0
      };
      window.V2UI = { init: function () {} };
      window.__GAME_FACADE__ = {
        snapshot: function () { return { careerLevel: 1, salary: 288, performance: 35, cultivationExp: 166, spiritStones: 42, mind: 86, maxMind: 100, workMode: window.__home.workMode, isFishingMode: true, salaryEfficiency: 1, cultivationEfficiency: 1 }; },
        queryCareer: function () { return { name: '实习牛马', realm: '炼气一层', requiredExp: 1000 }; },
        queryKpi: function () { return { items: [] }; },
        queryGameClock: function () { return Object.assign({}, window.__home.clock); },
        queryWorkToday: function () { return Object.assign({}, window.__home.work); },
        queryOvertime: function () { return window.__home.overtime ? Object.assign({}, window.__home.overtime) : null; },
        queryOvertimeStatus: function () { return window.__home.overtimeStatus ? Object.assign({}, window.__home.overtimeStatus) : null; },
        queryGameDay: function () { return { dayIndex: 1, income: { salary: 3.2 }, settlementInputs: { paidFishingSalary: 0 } }; },
        queryCanSettleDay: function () { return window.__home.clock.hour >= 18; },
        queryCultivationCooldown: function () { return window.__home.cultivateCooldown; },
        cultivate: function () { window.__home.cultivateCalls += 1; return { cultivationExp: 4, totalExp: 170, cooldownSeconds: 5, cooldownRemaining: 0, mindEfficiency: 1 }; },
        changeWorkMode: function (mode) { window.__home.modeCalls.push(mode); window.__home.workMode = mode; return { success: true }; },
        queryAutoBattle: function () { return null; },
        queryRealmState: function () { return null; },
        queryCharacterCreation: function () { return null; },
        queryCharacterOnboarding: function () { return { step: 'COMPLETE' }; },
        queryAssignedTasks: function () { return { top: [], all: [], openCount: 0 }; },
        queryBattle: function () { return null; },
        queryIncidentState: function () { return { active: null, recent: [], risk: 0 }; },
        queryOfflineDecisions: function () { return { session: null, current: null, items: [], overflowSummary: null }; },
        queryV2CurrentEvent: function () { return null; },
        queryWeekendChosen: function () { return true; },
        queryWeekendOptions: function () { return []; },
        queryCurrentEvent: function () { return null; },
        queryFinishedBattle: function () { return null; },
        queryNextPresentation: function () { return null; },
        queryMessengerBadge: function () { return { totalUnread: 0, hasCritical: false }; },
        queryConversations: function () { return []; },
        queryDailySituation: function () { return null; },
        queryTodayCapacity: function () { return null; },
        queryCompany: function () { return null; },
        queryTodaySituation: function () { return null; },
        queryFatigueView: function () { return null; },
        queryBurnout: function () { return null; },
        queryNowGoal: function () { return null; },
        queryGoals: function () { return []; },
        queryTomorrowHook: function () { return ''; },
        queryEvidence: function () { return []; },
        queryNpcViews: function () { return []; },
        queryTaskConfigs: function () { return []; },
        queryActiveTasks: function () { return []; },
        queryRates: function () { return { salaryPerMin: 3.2, cultivationPerMin: 1.2, mindPerMin: 0.1 }; },
        queryProfessionDepth: function () { return null; }
      };
    })()`);
    await win2.webContents.executeJavaScript(`(0, eval)(${JSON.stringify(overlay)})`);
    await waitFor(win2, `document.querySelector('.ux47-act-card.is-active') !== null`);
    assert.equal(
      await win2.webContents.executeJavaScript(`document.querySelector('.ux47-act-card.is-active').getAttribute('data-mode')`),
      'FISHING',
      'running card is flagged (§83)',
    );

    /* 6. 加班询问与下班结算 CTA 在洞府首页可达（V10.1 修复：旧入口在 legacy 首页不可达）。 */
    await win2.webContents.executeJavaScript(`
      window.__home.clock = { dayNumber: 1, hour: 17, minute: 55, weekday: 1, isWeekend: false, isWorkingHours: true };
      window.__home.overtime = { source: 'REQUESTED', free: true, plannedSeconds: 7200, elapsedSeconds: 0, mode: null, status: 'OFFERED', startedAt: null };
      window.__home.overtimeStatus = { source: 'REQUESTED', free: true, status: 'OFFERED' };
      window.UiOverlay.refresh();
    `);
    const offer = await win2.webContents.executeJavaScript(`({
      accept: clickable('[data-action="acceptFreeOvertime"]'),
      decline: clickable('[data-action="declineOvertime"]')
    })`);
    assert.equal(offer.accept && offer.decline, true, '17:55 OFFERED exposes accept/decline controls on the cave home');

    await win2.webContents.executeJavaScript(`
      window.__home.clock = { dayNumber: 1, hour: 18, minute: 0, weekday: 1, isWeekend: false, isWorkingHours: false };
      window.__home.overtime = null; window.__home.overtimeStatus = null;
      window.__home.work.countdownMs = 0;
      window.UiOverlay.refresh();
    `);
    const settled = await win2.webContents.executeJavaScript(`({
      settle: clickable('[data-action="doSettle"]')
    })`);
    assert.equal(settled.settle, true, '18:00 exposes settlement control on the cave home');

    console.log('home layout & action selector contract tests passed (V47 cave home)');
    win.destroy();
    win2.destroy();
    app.quit();
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
}

/* 测试里的 CULTIVATION 选择器 id 是 CULTIVATING（工作模式枚举），这里统一 */
function fix(id: string): string {
  return id === 'CULTIVATION' ? 'CULTIVATING' : id;
}

const ACTION_LABELS: Record<string, string> = {
  WORK: '努力工作',
  FISHING: '带薪摸鱼',
  CULTIVATING: '修炼一次',
  SOCIAL: '社交划水',
};

function buildFacadeMock(): unknown {
  return {
    snapshot: function () { return { careerLevel: 1, salary: 288, performance: 35, cultivationExp: 166, spiritStones: 42, mind: 86, maxMind: 100, workMode: window.__home.workMode, isFishingMode: window.__home.workMode === 'FISHING', salaryEfficiency: 1, cultivationEfficiency: 1 }; },
    queryCareer: function () { return { name: '实习牛马', realm: '炼气一层', requiredExp: 1000 }; },
    queryKpi: function () { return { items: [] }; },
    queryGameClock: function () { return Object.assign({}, window.__home.clock); },
    queryWorkToday: function () { return Object.assign({}, window.__home.work); },
    queryOvertime: function () { return window.__home.overtime ? Object.assign({}, window.__home.overtime) : null; },
    queryOvertimeStatus: function () { return window.__home.overtimeStatus ? Object.assign({}, window.__home.overtimeStatus) : null; },
    queryGameDay: function () { return { dayIndex: 1, income: { salary: 3.2 }, settlementInputs: { paidFishingSalary: 0 } }; },
    queryCanSettleDay: function () { return window.__home.clock.hour >= 18; },
    queryCultivationCooldown: function () { return window.__home.cultivateCooldown; },
    cultivate: function () { window.__home.cultivateCalls += 1; return { cultivationExp: 4, totalExp: 170, cooldownSeconds: 5, cooldownRemaining: 0, mindEfficiency: 1 }; },
    changeWorkMode: function (mode) { window.__home.modeCalls.push(mode); window.__home.workMode = mode; return { success: true }; },
    queryAutoBattle: function () { return null; },
    queryRealmState: function () { return null; },
    queryCharacterCreation: function () { return null; },
    queryCharacterOnboarding: function () { return { step: 'COMPLETE' }; },
    queryAssignedTasks: function () { return { top: [], all: [], openCount: 0 }; },
    queryBattle: function () { return null; },
    queryIncidentState: function () { return { active: null, recent: [], risk: 0 }; },
    queryOfflineDecisions: function () { return { session: null, current: null, items: [], overflowSummary: null }; },
    queryV2CurrentEvent: function () { return null; },
    queryWeekendChosen: function () { return true; },
    queryWeekendOptions: function () { return []; },
    queryCurrentEvent: function () { return null; },
    queryFinishedBattle: function () { return null; },
    queryNextPresentation: function () { return null; },
    queryMessengerBadge: function () { return { totalUnread: 0, hasCritical: false }; },
    queryConversations: function () { return []; },
    queryDailySituation: function () { return null; },
    queryTodayCapacity: function () { return null; },
    queryCompany: function () { return null; },
    queryTodaySituation: function () { return null; },
    queryFatigueView: function () { return null; },
    queryBurnout: function () { return null; },
    queryNowGoal: function () { return null; },
    queryGoals: function () { return []; },
    queryTomorrowHook: function () { return ''; },
    queryEvidence: function () { return []; },
    queryNpcViews: function () { return []; },
    queryTaskConfigs: function () { return []; },
    queryActiveTasks: function () { return []; },
    queryRates: function () { return { salaryPerMin: 3.2, cultivationPerMin: 1.2, mindPerMin: 0.1 }; },
    queryProfessionDepth: function () { return null; }
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface ElectronWindow {
  setContentSize(width: number, height: number): void;
  loadURL(url: string): Promise<void>;
  destroy(): void;
  webContents: { executeJavaScript(script: string, userGesture?: boolean): Promise<any> };
}

async function waitFor(win: ElectronWindow, expression: string): Promise<void> {
  await win.webContents.executeJavaScript(`
    window.clickable = function (selector) {
      var el = document.querySelector(selector);
      if (!el || el.disabled) return false;
      var rect = el.getBoundingClientRect();
      var style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none';
    };
    true;
  `);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await win.webContents.executeJavaScript(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out waiting for ${expression}`);
}
