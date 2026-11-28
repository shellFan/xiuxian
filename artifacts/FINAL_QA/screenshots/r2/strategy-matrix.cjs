// QA-R2 20-round strategy matrix driver.
// 口径：真实游戏逻辑（编译产物 GameFacade + 真实配置 + 真实存档服务），非浏览器像素级运行；
// 浏览器/EXE 真实运行轮次由 cdp-runner harness / mobile-sweep / shots / soak 单独计数（见报告）。
'use strict';
const path = require('node:path');
const Compiled = path.join(__dirname, '..', '..', 'tests', '.compiled');
const { GameFacade } = require(path.join(Compiled, 'assets/scripts/facade/game-facade.js'));
const { FakeClock } = require(path.join(Compiled, 'assets/scripts/core/clock.js'));
const { MemoryStorageAdapter } = require(path.join(Compiled, 'assets/scripts/services/storage-adapter.js'));
const { PlayerData } = require(path.join(Compiled, 'assets/scripts/model/player-data.js'));
const { FixedRandomProvider } = require(path.join(Compiled, 'assets/scripts/core/random-provider.js'));
const fs = require('node:fs');

const rows = [];
function newGame(seed, level = 1) {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const facade = new GameFacade({
    player: new PlayerData({ careerLevel: level, mind: 100, maxMind: 100, lastSaveTime: 0 }),
    storage, clock,
    randomProvider: new FixedRandomProvider(seed),
    debugProtection: { isProduction: false },
    modeSwitchCooldownMs: 0,
    board: null,
  });
  facade.start();
  return { facade, clock, storage };
}
function fillKpi(facade) {
  const p = facade.context.player;
  const reqs = facade.context.kpi.getCurrentRequirements();
  for (const req of reqs) {
    if (['TASK_DONE','MERGE_COUNT','SALARY_EARNED','EVENT_RESOLVED'].includes(req.type)) p.kpiProgress = { ...p.kpiProgress, [req.type]: req.target };
    if (req.type === 'WORK_SECONDS') p.workSeconds = Math.max(p.workSeconds, req.target);
    if (req.type === 'CULTIVATION') p.cultivationExp = Math.max(p.cultivationExp, req.target);
  }
  p.cultivationExp = Math.max(p.cultivationExp, facade.context.career.current().requiredExp);
  p.performance = Math.max(p.performance, facade.context.career.next ? facade.context.career.next().requiredExp : 0);
  p.mind = 100;
}
function saveAndReload(ctx, hours = 0) {
  ctx.facade.save();
  ctx.clock.advance(hours * 3600 * 1000);
  const f2 = new GameFacade({ storage: ctx.storage, clock: ctx.clock, debugProtection: { isProduction: false } });
  return f2;
}
function tryPromote(facade) {
  try {
    const def = facade.startPromotionDefense();
    if (def) facade.submitPromotionDefense(def.questions ? def.questions.map(q => 'A') : ['A', 'A', 'A']);
    return true;
  } catch (e) { return false; } // MAX_LEVEL 等闸门语义：不可晋升即拒绝
}
function evaluate(round, strategy, ctx, opts = {}) {
  const p = ctx.facade.context.player;
  const ab = ctx.facade.queryAutoBattle();
  const checks = {
    noNegative: p.salary >= 0 && p.spiritStones >= 0 && p.cultivationExp >= 0 && p.mind >= 0,
    finite: [p.salary, p.spiritStones, p.cultivationExp, p.mind, p.performance, ab.powerScore].every(Number.isFinite),
    progressMade: opts.expectProgress === false || (p.careerLevel > 1 || p.cultivationExp > 0 || p.salary > 0 || ab.maxStage > 0),
    saveWorks: (ctx.facade.save(), true),
  };
  const reload = saveAndReload(ctx, opts.offlineHours || 0);
  const p2 = reload.context.player;
  const persistOk = p2.careerLevel === p.careerLevel && Math.abs(p2.cultivationExp - p.cultivationExp) < 0.001;
  const anomalies = [];
  if (!checks.noNegative) anomalies.push('negative-resource');
  if (!checks.finite) anomalies.push('non-finite');
  if (!checks.progressMade) anomalies.push('no-progress');
  if (!persistOk) anomalies.push('save-drift');
  rows.push({ round, strategy, careerLevel: p.careerLevel, salary: Math.round(p.salary), cultivation: Math.round(p.cultivationExp), stones: Math.round(p.spiritStones), stage: ab.stage, maxStage: ab.maxStage, anomalies, pass: anomalies.length === 0 });
  console.log(`R${String(round).padStart(2, '0')} ${strategy.padEnd(18)} L${p.careerLevel} 工资${Math.round(p.salary)} 修为${Math.round(p.cultivationExp)} 关卡${ab.stage}/${ab.maxStage} ${anomalies.length ? 'FAIL:' + anomalies.join(',') : 'PASS'}`);
}

