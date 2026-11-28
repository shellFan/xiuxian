'use strict';

/**
 * daily-playthrough-probe.cjs — 每日 7 点回归：真实游玩全流程 + 三档竖屏 UI 展开审计。
 *
 * 前置：npm run pc:build && npm run pc:copy（desktop/build/web-desktop 为新构建）。
 * 产物：ai/reports/<date>-daily/screenshots/<viewport>/*.png + <viewport>-results.json + daily-playthrough-results.json
 *
 * 每个视口真实执行：新档向导 → 洞府(修炼x3) → 战斗(普攻x6) → 招聘 → 装备 → 升级
 *   → 传书 → 晋升 → 卡牌项目战(完整牌局) → 炼丹 → 更多 → 成就 → 设置 → 境界 → 排行榜
 *   → 任务 → 重开(存档校验)。全程收集 console error / exception / UI 展开问题。
 */

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const runner = require(path.join(__dirname, '..', 'v10-final', 'cdp-runner.cjs'));
const sleep = runner.sleep;

const PROJECT = path.resolve(__dirname, '..', '..');
const BUILD_DIR = path.join(PROJECT, 'desktop', 'build', 'web-desktop');
// 本地日期（非 UTC）：早晨 7 点执行时 UTC 仍是前一天，会导致报告目录错日期。
const localDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const DATE_TAG = process.argv.find((a) => a.startsWith('--date='))?.slice(7) || localDate();
const OUT = path.join(PROJECT, 'ai', 'reports', `${DATE_TAG}-daily`);
const SHOTS = path.join(OUT, 'screenshots');

const VIEWPORTS = [
  { w: 390, h: 844 },
  { w: 360, h: 640 },
  { w: 414, h: 896 },
];

