'use strict';
// Playtest script: connect to Electron CDP via native WebSocket (Node 22+)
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
  if (!page) throw new Error('No page target found');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  function send(method, params = {}) {
    const id = ++msgId;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evalJS(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return { error: JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text) };
    return r.result?.result?.value;
  }
  async function screenshot() {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    return r.result?.data;
  }
  return { evalJS, screenshot, close: () => ws.close() };
}

async function main() {
  const cdp = await connectPage();
  console.log('=== Connected to game ===\n');

  const sections = [
    ['1. GAME SNAPSHOT', `window.__GAME_FACADE__?.queryRuntimeData?.()`],
    ['2. CHARACTER PROFILE', `window.__GAME_FACADE__?.queryCharacterProfile?.()`],
    ['3. CAREER', `window.__GAME_FACADE__?.queryCareer?.()`],
    ['4. PROFESSION', `{ id: window.__GAME_FACADE__?.queryProfession?.(), level: window.__GAME_FACADE__?.queryProfessionLevel?.(), selected: window.__GAME_FACADE__?.isProfessionSelected?.() }`],
    ['5. GAME DAY', `window.__GAME_FACADE__?.queryGameDay?.()`],
    ['6. WORK TODAY', `window.__GAME_FACADE__?.queryWorkToday?.()`],
    ['7. GOALS', `{ now: window.__GAME_FACADE__?.queryNowGoal?.(), all: window.__GAME_FACADE__?.queryGoals?.() }`],
    ['8. CONVERSATIONS', `window.__GAME_FACADE__?.queryConversations?.()`],
    ['9. DAILY PLAN', `window.__GAME_FACADE__?.queryPlanVsReality?.()`],
    ['10. TIME UNTIL OFF WORK', `window.__GAME_FACADE__?.queryTimeUntilOffWork?.()`],
    ['11. CHARACTER CREATION', `window.__GAME_FACADE__?.queryCharacterCreation?.()`],
    ['12. ONBOARDING', `window.__GAME_FACADE__?.queryCharacterOnboarding?.()`],
  ];

  for (const [label, expr] of sections) {
    console.log(`--- ${label} ---`);
    const r = await cdp.evalJS(`JSON.stringify(${expr} ?? 'N/A')`);
    try { console.log(JSON.stringify(JSON.parse(r), null, 2)); } catch { console.log(r); }
    console.log('');
  }

  // UI overlay state
  console.log('--- 13. UI OVERLAY ---');
  const ui = await cdp.evalJS(`JSON.stringify({
    overlayVisible: !!document.querySelector('#UiOverlay'),
    overlayHTML: document.querySelector('#UiOverlay')?.innerHTML?.slice(0, 3000) || 'EMPTY',
    overlayChildren: Array.from(document.querySelector('#UiOverlay')?.children || []).map(e => ({ tag: e.tagName, id: e.id, cls: e.className, text: (e.textContent||'').trim().slice(0,100), visible: getComputedStyle(e).display !== 'none' })),
    canvasCount: document.querySelectorAll('canvas').length,
    bodyChildren: Array.from(document.body.children).map(e => e.tagName + (e.id ? '#'+e.id : ''))
  })`);
  try { console.log(JSON.stringify(JSON.parse(ui), null, 2)); } catch { console.log(ui); }

  // Facade API list - check prototype
  console.log('\n--- 14. FACADE API ---');
  const apiList = await cdp.evalJS(`JSON.stringify([
    ...Object.keys(window.__GAME_FACADE__ || {}),
    ...Object.getOwnPropertyNames(Object.getPrototypeOf(window.__GAME_FACADE__ || {}))
  ].filter(k => typeof window.__GAME_FACADE__?.[k] === 'function').sort())`);
  try { console.log(JSON.parse(apiList).join(', ')); } catch { console.log(apiList); }

  // Screenshot
  console.log('\n--- 15. SCREENSHOT ---');
  const shot = await cdp.screenshot();
  if (shot) {
    fs.writeFileSync('f:\\github\\xiuxian\\ai\\work\\playtest-01-initial.png', Buffer.from(shot, 'base64'));
    console.log('Saved playtest-01-initial.png');
  }

  cdp.close();
  console.log('\n=== Done ===');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });