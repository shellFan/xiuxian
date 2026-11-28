'use strict';

/**
 * diagnose-bottom-occlusion.cjs — 360x640 下被底栏遮挡元素的容器链诊断。
 * 对每个目标选择器：向上找最近滚动容器/页面根，dump 容器几何与 padding，判断内容能否滚出底栏。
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

const DIAG_JS = `(function(){
  function describe(el){
    var chain=[];
    var navItem=document.querySelector('.ux-nav-item');
    var nav=navItem?navItem.parentElement:null;
    var navRect=nav?nav.getBoundingClientRect():null;
    for(var p=el;p&&p!==document.body;p=p.parentElement){
      var s=getComputedStyle(p), r=p.getBoundingClientRect();
      chain.push({cls:String(p.className||p.tagName).slice(0,70),pos:s.position,ovfY:s.overflowY,padB:s.paddingBottom,bot:Math.round(r.bottom),h:Math.round(r.height),scrollH:p.scrollHeight,clientH:p.clientHeight});
    }
    var er=el.getBoundingClientRect();
    return {el:{cls:String(el.className||'').slice(0,60),rect:{t:Math.round(er.top),b:Math.round(er.bottom)},text:(el.innerText||'').replace(/\\s+/g,' ').slice(0,30)}, navTop:navRect?Math.round(navRect.top):null, chain:chain};
  }
  function pick(sel){var e=document.querySelector(sel);return e?describe(e):null;}
  var out={};
  var sels=window.__DIAG_SELS__||[];
  sels.forEach(function(s){out[s]=pick(s);});
  return out;
})()`;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serveStatic(BUILD_DIR);
  const URL = `http://127.0.0.1:${port}/`;
  const profileDir = path.join(os.tmpdir(), `xiuxian-diag-${Date.now()}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const cdpPort = 31500 + Math.floor(Math.random() * 300);
  const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: VP.w, height: VP.h + 120, mobile: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
  let cdp = null;

  const diag = async (sels, label) => {
    await cdp.evaluate(`window.__DIAG_SELS__=${JSON.stringify(sels)}`);
    const result = await cdp.evaluate(DIAG_JS);
    fs.writeFileSync(path.join(OUT, `diag-${label}.json`), JSON.stringify(result, null, 2));
    const brief = {};
    for (const [sel, info] of Object.entries(result)) {
      if (!info) { brief[sel] = null; continue; }
      const scroller = info.chain.find((c) => c.ovfY === 'auto' || c.ovfY === 'scroll');
      brief[sel] = { elBottom: info.el.rect.b, navTop: info.navTop, scroller: scroller ? `${scroller.cls} padB=${scroller.padB} bot=${scroller.bot} scrollH=${scroller.scrollH} clientH=${scroller.clientH}` : 'NONE' };
    }
    process.stdout.write(`[${label}] ` + JSON.stringify(brief, null, 1) + '\n');
    return result;
  };

  try {
    await sleep(4000);
    cdp = new runner.CdpClient(cdpPort, 15000, null);
    await cdp.connect();
    await cdp.command('Emulation.setDeviceMetricsOverride', { width: VP.w, height: VP.h, deviceScaleFactor: 1, mobile: true });
    await cdp.command('Page.navigate', { url: URL });
    await sleep(4000);
    process.stdout.write('wizard=' + await wizardComplete(cdp) + '\n');
    await sleep(1200);

    await diag(['[data-action="promote"]', '.ux91-goal-claim', '.ux59f-action', '.ux-hero-action--gold'], 'home');
    await cdp.click('[data-nav="BATTLE"]'); await sleep(800);
    await diag(['[data-action="v63-tapAttack"]', '.ux65-btn--tap', '.ux65-btn--goals'], 'battle');
    await dismissModals(cdp);
    await cdp.clickFirst(['[data-action="openMessenger"]']); await sleep(800);
    await diag(['.ux-messenger'], 'messenger');
    await cdp.clickFirst(['[data-action="closePopup"]', '.ux-modal-close']); await sleep(400);
    await cdp.click('[data-nav="PROJECT"]'); await sleep(700);
    await diag(['[data-action="v63-gotoCardBattle"]'], 'project');
    await cdp.click('[data-nav="CRAFT"]'); await sleep(700);
    await diag(['[data-action="craftStart"]', '.ux-recipe-card', '.ux-btn--gold'], 'craft');
    await cdp.click('[data-nav="TASKS"]'); await sleep(700);
    await diag(['[data-action="claimGoal"]', '[data-action="claimAch"]', '.ux-btn--gold'], 'tasks');
    await cdp.click('[data-nav="MORE"]'); await sleep(700);
    await diag(['.ux-more-item'], 'more');
    await cdp.clickFirst(['[data-action="goto"][data-page="settings"]']); await sleep(700);
    await diag(['.ux-btn--gray', '.ux-settings-page'], 'settings');
    await cdp.clickFirst(['[data-action="back"]']); await sleep(400);
    await cdp.clickFirst(['[data-action="v63-hireMenu"]']); await sleep(800);
    await diag(['.ux63-hire-overlay'], 'hire');
    await cdp.clickFirst(['[data-action="v63-closeHireMenu"]']); await sleep(400);
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) { /* exited */ }
    server.close();
  }
}

main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
