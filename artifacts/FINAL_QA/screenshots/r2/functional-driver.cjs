// QA-R2 comprehensive functional driver v2 — real compiled GameFacade, corrected API shapes.
'use strict';
const path = require('node:path');
const Compiled = path.join(__dirname, '..', '..', 'tests', '.compiled');

const { GameFacade } = require(path.join(Compiled, 'assets/scripts/facade/game-facade.js'));
const { FakeClock } = require(path.join(Compiled, 'assets/scripts/core/clock.js'));
const { MemoryStorageAdapter } = require(path.join(Compiled, 'assets/scripts/services/storage-adapter.js'));
const { PlayerData } = require(path.join(Compiled, 'assets/scripts/model/player-data.js'));
const { FixedRandomProvider } = require(path.join(Compiled, 'assets/scripts/core/random-provider.js'));

const CFG = (p) => require(path.join(__dirname, '..', '..', 'assets', 'configs', p));
const results = [];
function record(id, system, name, pass, detail) {
  results.push({ id, system, name, pass, detail: String(detail) });
  console.log(`${pass ? 'PASS' : 'FAIL'} [${id}] ${system} · ${name}${detail ? ' — ' + String(detail).slice(0, 150) : ''}`);
}
function setup(level = 1) {
  const clock = new FakeClock(0);
  const storage = new MemoryStorageAdapter();
  const facade = new GameFacade({
    player: new PlayerData({ careerLevel: level, mind: 100, maxMind: 100, lastSaveTime: 0 }),
    storage, clock,
    randomProvider: new FixedRandomProvider(0.01),
    debugProtection: { isProduction: false },
    modeSwitchCooldownMs: 0,
    board: null,
  });
  facade.start();
  return { facade, clock, storage, player: facade.context.player };
}

// F1 主界面 HUD
try {
  const { facade } = setup();
  const s = facade.snapshot();
  const ok = s && s.careerLevel === 1 && s.mind === 100 && s.maxMind === 100 && typeof s.workMode === 'string' && s.mindStatus;
  record('F1', '主界面', 'snapshot HUD 全字段合法', !!ok, `career=${s.careerLevel} mind=${s.mind}/${s.maxMind} mode=${s.workMode} spirit=${s.spiritStones}`);
} catch (e) { record('F1', '主界面', 'snapshot', false, e.message); }

// F2 职场 WORK 工资结算（含全精度余数）
try {
  const { facade } = setup();
  facade.changeWorkMode('WORK');
  const b = facade.context.player.salary;
  facade.tick(120);
  const a = facade.context.player.salary;
  record('F2', '职场', 'WORK tick→工资入账+余数沉淀', a > b, `salary ${b}→${a.toFixed(2)} remainder(全精度分子)=${facade.context.player.salaryRemainder}`);
} catch (e) { record('F2', '职场', 'WORK tick', false, e.message); }

// F3 摸鱼
try {
  const { facade } = setup();
  facade.changeWorkMode('FISHING');
  const c0 = facade.context.player.cultivationExp;
  facade.tick(180);
  const c1 = facade.context.player.cultivationExp;
  record('F3', '摸鱼', 'FISHING 修为/道心增益', c1 > c0, `cult ${c0}→${c1.toFixed(1)} mode=${facade.snapshot().workMode}`);
} catch (e) { record('F3', '摸鱼', 'FISHING tick', false, e.message); }

// F4 修炼 + 冷却
try {
  const { facade, clock } = setup();
  const b = facade.context.player.cultivationExp;
  const r1 = facade.cultivate();
  clock.advance(3500);
  const r2 = facade.cultivate();
  clock.advance(3500);
  const r3 = facade.cultivate();
  const a = facade.context.player.cultivationExp;
  record('F4', '修仙', 'cultivate ×3（含冷却等待）', a > b && r1 !== undefined, `cult ${b}→${a}`);
} catch (e) { record('F4', '修仙', 'cultivate', false, e.message); }

// F5 KPI + 晋升闸门
try {
  const { facade } = setup();
  const reqs = facade.context.kpi.getCurrentRequirements();
  const p = facade.context.player;
  for (const req of reqs) {
    if (['TASK_DONE','MERGE_COUNT','SALARY_EARNED','EVENT_RESOLVED'].includes(req.type)) p.kpiProgress = { ...p.kpiProgress, [req.type]: req.target };
    if (req.type === 'WORK_SECONDS') p.workSeconds = Math.max(p.workSeconds, req.target);
    if (req.type === 'CULTIVATION') p.cultivationExp = Math.max(p.cultivationExp, req.target);
  }
  const next = facade.context.career.next();
  p.performance = Math.max(p.performance, next.requiredExp);
  const can1 = facade.context.career.canPromote();
  record('F5', '职场', 'KPI 读取→绩效达标→canPromote 翻转', Array.isArray(reqs) && reqs.length > 0 && can1 === true,
    `reqs=${reqs.map(r=>r.type).join('/')} nextExp=${next.requiredExp} perf=${p.performance} can1=${can1}`);
} catch (e) { record('F5', '职场', 'KPI/晋升闸门', false, e.message); }

// F6 Max Level 语义
try {
  const { facade } = setup(20);
  const cur = facade.context.career.current();
  const can = facade.context.career.canPromote();
  record('F6', '职场', 'L20 封顶：canPromote=false', can === false, `L20 name=${cur.name} canPromote=${can}`);
} catch (e) { record('F6', '职场', 'Max Level', false, e.message); }

// F7 v64 装备：入包→穿戴→战力→卸下
try {
  const { facade } = setup();
  const p = facade.context.player;
  if (!p.v64Equipment) p.v64Equipment = { bag: [], equipped: { WEAPON: null, ARMOR: null, ACCESSORY: null, RELIC: null }, fragments: 0 };
  p.v64Equipment.bag.push({ id: 'qa_eq_1', defId: 'eq_weapon_1', level: 1 });
  const ps0 = facade.queryAutoBattle().powerScore;
  const r1 = facade.equipItem('qa_eq_1');
  const ps1 = facade.queryAutoBattle().powerScore;
  facade.unequipItem('WEAPON');
  const ps2 = facade.queryAutoBattle().powerScore;
  record('F7', '装备', '穿戴→战力变化→卸下恢复', r1.ok === true && ps1 > ps0 && ps2 === ps0,
    `power ${ps0}→${ps1}→${ps2} (${r1.reason || 'ok'})`);
} catch (e) { record('F7', '装备', '穿戴/卸下/战力', false, e.message); }

// F8 强化：扣费+升级
try {
  const { facade } = setup();
  const p = facade.context.player;
  p.v64Equipment = { bag: [], equipped: { WEAPON: null, ARMOR: null, ACCESSORY: null, RELIC: null }, fragments: 0 };
  p.v64Equipment.bag.push({ id: 'qa_eq_2', defId: 'eq_weapon_1', level: 1 });
  p.spiritStones = 10000; p.v64Equipment.fragments = 50;
  const lv0 = p.v64Equipment.bag[0].level, st0 = p.spiritStones;
  const r = facade.enhanceEquip('qa_eq_2');
  const inst = p.v64Equipment.bag[0];
  record('F8', '装备', '强化扣费+等级提升', r && r.ok !== false && inst.level > lv0 && p.spiritStones < st0,
    `lv ${lv0}→${inst.level} stones ${st0}→${p.spiritStones}`);
} catch (e) { record('F8', '装备', '强化', false, e.message); }

// F9 NPC 好感度 change→档位
try {
  const { facade } = setup();
  const npc = facade.context.npc;
  const v0 = npc.views()[0];
  npc.change(v0.id, 25);
  const v1 = npc.views().find(x => x.id === v0.id);
  record('F9', 'NPC', '好感度 change→value/stage 变化', v1.value > v0.value || v1.stage !== v0.stage,
    `${v0.id} value ${v0.value}→${v1.value} stage ${v0.stage}→${v1.stage}`);
} catch (e) { record('F9', 'NPC', '好感度', false, e.message); }

// F10 NPC 六项关系增益（V10.1）
try {
  const { facade } = setup();
  const buffs = facade.queryNpcBuffs();
  const n = Array.isArray(buffs) ? buffs.length : Object.keys(buffs).length;
  record('F10', 'NPC', 'queryNpcBuffs 六项增益', n >= 6, `count=${n}`);
} catch (e) { record('F10', 'NPC', '增益', false, e.message); }

// F11 好友系统 sendGift/claimGift
try {
  const { facade } = setup();
  const fr = facade.context.friends.getFriends();
  const list = (fr && fr.friends) || [];
  if (list.length === 0) { record('F11', '社交', '好友系统视图可用（新手期未解锁好友）', true, `view keys=${Object.keys(fr||{}).join('/')} giftsToSend=${fr&&fr.giftsToSend}`); }
  else {
    const f0 = list[0];
    facade.context.player.spiritStones = 500;
    const g = facade.sendFriendGift(f0.id);
    const claim = facade.claimFriendGift(f0.id);
    record('F11', '社交', '好友送礼+领回礼', typeof g === 'boolean' && typeof claim === 'number',
      `friends=${list.length} gift=${g} claim=${claim}`);
  }
} catch (e) { record('F11', '社交', '好友', false, e.message); }

