'use strict';

/**
 * scroll-reachability.cjs — 验证各页被折叠元素滚动后能否完整出现在底栏之上。
 * 对每个页面：将 .ux-body 滚到底，dump 目标元素新的 rect.bottom 与 navTop。
 */

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const runner = require(path.join(__dirname, '..', 'v10-final', 'cdp-runner.cjs'));
const sleep = runner.sleep;
const BUILD_DIR = path.join(__dirname, '..', '..', 'desktop', 'build', 'web-desktop');
const OUT = path.join(__dirname, '..', '..', 'ai', 'reports', '2026-11-23-daily');
const VP = { w: 360, h: 640 };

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

const SCROLL_JS = `(function(){
  var body=document.querySelector('.ux-body');
  if(!body) return {err:'no .ux-body'};
  body.scrollTop=body.scrollHeight;
  var navItem=document.querySelector('.ux-nav-item');
  var navTop=navItem?navItem.parentElement.getBoundingClientRect().top:null;
  var out={navTop:Math.round(navTop), scrolledTo:Math.round(body.scrollTop), items:{}};
  (window.__SCROLL_SELS__||[]).forEach(function(sel){
    var e=document.querySelector(sel);
    if(!e){out.items[sel]=null;return;}
    var r=e.getBoundingClientRect();
    out.items[sel]={bottom:Math.round(r.bottom), top:Math.round(r.top), visibleFull:r.bottom<=navTop&&r.top>=0};
  });
  return out;
})()`;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serveStatic(BUILD_DIR);
  const URL = `http://127.0.0.1:${port}/`;
  const profileDir = path.join(os.tmpdir(), `xiuxian-scroll-${Date.now()}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const cdpPort = 31600 + Math.floor(Math.random() * 300);
  const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: VP.w, height: VP.h + 120, mobile: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
  let cdp = null;
  const scrollCheck = async (sels, label) => {
    await cdp.evaluate(`window.__SCROLL_SELS__=${JSON.stringify(sels)}`);
    const r = await cdp.evaluate(SCROLL_JS);
    process.stdout.write(`[${label}] ` + JSON.stringify(r) + '\n');
  };
  try {
    await sleep(4000);
    cdp = new runner.CdpClient(cdpPort, 15000, null);
    await cdp.connect();
    await cdp.command('Emulation.setDeviceMetricsOverride', { width: VP.w, height: VP.h, deviceScaleFactor: 1, mobile: true });
    await cdp.command('Page.navigate', { url: URL });
    await sleep(4000);
    process.stdout.write('wizard=' + await wizardComplete(cdp) + '\n');
    await sleep(1000);
    await scrollCheck(['.ux91-goal-claim', '.ux-hero-action--gold'], 'home');
    await cdp.click('[data-nav="BATTLE"]'); await sleep(800);
    await scrollCheck(['.ux65-btn--tap', '.ux65-btn--goals'], 'battle');
    await dismissModals(cdp);
    await cdp.click('[data-nav="CRAFT"]'); await sleep(700);
    await scrollCheck(['.ux-btn--gold'], 'craft');
    await cdp.click('[data-nav="TASKS"]'); await sleep(700);
    await scrollCheck(['.ux-btn--gold'], 'tasks');
    await cdp.click('[data-nav="MORE"]'); await sleep(700);
    await scrollCheck(['.ux-more-item:last-of-type'], 'more');
    await cdp.clickFirst(['[data-action="goto"][data-page="settings"]']); await sleep(700);
    await scrollCheck(['.ux-btn--gray'], 'settings');
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) { /* exited */ }
    server.close();
  }
}

main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
