// Quick UI check: verify HOME tab renders correctly with new save + screenshot
const http = require('http');
const fs = require('fs');

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve(JSON.parse(d)));
    }).on('error', reject);
  });
}

async function main() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();

  function send(method, params = {}) {
    return new Promise((resolve) => {
      const msgId = ++id;
      pending.set(msgId, resolve);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };

  await new Promise(r => ws.onopen = r);
  await new Promise(r => setTimeout(r, 2000));

  // Get HOME tab visible text
  const uiCheck = await send('Runtime.evaluate', {
    expression: `(function(){
      const body = document.querySelector('#UiBody');
      if (!body) return 'NO_UI_BODY';
      const texts = [];
      body.querySelectorAll('div,span,p,button').forEach(el => {
        const t = el.textContent?.trim();
        if (t && t.length > 1 && t.length < 60 && !el.children.length) texts.push(t);
      });
      return texts.slice(0, 30).join(' | ');
    })()`,
    returnByValue: true
  });
  console.log('UI_TEXT:', uiCheck.result?.result?.value);

  // Full snapshot for verification
  const snap = await send('Runtime.evaluate', {
    expression: `(function(){
      const f = window.__GAME_FACADE__;
      if (!f) return 'NO_FACADE';
      const s = f.snapshot();
      return JSON.stringify(Object.keys(s).slice(0, 40));
    })()`,
    returnByValue: true
  });
  console.log('SNAPSHOT_KEYS:', snap.result?.result?.value);

  // Screenshot
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('ai/work/playtest-new-save.png', Buffer.from(shot.result.data, 'base64'));
  console.log('SCREENSHOT: saved');

  ws.close();
}

main().catch(e => console.log('ERROR:', e.message));