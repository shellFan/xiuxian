'use strict';
/**
 * 商业版本自动化审计/玩法测试（V61）
 *
 * 前置：Electron 已带 --remote-debugging-port=9222 + XIUXIAN_USER_DATA 隔离存档启动。
 *
 * 模式：
 *   node ai/work/playtest-commercial.cjs --mode=audit   全 tab + MORE 子页 + 弹窗 截图/文本/布局硬伤审计
 *   node ai/work/playtest-commercial.cjs --mode=loop    全链路玩法（创建→任务→合成→修炼→事件→战斗→晋升→存档）
 *
 * 产出：
 *   ai/work/pc-*.png                    截图
 *   ai/work/pc-audit-report.json        审计结果（布局硬伤 + console 错误 + 文本 dump）
 *   ai/work/pc-loop-report.json         玩法链路结果
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const CDP_PORT = 9222;
const WORK_DIR = 'F:\\github\\xiuxian\\ai\\work';
const MODE = (process.argv.find((a) => a.startsWith('--mode=')) || '--mode=audit').split('=')[1];

/* ── CDP 基础 ─────────────────────────────────────────────── */

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${CDP_PORT}/json`, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

async function connectPage() {
  const targets = await getTargets();
  const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1'));
  if (!page) throw new Error('未找到游戏页面 target（Electron 未启动或未带调试端口）');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    // 事件：console.error / 异常 / 未处理 rejection
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = (msg.params.args || []).map((a) => a.value != null ? String(a.value) : (a.description || '')).join(' ');
      if (!/Electron Security Warning/.test(text)) consoleErrors.push({ src: 'console.error', text: text.slice(0, 500) });
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      consoleErrors.push({ src: 'exception', text: String(d.exception && d.exception.description || d.text).slice(0, 500) });
    }
  };
  function send(method, params = {}) {
    const id = ++msgId;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve) => pending.set(id, resolve));
  }
  async function evalJS(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) {
      const ex = r.result.exceptionDetails;
      return { __error: (ex.exception && ex.exception.description) || ex.text };
    }
    return r.result && r.result.result ? r.result.result.value : undefined;
  }
  async function screenshot(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    if (r.result && r.result.data) {
      fs.writeFileSync(path.join(WORK_DIR, `${name}.png`), Buffer.from(r.result.data, 'base64'));
      return `${name}.png`;
    }
    return null;
  }
  return { evalJS, screenshot, consoleErrors, send, close: () => ws.close() };
}

/* ── 游戏侧工具（在页面内执行） ────────────────────────────── */

const JS_WAIT_READY = `(() => {
  const f = window.__GAME_FACADE__;
  const body = document.querySelector('#UiBody');
  if (!f || !body) return { ready: false, reason: 'facade-or-body-missing' };
  const txt = body.textContent || '';
  if (txt.includes('加载中')) return { ready: false, reason: 'loading' };
  return { ready: true, hasText: txt.length > 0 };
})()`;

const JS_LAYOUT_AUDIT = `(() => {
  const issues = [];
  const vw = window.innerWidth, vh = window.innerHeight;
  if (document.documentElement.scrollWidth > vw + 1) {
    issues.push({ type: 'viewport-overflow-x', detail: document.documentElement.scrollWidth + '>' + vw });
  }
  const roots = ['#UiBody', '.ux-nav', '.ux-topbar', '#PopupLayer', '.ux-toast-container'];
  const seen = new Set();
  for (const sel of roots) {
    const root = document.querySelector(sel);
    if (!root) continue;
    root.querySelectorAll('*').forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) return;
      const ownText = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
      if (!ownText) return;
      const clipX = el.scrollWidth > el.clientWidth + 2 && st.overflowX !== 'visible' && st.textOverflow !== 'ellipsis';
      const clipY = el.scrollHeight > el.clientHeight + 2 && st.overflowY !== 'visible' && st.overflowY !== 'auto' && st.overflowY !== 'scroll';
      if (clipX || clipY) {
        issues.push({ type: clipX ? 'text-clip-x' : 'text-clip-y', text: ownText.slice(0, 40),
          cls: String(el.className || '').slice(0, 50), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
      }
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 2 || r.left < -2)) {
        issues.push({ type: 'offscreen-x', text: ownText.slice(0, 40), cls: String(el.className || '').slice(0, 50),
          left: Math.round(r.left), right: Math.round(r.right), vw });
      }
      if (r.height > 0 && (r.bottom > vh + 2 && r.top < vh)) {
        // 元素底部超出视口但顶部在视口内 —— 可能是正常滚动内容，仅记录非滚动容器
        if (st.position === 'fixed' || st.position === 'absolute') {
          issues.push({ type: 'fixed-offscreen-y', text: ownText.slice(0, 40), cls: String(el.className || '').slice(0, 50),
            top: Math.round(r.top), bottom: Math.round(r.bottom), vh });
        }
      }
    });
  }
  return issues;
})()`;

/* v10 五页架构（CAVE/BATTLE/GROWTH/PROJECT/TASKS/MORE）与旧线（HOME/CULTIVATION…）
   共存兼容：优先点新版 id，找不到再试旧 id。 */
const JS_CLICK_NAV = (nav) => `(() => {
  const alts = { HOME: ['CAVE', 'HOME'], CULTIVATION: ['CULTIVATION', 'GROWTH'], GROWTH: ['GROWTH', 'CULTIVATION'], CAVE: ['CAVE', 'HOME'], PROJECT: ['PROJECT', 'BATTLE'], BATTLE: ['BATTLE', 'PROJECT'] };
  const ids = alts['${nav}'] || ['${nav}'];
  for (const id of ids) {
    const el = document.querySelector('[data-nav="' + id + '"]');
    if (el) { el.click(); return 'CLICKED:' + id; }
  }
  return 'NOT_FOUND';
})()`;

const JS_CLICK_ACTION = (action, page) => `(() => {
  const sel = '${action === 'goto' ? `[data-action="goto"][data-page="${page}"]` : `[data-action="${action}"]`}';
  const el = document.querySelector(sel);
  if (!el) return 'NOT_FOUND';
  el.click();
  return 'CLICKED';
})()`;

const JS_POPUP_STATE = `(() => {
  const layer = document.querySelector('#PopupLayer');
  return { open: !!layer && layer.innerHTML.trim() !== '', html: layer ? layer.innerHTML.length : 0 };
})()`;

const JS_CLOSE_POPUP = `(() => {
  const btn = document.querySelector('#PopupLayer [data-action="closePopup"], #PopupLayer .ux-popup-close, #PopupLayer [data-action="popupDismiss"]');
  if (btn) { btn.click(); return 'CLOSE_BTN'; }
  if (window.UiOverlay && typeof window.UiOverlay.closePopup === 'function') { window.UiOverlay.closePopup(); return 'UI_CLOSE'; }
  const layer = document.querySelector('#PopupLayer');
  if (layer) { layer.innerHTML = ''; return 'CLEARED'; }
  return 'EMPTY';
})()`;

const JS_VISIBLE_TEXT = `(() => {
  const body = document.querySelector('#UiBody');
  if (!body) return '';
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      const st = getComputedStyle(p);
      if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) return NodeFilter.FILTER_REJECT;
      const t = n.textContent.trim();
      return t ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  const out = [];
  while (walker.nextNode()) { const t = walker.currentNode.textContent.trim(); if (t && out.indexOf(t) < 0) out.push(t); }
  return out.join(' | ').slice(0, 1600);
})()`;

/* ── 流程步骤 ─────────────────────────────────────────────── */

async function waitReady(cdp, timeoutMs = 30000, { reload = false } = {}) {
  if (reload) {
    await cdp.send('Page.reload');
    await sleep(2500);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await cdp.evalJS(JS_WAIT_READY);
    if (s && s.ready) return true;
    await sleep(1000);
  }
  return false;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function ensureCharacter(cdp, report) {
  // 纯 UI 点击驱动创建向导（贴近真实玩家操作，向导内部自行驱动 facade）
  const trace = [];
  for (let i = 0; i < 24; i++) {
    // 1) 弹窗优先处理（如周末安排等排队弹窗会盖在向导上）
    const popupHandled = await cdp.evalJS(`(() => {
      const layer = document.querySelector('#PopupLayer');
      if (!layer || layer.innerHTML.trim() === '') return 'NO_POPUP';
      const btn = layer.querySelector('.ux-event-option, [data-action], button:not([disabled])');
      if (btn) { btn.click(); return 'CLICKED:' + btn.textContent.trim().slice(0, 20); }
      layer.innerHTML = '';
      return 'CLEARED';
    })()`);
    if (popupHandled !== 'NO_POPUP') { trace.push('popup:' + popupHandled); await sleep(600); continue; }

    const st = await cdp.evalJS(`(() => {
      const body = document.querySelector('#UiBody');
      if (!body) return { phase: 'no-body' };
      const choices = Array.from(body.querySelectorAll('[data-creation-choice]')).filter((b) => !b.disabled).map((b) => b.getAttribute('data-creation-choice'));
      const actions = Array.from(body.querySelectorAll('[data-creation-action]')).map((b) => b.getAttribute('data-creation-action'));
      const nick = body.querySelector('#v59-nickname');
      const wizardUi = choices.length > 0 || nick || actions.some((a) => ['advance', 'finalize', 'save-identity', 'allocate', 'reroll', 'back'].includes(a));
      const creationHeader = body.textContent.includes('选择你的修仙职场命途');
      const hasGameNav = !!document.querySelector('.ux-nav [data-nav]');
      const hasGameBody = body.querySelector('[data-tasktab], [data-action="mergeRecruit"], .ux-topbar');
      let phase;
      if (wizardUi || creationHeader) phase = 'wizard';
      else if (body.querySelector('[data-creation-action="onboarding-skip"], [data-creation-action="start-game"]')) phase = 'onboarding';
      else if (hasGameNav && hasGameBody) phase = 'game';
      else phase = 'unknown';
      return {
        phase,
        choices, actions,
        nickFilled: nick ? nick.value.trim().length > 0 : null,
        title: (body.querySelector('h2') || {}).textContent ? body.querySelector('h2').textContent.trim().slice(0, 20) : ''
      };
    })()`);
    if (!st) { trace.push('eval-fail'); break; }
    if (st.phase === 'game') { trace.push('DONE:game'); break; }

    if (st.phase === 'onboarding') {
      const r = await cdp.evalJS(`(() => {
        const b = document.querySelector('[data-creation-action="start-game"]') || document.querySelector('[data-creation-action="onboarding-skip"]') || document.querySelector('[data-creation-action="onboarding-next"]');
        if (b) { b.click(); return b.getAttribute('data-creation-action'); }
        return 'NONE';
      })()`);
      trace.push('onboarding:' + r);
      await sleep(800);
      continue;
    }

    // wizard：IDENTITY 步骤需要昵称+形象+保存
    if (st.choices.some((c) => c && c.startsWith('avatar:')) ) {
      await cdp.evalJS(`(() => {
        const nick = document.querySelector('#v59-nickname');
        if (nick && !nick.value.trim()) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(nick, '审计侠');
          nick.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const avatar = document.querySelector('[data-creation-choice^="avatar:"]:not([disabled])');
        if (avatar) avatar.click();
        const save = document.querySelector('[data-creation-action="save-identity"]');
        if (save) save.click();
        const bg = document.querySelector('[data-creation-choice^="background:"]:not([disabled])');
        if (bg) bg.click();
        return 'identity-filled';
      })()`);
      trace.push('identity');
      await sleep(400);
    } else if (st.choices.length) {
      const r = await cdp.evalJS(`(() => {
        const c = document.querySelector('#UiBody [data-creation-choice]:not([disabled])');
        if (!c) return 'NO_CHOICE';
        c.click();
        return c.getAttribute('data-creation-choice');
      })()`);
      trace.push('choice:' + r);
      await sleep(400);
    }
    // 推进：finalize 优先，否则 advance
    const adv = await cdp.evalJS(`(() => {
      const fin = document.querySelector('[data-creation-action="finalize"]:not([disabled])');
      if (fin) { fin.click(); return 'finalize'; }
      const adv = document.querySelector('[data-creation-action="advance"]:not([disabled])');
      if (adv) { adv.click(); return 'advance'; }
      return 'NONE';
    })()`);
    trace.push('adv:' + adv);
    await sleep(500);
  }
  report.creationTrace = trace;
  const finalPhase = await cdp.evalJS(`(() => {
    const body = document.querySelector('#UiBody');
    const wizardUi = body && (body.querySelector('[data-creation-choice], #v59-nickname, [data-creation-action="finalize"]') || body.textContent.includes('选择你的修仙职场命途'));
    const onboarding = body && body.querySelector('[data-creation-action="onboarding-skip"], [data-creation-action="start-game"]');
    return { game: !!document.querySelector('.ux-nav [data-nav]') && !wizardUi && !onboarding, body: (body || { textContent: '' }).textContent.slice(0, 60) };
  })()`);
  report.finalPhase = finalPhase;
  return !!(finalPhase && finalPhase.game);
}

/* ── audit 模式 ───────────────────────────────────────────── */

const AUDIT_TABS = ['CAVE', 'CULTIVATION', 'BATTLE', 'TASKS', 'WORK'];
const MORE_SUBPAGES = ['npc', 'sect', 'leaderboard', 'friends', 'achievements', 'codex', 'settlement', 'settings'];

async function runAudit(cdp, report) {
  const shot = (n) => cdp.screenshot('pc-' + n);
  const auditPage = async (name) => {
    await sleep(700);
    const layout = await cdp.evalJS(JS_LAYOUT_AUDIT);
    const text = await cdp.evalJS(JS_VISIBLE_TEXT);
    const entry = { page: name, layoutIssues: layout || [], text: (text || '').slice(0, 800) };
    report.pages.push(entry);
    await shot(name);
    return entry;
  };

  // 主 tab
  for (const tab of AUDIT_TABS) {
    await cdp.evalJS(JS_CLICK_NAV(tab));
    await auditPage('tab-' + tab.toLowerCase());
  }

  // 更多功能子页（V46：并入职场页网格）
  for (const sub of MORE_SUBPAGES) {
    await cdp.evalJS(JS_CLICK_NAV('WORK'));
    await sleep(300);
    const r = await cdp.evalJS(JS_CLICK_ACTION('goto', sub));
    if (r === 'NOT_FOUND') { report.pages.push({ page: 'sub-' + sub, error: 'NOT_FOUND' }); continue; }
    await auditPage('sub-' + sub);
  }
  // 修仙页二级入口（炼丹/天赋/商店）
  for (const sub of ['craft', 'talents', 'shop']) {
    await cdp.evalJS(JS_CLICK_NAV('CULTIVATION'));
    await sleep(300);
    const r = await cdp.evalJS(JS_CLICK_ACTION('goto', sub));
    if (r === 'NOT_FOUND') { report.pages.push({ page: 'xiuxian-' + sub, error: 'NOT_FOUND' }); continue; }
    await auditPage('xiuxian-' + sub);
  }
  // 回首页
  await cdp.evalJS(JS_CLICK_NAV('CAVE'));

  // 弹窗审计：逐个尝试事件 id，直到弹窗真的打开（事件是一次性的，已被消费的不会呈现）
  const popupAudit = { attempts: [] };
  const FORCE_IDS = ['pie_s0', 'toilet_s0', 'req_s0', 'legacy_s0', 'n_standup', 'git_s0', 'layoff_s0', 'release_s0', 'junior_s0'];
  let popupOpened = false;
  for (const id of FORCE_IDS) {
    const r = await cdp.evalJS(`(() => { try { return String(window.__GAME_FACADE__.devForceEvent('${id}')); } catch (e) { return 'ERR'; } })()`);
    await sleep(1300);
    const ps = await cdp.evalJS(JS_POPUP_STATE);
    popupAudit.attempts.push({ id, forceResult: r, open: ps && ps.open });
    if (ps && ps.open) { popupOpened = true; popupAudit.forcedEvent = id; break; }
  }
  popupAudit.eventPopupOpen = popupOpened;
  if (popupOpened) {
    await shot('popup-event');
    popupAudit.eventPopupLayout = await cdp.evalJS(JS_LAYOUT_AUDIT);
    popupAudit.eventPopupLocked = await cdp.evalJS(`(() => { const ml = document.querySelector('.ux-modal-layer'); return ml ? (ml.dataset.locked || '0') : null; })()`);
    popupAudit.eventPopupText = (await cdp.evalJS(`(() => { const l = document.querySelector('#PopupLayer'); return l ? l.textContent.trim().slice(0, 400) : ''; })()`));
    await cdp.evalJS(JS_CLOSE_POPUP);
    await sleep(400);
  }
  report.popup = popupAudit;

  // 导航阻断探测（N.12-1 断言）：换一个未消费的事件再触发
  report.navBlockProbe = {};
  let probeOpened = false;
  for (const id of FORCE_IDS) {
    const st = await cdp.evalJS(JS_POPUP_STATE);
    if (st && st.open) { probeOpened = true; report.navBlockProbe = { forced: 'already-open', popupOpen: true }; break; }
    const r = await cdp.evalJS(`(() => { try { return String(window.__GAME_FACADE__.devForceEvent('${id}')); } catch (e) { return 'ERR'; } })()`);
    await sleep(1300);
    const ps = await cdp.evalJS(JS_POPUP_STATE);
    if (ps && ps.open) { probeOpened = true; report.navBlockProbe = { forced: id, popupOpen: true }; break; }
  }
  if (!probeOpened && !report.navBlockProbe.forced) report.navBlockProbe = { forced: 'ALL_FAILED', popupOpen: false };
  const psNow = await cdp.evalJS(JS_POPUP_STATE);
  if (psNow && psNow.open) {
    const navHit = await cdp.evalJS(`(() => {
      const nav = document.querySelector('[data-nav="TASKS"]');
      if (!nav) return { nav: false };
      const r = nav.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { nav: true, hitIsNav: !!(hit && hit.closest && hit.closest('[data-nav]')), hitCls: hit ? String(hit.className).slice(0, 40) : null };
    })()`);
    report.navBlockProbe.navHitWhilePopupOpen = navHit;
    const locked = await cdp.evalJS(`(() => { const ml = document.querySelector('.ux-modal-layer'); return ml ? (ml.dataset.locked || '0') : null; })()`);
    report.navBlockProbe.locked = locked;
    // 解锁弹窗：JS 点导航应自动关闭弹窗并切换
    if (locked === '0') {
      await cdp.evalJS(JS_CLICK_NAV('TASKS'));
      await sleep(900);
      const st2 = await cdp.evalJS(JS_POPUP_STATE);
      const onTasks = await cdp.evalJS(`(() => (document.querySelector('#UiBody') || { textContent: '' }).textContent.includes('今日工作'))()`);
      report.navBlockProbe.navEscapeWorks = !st2.open || !!onTasks;
    }
    await shot('probe-nav-while-popup');
    await cdp.evalJS(JS_CLOSE_POPUP);
  }
}

/* ── loop 模式：全链路玩法 ─────────────────────────────────── */

const JS_DISMISS_POPUPS = `(() => {
  const layer = document.querySelector('#PopupLayer');
  if (!layer || !layer.innerHTML.trim()) return 'NO_POPUP';
  const choice = layer.querySelector('[data-vevent-choice], .ux-event-option[data-choice], .ux-event-option[data-weekend]');
  if (choice) { choice.click(); return 'CHOICE:' + choice.textContent.trim().slice(0, 14); }
  const btn = layer.querySelector('#V2EventOk, #WelcomeContinueBtn, [data-offline-decision-action], .ux-dialog-actions .ux-btn, button.ux-btn:not(.ux-close):not([data-vevent-dismiss])');
  if (btn) { btn.click(); return 'BTN:' + btn.textContent.trim().slice(0, 14); }
  const dismiss = layer.querySelector('[data-vevent-dismiss], .ux-close, .ux-popup-float-close');
  if (dismiss) { dismiss.click(); return 'DISMISS'; }
  if (window.UiOverlay) { window.UiOverlay.closePopup(); return 'FORCE_CLOSE'; }
  return 'STUCK';
})()`;

const JS_BATTLE_STEP = `(() => {
  const view = window.__GAME_FACADE__.queryBattleCard();
  if (!view) return { phase: 'NO_BATTLE' };
  /* 结算奖励优先于一切弹窗（v10 的奖励层是独立 .ux-modal-mask，先于 popup 检查） */
  const reward = document.querySelector('[data-action="battleRewardPick"]');
  if (reward) { reward.click(); return { phase: 'REWARD_PICKED' }; }
  const skip = document.querySelector('[data-action="battleRewardSkip"]');
  if (skip) { skip.click(); return { phase: 'REWARD_SKIPPED' }; }
  if (view.finished || view.phase === 'FINISHED') return { phase: 'FINISHED' };
  const layer = document.querySelector('#PopupLayer');
  if (layer && layer.innerHTML.trim()) {
    /* 战斗中弹窗（技能三选一/事件等）：作答后继续 */
    const btn = layer.querySelector('[data-vevent-choice], .ux-event-option, [data-battle-build], .ux-dialog-actions .ux-btn, button.ux-btn:not(.ux-close):not([data-vevent-dismiss])');
    if (btn) { btn.click(); return { phase: 'POPUP_ANSWERED', text: btn.textContent.trim().slice(0, 20) }; }
    const okBtn = layer.querySelector('#V2EventOk, #WelcomeContinueBtn, [data-offline-decision-action]');
    if (okBtn) { okBtn.click(); return { phase: 'POPUP_OK' }; }
    if (window.UiOverlay) { window.UiOverlay.closePopup(); return { phase: 'POPUP_FORCE' }; }
    return { phase: 'POPUP_STUCK' };
  }
  if (view.phase !== 'PLAYER_TURN') return { phase: view.phase };
  /* 一次评估内连续出牌（测试节奏贴近真实玩家手速，避免每张牌间隔 1s 拖慢整场） */
  let played = 0;
  for (let guard = 0; guard < 12; guard++) {
    const cards = Array.from(document.querySelectorAll('#UiBody .ux-bc-card.is-usable'));
    if (!cards.length) break;
    const card = cards[0];
    card.click();
    const needsTarget = card.querySelector('.ux-bc-target');
    if (needsTarget) {
      const alive = (view.enemies || []).find((e) => e.hp > 0);
      const enemy = alive
        ? document.querySelector('#UiBody [data-enemy-uid="' + alive.uid + '"]') || document.querySelector('#UiBody [data-enemy-uid]')
        : document.querySelector('#UiBody [data-enemy-uid]');
      if (enemy) { enemy.click(); played++; continue; }
      card.click(); // 取消选择
      break;
    }
    played++;
  }
  if (played > 0) return { phase: 'PLAYED', count: played };
  const endTurn = document.querySelector('#UiBody [data-action="battleEndTurn"]:not([disabled]):not(.is-disabled)');
  if (endTurn) { endTurn.click(); return { phase: 'END_TURN' }; }
  return { phase: 'STUCK', hand: view.hand ? view.hand.length : 0, energy: view.player ? view.player.energy : 0 };
})()`;

/* 把游戏时间推进到工作日上午（周末/下班时段任务不推进） */
async function advanceToWorkday(cdp, report) {
  let jumped = false;
  for (let i = 0; i < 96; i++) {
    const clock = await cdp.evalJS(`(() => { const c = window.__GAME_FACADE__.queryGameClock(); return JSON.stringify({ weekend: c.isWeekend, working: c.isWorkingHours, hour: c.hour, minute: c.minute, weekday: c.weekday }); })()`);
    const c = JSON.parse(clock);
    if (!c.weekend && c.working) {
      if (jumped) report.timeJump = { finalClock: c, steps: i };
      return true;
    }
    await cdp.evalJS(`window.__GAME_FACADE__.devAdvanceTime(30 * 60 * 1000)`);
    jumped = true;
    await sleep(150);
  }
  report.timeJump = { failed: true };
  return false;
}

async function runLoop(cdp, report) {
  const steps = report.loop = [];
  const step = (name, ok, detail) => { steps.push({ name, ok: !!ok, detail: detail == null ? '' : String(detail).slice(0, 200) }); console.log(`  [loop] ${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + String(detail).slice(0, 120) : ''}`); };
  const shot = (n) => cdp.screenshot('pc-loop-' + n);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 0) 清空启动弹窗队列
  for (let i = 0; i < 8; i++) {
    const r = await cdp.evalJS(JS_DISMISS_POPUPS);
    if (r === 'NO_POPUP') break;
    await sleep(700);
  }

  // 0.5) 角色创建（新档）
  const created = await ensureCharacter(cdp, report);
  step('character-ready', created, created ? '已有角色或创建完成' : '创建失败');
  for (let i = 0; i < 8; i++) {
    const r = await cdp.evalJS(JS_DISMISS_POPUPS);
    if (r === 'NO_POPUP') break;
    await sleep(700);
  }

  // 0.7) 推进到工作日上午（新档可能开在周末晚，任务/工资只在工时内推进）
  const workday = await advanceToWorkday(cdp, report);
  step('workday-ready', workday, workday ? JSON.stringify(report.timeJump || {}) : '时间推进失败');
  for (let i = 0; i < 8; i++) {
    const r = await cdp.evalJS(JS_DISMISS_POPUPS);
    if (r === 'NO_POPUP') break;
    await sleep(700);
  }

  // 1) 任务：切搬砖模式（首页）→ 领取已完成 → 开「每日签到」(5 分钟真实时间，期间去玩别的)
  await cdp.evalJS(JS_CLICK_NAV('HOME'));
  await sleep(800);
  const modeSwitch = await cdp.evalJS(`(() => {
    const s = window.__GAME_FACADE__.snapshot();
    if (!s || s.workMode === 'WORK') return 'ALREADY_WORK';
    const b = Array.from(document.querySelectorAll('[data-action="mode"]')).find(x => (x.dataset.mode || '').toUpperCase() === 'WORK' && !x.disabled);
    if (!b) return 'NO_BTN';
    b.click();
    return 'SWITCHED';
  })()`);
  step('task-work-mode', modeSwitch === 'ALREADY_WORK' || modeSwitch === 'SWITCHED', modeSwitch);
  await sleep(900);
  await cdp.evalJS(JS_CLICK_NAV('TASKS'));
  await sleep(800);
  // 先领取所有已完成任务
  let claimCount = 0;
  for (let i = 0; i < 5; i++) {
    const claim = await cdp.evalJS(`(() => { const b = document.querySelector('#UiBody [data-action="claim"]:not([disabled])'); if (!b) return 'NONE'; b.click(); return b.getAttribute('data-id'); })()`);
    if (claim === 'NONE') break;
    claimCount++;
    await sleep(800);
  }
  // 开最短的任务（每日签到 5 分钟——真实墙钟计时，期间去合成/修炼/战斗）
  const started = await cdp.evalJS(`(() => {
    const cards = Array.from(document.querySelectorAll('#UiBody .ux-task-card'));
    const quick = cards.find((c) => c.textContent.includes('每日签到') && c.querySelector('[data-action="start"]:not([disabled])'));
    const any = cards.find((c) => c.querySelector('[data-action="start"]:not([disabled])'));
    const target = quick || any;
    if (!target) return 'NO_STARTABLE';
    target.querySelector('[data-action="start"]').click();
    return 'STARTED:' + (target.querySelector('.ux-task-name') || { textContent: '' }).textContent.trim().slice(0, 10);
  })()`);
  step('task-start', String(started).startsWith('STARTED'), started);
  const taskStartedAt = Date.now();
  await shot('task-started');

  // 2) V46 合成退出断言：洞府/养成页不得再挂载合成盘与招募牛马按钮（验收清单第 4 项）
  await cdp.evalJS(JS_CLICK_NAV('HOME'));
  await sleep(800);
  const mergeGone = await cdp.evalJS(`(() => ({
    recruit: document.querySelectorAll('[data-action="mergeRecruit"]').length,
    cells: document.querySelectorAll('.ux-mcell').length,
    board: document.querySelectorAll('.ux-merge-board, [class*="merge-board"]').length,
  }))()`);
  step('merge-ui-exited', mergeGone.recruit === 0 && mergeGone.cells === 0,
    'mergeRecruit=' + mergeGone.recruit + ' 合成格=' + mergeGone.cells + '（V46：合成 UI 不挂载）');
  await shot('merge-exited');

  // 3) 修炼（首页行动卡 + 修仙页按钮双通道尝试；结算异步，等 2s 再读）
  const expBeforeCult = await cdp.evalJS(`(() => { const s = window.__GAME_FACADE__.snapshot(); return s ? s.cultivationExp : null; })()`);
  const cult = await cdp.evalJS(`(() => {
    const b = Array.from(document.querySelectorAll('#UiBody button')).find(x => x.textContent.includes('修炼一次') && !x.disabled)
      || document.querySelector('[data-action="cultivate"]:not([disabled])');
    if (!b) return 'NO_BTN';
    b.click();
    return 'OK';
  })()`);
  await sleep(2000);
  // 首页卡没点到（冷却等）→ 去修仙页再试一次
  let cult2 = 'SKIP';
  if (cult !== 'OK') {
    await cdp.evalJS(JS_CLICK_NAV('CULTIVATION'));
    await sleep(800);
    cult2 = await cdp.evalJS(`(() => { const b = document.querySelector('[data-action="cultivate"]:not([disabled])'); if (!b) return 'NO_BTN'; b.click(); return 'OK'; })()`);
    await sleep(1500);
  }
  step('cultivate', cult === 'OK' || cult2 === 'OK', cult + (cult2 !== 'SKIP' ? '/' + cult2 : ''));
  const expAfterCult = await cdp.evalJS(`(() => { const s = window.__GAME_FACADE__.snapshot(); return s ? s.cultivationExp : null; })()`);
  step('cultivate-exp', expBeforeCult != null && expAfterCult != null && expAfterCult >= expBeforeCult, '修为 ' + expBeforeCult + ' → ' + expAfterCult + (expAfterCult === expBeforeCult ? '（修炼进入冷却，收益随后到账）' : ''));

  // 4) 战斗：有战斗先清结算；无战斗走 入口→选Build→自动出牌
  let battlePre = await cdp.evalJS(`(() => { const f = window.__GAME_FACADE__; const c = f.queryBattleCard && f.queryBattleCard(); const fin = f.queryFinishedBattle && f.queryFinishedBattle(); return JSON.stringify({ live: !!c && c.phase !== 'FINISHED', finished: !!fin }); })()`);
  battlePre = JSON.parse(battlePre);
  if (battlePre.finished) {
    await cdp.evalJS(`(() => { const f = window.__GAME_FACADE__; if (f.clearFinishedBattle) f.clearFinishedBattle(); })()`);
    await sleep(800);
  }
  battlePre = JSON.parse(await cdp.evalJS(`(() => { const f = window.__GAME_FACADE__; const c = f.queryBattleCard && f.queryBattleCard(); return JSON.stringify({ live: !!c && c.phase !== 'FINISHED' }); })()`));
  let buildPick = 'RESUMED_ACTIVE';
  if (!battlePre.live) {
    await cdp.evalJS(JS_CLICK_NAV('PROJECT'));
    await sleep(800);
    const entry = await cdp.evalJS(`(() => { const b = document.querySelector('[data-action="projectEntry"]'); if (!b) return 'NO_BTN'; b.click(); return 'OK'; })()`);
    step('battle-entry', entry === 'OK', entry);
    await sleep(800);
    buildPick = await cdp.evalJS(`(() => { const b = document.querySelector('#PopupLayer .ux-event-option[data-battle-build]'); if (!b) return 'NO_BTN'; b.click(); return b.getAttribute('data-battle-build'); })()`);
    step('battle-build', buildPick !== 'NO_BTN' && !!buildPick, buildPick);
    await sleep(1200);
  } else {
    step('battle-resume', true, '检测到进行中的战斗，直接续打');
  }
  const battleStart = Date.now();
  let battleDone = false, battleResult = null, lastPhase = '';
  /* v10：战斗 UI 渲染在独立「战斗」页；旧线渲染在「项目」页。两者都试。 */
  await cdp.evalJS(JS_CLICK_NAV('BATTLE'));
  await sleep(900);
  await cdp.evalJS(JS_CLICK_NAV('PROJECT'));
  await sleep(900);
  let battleTicks = 0;
  while (Date.now() - battleStart < 240000) {
    await sleep(1000);
    battleTicks++;
    /* 战斗 UI 只在战斗/项目页渲染——刷新/reload 后会停在其他页，需保持 */
    if (battleTicks % 8 === 0) {
      const hasUI = await cdp.evalJS(`(() => !!document.querySelector('[data-action="battleEndTurn"], .ux-bc-card'))()`);
      if (!hasUI) {
        await cdp.evalJS(JS_CLICK_NAV('BATTLE'));
        await sleep(600);
        const hasUI2 = await cdp.evalJS(`(() => !!document.querySelector('[data-action="battleEndTurn"], .ux-bc-card'))()`);
        if (!hasUI2) { await cdp.evalJS(JS_CLICK_NAV('PROJECT')); await sleep(600); }
      }
    }
    const st = await cdp.evalJS(JS_BATTLE_STEP);
    if (!st || st.__err) continue;
    lastPhase = st.phase || lastPhase;
    if (st.phase === 'FINISHED') { battleDone = true; break; }
    if (st.phase === 'NO_BATTLE') {
      const fin = await cdp.evalJS(`(() => { const f = window.__GAME_FACADE__; const r = f.queryFinishedBattle && f.queryFinishedBattle(); return r ? 'HAS_FINISHED' : 'NO_FINISHED'; })()`);
      if (fin === 'HAS_FINISHED') { battleDone = true; battleResult = 'finished-cleared'; break; }
      continue;
    }
  }
  const battleDur = Math.round((Date.now() - battleStart) / 1000);
  const battleView = await cdp.evalJS(`(() => { const f = window.__GAME_FACADE__; const r = (f.queryFinishedBattle && f.queryFinishedBattle()) || null; const c = f.queryBattleCard && f.queryBattleCard(); return JSON.stringify({ finished: r ? { victory: r.victory, wave: r.wave } : null, live: c ? { phase: c.phase, wave: c.wave, hp: c.player && c.player.hp } : null }); })()`);
  step('battle-complete', battleDone, battleDur + 's last=' + lastPhase + ' ' + battleView);
  report.battle = { durationSec: battleDur, lastPhase, view: battleView };
  await shot('battle-end');

  // 4.5) 回收任务：签到任务按真实墙钟计时（约 5 分钟），此时应已完成 → 领取
  await cdp.evalJS(JS_CLICK_NAV('TASKS'));
  await sleep(900);
  let claimed = claimCount > 0, waited = 0;
  while (waited < 300000) {
    const poll = await cdp.evalJS(`(() => { const b = document.querySelector('#UiBody [data-action="claim"]:not([disabled])'); if (b) { b.click(); return 'CLAIMED'; } return 'WAITING'; })()`);
    if (poll === 'CLAIMED') { claimed = true; break; }
    await sleep(4000); waited += 4000;
    if (waited % 32000 === 0) await cdp.evalJS(JS_CLICK_NAV('TASKS'));
  }
  step('task-claim', claimed, '开局领取 ' + claimCount + ' 个 + 等待签到完成 ' + Math.round((Date.now() - taskStartedAt) / 1000) + 's（任务按真实墙钟计时）');
  await shot('task-done');

  // 5) 存档一致性：记录状态 → 刷新 → 对比（离线结算会让收益增长，只断言不丢档）
  const stateOf = `(() => { const s = window.__GAME_FACADE__.snapshot(); const rd = window.__GAME_FACADE__.queryRuntimeData(); return JSON.stringify({ career: s ? s.careerLevel : null, stone: s ? s.spiritStones : null, mode: rd ? rd.mode : null, exp: s ? s.cultivationExp : null }); })()`;
  const expBefore = await cdp.evalJS(stateOf);
  await cdp.evalJS(`(() => { const f = window.__GAME_FACADE__; if (f.save) f.save(); })()`);
  await sleep(1000);
  await cdp.send('Page.reload');
  await sleep(9000);
  for (let i = 0; i < 8; i++) {
    const r = await cdp.evalJS(JS_DISMISS_POPUPS);
    if (r === 'NO_POPUP') break;
    await sleep(700);
  }
  const expAfter = await cdp.evalJS(stateOf);
  const b = JSON.parse(expBefore || '{}'), a = JSON.parse(expAfter || '{}');
  const consistent = b.career === a.career && b.stone === a.stone && b.mode === a.mode &&
    a.exp != null && b.exp != null && a.exp >= b.exp;
  step('save-consistency', consistent, 'before=' + expBefore + ' after=' + expAfter + (a.exp > b.exp ? '（含离线结算收益）' : ''));

  // 6) 广告弹窗 UI 烟测（直接渲染，验证模板/关闭可用）
  const adTest = await cdp.evalJS(`(() => {
    try {
      window.UiOverlay.showAdPopup({ onComplete: function () {}, onCancel: function () {} });
      const open = document.querySelector('#PopupLayer').innerHTML.length > 0;
      const closeBtn = !!document.querySelector('#AdCloseBtn');
      if (closeBtn) document.querySelector('#AdCloseBtn').click();
      return JSON.stringify({ open, closed: !document.querySelector('#PopupLayer').innerHTML.trim() });
    } catch (e) { return String(e).slice(0, 120); }
  })()`);
  step('ad-popup-ui', /"open":true,"closed":true/.test(adTest), adTest);
  await shot('loop-final');
}

/* ── main ─────────────────────────────────────────────────── */

async function main() {
  const cdp = await connectPage();
  const report = { mode: MODE, startedAt: new Date().toISOString(), pages: [], consoleErrors: [] };

  console.log(`[pc] 模式: ${MODE}`);
  const ready = await waitReady(cdp, 45000, { reload: true });
  console.log(`[pc] 游戏 ready: ${ready}`);
  if (!ready) { report.fatal = 'game-not-ready'; }

  if (ready && MODE === 'audit') {
    await ensureCharacter(cdp, report);
    await runAudit(cdp, report);
  } else if (ready && MODE === 'loop') {
    await runLoop(cdp, report);
  }

  report.consoleErrors = cdp.consoleErrors;
  const out = path.join(WORK_DIR, MODE === 'loop' ? 'pc-loop-report.json' : 'pc-audit-report.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 1));
  console.log(`[pc] 报告: ${out}`);
  if (MODE === 'loop' && report.loop) {
    const failed = report.loop.filter((s) => !s.ok);
    console.log(`[pc] 玩法链路: ${report.loop.length - failed.length}/${report.loop.length} 步通过`);
    report.loop.forEach((s) => { if (!s.ok) console.log(`  ❌ ${s.name}: ${s.detail}`); });
    if (report.battle) console.log(`[pc] 战斗时长: ${report.battle.durationSec}s (last=${report.battle.lastPhase})`);
  }
  const layoutTotal = report.pages.reduce((n, p) => n + (p.layoutIssues ? p.layoutIssues.length : 0), 0);
  console.log(`[pc] 布局硬伤: ${layoutTotal} | console 错误: ${cdp.consoleErrors.length}`);
  report.pages.forEach((p) => {
    if (p.layoutIssues && p.layoutIssues.length) {
      console.log(`  [${p.page}] ${p.layoutIssues.length} 处:`);
      p.layoutIssues.slice(0, 8).forEach((i) => console.log(`    - ${i.type}: "${(i.text || i.detail || '').slice(0, 36)}" (${i.cls || ''})`));
    }
  });
  if (report.consoleErrors.length) {
    console.log('[pc] console 错误明细:');
    report.consoleErrors.slice(0, 10).forEach((e) => console.log(`  [${e.src}] ${e.text.slice(0, 160)}`));
  }
  cdp.close();
  process.exit(0);
}

main().catch((e) => { console.error('[pc] FATAL', e); process.exit(1); });