function serveStatic(rootDir) {
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css; charset=utf-8',
    '.map': 'application/json', '.mp3': 'audio/mpeg', '.webm': 'video/webm',
    '.plist': 'application/xml', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  };
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safe = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      let file = path.join(rootDir, safe);
      if (!file.startsWith(rootDir)) { res.writeHead(403); res.end(); return; }
      if (urlPath === '/' || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(rootDir, 'index.html');
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(500); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

/** 确定性新档向导（V10.2/V11 同款流程：INTERNET → TECH_RND → JAVA_BACKEND → 普通打工人）。 */
async function wizardComplete(cdp) {
  const deadline = Date.now() + 90000;
  for (let n = 0; n < 150 && Date.now() < deadline; n += 1) {
    const raw = await runner.snapshot(cdp);
    const cur = runner.gateSnapshot(raw, 'h5');
    if (cur.creationComplete && cur.homeVisible) return true;
    if (cur.modal) { await runner.handleSpecificModal(cdp, cur); await sleep(250); continue; }
    const draft = (cur.creation && cur.creation.draft) || {};
    const step = String(draft.step || '').toUpperCase();
    let action = null;
    if (step === 'INDUSTRY' && !draft.industry) action = await cdp.click('[data-creation-choice="industry:INTERNET"]');
    else if (step === 'DIRECTION' && !draft.direction) action = await cdp.click('[data-creation-choice="direction:TECH_RND"]');
    else if (step === 'PROFESSION' && !draft.professionConfirmed) action = await cdp.click('[data-creation-choice="profession:JAVA_BACKEND"]');
    else if (step === 'IDENTITY') {
      if (!draft.nickname) action = await cdp.type('#v59-nickname', '每日回归实习生');
      else if (!draft.background) action = await cdp.click('[data-creation-choice="background:ORDINARY_WORKER"]');
      else action = await cdp.clickFirst(['[data-creation-action="advance"]', '[data-creation-action="save-identity"]']);
    } else if (step === 'DESTINY' && !draft.selectedCandidateId) action = await cdp.click('[data-creation-choice^="candidate:"]');
    else if (step === 'CONFIRM') action = await cdp.click('[data-creation-action="finalize"]');
    else action = await cdp.clickFirst(['[data-creation-action="start-game"]', '[data-creation-action="onboarding-skip"]', '[data-creation-action="onboarding-next"]', '[data-creation-action="advance"]', '[data-creation-action="finalize"]']);
    if (action && !action.clicked) await sleep(400); else await sleep(280);
  }
  return false;
}

/** 清理事件/系统/周报弹窗。 */
async function dismissModals(cdp) {
  for (let i = 0; i < 8; i++) {
    const domClosed = await cdp.clickFirst(['[data-v57-close-weekly]', '.ux-modal-close', '[data-action="closeModal"]', '[data-action="closePopup"]']);
    if (domClosed.clicked) { await sleep(350); continue; }
    const raw = await runner.snapshot(cdp);
    const cur = runner.gateSnapshot(raw, 'h5');
    if (!cur.modal) return true;
    await runner.handleSpecificModal(cdp, cur);
    await sleep(300);
  }
  return false;
}

/** UI 展开审计：面板越界、无滚动容器内的内容被截断、文档横向溢出、底栏遮挡。 */
const UI_AUDIT_JS = `(function(){
  const vw=document.documentElement.clientWidth, vh=document.documentElement.clientHeight;
  const issues=[];
  const st=(e)=>getComputedStyle(e);
  const visible=(e)=>{const r=e.getBoundingClientRect(),s=st(e);return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden';};
  const inScrollable=(e)=>{for(let p=e.parentElement;p;p=p.parentElement){const s=st(p);if(s.overflowY==='auto'||s.overflowY==='scroll')return true;}return false;};
  if(document.documentElement.scrollWidth>vw+1) issues.push({type:'DOC_H_OVERFLOW',scrollW:document.documentElement.scrollWidth,vw:vw});
  const panelSels=['.ux-modal-layer','.ux-dialog','.ux-messenger','.ux-daily-report','.ux-panel','.ux-page','.ux-more-menu','.ux-cultivation-realm','.ux-achievement','.ux-settings-page'];
  panelSels.forEach(function(sel){document.querySelectorAll(sel).forEach(function(e){
    if(!visible(e))return;const r=e.getBoundingClientRect();
    if(r.top<-2||r.bottom>vh+2||r.left<-2||r.right>vw+2)issues.push({type:'PANEL_OUT_OF_VIEW',sel:sel,rect:{t:Math.round(r.top),b:Math.round(r.bottom),l:Math.round(r.left),r:Math.round(r.right)},vw:vw,vh:vh,text:(e.innerText||'').replace(/\\s+/g,' ').slice(0,80)});
  });});
  if(vh<=660){ // 小屏：文本内容截断且无滚动容器兜底
    document.querySelectorAll('div,li,p,span,button').forEach(function(e){
      if(!visible(e))return;const r=e.getBoundingClientRect();if(r.bottom<=vh+2||r.top>=vh)return;
      const s=st(e);if(s.overflowY!=='hidden'&&s.overflowY!=='visible')return;
      if(inScrollable(e))return;
      if((e.innerText||'').trim().length>1)issues.push({type:'CONTENT_CLIPPED',cls:String(e.className||'').slice(0,50),bottom:Math.round(r.bottom),vh:vh,text:(e.innerText||'').replace(/\\s+/g,' ').slice(0,60)});
    });
  }
  const barEl=document.querySelector('.ux-nav-item,.ux-bottom-nav,.ux91-nav');
  const bar=barEl&&barEl.parentElement?barEl.parentElement:null;
  const inBar=function(e){for(let p=e;p;p=p.parentElement){if(p===bar)return true;}return false;};
  // 模态背景层（fixed/absolute 且几乎全屏）覆盖底栏是有意设计，不算遮挡
  const isBackdrop=function(e){for(let p=e;p&&p!==document.body;p=p.parentElement){var pr=p.getBoundingClientRect();if(pr.height>=vh*0.9&&pr.width>=vw*0.9){var ps=st(p).position;if(ps==='fixed'||ps==='absolute')return true;}}return false;};
  // 滚动容器折叠线以下 = BELOW_FOLD（信息性，滚动可达）；真正压进底栏区域才计 OVERLAPPED_BY_BAR
  const bodyEl=document.querySelector('.ux-body');
  const bodyBottom=bodyEl?bodyEl.getBoundingClientRect().bottom:null;
  if(bar){const b=bar.getBoundingClientRect();if(b.height>2)document.querySelectorAll('button,[role=button],[data-action]').forEach(function(e){
    if(!visible(e)||inBar(e)||isBackdrop(e))return;const r=e.getBoundingClientRect();
    if(r.bottom>b.top+6&&r.top<b.bottom&&r.width>2){
      if(bodyBottom&&r.bottom>bodyBottom&&r.bottom<=vh+2){issues.push({type:'BELOW_FOLD_SCROLLABLE',cls:String(e.className||'').slice(0,50),text:(e.innerText||'').replace(/\\s+/g,' ').slice(0,40)});}
      else{issues.push({type:'OVERLAPPED_BY_BAR',cls:String(e.className||'').slice(0,50),text:(e.innerText||'').replace(/\\s+/g,' ').slice(0,40)});}
    }
  });}
  const dateText=(document.body.innerText.match(/\\d{1,2}月\\d{1,3}日[^\\n]{0,12}/)||[''])[0];
  return {vw:vw,vh:vh,dateText:dateText,issues:issues.slice(0,40)};
})()`;

async function gotoNav(cdp, tabId) {
  await dismissModals(cdp);
  const clicked = await cdp.click(`[data-nav="${tabId}"]`);
  await sleep(700);
  return clicked;
}

async function gotoSub(cdp, page) {
  await cdp.clickFirst(['[data-nav="MORE"]']);
  await sleep(500);
  const clicked = await cdp.clickFirst([`[data-action="goto"][data-page="${page}"]`]);
  await sleep(800);
  return clicked;
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, port } = await serveStatic(BUILD_DIR);
  const URL = `http://127.0.0.1:${port}/`;
  const overall = { date: DATE_TAG, url: URL, viewports: {}, pass: true };

  for (const vp of VIEWPORTS) {
    const tag = `${vp.w}x${vp.h}`;
    const vpShots = path.join(SHOTS, tag);
    fs.mkdirSync(vpShots, { recursive: true });
    const runDir = path.join(OUT, 'harness', tag);
    fs.mkdirSync(runDir, { recursive: true });
    const manifest = new runner.RunManifest(runDir, { viewport: tag });
    const result = { viewport: tag, pages: {}, uiIssues: [], wizard: false, restart: null, pass: true };
    const shot = (name) => cdp.screenshot(path.join(vpShots, name));
    const cdpPort = 30500 + Math.floor(Math.random() * 2000);
    const profileDir = path.join(os.tmpdir(), `xiuxian-daily-${tag}-${Date.now()}`);
    fs.mkdirSync(profileDir, { recursive: true });

    // Windows Chrome 最小窗宽 500px，--window-size 会被钳制；必须用 CDP 设备仿真保证精确视口。
    const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: vp.w, height: vp.h + 120, mobile: true });
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
    let cdp = null;

    const audit = async (pageName) => {
      const auditResult = await cdp.evaluate(UI_AUDIT_JS);
      if (auditResult && auditResult.dateText) result.dateText = auditResult.dateText;
      if (auditResult && Array.isArray(auditResult.issues) && auditResult.issues.length) {
        result.uiIssues.push({ page: pageName, ...auditResult });
        // BELOW_FOLD_SCROLLABLE 为信息性（滚动可达，by-design），不计失败
        const blocking = auditResult.issues.some((it) => it.type !== 'BELOW_FOLD_SCROLLABLE');
        if (blocking) result.pass = false;
      }
      return auditResult;
    };

    try {
      await sleep(4000);
      cdp = new runner.CdpClient(cdpPort, 15000, manifest);
      await cdp.connect();
      await cdp.command('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: true });
      await cdp.command('Page.navigate', { url: URL });
      await sleep(4000);

      // 01 向导 + 洞府首页
      result.wizard = await wizardComplete(cdp);
      await sleep(1500);
      if (!result.wizard) throw new Error('wizard-incomplete');
      await shot('01-home.png');
      await audit('home');
      result.pages.home = true;

      // 02 洞府修炼 x3（覆盖每日任务 CULTIVATE_3 修复）
      for (let i = 0; i < 3; i++) { await cdp.clickFirst(['[data-action="cultivate"]']); await sleep(500); }
      const cult = await cdp.evaluate(`(function(){var f=window.__GAME_FACADE__;var p=f&&f.context&&f.context.player;return p?{cultivationExp:p.cultivationExp,spiritStones:p.spiritStones}:null;})()`);
      result.pages.cultivate = { state: cult, pass: !!cult };
      await shot('02-cultivate.png');
      await audit('cultivate');

      // 03 战斗页 + 普攻 x6
      await gotoNav(cdp, 'BATTLE');
      for (let i = 0; i < 6; i++) { await cdp.click('[data-action="v63-tapAttack"]'); await sleep(300); }
      await shot('03-battle.png');
      await audit('battle');
      result.pages.battle = true;

      // 04 招聘
      const hire = await cdp.clickFirst(['[data-action="v63-hireMenu"]', '[data-action="v63-hire"]']);
      await sleep(900);
      await shot('04-hire.png');
      await audit('hire');
      await cdp.clickFirst(['[data-action="v63-closeHireMenu"]', '[data-action="closePopup"]']);
      result.pages.hire = hire.clicked;

      // 05 装备
      const equip = await cdp.clickFirst(['[data-action="v64-openEquip"]']);
      await sleep(900);
      await shot('05-equipment.png');
      await audit('equipment');
      await cdp.clickFirst(['[data-action="v64-closeEquip"]', '[data-action="closePopup"]']);
      result.pages.equipment = equip.clicked;

      // 06 升级
      const upgrade = await cdp.clickFirst(['[data-action="v63-upgradeClick"]']);
      result.pages.upgrade = upgrade.clicked;

      // 07 传书
      await gotoNav(cdp, 'CAVE');
      const msg = await cdp.clickFirst(['[data-action="openMessenger"]']);
      await sleep(900);
      await shot('06-messenger.png');
      await audit('messenger');
      await cdp.clickFirst(['[data-action="closePopup"]', '.ux-modal-close']);
      result.pages.messenger = msg.clicked;

      // 08 晋升（按钮可能因等级/条件未开放：只记录可用性，不计为失败）
      const promoBtn = await cdp.evaluate(`(function(){var e=document.querySelector('[data-action="promote"]');if(!e)return null;var s=getComputedStyle(e);var r=e.getBoundingClientRect();return {disabled:!!e.disabled,hidden:s.display==='none'||s.visibility==='hidden',w:Math.round(r.width),h:Math.round(r.height),text:(e.innerText||'').trim().slice(0,40)};})()`);
      if (promoBtn && !promoBtn.disabled && !promoBtn.hidden) {
        await cdp.click('[data-action="promote"]');
        await sleep(900);
      }
      await shot('07-promotion.png');
      await audit('promotion');
      await cdp.clickFirst(['[data-action="closePopup"]', '.ux-modal-close', '[data-action="closeModal"]']);
      result.pages.promotion = { available: !!promoBtn && !promoBtn.disabled && !promoBtn.hidden, ...promoBtn };

      // 08 卡牌项目战（完整牌局：构筑选择 → 事件选择 → 出牌/回合 → 奖励）
      await gotoNav(cdp, 'PROJECT');
      const cardEntry = await cdp.clickFirst(['[data-action="v63-gotoCardBattle"]', '[data-action="projectEntry"]']);
      await sleep(1200);
      const cardSteps = [];
      {
        const deadline = Date.now() + 150000;
        let guard = 0;
        while (Date.now() < deadline && guard < 50) {
          guard += 1;
          const buildPick = await cdp.clickFirst(['[data-battle-build]']);
          if (buildPick.clicked) { cardSteps.push({ at: guard, action: 'pick-build' }); await sleep(900); continue; }
          const eventPick = await cdp.evaluate(`(function(){var e=document.querySelector('[data-vevent-choice]');if(!e)return null;var s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden')return null;var r=e.getBoundingClientRect();if(r.width<2)return null;return e.getAttribute('data-vevent-choice');})()`);
          if (eventPick) { const c = await cdp.click(`[data-vevent-choice=${JSON.stringify(eventPick)}]`); cardSteps.push({ at: guard, action: 'vevent-choice', ...c }); await sleep(800); continue; }
          const reward = await cdp.clickFirst(['[data-action="battleRewardPick"]', '[data-action="battleRewardSkip"]']);
          if (reward.clicked) { cardSteps.push({ at: guard, action: 'reward' }); await sleep(700); continue; }
          const played = await cdp.clickFirst(['[data-action="battlePlayCard"]']);
          if (played.clicked) {
            cardSteps.push({ at: guard, action: 'play-card' });
            await sleep(500);
            const hasEnemy = await cdp.evaluate(`(function(){var e=document.querySelector('[data-enemy-uid]');if(!e)return false;var r=e.getBoundingClientRect();return r.width>2;})()`);
            if (hasEnemy === true) { await cdp.click('[data-enemy-uid]'); cardSteps.push({ at: guard, action: 'target-enemy' }); await sleep(500); }
            continue;
          }
          const ended = await cdp.click('[data-action="battleEndTurn"]');
          if (ended.clicked) { cardSteps.push({ at: guard, action: 'end-turn' }); await sleep(900); continue; }
          const proj = await runner.snapshot(cdp);
          const status = String(proj.projection && proj.projection.status || '').toUpperCase();
          if (status === 'VICTORY' || status === 'DEFEAT') break;
          await sleep(700);
        }
      }
      await shot('08-card-battle.png');
      await audit('card-battle');
      result.pages.cardBattle = { entry: cardEntry.clicked, steps: cardSteps.length, actions: cardSteps.slice(0, 20) };
      await cdp.clickFirst(['[data-action="closePopup"]', '.ux-modal-close', '[data-battle-fallback-exit]']);
      await sleep(500);

      // 10 炼丹
      await gotoNav(cdp, 'CRAFT');
      await shot('09-craft.png');
      await audit('craft');
      result.pages.craft = true;

      // 11 更多菜单
      await gotoNav(cdp, 'MORE');
      await shot('10-more.png');
      await audit('more');
      result.pages.more = true;

      // 12 成就
      const ach = await gotoSub(cdp, 'achievements');
      await shot('11-achievements.png');
      await audit('achievements');
      result.pages.achievements = ach.clicked;
      await cdp.clickFirst(['[data-action="back"]']);
      await sleep(500);

      // 13 设置
      const set = await gotoSub(cdp, 'settings');
      await shot('12-settings.png');
      await audit('settings');
      result.pages.settings = set.clicked;
      await cdp.clickFirst(['[data-action="back"]']);
      await sleep(500);

      // 14 境界
      const cult2 = await gotoSub(cdp, 'cultivation');
      await shot('13-cultivation-realm.png');
      await audit('cultivation-realm');
      result.pages.cultivationRealm = cult2.clicked;
      await cdp.clickFirst(['[data-action="back"]']);
      await sleep(500);

      // 15 排行榜
      const lb = await gotoSub(cdp, 'leaderboard');
      await shot('14-leaderboard.png');
      await audit('leaderboard');
      result.pages.leaderboard = lb.clicked;
      await cdp.clickFirst(['[data-action="back"]']);
      await sleep(500);

      // 16 任务
      await gotoNav(cdp, 'TASKS');
      await shot('15-tasks.png');
      await audit('tasks');
      result.pages.tasks = true;

      // 17 重开（存档保留校验）
      const beforeKeys = await cdp.evaluate('Object.keys(localStorage)');
      await cdp.command('Page.reload', { ignoreCache: true });
      let restartOk = false;
      for (let i = 0; i < 30; i++) {
        await sleep(500);
        const s = await runner.snapshot(cdp);
        if (s.facadeReady) {
          const afterKeys = await cdp.evaluate('Object.keys(localStorage)');
          restartOk = JSON.stringify(beforeKeys) === JSON.stringify(afterKeys) || afterKeys.length >= beforeKeys.length;
          break;
        }
      }
      result.restart = restartOk;
      await sleep(1200);
      await shot('16-restart.png');
      await audit('restart');
      if (!restartOk) result.pass = false;
      if (!result.wizard) result.pass = false;
    } catch (error) {
      result.pass = false;
      result.fatal = String(error && error.stack || error);
      try { await shot('99-fatal.png'); } catch (_) { /* best effort */ }
    } finally {
      result.consoleErrors = cdp ? cdp.consoleErrors.slice(0, 50) : [];
      result.exceptions = cdp ? cdp.exceptions.slice(0, 50) : [];
      if (result.consoleErrors.length || result.exceptions.length) result.pass = false;
      manifest.finish({ pass: result.pass });
      if (cdp) cdp.close();
      try { child.kill(); } catch (_) { /* may have exited */ }
    }

    fs.writeFileSync(path.join(OUT, `${tag}-results.json`), JSON.stringify(result, null, 2));
    overall.viewports[tag] = { pass: result.pass, wizard: result.wizard, uiIssueCount: result.uiIssues.length, consoleErrorCount: result.consoleErrors.length, exceptionCount: result.exceptions.length, pages: result.pages, restart: result.restart, fatal: result.fatal };
    if (!result.pass) overall.pass = false;
  }

  fs.writeFileSync(path.join(OUT, 'daily-playthrough-results.json'), JSON.stringify(overall, null, 2));
  server.close();
  process.stdout.write(JSON.stringify(overall, null, 2) + '\n');
  process.exitCode = overall.pass ? 0 : 1;
}

if (require.main === module) {
  main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
}
