'use strict';
// Playtest phase 3: execute core loop actions (claim tasks, cultivate, shop, craft, life)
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
    if (r.result?.data) {
      fs.writeFileSync(`f:\\github\\xiuxian\\ai\\work\\${name}.png`, Buffer.from(r.result?.data, 'base64'));
      console.log(`  [shot] ${name}`);
    }
  }
  return { evalJS, screenshot, close: () => ws.close() };
}

async function main() {
  const cdp = await connectPage();
  const F = 'window.__GAME_FACADE__';
  const results = {};

  console.log('=== PLAYTEST PHASE 3: CORE LOOP ACTIONS ===\n');

  // 1. Claim all 3 completed tasks
  console.log('--- 1. CLAIM TASKS ---');
  for (const tid of ['task_paid_fish', 'task_fix_bug', 'task_daily_report']) {
    const r = await cdp.evalJS(`(async () => { try { const r = await ${F}.claimTask('${tid}'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
    console.log(`claimTask(${tid}): ${typeof r === 'string' ? r.slice(0, 300) : r}`);
    results['claim_' + tid] = r;
    await new Promise(r2 => setTimeout(r2, 800));
  }

  // 2. Check salary after claiming
  const snapAfter = await cdp.evalJS(`JSON.stringify({ salary: ${F}.queryRuntimeData?.().salaryBalance, cult: ${F}.queryRuntimeData?.().life?.cultivation, mind: ${F}.queryRuntimeData?.().life?.mind })`);
  console.log('\nAfter claims: ' + snapAfter);

  // 3. Try cultivating (click cultivate)
  console.log('\n--- 2. CULTIVATE ---');
  const cultResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.cultivate?.(); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('cultivate(): ' + (typeof cultResult === 'string' ? cultResult.slice(0, 400) : cultResult));
  await cdp.screenshot('playtest-04-cultivate');

  // 4. Try buying from shop
  console.log('\n--- 3. SHOP BUY ---');
  const buyResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.v2BuyShopItem?.('mat_stone_fragment'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('v2BuyShopItem(mat_stone_fragment): ' + (typeof buyResult === 'string' ? buyResult.slice(0, 400) : buyResult));

  // 5. Try crafting
  console.log('\n--- 4. CRAFT ---');
  const craftResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.craft?.('pill_juqi'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('craft(pill_juqi): ' + (typeof craftResult === 'string' ? craftResult.slice(0, 400) : craftResult));

  // 6. Try life activity (coffee) - should be affordable now
  console.log('\n--- 5. LIFE ACTIVITY ---');
  const lifeResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.consumeHomeLife?.('COFFEE'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('consumeHomeLife(COFFEE): ' + (typeof lifeResult === 'string' ? lifeResult.slice(0, 400) : lifeResult));

  // 7. Try work mode change
  console.log('\n--- 6. WORK MODE ---');
  const modeResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.changeWorkMode?.('FOCUS'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('changeWorkMode(FOCUS): ' + (typeof modeResult === 'string' ? modeResult.slice(0, 400) : modeResult));

  // 8. Try starting a new task
  console.log('\n--- 7. START NEW TASK ---');
  const availableTasks = await cdp.evalJS(`JSON.stringify(${F}.queryAvailableTasks?.())`);
  console.log('Available tasks: ' + (typeof availableTasks === 'string' ? availableTasks.slice(0, 600) : availableTasks));

  // 9. Check KPI after actions
  console.log('\n--- 8. KPI AFTER ---');
  const kpiAfter = await cdp.evalJS(`JSON.stringify(${F}.queryKpi?.())`);
  console.log('KPI: ' + kpiAfter);

  // 10. Check home goals after
  console.log('\n--- 9. HOME GOALS AFTER ---');
  const homeGoalsAfter = await cdp.evalJS(`JSON.stringify(${F}.queryHomeGoals?.())`);
  console.log('Home goals: ' + (typeof homeGoalsAfter === 'string' ? homeGoalsAfter.slice(0, 600) : homeGoalsAfter));

  // 11. Try equip equipment
  console.log('\n--- 10. EQUIP ---');
  const equipResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.equipEquipment?.('eq_exec_plan'); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('equipEquipment(eq_exec_plan): ' + (typeof equipResult === 'string' ? equipResult.slice(0, 300) : equipResult));

  // 12. Try promotion check
  console.log('\n--- 11. PROMOTION CHECK ---');
  const promoAfter = await cdp.evalJS(`JSON.stringify(${F}.queryPromotionCheck?.())`);
  console.log('Promotion: ' + promoAfter);

  // 13. Try settle day (advance to next day)
  console.log('\n--- 12. SETTLE DAY ---');
  const settleResult = await cdp.evalJS(`(async () => { try { const r = await ${F}.settleDay?.(); return JSON.stringify(r); } catch(e) { return 'ERR: ' + e.message; } })()`);
  console.log('settleDay(): ' + (typeof settleResult === 'string' ? settleResult.slice(0, 600) : settleResult));
  await cdp.screenshot('playtest-05-settleday');

  // 14. Check state after settle
  console.log('\n--- 13. STATE AFTER SETTLE ---');
  const stateAfter = await cdp.evalJS(`JSON.stringify({ day: ${F}.queryRuntimeData?.().clock?.dayIndex, time: ${F}.queryRuntimeData?.().clock?.text, salary: ${F}.queryRuntimeData?.().salaryBalance, mode: ${F}.queryRuntimeData?.().mode })`);
  console.log('State after: ' + stateAfter);

  // 15. Check UI overlay state
  console.log('\n--- 14. UI OVERLAY ---');
  const uiState = await cdp.evalJS(`(() => { const o = document.querySelector('#UiOverlay'); if (!o) return 'NO_OVERLAY'; const screens = o.querySelectorAll('.ux-screen'); const visible = []; screens.forEach(s => { const st = getComputedStyle(s); if (st.display !== 'none' && st.visibility !== 'hidden') visible.push(s.className); }); return JSON.stringify({ total: screens.length, visible, overlayHTML: o.innerHTML.slice(0, 500) }); })()`);
  console.log('UI state: ' + uiState);

  await cdp.screenshot('playtest-06-final');
  cdp.close();
  console.log('\n=== PHASE 3 DONE ===');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });