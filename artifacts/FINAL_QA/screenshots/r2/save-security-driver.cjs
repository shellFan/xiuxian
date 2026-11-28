// QA-R2 independent save security driver — exercises REAL compiled game code.
// Not a replacement for unit tests; adversarial vectors beyond the shipped suites.
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Compiled = path.join(__dirname, '..', '..', 'tests', '.compiled');

const { GameFacade } = require(path.join(Compiled, 'assets/scripts/facade/game-facade.js'));
const { FakeClock } = require(path.join(Compiled, 'assets/scripts/core/clock.js'));
const { MemoryStorageAdapter } = require(path.join(Compiled, 'assets/scripts/services/storage-adapter.js'));
const { FixedRandomProvider } = require(path.join(Compiled, 'assets/scripts/core/random-provider.js'));
const { SaveLoadError } = require(path.join(Compiled, 'assets/scripts/services/save-service.js'));

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${id}] ${name}${detail ? ' — ' + detail : ''}`);
}
function makeFacade(storage, clock) {
  return new GameFacade({
    storage,
    clock,
    randomProvider: new FixedRandomProvider(0.01),
    debugProtection: { isProduction: false },
  });
}

// ── T1 roundtrip + 200 consecutive saves ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.recruit(); f.recruit(); f.changeWorkMode('WORK'); f.start(); f.tick(720); f.gameLoop.stop();
  const exp = {
    salary: f.context.player.salary,
    cult: f.context.player.cultivationExp,
    workers: f.context.player.workers.length,
    level: f.context.player.careerLevel,
  };
  for (let i = 0; i < 200; i++) {
    f.save();
    const f2 = makeFacade(storage, clock);
    assert.strictEqual(f2.context.player.salary, exp.salary, `cycle ${i} salary`);
    assert.strictEqual(f2.context.player.cultivationExp, exp.cult, `cycle ${i} cult`);
    assert.strictEqual(f2.context.player.workers.length, exp.workers, `cycle ${i} workers`);
    assert.strictEqual(f2.context.player.careerLevel, exp.level, `cycle ${i} level`);
  }
  record('T1', '200 连续保存/读取零漂移', true, `salary=${exp.salary} cult=${exp.cult} workers=${exp.workers}`);
} catch (e) { record('T1', '200 连续保存/读取零漂移', false, e.message); }

// ── T2 production path: corrupted `game-save` → fail-closed SaveLoadError ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(360); f.gameLoop.stop();
  const salaryBefore = f.context.player.salary;
  f.save();
  storage.setItem('game-save', '{CORRUPTED!!!not json');
  let threw = null;
  try { makeFacade(storage, clock); } catch (e) { threw = e; }
  assert.ok(threw instanceof SaveLoadError, 'threw SaveLoadError, got ' + (threw && threw.constructor.name));
  record('T2', '生产档损坏→fail-closed 抛 SaveLoadError（不静默回新档）', true, threw.message.slice(0, 90));
} catch (e) { record('T2', '生产档损坏→fail-closed 抛 SaveLoadError（不静默回新档）', false, e.message); }

// ── T3 fail-closed write protection: after failed load, markFailClosed blocks overwrites ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(360); f.gameLoop.stop(); f.save();
  storage.setItem('game-save', 'GARBAGE');
  let threw = null;
  try { makeFacade(storage, clock); } catch (e) { threw = e; }
  assert.ok(threw instanceof SaveLoadError, 'load must throw');
  // bootstrap contract: on SaveLoadError it calls storage.markFailClosed() → writes become no-op
  storage.markFailClosed();
  const before = storage.getItem('game-save');
  storage.setItem('game-save', '{"saveVersion":999,"hijacked":true}');
  const after = storage.getItem('game-save');
  assert.strictEqual(after, before, 'fail-closed storage refuses writes (corrupt data preserved)');
  record('T3', 'fail-closed 写保护（bootstrap markFailClosed 契约）', true, 'corrupt bytes preserved after save attempt');
} catch (e) { record('T3', 'fail-closed 写保护', false, e.message); }

// ── T3b desktop file layer: temp→validate→replace→backup + backup recovery ──
try {
  const storageCjs = require(path.join(__dirname, '..', '..', 'desktop', 'storage.cjs'));
  const os = require('node:os');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-r2-storage-'));
  storageCjs.initStorage(dataDir);
  storageCjs.saveGame({ saveVersion: 15, salary: 1234, careerLevel: 3 });
  const primary = storageCjs.loadGame();
  assert.strictEqual(typeof primary === 'object' ? primary.salary : JSON.parse(primary).salary, 1234, 'primary roundtrip');
  // backup file created after second save
  storageCjs.saveGame({ saveVersion: 15, salary: 2222, careerLevel: 4 });
  const backupRaw = fs.readFileSync(path.join(dataDir, 'xiuxian-save', 'save.backup.json'), 'utf8');
  assert.strictEqual(JSON.parse(backupRaw).salary, 1234, 'backup holds previous save');
  // corrupt primary → load recovers from backup
  fs.writeFileSync(path.join(dataDir, 'xiuxian-save', 'save.json'), '{broken json');
  const recovered = storageCjs.loadGame();
  assert.strictEqual(typeof recovered === 'object' ? recovered.salary : JSON.parse(recovered).salary, 1234, 'recovered from backup (last-known-good)');
  // both broken → LOAD_FAILED
  fs.writeFileSync(path.join(dataDir, 'xiuxian-save', 'save.json'), 'X');
  fs.writeFileSync(path.join(dataDir, 'xiuxian-save', 'save.backup.json'), 'Y');
  let threw = null;
  try { storageCjs.loadGame(); } catch (e) { threw = e; }
  assert.ok(threw && /LOAD_FAILED|corrupt/i.test(String(threw.message || threw)), 'both-broken throws LOAD_FAILED, got ' + threw);
  record('T3b', '桌面文件层 原子写+备份恢复+双损坏抛错', true, 'dir=' + path.basename(dataDir));
} catch (e) { record('T3b', '桌面文件层 原子写+备份恢复+双损坏抛错', false, e.message); }

// ── T4 fresh player: no keys at all → default save, no error ──
try {
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, new FakeClock(0));
  assert.strictEqual(f.context.player.careerLevel, 1);
  record('T4', '全新玩家无档→默认档', true);
} catch (e) { record('T4', '全新玩家无档→默认档', false, e.message); }

// ── T5 missing fields / v1 old save migration ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(300); f.gameLoop.stop(); f.save();
  const { DEFAULT_SAVE_KEY } = require(path.join(Compiled, 'assets/scripts/services/save-service-v2.js'));
  const parsed = JSON.parse(storage.getItem(DEFAULT_SAVE_KEY));
  // strip many fields to simulate an old/minimal save
  for (const k of ['cardDeckPresetExcludes', 'activeDeckPreset', 'aiSummary', 'ownedEquipment', 'workers', 'achievements']) delete parsed[k];
  storage.setItem(DEFAULT_SAVE_KEY, JSON.stringify(parsed));
  const f2 = makeFacade(storage, clock);
  assert.ok(Array.isArray(f2.context.player.workers), 'workers reconstructed');
  record('T5', '缺失字段→迁移白名单补全', true, `careerLevel=${f2.context.player.careerLevel}`);
} catch (e) { record('T5', '缺失字段→迁移白名单补全', false, e.message); }

// ── T6 illegal field types sanitized ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(300); f.gameLoop.stop(); f.save();
  const { DEFAULT_SAVE_KEY } = require(path.join(Compiled, 'assets/scripts/services/save-service-v2.js'));
  const parsed = JSON.parse(storage.getItem(DEFAULT_SAVE_KEY));
  parsed.salary = 'not-a-number';
  parsed.cultivationExp = -99999;
  parsed.spiritStones = Number.MAX_SAFE_INTEGER + 1; // overflow float
  parsed.careerLevel = 1e9;
  storage.setItem(DEFAULT_SAVE_KEY, JSON.stringify(parsed));
  const f2 = makeFacade(storage, clock);
  const p = f2.context.player;
  assert.ok(Number.isFinite(p.salary), 'salary finite');
  assert.ok(p.salary >= 0, 'salary >= 0');
  assert.ok(Number.isFinite(p.cultivationExp) && p.cultivationExp >= 0, 'cultivation >= 0 finite');
  assert.ok(p.careerLevel >= 1 && p.careerLevel <= 20, 'careerLevel clamped to [1,20], got ' + p.careerLevel);
  record('T6', '非法字段→清洗钳制', true, `salary=${p.salary} cult=${p.cultivationExp} level=${p.careerLevel}`);
} catch (e) { record('T6', '非法字段→清洗钳制', false, e.message); }

// ── T7 prototype pollution attempt ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(120); f.gameLoop.stop(); f.save();
  const { DEFAULT_SAVE_KEY } = require(path.join(Compiled, 'assets/scripts/services/save-service-v2.js'));
  const raw = storage.getItem(DEFAULT_SAVE_KEY);
  const parsed = JSON.parse(raw);
  parsed.__proto__ = { isAdmin: true, careerLevel: 99 };
  parsed.constructor = { prototype: { polluted: true } };
  parsed.nested = { '__proto__': { x: 1 } };
  storage.setItem(DEFAULT_SAVE_KEY, JSON.stringify(parsed));
  const f2 = makeFacade(storage, clock);
  assert.strictEqual(({}).isAdmin, undefined, 'Object.prototype not polluted');
  assert.strictEqual(f2.context.player.careerLevel !== 99, true, 'careerLevel not hijacked via proto');
  record('T7', '__proto__ 注入→无原型污染', true, `careerLevel=${f2.context.player.careerLevel}`);
} catch (e) { record('T7', '__proto__ 注入→无原型污染', false, e.message); }

// ── T8 huge payload save/load ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(120); f.gameLoop.stop(); f.save();
  const { DEFAULT_SAVE_KEY } = require(path.join(Compiled, 'assets/scripts/services/save-service-v2.js'));
  const parsed = JSON.parse(storage.getItem(DEFAULT_SAVE_KEY));
  parsed.ownedEquipment = [];
  for (let i = 0; i < 10000; i++) parsed.ownedEquipment.push({ id: 'eq_' + i, defId: 'sword_' + (i % 30), level: i % 15 });
  parsed.codexSeen = [];
  for (let i = 0; i < 20000; i++) parsed.codexSeen.push('entry_' + i);
  storage.setItem(DEFAULT_SAVE_KEY, JSON.stringify(parsed));
  const t0 = Date.now();
  const f2 = makeFacade(storage, clock);
  const ms = Date.now() - t0;
  assert.ok(Array.isArray(f2.context.player.ownedEquipment), 'equipment array loaded');
  record('T8', '大存档(1万装备+2万图鉴)', true, `load ${ms}ms`);
} catch (e) { record('T8', '大存档(1万装备+2万图鉴)', false, e.message); }

// ── T9 offline settlement duplicate protection (lastIdleSettlementId) ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(600); f.gameLoop.stop();
  const sid = 'qa-settle-0001';
  const r1 = f.claimOfflineReward(sid);
  const salary1 = f.context.player.salary;
  const r2 = f.claimOfflineReward(sid);
  const salary2 = f.context.player.salary;
  assert.strictEqual(r2.duplicate || salary2 === salary1, true, `second claim must be no-op (dup=${r2.duplicate})`);
  record('T9', '离线结算 lastIdleSettlementId 防重', true, `dup=${r2.duplicate === true}`);
} catch (e) { record('T9', '离线结算 lastIdleSettlementId 防重', false, e.message); }

// ── T10 negative resource injection ──
try {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const f = makeFacade(storage, clock);
  f.start(); f.tick(120); f.gameLoop.stop(); f.save();
  const { DEFAULT_SAVE_KEY } = require(path.join(Compiled, 'assets/scripts/services/save-service-v2.js'));
  const parsed = JSON.parse(storage.getItem(DEFAULT_SAVE_KEY));
  parsed.spiritStones = -500;
  parsed.salary = -1234.5;
  storage.setItem(DEFAULT_SAVE_KEY, JSON.stringify(parsed));
  const f2 = makeFacade(storage, clock);
  const p = f2.context.player;
  assert.ok(p.spiritStones >= 0, `spiritStones >= 0, got ${p.spiritStones}`);
  assert.ok(p.salary >= 0, `salary >= 0, got ${p.salary}`);
  record('T10', '负数资源注入→钳制', true, `stones=${p.spiritStones} salary=${p.salary}`);
} catch (e) { record('T10', '负数资源注入→钳制', false, e.message); }

const pass = results.filter(r => r.pass).length;
console.log(`\nQA-R2 SAVE SECURITY DRIVER: ${pass}/${results.length} PASS`);
process.exit(pass === results.length ? 0 : 1);
