'use strict';
// Playtest phase 5: navigate all tabs and dump each page's content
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
  async function clickNav(nav) {
    return evalJS(`(() => { const el = document.querySelector('[data-nav="${nav}"]'); if (!el) return 'NOT_FOUND'; el.click(); return 'CLICKED'; })()`);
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
      return texts.join('\\n');
    })()`);
  }
  async function getButtons() {
    return evalJS(`(() => {
      const els = document.querySelectorAll('#UiBody button, #UiBody [data-action]');
      const result = [];
      els.forEach(el => {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') return;
        result.push(el.textContent.trim().slice(0, 50) + (el.dataset?.action ? ' [action=' + el.dataset.action + ']' : ''));
      });
      return result.join(' | ');
    })()`);
  }
  return { evalJS, screenshot, clickNav, getVisibleText, getButtons, close: () => ws.close() };
}

async function main() {
  const cdp = await connectPage();

  console.log('=== TAB-BY-TAB UI DUMP ===\n');

  const tabs = ['HOME', 'TASKS', 'PROJECT', 'CULTIVATION', 'PROMOTION', 'MORE'];
  for (const tab of tabs) {
    console.log(`\n======== TAB: ${tab} ========`);
    const clickResult = await cdp.clickNav(tab);
    console.log('Click: ' + clickResult);
    await new Promise(r => setTimeout(r, 1000));
    const text = await cdp.getVisibleText();
    console.log('--- Text ---');
    console.log(text);
    const btns = await cdp.getButtons();
    console.log('--- Buttons ---');
    console.log(btns);
    await cdp.screenshot('playtest-tab-' + tab.toLowerCase());
  }

  // Also check the "更多" (MORE) sub-items
  console.log('\n======== MORE TAB SUB-ITEMS ========');
  await cdp.clickNav('MORE');
  await new Promise(r => setTimeout(r, 800));
  const moreItems = await cdp.evalJS(`(() => {
    const els = document.querySelectorAll('#UiBody .ux-more-item, #UiBody [data-page]');
    const result = [];
    els.forEach(el => result.push(el.textContent.trim().slice(0, 60) + ' [page=' + (el.dataset?.page || '') + ']'));
    return result.join('\\n');
  })()`);
  console.log(moreItems);

  cdp.close();
  console.log('\n=== DONE ===');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });