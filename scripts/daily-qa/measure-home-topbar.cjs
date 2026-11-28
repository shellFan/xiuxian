'use strict';

/**
 * measure-home-topbar.cjs — 390x844 精确视口下顶栏/快捷图标实测 + 修复候选验证。
 * 输出：元素矩形、溢出诊断、注入候选 CSS 后的 before/after 截图。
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
const OUT = path.join(PROJECT, 'ai', 'reports', '2026-11-23-daily');
const VP = { w: 390, h: 844 };

function serveStatic(rootDir) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.plist': 'application/xml', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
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

const MEASURE_JS = `(function(){
  function info(sel){
    var e=document.querySelector(sel); if(!e) return null;
    var r=e.getBoundingClientRect(), s=getComputedStyle(e);
    return {sel:sel, rect:{t:Math.round(r.top),l:Math.round(r.left),w:Math.round(r.width),h:Math.round(r.height)},
      overflowY:s.overflowY, overflowX:s.overflowX, clip: s.overflow==='hidden'||s.overflowX==='hidden'||s.overflowY==='hidden',
      scrollH:e.scrollHeight, clientH:e.clientHeight, display:s.display, fs:s.fontSize};
  }
  var sels=['.ux-topbar','.ux-topbar .ux-brand','.ux-brand-title','.ux-topbar-date','.ux-topbar-date b','.ux-topbar-date span','.ux-topbar-state','.ux-topbar-npc','.ux-topbar-shortcuts','.ux-shortcut','.ux-shortcut span:last-child'];
  var out={vw:document.documentElement.clientWidth, vh:document.documentElement.clientHeight, els:[]};
  sels.forEach(function(s){ out.els.push(info(s)); });
  var sc=document.querySelectorAll('.ux-shortcut');
  out.shortcutSpans=[];
  sc.forEach(function(e,i){ var sp=e.querySelector('span:last-child'); if(!sp)return; var r=sp.getBoundingClientRect(), s=getComputedStyle(e);
    out.shortcutSpans.push({i:i,text:sp.innerText,rect:{t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)},btnH:Math.round(e.getBoundingClientRect().height),btnScrollH:e.scrollHeight,btnClientH:e.clientHeight,btnOverflow:getComputedStyle(e).overflow});});
  var d=document.querySelector('.ux-topbar-date');
  if(d){out.dateHtml=d.innerText.replace(/\\n/g,'|');}
  return out;
})()`;

async function main() {
  const { server, port } = await serveStatic(BUILD_DIR);
  const URL = `http://127.0.0.1:${port}/`;
  const profileDir = path.join(os.tmpdir(), `xiuxian-measure-${Date.now()}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const cdpPort = 31200 + Math.floor(Math.random() * 500);
  const spec = runner.buildLaunchSpec({ mode: 'h5', browser: 'chrome', url: 'about:blank', port: cdpPort, profileDir, width: VP.w, height: VP.h + 120, mobile: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(spec.command, spec.args, { env, stdio: 'ignore', windowsHide: true });
  let cdp = null;
  try {
    await sleep(4000);
    cdp = new runner.CdpClient(cdpPort, 15000, null);
    await cdp.connect();
    await cdp.command('Emulation.setDeviceMetricsOverride', { width: VP.w, height: VP.h, deviceScaleFactor: 1, mobile: true });
    await cdp.command('Page.navigate', { url: URL });
    await sleep(4000);
    const ok = await wizardComplete(cdp);
    await sleep(1500);
    process.stdout.write('wizard=' + ok + '\n');
    fs.mkdirSync(path.join(OUT, 'screenshots', 'fix-verify'), { recursive: true });

    const before = await cdp.evaluate(MEASURE_JS);
    fs.writeFileSync(path.join(OUT, 'topbar-measure-before.json'), JSON.stringify(before, null, 2));
    await cdp.screenshot(path.join(OUT, 'screenshots', 'fix-verify', 'topbar-before.png'));

    // 候选修复：移动端收窄品牌图 + 防止日期列被挤压 + 快捷图标行高度自适应
    const cssFix = `
      @media (max-width: 560px) {
        .ux-topbar .ux-brand-title, .ux-brand-title { width: 150px !important; }
        .ux-topbar { flex-wrap: wrap; row-gap: 4px; }
        .ux-topbar-date { flex: 1 1 auto; min-width: 0; white-space: nowrap; }
        .ux-topbar-date b { font-size: 17px; letter-spacing: 0.5px; }
        .ux-topbar-date span { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        .ux-topbar-state { flex: none; }
        .ux-shortcut { min-width: 44px; padding: 4px 4px 3px; }
        .ux-shortcut .sc-ico-img { width: 24px; height: 24px; }
        .ux-shortcut span:last-child { font-size: 11px; }
      }`;
    await cdp.evaluate(`(function(){var s=document.createElement('style');s.id='daily-qa-fix';s.textContent=${JSON.stringify(cssFix)};document.head.appendChild(s);var o=window.__UI_OVERLAY__;if(o&&o.refresh)o.refresh();return true;})()`);
    await sleep(1200);
    const after = await cdp.evaluate(MEASURE_JS);
    fs.writeFileSync(path.join(OUT, 'topbar-measure-after.json'), JSON.stringify(after, null, 2));
    await cdp.screenshot(path.join(OUT, 'screenshots', 'fix-verify', 'topbar-after.png'));
    process.stdout.write('BEFORE date=' + JSON.stringify(before.dateHtml) + '\n');
    process.stdout.write('AFTER  date=' + JSON.stringify(after.dateHtml) + '\n');
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) { /* exited */ }
    server.close();
  }
}

main().catch((e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; });
