'use strict';
// Diagnose why HOME/CULTIVATION/PROMOTION tabs are stuck loading
const http = require('http');

const CDP_PORT = 9222;

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${CDP_PORT}/json`, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

async function main() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('127.0.0.1'));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  function send(method, params = {}) {
    const id = ++msgId;
    return new Promise((resolve) => { pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  }
  async function evalJS(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return 'ERROR: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  }

  const F = 'window.__GAME_FACADE__';

  // 1. Test snapshot()
  console.log('--- snapshot() test ---');
  const snapTest = await evalJS(`(async () => {
    try {
      const f = ${F};
      if (!f) return 'FACADE_NULL';
      if (typeof f.snapshot !== 'function') return 'NO_SNAPSHOT_METHOD';
      const s = f.snapshot();
      if (!s) return 'SNAPSHOT_NULL';
      return 'OK: careerLevel=' + s.careerLevel + ' salary=' + s.salary + ' cultivationExp=' + s.cultivationExp;
    } catch(e) { return 'THREW: ' + e.message + '\\n' + e.stack; }
  })()`);
  console.log(snapTest);

  // 2. Test readHUD equivalent
  console.log('\n--- readHUD equivalent ---');
  const hudTest = await evalJS(`(async () => {
    try {
      const f = ${F};
      const s = f.snapshot();
      const career = f.queryCareer ? f.queryCareer() : null;
      const kpi = f.queryKpi ? f.queryKpi() : null;
      return JSON.stringify({
        careerLevel: s.careerLevel,
        careerName: career ? career.name : 'N/A',
        salary: s.salary,
        cultivationExp: s.cultivationExp,
        mind: s.mind,
        kpiOK: !!kpi
      });
    } catch(e) { return 'THREW: ' + e.message; }
  })()`);
  console.log(hudTest);

  // 3. Check if the UI overlay is calling snapshot correctly
  console.log('\n--- UI overlay internal state ---');
  const uiState = await evalJS(`(() => {
    // Check if ui-overlay module exposes any state
    const overlay = document.querySelector('#UiOverlay');
    if (!overlay) return 'NO_OVERLAY';
    // Check the body content
    const body = document.querySelector('#UiBody');
    return JSON.stringify({
      overlayExists: !!overlay,
      bodyExists: !!body,
      bodyHTML: body ? body.innerHTML.slice(0, 300) : 'N/A',
      currentNav: document.querySelector('.ux-nav-item--active')?.dataset?.nav || 'NONE'
    });
  })()`);
  console.log(uiState);

  // 4. Try calling the UI's own renderHome to see the error
  console.log('\n--- Force re-render HOME ---');
  const reRender = await evalJS(`(() => {
    try {
      // Find and click HOME nav
      const homeNav = document.querySelector('[data-nav="HOME"]');
      if (homeNav) homeNav.click();
      return 'CLICKED_HOME';
    } catch(e) { return 'ERR: ' + e.message; }
  })()`);
  console.log(reRender);

  await new Promise(r => setTimeout(r, 2000));

  // 5. Check console warnings
  console.log('\n--- Console capture ---');
  const consoleCapture = await evalJS(`(() => {
    // Enable console capture if not already
    if (!window.__consoleCapture) {
      window.__consoleCapture = [];
      const origWarn = console.warn;
      const origError = console.error;
      console.warn = function(...args) { window.__consoleCapture.push('WARN: ' + args.join(' ')); origWarn.apply(console, args); };
      console.error = function(...args) { window.__consoleCapture.push('ERROR: ' + args.join(' ')); origError.apply(console, args); };
    }
    return JSON.stringify(window.__consoleCapture.slice(-10));
  })()`);
  console.log(consoleCapture);

  // 6. Check if there's a rendering loop / interval
  console.log('\n--- Check UI refresh mechanism ---');
  const refreshCheck = await evalJS(`(() => {
    // Look for the ui-overlay's internal state
    const result = {};
    // Check if window.__UI_OVERLAY__ or similar exists
    result.hasUIOverlay = typeof window.__UI_OVERLAY__ !== 'undefined';
    result.hasV59F = typeof window.__V59F__ !== 'undefined';
    // Check for subscription mechanism
    try {
      const f = window.__GAME_FACADE__;
      result.facadeSubscribe = typeof f?.subscribe === 'function';
      result.facadeSnapshot = typeof f?.snapshot === 'function';
    } catch(e) {}
    return JSON.stringify(result);
  })()`);
  console.log(refreshCheck);

  // 7. Wait and check console again after HOME click
  await new Promise(r => setTimeout(r, 3000));
  const consoleAfter = await evalJS(`JSON.stringify(window.__consoleCapture?.slice(-20) || [])`);
  console.log('\n--- Console after HOME click ---');
  console.log(consoleAfter);

  ws.close();
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });