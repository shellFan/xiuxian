'use strict';
/* V46 验收：手机视口仿真 + Windows 屏幕捕获（CDP captureScreenshot 在该环境下不产帧时的替代） */
const http = require('http');
const fs = require('fs');
const { execSync } = require('child_process');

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

  // 把 Electron 窗口移到屏幕固定位置并缩到足够大（容纳最大仿真视口 430x932）
  try {
    await send('Browser.getWindowForTarget', {}, 4000).then(async (r) => {
      const w = r.result;
      if (w && w.windowId !== undefined) {
        await send('Browser.setWindowBounds', { windowId: w.windowId, bounds: { left: 50, top: 50, width: 560, height: 1060, windowState: 'normal' } }, 4000);
      }
    });
  } catch (e) { console.log('window bounds skip:', String(e).slice(0, 60)); }

  const shots = [
    { name: 'v46-mobile-360', w: 360, h: 780 },
    { name: 'v46-mobile-390', w: 390, h: 844 },
    { name: 'v46-mobile-430', w: 430, h: 932 },
  ];
  const out = [];
  for (const s of shots) {
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: true });
      await sleep(1800);
      const audit = await ev(`(() => {
        const vw = window.innerWidth;
        const issues = [];
        if (document.documentElement.scrollWidth > vw + 1) issues.push('横向溢出 ' + document.documentElement.scrollWidth + '>' + vw);
        const btn = Array.from(document.querySelectorAll('#UiBody button')).find((b) => /开始打工|修炼|打工/.test(b.textContent));
        let firstScreen = null;
        if (btn) {
          const r = btn.getBoundingClientRect();
          firstScreen = { text: btn.textContent.trim().slice(0, 8), top: Math.round(r.top), vh: window.innerHeight, visible: r.top < window.innerHeight && r.bottom > 0 };
        }
        return { vw, issues, firstScreen, navTabs: document.querySelectorAll('.ux-nav [data-nav]').length };
      })()`);
      let shotOk = false;
      try {
        const shot = await send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(png, Buffer.from(shot.result.data, 'base64'));
        shotOk = fs.existsSync(png) && fs.statSync(png).size > 10000;
      } catch (eCd) { shotOk = false; }
      if (!shotOk) try {
        await send('Page.bringToFront', {}, 3000);
        await sleep(400);
        const shot2 = await send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(png, Buffer.from(shot2.result.data, 'base64'));
        shotOk = fs.existsSync(png) && fs.statSync(png).size > 10000;
      } catch (eCd2) { shotOk = false; }
      if (shotOk) { out.push({ name: s.name, ...audit, screenshot: true }); console.log(s.name + ':', JSON.stringify(audit), 'shot=true'); continue; }
      // PowerShell 抓 Electron 窗口客户区
      const png = 'F:/github/xiuxian/ai/work/' + s.name + '.png';
      execSync(
        'powershell -NoProfile -Command "' +
        'Add-Type -AssemblyName System.Drawing;' +
        'Add-Type \'"using System;using System.Runtime.InteropServices;public class W{[DllImport(\\"user32.dll\\")]public static extern IntPtr FindWindow(string c,string t);[DllImport(\\"user32.dll\\")]public static extern bool GetWindowRect(IntPtr h,out RECT r);public struct RECT{public int Left,Top,Right,Bottom;}}"\';' +
        '$h=[W]::FindWindow($null,\\"牛马修仙传\\");' +
        '$r=New-Object W+RECT;' +
        '[W]::GetWindowRect($h,[ref]$r);' +
        '$wd=$r.Right-$r.Left;$ht=$r.Bottom-$r.Top;' +
        '$bmp=New-Object System.Drawing.Bitmap($wd,$ht);' +
        '$g=[System.Drawing.Graphics]::FromImage($bmp);' +
        '$g.CopyFromScreen($r.Left,$r.Top,0,0,$bmp.Size);' +
        '$bmp.Save(\\"' + png + '\\");' +
        '"',
        { timeout: 30000 }
      );
      const ok = fs.existsSync(png) && fs.statSync(png).size > 10000;
      out.push({ name: s.name, ...audit, screenshot: ok });
      console.log(s.name + ':', JSON.stringify(audit), 'shot=' + ok);
    } catch (e) {
      out.push({ name: s.name, error: String(e).slice(0, 140) });
      console.log(s.name + ' ERROR:', String(e).slice(0, 140));
    }
  }
  try { await send('Emulation.clearDeviceMetricsOverride'); } catch (e) { /* ignore */ }
  fs.writeFileSync('F:/github/xiuxian/ai/work/v46-mobile-audit.json', JSON.stringify(out, null, 1));
  ws.close();
  process.exit(0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
