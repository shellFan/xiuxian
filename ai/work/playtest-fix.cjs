'use strict';
// Fix the corrupted work mode and verify HOME tab loads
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

  // 1. Check current work mode
  console.log('--- Current mode ---');
  const mode = await evalJS(`JSON.stringify(${F}.queryRuntimeData?.().mode)`);
  console.log('Mode: ' + mode);

  // 2. Fix: change back to WORK
  console.log('\n--- Fix: changeWorkMode(WORK) ---');
  const fix = await evalJS(`(async () => { try { const r = await ${F}.changeWorkMode('WORK'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('Result: ' + fix);

  // 3. Test snapshot()
  console.log('\n--- snapshot() test ---');
  const snap = await evalJS(`(async () => { try { const s = ${F}.snapshot(); return 'OK: careerLevel=' + s.careerLevel + ' salary=' + s.salary + ' cultivationExp=' + s.cultivationExp + ' mind=' + s.mind; } catch(e) { return 'THREW: ' + e.message; } })()`);
  console.log(snap);

  // 4. Click HOME tab and check
  console.log('\n--- HOME tab after fix ---');
  await evalJS(`document.querySelector('[data-nav="HOME"]')?.click()`);
  await new Promise(r => setTimeout(r, 2000));
  const homeText = await evalJS(`(() => {
    const body = document.querySelector('#UiBody');
    if (!body) return 'NO_BODY';
    return body.textContent.trim().slice(0, 800);
  })()`);
  console.log(homeText);

  // 5. Click CULTIVATION tab
  console.log('\n--- CULTIVATION tab after fix ---');
  await evalJS(`document.querySelector('[data-nav="CULTIVATION"]')?.click()`);
  await new Promise(r => setTimeout(r, 2000));
  const cultText = await evalJS(`(() => { const body = document.querySelector('#UiBody'); return body ? body.textContent.trim().slice(0, 500) : 'NO_BODY'; })()`);
  console.log(cultText);

  // 6. Click PROMOTION tab
  console.log('\n--- PROMOTION tab after fix ---');
  await evalJS(`document.querySelector('[data-nav="PROMOTION"]')?.click()`);
  await new Promise(r => setTimeout(r, 2000));
  const promoText = await evalJS(`(() => { const body = document.querySelector('#UiBody'); return body ? body.textContent.trim().slice(0, 500) : 'NO_BODY'; })()`);
  console.log(promoText);

  ws.close();
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });