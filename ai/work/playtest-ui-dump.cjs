'use strict';
// Playtest phase 4: dump full UI overlay HTML + all visible text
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
  return { evalJS, close: () => ws.close() };
}

async function main() {
  const cdp = await connectPage();

  // 1. Get full visible text of the page
  console.log('=== VISIBLE TEXT ===');
  const visibleText = await cdp.evalJS(`(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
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
  console.log(visibleText);

  // 2. Get all clickable elements (buttons + data-action)
  console.log('\n=== CLICKABLE ELEMENTS ===');
  const clickables = await cdp.evalJS(`(() => {
    const els = document.querySelectorAll('button, [data-action], [data-nav], [onclick], .ux-btn, .ux-tab');
    const result = [];
    els.forEach(el => {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return;
      result.push({
        tag: el.tagName,
        text: el.textContent.trim().slice(0, 60),
        action: el.dataset?.action || '',
        nav: el.dataset?.nav || '',
        cls: el.className.slice(0, 80)
      });
    });
    return JSON.stringify(result, null, 1);
  })()`);
  console.log(clickables);

  // 3. Get Cocos canvas info
  console.log('\n=== COCOS CANVAS ===');
  const canvas = await cdp.evalJS(`(() => {
    const c = document.querySelector('canvas');
    if (!c) return 'NO CANVAS';
    return JSON.stringify({ w: c.width, h: c.height, style: c.style.cssText.slice(0, 200) });
  })()`);
  console.log(canvas);

  // 4. Get toast/popup content
  console.log('\n=== TOAST/POPUP ===');
  const toast = await cdp.evalJS(`(() => {
    const t = document.querySelector('#ToastBox, .toast, .ux-toast, #PopupLayer');
    if (!t) return 'NO TOAST';
    return t.innerHTML.slice(0, 1000);
  })()`);
  console.log(toast);

  // 5. Check if there's a game log / message feed
  console.log('\n=== MESSAGE FEED ===');
  const feed = await cdp.evalJS(`(() => {
    const f = document.querySelector('#MessageFeed, .ux-feed, .ux-messages, #GameLog');
    if (!f) return 'NO FEED';
    return f.innerHTML.slice(0, 1000);
  })()`);
  console.log(feed);

  cdp.close();
  console.log('\n=== DONE ===');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });