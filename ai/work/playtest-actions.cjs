'use strict';
// Playtest phase 2: simulate gameplay actions and record results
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
      console.log(`  [screenshot] ${name}.png`);
    }
  }
  async function click(selector) {
    return evalJS(`(() => { const el = document.querySelector('${selector}'); if (!el) return 'NOT_FOUND'; el.click(); return 'CLICKED'; })()`);
  }
  return { evalJS, screenshot, click, close: () => ws.close() };
}

async function main() {
  const cdp = await connectPage();
  const F = 'window.__GAME_FACADE__';
  const log = (s) => console.log(s);

  log('=== PLAYTEST PHASE 2: ACTIONS ===\n');

  // A. Check battle/loot state
  log('--- A. BATTLE STATE ---');
  const battle = await cdp.evalJS(`JSON.stringify(${F}.queryBattle?.())`);
  log(JSON.stringify(battle, null, 2));

  const finishedBattle = await cdp.evalJS(`JSON.stringify(${F}.queryFinishedBattle?.())`);
  log('Finished battle: ' + finishedBattle);

  // B. Check promotion state
  log('\n--- B. PROMOTION ---');
  const promo = await cdp.evalJS(`JSON.stringify(${F}.queryPromotionCheck?.())`);
  log(JSON.stringify(promo, null, 2));

  // C. Try work mode toggle
  log('\n--- C. WORK MODE ---');
  const modeBefore = await cdp.evalJS(`JSON.stringify(${F}.queryRuntimeData?.().mode)`);
  log('Current mode: ' + modeBefore);
  const cooldown = await cdp.evalJS(`JSON.stringify(${F}.queryWorkModeCooldown?.())`);
  log('Cooldown: ' + cooldown);

  // D. Check tasks
  log('\n--- D. TASKS ---');
  const activeTasks = await cdp.evalJS(`JSON.stringify(${F}.queryActiveTasks?.())`);
  log(JSON.stringify(activeTasks, null, 2));

  const assignedTasks = await cdp.evalJS(`JSON.stringify(${F}.queryAssignedTasks?.())`);
  log('Assigned: ' + assignedTasks?.slice(0, 500));

  // E. Check craft/inventory
  log('\n--- E. CRAFT ---');
  const materials = await cdp.evalJS(`JSON.stringify(${F}.queryAllMaterials?.())`);
  log('Materials: ' + (typeof materials === 'string' ? materials.slice(0, 800) : materials));
  const recipes = await cdp.evalJS(`JSON.stringify(${F}.queryAllCraftRecipes?.())`);
  log('Recipes: ' + (typeof recipes === 'string' ? recipes.slice(0, 800) : recipes));

  // F. Check home system (V59f)
  log('\n--- F. HOME (V59f) ---');
  const homeSnap = await cdp.evalJS(`JSON.stringify(${F}.queryHomeSnapshot?.())`);
  log('Home snapshot: ' + (typeof homeSnap === 'string' ? homeSnap.slice(0, 1000) : homeSnap));
  const homeGoals = await cdp.evalJS(`JSON.stringify(${F}.queryHomeGoals?.())`);
  log('Home goals: ' + (typeof homeGoals === 'string' ? homeGoals.slice(0, 800) : homeGoals));
  const homeLife = await cdp.evalJS(`JSON.stringify(${F}.queryHomeLifeOptions?.())`);
  log('Home life options: ' + (typeof homeLife === 'string' ? homeLife.slice(0, 800) : homeLife));
  const homeNext = await cdp.evalJS(`JSON.stringify(${F}.queryHomeNextAction?.())`);
  log('Home next action: ' + homeNext);
  const homeWork = await cdp.evalJS(`JSON.stringify(${F}.queryHomeTodayWork?.())`);
  log('Home today work: ' + homeWork);

  // G. Check fatigue
  log('\n--- G. FATIGUE ---');
  const fatigue = await cdp.evalJS(`JSON.stringify(${F}.queryFatigue?.())`);
  log(JSON.stringify(fatigue, null, 2));

  // H. Check cultivation
  log('\n--- H. CULTIVATION ---');
  const cultCooldown = await cdp.evalJS(`JSON.stringify(${F}.queryCultivationCooldown?.())`);
  log('Cultivation cooldown: ' + cultCooldown);

  // I. Check KPI
  log('\n--- I. KPI ---');
  const kpi = await cdp.evalJS(`JSON.stringify(${F}.queryKpi?.())`);
  log('KPI: ' + (typeof kpi === 'string' ? kpi.slice(0, 500) : kpi));

  // J. Check equipment
  log('\n--- J. EQUIPMENT ---');
  const equipped = await cdp.evalJS(`JSON.stringify(${F}.queryEquippedEquipment?.())`);
  log('Equipped: ' + equipped);
  const owned = await cdp.evalJS(`JSON.stringify(${F}.queryOwnedEquipment?.())`);
  log('Owned: ' + (typeof owned === 'string' ? owned.slice(0, 500) : owned));

  // K. Check incident
  log('\n--- K. INCIDENT ---');
  const incident = await cdp.evalJS(`JSON.stringify(${F}.queryIncidentState?.())`);
  log('Incident: ' + (typeof incident === 'string' ? incident.slice(0, 500) : incident));
  const pendingDungeon = await cdp.evalJS(`JSON.stringify(${F}.queryPendingIncidentDungeon?.())`);
  log('Pending dungeon: ' + pendingDungeon);

  // L. Check board (合成?)
  log('\n--- L. BOARD ---');
  const board = await cdp.evalJS(`JSON.stringify(${F}.queryBoard?.())`);
  log('Board: ' + (typeof board === 'string' ? board.slice(0, 500) : board));

  // M. Check V2 shop
  log('\n--- M. V2 SHOP ---');
  const shop = await cdp.evalJS(`JSON.stringify(${F}.v2TodayShop?.())`);
  log('Shop: ' + (typeof shop === 'string' ? shop.slice(0, 500) : shop));

  // N. Check offline
  log('\n--- N. OFFLINE ---');
  const offline = await cdp.evalJS(`JSON.stringify(${F}.queryOfflinePreview?.())`);
  log('Offline preview: ' + offline);

  // O. Check mind/inner demon
  log('\n--- O. MIND ---');
  const mind = await cdp.evalJS(`JSON.stringify(${F}.queryMindEfficiency?.())`);
  log('Mind efficiency: ' + mind);
  const demon = await cdp.evalJS(`JSON.stringify(${F}.queryInnerDemon?.())`);
  log('Inner demon: ' + demon);

  // P. Check sect
  log('\n--- P. SECT ---');
  const sect = await cdp.evalJS(`JSON.stringify(${F}.querySect?.())`);
  log('Sect: ' + sect);

  // Q. Check talent
  log('\n--- Q. TALENT ---');
  const talent = await cdp.evalJS(`JSON.stringify(${F}.queryTalent?.())`);
  log('Talent: ' + (typeof talent === 'string' ? talent.slice(0, 500) : talent));

  // R. Check friends
  log('\n--- R. FRIENDS ---');
  const friends = await cdp.evalJS(`JSON.stringify(${F}.queryFriends?.())`);
  log('Friends: ' + (typeof friends === 'string' ? friends.slice(0, 500) : friends));

  // S. Check weekly
  log('\n--- S. WEEKLY ---');
  const weekly = await cdp.evalJS(`JSON.stringify(${F}.queryWeeklySettlement?.())`);
  log('Weekly: ' + weekly);
  const weekTheme = await cdp.evalJS(`JSON.stringify(${F}.queryWeekTheme?.())`);
  log('Week theme: ' + weekTheme);

  // T. Check burnout
  log('\n--- T. BURNOUT ---');
  const burnout = await cdp.evalJS(`JSON.stringify(${F}.queryBurnout?.())`);
  log('Burnout: ' + burnout);

  // U. Check tech debt
  log('\n--- U. TECH DEBT ---');
  const techDebt = await cdp.evalJS(`JSON.stringify(${F}.queryTechDebt?.())`);
  log('Tech debt: ' + techDebt);

  // V. Check evidence
  log('\n--- V. EVIDENCE ---');
  const evidence = await cdp.evalJS(`JSON.stringify(${F}.queryEvidence?.())`);
  log('Evidence: ' + (typeof evidence === 'string' ? evidence.slice(0, 500) : evidence));

  // W. Screenshot current UI
  log('\n--- W. SCREENSHOTS ---');
  await cdp.screenshot('playtest-02-actions');

  // X. Try clicking some UI elements
  log('\n--- X. UI INTERACTION TEST ---');
  const tabResults = {};
  for (const [name, sel] of [
    ['tasks-tab', '[data-nav="TASKS"]'],
    ['project-tab', '[data-nav="PROJECT"]'],
    ['craft-tab', '[data-nav="CRAFT"]'],
    ['messenger-btn', '[data-action="openMessenger"]'],
    ['pending-btn', '[data-action="openPending"]'],
  ]) {
    const r = await cdp.click(sel);
    tabResults[name] = r;
    await new Promise(r2 => setTimeout(r2, 500));
    await cdp.screenshot(`playtest-03-${name}`);
  }
  log('Tab clicks: ' + JSON.stringify(tabResults));

  cdp.close();
  log('\n=== PHASE 2 DONE ===');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });