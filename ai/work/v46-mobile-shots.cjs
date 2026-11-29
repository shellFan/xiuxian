'use strict';
/* V46 验收：360/390/430 手机视口真实截图 + 横向溢出/首屏断言 */
const http = require('http');
const fs = require('fs');

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

(async () => {
  const targets = await getTargets();
  const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1'));
  if (!page) throw new Error('no game page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  function send(method, params = {}, timeoutMs = 6000) {
    const id = ++msgId;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('timeout: ' + method)); }, timeoutMs);
      pending.set(id, (m) => { clearTimeout(timer); resolve(m); });
    });
  }
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) return { __err: r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const shots = [
    { name: 'v46-mobile-360', w: 360, h: 780 },
    { name: 'v46-mobile-390', w: 390, h: 844 },
    { name: 'v46-mobile-430', w: 430, h: 932 },
  ];
  const out = [];
  for (const s of shots) {
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 2, mobile: true });
      await sleep(1600);
      const audit = await ev(`(() => {
        const vw = window.innerWidth;
        const issues = [];
        if (document.documentElement.scrollWidth > vw + 1) issues.push('横向溢出 ' + document.documentElement.scrollWidth + '>' + vw);
        const btn = Array.from(document.querySelectorAll('#UiBody button')).find((b) => /开始打工|修炼/.test(b.textContent));
        let firstScreen = null;
        if (btn) {
          const r = btn.getBoundingClientRect();
          firstScreen = { text: btn.textContent.trim().slice(0, 8), top: Math.round(r.top), vh: window.innerHeight, visible: r.top < window.innerHeight && r.bottom > 0 };
        }
        return { vw, issues, firstScreen, navTabs: document.querySelectorAll('.ux-nav [data-nav]').length };
      })()`);
      try { await send('Page.bringToFront', {}, 3000); } catch (e) {}
      await sleep(400);
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      fs.writeFileSync('F:/github/xiuxian/ai/work/' + s.name + '.png', Buffer.from(shot.result.data, 'base64'));
      out.push({ name: s.name, ...audit, shot: true });
      console.log(s.name + ':', JSON.stringify(audit));
    } catch (e) {
      out.push({ name: s.name, error: String(e).slice(0, 120) });
      console.log(s.name + ' ERROR:', String(e).slice(0, 120));
    }
  }
  try { await send('Emulation.clearDeviceMetricsOverride'); } catch (e) { /* ignore */ }
  fs.writeFileSync('F:/github/xiuxian/ai/work/v46-mobile-audit.json', JSON.stringify(out, null, 1));
  ws.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