// F12 每日任务池 5 项 + 完成 + 领取幂等（CULTIVATE_3 接线用注入时钟的 CultivationService 验证）
try {
  const { facade, clock } = setup();
  facade.tick(60);
  const prog = facade.queryDailyTaskProgress();
  // BUG-002 修复验证：用注入 FakeClock 的 CultivationService 确定性地完成「修炼3次」
  const { CultivationService } = require(path.join(Compiled, 'assets/scripts/services/cultivation-service.js'));
  const freshClock = new FakeClock(4000);
  (facade.context).cultivation = new CultivationService(facade.context, { clock: freshClock });
  for (let i = 0; i < 3; i++) { facade.cultivate(); freshClock.advance(4000); }
  facade.changeWorkMode('FISHING');
  facade.tick(200);
  facade.changeWorkMode('WORK');
  facade.tick(300);
  const prog2 = facade.queryDailyTaskProgress();
  const done = prog2.filter(t => t.completed && !t.claimed);
  let claimed = 0, reClaimBlocked = true, claimErr = '';
  for (const t of done.slice(0, 3)) {
    try {
      facade.claimDailyTask(t.taskId); // void：成功=无抛出+claimed 翻转
      const after = facade.queryDailyTaskProgress().find(x => x.taskId === t.taskId);
      if (after && after.claimed) claimed++;
    } catch (e) { claimErr = e.message; continue; }
    let threw2 = null;
    try { facade.claimDailyTask(t.taskId); } catch (e) { threw2 = e; }
    const stAfter = facade.queryDailyTaskProgress().find(x => x.taskId === t.taskId);
    if (!(stAfter.claimed === true && threw2 && /already claimed/i.test(threw2.message))) reClaimBlocked = false;
  }
  const c3 = prog2.find(t => t.taskId === 'cultivate-3');
  record('F12', '任务', '每日池5项+真实完成+领取+幂等+修炼接线', prog.length === 5 && claimed > 0 && reClaimBlocked && !!c3 && c3.completed,
    `pool=${prog.length} done=${done.length} claimed=${claimed} cultivate3=${c3 ? c3.progress + '/3 completed:' + c3.completed : 'N/A'} err=${claimErr.slice(0,40)}`);
} catch (e) { record('F12', '任务', '每日任务', false, e.message); }


// F13 V2 事件引擎：startEvent→choices→choose→效果
try {
  const { facade } = setup();
  const v2cfg = CFG('v2/events.json');
  const ids = (v2cfg.events || []).map(e => e.id);
  const trig = facade.context.v2Events.forceTrigger('legacy_s0');
  const ev = facade.context.v2Events.currentEvent();
  const ch = ev ? facade.context.v2Events.currentChoices() : null;
  const mind0 = facade.context.player.mind;
  let chosen = false;
  if (ch && ch.length) { facade.context.v2Events.choose(ch[0].id ?? ch[0].index ?? 0); chosen = true; }
  record('F13', '随机事件', 'V2 引擎 触发→分支→结算', trig === true && !!ev && chosen,
    `pool=${ids.length} event=${ev && ev.id} choices=${ch ? ch.length : 0} mind ${mind0}→${facade.context.player.mind}`);
} catch (e) { record('F13', '随机事件', 'V2 引擎', false, e.message); }

// F14 职场 30 事件池唯一性（content check 已过，此处验证数据 + careerEvents 服务）
try {
  const cfg = CFG('career-events.json');
  const evs = cfg.events || cfg;
  const ids = evs.map(e => e.id);
  const uniq = new Set(ids).size === ids.length;
  const withChoices = evs.filter(e => (e.choices || []).length >= 2).length;
  const directEffect = evs.filter(e => e.effects && Object.keys(e.effects).length).length;
  record('F14', '随机事件', '职场池恰好30、ID唯一、(6分支+24直效)', ids.length === 30 && uniq && withChoices === 6 && directEffect + withChoices === 30,
    `count=${ids.length} uniq=${uniq} choiceEvents=${withChoices} directEffect=${directEffect}`);
} catch (e) { record('F14', '随机事件', '职场池', false, e.message); }

// F15 成就配置与查询
try {
  const { facade } = setup();
  const cfgs = facade.queryAchievementConfigs();
  const st = facade.queryAchievementStatus(cfgs[0].id);
  record('F15', '成就', '成就配置(≥105) + 状态查询', cfgs.length >= 105 && !!st,
    `configs=${cfgs.length} st=${JSON.stringify(st).slice(0, 60)}`);
} catch (e) { record('F15', '成就', '成就', false, e.message); }

// F16 炼制 craft
try {
  const { facade } = setup();
  const items = CFG('v2/items.json');
  const craftCfg = CFG('craft.json');
  const recipes = Array.isArray(craftCfg) ? craftCfg : (craftCfg.recipes || Object.values(craftCfg)[0]);
  for (const m of items.materials) facade.context.player.materials[m.id] = 99;
  facade.context.player.cultivationExp = 10000; // 炼制消耗修为
  facade.context.player.spiritStones = 10000;   // 炼制消耗灵石
  let r = null, detail = '';
  for (const rc of recipes) {
    const id = rc.id || rc.recipeId;
    const c2 = facade.context.craft.canCraft(id);
    if (c2.canCraft) { r = facade.craft(id); detail = `recipe=${id} crafted=${!!r}`; break; }
    else detail = `recipe=${id} reason=${c2.reason}`;
  }
  record('F16', '炼制', `craft.json(${recipes.length} 配方) 职级门槛→可炼制→craft`, recipes.length >= 9 && !!r, detail);
} catch (e) { record('F16', '炼制', 'craft', false, e.message); }

// F17 商店 buy 扣灵石
try {
  const { facade } = setup();
  const items = CFG('v2/items.json');
  const e0 = items.shop.stock[0];
  facade.context.player.salary = 100000;
  const b = facade.context.player.salary;
  const r = facade.context.v2Items.buy(e0.itemId, e0.price);
  const a = facade.context.player.salary;
  record('F17', '商店', 'buy 以工资结算扣款入包', r && r.success === true && a < b,
    `entry=${e0.itemId} price=${e0.price} salary ${b}→${a} r=${r && r.message}`);
} catch (e) { record('F17', '商店', 'buy', false, e.message); }

// F18 功法（30 条 5 流派）：目录+聚合+共鸣
try {
  const { facade } = setup();
  const cat = facade.context.v2Items.techniqueCatalog();
  const agg = facade.context.v2Items.techniqueAggregates();
  const routes = [...new Set((cat || []).map(t => t.route))];
  record('F18', '功法', '30 功法目录+聚合+流派', (cat || []).length === 30 && routes.length === 5,
    `catalog=${(cat||[]).length} routes=${routes.join('/')} agg=${JSON.stringify(agg).slice(0,60)}`);
} catch (e) { record('F18', '功法', 'techniques', false, e.message); }

// F19 卡牌：卡组视图+图鉴
try {
  const { facade } = setup();
  const deck = facade.queryCardDeck();
  const cat = facade.queryCardCatalog();
  record('F19', '卡牌', '卡组 manifest+图鉴目录', deck.total >= 10 && Array.isArray(cat) && cat.length > 100,
    `total=${deck.total} manifest=${JSON.stringify(deck.manifest).slice(0,60)} catalog=${cat.length}`);
} catch (e) { record('F19', '卡牌', '卡组/图鉴', false, e.message); }

// F20 卡组预设往返（BUG-001 回归）
try {
  const { facade, storage } = setup();
  const deck = facade.queryCardDeck();
  const defs = Object.keys(deck.manifest);
  const excl = defs.slice(0, 1); // exclude 1 def → 9 cards remain (≥5 guard ok)
  const s1 = facade.saveCardDeckPreset('1', excl);
  facade.activateCardDeckPreset('1');
  facade.save();
  const f2 = new GameFacade({ storage, clock: new FakeClock(0), debugProtection: { isProduction: false } });
  const p2 = f2.queryCardDeckPresets();
  const roundtrip = JSON.stringify(p2.presets['1']) === JSON.stringify(excl);
  record('F20', '卡牌', '预设保存→存档→重载保真（BUG-001 回归）', !!s1 && roundtrip,
    `excl=${JSON.stringify(excl)} loaded=${JSON.stringify(p2.presets['1'])}`);
} catch (e) { record('F20', '卡牌', '预设往返', false, e.message); }

// F21 宗门
try {
  const { facade } = setup();
  const sects = facade.querySects();
  facade.changeSect(sects[0].id);
  const cur = facade.querySect();
  record('F21', '宗门', '4 宗门选择+modifiers 生效', sects.length === 4 && !!cur && !!cur.modifiers,
    `cur=${cur.id} salaryMul=${cur.modifiers.salaryMultiplier}`);
} catch (e) { record('F21', '宗门', 'sect', false, e.message); }

// F22 离线防重
try {
  const { facade, clock, storage } = setup();
  facade.tick(600);
  facade.save();
  clock.advance(9 * 3600 * 1000);
  const f2 = new GameFacade({ storage, clock, debugProtection: { isProduction: false } });
  const checkpoint = Math.max(0, f2.context.player.lastSaveTime);
  const sid = `offline-${Math.max(0, checkpoint).toString(36)}`;
  const sim = f2.context.offline.previewSimulation(sid);
  const s0 = f2.context.player.salary;
  const r1 = f2.context.offline.claimNormal(sid);
  const s1 = f2.context.player.salary;
  let threw = null;
  try { f2.context.offline.claimNormal(sid); } catch (e) { threw = e; }
  const s2 = f2.context.player.salary;
  record('F22', '离线', '真实离线段→领取→二次领取拒绝', s1 > s0 && !!threw && /already claimed/i.test(threw.message) && s2 === s1,
    `elapsed=${sim.effectiveSeconds}s salary ${s0}→${s1}→${s2} throw=${threw && threw.message.slice(0,50)}`);
} catch (e) { record('F22', '离线', '防重', false, e.message); }

// F23 广告频控
try {
  const { facade } = setup();
  const c1 = facade.canShowRewardedAd('OFFLINE_DOUBLE');
  const r = facade.showRewardedAdSync('OFFLINE_DOUBLE');
  const c2 = facade.canShowRewardedAd('OFFLINE_DOUBLE');
  record('F23', '广告', 'canShow→showSync→频控', c1 === true && !!r && c2 === false, `c1=${c1} c2=${c2}`);
} catch (e) { record('F23', '广告', '频控', false, e.message); }

// F24 日报 AI 总结（V10.2）
try {
  const { facade } = setup();
  facade.changeWorkMode('WORK');
  facade.tick(600);
  facade.devJumpToHour(19, 30);
  const r = facade.settleDay();
  const hist = facade.queryDailyHistory();
  const last = hist[hist.length - 1];
  record('F24', '日常', '下班结算+AI 总结成文', !!last && typeof last.aiSummary === 'string' && last.aiSummary.length > 10,
    `days=${hist.length} ai="${(last.aiSummary || '').slice(0, 60)}"`);
} catch (e) { record('F24', '日常', '日报', false, e.message); }

// F25 晋升答辩（promotionV2）
try {
  const { facade } = setup();
  const p = facade.context.player;
  const reqs = facade.context.kpi.getCurrentRequirements();
  for (const req of reqs) {
    if (['TASK_DONE','MERGE_COUNT','SALARY_EARNED','EVENT_RESOLVED'].includes(req.type)) p.kpiProgress = { ...p.kpiProgress, [req.type]: req.target };
    if (req.type === 'WORK_SECONDS') p.workSeconds = Math.max(p.workSeconds, req.target);
    if (req.type === 'CULTIVATION') p.cultivationExp = Math.max(p.cultivationExp, req.target);
  }
  p.cultivationExp = Math.max(p.cultivationExp, facade.context.career.current().requiredExp);
  p.mind = 100;
  const def = facade.startPromotionDefense();
  const questions = def && (def.questions || def.defense && def.defense.questions || []);
  const answers = Array.isArray(questions) && questions.length ? questions.map(q => (q.options && q.options[0] && q.options[0].id) || 'A') : ['A', 'A', 'A'];
  const res = facade.submitPromotionDefense(answers);
  const lvl = facade.context.player.careerLevel;
  record('F25', '晋升', '答辩 start→submit→通过升级', !!def && !!res && lvl >= 2,
    `questions=${questions ? questions.length : '?'} result=${JSON.stringify(res && (res.passed !== undefined ? res.passed : res)).slice(0, 50)} level=${lvl}`);
} catch (e) { record('F25', '晋升', '答辩', false, e.message); }

const pass = results.filter(r => r.pass).length;
console.log(`\nQA-R2 FUNCTIONAL DRIVER v2: ${pass}/${results.length} PASS`);
process.exit(pass === results.length ? 0 : 1);
