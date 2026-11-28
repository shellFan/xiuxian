'use strict';

/** zoom-shortcuts.cjs — 3x 高清局部截图快捷图标行 + span 完整样式 dump（定位标签裁切）。 */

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

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serveStatic(BUILD_DIR);
  const profileDir = path.join(os.tmpdir(), `xiuxian-zoom-${Date.now()}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const cdpPort = 31400 + Math.floor(Math.random() * 300);
  const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: 510, height: 1000, mobile: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
  let cdp = null;
  try {
    await sleep(4000);
    cdp = new runner.CdpClient(cdpPort, 15000, null);
    await cdp.connect();
    await cdp.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await cdp.command('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await sleep(4000);
    process.stdout.write('wizard=' + await wizardComplete(cdp) + '\n');
    await sleep(1500);
    const style = await cdp.evaluate(`(function(){var e=document.querySelector('.ux-shortcut span:last-child');if(!e)return null;var s=getComputedStyle(e);var b=e.parentElement.getBoundingClientRect();var r=e.getBoundingClientRect();return {font:s.fontFamily.slice(0,60),fontSize:s.fontSize,lineHeight:s.lineHeight,letterSpacing:s.letterSpacing,transform:s.transform,maxH:s.maxHeight,overflow:s.overflow,spanRect:{t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)},btnRect:{t:Math.round(b.top),b:Math.round(b.bottom),h:Math.round(b.height)},display:s.display,webkitBoxOrient:s.webkitBoxOrient,lineClamp:s.webkitLineClamp};})()`);
    process.stdout.write('STYLE=' + JSON.stringify(style, null, 1) + '\n');
    const shot = await cdp.command('Page.captureScreenshot', { format: 'png', clip: { x: 24, y: 190, width: 342, height: 60, scale: 3 } });
    fs.writeFileSync(path.join(OUT, 'shortcuts-zoom.png'), Buffer.from(shot.data, 'base64'));
    process.stdout.write('zoom saved\n');
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) { /* exited */ }
    server.close();
  }
}

main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
