'use strict';

/**
 * verify-fixes.cjs — 验证 Daily-QA 修复：
 *   F1 矮视口战斗舞台压缩：360x640 操作行不经滚动即可见（rect.bottom ≤ navTop）
 *   F2 顶栏修炼快捷入口：按钮存在、点击后修为增加（同时验证 CULTIVATE_3 每日任务接线）
 */

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const runner = require(path.join(__dirname, '..', 'v10-final', 'cdp-runner.cjs'));
const sleep = runner.sleep;
const BUILD_DIR = path.join(__dirname, '..', '..', 'desktop', 'build', 'web-desktop');
const OUT = path.join(__dirname, '..', '..', 'ai', 'reports', '2026-11-23-daily', 'screenshots', 'fix-verify');

function serveStatic(rootDir) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.plist': 'application/xml', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safe = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      let file = path.join(rootDir, safe);
      if (!file.startsWith(rootDir)) { res.writeHead(403); res.end(); return; }
      if (urlPath === '/' || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(rootDir, 'index.html');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(500); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

async function wizardComplete(cdp) {
  const deadline = Date.now() + 90000;
  for (let n = 0; n < 150 && Date.now() < deadline; n += 1) {
    const cur = runner.gateSnapshot(await runner.snapshot(cdp), 'h5');
    if (cur.creationComplete && cur.homeVisible) return true;
    if (cur.modal) { await runner.handleSpecificModal(cdp, cur); await sleep(250); continue; }
    const draft = (cur.creation && cur.creation.draft) || {};
    const step = String(draft.step || '').toUpperCase();
    let action = null;
    if (step === 'INDUSTRY' && !draft.industry) action = await cdp.click('[data-creation-choice="industry:INTERNET"]');
    else if (step === 'DIRECTION' && !draft.direction) action = await cdp.click('[data-creation-choice="direction:TECH_RND"]');
    else if (step === 'PROFESSION' && !draft.professionConfirmed) action = await cdp.click('[data-creation-choice="profession:JAVA_BACKEND"]');
    else if (step === 'IDENTITY') {
      if (!draft.nickname) action = await cdp.type('#v59-nickname', '实测员');
      else if (!draft.background) action = await cdp.click('[data-creation-choice="background:ORDINARY_WORKER"]');
      else action = await cdp.clickFirst(['[data-creation-action="advance"]', '[data-creation-action="save-identity"]']);
    } else if (step === 'DESTINY' && !draft.selectedCandidateId) action = await cdp.click('[data-creation-choice^="candidate:"]');
    else if (step === 'CONFIRM') action = await cdp.click('[data-creation-action="finalize"]');
    else action = await cdp.clickFirst(['[data-creation-action="start-game"]', '[data-creation-action="onboarding-skip"]', '[data-creation-action="onboarding-next"]', '[data-creation-action="advance"]', '[data-creation-action="finalize"]']);
    if (action && !action.clicked) await sleep(400); else await sleep(280);
  }
  return false;
}

async function dismissModals(cdp) {
  for (let i = 0; i < 8; i++) {
    const closed = await cdp.clickFirst(['[data-v57-close-weekly]', '.ux-modal-close', '[data-action="closeModal"]', '[data-action="closePopup"]']);
    if (closed.clicked) { await sleep(350); continue; }
    const cur = runner.gateSnapshot(await runner.snapshot(cdp), 'h5');
    if (!cur.modal) return true;
    await runner.handleSpecificModal(cdp, cur);
    await sleep(300);
  }
  return false;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serveStatic(BUILD_DIR);
  const URL = `http://127.0.0.1:${port}/`;
  const outcomes = {};

  for (const vp of [{ w: 360, h: 640 }, { w: 390, h: 844 }]) {
    const tag = `${vp.w}x${vp.h}`;
    const profileDir = path.join(os.tmpdir(), `xiuxian-verify-${tag}-${Date.now()}`);
    fs.mkdirSync(profileDir, { recursive: true });
    const cdpPort = 31700 + Math.floor(Math.random() * 200);
    const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: vp.w, height: vp.h + 120, mobile: true });
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
    let cdp = null;
    const r = { viewport: tag };
    try {
      await sleep(4000);
      cdp = new runner.CdpClient(cdpPort, 15000, null);
      await cdp.connect();
      await cdp.command('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: true });
      await cdp.command('Page.navigate', { url: URL });
      await sleep(4000);
      r.wizard = await wizardComplete(cdp);
      await sleep(1200);

      // F2 顶栏修炼入口
      const shortcut = await cdp.evaluate(`(function(){var b=document.querySelector('.ux-topbar-shortcuts [data-action="cultivate"]');if(!b)return null;var s=getComputedStyle(b);var rc=b.getBoundingClientRect();return {exists:true,disabled:!!b.disabled,visible:rc.width>2&&s.display!=='none',top:Math.round(rc.top),bottom:Math.round(rc.bottom),vh:window.innerHeight};})()`);
      const before = await cdp.evaluate(`(function(){var p=window.__GAME_FACADE__.context.player;return {exp:p.cultivationExp, tasks:(window.__GAME_FACADE__.context.dailyTasks&&window.__GAME_FACADE__.context.dailyTasks.getState?JSON.stringify(window.__GAME_FACADE__.context.dailyTasks.getState().find(function(t){return t.id==='CULTIVATE_3';})||{}):'n/a')};})()`);
      await cdp.click('.ux-topbar-shortcuts [data-action="cultivate"]');
      await sleep(600);
      const after = await cdp.evaluate(`(function(){var p=window.__GAME_FACADE__.context.player;return {exp:p.cultivationExp, tasks:(window.__GAME_FACADE__.context.dailyTasks&&window.__GAME_FACADE__.context.dailyTasks.getState?JSON.stringify(window.__GAME_FACADE__.context.dailyTasks.getState().find(function(t){return t.id==='CULTIVATE_3';})||{}):'n/a')};})()`);
      r.shortcut = shortcut;
      r.cultivate = { before, after, expIncreased: after.exp > before.exp };
      await cdp.screenshot(path.join(OUT, `verify-home-${tag}.png`));

      // F1 战斗页首屏操作行
      await dismissModals(cdp);
      await cdp.click('[data-nav="BATTLE"]');
      await sleep(1000);
      const battle = await cdp.evaluate(`(function(){
        var navItem=document.querySelector('.ux-nav-item');
        var navTop=navItem?Math.round(navItem.parentElement.getBoundingClientRect().top):null;
        var body=document.querySelector('.ux-body');
        var out={navTop:navTop, scrolled:Math.round(body.scrollTop), buttons:{}};
        ['.ux65-btn--tap','.ux65-btn--auto','.ux65-btn--upgrade','.ux65-btn--tower','.ux65-btn--equip','.ux65-btn--goals','.ux65-arena'].forEach(function(sel){
          var e=document.querySelector(sel); if(!e){out.buttons[sel]=null;return;}
          var rc=e.getBoundingClientRect();
          out.buttons[sel]={top:Math.round(rc.top),bottom:Math.round(rc.bottom),visibleFull:rc.bottom<=navTop&&rc.top>=0};
        });
        return out;
      })()`);
      r.battle = battle;
      r.battleAllVisible = battle.buttons['.ux65-btn--tap'] && battle.buttons['.ux65-btn--goals'] && battle.buttons['.ux65-btn--tap'].visibleFull && battle.buttons['.ux65-btn--goals'].visibleFull;
      await cdp.screenshot(path.join(OUT, `verify-battle-${tag}.png`));
    } finally {
      if (cdp) cdp.close();
      try { child.kill(); } catch (_) { /* exited */ }
    }
    outcomes[tag] = r;
  }

  fs.writeFileSync(path.join(OUT, 'verify-results.json'), JSON.stringify(outcomes, null, 2));
  process.stdout.write(JSON.stringify(outcomes, null, 1) + '\n');
  server.close();
}

main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