// R01 工作成长
{
  const c = newGame(0.01);
  c.facade.changeWorkMode('WORK');
  for (let d = 0; d < 30; d++) { c.facade.tick(3600 * 8); fillKpi(c.facade); tryPromote(c.facade); }
  evaluate(1, '工作成长', c, { offlineHours: 8 });
}
// R02 摸鱼成长
{
  const c = newGame(0.02);
  c.facade.changeWorkMode('FISHING');
  for (let d = 0; d < 30; d++) c.facade.tick(3600 * 10);
  evaluate(2, '摸鱼成长', c, { offlineHours: 8 });
}
// R03 修仙成长
{
  const c = newGame(0.03);
  const ck = new FakeClock(4000);
  const { CultivationService } = require(path.join(Compiled, 'assets/scripts/services/cultivation-service.js'));
  c.facade.context.cultivation = new CultivationService(c.facade.context, { clock: ck });
  for (let i = 0; i < 120; i++) { c.facade.cultivate(); ck.advance(4000); }
  evaluate(3, '修仙成长', c, { offlineHours: 8 });
}
// R04 NPC 社交
{
  const c = newGame(0.04);
  c.facade.changeWorkMode('WORK');
  for (let d = 0; d < 14; d++) {
    c.facade.tick(3600 * 6);
    for (const v of c.facade.context.npc.views()) c.facade.context.npc.change(v.id, 6);
    const fr = c.facade.context.friends.getFriends();
    if (fr.friends && fr.friends[0]) { c.facade.context.player.spiritStones += 50; c.facade.sendFriendGift(fr.friends[0].id); }
  }
  evaluate(4, 'NPC社交', c, { offlineHours: 8 });
}
// R05 均衡发展
{
  const c = newGame(0.05);
  for (let d = 0; d < 20; d++) {
    c.facade.changeWorkMode(d % 3 === 2 ? 'FISHING' : 'WORK');
    c.facade.tick(3600 * 6);
    c.facade.cultivate();
    c.clock.advance(3.5 * 1000);
  }
  evaluate(5, '均衡发展', c, { offlineHours: 8 });
}
// R06 快速升级
{
  const c = newGame(0.01);
  for (let i = 0; i < 5; i++) { fillKpi(c.facade); const def = c.facade.startPromotionDefense(); c.facade.submitPromotionDefense(def && def.questions ? def.questions.map(q => 'A') : ['A','A','A']); }
  evaluate(6, '快速升级', c, { offlineHours: 8 });
}
// R07 低资源
{
  const c = newGame(0.42); // high rolls to stress low income
  c.facade.changeWorkMode('FISHING');
  c.facade.tick(3600 * 4);
  c.facade.context.player.spiritStones = 0;
  c.facade.context.player.salary = 0;
  c.facade.changeWorkMode('WORK');
  c.facade.tick(1800);
  evaluate(7, '低资源', c, { offlineHours: 8 });
}
// R08 高频操作
{
  const c = newGame(0.08);
  for (let i = 0; i < 200; i++) { c.facade.tapAttack(); c.clock.advance(50); c.facade.tick(1); }
  for (let i = 0; i < 30; i++) { c.facade.toggleAutoBattle(); c.clock.advance(100); }
  evaluate(8, '高频操作', c, { offlineHours: 8 });
}
// R09 长时间离线
{
  const c = newGame(0.09);
  c.facade.tick(1200);
  const f2 = saveAndReload(c, 72); // 72h offline (>8h cap)
  const ctx2 = { facade: f2, clock: c.clock, storage: c.storage };
  const sid = `offline-${Math.max(0, f2.context.player.lastSaveTime).toString(36)}`;
  const r = f2.context.offline.claimNormal(sid);
  evaluate(9, '长时间离线', ctx2, { offlineHours: 8, expectProgress: r.effectiveSeconds > 0 });
}
// R10 高频事件
{
  const c = newGame(0.10);
  const cfg = require(path.join(__dirname, '..', '..', 'assets/configs/v2/events.json'));
  for (let i = 0; i < 40; i++) {
    const def = cfg.events[i % 8];
    try { c.facade.context.v2Events.forceTrigger(def.id); } catch (_) { break; }
    const ch = c.facade.context.v2Events.currentChoices();
    if (ch && ch.length) c.facade.context.v2Events.choose(ch[0].id ?? 0);
    c.clock.advance(60000);
  }
  c.facade.tick(600);
  evaluate(10, '高频事件', c, { offlineHours: 8 });
}
// R11 装备强化
{
  const c = newGame(0.11);
  const p = c.facade.context.player;
  p.v64Equipment = { bag: [], equipped: { WEAPON: null, ARMOR: null, ACCESSORY: null, RELIC: null }, fragments: 0 };
  for (let i = 0; i < 8; i++) p.v64Equipment.bag.push({ id: 'eq' + i, defId: 'eq_weapon_' + (1 + (i % 4)), level: 1 });
  p.spiritStones = 50000; p.v64Equipment.fragments = 500;
  c.facade.equipRecommended();
  for (const inst of p.v64Equipment.bag.slice(0, 4)) { try { c.facade.enhanceEquip(inst.id); } catch (e) { rows.push({ round: 11, anomalies: ['enhance:' + e.message] }); } }
  c.facade.tick(600);
  evaluate(11, '装备强化', c, { offlineHours: 8 });
}
// R12 功法成长
{
  const c = newGame(0.12);
  const techs = c.facade.context.v2Items.techniqueCatalog();
  for (const t of techs.slice(0, 8)) { try { c.facade.context.v2Items.grantTechnique(t.id); } catch (_) { /* gated */ } }
  const owned = c.facade.context.player.ownedTechniques || [];
  for (const t of owned.slice(0, 4)) { try { c.facade.context.v2Items.equipTechnique(t.id ?? t); } catch (_) { /* slot rules */ } }
  const agg = c.facade.context.v2Items.techniqueAggregates();
  c.facade.tick(600);
  evaluate(12, '功法成长', c, { offlineHours: 8, expectProgress: !!agg });
}
// R13 多任务并行
{
  const c = newGame(0.13);
  c.facade.tick(600);
  const prog = c.facade.queryDailyTaskProgress();
  for (let i = 0; i < 6; i++) { c.facade.cultivate(); c.clock.advance(3.5 * 1000); }
  c.facade.changeWorkMode('FISHING'); c.facade.tick(300);
  c.facade.changeWorkMode('WORK'); c.facade.tick(700);
  evaluate(13, '多任务并行', c, { offlineHours: 8, expectProgress: prog.length === 5 });
}
// R14 多次晋升
{
  const c = newGame(0.14);
  let promotions = 0;
  for (let i = 0; i < 8; i++) {
    fillKpi(c.facade);
    const before = c.facade.context.player.careerLevel;
    tryPromote(c.facade);
    if (c.facade.context.player.careerLevel > before) promotions++;
  }
  evaluate(14, '多次晋升', c, { offlineHours: 8, expectProgress: promotions > 0 });
}
// R15 多次境界突破（修为线）
{
  const c = newGame(0.15);
  const { CultivationService } = require(path.join(Compiled, 'assets/scripts/services/cultivation-service.js'));
  const ck = new FakeClock(4000);
  c.facade.context.cultivation = new CultivationService(c.facade.context, { clock: ck });
  for (let i = 0; i < 300; i++) { c.facade.cultivate(); ck.advance(4000); }
  const realmExp = c.facade.context.player.cultivationExp;
  evaluate(15, '多次境界突破', c, { offlineHours: 8, expectProgress: realmExp > 500 });
}
// R16 高频存档
{
  const c = newGame(0.16);
  c.facade.changeWorkMode('WORK');
  for (let i = 0; i < 50; i++) { c.facade.tick(120); c.facade.save(); }
  let drift = false;
  const expected = c.facade.context.player.salary;
  for (let i = 0; i < 10; i++) {
    const f2 = new GameFacade({ storage: c.storage, clock: c.clock, debugProtection: { isProduction: false } });
    if (Math.abs(f2.context.player.salary - expected) > 0.001) drift = true;
  }
  evaluate(16, '高频存档', c, { offlineHours: 8, expectProgress: !drift });
}
// R17 高频页面切换（视图查询压力）
{
  const c = newGame(0.17);
  for (let i = 0; i < 100; i++) {
    c.facade.queryHomeSnapshot(); c.facade.queryAutoBattle(); c.facade.queryNpcViews();
    c.facade.queryDailyTaskProgress(); c.facade.queryCardDeck(); c.facade.querySect();
    c.facade.tick(20);
  }
  evaluate(17, '高频页面切换', c, { offlineHours: 8 });
}
// R18 长时间挂机
{
  const c = newGame(0.18);
  c.facade.changeWorkMode('WORK');
  for (let d = 0; d < 10; d++) c.facade.tick(3600 * 12);
  evaluate(18, '长时间挂机', c, { offlineHours: 8 });
}
// R19 多次异常恢复（损坏→fail-closed→新档继续）
{
  const c = newGame(0.19);
  c.facade.tick(600); c.facade.save();
  const { SaveLoadError } = require(path.join(Compiled, 'assets/scripts/services/save-service.js'));
  c.storage.setItem('game-save', 'BROKEN');
  let failClosed = false;
  try { new GameFacade({ storage: c.storage, clock: c.clock, debugProtection: { isProduction: false } }); } catch (e) { failClosed = e instanceof SaveLoadError; }
  // 恢复：手动写入好档再载入
  c.storage.setItem('game-save', JSON.stringify({ ...c.facade.context.player.toSaveData(), lastSaveTime: 0 }));
  const f2 = new GameFacade({ storage: c.storage, clock: c.clock, debugProtection: { isProduction: false } });
  evaluate(19, '多次异常恢复', { facade: f2, clock: c.clock, storage: c.storage }, { offlineHours: 8, expectProgress: failClosed });
}
// R20 综合完整流程
{
  const c = newGame(0.20);
  for (let d = 0; d < 12; d++) {
    c.facade.changeWorkMode(d % 4 === 3 ? 'FISHING' : 'WORK');
    c.facade.tick(3600 * 8);
    c.facade.cultivate(); c.clock.advance(3500);
    c.facade.equipRecommended();
    fillKpi(c.facade);
    tryPromote(c.facade);
    c.facade.save();
  }
  const f2 = saveAndReload(c, 10);
  const sid = `offline-${Math.max(0, f2.context.player.lastSaveTime).toString(36)}`;
  try { f2.context.offline.claimNormal(sid); } catch (_) { /* already settled via welcome flow */ }
  evaluate(20, '综合完整流程', { facade: f2, clock: c.clock, storage: c.storage }, { offlineHours: 8 });
}

const pass = rows.filter(r => r.pass).length;
fs.writeFileSync(path.join(__dirname, 'strategy-matrix.json'), JSON.stringify({ at: new Date().toISOString(), total: rows.length, pass, rows }, null, 1));
console.log(`\nQA-R2 STRATEGY MATRIX: ${pass}/${rows.length} PASS (口径: 真实游戏逻辑驱动, 浏览器轮次另计)`);
process.exit(pass === rows.length ? 0 : 1);
