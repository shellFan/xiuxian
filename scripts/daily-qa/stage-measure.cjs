'use strict';

/** stage-measure.cjs — 360x640 战斗舞台计算样式与行高实测。 */

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const runner = require(path.join(__dirname, '..', 'v10-final', 'cdp-runner.cjs'));
const sleep = runner.sleep;
const BUILD_DIR = path.join(__dirname, '..', '..', 'desktop', 'build', 'web-desktop');

function serveStatic(rootDir) {
  const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.mp3': 'audio/mpeg', '.plist': 'application/xml', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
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

async function main() {
  const { server, port } = await serveStatic(BUILD_DIR);
  const profileDir = path.join(os.tmpdir(), `xiuxian-stage-${Date.now()}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const cdpPort = 31900 + Math.floor(Math.random() * 100);
  const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: 500, height: 800, mobile: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
  let cdp = null;
  try {
    await sleep(4000);
    cdp = new runner.CdpClient(cdpPort, 15000, null);
    await cdp.connect();
    await cdp.command('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
    await cdp.command('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await sleep(4000);
    process.stdout.write('wizard=' + await wizardComplete(cdp) + '\n');
    await sleep(800);
    await cdp.click('[data-nav="BATTLE"]'); await sleep(1000);
    const m = await cdp.evaluate(`(function(){
      function info(sel){var e=document.querySelector(sel);if(!e)return null;var s=getComputedStyle(e);var r=e.getBoundingClientRect();return {minH:s.minHeight,h:Math.round(r.height),top:Math.round(r.top),bot:Math.round(r.bottom),pad:s.padding,mar:s.margin};}
      var stage=document.querySelector('.ux65-stage');
      var rows=['.ux65-stage-header','.ux65-arena','.ux65-squad','.ux65-skillbar','.ux65-actions'];
      var out={stage:info('.ux65-stage'),rows:{},stageChildren:[],body:info('.ux-body')};
      rows.forEach(function(s){out.rows[s]=info(s);});
      if(stage){[...stage.children].forEach(function(c){var r=c.getBoundingClientRect();out.stageChildren.push({cls:String(c.className).slice(0,40),h:Math.round(r.height),t:Math.round(r.top),b:Math.round(r.bottom)});});}
      return out;
    })()`);
    process.stdout.write(JSON.stringify(m, null, 1) + '\n');
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) { /* exited */ }
    server.close();
  }
}

main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
