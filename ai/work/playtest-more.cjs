'use strict';
// Playtest phase 6: test MORE sub-pages + task start + loading tab diagnosis
const http = require('http');
const fs = require('fs');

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

async function connectPage() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('127.0.0.1'));
  if (!page) throw new Error('No game page found');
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
    if (r.result?.exceptionDetails) return { __error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
    return r.result?.result?.value;
  }
  async function screenshot(name) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    if (r.result?.data) fs.writeFileSync(`f:\\github\\xiuxian\\ai\\work\\${name}.png`, Buffer.from(r.result?.data, 'base64'));
  }
  async function click(selector) {
    return evalJS(`(() => { const el = document.querySelector('${selector}'); if (!el) return 'NOT_FOUND'; el.click(); return 'CLICKED'; })()`);
  }
  async function getVisibleText() {
    return evalJS(`(() => {
      const body = document.querySelector('#UiBody') || document.body;
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => {
          const p = n.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          const st = getComputedStyle(p);
          if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return NodeFilter.FILTER_REJECT;
          const t = n.textContent.trim();
          if (!t) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const texts = [];
      while (walker.nextNode()) texts.push(walker.currentNode.textContent.trim());
      return texts.join('\\n').slice(0, 2000);
    })()`);
  }
  return { evalJS, screenshot, click, getVisibleText, close: () => ws.close() };
}

async function main() {
  const cdp = await connectPage();
  const F = 'window.__GAME_FACADE__';

  console.log('=== PHASE 6: MORE SUB-PAGES + DIAGNOSIS ===\n');

  // 1. Check console errors
  console.log('--- 1. CONSOLE ERRORS ---');
  const errors = await cdp.evalJS(`(() => {
    const errs = window.__playtestErrors || [];
    return JSON.stringify(errs.slice(-20));
  })()`);
  console.log('Stored errors: ' + errors);

  // Install error listener and check loading tabs
  await cdp.evalJS(`(() => {
    window.__playtestErrors = window.__playtestErrors || [];
    if (!window.__errHooked) {
      window.addEventListener('error', (e) => window.__playtestErrors.push(e.message));
      window.addEventListener('unhandledrejection', (e) => window.__playtestErrors.push('REJECT: ' + (e.reason?.message || e.reason)));
      window.__errHooked = true;
    }
    return 'hooked';
  })()`);

  // 2. Re-check HOME tab loading
  console.log('\n--- 2. HOME TAB RE-CHECK ---');
  await cdp.click('[data-nav="HOME"]');
  await new Promise(r => setTimeout(r, 3000));
  const homeText = await cdp.getVisibleText();
  console.log('HOME text: ' + homeText.slice(0, 500));

  // 3. Re-check CULTIVATION tab
  console.log('\n--- 3. CULTIVATION TAB RE-CHECK ---');
  await cdp.click('[data-nav="CULTIVATION"]');
  await new Promise(r => setTimeout(r, 3000));
  const cultText = await cdp.getVisibleText();
  console.log('CULTIVATION text: ' + cultText.slice(0, 500));

  // 4. Re-check PROMOTION tab
  console.log('\n--- 4. PROMOTION TAB RE-CHECK ---');
  await cdp.click('[data-nav="PROMOTION"]');
  await new Promise(r => setTimeout(r, 3000));
  const promoText = await cdp.getVisibleText();
  console.log('PROMOTION text: ' + promoText.slice(0, 500));

  // 5. Navigate MORE sub-pages
  console.log('\n--- 5. MORE SUB-PAGES ---');
  const subPages = ['craft', 'sect', 'friends', 'achievements', 'profession', 'career', 'settlement', 'codex', 'npc', 'equipment', 'techniques', 'leaderboard'];
  for (const page of subPages) {
    await cdp.click('[data-nav="MORE"]');
    await new Promise(r => setTimeout(r, 500));
    await cdp.click(`[data-page="${page}"]`);
    await new Promise(r => setTimeout(r, 1500));
    const text = await cdp.getVisibleText();
    console.log(`\n[${page}] ${text.slice(0, 400)}`);
  }

  // 6. Try starting a task from TASKS page
  console.log('\n\n--- 6. START TASK ---');
  await cdp.click('[data-nav="TASKS"]');
  await new Promise(r => setTimeout(r, 1000));
  const startResult = await cdp.click('[data-action="start"]');
  console.log('Click start: ' + startResult);
  await new Promise(r => setTimeout(r, 2000));
  const afterStart = await cdp.getVisibleText();
  console.log('After start: ' + afterStart.slice(0, 500));

  // 7. Check errors after all navigation
  console.log('\n--- 7. ERRORS COLLECTED ---');
  const allErrors = await cdp.evalJS(`JSON.stringify(window.__playtestErrors || [])`);
  console.log(allErrors);

  cdp.close();
  console.log('\n=== DONE ===');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });