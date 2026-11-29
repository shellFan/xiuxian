// Verify fresh save: connect CDP, check snapshot for new player state
const http = require('http');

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
  if (!page) { console.log('NO_PAGE'); return; }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id).resolve(msg);
      pending.delete(msg.id);
    }
  };

  await new Promise(r => ws.onopen = r);

  // Wait for game to load
  await new Promise(r => setTimeout(r, 3000));

  // Check facade exists
  const check = await send('Runtime.evaluate', {
    expression: `(function(){
      const f = window.__GAME_FACADE__;
      if (!f) return 'NO_FACADE';
      try {
        const s = f.snapshot();
        return JSON.stringify({
          day: s.dayIndex,
          dayName: s.dayName,
          salary: s.salary,
          cultivation: s.cultivation,
          level: s.level,
          rank: s.rank,
          workMode: s.workMode,
          mind: s.mind,
          maxMind: s.maxMind,
          fatigue: s.fatigue,
          tasks: s.tasks ? s.tasks.length : 'n/a',
          completedTasks: s.tasks ? s.tasks.filter(t => t.completed).length : 'n/a',
          claimedTasks: s.tasks ? s.tasks.filter(t => t.claimed).length : 'n/a'
        });
      } catch(e) {
        return 'SNAPSHOT_ERROR: ' + e.message;
      }
    })()`,
    returnByValue: true
  });

  console.log('NEW_SAVE_STATE:', check.result?.result?.value || check.result?.exceptionDetails?.text || 'UNKNOWN');

  // Check save file exists now
  const saveCheck = await send('Runtime.evaluate', {
    expression: `typeof localStorage !== 'undefined' ? 'HAS_LOCAL_STORAGE' : 'NO_LOCAL_STORAGE'`,
    returnByValue: true
  });
  console.log('STORAGE:', saveCheck.result?.result?.value);

  ws.close();
}

main().catch(e => console.log('ERROR:', e.message));