/**
 * 牛马修仙传 — Web V1 DOM Overlay UI
 *
 * 视觉基准: docs/img/image5.png (11 屏概念图)
 * 通过 window.__GAME_FACADE__ 桥接 Cocos 游戏数据; Facade 缺席时显示加载中（不进入演示模式）。
 *
 * 屏幕: 首页/任务/合成/晋升 + 子页(宗门/排行榜/好友/成就/设置) + 弹窗(事件/广告/离线)
 */
;(function () {
  'use strict';

  /* ═════════════════════════════════════════════════════════
     §0. Constants
     ═════════════════════════════════════════════════════════ */

  var ASSET = 'ui-slice/';

  /* 底部导航（§52）：五项；修炼并入首页一键栏，功法/法宝在「更多」（§54） */
  var NAV_TABS = [
    /* V46 定稿（§五）：固定五个 Tab —— 洞府 / 修仙 / 战斗 / 任务 / 职场。
       GROWTH(养成：员工/招募/羁绊) 并入职场页；PROJECT(挑战：卡牌 Boss) 并入战斗页；
       MORE 的成就/排行榜/好友/图鉴/宗门/设置等以「更多功能」网格并入职场页，
       不再占用第六个导航位。旧 case 全部保留兼容存档与站内跳转。 */
    { id: 'CAVE',        label: '洞府', emoji: '🏠' },
    { id: 'CULTIVATION', label: '修仙', emoji: '🧘' },
    { id: 'BATTLE',      label: '战斗', emoji: '⚔️' },
    { id: 'TASKS',       label: '任务', emoji: '📜' },
    { id: 'WORK',        label: '职场', emoji: '💼' },
  ];

  var PLAYER_NAME = '范大牛';

  /* V5.5 §75：任务页新分类——今日工作 / 修仙支线 / 临时塞活 */
  var TASK_TABS = [
    { type: 'WORK',        label: '今日工作' },
    { type: 'DAILY',       label: '今日工作·日常' },
    { type: 'CULTIVATION', label: '修仙支线' },
    { type: 'EVENT',       label: '临时塞活' },
  ];

  var TASK_TYPE_ICONS = { DAILY: '📅', WORK: '💼', CULTIVATION: '🧘', EVENT: '🎉' };

  /* 任务图标切片 */
  var TASK_ICONS = {
    task_daily_report: 'task-report',
    task_fix_bug: 'task-bug',
    task_paid_fish: 'task-fish',
    task_useless_meeting: 'task-meeting',
  };

  var CRAFT_TABS = [
    { id: 'pill',     label: '丹药', match: function (id) { return id.indexOf('pill_') === 0; } },
    { id: 'gongfa',   label: '功法', match: function (id) { return id.indexOf('talisman_') === 0 || id.indexOf('page_') === 0; } },
    { id: 'artifact', label: '法宝', match: function (id) { return id.indexOf('artifact_') === 0; } },
    { id: 'mat',      label: '材料', match: function () { return false; } },
  ];

  /* 配方图标: 材料(两种) → 产物 */
  var CRAFT_MATS = {
    pill:     ['mat-herb-a', 'mat-herb-b'],
    gongfa:   ['mat-scroll-a', 'mat-scroll-b'],
    artifact: ['mat-crystal-a', 'mat-ore-b'],
  };
  var CRAFT_RESULT = {
    pill_juqi: 'item-pill-juqi', pill_huichun: 'item-pill-huichun', page_gongfa: 'item-gongfa-book',
    pill_lingshen: 'item-pill-juqi', pill_juling: 'item-pill-juqi', pill_poxian: 'item-pill-juqi',
    talisman_salary: 'mat-scroll-a', talisman_mind: 'mat-scroll-b',
    artifact_lingpai: 'item-stone',
  };

  var SECT_IMAGES = { PRIVATE: 'sect-minying', FOREIGN: 'sect-waiqi', STATE: 'sect-guoqi', BIG_TECH: 'sect-dachang' };

  var FACE_IMAGES = ['face-zhangsan', 'face-xiaoshimei', 'face-tutou', 'face-ceshi'];

  var ACH_ICONS = ['ach-first-task', 'ach-fish', 'ach-overtime', 'ach-promo'];

  var QUOTES = [
    '“摸鱼不进法，修仙不内卷！”',
    '“上班也是渡劫，摸鱼便是炼气。”',
    '“老板画饼，我自吞霞。”',
    '“工位即洞府，日报即经文。”',
  ];

  var STAT_ICONS = {
    cultivation: ['💧', 'ico--blue'],
    salary:      ['💰', 'ico--gold'],
    performance: ['📈', 'ico--orange'],
    mind:        ['☯', 'ico--jade'],
    stone:       ['💎', 'ico--jade'],
  };

  /* ═══ V31-T4：正式 SVG 图标（替换 Emoji 占位）═══
     风格：24×24 线性描边（stroke=currentColor），与水墨描边母版统一。
     使用 uiIcon('name') 输出内联 SVG；颜色由外层 class/父元素控制。 */
  var UI_ICONS = {
    cultivation: '<path d="M12 3c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 14c0 1.4 1 2 2 2" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    salary: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M12 8v8M9.5 10.5h5M9.5 13.5h5" stroke="currentColor" stroke-width="1.2"/>',
    performance: '<path d="M4 19h16" stroke="currentColor" stroke-width="1.8"/><path d="M6 15l4-5 3 3 5-7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15 6h3v3" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    mind: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17 4.25 4.25 0 0 1 0-8.5 4.25 4.25 0 0 0 0-8.5z" fill="currentColor"/><circle cx="12" cy="7.75" r="1.2" fill="#f7efdb"/><circle cx="12" cy="16.25" r="1.2" fill="currentColor"/>',
    stone: '<path d="M7 4h10l3 5-8 11L4 9z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 9h16M12 20L9 9l3-5 3 5z" fill="none" stroke="currentColor" stroke-width="1.1"/>',
    techniques: '<path d="M6 4h12v14l-3 2H9l-3-2z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 8h6M9 11h6M9 14h4" stroke="currentColor" stroke-width="1.3"/>',
    equipment: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v9M8.5 10.5h7" stroke="currentColor" stroke-width="1.4"/>',
    npc: '<circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 20c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16.5" cy="9" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M15.5 14.6c3 .2 5 2 5 5.4" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    craft: '<path d="M10 3h4v4l3 8a3 3 0 0 1-3 4h-4a3 3 0 0 1-3-4l3-8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 13.5h7" stroke="currentColor" stroke-width="1.4"/><circle cx="12" cy="16.5" r="1" fill="currentColor"/>',
    sect: '<path d="M6 21V4" stroke="currentColor" stroke-width="1.8"/><path d="M6 5h12l-3 4 3 4H6" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    leaderboard: '<path d="M5 21h14" stroke="currentColor" stroke-width="1.8"/><rect x="5" y="12" width="4" height="7" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="10" y="7" width="4" height="12" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="15" y="10" width="4" height="9" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    achievements: '<circle cx="12" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 13.5L7.5 21l4.5-2.5L16.5 21 15 13.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 6.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L8.8 8.8 11 8.5z" fill="currentColor"/>',
    codex: '<path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 20a3 3 0 0 1 3-3h9" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    settings: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" stroke-width="1.8"/>',
    settlement: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M18.4 5.6l-2 2M7.6 16.4l-2 2" stroke="currentColor" stroke-width="1.4"/>',
    sfx: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M18.5 7a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    bgm: '<path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7" cy="18" r="2.2" fill="currentColor"/><circle cx="17" cy="16" r="2.2" fill="currentColor"/>',
    notify: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 3H4z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 21a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    home: '<path d="M4 12l8-8 8 8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 11v9h12v-9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 20v-5h4v5" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    realm: '<path d="M12 3l2.2 4.6L19 8.4l-3.4 3.3.8 4.7L12 14.2l-4.4 2.2.8-4.7L5 8.4l4.8-.8z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 17v4M8 21h8" stroke="currentColor" stroke-width="1.5"/>',
    task: '<rect x="5" y="4" width="14" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 4.5V3h6v1.5" stroke="currentColor" stroke-width="1.4"/><path d="M8.5 10l2 2 4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 15h7M8.5 18h5" stroke="currentColor" stroke-width="1.3"/>',
    meditation: '<circle cx="12" cy="6.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 9.5v3.5" stroke="currentColor" stroke-width="1.8"/><path d="M5 17c2-3 5-4.2 7-4.2s5 1.2 7 4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6.5 20c1.8-1.4 3.5-2 5.5-2s3.7.6 5.5 2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4.5 11.5c1-1 2.2-1.6 3.5-1.8M19.5 11.5c-1-1-2.2-1.6-3.5-1.8" fill="none" stroke="currentColor" stroke-width="1.3"/>',
    talent: '<path d="M12 3l1.9 3.9 4.3.6-3.1 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3.1-3 4.3-.6z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 16.5v4.5M8.5 21h7" stroke="currentColor" stroke-width="1.4"/><path d="M6 6l1.2 1M18 6l-1.2 1" stroke="currentColor" stroke-width="1.2"/>',
    shop: '<path d="M5 8h14l-1.5 12.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 12.5h6M12 9.5v6" stroke="currentColor" stroke-width="1.4"/>',
  };

  /** V31-T4：正式图标输出（内联 SVG，替换 Emoji 占位）。 */
  function uiIcon(name, extraCls) {
    var body = UI_ICONS[name];
    if (!body) return '';
    return '<svg class="ui-ico' + (extraCls ? ' ' + extraCls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
  }


  var EFFECT_LABELS = { salary: '工资', performance: '绩效', cultivation: '修为', mind: '道心' };
  var MIND_LABELS = ['心魔缠身', '焦虑', '疲惫', '平静', '专注', '道心通明'];

  /* ═════════════════════════════════════════════════════════
     §1. Utilities
     ═════════════════════════════════════════════════════════ */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function escHtml(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function fmtNum(n) {
    if (n == null || isNaN(Number(n))) return '0';
    n = Number(n);
    if (n >= 1e8) return trimZero((n / 1e8).toFixed(1)) + '亿';
    if (n >= 1e4) return trimZero((n / 1e4).toFixed(1)) + '万';
    if (n >= 1000) return n.toLocaleString('zh-CN');
    return String(Math.floor(n));
  }
  function trimZero(s) { return s.replace(/\.0$/, ''); }

  function pct(cur, req) {
    if (!req || req <= 0) return 0;
    return Math.min(100, Math.max(0, (cur / req) * 100));
  }

  function hms(totalSeconds) {
    totalSeconds = Math.max(0, Math.floor(totalSeconds));
    var h = Math.floor(totalSeconds / 3600);
    var m = Math.floor((totalSeconds % 3600) / 60);
    var s = totalSeconds % 60;
    function p2(x) { return (x < 10 ? '0' : '') + x; }
    return p2(h) + ':' + p2(m) + ':' + p2(s);
  }

  function fmtDuration(seconds) {
    seconds = Math.max(0, Math.floor(seconds));
    if (seconds < 60) return seconds + '秒';
    var h = Math.floor(seconds / 3600);
    var m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return h + '小时' + m + '分钟';
    return m + '分钟';
  }

  function img(name, cls, style) {
    return '<img src="' + ASSET + name + '.png" ' + (cls ? 'class="' + cls + '" ' : '') +
      (style ? 'style="' + style + '" ' : '') + 'alt="">';
  }

  function icon(statName, extraCls) {
    var def = STAT_ICONS[statName] || ['❓', 'ico--blue'];
    return '<span class="ico ' + def[1] + (extraCls ? ' ' + extraCls : '') + '">' + def[0] + '</span>';
  }

  /* 效果对象 → "修为 +15 道心 -8" */
  function effectText(effects) {
    if (!effects) return '';
    var parts = [];
    for (var key in EFFECT_LABELS) {
      if (!Object.prototype.hasOwnProperty.call(EFFECT_LABELS, key)) continue;
      var v = effects[key];
      if (!v) continue;
      var sign = v > 0 ? '+' : '';
      var cls = v > 0 ? 'val-pos' : 'val-neg';
      parts.push(EFFECT_LABELS[key] + ' <span class="' + cls + '">' + sign + v + '</span>');
    }
    return parts.join(' ');
  }

  function mindLabel(mind, maxMind) {
    if (!maxMind) return MIND_LABELS[0];
    var r = mind / maxMind;
    if (r <= 0.1) return MIND_LABELS[0];
    if (r <= 0.3) return MIND_LABELS[1];
    if (r <= 0.5) return MIND_LABELS[2];
    if (r <= 0.7) return MIND_LABELS[3];
    if (r <= 0.9) return MIND_LABELS[4];
    return MIND_LABELS[5];
  }

  function faceFor(seed) {
    return FACE_IMAGES[Math.abs(seed) % FACE_IMAGES.length];
  }

  /* ═════════════════════════════════════════════════════════
     §2. Data Layer — Facade bridge (DEMO kept for DEV_MODE only, production returns null)
     ═════════════════════════════════════════════════════════ */

  var _facade = null;
  var _unsubs = [];

  function facade() { return _facade || (window && window.__GAME_FACADE__) || null; }

  function readHUD() {
    var f = facade();
    if (!f) return null;
    try {
      var s = f.snapshot();
      if (!s) return null;
      var career = f.queryCareer ? f.queryCareer() : null;
      var kpi = f.queryKpi ? f.queryKpi() : null;
      return {
        careerLevel: s.careerLevel,
        careerName: career ? career.name : '实习牛马',
        realm: career ? career.realm : '炼气一层',
        requiredExp: career ? career.requiredExp : 0,
        sectName: (function () { try { var sec = f.querySect ? f.querySect() : null; return sec ? sec.name : null; } catch (e) { return null; } })(),
        salary: s.salary, performance: s.performance,
        cultivationExp: s.cultivationExp, spiritStones: s.spiritStones,
        mind: s.mind, maxMind: s.maxMind,
        workMode: s.workMode, isFishingMode: s.isFishingMode,
        kpiCompleted: kpi ? kpi.items.filter(function (i) { return i.completed; }).length : 0,
        kpiTotal: kpi ? kpi.items.length : 0,
        salaryEfficiency: s.salaryEfficiency, cultivationEfficiency: s.cultivationEfficiency,
      };
    } catch (e) { console.warn('[UI] readHUD:', e); return null; }
  }

  function readKpi() {
    var f = facade();
    if (!f) return { items: [] };
    try { return f.queryKpi() || { items: [] }; } catch (e) { return { items: [] }; }
  }

  function readCareerAt(level) {
    var f = facade();
    if (!f) return null;
    try { return f.queryCareerAt ? f.queryCareerAt(level) : null; } catch (e) { return null; }
  }

  function readTasks() {
    var f = facade();
    if (!f) return null;
    try {
      return {
        active: f.queryActiveTasks ? f.queryActiveTasks() : [],
        configs: f.queryTaskConfigs ? f.queryTaskConfigs() : [],
      };
    } catch (e) { return { active: [], configs: [] }; }
  }

  function readRemaining(taskId) {
    var f = facade();
    if (!f) return 0;
    try { return f.queryTaskRemaining(taskId); } catch (e) { return 0; }
  }

  function readRecipes() {
    var f = facade();
    if (!f) return null;
    try { return (f.queryAllCraftRecipes ? f.queryAllCraftRecipes() : []) || []; } catch (e) { return []; }
  }

  function readCanCraft(id) {
    var f = facade();
    if (!f) return { canCraft: true };
    try { return f.queryCanCraft(id) || { canCraft: false, reason: '不可炼制' }; } catch (e) { return { canCraft: false, reason: '不可炼制' }; }
  }

  function readCraftedCount(id) {
    var f = facade();
    if (!f) return 0;
    try { return f.queryCraftedCount ? f.queryCraftedCount(id) : 0; } catch (e) { return 0; }
  }

  function readPromotion() {
    var f = facade();
    if (!f) return null;
    try {
      var check = f.queryPromotionCheck ? f.queryPromotionCheck() : { allowed: false };
      return {
        allowed: !!check.allowed,
        reason: check.reason || '',
        probability: f.queryPromotionProbability ? f.queryPromotionProbability() : 0,
        needsRetry: f.queryPromotionNeedsRetry ? f.queryPromotionNeedsRetry() : false,
        optionId: (f.queryPromotionOptions() || [{}])[0].id || '',
      };
    } catch (e) { return { allowed: false, reason: '', probability: 0, needsRetry: false, optionId: '' }; }
  }

  function readSects() {
    var f = facade();
    if (!f) return null;
    try {
      var cur = f.querySect ? f.querySect() : null;
      return { sects: f.querySects() || [], currentId: cur ? cur.id : null };
    } catch (e) { return { sects: [], currentId: null }; }
  }

  function readLeaderboard() {
    var f = facade();
    if (!f) return { entries: [] };
    try { return f.queryLeaderboard() || { entries: [] }; } catch (e) { return { entries: [] }; }
  }

  function readFriends() {
    var f = facade();
    if (!f) return { totalFriends: 0, onlineCount: 0, giftsToSend: 0, giftsToClaim: 0, friends: [] };
    try { return f.queryFriends() || { totalFriends: 0, onlineCount: 0, giftsToSend: 0, giftsToClaim: 0, friends: [] }; } catch (e) { return { totalFriends: 0, onlineCount: 0, giftsToSend: 0, giftsToClaim: 0, friends: [] }; }
  }

  function readAchievements() {
    var f = facade();
    if (!f) return { configs: [], status: {} };
    try {
      var configs = f.queryAchievementConfigs() || [];
      var status = {};
      configs.forEach(function (c) { status[c.id] = f.queryAchievementStatus(c.id); });
      return { configs: configs, status: status };
    } catch (e) { return { configs: [], status: {} }; }
  }

  function readCurrentEvent() {
    var f = facade();
    if (!f) return null; // 演示模式不自动弹事件(可从"更多"里手动触发预览)
    try { return f.queryCurrentEvent ? f.queryCurrentEvent() : null; } catch (e) { return null; }
  }

  function readRates() {
    var runtime = readRuntimeData();
    if (runtime && runtime.incomeRate) {
      return { salaryPerMin: runtime.incomeRate.perMinute, cultivationPerMin: 0 };
    }
    var hud = readHUD() || {};
    /* 每分钟收益: idle 配置的每小时基数 × 职级系数 × 效率 ÷ 60。
       基数与职级系数不直接暴露 — 用快照效率乘以保守基数演示。 */
    var baseSalary = 10 * Math.max(1, hud.careerLevel || 1);
    var baseCult = 5 * Math.max(1, hud.careerLevel || 1);
    return {
      salaryPerMin: (baseSalary * (hud.salaryEfficiency || 1)) / 60,
      cultivationPerMin: (baseCult * (hud.cultivationEfficiency || 1)) / 60,
    };
  }

  /* V5.8: home cards consume one facade-owned, immutable runtime projection. */
  function readRuntimeData() {
    var f = facade();
    if (!f || typeof f.queryRuntimeData !== 'function') return null;
    try { return f.queryRuntimeData(); } catch (e) { return null; }
  }

  /* ═════════════════════════════════════════════════════════
     §3. Commands
     ═════════════════════════════════════════════════════════ */

  function cmd(name) {
    var f = facade();
    var args = Array.prototype.slice.call(arguments, 1);
    if (!f || typeof f[name] !== 'function') {
      console.warn('[overlay] command unavailable:', name);
      return;
    }
    try {
      var r = f[name].apply(f, args);
      if (r && typeof r.then === 'function') {
        r.then(function () { refresh(); }).catch(function (e) { toast(errMsg(e), 'error'); });
      } else if (name === 'cultivate' && r && r.cultivationExp !== undefined) {
        toast('修炼成功，修为 +' + r.cultivationExp, 'success');
        refresh();
      } else {
        refresh();
      }
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  }

  function errMsg(e) { return (e && e.message) ? String(e.message) : '操作失败'; }

  /* 带结果提示的命令 */
  function cmdResult(name, okMsg) {
    var f = facade();
    var args = Array.prototype.slice.call(arguments, 2);
    if (!f || typeof f[name] !== 'function') { console.warn('[overlay] command unavailable:', name); return; }
    try {
      var r = f[name].apply(f, args);
      if (r && r.success === false) toast(r.reason || '操作失败', 'error');
      else toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'success');
      refresh();
    } catch (e) { toast(errMsg(e), 'error'); }
  }

  /* ═════════════════════════════════════════════════════════
     §4. Toast
     ═════════════════════════════════════════════════════════ */

  function toast(msg, type) {
    var box = $('#ToastBox');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'ux-toast' + (type && type !== 'info' ? ' ux-toast--' + type : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () {
      el.classList.add('ux-toast--leaving');
      setTimeout(function () { el.remove(); }, 320);
    }, 2400);
  }

  /* ═════════════════════════════════════════════════════════
     §5. Popup system
     ═════════════════════════════════════════════════════════ */

  function popupLayer() { return $('#PopupLayer'); }

  var _startupWelcomePending = false;
  var _startupWelcomeReadyAt = 0;
  var _startupWelcomeShownInSession = false;
  var _startupWelcomeRetryCount = 0;
  var _startupWelcomeRetryTimer = null;
  var _startupWelcomeDelayTimer = null;
  var _startupWelcomeSessionId = '';
  var _facadeInitialized = false;
  var _activeModalId = null;
  var _activeModalPriority = 0;
  var _modalRedispatchScheduled = false;
  var MODAL_PRIORITY_MAP = {
    S1: 9, PENDING: 8, BATTLE_SKILL: 8, PROMOTION: 7, TUTORIAL_CRITICAL: 6,
    CRITICAL_MESSAGE: 5, WORKPLACE: 4, DAILY: 3, NORMAL_MESSAGE: 2, INFO: 1,
  };
  var MODAL_TRACE_MAX = 120;
  var _modalTrace = [];
  try { window.__MODAL_TRACE__ = _modalTrace; } catch (e) { /* non-browser env */ }

  function recordModalTrace(event, modalId, priority, reason) {
    var entry = {
      ts: Date.now(),
      event: event,
      modalId: modalId || '',
      sessionId: _startupWelcomeSessionId || '',
      priority: typeof priority === 'number' ? priority : (MODAL_PRIORITY_MAP[priority] || 0),
      reason: reason || '',
    };
    _modalTrace.push(entry);
    if (_modalTrace.length > MODAL_TRACE_MAX) _modalTrace.shift();
    return entry;
  }

  function scheduleStartupWelcomeRetry(sessionId, reason) {
    if (_startupWelcomeRetryTimer) return;
    if (_startupWelcomeRetryCount >= 3) {
      recordModalTrace('suppressed', 'startup:welcome', 8, 'retry_exhausted:' + (reason || 'render_failed'));
      _startupWelcomePending = false;
      scheduleModalRedispatch();
      return;
    }
    _startupWelcomeRetryCount += 1;
    recordModalTrace('retry', 'startup:welcome', 8, 'attempt_' + _startupWelcomeRetryCount + ':' + (reason || 'render_failed'));
    _startupWelcomeRetryTimer = setTimeout(function () {
      _startupWelcomeRetryTimer = null;
      if (sessionId !== _startupWelcomeSessionId) return;
      if (_startupWelcomePending) dispatchNextModal();
    }, 500);
  }

  function scheduleModalRedispatch() {
    if (_modalRedispatchScheduled) return;
    _modalRedispatchScheduled = true;
    setTimeout(function () {
      _modalRedispatchScheduled = false;
      dispatchNextModal();
    }, 0);
  }

  function closePopup() {
    var layer = popupLayer();
    var closingId = _activeModalId;
    var closingPriority = _activeModalPriority;
    if (layer) layer.innerHTML = '';
    _activeModalId = null;
    _activeModalPriority = 0;
    if (closingId) recordModalTrace('closed', closingId, closingPriority, 'closePopup');
    _adTimer && clearInterval(_adTimer); _adTimer = null;
    // V7.0 修复：弹窗层被清空时通知 V2 模块复位 _v2EventShowing。
    // 此前标志卡死会导致职场事件弹窗永远无法重现（maybeShowV2EventModal
    // 直接 return），并以更高优先级饿死战斗内的技能三选一弹窗，
    // 卡牌引擎在等待技能选择时阻塞所有出牌 → 战斗永久卡死。
    try { if (window.V2UI && typeof window.V2UI.notifyPopupClosed === 'function') window.V2UI.notifyPopupClosed(); } catch (e) { /* 复位失败不阻塞关闭 */ }
    scheduleModalRedispatch();
  }

  function popupOpen() {
    var layer = popupLayer();
    return !!layer && layer.innerHTML !== '';
  }

  function markPresentation(kind) {
    var layer = popupLayer();
    var modal = layer && $('.ux-modal-layer', layer);
    if (modal) modal.setAttribute('data-presentation-kind', kind);
  }

  function incidentIdFromProjection(value) {
    if (!value || typeof value !== 'object') return null;
    if (value.incidentId) return String(value.incidentId);
    if (value.linkedIncidentId) return String(value.linkedIncidentId);
    if (value.eventId && String(value.eventId).indexOf('incident:') === 0) return String(value.eventId).slice(9);
    if (value.entityId && value.entityType === 'incident') return String(value.entityId);
    return null;
  }

  function queryActiveIncident() {
    var f = facade();
    try { return f && f.queryIncidentState ? (f.queryIncidentState() || {}).active : null; } catch (e) { return null; }
  }

  function activeIncidentBattle(incident) {
    var f = facade();
    var battle = null;
    try { battle = f && f.queryBattle ? f.queryBattle() : null; } catch (e) { battle = null; }
    return battle && incident && battle.linkedIncidentId === incident.id ? battle : null;
  }

  function openIncidentHandling(incident) {
    var f = facade();
    var active = queryActiveIncident();
    if (!active || !incident || active.id !== incident.id) {
      toast('这起事故已不在待处理队列中。', 'info');
      return;
    }
    var matchingBattle = activeIncidentBattle(active);
    if (matchingBattle) {
      _screen = 'PROJECT'; _subPage = null;
      fullRefresh();
      return;
    }
    var currentBattle = null;
    try { currentBattle = f && f.queryBattle ? f.queryBattle() : null; } catch (e) { currentBattle = null; }
    if (currentBattle) {
      toast('当前已有其他项目在攻坚，请先完成当前战斗。', 'info');
      return;
    }
    if (!f || typeof f.startBattleRun !== 'function' || typeof f.queryBattleBuildOptions !== 'function') {
      toast('事故处置入口暂不可用，请稍后重试。', 'error');
      return;
    }
    try {
      var builds = f.queryBattleBuildOptions() || [];
      var build = builds[0];
      if (!build || !build.id) throw new Error('没有可用的 Build');
      f.startBattleRun('INCIDENT', build.id, null, active.id);
      toast('已进入' + incidentTypeLabel(active.type) + '处置现场。', 'success');
      _screen = 'PROJECT'; _subPage = null;
      fullRefresh();
    } catch (e) { toast(errMsg(e), 'error'); }
  }

  /*
   * One-shot arbitration over the current canonical Facade projections.
   * Candidates are rebuilt on every pass and are never retained or consumed here;
   * their owning services remain the sole source of truth.
   */
  /* V7.0 P0-2：关键消息 Toast 去重水位（不再自动弹 modal） */
  var _criticalToastLastCount = 0;
  /* V7.0 新玩家安静期：创建完成后的短窗口内不弹职场事件/INFO/DAILY，
     让玩家先看清战斗舞台。S1 事故与离线决策不受影响。 */
  var _prevCreating = false;
  var _homeGraceUntil = 0;
  function creationStillActive() {
    try {
      var f = facade();
      var q = f && f.queryCharacterCreation ? f.queryCharacterCreation() : null;
      return !!(q && q.draft);
    } catch (e) { return false; }
  }
  function dispatchNextModal(requestedAttempt) {
    if (popupOpen()) {
      if (_startupWelcomePending) {
        recordModalTrace('suppressed', 'startup:welcome', 8, 'popup_already_open:' + (_activeModalId || 'unknown'));
      }
      return null;
    }
    var creating = creationStillActive();
    if (_prevCreating && !creating) _homeGraceUntil = Date.now() + 25000;
    _prevCreating = creating;
    var inHomeGrace = Date.now() < _homeGraceUntil;
    var f = facade();
    if (!f || typeof f.queryNextPresentation !== 'function') return null;
    var candidates = [];
    var incidentState = null;
    var decisions = null;
    var workplace = null;
    var canSettle = false;
    var weekend = null;
    var info = null;
    var battle = null;
    var finishedBattle = null;

    try { incidentState = f.queryIncidentState ? f.queryIncidentState() : null; } catch (e) { incidentState = null; }
    try { decisions = f.queryOfflineDecisions ? f.queryOfflineDecisions() : null; } catch (e) { decisions = null; }
    try { workplace = f.queryV2CurrentEvent ? f.queryV2CurrentEvent() : null; } catch (e) { workplace = null; }
    try { canSettle = !!(f.queryCanSettleDay && f.queryCanSettleDay()); } catch (e) { canSettle = false; }
    try {
      var msgBadge = f.queryMessengerBadge ? f.queryMessengerBadge() : null;
      if (msgBadge && msgBadge.hasCritical) {
        // V7.0 P0-2 弹窗治理：关键消息不再强打断（此前每条新事故都重新弹出
        // modal，盖住整个战斗舞台）。降级为一次性 Toast + 📨 图标角标，
        // 玩家点飞剑图标进入 messenger 处理；S1 事故仍保留强打断。
        if (msgBadge.criticalUnread > _criticalToastLastCount) {
          _criticalToastLastCount = msgBadge.criticalUnread;
          toast('📨 事故群/老板私聊有 ' + msgBadge.criticalUnread + ' 条待处理消息，点击右上「飞剑」查看', 'warn');
        }
      } else {
        _criticalToastLastCount = 0;
      }
    } catch (e) { /* messenger badge failure must not block arbitration */ }
    try {
      var clock = f.queryGameClock ? f.queryGameClock() : null;
      var weekendOptions = f.queryWeekendOptions ? f.queryWeekendOptions() : null;
      var weekendChosen = f.queryWeekendChosen ? f.queryWeekendChosen() : true;
      if (clock && clock.isWeekend && !weekendChosen && weekendOptions && weekendOptions.length) weekend = weekendOptions;
    } catch (e) { weekend = null; }
    try { info = f.queryCurrentEvent ? f.queryCurrentEvent() : null; } catch (e) { info = null; }
    try { battle = f.queryBattle ? f.queryBattle() : null; } catch (e) { battle = null; }
    try { finishedBattle = f.queryFinishedBattle ? f.queryFinishedBattle() : null; } catch (e) { finishedBattle = null; }

    var activeIncident = incidentState && incidentState.active;
    var activeBattle = activeIncidentBattle(activeIncident);
    if (activeIncident && activeIncident.severity === 'S1' && !activeBattle) {
      candidates.push({
        id: 'incident:' + activeIncident.id,
        kind: 'S1',
        projection: activeIncident,
        open: function () {
          showDialog('S1 生产事故', '<b>' + escHtml(incidentTypeLabel(activeIncident.type)) + '</b><br>事故仍保留在正式状态中，请立即进入处置流程。', [
            { label: '立即处理', cls: 'gold', onClick: function () { openIncidentHandling(activeIncident); } },
          ], { locked: true });
        },
      });
    }
    /* S2~S4 remain explicit-only: the badge/journey can request them, while
       the automatic loop keeps S1 > pending > workplace arbitration intact. */
    if (activeIncident && activeIncident.severity !== 'S1' && !activeBattle && requestedAttempt && requestedAttempt.kind === 'PENDING') {
      candidates.push({
        id: 'incident:' + activeIncident.id,
        kind: 'PENDING',
        projection: activeIncident,
        open: function () {
          showDialog((activeIncident.severity || '事故') + ' 线上事故', '<b>' + escHtml(incidentTypeLabel(activeIncident.type)) + '</b><br>这是当前唯一的正式事故，请进入处置现场。', [
            { label: '立即处理', cls: 'gold', onClick: function () { openIncidentHandling(activeIncident); } },
          ], { locked: true });
        },
      });
    }
    if (_startupWelcomePending && !_startupWelcomeShownInSession) {
      var sessionSnapshot = _startupWelcomeSessionId;
      candidates.push({
        id: 'startup:welcome', kind: 'PENDING', projection: null,
        open: function () {
          recordModalTrace('requested', 'startup:welcome', 8, 'dispatch');
          if (Date.now() < _startupWelcomeReadyAt) {
            recordModalTrace('queued', 'startup:welcome', 8, 'startup_delay');
            return { status: 'queued', reason: 'startup_delay' };
          }
          var result = showWelcomeBackPopup();
          if (result && result.status === 'shown') {
            _startupWelcomePending = false;
            _startupWelcomeShownInSession = true;
            _startupWelcomeRetryCount = 0;
            recordModalTrace('shown', 'startup:welcome', 8, result.reason || 'rendered');
            return result;
          }
          if (result && result.status === 'skipped') {
            _startupWelcomePending = false;
            recordModalTrace('skipped', 'startup:welcome', 8, result.reason || 'skipped');
            scheduleModalRedispatch();
            return result;
          }
          var failReason = (result && result.reason) || 'render_failed';
          recordModalTrace('render_failed', 'startup:welcome', 8, failReason);
          scheduleStartupWelcomeRetry(sessionSnapshot, failReason);
          return { status: 'render_failed', reason: failReason };
        },
      });
    }
    if (decisions && decisions.session && decisions.session.status === 'PENDING' && decisions.current) {
      candidates.push({ id: 'pending:' + decisions.current.id, kind: 'PENDING', projection: decisions.current, open: showOfflineDecisionPopup });
    }
    /* Promotion/tutorial participate only as an actual current UI attempt. */
    if (requestedAttempt && requestedAttempt.kind === 'PROMOTION') candidates.push(requestedAttempt);
    if (requestedAttempt && requestedAttempt.kind === 'TUTORIAL_CRITICAL') candidates.push(requestedAttempt);
    if (workplace && !inHomeGrace) candidates.push({ id: 'workplace:' + workplace.id, kind: 'WORKPLACE', projection: workplace, open: function () { if (V2) V2.maybeShowV2EventModal(); } });
    if ((canSettle || weekend) && !inHomeGrace) {
      candidates.push({
        id: canSettle ? 'daily:settlement' : 'daily:weekend', kind: 'DAILY', projection: canSettle ? f.queryGameDay() : weekend,
        open: function () { if (V2) { if (canSettle) V2.maybeShowSettlementModal(); else V2.maybeShowWeekendModal(); } },
      });
    }
    if ((info || (battle && battle.skillOffers && battle.skillOffers.length) || finishedBattle) && !inHomeGrace) {
      candidates.push({
        id: info ? 'info:' + info.id : 'info:battle', kind: 'INFO', projection: info || finishedBattle || battle,
        open: function () { if (info) maybeShowEventPopup(); else maybeShowBattleModals(); },
      });
    }
    /* V7.0：战斗内升级三选一单独以 BATTLE_SKILL(8) 级别参选 — 引擎阻塞所有
       出牌等待选择，此前挂 INFO(1) 会被职场事件(4)永久饿死导致战斗卡死。 */
    if (battle && battle.skillOffers && battle.skillOffers.length) {
      candidates.push({
        id: 'battle-skill:' + battle.runId, kind: 'BATTLE_SKILL', projection: battle,
        open: function () { maybeShowBattleModals(); },
      });
    }
    if (requestedAttempt && requestedAttempt.id !== 'pending:manual' && requestedAttempt.kind !== 'PROMOTION' && requestedAttempt.kind !== 'TUTORIAL_CRITICAL') candidates.push(requestedAttempt);

    var selected = f.queryNextPresentation(candidates);
    if (!selected) return null;
    var selectedPriority = MODAL_PRIORITY_MAP[selected.kind] || 0;
    if (selected.id !== 'startup:welcome') {
      recordModalTrace('requested', selected.id, selectedPriority, 'dispatch');
    }
    var openResult = selected.open();
    if (selected.id === 'startup:welcome' && (!openResult || openResult.status !== 'shown')) {
      return null;
    }
    _activeModalId = selected.id;
    _activeModalPriority = selectedPriority;
    if (selected.id !== 'startup:welcome') {
      recordModalTrace('shown', selected.id, selectedPriority, 'rendered');
    }
    markPresentation(selected.kind);
    return selected.projection || null;
  }

  /* 通用对话框 */
  /* 通用对话框
     opts: { locked: 'true' 时遮罩层压住底部导航，必须通过按钮处理（S1/确认类） } */
  function showDialog(title, bodyHtml, actions, opts) {
    var layer = popupLayer();
    if (!layer) return;
    var locked = opts && opts.locked;
    var btns = (actions || []).map(function (a, i) {
      return '<button class="ux-btn ux-btn--' + (a.cls || 'gray') + ' ux-btn--md" data-idx="' + i + '">' + escHtml(a.label) + '</button>';
    }).join('');
    layer.innerHTML =
      '<div class="ux-modal-layer"' + (locked ? ' data-locked="1"' : '') + '>' +
        '<div class="ux-popup ux-dialog">' +
          '<div class="ux-popup-card">' +
            '<div class="ux-dialog-title">' + escHtml(title) + '</div>' +
            '<div class="ux-dialog-body">' + bodyHtml + '</div>' +
            '<div class="ux-dialog-actions">' + btns + '</div>' +
          '</div>' +
          (locked ? '' : '<button class="ux-close ux-popup-float-close" data-action="popupDismiss" title="关闭">✕</button>') +
        '</div>' +
      '</div>';
    $$('.ux-dialog-actions .ux-btn', layer).forEach(function (b) {
      b.addEventListener('click', function () {
        var a = (actions || [])[Number(b.dataset.idx)];
        closePopup();
        if (a && a.onClick) a.onClick();
      });
    });
  }

  /* 随机事件弹窗 */
  var _dismissedEventId = null;
  var _dismissedAt = 0;

  function maybeShowEventPopup() {
    if (popupOpen()) return;
    var ev = readCurrentEvent();
    if (!ev) return;
    if (ev.id === _dismissedEventId && Date.now() - _dismissedAt < 60000) return;

    var f = facade();
    var optionsHtml;
    if (ev.type === 'CHOICE' && Array.isArray(ev.choices) && ev.choices.length) {
      optionsHtml = '<div class="ux-event-options">' + ev.choices.map(function (c, i) {
        var eff = c.effects ? effectText(c.effects) : '<span style="color:var(--text-ink-muted)">随机结果</span>';
        var letter = String.fromCharCode(65 + i);
        return '<button class="ux-event-option" data-choice="' + escHtml(c.id) + '">' +
          '<span>' + escHtml(c.text.indexOf(letter) === 0 ? c.text : letter + '. ' + c.text) + '</span>' +
          '<span class="opt-effects">' + eff + '</span></button>';
      }).join('') + '</div>';
    } else {
      optionsHtml =
        '<div class="ux-event-options">' +
          '<div class="ux-event-option" style="justify-content:center">' + effectText(ev.effects) + '</div>' +
          '<button class="ux-btn ux-btn--gold ux-btn--md" id="EventOkBtn" style="width:100%">知道了</button>' +
        '</div>';
    }

    var layer = popupLayer();
    layer.innerHTML =
      '<div class="ux-modal-layer">' +
        '<div class="ux-popup">' +
          '<div class="ux-header" style="height:84px;border-radius:16px 16px 0 0;margin:0 -18px 16px">' +
            '<span class="ux-header-title">' + escHtml(ev.title || '随机事件') + '</span>' +
            '<button class="ux-close" id="EventCloseBtn">✕</button>' +
          '</div>' +
          img('event-boss', 'ux-event-boss') +
          '<div class="ux-popup-card" style="margin-top:16px">' +
            '<div class="ux-event-bubble">' + escHtml(ev.description || '') + '</div>' +
            optionsHtml +
          '</div>' +
        '</div>' +
      '</div>';

    $('#EventCloseBtn').addEventListener('click', function () {
      _dismissedEventId = ev.id;
      _dismissedAt = Date.now();
      closePopup();
    });
    $$('.ux-event-option[data-choice]', layer).forEach(function (b) {
      b.addEventListener('click', function () {
        try { f.resolveEventChoice(ev.id, b.dataset.choice); } catch (e) { toast(errMsg(e), 'error'); }
        closePopup();
        toast('选择已确定', 'success');
        refresh();
      });
    });
    var okBtn = $('#EventOkBtn');
    if (okBtn) okBtn.addEventListener('click', function () {
      try { f.resolveEvent(ev.id); } catch (e) { toast(errMsg(e), 'error'); }
      closePopup();
      refresh();
    });
  }

  /* 广告弹窗 — 3 秒模拟播放倒计时后回调 */
  var _adTimer = null;

  function showAdPopup(options) {
    var layer = popupLayer();
    if (!layer) return;
    var seconds = 3;
    layer.innerHTML =
      '<div class="ux-modal-layer" data-locked="1">' +
        '<div class="ux-popup">' +
          '<div class="ux-header" style="height:84px;border-radius:16px 16px 0 0;margin:0 -18px 16px">' +
            '<span class="ux-header-title">广告弹窗</span>' +
            '<button class="ux-close" id="AdCloseBtn">✕</button>' +
          '</div>' +
          '<div class="ux-popup-card">' +
            '<div class="ux-ad-title">看广告获得双倍奖励</div>' +
            img('ad-cow', 'ux-ad-cow') +
            '<div class="ux-ad-status">广告播放中...</div>' +
            '<div class="ux-ad-count" id="AdCount">' + seconds + '</div>' +
            '<div class="ux-ad-note">看完广告可获得双倍奖励</div>' +
            '<div class="ux-ad-actions"><button class="ux-btn ux-btn--gray ux-btn--md" id="AdCancelBtn">取消</button></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      closePopup();
      options.onComplete && options.onComplete();
    }
    function cancel() {
      if (done) return;
      done = true;
      closePopup();
      try { facade() && facade().cancelRewardedAd && facade().cancelRewardedAd(); } catch (e) { /* noop */ }
      options.onCancel && options.onCancel();
    }
    $('#AdCloseBtn').addEventListener('click', cancel);
    $('#AdCancelBtn').addEventListener('click', cancel);
    _adTimer = setInterval(function () {
      seconds -= 1;
      var el = $('#AdCount');
      if (el) el.textContent = String(Math.max(0, seconds));
      if (seconds <= 0) finish();
    }, 900);
  }

  /* 离线收益弹窗 */
  function showOfflinePopup(settlementId) {
    var f = facade();
    if (!f) return;
    var p;
    try { p = f.queryOfflinePreview(settlementId); } catch (e) { return; }
    if (!p || !p.elapsedSeconds || p.elapsedSeconds < 60) return;
    if (f.queryOfflineIsSettled && f.queryOfflineIsSettled(settlementId)) return;

    var layer = popupLayer();
    layer.innerHTML =
      '<div class="ux-modal-layer" data-locked="1">' +
        '<div class="ux-popup">' +
          '<div class="ux-header" style="height:84px;border-radius:16px 16px 0 0;margin:0 -18px 16px">' +
            '<span class="ux-header-title">离线收益窗</span>' +
          '</div>' +
          '<div class="ux-popup-card">' +
            '<div class="ux-off-title">您已离线</div>' +
            '<div class="ux-off-duration">' + fmtDuration(p.elapsedSeconds) + '</div>' +
            '<div class="ux-off-sub">我们为您收集了修炼收益</div>' +
            '<div class="ux-off-rows">' +
              (p.cultivationExp > 0 ? '<div class="ux-off-row">' + icon('cultivation') + '<span class="rn">修为</span><span class="rv">+' + fmtNum(p.cultivationExp) + '</span></div>' : '') +
              (p.salary > 0 ? '<div class="ux-off-row">' + icon('salary') + '<span class="rn">工资</span><span class="rv">+' + fmtNum(p.salary) + '</span></div>' : '') +
              (p.spiritStones > 0 ? '<div class="ux-off-row">' + icon('stone') + '<span class="rn">灵石</span><span class="rv">+' + fmtNum(p.spiritStones) + '</span></div>' : '') +
            '</div>' +
            '<div class="ux-off-cap">离线收益最多累计 8 小时</div>' +
            '<div class="ux-off-actions">' +
              '<button class="ux-btn ux-btn--blue ux-btn--md" id="OffNormalBtn">正常领取</button>' +
              '<button class="ux-btn ux-btn--gold ux-btn--md" id="OffDoubleBtn">看广告 ×2</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    $('#OffNormalBtn').addEventListener('click', function () {
      try {
        var r = f.claimOfflineReward(settlementId);
        toast('离线收益已领取：修为 +' + fmtNum(r.cultivationExp), 'success');
      } catch (e) { toast(errMsg(e), 'error'); }
      closePopup();
      refresh();
    });
    $('#OffDoubleBtn').addEventListener('click', function () {
      showAdPopup({
        onComplete: function () {
          try {
            f.claimOfflineDouble(settlementId, function (ok) {
              toast(ok ? '双倍离线收益已领取！' : '广告未完成，收益保留', ok ? 'success' : 'error');
              refresh();
            });
          } catch (e) { toast(errMsg(e), 'error'); }
        },
      });
    });
  }

  /* 回归欢迎摘要。文案、模拟结果与决策会话全部由 Facade 提供。 */
  function showWelcomeBackPopup() {
    var options = arguments[0];
    var forceReopen = !!(options && options.forceReopen);
    if (_startupWelcomeShownInSession && !forceReopen) {
      return { status: 'skipped', reason: 'already_shown_in_session' };
    }
    var f = facade();
    if (!f || typeof f.prepareWelcomeBackSummary !== 'function') {
      return { status: 'render_failed', reason: 'facade_unavailable' };
    }
    // ULTRA-DEEP（§193 HIGH 修复）：全新玩家（尚无职业/首日未开工）不弹'欢迎回来·离线简报'
    // —— 没有离线期却收到离线收益，认知混乱。仅当玩家已入职（有职业）才展示。
    // V5.8 修正：无 profession 字段的旧档若已有待决策/事故/任务，仍是回归玩家，必须展示
    // 简报（此前一刀切跳过会让老档玩家错过待决策队列——desktop-overlay-dom 回归实测）。
    try {
      var pFresh = f.context && f.context.player;
      var hasRealHistory = pFresh && (
        (pFresh.profession) ||
        ((pFresh.pendingEvents ?? []).length > 0) ||
        ((pFresh.incidents ?? []).length > 0) ||
        ((pFresh.activeTasks ?? []).length > 0) ||
        ((pFresh.assignedTasks ?? []).length > 0) ||
        (pFresh.offlineDecisionSession && pFresh.offlineDecisionSession.status === 'PENDING') ||
        (pFresh.gameDay && pFresh.gameDay.dayIndex > 1)
      );
      if (pFresh && !hasRealHistory) {
        console.log('[UI] fresh player — skip welcome-back popup');
        return { status: 'skipped', reason: 'fresh_player' };
      }
    } catch (e) { /* fallthrough */ }
    var summary;
    try { summary = f.prepareWelcomeBackSummary(); } catch (e) {
      return { status: 'render_failed', reason: 'prepare_summary_error:' + (e && e.message ? e.message : String(e)) };
    }
    if (!summary || !summary.settlementId || !summary.simulation) {
      return { status: 'render_failed', reason: 'invalid_summary' };
    }

    var simulation = summary.simulation;
    var decisions = summary.decisions || {};
    var session = decisions.session;
    var decisionRemaining = session && session.status === 'PENDING'
      ? Math.max(0, session.pendingEventIds.length - session.cursor)
      : 0;
    var pendingCount = Math.max(Number(simulation.pendingDecisionCount) || 0, decisionRemaining);
    /* 离线不足 60 秒且没有待决策内容时不弹简报——没有可领取或决策的事项。 */
    if ((simulation.effectiveSeconds || 0) < 60 && pendingCount === 0) {
      return { status: 'skipped', reason: 'offline_below_60s_and_no_pending' };
    }
    var hasPending = decisionRemaining > 0 && !!decisions.current;
    /* V10.1（QA-BUG-013）：仅当收益未领取且有效时长 > 0 时展示广告双倍入口（已领取则只保留关闭按钮） */
    var canClaimOffline = simulation.effectiveSeconds > 0 &&
      (!f.queryOfflineIsSettled || !f.queryOfflineIsSettled(summary.settlementId));
    var policyLabels = { NORMAL: '均衡', SAFE: '稳健', GRINDER: '卷王', SLACKER: '摸鱼' };
    var summaryRows = '' +
      '<div class="ux-welcome-summary-row"><span>有效时长</span><b>' + fmtDuration(simulation.effectiveSeconds) + (simulation.capped ? '（已封顶）' : '') + '</b></div>' +
      '<div class="ux-welcome-summary-row"><span>托管策略</span><b>' + escHtml(policyLabels[simulation.policyUsed] || simulation.policyUsed) + '</b></div>' +
      '<div class="ux-welcome-summary-row"><span>基础收益</span><b>工资 +' + fmtNum(simulation.salary) + ' · 修为 +' + fmtNum(simulation.cultivation) + ' · 灵石 +' + fmtNum(simulation.spiritStones) + '</b></div>' +
      '<div class="ux-welcome-summary-row"><span>离线活动</span><b>工作 ' + fmtDuration(simulation.workSeconds) + ' · 摸鱼 ' + fmtDuration(simulation.fishingSeconds) + ' · 修炼 ' + fmtDuration(simulation.cultivatingSeconds) + '</b></div>' +
      '<div class="ux-welcome-summary-row"><span>加班</span><b>' + fmtDuration(simulation.overtimeSeconds) + '</b></div>' +
      '<div class="ux-welcome-summary-row"><span>自动处理</span><b>事件 ' + fmtNum(simulation.eventsAutoResolved) + ' · 任务 ' + fmtNum(simulation.tasksCompleted) + '</b></div>' +
      '<div class="ux-welcome-summary-row"><span>待你决策</span><b>' + fmtNum(pendingCount) + ' 项</b></div>' +
      '<div class="ux-welcome-summary-row"><span>新增事故</span><b>' + fmtNum(simulation.incidentsRaised) + ' 起</b></div>';
    var layer = popupLayer();
    if (!layer) {
      return { status: 'render_failed', reason: 'popup_layer_missing' };
    }
    try {
      layer.innerHTML =
      '<div class="ux-modal-layer">' +
        '<div class="ux-popup ux-welcome-popup">' +
          '<div class="ux-header" style="height:84px;border-radius:16px 16px 0 0;margin:0 -18px 16px">' +
            '<span class="ux-header-title">欢迎回来，牛马</span>' +
          '</div>' +
          '<div class="ux-welcome-scroll">' +
            '<div class="ux-popup-card">' +
              '<div class="ux-welcome-title">离线工作简报</div>' +
              '<div class="ux-welcome-line">' + escHtml(summary.welcomeLine.text) + '</div>' +
              '<div class="ux-welcome-summary">' + summaryRows + '</div>' +
      (welcomeMessengerLine(summary) || '') +
              '<div class="ux-welcome-policies">' +
                Object.keys(policyLabels).map(function (policy) {
                  return '<button class="ux-welcome-policy' + (simulation.policyUsed === policy ? ' is-active' : '') + '" data-policy="' + policy + '">' + policyLabels[policy] + '</button>';
                }).join('') +
              '</div>' +
              '<div class="ux-welcome-note">托管策略变更将在下次回归时生效；高风险破事仍由你亲自处理。</div>' +
              /* V10.1（QA-BUG-013 接线）：广告双倍领取入口接入唯一可达的启动简报流。
                 领取语义与 Cocos OFFLINE_REWARD 弹窗一致：广告未完成不发放，回落普通领取。
                 金色=广告增益（修仙装饰色），蓝色=正常领取（主视觉色），层级清晰。 */
              (canClaimOffline
                ? '<button class="ux-btn ux-btn--gold ux-btn--md ux-welcome-double" id="WelcomeDoubleBtn">📺 看广告 ×2 领取</button>' +
                  '<div class="ux-welcome-double-note">看完广告可获双倍收益；中途取消不发放，可正常领取</div>'
                : '') +
              '<button class="ux-btn ux-btn--blue ux-btn--md ux-welcome-continue" id="WelcomeContinueBtn">' + (hasPending ? '领取并处理破事' : '继续上班') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

  /* V5：欢迎简报的飞剑传书摘要行（§94） */
  function welcomeMessengerLine(summary) {
    var f = facade();
    if (!f || typeof f.queryMessengerBadge !== 'function') return '';
    try {
      var messages = (f.context.player.messages ?? []);
      var away = summary.simulation && summary.simulation.effectiveSeconds ? summary.simulation.effectiveSeconds : 0;
      var received = messages.filter(function (m) { return away > 0; }).length;
      if (received <= 0) return '';
      return '<div class="ux-welcome-line" style="margin-top:10px">📨 离线期间飞剑传书已抵达 ' + received +
        ' 条；重要破事已进入待决策队列，S1 永远优先。</div>';
    } catch (e) { return ''; }
  }

  $$('.ux-welcome-policy', layer).forEach(function (button) {
      button.addEventListener('click', function () {
        var policy = button.getAttribute('data-policy');
        try {
          f.setAutoPolicy(policy);
          $$('.ux-welcome-policy', layer).forEach(function (candidate) { candidate.classList.remove('is-active'); });
          button.classList.add('is-active');
          toast('托管策略已保存，下次回归生效', 'success');
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
    $('#WelcomeContinueBtn').addEventListener('click', function () {
      try {
        if ((!f.queryOfflineIsSettled || !f.queryOfflineIsSettled(summary.settlementId)) && simulation.effectiveSeconds > 0) {
          f.claimOfflineReward(summary.settlementId);
          toast('离线收益已领取', 'success');
        }
      } catch (e) {
        /* 领取失败（如离线时长过短）也必须关闭简报，绝不能把玩家卡在启动弹窗里 */
        toast(errMsg(e), 'error');
      }
      closePopup();
      refresh();
    });
    /* V10.1（QA-BUG-013）：广告 ×2 领取。走 claimOfflineDouble（RewardProvider 边界，
       服务层自带 isSettled/double 集合/in-flight 三重防重 + 异步回调后二次校验 + 失败事务回滚）。
       广告取消/失败：回落普通领取（与 Cocos OFFLINE_REWARD 弹窗同语义），绝不发放未完成的奖励。 */
    var doubleBtn = $('#WelcomeDoubleBtn');
    if (doubleBtn) doubleBtn.addEventListener('click', function () {
      showAdPopup({
        onComplete: function () {
          try {
            f.claimOfflineDouble(summary.settlementId, function (ok) {
              if (!ok) {
                try {
                  f.claimOfflineReward(summary.settlementId);
                  toast('广告未完成，已领取普通收益', 'warning');
                } catch (e2) { toast(errMsg(e2), 'error'); }
              } else {
                toast('双倍离线收益已领取！', 'success');
              }
              closePopup();
              refresh();
            });
          } catch (e) {
            toast(errMsg(e), 'error');
            closePopup();
            refresh();
          }
        },
        onCancel: function () {
          /* 取消不发放。广告弹窗与简报共用弹窗层，cancel 已清空整层——重建简报，玩家仍可正常领取。 */
          showWelcomeBackPopup({ forceReopen: true });
        },
      });
    });
    } catch (e) {
      return { status: 'render_failed', reason: 'dom_render_error:' + (e && e.message ? e.message : String(e)) };
    }
    if (!layer.innerHTML || layer.innerHTML.indexOf('ux-welcome-popup') === -1) {
      return { status: 'render_failed', reason: 'dom_empty_after_render' };
    }
    return { status: 'shown', reason: forceReopen ? 'reopened_after_ad_cancel' : 'rendered' };
  }

  /* 按持久游标逐条处理 canonical pendingEvents；关闭后再次打开会从当前游标恢复。 */
  function showOfflineDecisionPopup() {
    var f = facade();
    if (!f || typeof f.prepareOfflineDecisions !== 'function') return;
    var decisions;
    try { decisions = f.prepareOfflineDecisions(); } catch (e) { toast(errMsg(e), 'error'); return; }
    var session = decisions && decisions.session;
    var current = decisions && decisions.current;
    if (!session || session.status !== 'PENDING' || !current) {
      closePopup();
      refresh();
      return;
    }

    var positionText = (session.cursor + 1) + ' / ' + session.pendingEventIds.length;
    var kind = current.eventId.indexOf('incident:') === 0 ? '生产事故' : current.eventId.indexOf('task:') === 0 ? '紧急任务' : '待办决策';
    var actionText = current.eventId.indexOf('incident:') === 0 ? '接手事故' : current.eventId.indexOf('task:') === 0 ? '处理任务' : '确认并继续';
    var overflowText = decisions.overflowSummary
      ? '<div class="ux-welcome-overflow">另有 ' + fmtNum(decisions.overflowSummary.total) + ' 项排队中，将按优先级继续呈现。</div>'
      : '';
    var layer = popupLayer();
    layer.innerHTML =
      '<div class="ux-modal-layer" data-locked="1">' +
        '<div class="ux-popup ux-welcome-popup">' +
          '<div class="ux-header" style="height:84px;border-radius:16px 16px 0 0;margin:0 -18px 16px">' +
            '<span class="ux-header-title">处理破事</span>' +
          '</div>' +
          '<div class="ux-welcome-scroll">' +
            '<div class="ux-popup-card ux-welcome-decision">' +
              '<div class="ux-welcome-position">' + positionText + '</div>' +
              '<div class="ux-welcome-decision-kind">' + escHtml(kind) + ' · ' + escHtml(current.priority) + '</div>' +
              '<div class="ux-welcome-decision-id">' + escHtml(current.eventId) + '</div>' +
              '<div class="ux-welcome-decision-action">当前行动：' + escHtml(actionText) + '</div>' +
              overflowText +
              '<button class="ux-btn ux-btn--gold ux-btn--md ux-welcome-continue" data-offline-decision-action>' + escHtml(actionText) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    $('[data-offline-decision-action]', layer).addEventListener('click', function () {
      try {
        var result = f.performOfflineDecision(current.id);
        if (!result || !result.success) toast('该事项状态已变化，正在恢复进度', 'error');
        closePopup();
        refresh();
      } catch (e) { toast(errMsg(e), 'error'); }
    });
  }

  /* ═════════════════════════════════════════════════════════
     §6. Page renderers
     ═════════════════════════════════════════════════════════ */

  /* ── 6a-0. 职业选择（V5.5 §12：选择你的牛马道途） ── */

  function professionSelected() {
    var f = facade();
    if (!f || typeof f.isProfessionSelected !== 'function') return true;
    try { return f.isProfessionSelected(); } catch (e) { return true; }
  }

  function renderProfessionSelect() {
    var f = facade();
    var views = f && typeof f.queryProfessions === 'function' ? (function () { try { return f.queryProfessions(); } catch (e) { return []; } })() : [];
    var cards = views.map(function (p) {
      var locked = p.locked;
      return '<button class="ux-prof-card ux-prof-card--' + escHtml(p.color) + (locked ? ' is-locked' : '') +
        '" data-choose-profession="' + escHtml(p.id) + '"' + (locked ? ' disabled' : '') + '>' +
        '<span class="pc-name">' + escHtml(p.name) + '</span>' +
        '<span class="pc-title">【' + escHtml(p.title) + '】</span>' +
        '<span class="pc-desc">' + escHtml(p.description) + '</span>' +
        '<span class="pc-traits">' + p.traits.map(function (t) { return '<i>' + escHtml(t) + '</i>'; }).join('') + '</span>' +
        (locked ? '<span class="pc-lock">敬请期待</span>' : (p.selected ? '<span class="pc-lock">当前职业</span>' : '')) +
      '</button>';
    }).join('');
    return '<div class="ux-prof-select">' +
      '<div class="ux-prof-head">选择你的牛马道途</div>' +
      '<div class="ux-prof-sub">职业决定你的怪物、技能、任务与 Build。选定后本轮不可更换。</div>' +
      '<div class="ux-prof-grid">' + cards + '</div>' +
      '<div class="ux-prof-note">检测到你多年搬砖经验，默认觉醒：Java后端·代码剑修。可免费更换一次。</div>' +
    '</div>';
  }

  /* ── 6a-1. 今日修仙目标（V5.5 §86~§94：Journey Guide / NextGoal） ── */

  function journeyGuideHtml() {
    var f = facade();
    if (!f || typeof f.queryNowGoal !== 'function') return '';
    var goals = [];
    try { goals = f.queryGoals() || []; } catch (e) { return ''; }
    var now = goals[0];
    var hookHtml = '';
    if (f && typeof f.queryTomorrowHook === 'function') {
      var hook = '';
      try { hook = f.queryTomorrowHook() || ''; } catch (e) { hook = ''; }
      if (hook) hookHtml = '<div class="ux-tomorrow-hook"><span class="th-label">明日预告</span>' + escHtml(hook) + '</div>';
    }
    if (!now) return hookHtml;
    var activeIncident = null;
    try { activeIncident = f && f.queryIncidentState ? (f.queryIncidentState() || {}).active : null; } catch (e) { activeIncident = null; }
    var incidentGoal = !!(activeIncident && now.action === 'goto' && String(now.page || '').toUpperCase() === 'HOME');
    var attrs = now.action === 'select'
      ? 'data-select-action="WORK"'
      : (incidentGoal ? 'data-action="openPending"' : (now.page ? 'data-goto-page="' + escHtml(now.page) + '"' : ''));
    var incidentLabel = activeIncident ? incidentTypeLabel(activeIncident.type) : '';
    var goalText = incidentGoal ? ('🔴 ' + escHtml(activeIncident.severity || '事故') + '线上事故：' + escHtml(incidentLabel)) : escHtml(now.text);
    var goalBody = '<span class="jg-icon">' + now.icon + '</span>' +
      '<span class="jg-main"><b>' + goalText + '</b><i>' + escHtml(now.sub) + '</i></span>' +
      '<span class="jg-btn">' + escHtml(now.btn) + ' ›</span>';
    /* OVERNIGHT §8: 次目标最多 2 条 — 主目标唯一，次目标可点击 */
    var secondary = goals.slice(1, 3).map(function (g) {
      var sAttrs = g.action === 'goto' && g.page ? ' data-goto-page="' + escHtml(g.page) + '"' : '';
      var sBody = '<span class="jg-icon">' + g.icon + '</span>' +
        '<span class="jg-main"><b>' + escHtml(g.text) + '</b></span>' +
        '<span class="jg-btn">' + escHtml(g.btn) + ' ›</span>';
      return sAttrs
        ? '<button class="ux-journey ux-journey--sec"' + sAttrs + '>' + sBody + '</button>'
        : '<div class="ux-journey ux-journey--sec ux-journey--static">' + sBody + '</div>';
    }).join('');
    var secondaryHtml = secondary ? '<div class="ux-journey-stack">' + secondary + '</div>' : '';
    if (!attrs) return '<div class="ux-journey ux-journey--static">' + goalBody + '</div>' + secondaryHtml + hookHtml;
    return '<button class="ux-journey" ' + attrs + '>' +
      goalBody +
    '</button>' + secondaryHtml + hookHtml;
  }

  var INCIDENT_LABELS = {
    PAYMENT_FAILURE: '支付成功率暴跌', DATABASE_LOCK: '数据库锁表', SLOW_SQL: '慢 SQL 雪崩',
    REDIS_OUTAGE: 'Redis 集群失联', CACHE_AVALANCHE: '缓存雪崩', NGINX_502: 'Nginx 大面积 502',
    DISK_FULL: '磁盘写满', CPU_HIGH: 'CPU 100%', OOM: '内存泄漏 OOM', MESSAGE_BACKLOG: '消息积压',
    CERT_EXPIRED: '证书过期', THIRD_PARTY_FAILURE: '第三方接口故障', BAD_DEPLOY: '错误发布', CONFIG_ERROR: '配置被改错'
  };
  function incidentTypeLabel(type) { return INCIDENT_LABELS[type] || String(type || '线上事故').replace(/[_-]+/g, ' '); }

  /* V6.1：首页晋升进度指引卡片（经营→战斗→晋升闭环） */
  function promotionGoalHtml(hud) {
    var f = facade();
    if (!f) return '';
    var promo = null;
    var kpi = null;
    try { promo = readPromotion(); } catch (e) { promo = null; }
    try { kpi = readKpi(); } catch (e) { kpi = { items: [] }; }
    if (!promo) return '';
    var next = null;
    try { next = readCareerAt(hud.careerLevel + 1); } catch (e) { next = null; }
    var nextName = next ? next.name : '下一阶段';

    // 计算条件满足数
    var totalConds = 0, metConds = 0;
    var reqExp = Math.max(hud.requiredExp || 0, 0);
    if (reqExp > 0) { totalConds++; if (hud.cultivationExp >= reqExp) metConds++; }
    (kpi.items || []).forEach(function (item) { totalConds++; if (item.completed) metConds++; });
    if (totalConds === 0) totalConds = 1; // 防除零
    var pct = Math.floor((metConds / totalConds) * 100);

    // 闭环提示：根据进度推荐下一步
    var loopHint = '';
    if (promo.allowed) {
      loopHint = '🎊 条件已满足，渡劫晋升！';
    } else if (reqExp > 0 && hud.cultivationExp < reqExp) {
      var expGap = reqExp - hud.cultivationExp;
      loopHint = '🧘 还差 ' + fmtNum(expGap) + ' 修为 —— 修炼/合成升级获取';
    } else {
      var unmet = (kpi.items || []).filter(function (item) { return !item.completed; })[0];
      if (unmet) loopHint = '📋 ' + kpiShortLabel(unmet.type) + ' ' + fmtNum(unmet.progress) + '/' + fmtNum(unmet.target);
      else loopHint = '💪 继续搬砖积累实力';
    }

    var barColor = promo.allowed ? '#ffd700' : pct >= 60 ? '#7ec08a' : '#60a5fa';
    var cls = 'ux-promo-goal' + (promo.allowed ? ' is-ready' : '');
    var cta = promo.allowed
      ? '<button class="ux-promo-goal-cta" data-action="promote">渡劫晋升 ›</button>'
      : '<button class="ux-promo-goal-cta ux-promo-goal-cta--locked" data-nav="PROMOTION">查看条件 ›</button>';

    return '<div class="' + cls + '">' +
      '<div class="ux-promo-goal-head">' +
        '<span class="ux-promo-goal-title">🏯 晋升目标：' + escHtml(nextName) + '</span>' +
        '<span class="ux-promo-goal-pct">' + pct + '%</span>' +
      '</div>' +
      '<div class="ux-promo-goal-bar"><div class="ux-promo-goal-fill" style="width:' + pct + '%;background:' + barColor + '"></div></div>' +
      '<div class="ux-promo-goal-hint">' + escHtml(loopHint) + '</div>' +
      '<div class="ux-promo-goal-loop">' +
        '<span class="loop-step">💼 经营</span><span class="loop-arrow">→</span>' +
        '<span class="loop-step">🧘 修炼</span><span class="loop-arrow">→</span>' +
        '<span class="loop-step">⚔️ 战斗</span><span class="loop-arrow">→</span>' +
        '<span class="loop-step is-promo">🏯 晋升</span>' +
      '</div>' +
      cta +
    '</div>';
  }

  /* V5.6 §5.3：Today Capacity Widget */
  function todayCapacityHtml() {
    var f = facade();
    if (!f || typeof f.queryTodayCapacity !== 'function') return '';
    var cap = null;
    try { cap = f.queryTodayCapacity(); } catch (e) { return ''; }
    if (!cap) return '';
    var hm = function (m) { return Math.floor(m / 60) + 'h' + String(Math.round(m % 60)).padStart(2, '0') + 'm'; };
    return '<div class="ux-capacity' + (cap.overload ? ' overload' : '' ) + '">' +
      '<span class="cap-label">今日容量</span>' +
      '<span class="cap-item">剩余工时 <b>' + hm(cap.remainingWorkMinutes) + '</b></span>' +
      '<span class="cap-item">剩余计划 <b>' + hm(cap.remainingPlanMinutes) + '</b></span>' +
      '<span class="cap-item">预计下班 <b>' + cap.projectedOffWorkTime + '</b></span>' +
      (cap.overload ? '<span class="cap-warn">' + escHtml(cap.advice) + '</span>' : '') +
    '</div>';
  }
  /* ── 6a. 首页（方案 B：左右分栏 + 中央时间场景 + 动作选择器 + 动态详情） ── */


  /* V2 UI 桥接（ui-overlay-v2.js） */
  var V2 = null; // 由 initV2Bridge 在注入宿主后赋值（未 init 的 V2UI 缺少 H 工具）

  var _selectedAction = null; // 动作选择器选中项；null = 按当前状态推断默认（§88~§91）
  var _cultivateFx = null;    // 修炼点击反馈 { exp, mind, at }（§140~§143）

  /* 四个玩法入口（§23~§27）：选择器，不是展开器（§28） */
  var HOME_ACTIONS = [
    { id: 'WORK',        label: '努力工作', sub: '工资 +30%',   desc: '推进任务\n获得工资与绩效', emoji: '💼', img: 'task-report',      cls: 'blue' },
    { id: 'FISHING',     label: '带薪摸鱼', sub: '道心恢复',    desc: '公司也为你的\n修仙买单',   emoji: '🐟', img: 'task-fish',        cls: 'green' },
    { id: 'CULTIVATING', label: '修炼一次', sub: '修为 ×2.0',   desc: '引气入体\n提升修为境界',   emoji: '🧘', img: 'promo-cur',        cls: 'gold' },
    { id: 'SOCIAL',      label: '社交划水', sub: '道心逐步恢复', desc: '喝杯咖啡\n和同事聊聊人生', emoji: '🍵', img: 'face-xiaoshimei',  cls: 'purple' },
  ];

  function renderHome() {
    var hud = readHUD();
    if (!hud) return emptyState('⏳', '加载中...', '正在唤醒游戏数据');
    var creationState = null;
    try { creationState = facade() && facade().queryCharacterCreation ? facade().queryCharacterCreation() : null; } catch (e) { creationState = null; }
    if (!professionSelected() && !(creationState && creationState.status === 'BACKFILL_REQUIRED')) return renderProfessionSelect();
    var backfillBanner = creationState && creationState.status === 'BACKFILL_REQUIRED'
      ? '<button class="v59-backfill-banner" data-creation-action="open-backfill"><span>✦ 老友归来：为角色补录天命</span><small>补录只增加新成长字段，不影响既有进度。</small><b>现在补录 ›</b></button>' : '';
    /* P0 首屏重做（竖屏优先）：大数字 → 角色+一键行为 → 合成盘主玩法 → 今日场景 → 详情/目标。 */
    var mergeBoard = '';
    try { mergeBoard = window.__MERGE__ ? window.__MERGE__.boardHtml() : ''; } catch (e) { mergeBoard = ''; }
    /* V5.9-F-Z：主页面可玩性面板（紧凑模式：建议行动/三目标/今日工作摘要）。 */
    var v59fPanel = '';
    try { v59fPanel = window.__V59F__ ? window.__V59F__.homePanelHtml(true) : ''; } catch (e) { v59fPanel = ''; }
    /* V6.3：咸鱼式自动战斗区域（敌人血条+小队+点击攻击+关卡进度）。 */
    var v63Battle = '';
    try { v63Battle = window.__V63__ ? window.__V63__.battleAreaHtml() : ''; } catch (e) { v63Battle = ''; }
    var v63HireMenu = '';
    try { v63HireMenu = window.__V63__ ? window.__V63__.hireMenuHtml() : ''; } catch (e) { v63HireMenu = ''; }
    var v64EquipPanel = '';
    try { v64EquipPanel = window.__V63__ ? window.__V63__.equipPanelHtml() : ''; } catch (e) { v64EquipPanel = ''; }
    var v64GoalsPanel = '';
    try { v64GoalsPanel = window.__V63__ ? window.__V63__.goalsPanelHtml() : ''; } catch (e) { v64GoalsPanel = ''; }
    return '' +
      '<div class="ux-home">' +
        backfillBanner +
        homeTopbarHtml(hud) +
        '<div class="ux-home-main">' +
          homeStatsHtml(hud) +
          v63Battle +
          homeHeroHtml(hud) +
          mergeBoard +
          workSceneHtml(hud) +
          '<div class="ux-home-status" aria-label="今日状态">' +
            v58companyChipHtml() + v57situationChipHtml() + v57fatigueChipHtml() + v58burnoutChipHtml() +
          '</div>' +
          todayCapacityHtml() + journeyGuideHtml() + promotionGoalHtml(hud) + actionDetailHtml(hud) +
          v59fPanel +
          homeRightHtml(hud) +
        '</div>' +
        v63HireMenu +
        v64EquipPanel +
        v64GoalsPanel +
      '</div>';
  }

  /* PC 首页顶栏（§4~§6）：品牌 / 日期·状态 / NPC 动态 / 快捷入口 */
  function homeTopbarHtml(hud) {
    var g = null;
    var f = facade();
    if (f && typeof f.queryGameClock === 'function') { try { g = f.queryGameClock(); } catch (e) { g = null; } }
    var dateText = '';
    var weekName = '';
    var stateText = '准备开工';
    if (g) {
      var nowDate = new Date();
      dateText = (nowDate.getMonth() + 1) + '月' + nowDate.getDate() + '日';
      weekName = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][g.weekday] || '';
      if (g.isWeekend) stateText = '周末';
      else if (g.isWorkingHours) stateText = '上班中';
      else stateText = (g.hour >= 18) ? '已下班' : '未开工';
    }
    var pending = pendingIssueCount();
    /* V10.2 Daily-QA 玩法优化：移动端首页「修炼一次」原埋在折叠线下约 460px，
       核心操作不可直达。顶栏快捷区新增修炼入口（复用委托路由 case 'cultivate'，
       冷却中禁用），让玩家首屏即可修炼。 */
    var cultCd = 0;
    try { cultCd = cooldownOf('cultivate'); } catch (eCd) { cultCd = 0; }
    return '<div class="ux-topbar">' +
      '<div class="ux-brand">' + img('brand-title', 'ux-brand-title') + '</div>' +
      '<div class="ux-topbar-date"><b>' + escHtml(dateText) + '</b><span>' + escHtml(weekName) +
        ' · ' + escHtml(hud.careerName || '') + ' · ' + escHtml(hud.realm || '') + '</span></div>' +
      '<span class="ux-topbar-state' + (g && g.isWorkingHours && !g.isWeekend ? ' is-working' : '') + '">' + escHtml(stateText) + '</span>' +
      '<div class="ux-topbar-npc"><span class="ux-topbar-npc-name">小师妹</span>' +
        '<span class="ux-topbar-npc-line">' + escHtml(npcDynamicLine(hud)) + '</span></div>' +
      (pending > 0 ? '<button class="ux-topbar-pending" data-action="openPending" title="点击处理">🚨 ' + pending + ' 件破事待处理</button>' : '') +
      '<nav class="ux-topbar-shortcuts">' +
        '<button class="ux-shortcut" data-action="cultivate"' + (cultCd > 0 ? ' disabled' : '') + ' title="修炼一次"><span class="sc-ico">⚡</span><span>修炼</span></button>' +
        /* V8.0 V7.1：统一图标集替换 Emoji 主视觉（墨玉描金 ui-icons） */
        '<button class="ux-shortcut" data-action="openMessenger"><img class="sc-ico-img" src="ui-icons/shortcut-sword.png" alt=""><span>飞剑</span>' +
        (messengerBadgeCount() > 0 ? '<span class="ux-shortcut-badge">' + messengerBadgeCount() + '</span>' : '') + '</button>' +
        '<button class="ux-shortcut" data-nav="TASKS"><img class="sc-ico-img" src="ui-icons/shortcut-task.png" alt=""><span>任务</span></button>' +
        '<button class="ux-shortcut" data-nav="PROJECT"><img class="sc-ico-img" src="ui-icons/shortcut-project.png" alt=""><span>项目</span></button>' +
        '<button class="ux-shortcut" data-action="goto" data-page="npc"><img class="sc-ico-img" src="ui-icons/shortcut-social.png" alt=""><span>人际</span></button>' +
        '<button class="ux-shortcut" data-nav="CRAFT"><img class="sc-ico-img" src="ui-icons/shortcut-bag.png" alt=""><span>背包</span></button>' +
        '<button class="ux-shortcut" data-action="settings"><img class="sc-ico-img" src="ui-icons/shortcut-settings.png" alt=""><span>设置</span></button>' +
      '</nav>' +
    '</div>';
  }

  /* P0：首页大数字实时成长条（主刷新循环每秒驱动，数字实时跳动） */
  function homeStatsHtml(hud) {
    var rates = readRates();
    var expReq = hud.requiredExp > 0 ? hud.requiredExp : 0;
    /* V10.2 DEF-009：无修为门槛时不渲染"恒满"进度条（职级 1 起点） */
    var expPct = expReq > 0 ? pct(hud.cultivationExp, expReq) : 0;
    return '<section class="ux-stats">' +
      '<div class="ux-stat ux-stat--main">' +
        '<span class="ux-stat-label">修为</span>' +
        '<b class="ux-stat-value" id="StatCultivation">' + fmtNum(hud.cultivationExp) + '</b>' +
        '<span class="ux-stat-rate">+' + rates.cultivationPerMin.toFixed(1) + '/分 · ' + escHtml(hud.realm) + '</span>' +
        (expReq > 0 ? '<div class="ux-progress"><div class="ux-progress-fill ux-progress-fill--blue" style="width:' + expPct + '%"></div></div>' : '') +
      '</div>' +
      '<div class="ux-stat"><span class="ux-stat-label">工资</span><b>¥' + fmtNum(hud.salary) + '</b><span class="ux-stat-rate">+' + rates.salaryPerMin.toFixed(2) + '/分</span></div>' +
      '<div class="ux-stat"><span class="ux-stat-label">道心</span><b>' + fmtNum(hud.mind) + '<i>/' + fmtNum(hud.maxMind) + '</i></b><span class="ux-stat-rate">心神状态</span></div>' +
      '<div class="ux-stat"><span class="ux-stat-label">绩效</span><b>' + fmtNum(hud.performance) + '</b><span class="ux-stat-rate">KPI ' + hud.kpiCompleted + '/' + hud.kpiTotal + '</span></div>' +
    '</section>';
  }

  /* P0：角色形象 + 一键行为栏（修炼/摸鱼同屏一键；§21~§30 四张动作卡压缩为一键条） */
  function homeHeroHtml(hud) {
    var running = hud.workMode || 'WORK';
    var cd = cooldownOf('cultivate');
    var pose = heroPoseText(running);
    /* V31-T3：独立境界徽章（与职级 realm 区分；待渡劫高亮引导）。 */
    var realmHeroChip = '';
    try {
      var rf = facade();
      var rs = rf && rf.context && rf.context.realm ? rf.context.realm.getState() : null;
      if (rs) {
        var chipCls = rs.status === 'TRIBULATION_PENDING' ? ' ux-hero-realm--pending' : '';
        var chipLabel = rs.status === 'TRIBULATION_PENDING' ? '⚡ ' + rs.name + '·可渡劫' : '🌀 ' + rs.name;
        realmHeroChip = '<button class="ux-hero-link ux-hero-realm' + chipCls + '" data-action="goto" data-page="cultivation">' + chipLabel + '</button>';
      }
    } catch (eRealmChip) { /* 境界系统缺席不阻塞首页 */ }
    return '<section class="ux-hero">' +
      '<div class="ux-hero-char">' +
        '<div class="ux-hero-avatar is-mode-' + running.toLowerCase() + '">' +
          img('home-avatar', 'ux-hero-avatar-img') +
          (pose ? '<span class="ux-hero-pose">' + pose + '</span>' : '') +
        '</div>' +
        '<div class="ux-hero-id">' +
          '<div class="ux-hero-name">' + PLAYER_NAME + '</div>' +
          '<div class="ux-hero-sub">' + escHtml(hud.careerName) + ' Lv.' + hud.careerLevel + ' · ' + escHtml(hud.realm) + '</div>' +
          '<div class="ux-hero-links">' +
            '<button class="ux-hero-link" data-action="goto" data-page="sect">宗门 · ' + escHtml(hud.sectName || '散修') + '</button>' +
            '<button class="ux-hero-link" data-action="openModal" data-modal="evidence">🧾 证据袋</button>' +
            '<button class="ux-hero-link" data-action="goto" data-page="techniques">📖 功法</button>' +
            realmHeroChip +
          '</div>' +
        '</div>' +
        '<button class="ux-hero-cultivate" data-action="cultivate"' + (cd > 0 ? ' disabled' : '') + '>' +
          (cd > 0 ? '冷却 ' + Math.ceil(cd) + 's' : '⚡ 修炼一次') +
        '</button>' +
      '</div>' +
      '<div class="ux-hero-bar" id="HeroModeBar">' + HOME_ACTIONS.map(function (a) {
        var isRunning = a.id === running;
        return '<button type="button" class="ux-hero-action ux-hero-action--' + a.cls + (isRunning ? ' is-running' : '') +
          '" data-action="mode" data-mode="' + a.id + '"' + (isRunning ? ' disabled' : '') + '>' +
          '<span class="ic">' + (a.img ? img(a.img) : a.emoji) + '</span>' +
          '<span class="tx"><b>' + a.label + '</b><i>' + a.sub + '</i></span>' +
          (isRunning ? '<span class="run">✓</span>' : '') +
        '</button>';
      }).join('') + '</div>' +
    '</section>';
  }

  function heroPoseText(mode) {
    return { WORK: '搬砖中', FISHING: '摸鱼中', CULTIVATING: '打坐中', SOCIAL: '划水中' }[mode] || '';
  }

  /* 中栏顶部：办公室场景 + 下班倒计时 + 今日已赚浮层（§12~§20） */
  function workSceneHtml(hud) {
    var f = facade();
    var view = null;
    if (f && typeof f.queryWorkToday === 'function') {
      try { view = f.queryWorkToday(); } catch (e) { view = null; }
    }
    if (!view) return '<section class="ux-work-today ux-scene"><div class="ux-scene-sub">今日工作数据暂不可用，请稍后重试。</div></section>';
    var overtime = f && typeof f.queryOvertime === 'function' ? (function () { try { return f.queryOvertime(); } catch (e) { return null; } })() : null;
    var overtimeStatus = overtime ? { source: overtime.source, status: overtime.status, free: overtime.free } : null;
    if (f && typeof f.queryOvertimeStatus === 'function') {
      try { overtimeStatus = f.queryOvertimeStatus(); } catch (e) { /* retain active-session projection */ }
    }
    var g = f && typeof f.queryGameClock === 'function' ? (function () { try { return f.queryGameClock(); } catch (e) { return null; } })() : null;
    var runtime = readRuntimeData();
    var rates = runtime ? runtime.incomeRate : null;
    var day = f && typeof f.queryGameDay === 'function' ? (function () { try { return f.queryGameDay(); } catch (e) { return null; } })() : null;
    var income = runtime ? runtime.todayEarned : 0;

    var weekend = !!(g && g.isWeekend);
    var hour = g ? g.hour + g.minute / 60 : 12;
    var phase = weekend ? 'free' : hour >= 18 ? 'night' : hour >= 17.4 ? 'dusk' : (hour >= 12 && hour < 14) ? 'noon' : 'day';
    var preOffWork = !weekend && view.countdownMs > 0 && view.countdownMs <= 5 * 60 * 1000;
    var overtimeActive = !!(overtime && overtime.status === 'ACTIVE');

    /* 主标题（§14/§18~§20） */
    var headline;
    if (overtimeActive) {
      headline = '<div class="ux-scene-label">' + (overtime.free ? '免费加班已持续' : '带薪加班已持续') + '</div>' +
        '<div class="ux-scene-count">' + hms((overtime.free ? view.freeOvertimeSeconds : view.overtimeSeconds) || 0) + '</div>' +
        '<div class="ux-scene-sub">工资已经下班了，你还没有。</div>';
    } else if (weekend) {
      headline = '<div class="ux-scene-label">距离周一</div>' +
        '<div class="ux-scene-count">' + hms(timeUntilMondayMs() / 1000) + '</div>' +
        '<div class="ux-scene-sub">肉身自由。修仙不打卡。</div>';
    } else if (view.countdownMs <= 0) {
      headline = '<div class="ux-scene-label">今日工资已经停止增长</div>' +
        '<div class="ux-scene-sub">额外工资 <b>¥0.00</b> —— 先结算今天，再把工位还给夜色。</div>';
    } else {
      var passPct = Math.max(0, Math.min(100, Math.round((view.standardWorkSeconds || 0) / (8 * 3600) * 100)));
      headline = '<div class="ux-scene-label">距离下班还有</div>' +
        '<div class="ux-scene-count" id="WorkTodayCountdown">' + hms(view.countdownMs / 1000) + '</div>' +
        '<div class="ux-scene-sub">今天已熬过去 <b class="ux-scene-pct">' + passPct + '%</b></div>' +
        '<div class="ux-wt-bar"><i style="width:' + passPct + '%"></i></div>';
    }

    /* 今日已赚浮层（§16）：属于场景，不做大卡片 */
    var fishingPaid = view.paidFishingSalary || (day && day.settlementInputs ? day.settlementInputs.paidFishingSalary : 0) || 0;
    var earned = '<div class="ux-scene-earned">' +
      '<span class="lb">今日已赚</span>' +
      '<b>¥' + income.toFixed(2) + '</b>' +
      '<span class="r">+¥' + (rates ? rates.perMinute.toFixed(2) : '0.00') + ' / 分钟</span>' +
      '<span class="r">+¥' + (rates ? rates.perHour.toFixed(2) : '0.00') + ' / 小时</span>' +
      (fishingPaid > 0 ? '<span class="r fishing">🐟 摸鱼入账 ¥' + fishingPaid.toFixed(2) + '</span>' : '') +
    '</div>';

    /* 今日局势 chips（§98~§102）：场景左上，最多 3 + N */
    var chips = '';
    if (V2) {
      var dungeonBanner = V2 && typeof V2.messengerIncidentBannerHtml === 'function' ? V2.messengerIncidentBannerHtml() : '';
      var sit = null;
      try { sit = f && typeof f.queryDailySituation === 'function' ? f.queryDailySituation() : null; } catch (e) { sit = null; }
      if (sit && sit.company) {
        var defs = [sit.company, sit.boss, sit.project, sit.personal].filter(function (d) { return d; });
        var shown = defs.slice(0, 3);
        chips = '<div class="ux-scene-chips">' +
          shown.map(function (d) {
            return '<span class="ux-sit-chip" title="' + escHtml(d.description || '') + '">' + escHtml(d.name) + '</span>';
          }).join('') +
          (defs.length > 3 ? '<span class="ux-sit-chip ux-sit-chip--more" title="' + defs.slice(3).map(function (d) { return escHtml(d.name); }).join('、') + '">+' + (defs.length - 3) + '</span>' : '') +
        '</div>';
      }
    }

    /* 底部操作条（§103~§107）：加班/结算按钮只在对应时段出现 */
    var stripLeft = '<span class="ux-status-ribbon">' + escHtml(homeStatusText(hud)) + '</span>';
    var stripRight = '';
    if (overtime && overtime.status === 'OFFERED') {
      stripRight = '<button class="ux-btn ux-btn--blue ux-btn--sm" data-action="acceptFreeOvertime">接受加班</button>' +
        '<button class="ux-btn ux-btn--gray ux-btn--sm" data-action="declineOvertime">婉拒，准时下班</button>';
    } else if (overtimeActive) {
      stripRight = '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="finishOvertime">结束加班</button>';
    } else if (preOffWork && overtimeStatus && overtimeStatus.status === 'COMPLETED') {
      stripRight = '<button class="ux-btn ux-btn--gray ux-btn--sm" disabled>加班询问已处理</button>';
    } else if (preOffWork) {
      stripRight = '<button class="ux-btn ux-btn--gray ux-btn--sm" data-action="requestFreeOvertime">处理加班询问</button>';
    } else if (!weekend && view.countdownMs <= 0) {
      stripRight = f && typeof f.queryCanSettleDay === 'function' && f.queryCanSettleDay()
        ? '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="doSettle">查看今日结算</button>'
        : '<button class="ux-btn ux-btn--gray ux-btn--sm" disabled>今日已结算</button>';
    } else if (weekend) {
      stripRight = '<button class="ux-btn ux-btn--gray ux-btn--sm" data-action="voluntaryOvertime">主动渡劫（加班 2h）</button>';
    } else {
      stripRight = '<span class="ux-idle-timer">今日工时 <b>' + hms(view.allocatedSeconds || 0) + '</b></span>';
    }

    /* 项目进行中 → 场景横幅入口（首页保持干净，战场在项目页） */
    var battleBanner = '';
    if (f && typeof f.queryBattle === 'function') {
      var run = null;
      try { run = f.queryBattle(); } catch (e) { run = null; }
      if (run) {
        battleBanner = '<button class="ux-scene-battle" data-action="goto" data-page="project">⚔ 项目攻坚中 · 第 ' + (run.wave + 1) + '/' + run.waveTotal +
          ' 波 · Lv' + run.level + ' · 击杀 ' + run.kills + '<span class="arr">进入现场 ›</span></button>';
      }
    }

    /* OVERNIGHT §23：17:30~18:00 风险窗 — "老板正在输入……"（按公司压力概率触发，同一天同一小时只出现一次） */
    var bossTyping = (function () {
      try {
        var f2 = facade(); if (!f2 || !f2.context || !f2.context.clockV2) return '';
        var c2 = f2.context.clockV2;
        if (!c2.isPreOffWorkRiskWindow()) return '';
        var day2 = (f2.context.player.gameDay && f2.context.player.gameDay.dayIndex) || 1;
        var hour2 = new Date(c2.now()).getHours();
        var pressure = 0.45;
        try { var comp = f2.queryCompany ? f2.queryCompany() : null; if (comp && comp.profile) pressure = 0.2 + 0.45 * (comp.profile.projectPressure || 1) / 1.5; } catch (e2) {}
        var h2 = (day2 * 31 + hour2 * 2654435761) % 100;
        if (h2 >= Math.round(pressure * 100)) return '';
        var lines = ['需求要个小改动，很小的。', '今晚能上线吗？', '甲方刚来电话，你细说。', '明天早会你来讲两句。', '在吗？就一句话。'];
        var pick = lines[(day2 * 7 + hour2) % lines.length];
        return '<div class="ux-boss-typing"><em>老板正在输入……</em><i>“' + escHtml(pick) + '”</i></div>';
      } catch (e) { return ''; }
    })();

    return '<section class="ux-work-today ux-scene ux-scene--' + phase + (_cultivateFx && Date.now() - _cultivateFx.at < 2600 ? ' ux-scene--blessing' : '') + '">' +
      chips + earned + dungeonBanner + battleBanner + bossTyping + tutorialHintHtml() +
      '<div class="ux-scene-main">' + headline + '</div>' +
      '<div class="ux-scene-strip">' + stripLeft + '<div class="ux-scene-strip-actions">' + stripRight + '</div></div>' +
    '</section>';
  }

  /* 当前详情面板对应的动作：跟随一键行为栏最后点选/运行中的模式 */
  function selectedActionKey(hud) {
    if (_selectedAction) return _selectedAction;
    var mode = hud.workMode || 'WORK';
    for (var i = 0; i < HOME_ACTIONS.length; i++) if (HOME_ACTIONS[i].id === mode) return mode;
    return 'WORK';
  }

  /* 中栏第三层：动态详情面板（§30~§42），统一 ViewModel 渲染（§127~§129） */
  function actionDetailHtml(hud) {
    var key = selectedActionKey(hud);
    var m = actionDetailModel(key, hud);
    var tags = m.tags.map(function (t) { return '<span class="ux-detail-tag">' + escHtml(t) + '</span>'; }).join('');
    var rewards = m.rewards.map(function (r) {
      return '<span class="ux-detail-reward">' + icon(r[0]) + ' ' + escHtml(r[1]) + ' <b>' + escHtml(r[2]) + '</b></span>';
    }).join('');
    return '<section class="ux-detail ux-detail--' + m.cls + '" data-detail-type="' + key + '">' +
      '<div class="ux-detail-art">' + (m.img ? img(m.img) : m.emoji) + '</div>' +
      '<div class="ux-detail-main">' +
        '<div class="ux-detail-head"><span class="ux-detail-title">' + escHtml(m.title) + '</span>' + tags +
          '<span class="ux-detail-state">' + escHtml(m.stateText) + '</span></div>' +
        '<div class="ux-detail-desc">' + escHtml(m.desc) + '</div>' +
        (m.body ? '<div class="ux-detail-body">' + m.body + '</div>' : '') +
        (rewards ? '<div class="ux-detail-rewards">' + rewards + '</div>' : '') +
      '</div>' +
      '<div class="ux-detail-side">' +
        detailButton(m.primary, 'gold') +
        detailButton(m.secondary, 'blue') +
        (m.note ? '<div class="ux-detail-note">' + escHtml(m.note) + '</div>' : '') +
      '</div>' +
      cultivateFxHtml() +
    '</section>';
  }

  function detailButton(btn, cls) {
    if (!btn) return '';
    if (btn.disabled) {
      return '<button type="button" class="ux-btn ux-btn--gray ux-btn--md" disabled title="' + escHtml(btn.reason || '暂时不可用') + '">' + escHtml(btn.label) + '</button>' +
        (btn.reason ? '<div class="ux-detail-why">' + escHtml(btn.reason) + '</div>' : '');
    }
    var attrs = 'data-action="' + escHtml(btn.action) + '"';
    if (btn.arg != null) attrs += ' data-mode="' + escHtml(btn.arg) + '"';
    if (btn.page != null) attrs += ' data-page="' + escHtml(btn.page) + '"';
    return '<button type="button" class="ux-btn ux-btn--' + (btn.cls || cls) + ' ux-btn--md" ' + attrs + '>' + escHtml(btn.label) + '</button>';
  }

  function tryQuery(name) {
    var f = facade();
    if (!f || typeof f[name] !== 'function') return null;
    try { return f[name](); } catch (e) { return null; }
  }

  function actionDetailModel(key, hud) {
    var mode = hud.workMode || 'WORK';
    var rates = readRates();
    var base = {
      WORK: {
        cls: 'blue', emoji: '💼', img: 'task-report', title: '努力工作', tags: ['事业', '稳定收入'],
        desc: '推进手头任务，工资与绩效稳步入账。老板的目光 +1。',
        rewards: [['salary', '预计工资', '¥' + rates.salaryPerMin.toFixed(2) + '/分'], ['performance', '结算方式', '随任务与事件入账']],
      },
      FISHING: {
        cls: 'green', emoji: '🐟', img: 'task-fish', title: '带薪摸鱼', tags: ['修仙', '道心回复'],
        desc: '摸鱼养性，游刃有余。公司将为本次修仙支付工资。',
        rewards: [['mind', '道心回复', '+36/小时'], ['salary', '带薪收入', '¥' + (rates.salaryPerMin * 0.6).toFixed(2) + '/分']],
      },
      CULTIVATING: {
        cls: 'gold', emoji: '🧘', img: 'promo-cur', title: '修炼一次', tags: ['修仙', '内卷自救'],
        desc: '引气入体，感受仙气流转，在工位上也能突破。道心与天命影响修为收益，冷却结束后可再次修炼。',
        rewards: [['cultivation', '修为收益', '随道心与天命变化']],
      },
      SOCIAL: {
        cls: 'purple', emoji: '🍵', img: 'face-xiaoshimei', title: '社交划水', tags: ['人际', '茶水间'],
        desc: '泡杯茶，和同事交换情报。道心平稳回复，关系靠事件升温。',
        rewards: [['mind', '道心回复', '+24/小时'], ['salary', '带薪收入', '¥' + (rates.salaryPerMin * 0.5).toFixed(2) + '/分']],
      },
    }[key];
    var m = JSON.parse(JSON.stringify(base));
    m.stateText = { WORK: '未在状态', FISHING: '未在状态', CULTIVATING: '可修炼', SOCIAL: '未在状态' }[key];

    if (key === 'WORK') {
      var assigned = tryQuery('queryAssignedTasks');
      var top = assigned && assigned.top && assigned.top[0];
      if (mode === 'WORK') {
        m.stateText = '正在搬砖';
        m.primary = { label: '保持专注', disabled: true, reason: '当前已是工作状态' };
      } else {
        m.primary = { label: '开始工作', action: 'mode', arg: 'WORK' };
      }
      m.secondary = top
        ? { label: '进入项目', action: 'projectEntry' }
        : { label: '看看今日待办', action: 'gotoTasks' };
      m.body = top
        ? '当前塞来的活：<b>' + escHtml(top.title) + '</b>（' + escHtml(top.priority) + ' · ' + escHtml(sourceName(top.source)) + '）'
        : '暂时没人塞活。这是暴风雨前的宁静，警惕。';
      m.note = '工资按 1.3× 结算；道心 -12/小时，注意休息。';
    } else if (key === 'FISHING') {
      var view = tryQuery('queryWorkToday') || {};
      var fishingPaid = view.paidFishingSalary || 0;
      if (mode === 'FISHING') {
        m.stateText = '带薪摸鱼中';
        m.body = '🐟 本次摸鱼已入账 <b>¥' + fishingPaid.toFixed(2) + '</b> · 当前道心 <b>' + fmtNum(hud.mind) + '/' + fmtNum(hud.maxMind) + '</b>';
        m.primary = { label: '收心工作', action: 'mode', arg: 'WORK' };
        m.rewards = [['mind', '本次道心', '持续回复中'], ['salary', '本次工资', '¥' + fishingPaid.toFixed(2)]];
      } else if (hud.mind >= hud.maxMind) {
        m.primary = { label: '开始摸鱼', disabled: true, reason: '道心已满，此刻无需摸鱼' };
      } else {
        m.primary = { label: '开始摸鱼', action: 'mode', arg: 'FISHING' };
      }
      m.secondary = { label: '处理待办', action: 'gotoTasks' };
      m.note = '工资按 0.6× 结算；道心 +36/小时。';
    } else if (key === 'CULTIVATING') {
      var cd = cooldownOf('cultivate');
      if (mode === 'CULTIVATING') m.stateText = '工位悟道中';
      if (cd > 0) {
        m.primary = { label: '冷却中 ' + Math.ceil(cd) + 's', disabled: true, reason: '气息未平，稍候再战' };
      } else {
        m.primary = { label: '开始修炼', action: 'cultivate' };
      }
      m.secondary = mode === 'CULTIVATING'
        ? { label: '修炼中 ×2.0', disabled: true, reason: '挂机修炼状态进行中' }
        : { label: '进入修炼状态', action: 'mode', arg: 'CULTIVATING' };
      m.note = '修炼状态：修为 ×2.0、工资 ×0.3；单击修炼立即结算。';
    } else if (key === 'SOCIAL') {
      var rels = tryQuery('queryNpcViews') || [];
      var best = rels.slice().sort(function (a, b) { return (b.relationship || 0) - (a.relationship || 0); })[0];
      var g = tryQuery('queryGameClock');
      if (mode === 'SOCIAL') {
        m.stateText = '茶水间论道中';
        m.body = rels.length
          ? '在座：' + rels.slice(0, 3).map(function (n) { return escHtml(n.name) + '（' + escHtml(n.stageLabel) + '）'; }).join(' · ')
          : '茶水间只剩你和咖啡机。';
        m.primary = { label: '回到工位', action: 'mode', arg: 'WORK' };
      } else if (g && g.isWeekend) {
        m.primary = { label: '社交划水', disabled: true, reason: '周末没人上班，同事都在闭关' };
      } else {
        m.primary = { label: best ? '找' + best.name + '喝咖啡' : '开始社交划水', action: 'mode', arg: 'SOCIAL' };
      }
      m.secondary = { label: '人际详情', action: 'goto', page: 'npc' };
      m.body = m.body || (rels.length
        ? '今日可交流：' + rels.slice(0, 3).map(function (n) { return escHtml(n.name) + '（' + escHtml(n.stageLabel) + '）'; }).join(' · ')
        : '办公室静悄悄，都在开会。');
      m.note = '道心 +24/小时；人际关系随事件选择变化。';
    }
    return m;
  }

  /* 修炼点击反馈（§140~§143）：详情区轻量 +N 动画，数字由 facade 返回 */
  function cultivateFxHtml() {
    if (!_cultivateFx || Date.now() - _cultivateFx.at >= 4000) return '';
    var chips = '<span class="fx-chip">💧 修为 +' + _cultivateFx.exp + '</span>';
    // V6.1：暴击/连击标记
    if (_cultivateFx.crit) chips += '<span class="fx-chip fx-chip--crit">⚡ 暴击 x' + (_cultivateFx.critMultiplier || 1.5).toFixed(1) + '</span>';
    if (_cultivateFx.combo && _cultivateFx.combo >= 2) chips += '<span class="fx-chip fx-chip--combo">🔥 连击 x' + _cultivateFx.combo + '</span>';
    return '<div class="ux-detail-fx">' + chips + '</div>';
  }

  /* 教程 V2 软引导（桌面桥接）：只读展示当前步骤，文案随服务状态更新，绝不拦截输入 */
  var TUTORIAL_HINTS = {
    WELCOME: '欢迎入职牛马修仙传！白天上班，晚上渡劫——先活过今天。',
    FIRST_WORK: '点「努力工作」开始搬砖，赚取工资与修为。',
    FIRST_FISH: '试试「带薪摸鱼」，公司为你的道心买单。',
    FIRST_CULTIVATE: '点「开始修炼」，工位上也能引气入体。',
    FIRST_TASK: '打开「任务」，接下第一个真实任务。',
  };

  function tutorialHintHtml() {
    var t = null;
    var f = facade();
    if (f && typeof f.queryTutorial === 'function') {
      try { t = f.queryTutorial(); } catch (e) { t = null; }
    }
    if (!t || t.isCompleted) return '';
    var copy = TUTORIAL_HINTS[t.currentStep];
    if (!copy) return '';
    return '<div class="ux-tutorial-hint" data-tutorial-hint data-step="' + escHtml(t.currentStep) + '">' +
      '<span class="tag">新手引导</span><span class="txt">' + escHtml(copy) + '</span></div>';
  }

  /* ── V4 项目战斗（自动攻击引擎的可见层） ── */
  /* V5.5 §15~§25：项目攻坚三栏战斗（左：玩家/中：敌人/右：项目信息 + 底部日志/技能） */
  function battleSkillCn(id) {
    var def = battleSkillDef(id);
    return def ? def.name : id;
  }

  function materialCn(id) {
    var f = facade();
    var name = null;
    if (f && typeof f.queryMaterialName === 'function') {
      try { name = f.queryMaterialName(id); } catch (e) { name = null; }
    }
    return name || id;
  }

  function battleHtml() {
    var f = facade();
    var run = f && typeof f.queryBattle === 'function' ? (function () { try { return f.queryBattle(); } catch (e) { return null; } })() : null;
    if (!run) return '';
    // V5.9-O.2：卡牌战斗权威状态（手牌/能量/意图/状态）
    var BC = window.__BATTLE_CARD__ || null;
    var card = BC && f && typeof f.queryBattleCard === 'function'
      ? (function () { try { return f.queryBattleCard(); } catch (e) { return null; } })() : null;
    var profDef = f && typeof f.queryProfessionDef === 'function' ? (function () { try { return f.queryProfessionDef(); } catch (e) { return null; } })() : null;
    var profName = profDef ? profDef.name + ' · ' + profDef.title : '未觉醒';
    // V5.7：Build / 道法共鸣 / 进化标识（§114）
    var buildName = '';
    var synChips = '';
    var evoChips = '';
    try {
      var builds = f.queryBattleBuildOptions ? f.queryBattleBuildOptions() : [];
      var bDef = builds.filter(function (b) { return b.id === run.buildId; })[0];
      buildName = bDef ? bDef.name : run.buildId;
      var syns = f.querySynergies ? f.querySynergies() : [];
      var activeIds = new Set(run.synergies || []);
      synChips = syns.filter(function (s) { return activeIds.has(s.id); })
        .map(function (s) { return '<span class="ux-bt-syn" title="' + escHtml(s.desc) + '">✦ ' + escHtml(s.name) + '</span>'; }).join('');
      var evoMap = f.querySkillEvolutions ? f.querySkillEvolutions() : {};
      evoChips = (run.evolvedSkills || []).map(function (id) { return '<span class="ux-bt-evo">✧ ' + escHtml(id) + '</span>'; }).join('');
      void evoMap;
    } catch (e) { /* chips best-effort */ }

    // 左栏：玩家
    var hpPct = Math.max(0, Math.min(100, Math.round(run.playerHp / run.playerMaxHp * 100)));
    var playerCol =
      '<div class="ux-bt-col ux-bt-player">' +
        '<div class="ux-bt-label">侠士</div>' +
        '<div class="ux-bt-player-name">' + escHtml(profName) + '</div>' +
        '<div class="ux-bt-player-level">Lv.' + run.level + '<small>' + run.exp + '/' + run.expNext + ' exp</small></div>' +
        '<div class="ux-bt-hpbar"><i style="width:' + hpPct + '%"></i><span>' + Math.round(run.playerHp) + '/' + run.playerMaxHp + '</span></div>' +
        (run.shield > 0 ? '<div class="ux-bt-shield">🛡 护盾 ' + run.shield + '</div>' : '') +
        '<div class="ux-bt-stats">攻 ' + run.attack + ' · 暴击 ' + Math.round((card ? card.player.critChance : run.critChance) * 100) + '%</div>' +
        (BC ? BC.playerStatusHtml(card) : '') +
      '</div>';

    // 中栏：敌人卡 + 飘字容器
    var MECH_CN = { SUMMON: '召唤', RAGE: '蓄怒', ENRAGE: '狂暴', LOCK_SKILL: '封技', ATTACK_SPEED_DEBUFF: '减速', HP_DRAIN: '吞噬', PROMOTE_MINION: '强化爪牙', DODGE: '闪避', BLIND: '致盲', RANDOM: '诡变', LINKED: '互锁', REVIVE: '复生' };
    var enemies = (run.enemies || []).filter(function (e) { return e.hp > 0; }).map(function (e) {
      var pct = Math.max(0, Math.min(100, Math.round(e.hp / e.maxHp * 100)));
      var bossCls = e.tier === 'BOSS' ? ' is-boss' : e.tier === 'ELITE' ? ' is-elite' : '';
      var mech = e.mechanic === 'SLOW' ? ' · 减速' : e.mechanic === 'SUMMON' ? ' · 召唤' : e.mechanic === 'SUMMON_SMALL' ? ' · 召唤' : '';
      // V5.9-N.11 敌人意图上屏:telegraphed 置位的机制即将释放(预警窗口约 2 秒),玩家可提前防御/打断
      var incoming = [];
      if (e.telegraphed) {
        for (var mk in e.telegraphed) { if (e.telegraphed[mk] && MECH_CN[mk]) incoming.push(MECH_CN[mk]); }
      }
      var intentHtml = incoming.length ? '<span class="ux-bt-intent">⚠ 即将 ' + escHtml(incoming.join('/')) + '</span>' : '';
      // V5.9-O.2：卡牌敌人意图（攻击数值/防御/召唤/机制），玩家回合前可见
      var cardIntent = BC && card ? BC.intentHtml(card, e.uid) : '';
      var targetable = BC && BC.isSelecting && BC.isSelecting() ? ' is-targetable' : '';
      return '<div class="ux-bt-enemy' + bossCls + (e.phase2Active ? ' is-phase2' : '') + targetable + '" data-enemy-uid="' + escHtml(e.uid) + '">' +
        '<span class="ux-bt-enemy-face">' + (e.tier === 'BOSS' ? '👹' : e.tier === 'ELITE' ? '👺' : '🐛') + '</span>' +
        '<span class="ux-bt-enemy-name">' + escHtml(e.name) + (e.phase2Active ? '<b class="ux-bt-p2">P2 危</b>' : '') + (bossCls ? ' ⚠' : '') + escHtml(mech) + '</span>' +
        '<span class="ux-bt-enemy-hp"><i style="width:' + pct + '%"></i><em>' + Math.round(e.hp) + '/' + e.maxHp + '</em></span>' +
        intentHtml +
        cardIntent +
        '<span class="ux-float-layer"></span>' +
      '</div>';
    }).join('') || '<div class="ux-bt-clearing">这一波清空了，下一波马上来……</div>';

    // 右栏：项目信息
    var wavePct = Math.round((run.wave / run.waveTotal) * 100);
    var lootRows = [];
    var mats = run.loot ? run.loot.materials : {};
    Object.keys(mats).forEach(function (id) { lootRows.push('📜 ' + escHtml(materialCn(id)) + ' ×' + mats[id]); });
    (run.loot ? run.loot.equipment : []).forEach(function (id) { lootRows.push('🎽 ' + escHtml(materialCn(id))); });
    if (run.loot && run.loot.spiritStones) lootRows.push('💎 灵石 ×' + run.loot.spiritStones);
    var projectCol =
      '<div class="ux-bt-col ux-bt-project">' +
        '<div class="ux-bt-label">项目</div>' +
        '<div class="ux-bt-wavebar"><i style="width:' + wavePct + '%"></i><span>第 ' + (run.wave + 1) + '/' + run.waveTotal + ' 波</span></div>' +
        '<div class="ux-bt-build">Build: ' + escHtml(run.buildId) + '</div>' +
        (run.night ? '<div class="ux-bt-night">🌙 夜班 · 掉落加成</div>' : '') +
        '<div class="ux-bt-kills">击杀 ' + run.kills + '</div>' +
        (lootRows.length ? '<div class="ux-bt-loot">' + lootRows.join('<br>') + '</div>' : '<div class="ux-bt-loot ux-bt-loot--empty">暂无掉落</div>') +
        '<button class="ux-btn ux-btn--gray ux-btn--sm" data-action="abandonBattle">放弃项目</button>' +
      '</div>';

    // 底部：日志 + 卡牌手牌区（V5.9-O.2）/ 旧技能快捷兜底
    var logLines = (run.log || []).slice(-30).map(function (l) { return '<div class="ux-bt-logline">' + escHtml(l) + '</div>'; }).join('');
    var cardPanel = BC ? BC.battlePanelHtml(card) : '';
    var skillBtns = (run.skills || []).slice(0, 4).map(function (id) {
      return '<button class="ux-bt-skill" data-action="battleSkill" data-skill="' + escHtml(id) + '">' + escHtml(battleSkillCn(id)) + '</button>';
    }).join('');
    var skillRow = cardPanel
      ? cardPanel
      : '<div class="ux-bt-skills">' + (skillBtns || '<span class="ux-bt-skill-hint">战斗技能在升级三选一中解锁</span>') + '</div>';
    var tutorial = BC && card ? BC.tutorialHtml() : '';

    return '<section class="ux-battle2">' +
      '<div class="ux-battle2-grid">' +
        playerCol +
        '<div class="ux-bt-col ux-bt-arena"><div class="ux-bt-label">战场</div><div class="ux-bt-enemies">' + enemies + '</div></div>' +
        projectCol +
      '</div>' +
      '<div class="ux-battle2-bottom">' +
        '<div class="ux-bt-buildrow"><span class="ux-bt-build">Build·' + escHtml(buildName) + '</span>' + synChips + evoChips + '</div>' +
        skillRow +
        '<div class="ux-bt-log" id="BattleLog">' + logLines + '</div>' +
        tutorial +
      '</div>' +
    '</section>';
  }


  function maybeShowBattleModals() {
    var f = facade();
    if (!f) return;
    var run = null;
    try { run = f.queryBattle(); } catch (e) { return; }
    // 升级三选一
    if (run && run.skillOffers && run.skillOffers.length && !popupOpen()) {
      var layer = popupLayer();
      if (layer) {
        var opts = run.skillOffers.map(function (id) {
          var def = battleSkillDef(id);
          var name = def ? def.name : null;
          var desc = def ? def.desc : null;
          /* V5.7：进化候选不在技能表——按进化选项解析名/描述 */
          if (!name && f.queryEvolutionOption) {
            var evo = (function () { try { return f.queryEvolutionOption(id); } catch (e) { return null; } })();
            if (evo) { name = evo.name; desc = evo.desc; }
          }
          if (!name) { name = '攻击强化'; desc = '攻击 +3，朴实无华。'; }
          return '<button class="ux-event-option" data-battle-skill="' + escHtml(id) + '"><span>' + escHtml(name) + '</span><span class="opt-effects">' + escHtml(desc) + '</span></button>';
        }).join('');
        layer.innerHTML =
          '<div class="ux-modal-layer" data-locked="1">' +
            '<div class="ux-popup">' +
              '<div class="ux-header" style="height:70px;border-radius:16px 16px 0 0;margin:0 -18px 14px"><span class="ux-header-title">升级！选择你的道</span></div>' +
              '<div class="ux-popup-card"><div class="ux-event-options">' + opts + '</div></div>' +
            '</div>' +
          '</div>';
        $$('.ux-event-option[data-battle-skill]', layer).forEach(function (b) {
          b.addEventListener('click', function () {
            try { f.chooseBattleSkill(b.getAttribute('data-battle-skill')); } catch (e) { toast(errMsg(e), 'error'); }
            closePopup();
          });
        });
      }
      return;
    }
    // 结算弹窗（胜利/败北）
    var done = null;
    try { done = f.queryFinishedBattle(); } catch (e) { done = null; }
    // V5.9-O.2：胜利卡牌奖励选择优先于结算弹窗
    var BC = window.__BATTLE_CARD__ || null;
    if (BC && done && !popupOpen()) {
      var rewardCard = (function () { try { return f.queryBattleCard(); } catch (e) { return null; } })();
      var rewardHtml = BC.rewardModalHtml(rewardCard);
      if (rewardHtml) {
        var rewardLayer = popupLayer();
        if (rewardLayer) {
          rewardLayer.innerHTML = '<div class="ux-modal-layer" data-locked="1">' + rewardHtml + '</div>';
          $$('.ux-bc-card[data-action="battleRewardPick"]', rewardLayer).forEach(function (b) {
            b.addEventListener('click', function () {
              BC.handleRewardPick(b.getAttribute('data-card'));
              closePopup();
            });
          });
          var skipBtn = $('.ux-bc-reward [data-action="battleRewardSkip"]', rewardLayer);
          if (skipBtn) skipBtn.addEventListener('click', function () { BC.handleRewardSkip(); closePopup(); });
          /* V10.2 奖励替换（Transform）：handler 成功后自行 closePopup+refresh，收尾观察器重开新候选弹窗 */
          var transformBtn = $('.ux-bc-reward [data-action="battleRewardTransform"]', rewardLayer);
          if (transformBtn && !transformBtn.disabled) transformBtn.addEventListener('click', function () { BC.handleRewardTransform(); });
        }
        return;
      }
    }
    if (done && !popupOpen() && _battleResultShown !== done.runId) {
      _battleResultShown = done.runId;
      renderProjectOutcome(done);
    }
  }

  /* V5.5 §27~§34：项目阶段结算——标题按结局、掉落中文名、随后跟一个领导/产品决策。 */
  function projectOutcomeCn(id) {
    var f = facade();
    if (f && typeof f.queryMaterialName === 'function') {
      try { return f.queryMaterialName(id); } catch (e) { /* fallthrough */ }
    }
    return id;
  }

  function renderProjectOutcome(done) {
    var f = facade();
    var loot = done.loot || {};
    var lootLines = [];
    Object.keys(loot.materials || {}).forEach(function (m) { lootLines.push('📜 ' + escHtml(projectOutcomeCn(m)) + ' ×' + loot.materials[m]); });
    (loot.equipment || []).forEach(function (eq) { lootLines.push('🎽 ' + escHtml(projectOutcomeCn(eq))); });
    if (loot.spiritStones) lootLines.push('💎 灵石 ×' + loot.spiritStones);
    if (loot.expGained) lootLines.push('💧 修为经验 ×' + loot.expGained);
    var victory = done.status === 'VICTORY';

    /* 决策选项（§29~§34 六种结局方向）：胜利走领导/产品线，失败走补救线。 */
    var decisions = (function () {
      if (f && typeof f.queryPendingProjectDecisions === 'function') {
        try { return f.queryPendingProjectDecisions().map(function (d) { return { id: d.id, label: d.label, fx: { note: d.note } }; }); } catch (e) { return []; }
      }
      return [];
    })();

    var optionHtml = decisions.map(function (d, i) {
      return '<button class="ux-event-option" data-project-decision="' + escHtml(d.id) + '" data-decision-idx="' + i + '">' +
        '<span>' + escHtml(d.label) + '</span>' +
        '<span class="opt-effects">' + escHtml(d.fx.note) + '</span></button>';
    }).join('');

    /* V5.8 §14 Terminal Modal Invariant: DEFEAT/ABORT must always have at least one CTA */
    if (!decisions.length) {
      optionHtml = '<button class="ux-event-option" data-battle-fallback-exit="1">' +
        '<span>返回项目</span><span class="opt-effects">接受结果，继续修仙之路。</span></button>';
      console.warn('[BATTLE_TERMINAL_ACTION_FALLBACK] decisions empty for', done.status, '— injected fallback CTA');
    }

    var title = victory ? '【项目阶段结算】' : '【项目受挫】';
    var flavor = victory ? 'Boss 已被超度，东西落了一地。但项目还没完——' : '败北亦有收获（30% 掉落）。接下来——';
    /* V5.8 P1c 可解释化：本局伤害来源说明（职业/Build/流派词条），全部来自真实聚合 */
    var explainLines = '';
    try {
      var summary = f && typeof f.queryBattleSummary === 'function' ? f.queryBattleSummary() : null;
      if (summary) {
        if (summary.professionName || (summary.buildName && summary.buildName !== summary.runId)) {
          explainLines += '<div class="ux-off-row"><span class="rl">本局阵容</span><span class="rv">' +
            escHtml((summary.professionName ? summary.professionName + ' · ' : '') + (summary.buildName || '')) + '</span></div>';
        }
        (summary.affixSummary || []).forEach(function (af) {
          if (!af || !af.name) return;
          explainLines += '<div class="ux-off-row"><span class="rl">词条</span><span class="rv">' +
            escHtml(af.name) + (af.hitSkills > 0 ? '（命中 ' + af.hitSkills + ' 个技能）' : '（本局未命中）') + '</span></div>';
        });
      }
    } catch (eExplain) { /* 说明缺失不阻塞结算弹窗 */ }
    var explainHtml = explainLines ? '<div class="ux-off-rows" style="margin:8px 0">' + explainLines + '</div>' : '';
    var layer2 = popupLayer();
    if (!layer2) return;
    layer2.innerHTML =
      '<div class="ux-modal-layer" data-locked="1">' +
        '<div class="ux-popup">' +
          '<div class="ux-header" style="height:70px;border-radius:16px 16px 0 0;margin:0 -18px 14px"><span class="ux-header-title">' + title + '</span></div>' +
          '<div class="ux-popup-card">' +
            '<div class="ux-event-bubble">' + escHtml(flavor) + '</div>' +
            explainHtml +
            (lootLines.length ? '<div class="ux-off-rows">' + lootLines.map(function (l) { return '<div class="ux-off-row"><span class="rv">' + l + '</span></div>'; }).join('') + '</div>' : '<div class="ux-agenda-empty">什么都没掉。就当修炼了。</div>') +
            v57BossDropCardsHtml(done) +
            '<div class="ux-event-options">' + optionHtml + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    $$('.ux-event-option[data-project-decision]', layer2).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-decision-idx'));
        var decision = decisions[idx];
        try {
          if (decision && typeof f.resolveProjectDecision === 'function') {
            var r = f.resolveProjectDecision(decision.id);
            toast(r.ok ? (decision.label.slice(0, 22) + '……') : (r.reason || '决策失败'), r.ok ? 'info' : 'error');
          }
          f.clearFinishedBattle();
        } catch (eApply) { toast(errMsg(eApply), 'error'); }
        closePopup();
        refresh();
      });
    });
    /* V5.8 §14: fallback exit CTA (when decisions are empty for DEFEAT/ABORT) */
    $$('[data-battle-fallback-exit]', layer2).forEach(function (btn) {
      btn.addEventListener('click', function () {
        try { f.clearFinishedBattle(); } catch (eClear) { /* ignore */ }
        closePopup();
        refresh();
      });
    });
    v57BindExtra(layer2);
  }

  var _battleResultShown = null;
  var _battleSkillDefs = null;

  function battleSkillDef(id) {
    if (!_battleSkillDefs) {
      var f = facade();
      try { _battleSkillDefs = f && f.queryBattleSkillDefs ? f.queryBattleSkillDefs() : []; } catch (e) { _battleSkillDefs = []; }
    }
    return (_battleSkillDefs || []).filter(function (s) { return s.id === id; })[0] || null;
  }

  function openBuildSelectModal() {
    var f = facade();
    if (!f || typeof f.queryBattleBuildOptions !== 'function') { toast('游戏尚未就绪', 'error'); return; }
    /* V5.7：战斗进行中不允许换 Build 重开 */
    var activeRun = null;
    try { activeRun = f.queryBattle(); } catch (e) { activeRun = null; }
    if (activeRun) { toast('已有进行中的战斗，先完成或放弃它。', 'error'); return; }
    var builds = f.queryBattleBuildOptions() || [];
    var layer = popupLayer();
    if (!layer) return;
    var cards = builds.map(function (b) {
      return '<button class="ux-event-option" data-battle-build="' + escHtml(b.id) + '">' +
        '<span>' + escHtml(b.name) + '</span>' +
        '<span class="opt-effects">' + escHtml(b.desc) + ' · HP ' + b.baseHp + ' · 攻 ' + b.baseAttack + '</span></button>';
    }).join('');
    layer.innerHTML =
      '<div class="ux-modal-layer" data-locked="1">' +
        '<div class="ux-popup">' +
          '<div class="ux-header" style="height:70px;border-radius:16px 16px 0 0;margin:0 -18px 14px"><span class="ux-header-title">选择 Build 进入项目</span></div>' +
          '<div class="ux-popup-card"><div class="ux-event-options">' + cards + '</div>' +
          '<div class="ux-modal-note">5 波推进：普通 → 精英 → Boss。Boss 胜利自动完成当前待办。</div></div>' +
        '</div>' +
      '</div>';
    $$('.ux-event-option[data-battle-build]', layer).forEach(function (b) {
      b.addEventListener('click', function () {
        try {
          f.startBattleRun('PROJECT', b.getAttribute('data-battle-build'));
          closePopup();
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
  }

  /* 右栏（§43~§51）：今日待办 / 飞剑传书 Widget / 最近动态 / 今日生活（购买力+黄历合并） */
  function homeRightHtml(hud) {
    void hud;
    return agendaHtml() + messengerWidgetHtml() + recentTimelineHtml() + todayLifeHtml();
  }

  /* V5 飞剑传书 Widget（§37）：紧凑入口，2 条预览 + 查看，不撑高首页 */
  function messengerWidgetHtml() {
    var f = facade();
    var badge = f && typeof f.queryMessengerBadge === 'function' ? (function () { try { return f.queryMessengerBadge(); } catch (e) { return null; } })() : null;
    if (!badge) return '';
    var previews = '';
    var conversations = f && typeof f.queryConversations === 'function' ? (function () { try { return f.queryConversations(); } catch (e) { return []; } })() : [];
    var withUnread = conversations.filter(function (c) { return c.unreadCount > 0; }).slice(0, 2);
    for (var i = 0; i < withUnread.length; i++) {
      previews += '<div class="ux-msg-preview"><span class="mp-title">' + escHtml(withUnread[i].title) +
        (withUnread[i].unreadCount > 1 ? ' <b>' + withUnread[i].unreadCount + '</b>' : '') +
        '</span><span class="mp-text">' + escHtml(String(withUnread[i].lastPreview || '').slice(0, 30)) + '</span></div>';
    }
    if (!previews) previews = '<div class="ux-msg-preview"><span class="mp-text">灵网安静，无人传书。</span></div>';
    return '<div class="ux-card ux-messenger-widget">' +
      '<div class="ux-card-title">📨 飞剑传书' +
      (badge.totalUnread > 0 ? ' <span class="ux-msg-badge' + (badge.hasCritical ? ' critical' : '') + '">' + badge.totalUnread + '</span>' : '') +
      '<button class="ux-card-more" data-action="openMessenger">查看</button></div>' +
      previews +
    '</div>';
  }

  function homeStatusText(hud) {
    var f = facade();
    var ot = null;
    if (f && typeof f.queryOvertime === 'function') { try { ot = f.queryOvertime(); } catch (e) { ot = null; } }
    if (ot && ot.status === 'ACTIVE') return ot.free ? '正在免费燃烧生命...' : '带薪奋斗中...';
    if (hud.workMode === 'FISHING') return '带薪摸鱼中，道心平稳……';
    if (hud.workMode === 'CULTIVATING') return '工位悟道中……';
    if (hud.workMode === 'SOCIAL') return '茶水间论道……';
    return '正在搬砖，修为渐长……';
  }

  /* 顶栏 NPC 动态（§5）：只显示一句，前缀由顶栏名牌承担 */
  function npcDynamicLine(hud) {
    var raw = npcRawLine(hud);
    var text = raw.replace(/^小师妹[:：]\s*/, '').replace(/^[“"]|[”"]$/g, '');
    return '“' + text + '”';
  }

  function npcRawLine(hud) {
    var f = facade();
    var g = f && typeof f.queryGameClock === 'function' ? (function () { try { return f.queryGameClock(); } catch (e) { return null; } })() : null;
    var hour = g ? g.hour : 12;
    if (g && g.isWeekend) {
      return ['小师妹：周末的云比周一的好看。', '小师妹：别看手机了，企业群不会自己冒红点。', '小师妹：今天的修炼计划是——躺着。'][dayPick(3)];
    } else if (hour >= 18) {
      return ['小师妹："工资已经下班了，你还没有。"', '小师妹："再不走，保洁阿姨都要赶人了。"', '小师妹："晚风不错，适合御剑（地铁）。"'][dayPick(3)];
    } else if (hour >= 17) {
      return ['小师妹："已经开始偷偷收拾东西。"', '小师妹："不要有人叫我。"', '小师妹："还有一会儿，行吧，我陪你。"'][dayPick(3)];
    } else if (hud.workMode === 'FISHING') {
      return ['小师妹："正在屏蔽产品经理的气息。"', '小师妹："摸鱼是门手艺，你已经是老师傅了。"'][dayPick(2)];
    } else if (hud.workMode === 'CULTIVATING') {
      return ['小师妹："正在和困意斗法。"', '小师妹："肉身在工位，元神已到食堂。"'][dayPick(2)];
    }
    return ['小师妹："正在炼化老板画的大饼。"', '小师妹："还有几个小时，行吧，我陪你。"', '小师妹："今天也要平安下班哦。"'][dayPick(3)];
  }

  /* 角色一句话（§10）：按日轮换的随机角色状态，统一由左栏包引号 */
  function playerQuote(hud) {
    var status = homeStatusText(hud).replace(/\.+$/, '');
    var base = QUOTES[dayPick(QUOTES.length)];
    return (dayPick(2) === 0 ? base : status).replace(/^[“"]|[”"]$/g, '');
  }

  /* 顶栏破事 Badge（§93/§94）：只读各服务投影计数，点击走统一仲裁 */
  function pendingIssueCount() {
    var f = facade();
    if (!f) return 0;
    var n = 0;
    var activeIds = {};
    try {
      var inc = f.queryIncidentState ? f.queryIncidentState() : null;
      if (inc && inc.active && inc.active.id) { activeIds[inc.active.id] = true; n += 1; }
    } catch (e) { /* noop */ }
    try {
      var d = f.queryOfflineDecisions ? f.queryOfflineDecisions() : null;
      if (d && d.session && d.session.status === 'PENDING') {
        var seen = {};
        (d.items || []).concat(d.current ? [d.current] : []).forEach(function (item) {
          var id = item && item.id;
          if (!id || seen[id]) return;
          seen[id] = true;
          var incidentId = incidentIdFromProjection(item);
          if (!incidentId || !activeIds[incidentId]) n += 1;
        });
      }
    } catch (e) { /* noop */ }
    try {
      var workplace = f.queryV2CurrentEvent && f.queryV2CurrentEvent();
      var workplaceIncidentId = incidentIdFromProjection(workplace);
      if (workplace && (!workplaceIncidentId || !activeIds[workplaceIncidentId])) n += 1;
    } catch (e) { /* noop */ }
    return n;
  }

  /* 飞剑传书未读数（顶栏徽标） */
  function messengerBadgeCount() {
    var f = facade();
    if (!f || typeof f.queryMessengerBadge !== 'function') return 0;
    try { return f.queryMessengerBadge().totalUnread; } catch (e) { return 0; }
  }

  function dayPick(mod) {
    var day = 0;
    var f = facade();
    if (f && typeof f.queryGameDay === 'function') { try { day = (f.queryGameDay() || {}).dayIndex || 0; } catch (e) { day = 0; } }
    return (day + new Date().getDate()) % mod;
  }

  /* 实时工资与带薪摸鱼收入全部来自 queryWorkToday / queryGameDay 投影（§10/§11/§123） */

  function timeUntilMondayMs() {
    var now = new Date();
    var next = new Date(now);
    var add = (8 - now.getDay()) % 7 || 7;
    next.setDate(now.getDate() + add);
    next.setHours(9, 0, 0, 0);
    return Math.max(0, next.getTime() - now.getTime());
  }

  /* 今日待办（§45/§46）：3 条 + 全部入口，空态紧凑 */
  function agendaHtml() {
    var runtime = readRuntimeData();
    var data = runtime ? runtime.todo : null;
    var top = data ? data.items.slice(0, 3) : [];
    var overflow = data ? Math.max(0, data.pendingCount - top.length) : 0;
    var prioCls = { P0: 'p0', P1: 'p1', P2: 'p2', P3: 'p3' };
    var items = top.map(function (t) {
      return '<div class="ux-agenda-item' + (t.priority === 'P0' && !t.isFakeP0 ? ' ux-agenda-item--hot' : '') + '">' +
        '<span class="ux-prio ' + (prioCls[t.priority] || 'p3') + '">' + t.priority + '</span>' +
        '<span class="ux-agenda-title" title="' + escHtml(t.title) + '">' + escHtml(t.title) + '</span>' +
        '<span class="ux-agenda-src">' + escHtml(sourceName(t.source)) + '</span>' +
        (t.source === 'BOSS' || t.source === 'COLLEAGUE' || t.source === 'PRODUCT' || t.source === 'TEST' || t.source === 'CLIENT' || t.source === 'INCIDENT' || t.source === 'SYSTEM' ? '<button class="ux-agenda-btn" data-action="assignedDone" data-id="' + t.id + '" title="完成">✓</button><button class="ux-agenda-btn ux-agenda-btn--no" data-action="assignedRefuse" data-id="' + t.id + '" title="拒绝/搁置">✕</button>' : '') +
        '</div>';
    }).join('');
    if (!items) items = '<div class="ux-agenda-empty">暂时没有待处理事项。去接任务，让今天开始运转。</div>';
    return '<div class="ux-card ux-agenda"><div class="ux-card-title">今日待办' +
      (overflow > 0 ? ' <span class="ux-agenda-more">+' + overflow + ' 件破事</span>' : '') +
      '<button class="ux-card-more" data-action="openModal" data-modal="agenda">全部</button></div>' + items + '</div>';
  }

  function sourceName(src) {
    var map = { BOSS: '老板', COLLEAGUE: '同事', PRODUCT: '产品', TEST: '测试', CLIENT: '客户', INCIDENT: '事故', SYSTEM: '系统' };
    return map[src] || src || '';
  }

  /* 今日生活（§48~§50）：仅展示已发生、已持久化的真实行为。 */
  function todayLifeHtml() {
    var runtime = readRuntimeData();
    var life = runtime ? runtime.life : [];
    var power = life.map(function (it) {
      return '<div class="ux-power-item"><span>' + it.icon + ' ' + escHtml(it.label) + '</span><b>×' + it.count + '</b></div>';
    }).join('') || '<div class="ux-agenda-empty">今天还没有记录生活行为。喝杯咖啡或开始一项工作吧。</div>';
    var options = tryQuery('queryHomeLifeOptions') || [];
    var actions = options.map(function (it) {
      return '<div class="ux-life-option"><button class="ux-btn ux-btn--gray ux-btn--sm" data-action="life" data-life="' + escHtml(it.kind) + '"' +
        (it.available ? '' : ' disabled') + '>' + escHtml(it.label) + ' ¥' + it.price + '</button>' +
        '<span>剩 ' + it.remaining + ' 次 · ' + escHtml(it.effectText) + '</span>' +
        (it.reason ? '<span class="ux59f-life-reason">' + escHtml(it.reason) + '</span>' : '') + '</div>';
    }).join('');
    return '<div class="ux-card ux-life">' +
      '<div class="ux-card-title">今日生活</div>' +
      '<div class="ux-life-power">' + power + '</div>' +
      '<div class="ux-life-actions">' + (actions || '<span>生活服务暂不可用</span>') + '</div>' +
    '</div>';
  }

  /* 最近动态（§47/§58）：最多 4 条，点击看全部 */
  function recentTimelineHtml() {
    var runtime = readRuntimeData();
    var tl = runtime && runtime.activity ? runtime.activity.slice(-4).reverse() : [];
    var items = tl.map(function (entry) {
      var time = new Date(entry.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      var name = entry.text || entry.kind;
      return '<div class="ux-recent-item"><span>' + time + '</span>' + escHtml(name) + '</div>';
    }).join('') || '<div class="ux-agenda-empty">今天尚无可展示的动态。完成任务或作出选择会记录在这里。</div>';
    return '<div class="ux-card ux-recent"><div class="ux-card-title">最近动态<button class="ux-card-more" data-action="openModal" data-modal="timeline">全部</button></div>' + items + '</div>';
  }

  var TIMELINE_NAMES = {
    MEETING: '会议', INCIDENT: '事故处理', MODE_TRANSITION: '切换状态',
  };

  /* ── 首页弹窗（子 Modal 可滚动，§135） ── */
  function openHomeModal(kind) {
    var f = facade();
    var title = '详情';
    var body = '';
    if (kind === 'timeline') {
      title = '今日时间线';
      var activityRuntime = readRuntimeData();
      var tl = activityRuntime && activityRuntime.activity ? activityRuntime.activity.slice().reverse() : [];
      body = tl.length ? '<div class="ux-modal-list">' + tl.map(function (entry) {
        var time = new Date(entry.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        return '<div class="ux-recent-item"><span>' + time + '</span>' + escHtml(entry.text || entry.kind) + '</div>';
      }).join('') + '</div>' : '<div class="ux-agenda-empty">今天还风平浪静。</div>';
    } else if (kind === 'power') {
      title = '今日生活';
      var lifeRuntime = readRuntimeData();
      var lifeItems = lifeRuntime ? lifeRuntime.life : [];
      body = lifeItems.length ? '<div class="ux-modal-list">' + lifeItems.map(function (it) {
        return '<div class="ux-power-item"><span>' + it.icon + ' ' + escHtml(it.label) + '</span><b>×' + it.count + '</b></div>';
      }).join('') + '</div>' : '<div class="ux-agenda-empty">今天还没有记录生活行为。</div>';
    } else if (kind === 'agenda') {
      title = '全部待办';
      var todoRuntime = readRuntimeData();
      var open = todoRuntime ? todoRuntime.todo.items : [];
      body = open.length ? '<div class="ux-modal-list">' + open.map(function (t) {
        return '<div class="ux-agenda-item"><span class="ux-prio ' + (t.priority === 'P0' ? 'p0' : t.priority === 'P1' ? 'p1' : t.priority === 'P2' ? 'p2' : 'p3') + '">' + t.priority + '</span>' +
          '<span class="ux-agenda-title">' + escHtml(t.title) + '</span>' +
          '</div>';
      }).join('') + '</div>' : '<div class="ux-agenda-empty">暂时没有待处理事项。</div>';
    } else if (kind === 'evidence') {
      title = '证据袋';
      var evidence = f && typeof f.queryEvidence === 'function' ? (function () { try { return f.queryEvidence(); } catch (e) { return []; } })() : [];
      body = evidence.length ? '<div class="ux-modal-list">' + evidence.map(function (ev) {
        return '<div class="ux-recent-item"><span class="ux-evidence-type">' + escHtml(ev.type) + '</span>' + escHtml(ev.label) + '</div>';
      }).join('') + '</div><div class="ux-modal-note">证据用于解锁事件选项与复盘定责——它不是库存垃圾。</div>'
        : '<div class="ux-agenda-empty">还没有证据。干活、截图、留痕都会攒下证据。</div>';
    } else {
      return;
    }
    var layer = popupLayer();
    if (!layer) return;
    layer.innerHTML =
      '<div class="ux-modal-layer">' +
        '<div class="ux-popup ux-popup--wide">' +
          '<div class="ux-header" style="height:70px;border-radius:16px 16px 0 0;margin:0 -18px 14px">' +
            '<span class="ux-header-title">' + escHtml(title) + '</span>' +
          '</div>' +
          '<div class="ux-popup-card ux-popup-card--scroll">' + body + '</div>' +
          '<div class="ux-dialog-actions"><button class="ux-btn ux-btn--gray ux-btn--md" data-action="closePopup">关闭</button></div>' +
        '</div>' +
      '</div>';
  }


  /* ── 6b. 任务 ── */

  var _taskTab = 'DAILY';

  function renderTasks() {
    var data = readTasks();
    /* V46：动态推荐目标卡与今日目标领取条统一迁入任务页顶部 */
    var topGuidance = renderNextGoalAdvisorCard();
    var goals = null;
    try { goals = facade() && facade().queryHomeGoals ? facade().queryHomeGoals() : null; } catch (e) { goals = null; }
    if (goals && goals.length) {
      var unclaimedHtml = '';
      for (var gi = 0; gi < goals.length; gi++) {
        if (goals[gi].claimed) continue;
        unclaimedHtml += '<div class="ux91-goal-sub">' +
          '<span>' + escHtml(goals[gi].title || goals[gi].text || '今日目标') + '</span>' +
          '<button class="ux91-goal-claim" data-action="claimGoal" data-kind="' + escHtml(goals[gi].kind) + '">领取</button>' +
        '</div>';
      }
      if (unclaimedHtml) {
        topGuidance += '<div class="ux46-task-goals">' + unclaimedHtml + '</div>';
      }
    }
    var html = topGuidance + '<div class="ux-tabs">' + TASK_TABS.map(function (t) {
      return '<button class="ux-tab' + (_taskTab === t.type ? ' ux-tab--active' : '') + '" data-tasktab="' + t.type + '">' + t.label + '</button>';
    }).join('') + '</div>';
    var taskList = '';

    var configs = (data.configs || []).filter(function (c) { return c.type === _taskTab; });
    var active = (data.active || []).filter(function (t) { return !t.claimed; });
    var activeHere = active.filter(function (t) { return (t.taskType || '') === _taskTab; });
    var activeIds = {};
    active.forEach(function (t) { activeIds[t.taskId] = true; });
    var available = configs.filter(function (c) { return !activeIds[c.id]; });

    if (!activeHere.length && !available.length) {
      return html + emptyState('📋', '暂无任务', '继续修炼，任务会自动出现');
    }

    activeHere.forEach(function (t) {
      var remain = t.completed ? 0 : readRemaining(t.taskId);
      taskList += taskCard(t, remain, true);
    });
    available.forEach(function (c) { taskList += taskCard(c, c.durationSeconds, false); });
    return html + '<div class="ux-task-list">' + taskList + '</div>';
  }

  function taskIcon(taskOrCfg) {
    var sliced = TASK_ICONS[taskOrCfg.taskId || taskOrCfg.id];
    if (sliced) return img(sliced, 'ux-task-icon');
    var emoji = TASK_TYPE_ICONS[taskOrCfg.taskType || taskOrCfg.type] || '📋';
    return '<div class="ux-task-icon" style="display:flex;align-items:center;justify-content:center;font-size:52px">' + emoji + '</div>';
  }

  function taskCard(t, seconds, isActive) {
    var rewards = rewardRows(t);
    var right;
    if (isActive) {
      var done = seconds <= 0;
      right = '<div class="ux-task-right">' +
        (done
          ? '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="claim" data-id="' + escHtml(t.taskId) + '">领取</button>'
          : '<button class="ux-btn ux-btn--gray ux-btn--sm" disabled>' + Math.ceil(seconds) + 's</button>') +
        '<div class="ux-task-timebar"><div class="ux-progress" style="height:18px">' +
          '<div class="ux-progress-fill ux-progress-fill--blue" style="width:' + pct(t.durationSeconds - seconds, t.durationSeconds) + '%"></div>' +
        '</div></div></div>';
    } else {
      right = '<div class="ux-task-right">' +
        '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="start" data-id="' + escHtml(t.id) + '">开始</button>' +
        '<div class="ux-task-duration">' + fmtDuration(seconds) + '</div></div>';
    }
    return '<div class="ux-card ux-task-card">' + taskIcon(t) +
      '<div class="ux-task-info">' +
        '<div class="ux-task-name">' + escHtml(t.name || '任务') + '</div>' +
        '<div class="ux-task-desc">' + escHtml(t.description || '') + '</div>' +
        (rewards ? '<div class="ux-task-rewards">' + rewards + '</div>' : '') +
      '</div>' + right + '</div>';
  }

  function rewardRows(t) {
    var rows = [];
    if (t.rewardCultivation) rows.push(rewardRow('cultivation', '修为', t.rewardCultivation));
    if (t.rewardSalary) rows.push(rewardRow('salary', '工资', t.rewardSalary));
    if (t.rewardPerformance) rows.push(rewardRow('performance', '绩效', t.rewardPerformance));
    if (t.rewardSpiritStones) rows.push(rewardRow('stone', '灵石', t.rewardSpiritStones));
    if (t.rewardMind) rows.push(rewardRow('mind', '道心', t.rewardMind));
    return rows.join('');
  }

  function rewardRow(stat, label, v) {
    var sign = v > 0 ? '+' : '';
    var cls = v > 0 ? 'val-pos' : 'val-neg';
    return '<div class="ux-reward-row">' + icon(stat) + label + ' <span class="' + cls + '">' + sign + v + '</span></div>';
  }

  /* ── 6c. 物品合成 ── */

  var _craftTab = 'pill';

  function renderCraft() {
    var recipes = readRecipes();
    var html = '<div class="ux-tabs">' + CRAFT_TABS.map(function (t) {
      return '<button class="ux-tab' + (_craftTab === t.id ? ' ux-tab--active' : '') + '" data-crafttab="' + t.id + '">' + t.label + '</button>';
    }).join('') + '</div>';

    /* V12-R3：炼丹队列（进行中/可领取）。挂机+离线完成，Clock 权威结算。 */
    try {
      var fq = facade();
      var queue = fq && fq.queryCraftQueue ? fq.queryCraftQueue() : [];
      if (queue.length > 0) {
        html += '<div class="ux-card"><div class="ux-task-name">🔥 丹炉（' + queue.length + '/3）</div>';
        queue.forEach(function (q) {
          var recipe = recipes.filter(function (r) { return r.id === q.recipeId; })[0];
          var name = recipe ? recipe.name : q.recipeId;
          if (q.remainingSeconds > 0) {
            html += '<div class="ux-recipe-desc">⚗ ' + escHtml(name) + ' · 炼制中，剩余 ' + q.remainingSeconds + 's</div>';
          } else {
            html += '<div class="ux-dialog-actions"><span class="ux-recipe-desc" style="display:inline">⚗ ' + escHtml(name) + ' · 已炼成</span>' +
              '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="craftClaim" data-id="' + escHtml(q.recipeId) + '">领取</button></div>';
          }
        });
        html += '</div>';
      }
    } catch (eQueue) { /* 队列视图失败不阻塞配方列表 */ }

    if (_craftTab === 'mat') {
      var hud = readHUD() || {};
      return html +
        '<div class="ux-card"><div class="ux-task-name" style="margin-bottom:10px">💎 灵石</div>' +
        '<div class="ux-reward-row">' + icon('stone') + '持有数量 <span class="val-pos" style="font-size:28px">' + fmtNum(hud.spiritStones) + '</span></div>' +
        '<div class="ux-recipe-desc" style="margin-top:12px">灵石通过挂机收益与任务获得，是炼制丹药法宝的通用耗材。</div></div>' +
        '<div class="ux-card"><div class="ux-task-name" style="margin-bottom:10px">🌿 素材图鉴</div>' +
        '<div style="display:flex;gap:18px">' +
          matTile('mat-herb-a', '聚气草') + matTile('mat-crystal-a', '晶石') + matTile('mat-scroll-a', '功法卷') + matTile('mat-flower-a', '回春花') +
        '</div></div>';
    }

    var list = recipes.filter(function (r) {
      var tab = CRAFT_TABS.filter(function (t) { return t.id === _craftTab; })[0];
      return tab && tab.match(r.id);
    });
    if (!list.length) return html + emptyState('🧪', '暂无配方', '提升职级后解锁更多配方');

    list.forEach(function (r) {
      var check = readCanCraft(r.id);
      var count = readCraftedCount(r.id);
      var mats = CRAFT_MATS[(_craftTab === 'gongfa' && r.id.indexOf('talisman_') === 0) ? 'gongfa' : _craftTab] || CRAFT_MATS.pill;
      var resultImg = CRAFT_RESULT[r.id] || 'item-pill-juqi';
      html += '' +
        '<div class="ux-card ux-recipe-card">' +
          '<div class="ux-recipe-name">' + escHtml(r.name) +
            (count > 0 ? '<span class="ux-recipe-count">已炼 ×' + count + '</span>' : '') + '</div>' +
          '<div class="ux-recipe-flow">' +
            '<div class="ux-mat">' + img(mats[0]) + '<span class="x' + (readHUD() && readHUD().cultivationExp < r.costCultivation ? ' lack' : '') + '">×' + fmtNum(r.costCultivation) + '</span></div>' +
            '<div class="ux-mat">' + img(mats[1]) + '<span class="x' + ((readHUD() && readHUD().spiritStones < r.costSpiritStones) ? ' lack' : '') + '">×' + fmtNum(r.costSpiritStones) + '</span></div>' +
            '<span class="ux-arrow">→</span>' +
            '<div class="ux-recipe-result">' + img(resultImg) + '</div>' +
            '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="' + ((r.durationSeconds || 0) > 0 ? 'craftStart' : 'craft') + '" data-id="' + escHtml(r.id) + '"' + (check.canCraft ? '' : ' disabled') + '>合成</button>' +
          '</div>' +
          '<div class="ux-recipe-desc">' + escHtml(r.description || '') +
            (typeof r.successRate === 'number' ? ' · 成功率' + Math.round(r.successRate * 100) + '% · 品质最高×2.5' : '') +
            (!check.canCraft && check.reason ? ' · <span class="val-neg">' + escHtml(check.reason) + '</span>' : '') +
          '</div>' +
        '</div>';
    });
    return html;
  }

  function matTile(name, label) {
    return '<div class="ux-mat">' + img(name) + '<span class="x" style="font-weight:700">' + label + '</span></div>';
  }

  /* ── 6c-1. 飞剑传书（V5 消息中心，§36：左 30% 会话 / 右 70% 聊天） ── */

  var _messengerActiveConversation = null;
  var _messengerReplyMessageId = null;

  /* ── V6.1 AI NPC 聊天 ── */
  var _aiActiveNpc = null; // 当前选中的AI NPC id
  var _aiMessages = {};    // { npcId: [{role:'user'|'assistant', content, ts}] }
  var _aiSending = false;
  var _aiMode = 'rule';    // 'mnn' | 'rule' (最后一次响应模式)

  var AI_NPCS = [
    { id: 'master', name: '清虚掌门', avatar: '🧙', desc: '高冷导师' },
    { id: 'senior', name: '灵犀师姐', avatar: '👩\u200d🦰', desc: '温柔师姐' },
    { id: 'boss', name: '钱老板', avatar: '👨\u200d💼', desc: '黑心老板' },
    { id: 'assistant', name: '小牛助手', avatar: '🤖', desc: '游戏助手' },
  ];

  function aiNpcById(id) {
    for (var i = 0; i < AI_NPCS.length; i++) if (AI_NPCS[i].id === id) return AI_NPCS[i];
    return null;
  }

  function aiGetMessages(npcId) {
    if (!_aiMessages[npcId]) {
      _aiMessages[npcId] = [];
      // 初始问候（EXE 走 electronAPI；H5 走同源 /ai 代理，浏览器不直连模型端口）
      try {
        if (window.electronAPI && window.electronAPI.ai) {
          window.electronAPI.ai.greeting(npcId).then(function (r) {
            if (r && r.success && r.greeting) {
              _aiMessages[npcId] = [{ role: 'assistant', content: r.greeting, ts: Date.now() }];
            }
          }).catch(function () {});
        } else if (window.fetch) {
          fetch('/ai/greeting?persona=' + encodeURIComponent(npcId)).then(function (resp) {
            return resp.ok ? resp.json() : null;
          }).then(function (r) {
            if (r && r.success && r.greeting) {
              _aiMessages[npcId] = [{ role: 'assistant', content: r.greeting, ts: Date.now() }];
            }
          }).catch(function () {});
        }
      } catch (e) {}
    }
    return _aiMessages[npcId];
  }

  function aiBuildContext() {
    var f = facade();
    var ctx = {};
    try {
      if (f) {
        var hud = readHUD();
        if (hud) {
          ctx.fatigue = hud.fatigue || 0;
          ctx.combo = (window.__GAME_FEEL__ && window.__GAME_FEEL__.combo) ? window.__GAME_FEEL__.combo.count : 0;
        }
        var promo = readPromotion();
        if (promo) ctx.promoAllowed = promo.allowed;
      }
    } catch (e) {}
    return ctx;
  }

  async function aiSendMessage(npcId, text) {
    if (_aiSending) return;
    var msg = String(text || '').trim();
    if (!msg) return;
    _aiSending = true;
    var msgs = aiGetMessages(npcId);
    msgs.push({ role: 'user', content: msg, ts: Date.now() });
    refresh();
    try {
      var r = null;
      if (window.electronAPI && window.electronAPI.ai && window.electronAPI.ai.chat) {
        r = await window.electronAPI.ai.chat(npcId, msg, aiBuildContext());
      } else if (window.fetch) {
        // H5：走 h5-server 同源 /ai 代理（内部转发本地 MNN 或回退规则引擎），
        // 浏览器不直接访问模型端口。
        var aiResp = await fetch('/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ personaId: npcId, message: msg, context: aiBuildContext() }),
        });
        if (aiResp.ok) {
          var aiData = await aiResp.json();
          if (aiData && aiData.reply) r = { success: true, reply: aiData.reply, mode: aiData.mode };
        }
      }
      if (r && r.success && r.reply) {
        _aiMode = r.mode || 'rule';
        msgs.push({ role: 'assistant', content: r.reply, ts: Date.now() });
      } else {
        msgs.push({ role: 'assistant', content: '……(灵网信号不佳)', ts: Date.now() });
      }
    } catch (e) {
      msgs.push({ role: 'assistant', content: '……(灵网信号不佳)', ts: Date.now() });
    }
    _aiSending = false;
    refresh();
  }

  function renderAiChat() {
    var npc = aiNpcById(_aiActiveNpc);
    if (!npc) return '';
    var msgs = aiGetMessages(npc.id);
    var chatHtml = msgs.map(function (m) {
      var t = new Date(m.ts).toTimeString().slice(0, 5);
      if (m.role === 'user') {
        return '<div class="ux-chat-row mine"><span class="ux-chat-sender">我 · ' + t + '</span><span class="ux-chat-bubble">' + escHtml(m.content) + '</span></div>';
      }
      return '<div class="ux-chat-row"><span class="ux-chat-sender">' + escHtml(npc.name) + ' · ' + t + '</span><span class="ux-chat-bubble ux-chat-bubble--ai">' + escHtml(m.content) + '</span></div>';
    }).join('') || '<div class="ux-chat-empty">正在连接灵网……</div>';

    var modeBadge = _aiMode === 'mnn' ? '<span class="ux-ai-mode ux-ai-mode--mnn">MNN-0.3B</span>' : '<span class="ux-ai-mode">本地规则</span>';
    var sendingHtml = _aiSending ? '<div class="ux-chat-typing">' + escHtml(npc.name) + '正在输入……</div>' : '';

    return '<div class="ux-messenger">' +
      '<aside class="ux-messenger-list">' + aiNpcListHtml() + '</aside>' +
      '<section class="ux-messenger-chat">' +
        '<div class="ux-chat-title">' + npc.avatar + ' ' + escHtml(npc.name) + ' <span class="ux-chat-title-sub">' + escHtml(npc.desc) + '</span> ' + modeBadge + '</div>' +
        '<div class="ux-chat-scroll" id="MessengerChatScroll">' + chatHtml + sendingHtml + '</div>' +
        '<div class="ux-chat-footer ux-ai-input-bar">' +
          '<input class="ux-ai-input" id="AiChatInput" type="text" maxlength="200" placeholder="输入消息，回车发送…" autocomplete="off" />' +
          '<button class="ux-ai-send" data-ai-send="' + escHtml(npc.id) + '"' + (_aiSending ? ' disabled' : '') + '>发送</button>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  function aiNpcListHtml() {
    var f = facade();
    var conversations = [];
    if (f && typeof f.queryConversations === 'function') { try { conversations = f.queryConversations(); } catch (e) {} }
    var activeId = _messengerActiveConversation;
    var listHtml = conversations.map(function (c) {
      return '<button class="ux-conv' + (c.id === activeId && !_aiActiveNpc ? ' is-active' : '') +
        (c.unreadCount > 0 ? ' has-unread' : '') + '" data-open-conversation="' + escHtml(c.id) + '">' +
        '<span class="ux-conv-avatar">' + escHtml(c.avatar === 'group' ? '👥' : c.avatar === 'system' ? '📡' : '🧑') + '</span>' +
        '<span class="ux-conv-main"><span class="ux-conv-title">' + escHtml(c.title) + '</span>' +
        '<span class="ux-conv-last">' + escHtml(String(c.lastPreview || '').slice(0, 24)) + '</span></span>' +
        '<span class="ux-conv-side">' + (c.unreadCount > 0 ? '<b class="ux-msg-badge">' + c.unreadCount + '</b>' : '') +
        '<i>' + (c.lastMessageAt ? new Date(c.lastMessageAt).toTimeString().slice(0, 5) : '') + '</i></span>' +
        '</button>';
    }).join('');

    var aiHtml = AI_NPCS.map(function (n) {
      return '<button class="ux-conv ux-conv--ai' + (n.id === _aiActiveNpc ? ' is-active' : '') + '" data-ai-npc="' + escHtml(n.id) + '">' +
        '<span class="ux-conv-avatar">' + n.avatar + '</span>' +
        '<span class="ux-conv-main"><span class="ux-conv-title">' + escHtml(n.name) + '</span>' +
        '<span class="ux-conv-last">' + escHtml(n.desc) + '</span></span>' +
        '<span class="ux-conv-side"><i class="ux-ai-badge">AI</i></span>' +
        '</button>';
    }).join('');

    return listHtml + '<div class="ux-conv-sep">— AI NPC —</div>' + aiHtml;
  }

  function renderMessenger() {
    // V6.1: AI NPC 模式
    if (_aiActiveNpc) return renderAiChat();
    var f = facade();
    if (!f || typeof f.queryConversations !== 'function') return emptyState('📨', '飞剑传书未就绪', '灵网正在接入……');
    var conversations = (function () { try { return f.queryConversations(); } catch (e) { return []; } })();
    if (!_messengerActiveConversation && conversations.length) _messengerActiveConversation = conversations[0].id;
    var activeId = _messengerActiveConversation;
    // V6.1: 列表含 AI NPC 入口
    var listHtml = aiNpcListHtml();

    var messages = activeId ? (function () { try { return f.queryMessages(activeId); } catch (e) { return []; } })() : [];
    var convTitle = (conversations.filter(function (c) { return c.id === activeId; })[0] || {}).title || '';
    var typing = f && typeof f.queryTyping === 'function' ? (function () { try { return f.queryTyping(); } catch (e) { return null; } })() : null;
    var typingHtml = typing && typing.conversationId === activeId ? '<div class="ux-chat-typing">对方正在输入……</div>' : '';
    if (!_messengerReplyMessageId) {
      var pendingMsg = messages.filter(function (m) { return m.options && m.options.length; })[0];
      if (pendingMsg) _messengerReplyMessageId = pendingMsg.id;
    }
    var chatHtml = messages.map(function (m) {
      if (m.recalled) return '<div class="ux-chat-row system"><span class="ux-chat-recall">撤回了一条消息</span></div>';
      var mine = m.content.indexOf('【我】') >= 0;
      var body = escHtml(m.content).replace('【我】', '</span><span class="ux-chat-mine-tag">【我】');
      var replyBlock = '';
      if (m.options && m.options.length && _messengerReplyMessageId === m.id) {
        replyBlock = '<div class="ux-reply-options">' + m.options.map(function (o) {
          return '<button class="ux-reply-option" data-reply="' + escHtml(o.id) + '" data-message="' + escHtml(m.id) + '">' +
            (o.tag ? '<span class="ux-reply-tag">' + escHtml(o.tag) + '</span>' : '') + escHtml(o.text) + '</button>';
        }).join('') + '</div>';
      }
      return '<div class="ux-chat-row' + (mine ? ' mine' : '') + '">' +
        '<span class="ux-chat-sender">' + escHtml(m.senderName) + ' · ' + new Date(m.timestamp).toTimeString().slice(0, 5) + '</span>' +
        '<span class="ux-chat-bubble">' + body + '</span>' + replyBlock + '</div>';
    }).join('') || '<div class="ux-chat-empty">暂无传书。灵网安静。</div>';
    var typingRow = typingHtml;
    return '<div class="ux-messenger">' +
      '<aside class="ux-messenger-list">' + listHtml + '</aside>' +
      '<section class="ux-messenger-chat">' +
        '<div class="ux-chat-title">' + escHtml(convTitle) + '</div>' +
        '<div class="ux-chat-scroll" id="MessengerChatScroll">' + chatHtml + typingRow + '</div>' +
        '<div class="ux-chat-footer" id="MessengerReplyBar">' +
          (_messengerReplyMessageId ? '<span class="ux-reply-hint">选择你的回复：</span>' : '<span class="ux-reply-hint">有飞剑待处理时，回复选项会出现在这里。</span>') +
        '</div>' +
      '</section>' +
    '</div>';
  }

  /* ── 6c-2. 项目（V4 战斗主场，首页只留入口横幅） ── */

  function renderProject() {
    var f = facade();
    var run = f && typeof f.queryBattle === 'function' ? (function () { try { return f.queryBattle(); } catch (e) { return null; } })() : null;
    var html = '<div class="ux-project-page">';
    html += battleHtml();
    if (!run) {
      html += '<div class="ux-card ux-project-intro">' +
        '<div class="ux-task-name">⚔️ 项目攻坚</div>' +
        '<div class="ux-recipe-desc">回合制卡牌战斗：每回合 3 点能量，从 5 张手牌中出牌进攻或防御，看清敌人意图再结束回合。五波推进：普通 → 精英 → Boss。</div>' +
        '<div class="ux-recipe-desc">Boss 胜利自动完成当前待办，掉落材料与法宝；胜利后可选择一张新卡加入卡组。</div>' +
        '<div class="ux-dialog-actions"><button class="ux-btn ux-btn--gold ux-btn--md" data-action="projectEntry">选择 Build 进入项目</button></div>' +
      '</div>';
      // V5.9-O.2 §28：卡组页（卡牌总数/类型/升级/构筑）
      var BC = window.__BATTLE_CARD__ || null;
      if (BC && typeof BC.deckPageHtml === 'function') {
        try { html += BC.deckPageHtml(); } catch (eDeck) { /* 卡组渲染失败不阻塞页面 */ }
      }
    }
    html += '</div>';
    /* V5.7：项目历史 + 战绩（§58/§62） */
    if (f && typeof f.queryProjectHistory === 'function') {
      var history = [];
      var records = [];
      try { history = f.queryProjectHistory() || []; records = f.queryCareerRecords() || []; } catch (e) { history = []; }
      if (history.length > 0) {
        html += '<div class="ux-card"><div class="ux-card-title">项目档案</div>' +
          history.slice(-5).reverse().map(function (h) {
            return '<div class="ux-ph-row"><span class="ph-name">' + escHtml(h.name) + '</span>' +
              '<span class="ph-ending">' + escHtml(h.ending) + '</span>' +
              '<span class="ph-meta">债 ' + h.techDebt + ' · 变更 ' + h.requirementChanges + ' · Bug ' + h.bugCount + '</span></div>';
          }).join('') + '</div>';
      }
      var reachedRecords = records.filter(function (r) { return r.reached; });
      if (reachedRecords.length > 0) {
        html += '<div class="ux-card"><div class="ux-card-title">战绩</div>' +
          reachedRecords.map(function (r) {
            return '<div class="ux-ph-row"><span class="ph-name">🏆 ' + escHtml(r.name) + '</span>' +
              '<span class="ph-meta">' + escHtml(r.desc) + '</span></div>';
          }).join('') + '</div>';
      }
    }
    return html;
  }

  /* ── 6c-3. 修仙（境界 / 功法 / 法宝） ── */

  function renderCultivation() {
    var hud = readHUD();
    if (!hud) return emptyState('⏳', '加载中...', '');
    var cd = cooldownOf('cultivate');
    var head = '<div class="ux-card ux-cult-head">' +
      '<div class="ux-task-name">🧘 ' + escHtml(hud.realm) + ' · ' + escHtml(hud.careerName) + ' Lv.' + hud.careerLevel + '</div>' +
      (hud.requiredExp > 0 ? '<div class="ux-progress" style="height:18px;margin-top:8px"><div class="ux-progress-fill ux-progress-fill--blue" style="width:' + pct(hud.cultivationExp, hud.requiredExp) + '%"></div></div>' : '') +
      '<div class="ux-recipe-desc">修为 ' + fmtNum(hud.cultivationExp) + (hud.requiredExp > 0 ? ' / ' + fmtNum(hud.requiredExp) : ' · ' + escHtml(hud.realm) + '（当前境界无修为门槛）') + ' · 道心 ' + fmtNum(hud.mind) + ' / ' + fmtNum(hud.maxMind) + '</div>' +
        '<div class="ux-dialog-actions">' +
        '<button class="ux-btn ux-btn--gold ux-btn--md" data-action="cultivate"' + (cd > 0 ? ' disabled' : '') + '>' +
          (cd > 0 ? '冷却中 ' + Math.ceil(cd) + 's' : '修炼一次') + '</button>' +
      '</div>' +
    '</div>';
    /* V12-R1：独立境界卡（修为驱动 + 渡劫门）。facade/context 缺席时静默降级。 */
    var realmCard = '';
    try {
      var rf = facade();
      var rs = rf && rf.context && rf.context.realm ? rf.context.realm.getState() : null;
      if (rs) {
        realmCard = '<div class="ux-card">' +
          '<div class="ux-task-name">🌀 修仙境界 · ' + escHtml(rs.name) + (rs.status === 'TRIBULATION_PENDING' ? '（待渡劫）' : '') + '</div>' +
          '<div class="ux-recipe-desc">修为进度 ' + fmtNum(hud.cultivationExp) + (rs.nextThreshold !== null ? ' / ' + fmtNum(rs.nextThreshold) : ' · 已至圆满') + '</div>' +
          '<div class="ux-progress" style="height:14px;margin-top:8px"><div class="ux-progress-fill ux-progress-fill--blue" style="width:' + Math.round(rs.progress * 100) + '%"></div></div>';
        if (rs.status === 'TRIBULATION_PENDING' && rs.gate) {
          realmCard += '<div class="ux-dialog-actions">' +
            '<button class="ux-btn ux-btn--gold ux-btn--md" data-action="realmBreakthrough">⚡ 渡劫突破 · 成功率' +
            Math.round(rs.gate.effectiveSuccessRate * 100) + '% · 灵石×' + fmtNum(rs.gate.stonesCost) + '</button>' +
            (rs.gate.priorFails > 0 ? '<div class="ux-recipe-desc">已失败 ' + rs.gate.priorFails + ' 次，每次 +5% 成功率</div>' : '') +
            '</div>';
        }
        realmCard += '</div>';
      }
    } catch (eRealm) { /* 境界系统未就绪时不阻塞修仙页 */ }
    /* V46 定稿：修仙页 = 境界 + 炼丹 + 装备 + 天赋（炼丹/天赋/商店走二级入口） */
    var chipRow = '<div class="ux-card"><div class="ux-more-grid">' +
      '<button class="ux-card ux-more-item" data-action="goto" data-page="craft"><span class="mc">🧪</span><span class="mi">炼丹</span><span class="ms">丹药与功法炼制</span></button>' +
      '<button class="ux-card ux-more-item" data-action="goto" data-page="talents"><span class="mc">✨</span><span class="mi">天赋</span><span class="ms">五路线成长树</span></button>' +
      '<button class="ux-card ux-more-item" data-action="goto" data-page="shop"><span class="mc">🛒</span><span class="mi">装备商店</span><span class="ms">灵石兑换强化</span></button>' +
    '</div></div>';
    return head + realmCard + chipRow + (V2 ? V2.renderTechniques() + V2.renderEquipment() : emptyState('📖', '功法数据未就绪', '稍后再来看看'));
  }


  /* ── V12-R2. 天赋五路线成长树 ── */
  function renderTalents() {
    var f = facade();
    if (!f || !f.queryTalentTree) return emptyState('⏳', '天赋数据未就绪', '');
    var tree = f.queryTalentTree();
    var routeDefs = { CAREER: '职场精英', FISH: '摸鱼大师', CULTIVATE: '修仙奇才', SOCIAL: '社交达人', RESOURCE: '资源管理大师' };
    var html = '<div class="ux-card"><div class="ux-task-name">✨ 天赋树 · 点数 ' + tree.available + ' / ' + tree.totalPoints + '</div>' +
      '<div class="ux-recipe-desc">点数来源：职级 ×1 + 渡劫门 ×2。重置返还 50%。</div></div>';
    var tabs = ['CAREER', 'FISH', 'CULTIVATE', 'SOCIAL', 'RESOURCE'].map(function (r) {
      return '<button class="ux-tab' + (_talentTab === r ? ' ux-tab--active' : '') + '" data-talenttab="' + r + '">' + routeDefs[r] + '</button>';
    }).join('');
    html += '<div class="ux-tabs">' + tabs + '</div>';
    var route = tree.routes.filter(function (r) { return r.id === _talentTab; })[0] || tree.routes[0];
    if (!route) return html + emptyState('✨', '暂无天赋', '');
    html += route.nodes.map(function (n) {
      var meter = '';
      for (var i = 0; i < n.maxRank; i++) meter += i < n.rank ? '◆' : '◇';
      var btn = '';
      if (n.rank < n.maxRank) {
        btn = '<button class="ux-btn ux-btn--' + (n.canUpgrade ? 'gold' : 'gray') + ' ux-btn--sm" data-action="talentUp" data-id="' + n.id + '"' + (n.canUpgrade ? '' : ' disabled') + '>升级 ×' + n.costPerRank + '</button>';
      } else {
        btn = '<span class="ux-ach-progress" style="color:#4e9e3e">已满级</span>';
      }
      return '<div class="ux-card ux-recipe-card">' +
        '<div class="ux-recipe-name">' + escHtml(n.name) + ' <span class="ux-recipe-count">' + meter + ' ' + n.rank + '/' + n.maxRank + '</span></div>' +
        '<div class="ux-recipe-desc">' + escHtml(n.description) + '</div>' +
        '<div class="ux-recipe-desc">' + (n.requiresMet ? '' : '<span class="val-neg">需先解锁前置</span> · ') + '</div>' +
        btn + '</div>';
    }).join('');
    html += '<div class="ux-card"><button class="ux-btn ux-btn--gray ux-btn--sm" data-action="talentReset">重置本路线（返还 ' + Math.floor(route.spent * 0.5) + ' 点）</button></div>';
    return html;
  }


  /* ── V31-T7. 统一商店 ── */
  function renderShop() {
    var f = facade();
    if (!f || !f.queryShop) return emptyState('⏳', '商店数据未就绪', '');
    var goods = f.queryShop();
    var curIcon = { salary: icon('salary'), spiritStones: icon('stone') };
    var html = '<div class="ux-card"><div class="ux-task-name">🛒 商店 · 每日限购（UTC 日刷新）</div>' +
      '<div class="ux-recipe-desc">工资与灵石双货币；购买走统一结算通道。</div></div>';
    goods.forEach(function (g) {
      html += '<div class="ux-card ux-recipe-card">' +
        '<div class="ux-recipe-name">' + escHtml(g.name) + (g.unlocked ? '' : '<span class="ux-recipe-count">Lv.' + g.careerLevel + ' 解锁</span>') + '</div>' +
        '<div class="ux-recipe-desc">' + escHtml(g.description) + '</div>' +
        '<div class="ux-dialog-actions">' +
          '<span class="ux-recipe-desc">' + (curIcon[g.currency] || '') + ' ×' + fmtNum(g.price) + ' · 今日 ' + g.boughtToday + '/' + g.stockPerDay + '</span>' +
          (g.canBuy
            ? '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="shopBuy" data-id="' + escHtml(g.id) + '">购买</button>'
            : '<span class="val-neg">' + escHtml(g.reason || '') + '</span>') +
        '</div></div>';
    });
    return html;
  }

  /* ── 6d. 晋升渡劫 ── */

  function renderPromotion() {
    var hud = readHUD();
    if (!hud) return emptyState('⏳', '加载中...', '');
    var promo = readPromotion();
    var kpi = readKpi();
    var next = readCareerAt(hud.careerLevel + 1);

    var stageHtml =
      '<div class="ux-promo-stage">' +
        '<div class="ux-stage-box">' +
          '<div class="ux-stage-label">当前职级</div>' +
          '<div class="ux-stage-name">' + escHtml(hud.careerName) + '</div>' +
          '<div class="ux-stage-realm">' + escHtml(hud.realm) + '</div>' +
          img('promo-cur', 'ux-stage-img') +
        '</div>' +
        '<div class="ux-promo-arrow">➤</div>' +
        '<div class="ux-stage-box ux-stage-box--next">' +
          '<div class="ux-stage-label">下一阶段</div>' +
          '<div class="ux-stage-name">' + escHtml(next ? next.name : '？？？') + '</div>' +
          '<div class="ux-stage-realm">' + escHtml(next ? next.realm : '') + '</div>' +
          img('promo-next', 'ux-stage-img') +
        '</div>' +
      '</div>';

    var rows = '';
    /* 修为条件 */
    var reqExp = Math.max(hud.requiredExp, 0);
    rows += reqRow('cultivation', '修为', hud.cultivationExp, reqExp, reqExp <= 0 || hud.cultivationExp >= reqExp, 'blue');
    /* KPI 条件 (真实晋升门槛) */
    (kpi.items || []).forEach(function (item) {
      var stat = item.type === 'SALARY_EARNED' ? 'salary' : (item.type === 'CULTIVATION' ? 'cultivation' : 'performance');
      rows += reqRow(stat, kpiShortLabel(item.type), item.progress, item.target, item.completed, item.completed ? 'green' : 'orange');
    });
    /* 道心 (影响渡劫成功率) */
    rows += reqRow('mind', '道心', hud.mind, hud.maxMind, hud.mind >= 30, 'green', { rightText: '达标线 ' + 30 });
    var reqHtml = '<div class="ux-card"><div class="ux-req-rows">' + rows + '</div>' +
      '<div class="ux-promo-note">满足全部条件后可进行渡劫晋升 · 当前成功率 ' + Math.floor(promo.probability) + '%</div></div>';

    var btn;
    if (promo.allowed) {
      btn = '<button class="ux-btn ux-btn--gold ux-btn--lg" data-action="promote">渡劫晋升</button>';
    } else if (promo.needsRetry) {
      btn = '<button class="ux-btn ux-btn--gray ux-btn--md" data-action="promoRetry">渡劫失败 · 看广告再试</button>';
    } else {
      btn = '<button class="ux-btn ux-btn--gray ux-btn--lg" disabled>渡劫晋升</button>';
    }

    return stageHtml + reqHtml + '<div class="ux-promo-action">' + btn + '</div>';
  }

  function kpiShortLabel(type) {
    return { MERGE_COUNT: '完成任务', WORK_SECONDS: '工作时长', CULTIVATION: '修为达标', SALARY_EARNED: '累计工资', EVENT_RESOLVED: '处理事件' }[type] || '任务';
  }

  function reqRow(stat, label, cur, req, ok, fill, opts) {
    var numsRight = (opts && opts.rightText) || (req > 0 ? '/ ' + fmtNum(req) : '已达标');
    return '<div class="ux-req-row">' + icon(stat) +
      '<span class="ux-req-label">' + escHtml(label) + '</span>' +
      '<div class="ux-req-mid">' +
        '<div class="ux-req-nums"><span>' + fmtNum(cur) + '</span><span>' + numsRight + '</span></div>' +
        '<div class="ux-progress" style="height:20px"><div class="ux-progress-fill ux-progress-fill--' + fill + '" style="width:' + pct(cur, req) + '%"></div></div>' +
      '</div>' +
      /* V10.1 商业级移植：未达成显示 ✗，不再用灰色 ✓ 误导玩家 */
      '<span class="ux-check' + (ok ? '' : ' ux-check--pending') + '">' + (ok ? '✓' : '✗') + '</span></div>';
  }

  /* ── 6e. 宗门 ── */

  function sectEffectLines(mods) {
    var lines = [];
    function line(txt, positive) {
      lines.push('<div class="ux-sect-effect"><span class="' + (positive ? 'val-pos' : 'val-neg') + '">' + txt + '</span></div>');
    }
    if (mods.salaryMultiplier && mods.salaryMultiplier !== 1) {
      var v = Math.round(Math.abs(mods.salaryMultiplier - 1) * 100);
      line('工资 ' + (mods.salaryMultiplier > 1 ? '+' : '-') + v + '%', mods.salaryMultiplier > 1);
    }
    if (mods.cultivationMultiplier && mods.cultivationMultiplier !== 1) {
      var cv = Math.round(Math.abs(mods.cultivationMultiplier - 1) * 100);
      line('修为 ' + (mods.cultivationMultiplier > 1 ? '+' : '-') + cv + '%', mods.cultivationMultiplier > 1);
    }
    if (mods.mindMultiplier && mods.mindMultiplier !== 1) {
      var mv = Math.round(Math.abs(mods.mindMultiplier - 1) * 100);
      if (mods.mindMultiplier > 1) line('道心恢复 +' + mv + '%', true);
      else line('道心消耗 +' + mv + '%', false);
    }
    if (mods.performanceMultiplier && mods.performanceMultiplier !== 1) {
      var pv = Math.round(Math.abs(mods.performanceMultiplier - 1) * 100);
      line('绩效 ' + (mods.performanceMultiplier > 1 ? '+' : '-') + pv + '%', mods.performanceMultiplier > 1);
    }
    if (mods.offlineGainMultiplier && mods.offlineGainMultiplier !== 1) {
      var ov = Math.round((mods.offlineGainMultiplier - 1) * 100);
      line('离线收益 +' + ov + '%', ov > 0);
    }
    // V5.9-N.11:加班费与事故风险上屏(此前仅内部消费,玩家不可感知)
    if (mods.overtimePayMultiplier && mods.overtimePayMultiplier !== 1) {
      var otv = Math.round(Math.abs(mods.overtimePayMultiplier - 1) * 100);
      line('加班费 ' + (mods.overtimePayMultiplier > 1 ? '+' : '-') + otv + '%', mods.overtimePayMultiplier > 1);
    }
    if (mods.incidentRiskMultiplier && mods.incidentRiskMultiplier !== 1) {
      var irv = Math.round(Math.abs(mods.incidentRiskMultiplier - 1) * 100);
      line('事故风险 ' + (mods.incidentRiskMultiplier > 1 ? '+' : '-') + irv + '%', mods.incidentRiskMultiplier <= 1);
    }
    return lines.join('');
  }

  function renderSect() {
    var data = readSects();
    var html = '<div class="ux-section-ribbon">选择宗门</div>';
    if (!data.sects.length) return html + emptyState('⚔️', '暂无宗门', '');
    data.sects.forEach(function (s) {
      var isCur = data.currentId === s.id;
      var btn = isCur
        ? '<button class="ux-btn ux-btn--gray ux-btn--sm" disabled>已选择</button>'
        : '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="sect" data-id="' + s.id + '">选择</button>';
      html += '<div class="ux-card ux-sect-card">' +
        (isCur ? '<span class="ux-sect-current">当前宗门</span>' : '') +
        img(SECT_IMAGES[s.id] || 'sect-minying', 'ux-sect-img') +
        '<div class="ux-sect-info">' +
          '<div class="ux-sect-name">' + escHtml(s.name) + '</div>' +
          sectEffectLines(s.modifiers || {}) +
        '</div>' + btn + '</div>';
    });
    return html;
  }

  /* ── 6f. 排行榜 ── */

  var _lbTab = 'exp';

  function renderLeaderboard() {
    var view = readLeaderboard();
    var entries = (view.entries || []).slice();
    var html = '<div class="ux-tabs">' +
      '<button class="ux-tab' + (_lbTab === 'exp' ? ' ux-tab--active' : '') + '" data-lbtab="exp">修为榜</button>' +
      '<button class="ux-tab' + (_lbTab === 'level' ? ' ux-tab--active' : '') + '" data-lbtab="level">职级榜</button>' +
      '<button class="ux-tab' + (_lbTab === 'sect' ? ' ux-tab--active' : '') + '" data-lbtab="sect">宗门榜</button>' +
      '</div>';

    if (_lbTab === 'level') entries.sort(function (a, b) { return b.careerLevel - a.careerLevel || b.cultivationExp - a.cultivationExp; });
    else entries.sort(function (a, b) { return b.cultivationExp - a.cultivationExp; });

    html += '<div class="ux-card" style="padding:14px 10px">' +
      '<div class="ux-lb-head"><span class="ux-lb-c1">排名</span><span class="ux-lb-c2">玩家名</span><span class="ux-lb-c3">境界/职级</span><span class="ux-lb-c4">修为</span></div>';

    entries.slice(0, 10).forEach(function (e, i) {
      var rank = i + 1;
      var rankHtml = rank <= 3
        ? '<span class="ux-lb-rank ux-lb-rank--' + rank + '">' + rank + '</span>'
        : '<span class="ux-lb-rank">' + rank + '</span>';
      var sub = _lbTab === 'sect' ? escHtml(e.sectName || '散修') : escHtml(e.careerName || ('Lv.' + e.careerLevel));
      html += '<div class="ux-lb-row' + (e.isPlayer ? ' ux-lb-row--me' : '') + '">' +
        '<span class="ux-lb-c1">' + rankHtml + '</span>' +
        '<span class="ux-lb-c2"><div class="ux-lb-name">' + escHtml(e.isPlayer ? PLAYER_NAME : e.name) + '</div></span>' +
        '<span class="ux-lb-c3"><div class="ux-lb-realm">' + sub + '</div></span>' +
        '<span class="ux-lb-c4"><div class="ux-lb-score">' + (_lbTab === 'level' ? 'Lv.' + e.careerLevel : fmtNum(e.cultivationExp)) + '</div></span>' +
        '</div>';
    });

    /* 我的排名不在前十 → 底部补一行 */
    var meInTop = entries.slice(0, 10).some(function (e) { return e.isPlayer; });
    if (!meInTop && view.playerRank) {
      var me = entries.filter(function (e) { return e.isPlayer; })[0];
      if (me) {
        html += '<div class="ux-lb-row ux-lb-row--me" style="margin-top:14px">' +
          '<span class="ux-lb-c1"><span class="ux-lb-rank">' + view.playerRank + '</span></span>' +
          '<span class="ux-lb-c2"><div class="ux-lb-name">' + PLAYER_NAME + '</div></span>' +
          '<span class="ux-lb-c3"><div class="ux-lb-realm">' + escHtml(me.careerName || '') + '</div></span>' +
          '<span class="ux-lb-c4"><div class="ux-lb-score">' + fmtNum(me.cultivationExp) + '</div></span></div>';
      }
    }
    html += '</div>';
    return html;
  }

  /* ── 6g. 好友 ── */

  var _friendTab = 'list';

  function renderFriends() {
    var view = readFriends();
    var html = '<div class="ux-tabs">' +
      '<button class="ux-tab' + (_friendTab === 'list' ? ' ux-tab--active' : '') + '" data-ftab="list">好友列表</button>' +
      '<button class="ux-tab' + (_friendTab === 'add' ? ' ux-tab--active' : '') + '" data-ftab="add">添加好友</button>' +
      '</div>';

    if (_friendTab === 'add') {
      return html + '<div class="ux-card" style="text-align:center;padding:40px 20px">' +
        '<div style="font-size:56px;margin-bottom:12px">🤝</div>' +
        '<div class="ux-task-name">好友邀请码</div>' +
        '<div class="ux-recipe-desc" style="margin:10px 0 18px">把邀请码分享给同事，互相拜访赠送灵石。</div>' +
        '<div class="ux-lb-score" style="font-size:34px;letter-spacing:4px">NM-2026-XX88</div>' +
        '<button class="ux-btn ux-btn--gold ux-btn--md" data-action="copyInvite" style="margin-top:18px">复制邀请码</button></div>';
    }

    if (!view.friends || !view.friends.length) {
      return html + emptyState('👥', '暂无好友', '去添加好友一起摸鱼修仙');
    }
    view.friends.forEach(function (fr, i) {
      var online = fr.isOnline;
      var lastSeen = online ? '在线' : timeAgo(fr.lastOnline) + '前在线';
      var canClaim = view.giftsToClaim > 0 && fr.giftReceived; // 数据侧只给计数，具体归属用简化展示
      html += '<div class="ux-card ux-friend-card">' +
        img(faceFor(i + 1), 'ux-friend-avatar') +
        '<div class="ux-friend-info">' +
          '<div class="ux-friend-name">' + escHtml(fr.name) + (canClaim ? '<span class="ux-gift-dot">可领礼物</span>' : '') + '</div>' +
          '<div class="ux-friend-realm">' + escHtml(fr.careerName || '') + ' · ' + escHtml(fr.sectName || '散修') + '</div>' +
          '<div class="ux-friend-online ' + (online ? 'on--yes' : 'on--no') + '">' + lastSeen + '</div>' +
        '</div>' +
        '<button class="ux-btn ux-btn--blue ux-btn--sm" data-action="visit" data-id="' + escHtml(fr.id) + '">拜访</button>' +
        '</div>';
    });
    return html;
  }

  function timeAgo(ts) {
    if (!ts) return '很久';
    var s = Math.max(1, (Date.now() - ts) / 1000);
    if (s < 3600) return Math.floor(s / 60) + '分钟';
    if (s < 86400) return Math.floor(s / 3600) + '小时';
    return Math.floor(s / 86400) + '天';
  }

  /* ── 6h. 成就 ── */

  var _achTab = 'all';

  function renderAchievements() {
    var data = readAchievements();
    var html = '<div class="ux-tabs">' +
      ['all:全部', 'unlocked:已解锁', 'locked:未解锁', 'hidden:隐藏'].map(function (pair) {
        var p = pair.split(':');
        return '<button class="ux-tab' + (_achTab === p[0] ? ' ux-tab--active' : '') + '" data-achtab="' + p[0] + '">' + p[1] + '</button>';
      }).join('') + '</div>';

    var list = (data.configs || []).filter(function (c) {
      var st = data.status[c.id];
      if (_achTab === 'unlocked') return st === 'COMPLETED' || st === 'CLAIMED';
      if (_achTab === 'locked') return st === 'LOCKED';
      if (_achTab === 'hidden') return c.category === 'EVENT';
      return true;
    });

    if (!list.length) return html + emptyState('🏆', '暂无成就', '继续修仙，成就自然解锁');

    list.forEach(function (c, i) {
      var st = data.status[c.id];
      var right;
      if (st === 'COMPLETED') {
        right = '<button class="ux-btn ux-btn--gold ux-btn--sm" data-action="claimAch" data-id="' + escHtml(c.id) + '">领取</button>';
      } else if (st === 'CLAIMED') {
        right = '<span class="ux-ach-progress" style="color:#4e9e3e">已领取</span>';
      } else {
        right = '<span class="ux-ach-lock">🔒</span>';
      }
      html += '<div class="ux-card ux-ach-card">' +
        img(ACH_ICONS[i % ACH_ICONS.length], 'ux-ach-icon' + (st === 'LOCKED' ? ' ux-ach-icon--locked' : '')) +
        '<div class="ux-ach-info">' +
          '<div class="ux-ach-name">' + escHtml(c.name) + '</div>' +
          '<div class="ux-ach-desc">' + escHtml(c.description) + '</div>' +
          (c.reward ? '<div class="ux-ach-reward">奖励: ' + effectText(c.reward).replace(/<span class="/g, '<span class="') + '</div>' : '') +
        '</div>' + right + '</div>';
    });
    return html;
  }

  /* ── 6i. 更多 / 设置 ── */

  function renderMore() {
    return '' +
      '<div class="ux-more-grid">' +
        moreItem('cultivation', '🧘', '修仙', '境界·渡劫·功法·法宝') +
        moreItem('talents', '✨', '天赋', '五路线成长树') +
        moreItem('shop', '🛒', '商店', '灵石·丹药·补给') +
        moreItem('techniques', '📖', '功法', '主修与辅助 Build') +
        moreItem('equipment', '🎽', '法宝', '三槽职场法宝') +
        moreItem('npc', '🧑‍🤝‍🧑', '人际', '核心NPC关系与增益') +
        moreItem('craft', '🧪', '合成', '丹药与功法炼制') +
        moreItem('sect', '⚔️', '宗门', '选择你的流派') +
        moreItem('leaderboard', '🏆', '排行榜', '修为职级大比拼') +
        moreItem('friends', '👥', '好友', '拜访好友赠灵石') +
        moreItem('achievements', '📜', '成就', '职场修仙履历') +
        moreItem('profession', '🧙', '职业', '职业等级与Build') +
        moreItem('career', '💼', '生涯', '牛马档案·团队·公司') +
        moreItem('codex', '📚', '图鉴', '怪物·Boss·装备·事件') +
        moreItem('settlement', '🌇', '结算', '今日下班结算') +
        moreItem('settings', '⚙️', '设置', '音效与存档') +
      '</div>' +
      '<div class="ux-about">—— 白天上班，晚上修仙，上班也是渡劫 ——<br>《牛马修仙传》Web V1</div>';
  }

  /* V31-T4：MORE 菜单图标映射（Emoji → 正式 SVG 图标）。 */
  var MORE_PAGE_ICONS = {
    techniques: 'techniques', equipment: 'equipment', npc: 'npc', craft: 'craft',
    sect: 'sect', leaderboard: 'leaderboard', achievements: 'achievements',
    codex: 'codex', settings: 'settings', settlement: 'settlement',
    cultivation: 'meditation', talents: 'talent', shop: 'shop',
  };

  function moreItem(page, emoji, label, sub) {
    var iconName = MORE_PAGE_ICONS[page];
    var glyph = iconName && UI_ICONS[iconName]
      ? uiIcon(iconName)
      : emoji; // 无对应 SVG 时保留原字符（兜底，不空格）
    return '<button class="ux-card ux-more-item" data-action="goto" data-page="' + page + '">' +
      '<span class="mc">' + glyph + '</span><span class="mi">' + label + '</span><span class="ms">' + sub + '</span></button>';
  }

  function renderSettings() {
    return '' +
      '<div class="ux-card">' +
        settingRow('音效', '游戏音效开关', 'sfx', overlaySettings().sfx) +
        settingRow('背景音乐', '修仙背景音乐开关', 'bgm', overlaySettings().bgm) +
        settingRow('推送提醒', '渡劫与事件提醒', 'notify', overlaySettings().notify) +
        '<div class="ux-setting-row" style="display:flex;align-items:center;justify-content:space-between">' +
          '<div><div class="ux-task-name">音效音量</div><div class="ux-recipe-desc">合成音效的播放音量</div></div>' +
          '<input id="SfxVolumeSlider" type="range" min="0" max="100" value="' + Math.round((window.__UI_SFX__ ? window.__UI_SFX__.getVolume() : 0.5) * 100) + '" data-action="sfxVolume" style="width:160px" />' +
        '</div>' +
      '</div>' +
      '<div class="ux-card" style="margin-top:20px">' +
        '<div class="ux-setting-row" style="display:flex;align-items:center;justify-content:space-between">' +
          '<div><div class="ux-task-name">清空存档</div><div class="ux-recipe-desc">删除本地存档并重新开始（危险操作）</div></div>' +
          '<button class="ux-btn ux-btn--gray ux-btn--sm" data-action="clearSave">清空</button>' +
        '</div>' +
      '</div>' +
      '<div class="ux-about">《牛马修仙传》 v1.0-rc.1 · Web V1<br>上班也是渡劫</div>';
  }

  function settingRow(label, desc, key, on) {
    // V31-T4：设置行前缀正式图标（sfx/bgm/notify）
    var ico = UI_ICONS[key] ? '<span class="ui-ico-wrap">' + uiIcon(key) + '</span>' : '';
    return '<div class="ux-setting-row" style="display:flex;align-items:center;justify-content:space-between;padding:14px 0">' +
      '<div style="display:flex;align-items:center;gap:10px">' + ico + '<div><div class="ux-task-name">' + label + '</div><div class="ux-recipe-desc">' + desc + '</div></div></div>' +
      '<button class="ux-btn ux-btn--' + (on ? 'gold' : 'gray') + ' ux-btn--sm" data-action="toggle" data-key="' + key + '">' + (on ? '开' : '关') + '</button></div>';
  }

  function emptyState(emoji, txt, hint) {
    return '<div class="ux-empty"><div class="big">' + emoji + '</div><div class="txt">' + escHtml(txt) + '</div>' +
      (hint ? '<div class="hint">' + escHtml(hint) + '</div>' : '') + '</div>';
  }

  /* ═════════════════════════════════════════════════════════
     §7. Screen controller
     ═════════════════════════════════════════════════════════ */

  var _screen = 'HOME';          // 当前主页面
  var _subPage = null;           // 子页面: SECT/LEADERBOARD/FRIENDS/ACHIEVEMENTS/SETTINGS
  var _showBackfill = false;
  var _cdCache = {};             // 冷却缓存(秒)
  var _sessionStart = Date.now();

  function sessionSeconds() { return (Date.now() - _sessionStart) / 1000; }

  function cooldownOf(key) {
    var f = facade();
    if (!f) return 0;
    try {
      if (key === 'cultivate') return f.queryCultivationCooldown ? f.queryCultivationCooldown() : 0;
    } catch (e) { /* noop */ }
    return 0;
  }

  var PAGE_TITLES = {
    HOME: '', TASKS: '任务', PROJECT: '项目攻坚', CULTIVATION: '修仙', PROMOTION: '晋升渡劫', MORE: '更多',
    MESSENGER: '飞剑传书', WORK: '职场',
    SECT: '宗门页', LEADERBOARD: '排行榜', FRIENDS: '好友', ACHIEVEMENTS: '成就', SETTINGS: '设置',
    TECHNIQUES: '功法', EQUIPMENT: '法宝', NPC: '人际关系', SETTLEMENT: '下班结算', DEV: 'DEV 面板',
    PROFESSION: '职业修行', CODEX: '修仙图鉴', CAREER: '牛马生涯',
  };

  function currentPage() { return _subPage || _screen; }

  /* ── V5.7 Depth & Retention UI ─────────────────────────────────────────── */

  var _codexTab = 'MONSTER';
  var _weekSettlementShownFor = null;

  function v57fatigueChipHtml() {
    var f = facade();
    var view = null;
    try { view = f && f.queryFatigueView ? f.queryFatigueView() : null; } catch (e) { view = null; }
    if (!view) return '';
    var cls = { FRESH: 'ok', LIGHT: 'ok', HEAVY: 'warn', CRITICAL: 'bad', COLLAPSE: 'bad' }[view.band] || 'ok';
    return '<button class="ux-fatigue-chip ux-fatigue--' + cls + '" data-action="goto" data-page="profession">' +
      '<span class="fc-ico">😵‍💫</span><span>疲劳 ' + view.value + '</span>' +
      '<span class="fc-band">' + escHtml(view.bandName) + '</span></button>';
  }

  /* V5.8：Burnout chip（状态机五档） */
  function v58burnoutChipHtml() {
    var f = facade();
    var view = null;
    try { view = f && f.queryBurnout ? f.queryBurnout() : null; } catch (e) { view = null; }
    if (!view || view.state === 'NORMAL') return '';
    var cls = { STRESSED: 'warn', BURNOUT_RISK: 'bad', BURNOUT: 'bad', RECOVERING: 'ok' }[view.state] || 'warn';
    return '<button class="ux-fatigue-chip ux-fatigue--' + cls + '" data-action="goto" data-page="profession" title="' + escHtml(view.advice) + '">' +
      '<span class="fc-ico">🔥</span><span>Burnout ' + view.score + '</span>' +
      '<span class="fc-band">' + escHtml(view.stateName) + '</span></button>';
  }

  /* V5.8：公司名 chip（§11 公司差异化） */
  function v58companyChipHtml() {
    var f = facade();
    var company = null;
    try { company = f && f.queryCompany ? f.queryCompany() : null; } catch (e) { company = null; }
    if (!company) return '';
    return '<button class="ux-situation-chip" data-action="goto" data-page="career" title="' + escHtml(company.desc) + '">' +
      '<span class="sc-ico2">🏢</span><span>' + escHtml(company.name) + ' · 时薪×' + company.salaryMultiplier.toFixed(2) + '</span></button>';
  }

  function v57situationChipHtml() {
    var f = facade();
    var sit = null;
    try { sit = f && f.queryTodaySituation ? f.queryTodaySituation() : null; } catch (e) { sit = null; }
    if (!sit) return '';
    return '<button class="ux-situation-chip" data-action="goto" data-page="profession" title="' + escHtml(sit.desc) + '">' +
      '<span class="sc-ico2">🌤</span><span>今日·' + escHtml(sit.name) + '</span></button>';
  }

  function renderProfession() {
    var f = facade();
    var d = null;
    try { d = f && f.queryProfessionDepth ? f.queryProfessionDepth() : null; } catch (e) { d = null; }
    if (!d) return emptyState('🧙', '职业', '职业数据未就绪');
    var fat = null;
    try { fat = f.queryFatigueView(); } catch (e) { fat = null; }
    var expPct = d.expToNext > 0 ? Math.min(100, Math.round((d.exp / Math.max(1, d.exp + d.expToNext)) * 100)) : 100;
    var html = '' +
      '<div class="ux-card ux-prof-head">' +
        '<div class="ux-prof-title-row"><span class="ux-prof-name">' + escHtml(d.name) + ' · ' + escHtml(d.title) + '</span>' +
        '<span class="ux-prof-level">Lv' + d.level + '</span></div>' +
        '<div class="ux-prof-current-title">「' + escHtml(d.currentTitle) + '」</div>' +
        '<div class="ux-prof-expbar"><div class="fill" style="width:' + expPct + '%"></div></div>' +
        '<div class="ux-prof-exp-text">职业经验 ' + d.exp + (d.expToNext > 0 ? '（距下一级还差 ' + d.expToNext + '）' : '（已圆满）') + '</div>' +
      '</div>';
    // V5.9-N.11 职业专属每日行动（真实消耗时间/道心，写权威状态，每日限次）
    var pa = null;
    try { pa = f.queryProfessionAction ? f.queryProfessionAction() : null; } catch (e) { pa = null; }
    if (pa && pa.actionId) {
      var doneDots = '';
      for (var pdi = 0; pdi < (pa.dailyLimit || 0); pdi++) {
        doneDots += '<i class="ux-pa-dot' + (pdi < pa.doneToday ? ' done' : '') + '"></i>';
      }
      html += '<div class="ux-card ux-pa-card">' +
        '<div class="ux-card-title">今日专属行动 · ' + escHtml(pa.name || '') + '</div>' +
        '<div class="ux-pa-desc">' + escHtml(pa.description || '') + '</div>' +
        '<div class="ux-pa-meta"><span>耗时 ' + pa.minutes + ' 游戏分钟</span><span>道心 -' + pa.mindCost + '</span><span class="ux-pa-dots">' + doneDots + '</span></div>' +
        (pa.available
          ? '<button class="ux-bt ux-pa-btn" data-action="professionAction">立即执行</button>'
          : '<div class="ux-pa-exhausted">今日已竭——明日在战。</div>') +
      '</div>';
    }
    var character = null;
    try { character = f.queryCharacterProfile ? f.queryCharacterProfile() : null; } catch (e) { character = null; }
    if (character && character.destinyId && character.effective) {
      var destinyInfo = CREATION_DESTINY[character.destinyId] || { name: character.destinyId, benefit: '' };
      var statOrder = ['insight', 'constitution', 'perception', 'fortune', 'willpower'];
      html += '<div class="ux-card v59-character-profile"><div class="ux-card-title">角色五维 · ' + escHtml(character.name || '修行者') + '</div>' +
        '<div class="v59-profile-chip">命格：' + escHtml(destinyInfo.name) + ' <small>' + escHtml(destinyInfo.benefit || '') + '</small></div>' +
        '<div class="v59-profile-stats">' + statOrder.map(function (key) {
          var earned = character.earned && character.earned[key] ? character.earned[key] : 0;
          return '<span><i>' + CREATION_STAT_LABELS[key] + '</i><b>' + character.effective[key] + '</b><small>先天 ' + character.innate[key] + (earned ? ' · 成长 +' + earned : '') + '</small></span>';
        }).join('') + '</div><div class="v59-profile-potential">未分配潜力：' + character.unspentPotential + '</div></div>';
    }
    if (fat) {
      html += '<div class="ux-card ux-fatigue-card">' +
        '<div class="ux-card-title">身体状态</div>' +
        '<div class="ux-fatigue-row"><span class="fr-label">疲劳</span><span class="fr-value">' + fat.value + '/100 · ' + escHtml(fat.bandName) + '</span></div>' +
        '<div class="ux-fatigue-bar"><div class="fill ' + (fat.value > 80 ? 'bad' : fat.value > 60 ? 'warn' : '') + '" style="width:' + fat.value + '%"></div></div>' +
        '<div class="ux-fatigue-advice">' + escHtml(fat.advice) + '</div>' +
        (fat.forcedRest ? '<button class="ux-fatigue-rest" data-v57-rest="4">请假休息（+4小时，恢复疲劳）</button>' : '') +
      '</div>';
    }
    /* 周目标 */
    var goals = [];
    try { goals = f.queryWeeklyGoals ? f.queryWeeklyGoals() : []; } catch (e) { goals = []; }
    if (goals && goals.length) {
      html += '<div class="ux-card"><div class="ux-card-title">本周目标</div>' +
        goals.map(function (g) {
          return '<div class="ux-goal-row' + (g.done ? ' done' : '') + '">' +
            '<span class="gr-name">' + escHtml(g.name) + '</span>' +
            '<span class="gr-progress">' + g.progress + '/' + g.target + '</span></div>';
        }).join('') +
        '<button class="ux-goal-claim" data-v57-claim-weekly="' + (goals.every(function (g) { return g.done; }) ? '1' : '0') + '">领取周目标奖励</button>' +
      '</div>';
    }
    /* 道法共鸣 */
    var syns = [];
    try { syns = f.querySynergies ? f.querySynergies() : []; } catch (e) { syns = []; }
    if (syns && syns.length) {
      html += '<div class="ux-card"><div class="ux-card-title">道法共鸣</div>' +
        syns.map(function (s) {
          return '<div class="ux-syn-row' + (s.active ? ' active' : '') + '">' +
            '<span class="sy-dot"></span><span class="sy-name">' + escHtml(s.name) + '</span>' +
            '<span class="sy-desc">' + escHtml(s.desc) + '</span></div>';
        }).join('') +
      '</div>';
    }
    /* 等级 perk */
    html += '<div class="ux-card"><div class="ux-card-title">职业成长路线</div>' +
      d.perks.map(function (p) {
        return '<div class="ux-perk-row' + (p.reached ? ' reached' : '') + '">' +
          '<span class="pk-lv">Lv' + p.level + '</span><span class="pk-desc">' + escHtml(p.desc) + '</span></div>';
      }).join('') +
    '</div>';
    /* Build 列表 */
    html += '<div class="ux-card"><div class="ux-card-title">本职业 Build（战斗开局可选）</div><div class="ux-build-tags">' +
      d.buildIds.map(function (b) { return '<span class="ux-build-tag">' + escHtml(b) + '</span>'; }).join('') +
    '</div></div>';
    /* V5.8：Build Preset ×3（§13.1） */
    if (f && typeof f.queryBuildPresets === 'function') {
      var presets = [];
      try { presets = f.queryBuildPresets() || []; } catch (e) { presets = []; }
      html += '<div class="ux-card"><div class="ux-card-title">Build 配置（一键切换）</div>' +
        presets.map(function (entry) {
          var slot = entry.slot;
          var preset = entry.preset;
          var body = preset
            ? '<div class="ux-bp-row"><span class="bp-name">' + escHtml(preset.name) + '</span>' +
              '<span class="bp-build">' + escHtml(preset.buildName) + '</span>' +
              '<button class="ux-bp-apply" data-v58-apply-preset="' + slot + '">应用</button></div>'
            : '<div class="ux-bp-row empty"><span class="bp-empty">空槽位</span>' +
              '<button class="ux-bp-apply" data-v58-save-preset="' + slot + '">保存当前</button></div>';
          return body;
        }).join('') +
        '<div class="ux-bp-hint">保存当前装备+功法+Build 偏好，进入项目前一键切换（战斗中不可换）。</div></div>';
    }
    /* V5.8：Team Panel（L7+，§9.3） */
    if (f && typeof f.isManager === 'function') {
      var isManager = false;
      var members = [];
      try { isManager = f.isManager(); members = isManager ? (f.queryTeam() || []) : []; } catch (e) { isManager = false; }
      if (!isManager) {
        html += '<div class="ux-card ux-team-locked"><div class="ux-card-title">团队管理</div><div class="ux-bp-hint">晋升主管（L7）后解锁团队管理：分配任务、带新人、决定「今晚谁辛苦一下」。</div></div>';
      } else {
        html += '<div class="ux-card"><div class="ux-card-title">团队 Panel（每天可分配 3 次）</div>' +
          members.map(function (m) {
            return '<div class="ux-team-row"><span class="tm-name">' + escHtml(m.name) + '</span>' +
              '<span class="tm-meta">Lv' + m.level + ' · 心情 ' + m.mood + ' · 负荷 ' + m.workload + '% · 疲劳 ' + m.fatigue + '</span>' +
              '<button class="ux-tm-assign" data-v58-team-assign="' + escHtml(m.name) + '"' + (m.workload >= 90 ? ' disabled' : '') + '>分派任务</button>' +
              '<button class="ux-tm-mentor" data-v58-team-mentor="' + escHtml(m.name) + '">指导</button></div>';
          }).join('') +
          '<div class="ux-card-title" style="margin-top:10px">管理层抉择（§9.4 道德镜像）</div>' +
          '<div class="ux-team-row"><span class="tm-meta">项目来不及了。今晚——</span>' +
          '<button class="ux-tm-assign" data-v58-manager-choice="EXPLOIT">全员加班</button>' +
          '<button class="ux-tm-mentor" data-v58-manager-choice="PROTECT">强制收工</button></div>' +
        '</div>';
      }
    }
    /* V5.8：Burnout 状态卡 */
    if (f && typeof f.queryBurnout === 'function') {
      var bo = null;
      try { bo = f.queryBurnout(); } catch (e) { bo = null; }
      if (bo && bo.state !== 'NORMAL') {
        html += '<div class="ux-card ux-burnout-card ux-burnout--' + bo.state.toLowerCase() + '">' +
          '<div class="ux-card-title">🔥 ' + escHtml(bo.stateName) + '（负荷 ' + bo.score + '）</div>' +
          '<div class="ux-bp-hint">' + escHtml(bo.advice) + '</div>' +
          ((bo.state === 'BURNOUT_RISK' || bo.state === 'BURNOUT') ? '<button class="ux-fatigue-rest" data-v58-halfday-off="1">请半天假（道心+30 疲劳-25 心魔-12）</button>' : '') +
        '</div>';
      }
    }
    return html;
  }

  /* V5.8：Career Hub（§26.2）——牛马生涯档案 + 公司 + Offer + 月报 */
  function v58renderCareer() {
    var f = facade();
    var journey = null;
    try { journey = f && f.queryCareerJourney ? f.queryCareerJourney() : null; } catch (e) { journey = null; }
    if (!journey) return emptyState('💼', '牛马生涯', '生涯数据未就绪');
    var row = function (label, val) {
      return '<div class="ux-off-row"><span class="rl">' + escHtml(label) + '</span><span class="rv">' + escHtml(String(val)) + '</span></div>';
    };
    var html = '<div class="ux-card ux-journey-card">' +
      '<div class="ux-card-title">牛马生涯档案</div>' +
      '<div class="ux-off-rows">' +
        row('职业', journey.profession + ' · ' + journey.professionTitle + ' Lv' + journey.professionLevel) +
        row('职级', 'L' + journey.careerRank + ' ' + journey.rankTitle) +
        row('公司', journey.company) +
        row('主 Build', journey.mainBuild) +
        row('代表装备', journey.signatureEquipment.length ? journey.signatureEquipment.join('、') : '（暂无）') +
        row('Boss 讨伐', journey.bossesSlain + ' 次 · 极品掉落 ' + journey.epicLoot + ' 件') +
        row('项目档案', journey.projectsDone + ' 个') +
        row('换过公司', (journey.companiesServed - 1) + ' 次 · 晋升 ' + journey.promotions + ' 次') +
        row('成就', journey.achievementCount + ' 项') +
      '</div></div>';
    /* 公司对比（§11） */
    if (f && typeof f.queryCompanies === 'function') {
      var companies = [];
      try { companies = f.queryCompanies() || []; } catch (e) { companies = []; }
      var currentId = null;
      try { currentId = f.queryCompany().id; } catch (e) { currentId = null; }
      html += '<div class="ux-card"><div class="ux-card-title">公司宗门（跳槽有 30 日冷却）</div>' +
        companies.map(function (c) {
          return '<div class="ux-company-row' + (c.id === currentId ? ' current' : '') + '">' +
            '<span class="cp-name">' + escHtml(c.name) + (c.id === currentId ? '（现公司）' : '') + '</span>' +
            '<span class="cp-meta">时薪×' + c.salaryMultiplier.toFixed(2) + ' · 加班文化×' + c.overtimeCulture.toFixed(2) + ' · 事故×' + c.incidentPressure.toFixed(2) + ' · 晋升×' + c.promotionSpeed.toFixed(2) + '</span>' +
          '</div>';
        }).join('') +
      '</div>';
    }
    /* Offer 历史 */
    if (f && typeof f.queryOfferHistory === 'function') {
      var history = [];
      try { history = f.queryOfferHistory() || []; } catch (e) { history = []; }
      if (history.length) {
        html += '<div class="ux-card"><div class="ux-card-title">Offer 履历</div>' +
          history.slice(-5).reverse().map(function (o) {
            return '<div class="ux-ph-row"><span class="ph-name">D' + o.dayIndex + ' ' + escHtml(o.companyName) + '</span>' +
              '<span class="ph-ending">' + escHtml(({ ACCEPTED: '已接受', DECLINED: '已拒绝', NEGOTIATED: '谈薪+8%', LATER: '以后再说' })[o.decision] || o.decision) + '</span></div>';
          }).join('') + '</div>';
      }
    }
    /* 月报（§20/§21） */
    if (f && typeof f.queryMonthlyReport === 'function') {
      var month = null;
      try { month = f.queryMonthlyReport(); } catch (e) { month = null; }
      if (month) {
        html += '<div class="ux-card"><div class="ux-card-title">月报 · 第 ' + month.monthIndex + ' 月</div>' +
          '<div class="ux-week-title">' + escHtml(month.title || '《平凡而正确的一个月》') + '</div>' +
          '<div class="ux-off-rows">' +
            row('工作天数', month.workDays) + row('准点下班', month.ontimeDays + ' 天') +
            row('加班', Math.floor(month.overtimeMinutes / 60) + 'h' + (month.overtimeMinutes % 60) + 'm') +
            row('工资入账', '¥' + month.salaryEarned) +
            row('任务/项目', month.tasksDone + ' / ' + month.projectsDone) +
            row('Boss/事故', month.bossesKilled + ' / ' + month.incidents) +
            row('背锅/反杀', month.blamesTaken + ' / ' + month.blamesReturned) +
          '</div></div>';
      }
    }
    /* 里程碑 */
    if (f && typeof f.queryMilestones === 'function') {
      var milestones = [];
      try { milestones = f.queryMilestones() || []; } catch (e) { milestones = []; }
      html += '<div class="ux-card"><div class="ux-card-title">职业里程碑</div>' +
        milestones.map(function (m) {
          return '<div class="ux-perk-row' + (m.reached ? ' reached' : '') + '"><span class="pk-lv">D' + m.day + '</span><span class="pk-desc">' + escHtml(m.text) + '</span></div>';
        }).join('') + '</div>';
    }
    return html;
  }

  /* V5.8：Offer 弹窗（收到 Offer 时仲裁层弹出） */
  function v58maybeShowOfferModal() {
    var f = facade();
    if (!f || typeof f.queryOffer !== 'function' || popupOpen()) return;
    var offer = null;
    try { offer = f.queryOffer(); } catch (e) { offer = null; }
    if (!offer) return;
    var layer = popupLayer();
    if (!layer) return;
    var pctLine = function (label, v) {
      var good = (label === '时薪' || label === '晋升' || label === '掉落') ? v > 0 : v < 0;
      return '<div class="lc-delta ' + (good ? 'up' : 'down') + '">' + escHtml(label) + ' ' + (v > 0 ? '+' : '') + v + '%</div>';
    };
    layer.innerHTML =
      '<div class="ux-modal-layer">' +
        '<div class="ux-popup">' +
          '<div class="ux-header" style="height:70px;border-radius:16px 16px 0 0;margin:0 -18px 14px"><span class="ux-header-title">📨 猎头来信 · ' + escHtml(offer.companyName) + '</span></div>' +
          '<div class="ux-popup-card">' +
            '<div class="ux-event-bubble">' + escHtml(offer.pitch) + '</div>' +
            '<div class="ux-loot-card r4">' +
              '<div class="lc-name">' + escHtml(offer.companyName) + ' 的 Offer</div>' +
              '<div>' + pctLine('时薪', offer.salaryDeltaPct) + pctLine('加班', offer.overtimeDeltaPct) + pctLine('事故', offer.incidentDeltaPct) + pctLine('晋升', offer.promotionDeltaPct) + pctLine('掉落', offer.lootDeltaPct) + '</div>' +
              '<div class="lc-set">D' + offer.dayIndex + ' 收到 · D' + offer.expiresAtDay + ' 过期</div>' +
            '</div>' +
            '<div class="ux-event-options">' +
              '<button class="ux-event-option" data-v58-offer="ACCEPTED"><span>接受：换宗门（项目/周目标重置，保留成长）</span></button>' +
              '<button class="ux-event-option" data-v58-offer="NEGOTIATED"><span>谈薪：留在原公司，涨薪 8%</span></button>' +
              '<button class="ux-event-option" data-v58-offer="DECLINED"><span>拒绝：「谢谢，我在这挺好。」</span></button>' +
              '<button class="ux-event-option" data-v58-offer="LATER"><span>以后再说（30 日冷却）</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    $$('.ux-event-option[data-v58-offer]', layer).forEach(function (btn) {
      btn.addEventListener('click', function () {
        try {
          var r = f.decideOffer(btn.getAttribute('data-v58-offer'));
          toast(r.ok ? ('Offer 已处理：' + (r.companyName || '')) : (r.reason || '处理失败'), r.ok ? 'info' : 'error');
        } catch (e) { toast(errMsg(e), 'error'); }
        closePopup();
        refresh();
      });
    });
  }

  var CODEX_TABS = [
    { id: 'MONSTER', label: '怪物' },
    { id: 'BOSS', label: 'Boss' },
    { id: 'EQUIPMENT', label: '装备' },
    { id: 'EVENT', label: '事件' },
    { id: 'ACHIEVEMENT', label: '成就' },
  ];

  function renderCodex() {
    var f = facade();
    var view = null;
    try { view = f && f.queryCodex ? f.queryCodex(_codexTab) : null; } catch (e) { view = null; }
    if (!view) return emptyState('📚', '图鉴', '图鉴数据未就绪');
    var tabs = CODEX_TABS.map(function (t) {
      return '<button class="ux-codex-tab' + (_codexTab === t.id ? ' active' : '') + '" data-codex-tab="' + t.id + '">' + t.label + '</button>';
    }).join('');
    var setsHtml = '';
    if (_codexTab === 'EQUIPMENT' && f && typeof f.querySets === 'function') {
      try {
        setsHtml = (f.querySets() || []).map(function (s) {
          var active = s.bonuses.filter(function (b) { return b.active; }).pop();
          var members = s.members.map(function (m) {
            return '<span class="ux-set-member' + (m.owned ? ' owned' : '') + '">' + escHtml(m.id.replace('eq_', '')) + '</span>';
          }).join('');
          return '<div class="ux-set-card' + (active ? ' active' : '') + '">' +
            '<div class="usc-head"><span class="usc-name">' + escHtml(s.name) + '</span>' +
            '<span class="usc-count">' + s.activeCount + '/' + s.members.length + '</span></div>' +
            '<div class="usc-members">' + members + '</div>' +
            (active ? '<div class="usc-bonus">✦ ' + escHtml(active.desc) + '</div>' : '') +
          '</div>';
        }).join('');
        if (setsHtml) setsHtml = '<div class="ux-set-grid">' + setsHtml + '</div>';
      } catch (e) { setsHtml = ''; }
    }
    var entries = view.entries.slice(0, 120).map(function (en) {
      return '<div class="ux-codex-entry' + (en.discovered ? '' : ' unknown') + '">' +
        '<span class="ce-name">' + escHtml(en.name) + '</span>' +
        (en.detail ? '<span class="ce-detail">' + escHtml(en.detail) + '</span>' : '') +
      '</div>';
    }).join('');
    return '' +
      '<div class="ux-codex-progress">已发现 ' + view.discovered + ' / ' + view.total + '</div>' +
      '<div class="ux-codex-tabs">' + tabs + '</div>' +
      setsHtml +
      '<div class="ux-codex-grid">' + entries + '</div>';
  }

  function v57BossDropCardsHtml(done) {
    var f = facade();
    var drops = done && done.bossDrops ? done.bossDrops : [];
    if (!drops.length || !f || typeof f.queryEquipmentCompare !== 'function') return '';
    return drops.map(function (drop) {
      var cmp = null;
      try { cmp = f.queryEquipmentCompare(drop.equipmentId); } catch (e) { cmp = null; }
      if (!cmp) return '';
      var rarityCls = { COMMON: '', UNCOMMON: 'r2', RARE: 'r3', EPIC: 'r4', LEGENDARY: 'r5' }[cmp.next.rarity] || '';
      /* 词缀与基础属性重复的行去重（攻击+12% 出现两次等） */
      var seenLines = {};
      var lines = (cmp.next.lines || []).filter(function (l) {
        if (seenLines[l]) return false;
        seenLines[l] = true;
        return true;
      }).map(function (l) { return '<div class="lc-line">' + escHtml(l) + '</div>'; }).join('');
      var deltas = (cmp.deltas || []).slice(0, 4).map(function (dd) {
        return '<div class="lc-delta ' + (dd.better ? 'up' : 'down') + '">' + escHtml(dd.label) + ' ' + (dd.better ? '+' : '') + dd.delta + '</div>';
      }).join('');
      var setDisplayName = cmp.setName || (function () {
        if (!cmp.next.set || !f.querySets) return cmp.next.set;
        try {
          var hit = (f.querySets() || []).filter(function (s) { return s.id === cmp.next.set; })[0];
          return hit ? hit.name : cmp.next.set;
        } catch (e) { return cmp.next.set; }
      })();
      var setName = setDisplayName ? '<div class="lc-set">套装：' + escHtml(setDisplayName) + '</div>' : '';
      var slot = cmp.slot || 'DESK';
      return '<div class="ux-loot-card ' + rarityCls + '">' +
        '<div class="lc-rarity">' + escHtml((cmp.next.rarity === 'LEGENDARY' ? '仙品' : cmp.next.rarity === 'EPIC' ? '极品' : cmp.next.rarity === 'RARE' ? '上品' : cmp.next.rarity === 'UNCOMMON' ? '良品' : '凡品')) + '</div>' +
        '<div class="lc-name">' + escHtml(cmp.next.name) + '</div>' +
        lines + deltas + setName +
        (drop.viaPity ? '<div class="lc-pity">保底触发</div>' : '') +
        '<button class="ux-loot-equip" data-v57-equip="' + escHtml(drop.equipmentId) + '" data-v57-slot="' + escHtml(slot) + '">装备</button>' +
      '</div>';
    }).join('');
  }

  function v57WeeklySettlementModal() {
    var f = facade();
    if (!f || typeof f.queryWeeklySettlement !== 'function') return;
    var view = null;
    try { view = f.queryWeeklySettlement(); } catch (e) { view = null; }
    if (!view) return;
    var stamp = 'w' + view.weekIndex;
    if (_weekSettlementShownFor === stamp) return;
    _weekSettlementShownFor = stamp;
    var row = function (label, val) {
      return '<div class="ux-off-row"><span class="rl">' + escHtml(label) + '</span><span class="rv">' + escHtml(String(val)) + '</span></div>';
    };
    var goalRows = (view.goals || []).map(function (g) {
      return '<div class="ux-goal-row' + (g.done ? ' done' : '') + '"><span class="gr-name">' + escHtml(g.name) + '</span><span class="gr-progress">' + g.progress + '/' + g.target + '</span></div>';
    }).join('');
    var hookLines = (view.nextWeekHooks || []).map(function (h) { return '<div class="ux-hook-line">「' + escHtml(h) + '」</div>'; }).join('');
    var layer = popupLayer();
    if (!layer) return;
    layer.innerHTML =
      '<div class="ux-modal-layer">' +
        '<div class="ux-popup ux-weekly-popup">' +
          '<div class="ux-header" style="height:70px;border-radius:16px 16px 0 0;margin:0 -18px 14px"><span class="ux-header-title">第 ' + view.weekIndex + ' 周 · 牛马周报</span></div>' +
          '<div class="ux-popup-card">' +
            '<div class="ux-week-sec">本周概览</div>' +
            '<div class="ux-off-rows">' +
              row('工作', Math.floor(view.workMinutes / 60) + 'h' + (view.workMinutes % 60) + 'm') +
              row('加班', Math.floor(view.overtimeMinutes / 60) + 'h' + (view.overtimeMinutes % 60) + 'm') +
              row('免费加班', Math.floor(view.freeOvertimeMinutes / 60) + 'h' + (view.freeOvertimeMinutes % 60) + 'm') +
              row('摸鱼', Math.floor(view.fishingMinutes / 60) + 'h' + (view.fishingMinutes % 60) + 'm') +
              row('修炼', Math.floor(view.cultivationMinutes / 60) + 'h' + (view.cultivationMinutes % 60) + 'm') +
              row('准点下班', view.ontimeDays + ' / ' + view.ontimeTarget) +
              row('被甩锅', view.blamedCount + ' 次 · 反杀 ' + view.blameReturned + ' 次') +
              row('Boss 讨伐', view.bossKills + ' 次') +
            '</div>' +
            '<div class="ux-week-sec">本周称号</div>' +
            '<div class="ux-week-title">' + escHtml(view.weekTitle) + '</div>' +
            (goalRows ? '<div class="ux-week-sec">周目标</div>' + goalRows +
              '<button class="ux-goal-claim" data-v57-claim-weekly="' + (view.goals.every(function (g) { return g.done; }) ? '1' : '0') + '">领取周目标奖励</button>' : '') +
            '<div class="ux-week-sec">下周预告</div>' + hookLines +
            '<button class="ux-week-close" data-v57-close-weekly>收下，下周继续</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    layer.querySelector('[data-v57-close-weekly]').addEventListener('click', function () {
      layer.innerHTML = '';
      refresh();
    });
    var claimBtn = layer.querySelector('[data-v57-claim-weekly]');
    if (claimBtn) {
      claimBtn.addEventListener('click', function () {
        try {
          var r = f.claimWeeklyReward();
          toast(r.success ? ('周目标奖励：职业经验 +' + (r.professionExp || 0)) : (r.reason || '领取失败'), r.success ? 'success' : 'error');
          layer.innerHTML = '';
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    }
  }

  function v57BindExtra(el) {
    if (!el) return;
    var restBtn = el.querySelector('[data-v57-rest]');
    if (restBtn && !restBtn.dataset.bound) {
      restBtn.dataset.bound = '1';
      restBtn.addEventListener('click', function () {
        var f = facade();
        try {
          var hours = Number(restBtn.getAttribute('data-v57-rest')) || 4;
          f.takeRest(hours);
          toast('休息了一会儿，身体轻松了些。', 'success');
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    }
    var equipBtns = el.querySelectorAll('[data-v57-equip]');
    equipBtns.forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var f = facade();
        try {
          var slot = btn.getAttribute('data-v57-slot') || 'DESK';
          var id = btn.getAttribute('data-v57-equip');
          f.v2EquipItem(slot, id);
          toast('装备完毕。', 'success');
          btn.disabled = true;
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
    /* ── V5.8 绑定 ── */
    var halfDayBtn = el.querySelector('[data-v58-halfday-off]');
    if (halfDayBtn && !halfDayBtn.dataset.bound) {
      halfDayBtn.dataset.bound = '1';
      halfDayBtn.addEventListener('click', function () {
        var f = facade();
        try {
          f.takeHalfDayOff();
          toast('半天假生效：元神开始重新编译。', 'success');
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    }
    el.querySelectorAll('[data-v58-save-preset]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var f = facade();
        try {
          var slot = Number(btn.getAttribute('data-v58-save-preset'));
          var r = f.saveBuildPreset(slot, '配置' + (slot + 1));
          toast(r.ok ? 'Build 配置已保存到槽位 ' + (slot + 1) : (r.reason || '保存失败'), r.ok ? 'success' : 'error');
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
    el.querySelectorAll('[data-v58-apply-preset]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var f = facade();
        try {
          var slot = Number(btn.getAttribute('data-v58-apply-preset'));
          var r = f.applyBuildPreset(slot);
          toast(r.ok ? 'Build 配置已应用（下次进项目生效）' : (r.reason || '应用失败'), r.ok ? 'success' : 'error');
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
    el.querySelectorAll('[data-v58-team-assign]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var f = facade();
        try {
          var r = f.assignTeamTask(btn.getAttribute('data-v58-team-assign'));
          toast(r.ok ? '任务已分派。' : (r.reason || '分派失败'), r.ok ? 'info' : 'error');
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
    el.querySelectorAll('[data-v58-team-mentor]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var f = facade();
        try {
          var r = f.mentorMember(btn.getAttribute('data-v58-team-mentor'));
          toast(r.ok ? '指导完成，他在成长。' : (r.reason || '指导失败'), r.ok ? 'success' : 'error');
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
    el.querySelectorAll('[data-v58-manager-choice]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var f = facade();
        try {
          var kind = btn.getAttribute('data-v58-manager-choice');
          f.recordManagerChoice(kind, kind === 'EXPLOIT' ? '今晚全员加班（免费）' : '今晚强制收工');
          toast(kind === 'EXPLOIT' ? '团队心情down。有些事，做一次就回不去了。' : '团队背后有你。', kind === 'EXPLOIT' ? 'error' : 'success');
          refresh();
        } catch (e) { toast(errMsg(e), 'error'); }
      });
    });
  }

/* ═══ V9.0 五页架构：洞府 / 战斗页 / 养成页 ═══ */

/* 洞府 —— 角色与成长中心（战斗舞台移至独立战斗页） */
/* ═══ V9.1 洞府首页重构：五区结构（资源栏/主角/动态目标/今日修行/快捷入口） ═══ */

/* 动态目标状态机 —— 同一时间只突出一个最重要目标 */
function computeCaveGoal(hud, ab, promo) {
  /* 1. Boss 待战（最高优先：推进被卡牌 Boss 阻塞） */
  if (ab && ab.status === 'BOSS_PENDING') {
    return { kind: 'boss', kicker: '章节 Boss',
      title: '⚔️ ' + (ab.enemy ? escHtml(ab.enemy.name) : 'Boss') + ' 待战',
      desc: '击败它即可推进至第 ' + (ab.stage + 1) + ' 关。卡牌战斗已就绪。',
      cta: '挑战 Boss', nav: 'BATTLE' };
  }
  /* 2. 晋升条件满足 */
  if (promo && promo.allowed) {
    return { kind: 'promo', kicker: '职场晋升',
      title: '晋升条件已满足',
      desc: '答辩通过即可晋升至 ' + (hud ? '第 ' + (hud.careerLevel + 1) + ' 职级' : '下一职级') + '。',
      cta: '完成晋升', nav: 'PROMOTION' };
  }
  /* 3. 新手引导（前 3 关且击杀 < 10） */
  if (ab && ab.stage <= 3 && ab.totalKills < 10) {
    return { kind: 'newbie', kicker: '新手试炼',
      title: '完成首次推关',
      desc: '点击攻击与技能，击败眼前的第一只妖怪。',
      cta: '进入战斗', nav: 'BATTLE' };
  }
  /* 4. 默认：继续修炼推进 */
  var powerNote = '';
  if (ab && ab.powerScore !== undefined && ab.recommendedPower) {
    powerNote = ab.powerScore >= ab.recommendedPower
      ? ' · 战力达标（' + fmtNum(ab.powerScore) + '）'
      : ' · 战力 ' + fmtNum(ab.powerScore) + ' / 推荐 ' + fmtNum(ab.recommendedPower);
  }
  return { kind: 'fight', kicker: '当前章节 · ' + (ab ? escHtml(ab.chapterEmoji + ' ' + ab.chapterTitle) : '修炼'),
    title: '继续修炼：第 ' + (ab ? ab.stage : 1) + ' 关',
    desc: (ab && ab.enemy ? '当前敌人：' + escHtml(ab.enemy.name) : '') + powerNote,
    cta: '继续战斗', nav: 'BATTLE' };
}

  /* ── V44-003/004：统一 GoalActionRouter 与首页「当前推荐目标」引导卡 ── */
  var GOAL_ACTION_CTA_LABELS = {
    RESOLVE_BLOCKING_INCIDENT: '立即处置',
    PROMOTION_DEFENSE: '前往晋升',
    REALM_BREAKTHROUGH: '前往渡劫',
    CLAIM_REWARD: '前往领取',
    RESOLVE_INCIDENT: '前往处理',
    CHALLENGE_BOSS: '前往挑战',
    COMPLETE_KPI: '推进 KPI',
    KEY_MERGE: '前往合成',
    UPGRADE_GROWTH: '前往强化',
    ROUTINE_PROGRESS: '前往修炼',
    FALLBACK: '查看洞府',
  };

  function resolveGoalRouteTarget(actionType, targetSystem) {
    if (actionType === 'RESOLVE_BLOCKING_INCIDENT' || targetSystem === 'incident') return { mode: 'modal', target: 'incident' };
    if (targetSystem === 'messenger') return { mode: 'nav', target: 'MESSENGER' };
    if (actionType === 'PROMOTION_DEFENSE' || targetSystem === 'promotion') return { mode: 'nav', target: 'PROMOTION' };
    if (actionType === 'REALM_BREAKTHROUGH' || targetSystem === 'realm') return { mode: 'nav', target: 'CULTIVATION' };
    if (targetSystem === 'alchemy') return { mode: 'nav', target: 'CRAFT' };
    if (targetSystem === 'offline') return { mode: 'modal', target: 'offline' };
    if (actionType === 'CHALLENGE_BOSS' || targetSystem === 'battle') return { mode: 'nav', target: 'BATTLE' };
    if (actionType === 'COMPLETE_KPI' || targetSystem === 'kpi') return { mode: 'nav', target: 'TASKS' };
    if (actionType === 'KEY_MERGE' || targetSystem === 'merge') return { mode: 'nav', target: 'CAVE' };
    if (targetSystem === 'talent') return { mode: 'nav', target: 'TALENTS' };
    if (targetSystem === 'equipment') return { mode: 'nav', target: 'GROWTH' };
    if (actionType === 'ROUTINE_PROGRESS' || targetSystem === 'cultivation') return { mode: 'nav', target: 'CULTIVATION' };
    return { mode: 'nav', target: 'CAVE' };
  }

  function routeGoalAction(actionType, targetSystem) {
    var route = resolveGoalRouteTarget(actionType, targetSystem);
    if (route.mode === 'modal' && route.target === 'incident') {
      dispatchNextModal({ id: 'pending:manual', kind: 'PENDING', projection: null, open: function () { showOfflineDecisionPopup(); } });
      return route;
    }
    if (route.mode === 'modal' && route.target === 'offline') {
      showWelcomeBackPopup({ forceReopen: true });
      return route;
    }
    _screen = route.target;
    _subPage = null;
    fullRefresh();
    return route;
  }

  try {
    window.__GOAL_ACTION_ROUTER__ = {
      resolve: resolveGoalRouteTarget,
      route: routeGoalAction,
    };
  } catch (e) { /* non-browser */ }

  function renderNextGoalAdvisorCard() {
    var f = facade();
    if (!f || typeof f.queryNextGoalAdvice !== 'function') return '';
    var advice = null;
    try { advice = f.queryNextGoalAdvice(); } catch (e) { return ''; }
    var rec = advice && advice.primary;
    /* 首页（洞府）只展示修仙/职场成长与阻塞处置目标，战斗推关统一归入「战斗」页 */
    if (!rec || !rec.actionable || rec.actionType === 'FALLBACK' || rec.actionType === 'CHALLENGE_BOSS') return '';
    var isBlocking = rec.priority >= 1000;
    var showProgress = rec.progress > 0 && rec.progress < 1;
    var pctVal = Math.round(rec.progress * 100);
    var ctaLabel = GOAL_ACTION_CTA_LABELS[rec.actionType] || '前往处理';
    var badgeText = isBlocking ? '紧急阻塞' : (rec.priority >= 850 ? '核心突破' : '当前推荐');
    return '<section class="ux-next-goal-card' + (isBlocking ? ' is-blocking' : '') + '" data-goal-id="' + escHtml(rec.goalId) + '">' +
      '<div class="ux-ng-head">' +
        '<span class="ux-ng-badge">' + escHtml(badgeText) + '</span>' +
        '<b class="ux-ng-title">' + escHtml(rec.title) + '</b>' +
      '</div>' +
      '<div class="ux-ng-reason">' + escHtml(rec.reason) + '</div>' +
      (showProgress
        ? '<div class="ux-ng-prog"><div class="ux-ng-prog-bar"><div class="ux-ng-prog-fill" style="width:' + pctVal + '%"></div></div><span>' + pctVal + '%</span></div>'
        : '') +
      '<div class="ux-ng-actions">' +
        '<button type="button" class="ux-ng-btn ux-ng-btn--primary" data-action="goalRoute" data-goal-id="' + escHtml(rec.goalId) + '" data-goal-type="' + escHtml(rec.actionType) + '" data-goal-sys="' + escHtml(rec.targetSystem) + '">' + escHtml(ctaLabel) + ' ›</button>' +
        (!isBlocking ? '<button type="button" class="ux-ng-btn ux-ng-btn--ghost" data-action="goalDismiss" data-goal-id="' + escHtml(rec.goalId) + '">换一个</button>' : '') +
      '</div>' +
    '</section>';
  }

function renderCave() {
  var hud = readHUD();
  if (!hud) return emptyState('⏳', '加载中...', '正在唤醒游戏数据');
  var creationState = null;
  try { creationState = facade() && facade().queryCharacterCreation ? facade().queryCharacterCreation() : null; } catch (e) { creationState = null; }
  var backfillBanner = creationState && creationState.status === 'BACKFILL_REQUIRED'
    ? '<button class="v59-backfill-banner" data-creation-action="open-backfill"><span>✦ 老友归来：为角色补录天命</span><small>补录只增加新成长字段，不影响既有进度。</small><b>现在补录 ›</b></button>' : '';

  var f = facade();
  var ab = null;
  try { ab = f && f.queryAutoBattle ? f.queryAutoBattle() : null; } catch (e) { ab = null; }
  var clock = null;
  try { clock = f && f.queryGameClock ? f.queryGameClock() : null; } catch (e) { clock = null; }
  var workView = null;
  try { workView = f && f.queryWorkToday ? f.queryWorkToday() : null; } catch (e) { workView = null; }
  var realmState = null;
  try { realmState = f && f.queryRealmState ? f.queryRealmState() : null; } catch (e) { realmState = null; }
  var rates = readRates();

  var playerName = ab && ab.squad && ab.squad[0] ? ab.squad[0].name : PLAYER_NAME;
  var runningMode = hud.workMode || 'WORK';
  var pending = pendingIssueCount();
  var cultCd = 0;
  try { cultCd = cooldownOf('cultivate'); } catch (eCd) { cultCd = 0; }
  var hasExpReq = hud.requiredExp > 0;
  var expPct = hasExpReq ? Math.min(100, Math.round(hud.cultivationExp / hud.requiredExp * 100)) : 100;
  var isTribulation = !!(realmState && realmState.status === 'TRIBULATION_PENDING');

  /* 日期与上班状态 */
  var nowDate = new Date();
  var dateText = (nowDate.getMonth() + 1) + '月' + nowDate.getDate() + '日';
  var weekName = clock ? (['周日', '周一', '周二', '周三', '周四', '周五', '周六'][clock.weekday] || '') : '';
  var workBadge = '准备开工';
  var isWorkingNow = false;
  if (clock) {
    if (clock.isWeekend) workBadge = '周末修仙';
    else if (clock.isWorkingHours) { workBadge = '上班中'; isWorkingNow = true; }
    else workBadge = clock.hour >= 18 ? '已下班' : '未开工';
  }

  /* 距离下班倒计时 & 今日进度 */
  var countdownMs = workView && typeof workView.countdownMs === 'number' ? workView.countdownMs : 0;
  var countdownText = countdownMs > 0 ? hms(countdownMs) : (clock && clock.isWeekend ? '周末摸鱼' : '自由修仙');
  var countdownCaption = countdownMs > 0 ? '距离下班还有' : '当前工位状态';
  var dayPct = countdownMs > 0
    ? Math.max(0, Math.min(100, Math.round((1 - countdownMs / (9 * 3600 * 1000)) * 100)))
    : 100;
  var todaySalary = workView && workView.todaySalary !== undefined ? workView.todaySalary : hud.salary;

  /* ── 顶栏：国风深墨蓝 + 高对比度纯白/暖金字 + 小师妹宣纸气泡 + 右侧国风快捷图标 ── */
  var topbar = '<header class="ux47-topbar">' +
    '<div class="ux47-top-left">' +
      '<div class="ux47-brand">' + img('brand-title', 'ux47-brand-img') + '</div>' +
      '<div class="ux47-date-box">' +
        '<div class="ux47-date-row"><b>' + escHtml(dateText + ' ' + weekName) + '</b><span class="ux47-status-pill' + (isWorkingNow ? ' is-on' : '') + '">' + escHtml(workBadge) + '</span></div>' +
        '<div class="ux47-career-sub">' + escHtml(hud.careerName || '实习牛马') + ' · ' + escHtml(hud.realm || '炼气一层') + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="ux47-npc-bubble">' +
      '<div class="ux47-npc-text"><span class="ux47-npc-name">小师妹：</span>' + escHtml(npcDynamicLine(hud)) + '</div>' +
      img('face-xiaoshimei', 'ux47-npc-ava') +
    '</div>' +
    '<nav class="ux47-top-nav">' +
      (pending > 0 ? '<button type="button" class="ux47-top-btn is-alert" data-action="openPending"><span class="ux47-top-ico">🚨</span><span>破事(' + pending + ')</span></button>' : '') +
      '<button type="button" class="ux47-top-btn" data-action="openMessenger"><img src="ui-icons/shortcut-sword.png" alt=""><span>飞剑</span>' + (messengerBadgeCount() > 0 ? '<i class="ux47-badge">' + messengerBadgeCount() + '</i>' : '') + '</button>' +
      '<button type="button" class="ux47-top-btn" data-nav="TASKS"><img src="ui-icons/shortcut-task.png" alt=""><span>任务</span></button>' +
      '<button type="button" class="ux47-top-btn" data-nav="PROMOTION"><img src="ui-icons/shortcut-project.png" alt=""><span>晋升</span></button>' +
      '<button type="button" class="ux47-top-btn" data-action="goto" data-page="sect"><img src="ui-icons/shortcut-social.png" alt=""><span>宗门</span></button>' +
      '<button type="button" class="ux47-top-btn" data-action="settings"><img src="ui-icons/shortcut-settings.png" alt=""><span>设置</span></button>' +
    '</nav>' +
  '</header>';

  /* ── 左栏：宣纸米白角色立绘卡（1:1 参考图 3 左栏 + 图 1 角色卡）── */
  var leftCharCard = '<aside class="ux47-paper ux47-char-card">' +
    '<div class="ux47-portrait-frame">' +
      img('home-character', 'ux47-portrait-img') +
      '<span class="ux47-portrait-stamp">牛马</span>' +
    '</div>' +
    '<div class="ux47-char-head">' +
      '<div class="ux47-char-name-row"><b>' + escHtml(playerName) + '</b><span class="ux47-lv-tag">Lv.' + fmtNum(hud.careerLevel || 1) + '</span></div>' +
      '<div class="ux47-char-realm">' + escHtml(hud.careerName || '实习牛马') + ' · ' + escHtml(hud.realm || '炼气一层') + '</div>' +
      '<div class="ux47-exp-bar"><div class="ux47-exp-fill" style="width:' + expPct + '%"></div></div>' +
      '<div class="ux47-exp-text">修为 ' + fmtNum(hud.cultivationExp) + (hasExpReq ? ' / ' + fmtNum(hud.requiredExp) : ' · 圆满') + '</div>' +
      '<button type="button" class="ux47-sect-link" data-action="goto" data-page="sect">宗门：' + escHtml(hud.sectName || '散修') + ' ›</button>' +
    '</div>' +
    '<div class="ux47-char-quote">“上班是肉身，修仙是本心。”</div>' +
    '<div class="ux47-stat-list">' +
      '<div class="ux47-stat-row"><span class="ux47-st-l">💧 修为</span><b>' + fmtNum(hud.cultivationExp) + '</b><small>+' + rates.cultivationPerMin.toFixed(1) + '/分</small></div>' +
      '<div class="ux47-stat-row"><span class="ux47-st-l">💰 工资</span><b>¥' + fmtNum(hud.salary) + '</b><small>+' + rates.salaryPerMin.toFixed(1) + '/分</small></div>' +
      '<div class="ux47-stat-row"><span class="ux47-st-l">💎 灵石</span><b>' + fmtNum(hud.spiritStones) + '</b><small>境界资粮</small></div>' +
      '<div class="ux47-stat-row"><span class="ux47-st-l">☯ 道心</span><b>' + fmtNum(hud.mind) + '/' + fmtNum(hud.maxMind) + '</b><small>' + escHtml(heroPoseText(runningMode)) + '</small></div>' +
    '</div>' +
  '</aside>';

  /* ── 右栏上部：仙侠工位主视觉倒计时横幅（1:1 参考图 3 中上部）── */
  var stageBanner = '<section class="ux47-stage-banner">' +
    '<div class="ux47-stage-left">' +
      '<div class="ux47-stage-kicker">' + escHtml(countdownCaption) + '</div>' +
      '<div class="ux47-stage-clock">' + escHtml(countdownText) + '</div>' +
      '<div class="ux47-stage-prog-label">今日修行进度 ' + dayPct + '%</div>' +
      '<div class="ux47-stage-prog"><div class="ux47-stage-prog-fill" style="width:' + dayPct + '%"></div></div>' +
    '</div>' +
    '<div class="ux47-stage-right">' +
      '<div class="ux47-earn-glass">' +
        '<div class="ux47-earn-title">当前资产</div>' +
        '<div class="ux47-earn-val">¥' + fmtNum(todaySalary) + '</div>' +
        '<div class="ux47-earn-rate">+¥' + rates.salaryPerMin.toFixed(2) + ' / 分钟</div>' +
        '<div class="ux47-earn-rate">修为 +' + rates.cultivationPerMin.toFixed(1) + ' / 分钟</div>' +
      '</div>' +
      '<div class="ux47-scroll-banner">上班不卷<br>修仙不止</div>' +
    '</div>' +
  '</section>';

  /* ── 右栏中部：4 张国风渐变插画行动大卡（1:1 参考图 2 & 图 3）── */
  var actionCards = '<section class="ux47-action-grid">' + HOME_ACTIONS.map(function (a) {
    var isRunning = a.id === runningMode;
    return '<button type="button" class="ux47-act-card ux47-act-card--' + a.cls + (isRunning ? ' is-active' : '') +
      '" data-action="mode" data-mode="' + a.id + '"' + (isRunning ? ' disabled' : '') + '>' +
      '<div class="ux47-act-img-wrap">' + (a.img ? img(a.img, 'ux47-act-img') : '<span class="ux47-act-emoji">' + a.emoji + '</span>') + '</div>' +
      '<div class="ux47-act-title">' + escHtml(a.label) + '</div>' +
      '<div class="ux47-act-sub">' + escHtml(a.sub) + '</div>' +
      (isRunning ? '<span class="ux47-act-tag">进行中 ✓</span>' : '') +
    '</button>';
  }).join('') + '</section>';

  /* ── 右栏下部：宣纸米白「当前修炼与行动」详情卡（1:1 参考图 3 下方宣纸卡）── */
  var currentAct = HOME_ACTIONS[0];
  for (var ai = 0; ai < HOME_ACTIONS.length; ai++) {
    if (HOME_ACTIONS[ai].id === runningMode) { currentAct = HOME_ACTIONS[ai]; break; }
  }
  var detailCard = '<section class="ux47-paper ux47-detail-card">' +
    '<div class="ux47-detail-ico">' + (currentAct.img ? img(currentAct.img, 'ux47-detail-img') : currentAct.emoji) + '</div>' +
    '<div class="ux47-detail-body">' +
      '<div class="ux47-detail-head">' +
        '<b>' + escHtml(currentAct.label) + '</b>' +
        '<span class="ux47-chip-gold">' + escHtml(currentAct.sub) + '</span>' +
        '<span class="ux47-chip-ink">' + escHtml(hud.realm || '炼气一层') + '</span>' +
      '</div>' +
      '<div class="ux47-detail-desc">' + escHtml((currentAct.desc || '').replace(/\n/g, '，')) + '。引气入体，在工位上也能稳步突破。</div>' +
      '<div class="ux47-detail-gains">预计收益：<span>💧 修为 +' + rates.cultivationPerMin.toFixed(1) + '/分</span><span>💰 工资 +¥' + rates.salaryPerMin.toFixed(1) + '/分</span></div>' +
    '</div>' +
    '<div class="ux47-detail-cta">' +
      '<button type="button" class="ux47-gold-cta" data-action="cultivate"' + (cultCd > 0 ? ' disabled' : '') + '>' +
        (cultCd > 0 ? '修炼冷却 ' + Math.ceil(cultCd) + 's' : '⚡ 开始修炼') +
      '</button>' +
      (isTribulation ? '<button type="button" class="ux47-jade-cta" data-nav="CULTIVATION">⚡ 渡劫突破 ›</button>' : '') +
    '</div>' +
  '</section>';

  /* V47 国风宣纸极简首页：无战斗卡、无任务堆砌、无合成盘 */
  /* V10.1 修复：加班询问（OFFERED）在 V47 新首页曾无任何应答入口
     （旧入口 workSceneHtml 只挂在已不可达的 legacy renderHome 上）。
     现以轻量横幅回到洞府首页，复用既有 accept/decline 命令。 */
  var overtimeOffer = null;
  try {
    var otOffer = f && typeof f.queryOvertime === 'function' ? f.queryOvertime() : null;
    if (otOffer && otOffer.status === 'OFFERED') {
      overtimeOffer = '<section class="ux-card ux-overtime-offer" role="alert">' +
        '<div class="ux-task-name">📣 ' + escHtml(otOffer.source === 'FORCED' ? '强制加班通知' : '加班询问') + '（17:55）</div>' +
        '<div class="ux-recipe-desc">' + escHtml(otOffer.free ? '免费加班：不扣款，获得工资与绩效加成。' : '加班将消耗体力，请谨慎选择。') + '</div>' +
        '<div class="ux-dialog-actions">' +
          '<button class="ux-btn ux-btn--blue ux-btn--sm" data-action="acceptFreeOvertime">接受加班</button>' +
          '<button class="ux-btn ux-btn--gray ux-btn--sm" data-action="declineOvertime">婉拒，准时下班</button>' +
        '</div>' +
      '</section>';
    }
  } catch (eOt) { /* 加班查询失败不阻塞首页 */ }
  /* V10.1 修复：18:00 下班结算入口在 V47 新首页曾不可达（doSettle 只在 legacy workSceneHtml） */
  var settleCta = null;
  try {
    var canSettle = f && typeof f.queryCanSettleDay === 'function' ? f.queryCanSettleDay() : false;
    if (canSettle) {
      settleCta = '<section class="ux-card ux-overtime-offer" role="status">' +
        '<div class="ux-task-name">🌇 已到下班时间</div>' +
        '<div class="ux-recipe-desc">今日工时已结算，查看下班结算领取今日收益。</div>' +
        '<div class="ux-dialog-actions"><button class="ux-btn ux-btn--gold ux-btn--sm" data-action="doSettle">查看今日结算</button></div>' +
      '</section>';
    }
  } catch (eSettle) { /* 结算查询失败不阻塞首页 */ }
  return '<div class="ux-home ux47-home">' +
    backfillBanner +
    topbar +
    (overtimeOffer || '') +
    (settleCta || '') +
    '<div class="ux47-layout">' +
      leftCharCard +
      '<div class="ux47-main-col">' +
        stageBanner +
        actionCards +
        detailCard +
      '</div>' +
    '</div>' +
  '</div>';
}

/* 战斗页 —— 舞台即页面（独立一级页） */
function renderBattlePage() {
  var hud = readHUD();
  var ab = null;
  try { ab = facade() && facade().queryAutoBattle ? facade().queryAutoBattle() : null; } catch (e) { ab = null; }
  var promo = null;
  try { promo = facade() && facade().queryPromotionCheck ? facade().queryPromotionCheck() : null; } catch (e) { promo = null; }
  var battleGoal = computeCaveGoal(hud, ab, promo);
  var chapterPct = ab ? Math.round(((ab.stage - 1) % 12) / 12 * 100) : 0;
  var chapterNum = ab ? Math.ceil(ab.stage / 12) : 1;
  var battleGoalCard = battleGoal && battleGoal.kind !== 'promo'
    ? '<section class="ux91-goal ux91-goal--' + battleGoal.kind + '">' +
        '<div class="ux91-goal-kicker">' + battleGoal.kicker + '</div>' +
        '<div class="ux91-goal-title">' + battleGoal.title + '</div>' +
        (battleGoal.desc ? '<div class="ux91-goal-desc">' + battleGoal.desc + '</div>' : '') +
        '<div class="ux91-chapter-bar"><span class="ux91-chapter-label">第' + chapterNum + '章</span>' +
          '<div class="ux91-chapter-progress"><div class="ux91-chapter-fill" style="width:' + chapterPct + '%"></div></div>' +
          '<span class="ux91-chapter-pct">' + chapterPct + '%</span></div>' +
      '</section>'
    : '';
  var v63Battle = '';
  try { v63Battle = window.__V63__ ? window.__V63__.battleAreaHtml() : ''; } catch (e) { v63Battle = ''; }
  var v63HireMenu = '';
  try { v63HireMenu = window.__V63__ ? window.__V63__.hireMenuHtml() : ''; } catch (e) { v63HireMenu = ''; }
  var v64EquipPanel = '';
  try { v64EquipPanel = window.__V63__ ? window.__V63__.equipPanelHtml() : ''; } catch (e) { v64EquipPanel = ''; }
  var v64GoalsPanel = '';
  try { v64GoalsPanel = window.__V63__ ? window.__V63__.goalsPanelHtml() : ''; } catch (e) { v64GoalsPanel = ''; }
  /* V46 迁移表：卡牌 Boss 从挑战页并入战斗页（进行中的卡牌战斗 + 入口卡）。 */
  var cardBoss = '';
  try { cardBoss = battleHtml(); } catch (e) { cardBoss = ''; }
  var run = null;
  try { run = facade() && typeof facade().queryBattle === 'function' ? facade().queryBattle() : null; } catch (e) { run = null; }
  if (!cardBoss) {
    cardBoss = '<div class="ux-card ux-project-intro">' +
      '<div class="ux-task-name">⚔️ 卡牌 Boss · 项目攻坚</div>' +
      '<div class="ux-recipe-desc">回合制卡牌战斗：每回合 3 点能量，从 5 张手牌中出牌进攻或防御，看清敌人意图再结束回合。五波推进：普通 → 精英 → Boss。</div>' +
      '<div class="ux-recipe-desc">Boss 胜利自动完成当前待办，掉落材料与法宝；胜利后可选择一张新卡加入卡组。</div>' +
      '<div class="ux-dialog-actions"><button class="ux-btn ux-btn--gold ux-btn--md" data-action="projectEntry">选择 Build 进入项目</button></div>' +
    '</div>';
  }
  return '<div class="ux-battle-page">' + battleGoalCard + v63Battle + cardBoss + v63HireMenu + v64EquipPanel + v64GoalsPanel + '</div>';
}

/* 养成页 —— 员工/招募/装备/羁绊/合成盘 */
function renderGrowthPage() {
  var hud = readHUD();
  var ab = null;
  try { ab = facade() && facade().queryAutoBattle ? facade().queryAutoBattle() : null; } catch (e) { ab = null; }
  var mergeBoard = '';
  try { mergeBoard = window.__MERGE__ ? window.__MERGE__.boardHtml() : ''; } catch (e) { mergeBoard = ''; }
  var hireInline = '';
  try { hireInline = window.__V63__ ? window.__V63__.hirePanelContent() : ''; } catch (e) { hireInline = ''; }
  var equipInline = '';
  try { equipInline = window.__V63__ ? window.__V63__.equipPanelContent() : ''; } catch (e) { equipInline = ''; }

  /* 羁绊一览（激活中 + 全部四种定义） */
  var synActive = (ab && ab.synergies) || [];
  var SYN_ALL = [
    { id: 'JAVA_QA', name: '代码暴击', emoji: '☕', desc: 'Java+测试：暴击伤害提升，对护盾敌人+30%' },
    { id: 'FRONTEND_DEVOPS', name: '稳定发布', emoji: '🎨', desc: '前端+运维：护盾回复提升' },
    { id: 'QA_FRONTEND', name: '弱点标记', emoji: '🐛', desc: '测试+前端：弱点窗口伤害提升' },
    { id: 'JAVA_DEVOPS', name: '一键回滚', emoji: '🔧', desc: 'Java+运维：回滚护盾' },
  ];
  var activeIds = {};
  synActive.forEach(function (s) { activeIds[s.name] = 1; });
  var synHtml = '<section class="ux-grow-card"><div class="ux-grow-title">🔗 职业羁绊</div><div class="ux-grow-syns">';
  SYN_ALL.forEach(function (def) {
    var on = !!activeIds[def.name] || synActive.some(function (s) { return s.name === def.name || s.id === def.id; });
    synHtml += '<div class="ux-grow-syn' + (on ? ' is-on' : '') + '"><b>' + def.emoji + ' ' + escHtml(def.name) + (on ? ' · 已激活' : '') + '</b><small>' + escHtml(def.desc) + '</small></div>';
  });
  synHtml += '</div></section>';

  var squadSummary = '';
  if (ab && ab.squad) {
    squadSummary = '<section class="ux-grow-card"><div class="ux-grow-title">👥 项目小队（' + ab.squad.length + '/5）</div><div class="ux-grow-squad">';
    ab.squad.forEach(function (m) {
      squadSummary += '<div class="ux-grow-member"><b>' + escHtml(m.name) + '</b><small>' + escHtml(m.professionLabel || '') + ' · Lv.' + m.level + '</small></div>';
    });
    squadSummary += '</div></section>';
  }

  return '<div class="ux-home ux-grow-page">' +
    '<div class="ux-home-main">' +
      '<section class="ux-grow-card"><div class="ux-grow-title">⚡ 战力 ' + (ab && ab.powerScore !== undefined ? fmtNum(ab.powerScore) : '--') +
        (ab && ab.recommendedPower ? '<small class="ux-grow-rec">当前关推荐 ' + fmtNum(ab.recommendedPower) + '</small>' : '') + '</div></section>' +
      squadSummary +
      '<section class="ux-grow-card"><div class="ux-grow-title">🧑‍🤝‍🧑 招募队员</div>' + hireInline + '</section>' +
      '<section class="ux-grow-card"><div class="ux-grow-title">🎽 装备与强化</div>' + equipInline + '</section>' +
      synHtml +
    '</div>' +
  '</div>';
}

/* V46 定稿（§五）：职场页 —— 晋升/KPI + 员工/招募/羁绊 + 更多功能网格。
   由 renderPromotion（含 KPI 行）+ renderGrowthPage（员工/招募/装备/羁绊）组合，
   原 MORE 页的功能以「更多功能」网格保留入口（不占第六个导航位）。 */
function renderWorkPage() {
  var promo = '';
  try { promo = renderPromotion(); } catch (e) { promo = ''; }
  var growth = '';
  try { growth = renderGrowthPage(); } catch (e) { growth = ''; }
  var grid = '<div class="ux-home ux-grow-page"><div class="ux-home-main">' +
    '<section class="ux-grow-card"><div class="ux-grow-title">🧭 更多功能</div><div class="ux-more-grid">' +
      moreItem('npc', '🧑‍🤝‍🧑', '人际', '六位核心NPC关系') +
      moreItem('sect', '⚔️', '宗门', '选择你的流派') +
      moreItem('leaderboard', '🏆', '排行榜', '修为职级大比拼') +
      moreItem('friends', '👥', '好友', '拜访好友赠灵石') +
      moreItem('achievements', '📜', '成就', '职场修仙履历') +
      moreItem('codex', '📚', '图鉴', '怪物·Boss·装备·事件') +
      moreItem('settlement', '🌇', '结算', '今日下班结算') +
      moreItem('settings', '⚙️', '设置', '音效与存档') +
    '</div></section>' +
  '</div></div>';
  return '<div class="ux-work-page">' + promo + growth + grid + '</div>';
}

  /* V9.0 标记 */
  function renderCurrent() {
    var fCharacter = facade();
    var characterState = null;
    if (fCharacter && typeof fCharacter.queryCharacterCreation === 'function') {
      try { characterState = fCharacter.queryCharacterCreation(); } catch (e) { characterState = null; }
    }
    if (characterState && characterState.isNewCharacterCreationRequired) return renderCharacterWizard(characterState);
    if (_showBackfill && characterState && characterState.status === 'BACKFILL_REQUIRED') return renderCharacterWizard(characterState);
    if (fCharacter && typeof fCharacter.queryCharacterOnboarding === 'function') {
      var onboarding = null;
      try { onboarding = fCharacter.queryCharacterOnboarding(); } catch (e) { onboarding = null; }
      if (onboarding && onboarding.step !== 'COMPLETE') return renderOnboarding(onboarding);
    }
    var page = currentPage();
    switch (page) {
      case 'HOME': return renderCave(); /* V9.0 */
      case 'CAVE': return renderCave();
      case 'BATTLE': return renderBattlePage();
      case 'WORK': return renderWorkPage(); /* V46 定稿：职场页 */
      case 'GROWTH': return renderGrowthPage();
      case 'TASKS': return renderTasks();
      case 'PROJECT': return renderProject();
      case 'CULTIVATION': return renderCultivation();
      case 'TALENTS': return renderTalents();
      case 'SHOP': return renderShop();
      case 'MESSENGER': return renderMessenger();
      case 'CRAFT': return renderCraft();
      case 'PROMOTION': {
        var hudP = readHUD();
        var v2Html = V2 && hudP ? V2.promotionPageHtml(hudP, readKpi(), readCareerAt(hudP.careerLevel + 1)) : null;
        if (v2Html) return v2Html;
        return renderPromotion();
      }
      case 'TECHNIQUES': return V2 ? V2.renderTechniques() : emptyState('📖', '功法', 'V2 数据未就绪');
      case 'EQUIPMENT': return V2 ? V2.renderEquipment() : emptyState('🎽', '法宝', 'V2 数据未就绪');
      case 'NPC': return V2 ? V2.renderNpc() : emptyState('🧑‍🤝‍🧑', '人际', 'V2 数据未就绪');
      case 'SETTLEMENT': return V2 ? V2.renderSettlementPage() : emptyState('🌇', '结算', 'V2 数据未就绪');
      case 'DEV': return V2 ? V2.renderDev() : emptyState('🚫', 'DEV', 'V2 数据未就绪');
      case 'MORE': return renderMore();
      case 'PROFESSION': return renderProfession();
      case 'CODEX': return renderCodex();
      case 'CAREER': return v58renderCareer();
      case 'SECT': return renderSect();
      case 'LEADERBOARD': return renderLeaderboard();
      case 'FRIENDS': return renderFriends();
      case 'ACHIEVEMENTS': return renderAchievements();
      case 'SETTINGS': return renderSettings();
      default: return renderHome();
    }
  }

  var CREATION_STEP_LABELS = ['选择行业', '职业方向', '具体职业', '创建身份', '天命推演', '自由加点', '确认入职'];
  var CREATION_STEP_IDS = ['INDUSTRY', 'DIRECTION', 'PROFESSION', 'IDENTITY', 'DESTINY', 'ALLOCATION', 'CONFIRM'];
  var CREATION_STAT_LABELS = { insight: '悟性', constitution: '根骨', perception: '神识', fortune: '机缘', willpower: '心性' };
  var CREATION_DESTINY = {
    LABOR_SAINT: { name: '天生牛马圣体', benefit: '疲劳增长降低 20%。', cost: '当前没有额外负面命格效果。', fit: '适合所有职业的稳健耐久路线。' },
    KING_OF_GRIND: { name: '绝世卷王', benefit: '职业技能成长提高 20%。', cost: '工作和修炼时的道心消耗提高 25%。', fit: '适合希望更快积累职业经验的路线。' },
    FISHING_IMMORTAL: { name: '摸鱼仙尊转世', benefit: '摸鱼类奇遇事件触发权重提高 50%。', cost: '常规工作结算降低 10%。', fit: '适合慢节奏摸鱼流派：奇遇更多，但常规工作与修炼结算打九折。' },
    SCAPEGOAT: { name: '天选背锅侠', benefit: '成功化解责任事件后，绩效成长提高 50%。', cost: '背锅类负面事件触发权重提高 50%。', fit: '适合通过责任事件处理来成长的职业路线。' },
    CODE_SPIRIT: { name: '代码通灵体', benefit: '技术任务进度提高 10%。', cost: '非技术事项没有额外加成。', fit: '契合互联网技术研发方向，不提供通用战斗加成。' },
    SOCIAL_FATE: { name: '社交天命者', benefit: 'NPC 协助提高 15%，正向关系成长提高 25%。', cost: '独处型任务进度降低 10%。', fit: '适合依赖 NPC 协作与关系成长的路线。' }
  };

  function characterDraft(state) { return state && state.draft ? state.draft : null; }
  function creationSelected(draft, key, value) { return draft && draft[key] === value ? ' is-selected' : ''; }
  function renderCharacterWizard(state) {
    var draft = characterDraft(state);
    if (!draft) return '<section class="v59-creation-error"><h1>角色创建草稿无法读取</h1><p>' + escHtml(state && state.error || '草稿暂不可用，存档已保留。') + '</p></section>';
    var backfill = draft.mode === 'BACKFILL';
    var stepIndex = CREATION_STEP_IDS.indexOf(draft.step);
    var stepTitle = backfill ? '补录天命' : (CREATION_STEP_LABELS[Math.max(0, stepIndex)] || '确认入职');
    var progress = backfill ? '' : '<div class="v59-stepper">' + CREATION_STEP_LABELS.map(function (label, index) {
      return '<span class="' + (index < stepIndex ? 'is-done ' : '') + (index === stepIndex ? 'is-current' : '') + '"><i>' + (index + 1) + '</i>' + escHtml(label) + '</span>';
    }).join('') + '</div>';
    var profile = '<aside class="v59-profile"><div class="v59-avatar v59-avatar--' + escHtml(draft.avatarId) + '">🧑‍💻</div><span class="v59-kicker">牛马宗 · 入职档案</span><h2>' + escHtml(draft.nickname || '待命名修士') + '</h2><p>' + escHtml(draft.professionId || '尚未选择职业') + '</p><div class="v59-profile-note">工位即洞府<br>日报即经文</div></aside>';
    var content = backfill ? renderBackfillStep(draft) : renderCreationStep(draft);
    /* V6.8 P0: block the dead-end click until the profession is actually confirmed
       by the service, and say so on the button itself instead of a transient toast. */
    var needsProfession = draft.step === 'PROFESSION' && !draft.professionConfirmed;
    var nav = backfill
      ? '<footer class="v59-actions"><button class="v59-btn v59-btn--quiet" data-creation-action="close-backfill">稍后补录</button><button class="v59-btn v59-btn--primary" data-creation-action="complete-backfill"' + (!draft.selectedCandidateId ? ' disabled' : '') + '>确认补录天命</button></footer>'
      : '<footer class="v59-actions">' + (stepIndex > 0 ? '<button class="v59-btn v59-btn--quiet" data-creation-action="back">上一步</button>' : '<span></span>') +
        (draft.step === 'CONFIRM'
          ? '<button class="v59-btn v59-btn--primary" data-creation-action="finalize">确认入职</button>'
          : '<button class="v59-btn v59-btn--primary" data-creation-action="advance"' + (needsProfession ? ' disabled aria-disabled="true"' : '') + '>' + (needsProfession ? '请先选择职业' : '下一步') + '</button>') + '</footer>';
    return '<main class="v59-creation"><header class="v59-head"><div><span class="v59-kicker">V5.9-A · 牛马降世</span><h1>' + (backfill ? '老友归来，补录天命' : '选择你的修仙职场命途') + '</h1></div><div class="v59-step-title">' + escHtml(stepTitle) + '</div></header>' + progress + '<div class="v59-layout">' + profile + '<section class="v59-step"><div class="v59-step-content">' + content + '</div>' + nav + '</section></div></main>';
  }

  function creationCard(kind, id, title, detail, selected, disabled) {
    return '<button class="v59-choice' + (selected || '') + '" data-creation-choice="' + escHtml(kind) + ':' + escHtml(id) + '"' + (disabled ? ' disabled aria-disabled="true"' : '') + '><strong>' + escHtml(title) + '</strong><span>' + escHtml(detail) + '</span></button>';
  }

  function renderCreationStep(draft) {
    var f = facade();
    if (draft.step === 'INDUSTRY') return '<h2>选择行业</h2><p>先选定你要踏入的职场天地。</p><div class="v59-choice-grid">' +
      creationCard('industry', 'INTERNET', '互联网', '代码、产品、流量与线上事故交织的修仙世界。', creationSelected(draft, 'industry', 'INTERNET'), false) +
      creationCard('industry', 'FINANCE', '金融', '尚未开放 · 后续版本开启', '', true) + creationCard('industry', 'MEDICAL', '医疗', '尚未开放 · 后续版本开启', '', true) + '</div>';
    if (draft.step === 'DIRECTION') return '<h2>选择职业方向</h2><p>本轮开放技术研发，其余方向将随内容更新解锁。</p><div class="v59-choice-grid">' +
      creationCard('direction', 'TECH_RND', '技术研发', '以代码、测试、系统运维踏上修行路。', creationSelected(draft, 'direction', 'TECH_RND'), false) +
      ['产品设计', '运营增长', '职能管理', '市场商务'].map(function (name) { return creationCard('direction-locked', name, name, '尚未开放', '', true); }).join('') + '</div>';
    if (draft.step === 'PROFESSION') {
      var views = [];
      try { views = f && f.queryProfessions ? f.queryProfessions() : []; } catch (e) { views = []; }
      /* V6.8 P0: the service requires professionConfirmed, not the default professionId.
         Previously the default card rendered as "selected" while advance() kept failing,
         so a new player saw a highlighted card and a dead "下一步" button. */
      var hint = draft.professionConfirmed ? ''
        : '<p class="v59-hint v59-hint--warn">⚠ 请点击上方任意一张职业卡片完成确认，才能继续。</p>';
      return '<h2>选择具体职业</h2><p>职业决定任务池、职业技能与专精路线。</p>' + hint + '<div class="v59-choice-grid">' + views.filter(function (item) { return ['JAVA_BACKEND', 'FRONTEND', 'QA', 'DEVOPS'].indexOf(item.id) >= 0; }).map(function (item) {
        var selected = draft.professionConfirmed ? creationSelected(draft, 'professionId', item.id) : '';
        return creationCard('profession', item.id, item.name, item.title + ' · ' + item.description, selected, item.locked);
      }).join('') + '</div>';
    }
    if (draft.step === 'IDENTITY') return '<h2>创建牛马身份</h2><p>昵称限 12 个可见字符，形象使用本地基础头像。</p><label class="v59-label">角色昵称<input id="v59-nickname" maxlength="24" value="' + escHtml(draft.nickname) + '" autocomplete="nickname"></label><div class="v59-avatar-row">' + [1,2,3,4].map(function (n) {
      var id = 'avatar-' + n;
      return '<button class="v59-avatar-pick' + (draft.avatarId === id ? ' is-selected' : '') + '" data-creation-choice="avatar:' + id + '" aria-label="选择形象 ' + n + '"><span class="v59-avatar v59-avatar--' + id + '">🧑‍💻</span><small>形象 ' + n + '</small></button>';
    }).join('') + '</div><button class="v59-btn v59-btn--quiet" data-creation-action="save-identity">保存昵称与形象</button><h3>选择初始背景</h3><p>背景只带来轻微起步差异，不会造成永久劣势。</p><div class="v59-choice-grid">' +
      creationCard('background', 'ORDINARY_WORKER', '普通打工人', '从平凡工位起步，根骨 +1。', creationSelected(draft, 'background', 'ORDINARY_WORKER'), false) +
      creationCard('background', 'CULTIVATION_GRAD', '科班修士', '系统修行过，悟性 +1。', creationSelected(draft, 'background', 'CULTIVATION_GRAD'), false) +
      creationCard('background', 'CAREER_CHANGER', '半路转行者', '经历方向转换，心性 +1。', creationSelected(draft, 'background', 'CAREER_CHANGER'), false) + '</div>';
    if (draft.step === 'DESTINY') return renderDestinyCandidates(draft, false);
    if (draft.step === 'ALLOCATION') return renderAllocation(draft);
    if (draft.step === 'CONFIRM') {
      var chosen = draft.candidates.find(function (item) { return item.id === draft.selectedCandidateId; });
      var destiny = chosen && CREATION_DESTINY[chosen.destinyId];
      var stats = chosen ? Object.keys(CREATION_STAT_LABELS).map(function (key) { return '<span>' + CREATION_STAT_LABELS[key] + ' <b>' + (chosen.attributes[key] + draft.allocation[key]) + '</b></span>'; }).join('') : '';
      return '<h2>确认入职</h2><p>检查你的角色档案。确认后，创建结果会一次写入正式存档。</p><div class="v59-confirm-card"><div><small>角色</small><b>' + escHtml(draft.nickname) + ' · ' + escHtml(draft.professionId) + '</b><span>出身：' + escHtml(draft.background || '') + '</span></div><div><small>天命</small><b>' + escHtml(destiny ? destiny.name : chosen ? chosen.destinyId : '未选择') + '</b><span>' + (chosen ? '未分配潜力：' + (5 - Object.keys(draft.allocation).reduce(function (sum, key) { return sum + draft.allocation[key]; }, 0)) : '') + '</span></div><div class="v59-stats">' + stats + '</div></div>';
    }
    return '<h2>角色创建</h2>';
  }

  function renderDestinyCandidates(draft, backfill) {
    var selected = draft.selectedCandidateId;
    var cards = draft.candidates.map(function (candidate) {
      var destiny = CREATION_DESTINY[candidate.destinyId] || { name: candidate.destinyId, benefit: '命格效果已记录', cost: '选择后可在角色面板查看' };
      var stats = Object.keys(CREATION_STAT_LABELS).map(function (key) { return '<span><i>' + CREATION_STAT_LABELS[key] + '</i><b>' + candidate.attributes[key] + '</b></span>'; }).join('');
      return '<button class="v59-destiny' + (selected === candidate.id ? ' is-selected' : '') + '" data-creation-choice="candidate:' + escHtml(candidate.id) + '"><span class="v59-destiny-type">' + (candidate.id === 'A' ? '均衡型' : candidate.id === 'B' ? '职业优势型' : '机缘型') + '</span><strong>' + escHtml(destiny.name) + '</strong><div class="v59-stats">' + stats + '</div><small>优点：' + escHtml(destiny.benefit) + '</small><small>代价：' + escHtml(destiny.cost) + '</small><small>职业契合：' + escHtml(destiny.fit || '职业选择不受命格限制。') + '</small></button>';
    }).join('');
    return '<h2>' + (backfill ? '选择一份天命补录' : '天命推演 · 三选一') + '</h2><p>三套基础属性总值均为 50。命格与属性将一起锁定。</p><div class="v59-destiny-grid">' + cards + '</div>' + (!backfill ? '<button class="v59-btn v59-btn--quiet" data-creation-action="reroll"' + (draft.rerollsUsed >= 3 ? ' disabled' : '') + '>重新推演（剩余 ' + (3 - draft.rerollsUsed) + ' 次）</button>' : '');
  }

  function renderAllocation(draft) {
    var candidate = draft.candidates.find(function (item) { return item.id === draft.selectedCandidateId; });
    if (!candidate) return '<h2>自由分配潜力</h2><p>请返回天命推演选择一套属性。</p>';
    var spent = Object.keys(draft.allocation).reduce(function (sum, key) { return sum + draft.allocation[key]; }, 0);
    var remaining = 5 - spent;
    var rows = Object.keys(CREATION_STAT_LABELS).map(function (key) {
      var base = candidate.attributes[key];
      var added = draft.allocation[key] || 0;
      return '<div class="v59-alloc-row"><span>' + CREATION_STAT_LABELS[key] + '</span><b>' + base + ' <i>+' + added + '</i></b><div><button data-creation-action="allocate" data-stat="' + key + '" data-delta="-1"' + (added <= 0 ? ' disabled' : '') + '>−</button><button data-creation-action="allocate" data-stat="' + key + '" data-delta="1"' + (remaining <= 0 || base + added >= 20 ? ' disabled' : '') + '>+</button></div></div>';
    }).join('');
    var preview = Object.keys(CREATION_STAT_LABELS).map(function (key) { return '<span>' + CREATION_STAT_LABELS[key] + ' <b>' + (candidate.attributes[key] + draft.allocation[key]) + '</b></span>'; }).join('');
    return '<h2>自由分配潜力</h2><p>获得 5 点，可分配或保留未用点数。</p><div class="v59-alloc-list">' + rows + '</div><div class="v59-remaining">剩余潜力 <b>' + remaining + '</b> / 5' + (remaining ? '<small>未分配的潜力会保留到未来。</small>' : '') + '</div><button class="v59-btn v59-btn--quiet" data-creation-action="reset-allocation">全部重置</button><div class="v59-preview">最终属性预览 ' + preview + '</div>';
  }

  function renderBackfillStep(draft) {
    return '<h2>为既有角色补录一份天命</h2><p>这只会新增五维属性与命格；既有职业、等级、工资、装备、任务和战斗进度都会保留。</p>' + renderDestinyCandidates(draft, true);
  }

  function renderOnboarding(onboarding) {
    var step = onboarding.step;
    var canStart = step === 'READY';
    return '<main class="v59-onboarding"><span class="v59-kicker">牛马宗 · 入职渡劫</span><div class="v59-onboarding-art">🧑‍💻<i>✦</i></div><h1>' + escHtml(onboarding.title) + '</h1><p>' + escHtml(onboarding.body) + '</p><div class="v59-onboarding-progress">' + escHtml(step.replace('INTRO_', '入职剧情 ')) + '</div><footer class="v59-actions">' +
      '<button class="v59-btn v59-btn--quiet" data-creation-action="onboarding-skip">跳过剧情</button>' +
      (canStart ? '<button class="v59-btn v59-btn--primary" data-creation-action="start-game">开始修炼</button>' : '<button class="v59-btn v59-btn--primary" data-creation-action="onboarding-next">继续</button>') + '</footer></main>';
  }

  function renderShell() {
    var overlay = $('#UiOverlay');
    /* V10.1 商业级移植：fullRefresh 重建 DOM 会连带清空 PopupLayer——等同一次弹窗关闭，
       必须通知 V2 复位展示旗标，否则导航后事件弹窗永久静默（closePopup 已有同款通知）。 */
    var dyingLayer = $('#PopupLayer');
    if (dyingLayer && dyingLayer.innerHTML.trim() !== '') {
      try { if (window.V2UI && typeof window.V2UI.notifyPopupClosed === 'function') window.V2UI.notifyPopupClosed(); } catch (e) { /* noop */ }
    }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'UiOverlay';
      // 挂 body 而非 GameDiv: GameDiv 会被 Cocos 侧 resize 逻辑缩小,
      // overlay 需要铺满整个视口。
      document.body.appendChild(overlay);
    }
    var page = currentPage();
    var isHome = page === 'HOME';
    var isSub = !!_subPage;
    var specialFlow = isV59FlowActive();

    var header;
    if (isHome || specialFlow) {
      header = '';
    } else {
      header =
        '<div class="ux-header">' +
          '<button class="ux-back" data-action="back">‹</button>' +
          '<span class="ux-header-title">' + escHtml(PAGE_TITLES[page] || '') + '</span>' +
        '</div>';
    }

    var nav = specialFlow ? '' : '<div class="ux-nav">' + NAV_TABS.map(function (t) {
      var active = !isSub && _screen === t.id;
      var art = t.emoji
        ? '<span class="ux-nav-emoji">' + t.emoji + '</span>'
        : img(active && t.active ? t.active : t.icon);
      return '<button class="ux-nav-item' + (active ? ' ux-nav-item--active' : '') + '" data-nav="' + t.id + '">' +
        art + '<span>' + t.label + '</span></button>';
    }).join('') +
      '<div class="ux-nav-slogan">工作即修行<span>加班是磨砺</span></div>' +
      '</div>';

    overlay.innerHTML =
      '<div class="ux-screen">' +
        header +
        '<div class="ux-body' + (isHome ? ' ux-body--home' : '') + '" id="UiBody">' + renderCurrent() + '</div>' +
        nav +
      '</div>' +
      '<div id="PopupLayer"></div>' +
      '<div class="ux-toast-container" id="ToastBox"></div>';

    bindEvents();
  }

  function isV59FlowActive() {
    var f = facade();
    if (!f) return false;
    try {
      var creation = f.queryCharacterCreation && f.queryCharacterCreation();
      if (creation && (creation.isNewCharacterCreationRequired || (_showBackfill && creation.status === 'BACKFILL_REQUIRED'))) return true;
      var onboarding = f.queryCharacterOnboarding && f.queryCharacterOnboarding();
      return !!(onboarding && onboarding.step !== 'COMPLETE');
    } catch (e) { return false; }
  }

  /* V7.0：战斗舞台结构签名缓存（签名不变时保留节点，sprite 动画不再每秒归零） */
  var _lastBattleSig = '';

  function refresh() {
    var overlay = $('#UiOverlay');
    if (!overlay || !$('#UiBody')) { renderShell(); return; }
    var body = $('#UiBody');
    var scrollTop = body.scrollTop;
    var columnScroll = $$('.ux-home-col', body).map(function (column) { return column.scrollTop; });
    /* 首页单列滚动；刷新保留当前位置，确保下方卡牌仍可操作。 */
    body.classList.toggle('ux-body--home', currentPage() === 'HOME' || currentPage() === 'CAVE' || currentPage() === 'BATTLE');
    /* V7.0 P1：战斗舞台常驻 — 签名未变时保留 #Ux63BattleArea 节点跨重绘，
       hp/冷却/DPS 由 tick() 局部更新；签名变化（换关/换敌/阵容变化）才重建。 */
    var preservedBattle = null;
    try {
      var v63ab = window.__V63__;
      if ((currentPage() === 'HOME' || currentPage() === 'BATTLE') && v63ab && typeof v63ab.battleSignature === 'function') {
        var curBattle = document.getElementById('Ux63BattleArea');
        var fNow = facade();
        var vNow = (fNow && typeof fNow.queryAutoBattle === 'function') ? fNow.queryAutoBattle() : null;
        if (curBattle && vNow && vNow.enemy) {
          var sig = v63ab.battleSignature(vNow);
          if (_lastBattleSig !== '' && sig === _lastBattleSig) preservedBattle = curBattle;
          _lastBattleSig = sig;
        } else {
          _lastBattleSig = '';
        }
      } else {
        _lastBattleSig = '';
      }
    } catch (e) { preservedBattle = null; _lastBattleSig = ''; }
    /* 只重绘 body + header 内容，保持弹窗/toast 层不被打断 */
    body.innerHTML = renderCurrent();
    if (preservedBattle && preservedBattle.parentNode) {
      var freshBattle = document.getElementById('Ux63BattleArea');
      if (freshBattle && freshBattle !== preservedBattle) {
        freshBattle.parentNode.replaceChild(preservedBattle, freshBattle);
      }
    }
    try { if (window.__V63__ && window.__V63__.mountSprites) window.__V63__.mountSprites(); } catch (e) { /* sprite 挂载失败不影响渲染 */ }
    body.scrollTop = scrollTop;
    $$('.ux-home-col', body).forEach(function (column, index) {
      if (columnScroll[index] != null) {
        /* Force the new column's scroll metrics before restoring its position. */
        void column.offsetHeight;
        column.scrollTop = columnScroll[index];
      }
    });
    bindEvents();
    if (currentPage() === 'PROJECT') spawnBattleFloats();
  }

  function fullRefresh() { renderShell(); }

  /* ── 事件绑定 (委托) ── */

  /* V11-F2：overlay 设置态统一读自 context.settings（持久化单一源）。
     此前硬编码 {sfx:true,bgm:true,notify:false}，开关只在 overlay 内存里翻转、
     与 S3 接线的 AudioService/SettingsService 完全脱节。 */
  var _talentTab = 'CAREER';
  var _settings = null;
  function overlaySettings() {
    if (_settings) return _settings;
    var base = { sfx: true, bgm: true, notify: false };
    try {
      var s = facade() && facade().context && facade().context.settings;
      if (s) {
        base.sfx = s.sfxEnabled !== false;
        base.bgm = s.musicEnabled !== false;
      }
    } catch (e) { /* 设置服务缺席时保持默认 */ }
    _settings = base;
    return _settings;
  }


  /* V5.5 §18：战斗飘字——从新增日志行提取伤害数字，向敌人卡注入上飘淡出元素。 */
  var _battleLogSeen = 0;
  var _lastLogLine = '';
  var _floatCount = 0;
  var MAX_FLOATING_TEXT = 30; /* V5.8 §37：浮字上限，超出丢弃最旧 */

  function spawnBattleFloats() {
    var f = facade();
    if (!f || typeof f.queryBattle !== 'function') return;
    var run = null;
    try { run = f.queryBattle(); } catch (e) { return; }
    if (!run || !run.log) { _battleLogSeen = 0; return; }
    var log = run.log;
    /* V5.8 修复：persist 窗口 12 条会导致 log.length 停止增长——按最后一条内容追踪 */
    var lastLine = log.length ? log[log.length - 1] : '';
    if (log.length < _battleLogSeen || (log.length === _battleLogSeen && lastLine === _lastLogLine)) { _battleLogSeen = log.length; _lastLogLine = lastLine; return; }
    var fresh = _battleLogSeen > 0 && log.length > _battleLogSeen ? log.slice(Math.min(_battleLogSeen, Math.max(0, log.length - 3))) : log.slice(-2);
    _battleLogSeen = log.length;
    _lastLogLine = lastLine;
    var cards = document.querySelectorAll('.ux-bt-enemy');
    if (!cards.length) return;
    var idx = 0;
    fresh.forEach(function (line) {
      var m = line.match(/造成 (d+) 点伤害/);
      var heal = line.match(/回复 (d+)/);
      var crit = /暴击/.test(line);
      var weak = /破绽|弱点/.test(line);
      var miss = /落空|MISS/i.test(line);
      var shield = /护盾|结界/.test(line);
      var phase = /Phase 2/.test(line);
      if (!m && !heal && !miss && !shield && !phase) return;
      var card = cards[idx % cards.length];
      idx += 1;
      var layer = card.querySelector('.ux-float-layer');
      if (!layer) return;
      /* §37：浮字池上限 */
      if (_floatCount >= MAX_FLOATING_TEXT) {
        var oldest = layer.querySelector('.ux-bt-float');
        if (oldest) { oldest.remove(); _floatCount -= 1; }
        else return;
      }
      var el = document.createElement('span');
      /* §14.1：分类反馈——普通轻/暴击大/弱点/治疗绿/护盾蓝/Phase 红 */
      el.className = 'ux-bt-float' + (crit ? ' crit' : '') + (heal ? ' heal' : '') + (weak ? ' weak' : '') + (miss ? ' miss' : '') + (shield ? ' shield' : '') + (phase ? ' phase' : '');
      el.textContent = phase ? 'PHASE 2' : (miss ? 'MISS' : (shield ? '盾' : (heal ? '+' + heal[1] : (weak ? '弱点 -' + m[1] : (crit ? '暴击 -' + m[1] + '!' : '-' + m[1])))));
      layer.appendChild(el);
      _floatCount += 1;
      setTimeout(function () { el.remove(); _floatCount = Math.max(0, _floatCount - 1); }, 800);
    });
  }

  function bindEvents() {
    var overlay = $('#UiOverlay');
    if (!overlay) return;

    /* V6.8 P1: every refresh() rebuilds #UiBody, so an unsaved nickname typed
       in "创建身份" was reset to the draft default as soon as the player clicked
       a background/avatar card. Persist it on blur (change) before the click.
       Assigned as a property (like the existing onclick delegate) so repeated
       bindEvents() calls cannot accumulate listeners. */
    overlay.onchange = function (e) {
      var t = e.target;
      if (!t || t.id !== 'v59-nickname') return;
      try {
        var f = facade();
        var q = f && f.queryCharacterCreation ? f.queryCharacterCreation() : null;
        if (q && q.draft && q.draft.step === 'IDENTITY' && t.value !== q.draft.nickname) {
          f.characterCreationSetIdentity(t.value, q.draft.avatarId);
        }
      } catch (err) { /* a failed draft write must not block character creation */ }
    };

    /* V9.0 移动端：点击攻击 touchend 即时响应 —— 纯 touch 环境（H5/小游戏）可能
       不合成 click，且 touchstart 响应手感更快。preventDefault 防止合成 click 双发。 */
    if (!overlay.__touchWired) {
      overlay.__touchWired = true;
      overlay.addEventListener('touchend', function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        var el = document.elementFromPoint(t.clientX, t.clientY);
        var target = el && el.closest ? el.closest('[data-action="v63-tapAttack"]') : null;
        if (!target) return;
        e.preventDefault();
        try { if (window.__V63__ && window.__V63__.handleClick(target, 'v63-tapAttack')) return; } catch (err) { /* 触摸路径失败不影响 click 路径 */ }
      }, { passive: false });
    }
    // V10 ULTIMATE §16：音效音量滑杆（input 事件独立于点击委托）。
    overlay.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'SfxVolumeSlider' && window.__UI_SFX__) {
        try { window.__UI_SFX__.setVolume(Number(e.target.value) / 100); } catch (eVol) { /* 音量失败不影响游戏 */ }
      }
    });
    overlay.onclick = function (e) {
      /* V10.1 商业级移植：点击解锁型弹窗遮罩空白处直接关闭（锁定型必须作答）。 */
      if (e.target && e.target.classList && e.target.classList.contains('ux-modal-layer')) {
        if (e.target.dataset.locked !== '1') { closePopup(); refresh(); }
        return;
      }
      var el = e.target.closest ? e.target.closest('[data-action],[data-nav],[data-select-action],[data-open-conversation],[data-reply],[data-choose-profession],[data-goto-page],[data-tasktab],[data-crafttab],[data-lbtab],[data-ftab],[data-achtab],[data-codex-tab],[data-creation-action],[data-creation-choice],[data-enemy-uid],[data-ai-npc],[data-ai-send]') : null;
      if (!el) return;

      // V10 ULTIMATE §16：事件音效映射（具体事件覆盖默认点击音）。
      try {
        if (window.__UI_SFX__) {
          var _act = el.dataset.action || '';
          var _sfxMap = {
            'v63-tapAttack': 'ATTACK',
            battleSkill: 'SKILL',
            battlePlayCard: 'CARD_PLAY',
            battleEndTurn: 'CARD_DRAW',
            projectEntry: 'BOSS_INTRO',
            'v63-gotoCardBattle': 'BOSS_INTRO',
            promote: 'PROMOTION',
            claimGoal: 'CLAIM',
            claimAch: 'CLAIM',
            claim: 'CLAIM',
            'v63-upgradeClick': 'LEVELUP',
          };
          window.__UI_SFX__.play(_sfxMap[_act] || 'CLICK');
        }
      } catch (eSfx) { /* 音效失败不影响游戏 */ }

      // V6.1 Game Feel：全局点击涟漪反馈
      try { if (window.__GAME_FEEL__) window.__GAME_FEEL__.click(el); } catch (eGF) { /* 特效失败不影响游戏 */ }

      // V5.9-O.2：卡牌目标选择 —— 已选牌时点击敌人 = 施放
      if (el.dataset.enemyUid && window.__BATTLE_CARD__ && window.__BATTLE_CARD__.isSelecting()) {
        if (window.__BATTLE_CARD__.handleEnemyClick(el.dataset.enemyUid)) refresh();
        return;
      }

      if (el.dataset.creationChoice) {
        var choiceParts = el.dataset.creationChoice.split(':');
        var choiceKind = choiceParts[0];
        var choiceValue = choiceParts.slice(1).join(':');
        var fCreation = facade();
        var choiceResult = null;
        try {
          if (choiceKind === 'industry') choiceResult = fCreation.characterCreationSelectIndustry(choiceValue);
          else if (choiceKind === 'direction') choiceResult = fCreation.characterCreationSelectDirection(choiceValue);
          else if (choiceKind === 'profession') choiceResult = fCreation.characterCreationSelectProfession(choiceValue);
          else if (choiceKind === 'avatar') {
            var nicknameInput = $('#v59-nickname');
            choiceResult = fCreation.characterCreationSetIdentity(nicknameInput ? nicknameInput.value : '', choiceValue);
          } else if (choiceKind === 'background') choiceResult = fCreation.characterCreationSetBackground(choiceValue);
          else if (choiceKind === 'candidate') choiceResult = fCreation.characterCreationSelectCandidate(choiceValue);
          if (choiceResult && !choiceResult.success) toast(choiceResult.reason || '选择失败', 'error');
        } catch (creationError) { toast(errMsg(creationError), 'error'); }
        refresh();
        return;
      }
      if (el.dataset.creationAction) {
        var fCreationAction = facade();
        var creationResult = null;
        try {
          switch (el.dataset.creationAction) {
            case 'back': creationResult = fCreationAction.characterCreationBack(); break;
            case 'advance': creationResult = fCreationAction.characterCreationAdvance(); break;
            case 'save-identity': {
              var identityInput = $('#v59-nickname');
              var selectedAvatar = $('.v59-avatar-pick.is-selected');
              var avatarId = selectedAvatar ? selectedAvatar.dataset.creationChoice.split(':')[1] : (fCreationAction.queryCharacterCreation().draft.avatarId);
              creationResult = fCreationAction.characterCreationSetIdentity(identityInput ? identityInput.value : '', avatarId);
              /* V10.2 DEF-012：保存昵称与形象成功后，若身份三要素（昵称/形象/出身）齐备则自动前进到下一步；
                 不齐备（例如出身未选）时 advance 会被服务层校验拦下，静默保持当前步即可。 */
              if (creationResult && creationResult.success) {
                var identityAdvance = fCreationAction.characterCreationAdvance();
                if (identityAdvance && identityAdvance.success) creationResult = identityAdvance;
              }
              break;
            }
            case 'reroll': creationResult = fCreationAction.characterCreationReroll(); break;
            case 'allocate': creationResult = fCreationAction.characterCreationAllocate(el.dataset.stat, Number(el.dataset.delta)); break;
            case 'reset-allocation': creationResult = fCreationAction.characterCreationResetAllocation(); break;
            case 'finalize': creationResult = fCreationAction.characterCreationFinalize(); break;
            case 'complete-backfill': creationResult = fCreationAction.characterCreationCompleteBackfill(); if (creationResult.success) _showBackfill = false; break;
            case 'open-backfill': _showBackfill = true; break;
            case 'close-backfill': _showBackfill = false; break;
            case 'onboarding-next': creationResult = fCreationAction.characterCreationAdvanceOnboarding(); break;
            case 'onboarding-skip': creationResult = fCreationAction.characterCreationSkipOnboarding(); break;
            case 'start-game': creationResult = fCreationAction.characterCreationStartGame(); break;
          }
          if (creationResult && !creationResult.success) toast(creationResult.reason || '操作失败', 'error');
          else if (el.dataset.creationAction === 'finalize') toast('入职确认完成，迎接你的第一张工单。', 'success');
          else if (el.dataset.creationAction === 'complete-backfill') toast('天命补录完成，原有修行进度已保留。', 'success');
        } catch (creationError) { toast(errMsg(creationError), 'error'); }
        fullRefresh();
        return;
      }

      if (el.dataset.gotoPage) {
        _screen = el.dataset.gotoPage;
        _subPage = null;
        fullRefresh();
        return;
      }
      if (el.dataset.chooseProfession) {
        var fProf = facade();
        if (fProf && typeof fProf.chooseProfession === 'function') {
          try {
            var profResult = fProf.chooseProfession(el.dataset.chooseProfession);
            if (profResult.success) {
              toast('道途已定！开始你的牛马修仙之旅。', 'success');
              fullRefresh();
            } else {
              toast(profResult.reason || '选择失败', 'error');
            }
          } catch (err) { toast(errMsg(err), 'error'); }
        }
        return;
      }
      if (el.dataset.reply) {
        var fReply = facade();
        if (fReply && typeof fReply.replyToMessage === 'function') {
          try {
            var replyResult = fReply.replyToMessage(el.dataset.message, el.dataset.reply);
            if (replyResult && replyResult.ok) {
              toast('已回复。灵网归于平静。', 'success');
              _messengerReplyMessageId = null;
            } else {
              toast((replyResult && replyResult.reason) || '回复失败', 'error');
            }
          } catch (err) { toast(errMsg(err), 'error'); }
        }
        refresh();
        return;
      }
      /* V6.1 AI NPC：选中NPC */
      if (el.dataset.aiNpc) {
        _aiActiveNpc = el.dataset.aiNpc;
        _messengerReplyMessageId = null;
        aiGetMessages(_aiActiveNpc); // 触发问候
        refresh();
        // 聚焦输入框
        setTimeout(function () { var inp = document.getElementById('AiChatInput'); if (inp) inp.focus(); }, 50);
        return;
      }
      /* V6.1 AI NPC：发送消息 */
      if (el.dataset.aiSend) {
        var aiInp = document.getElementById('AiChatInput');
        if (aiInp && aiInp.value.trim()) {
          aiSendMessage(el.dataset.aiSend, aiInp.value);
        }
        return;
      }
      if (el.dataset.openConversation) {
        _aiActiveNpc = null; // V6.1: 切回普通会话时取消AI选中
        _messengerActiveConversation = el.dataset.openConversation;
        _messengerReplyMessageId = null;
        var fOpen = facade();
        if (fOpen && typeof fOpen.markConversationRead === 'function') {
          try { fOpen.markConversationRead(_messengerActiveConversation); } catch (err) { /* noop */ }
        }
        refresh();
        return;
      }
      if (el.dataset.selectAction) {
        /* 动作选择器：只切换详情，不发命令（§28） */
        _selectedAction = el.dataset.selectAction;
        refresh();
        return;
      }
      if (el.dataset.nav) {
        var tab = el.dataset.nav;
        /* V10.1 商业级移植：导航不再被解锁型弹窗阻断——点导航自动关闭弹窗再切换。
           锁定型弹窗（data-locked）z-index 压住导航，本分支对真实点击不可达。 */
        if (popupOpen()) closePopup();
        var hadSubPage = !!_subPage;
        _subPage = null;
        if (_screen !== tab || hadSubPage) { _screen = tab; fullRefresh(); }
        return;
      }
      var act = el.dataset.action;
      if (act === 'popupDismiss') { closePopup(); refresh(); return; }
      if (!act) {
        /* 页内 tab 切换 */
        if (el.dataset.tasktab) { _taskTab = el.dataset.tasktab; refresh(); }
        else if (el.dataset.crafttab) { _craftTab = el.dataset.crafttab; refresh(); }
        else if (el.dataset.talenttab) { _talentTab = el.dataset.talenttab; refresh(); }
        else if (el.dataset.lbtab) { _lbTab = el.dataset.lbtab; refresh(); }
        else if (el.dataset.ftab) { _friendTab = el.dataset.ftab; refresh(); }
        else if (el.dataset.achtab) { _achTab = el.dataset.achtab; refresh(); }
        else if (el.dataset.codexTab) { _codexTab = el.dataset.codexTab; refresh(); }
        return;
      }

      /* P0 合成盘主玩法命令（招募/点选合成/引导跳过），由 ui-merge-home.js 消费。 */
      try {
        if (window.__MERGE__ && window.__MERGE__.handleClick(el, act)) return;
      } catch (e) { console.warn('[overlay] merge handler:', e); }

      /* V5.9-F-Z：主页面可玩性面板命令（claimGoal/lifeConsume/gotoTasks/guideSkip）。 */
      try {
        if (window.__V59F__ && window.__V59F__.handleClick(el, act)) return;
      } catch (e) { console.warn('[overlay] v59f handler:', e); }

      /* V6.3：自动战斗区域命令（tapAttack/toggleAuto/upgradeClick/openChest/enterTower/hire等）。 */
      try {
        if (window.__V63__ && window.__V63__.handleClick(el, act)) return;
      } catch (e) { console.warn('[overlay] v63 handler:', e); }

      switch (act) {
        case 'back':
          _subPage = null;
          fullRefresh();
          break;
        case 'goto':
          _subPage = (el.dataset.page || '').toUpperCase();
          if (_subPage === 'SETTINGS') _subPage = 'SETTINGS';
          fullRefresh();
          break;
        case 'settings':
          _subPage = 'SETTINGS';
          fullRefresh();
          break;
        case 'openMessenger':
          _subPage = 'MESSENGER';
          _messengerActiveConversation = null;
          _messengerReplyMessageId = null;
          fullRefresh();
          break;
        case 'gotoTasks':
          _screen = 'TASKS';
          _subPage = null;
          fullRefresh();
          break;
        case 'openPending': {
          var activeForResume = queryActiveIncident();
          if (activeForResume && activeIncidentBattle(activeForResume)) {
            _screen = 'PROJECT'; _subPage = null;
            fullRefresh();
            break;
          }
          var pendingOpened = dispatchNextModal({
            id: 'pending:manual', kind: 'PENDING', projection: null,
            open: function () {},
          });
          if (!pendingOpened && !popupOpen()) toast('暂无可处理的事项，状态已是最新。', 'info');
          refresh();
          break;
        }
        case 'cultivate': {
          var fCult = facade();
          if (!fCult || typeof fCult.cultivate !== 'function') { console.warn('[overlay] cultivate unavailable'); break; }
          try {
            var rCult = fCult.cultivate();
            // V6.1 Game Feel：修炼点击反馈（暴击/连击/飘字/粒子/震屏/音效）
            try { if (window.__GAME_FEEL__) window.__GAME_FEEL__.cultivate(el, rCult); } catch (eGF) { /* 特效失败不影响游戏 */ }
            _cultivateFx = {
              exp: rCult && rCult.cultivationExp !== undefined ? rCult.cultivationExp : 0,
              crit: !!(rCult && rCult.crit),
              critMultiplier: rCult && rCult.critMultiplier || 0,
              combo: rCult && rCult.combo || 0,
              at: Date.now(),
            };
            if (rCult && rCult.cooldownRemaining && rCult.cooldownRemaining > 0) {
              toast('冷却中，还需 ' + Math.ceil(rCult.cooldownRemaining / 1000) + ' 秒', 'info');
            } else if (_cultivateFx.crit) {
              toast('暴击! 修为 +' + (_cultivateFx.exp || 0) + (rCult && rCult.critMultiplier ? ' (x' + rCult.critMultiplier.toFixed(1) + ')' : ''), 'success');
            } else {
              toast('修炼成功，修为 +' + (_cultivateFx.exp || 0), 'success');
            }
            try { if (window.__MERGE__ && window.__MERGE__.noteAction) window.__MERGE__.noteAction('cultivate'); } catch (eMerge) { /* 引导推进失败不影响主流程 */ }
          } catch (e) { toast(errMsg(e), 'error'); }
          refresh();
          break;
        }
        case 'mode': {
          var fMode = facade();
          try {
            var rMode = fMode.changeWorkMode(el.dataset.mode);
            if (rMode && rMode.success === false) toast(rMode.reason || '切换失败', 'error');
            else {
              /* 一键行为：切换成功后详情面板跟随该动作 */
              _selectedAction = el.dataset.mode;
              // V6.1 Game Feel：模式切换反馈
              try { if (window.__GAME_FEEL__) {
                var modeLabel = el.dataset.mode === 'work' ? '搬砖模式' : el.dataset.mode === 'slack' ? '摸鱼模式' : el.dataset.mode === 'overtime' ? '加班模式' : el.dataset.mode;
                window.__GAME_FEEL__.floatAt(el, modeLabel, { kind: 'info' });
                window.__GAME_FEEL__.burstAt(el, { count: 8, color: el.dataset.mode === 'slack' ? '#4ade80' : el.dataset.mode === 'overtime' ? '#f87171' : '#60a5fa' });
              } } catch (eGF) { /* 特效失败不影响游戏 */ }
              try { if (window.__MERGE__ && window.__MERGE__.noteAction) window.__MERGE__.noteAction('mode'); } catch (eMerge) { /* 引导推进失败不影响主流程 */ }
            }
          } catch (e) { toast(errMsg(e), 'error'); }
          refresh();
          break;
        }
        case 'life': {
          var fLife = facade();
          try {
            if (!fLife || typeof fLife.consumeHomeLife !== 'function') throw new Error('今日生活服务尚未就绪');
            var lifeResult = fLife.consumeHomeLife(el.dataset.life);
            if (!lifeResult || !lifeResult.ok) throw new Error((lifeResult && lifeResult.reason) || '消费失败');
            // V6.1 Game Feel：生活消费反馈
            try { if (window.__GAME_FEEL__) window.__GAME_FEEL__.gain(el, '-¥' + lifeResult.cost, { kind: 'info' }); } catch (eGF) { /* 特效失败不影响游戏 */ }
            toast(lifeResult.label + '：-¥' + lifeResult.cost +
              (lifeResult.fatigueDelta ? ' 疲劳 ' + lifeResult.fatigueDelta : '') +
              (lifeResult.mindDelta ? ' 道心 +' + lifeResult.mindDelta : '') +
              ' · 余额 ¥' + lifeResult.balanceAfter, 'success');
            refresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'voluntaryOvertime': {
          var fOvertime = facade();
          try {
            if (!fOvertime) throw new Error('游戏尚未就绪');
            fOvertime.startVoluntaryOvertime(2 * 3600, false);
            try { if (window.__GAME_FEEL__) { window.__GAME_FEEL__.shake('light'); window.__GAME_FEEL__.floatAt(el, '自愿奋斗 2h', { kind: 'damage' }); } } catch (eGF) { /* 特效失败不影响游戏 */ }
            toast('已开启 2 小时自愿奋斗：本次没有工资补偿。', 'info');
            refresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'requestFreeOvertime': {
          var fRequestOvertime = facade();
          try {
            if (!fRequestOvertime) throw new Error('游戏尚未就绪');
            fRequestOvertime.offerOvertime('REQUESTED', true, 2 * 3600);
            toast('老板的免费加班询问已摆到桌面上，选择权在你。', 'info');
            refresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'acceptFreeOvertime': {
          var fAcceptOvertime = facade();
          try {
            if (!fAcceptOvertime) throw new Error('游戏尚未就绪');
            var currentMode = fAcceptOvertime.snapshot().workMode;
            fAcceptOvertime.acceptOvertime(currentMode);
            toast('已接受免费加班。额外工资 ¥0.00。', 'info');
            refresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'declineOvertime': {
          var fDeclineOvertime = facade();
          try {
            if (!fDeclineOvertime) throw new Error('游戏尚未就绪');
            var declineResult = fDeclineOvertime.declineOvertime();
            if (!declineResult.success) throw new Error(declineResult.reason || '当前无法拒绝');
            toast('已婉拒免费加班。准时下班也是一种修行。', 'success');
            refresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'finishOvertime': {
          var fFinish = facade();
          try {
            if (!fFinish) throw new Error('游戏尚未就绪');
            fFinish.finishOvertime();
            toast('加班已结束，记得把自己也保存一下。', 'success');
            refresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'openModal':
          openHomeModal(el.dataset.modal);
          break;
        case 'projectEntry':
          openBuildSelectModal();
          break;
        case 'openIncidentDungeon': {
          var fDungeon = facade();
          if (!fDungeon || typeof fDungeon.startIncidentDungeon !== 'function') { toast('线上禁地未就绪', 'error'); break; }
          try {
            fDungeon.startIncidentDungeon(el.dataset.incident || '');
            toast('进入线上禁地！Boss 已现身。', 'success');
            _screen = 'PROJECT';
            _subPage = null;
            fullRefresh();
          } catch (e) { toast(errMsg(e), 'error'); }
          break;
        }
        case 'battleSkill': {
          var fSkill = facade();
          if (!fSkill || typeof fSkill.castBattleSkill !== 'function') break;
          try {
            fSkill.castBattleSkill(el.dataset.skill);
            try { if (window.__GAME_FEEL__) window.__GAME_FEEL__.battle('skill', { skillId: el.dataset.skill, el: el }); } catch (eGF) { /* 特效失败不影响游戏 */ }
            refresh();
          } catch (eSkill) { toast(errMsg(eSkill), 'error'); }
          break;
        }
        // ── V5.9-O.2 卡牌战斗动作 ──
        case 'battlePlayCard': {
          var fPlay = window.__BATTLE_CARD__;
          if (fPlay) { fPlay.handlePlayCard(el.dataset.card); } // V6.1 Game Feel 由 __BATTLE_CARD__ 内部触发（含状态对比）
          break;
        }
        case 'battleEndTurn': {
          var fEnd = window.__BATTLE_CARD__;
          if (fEnd) { fEnd.handleEndTurn(); } // V6.1 Game Feel 由 __BATTLE_CARD__ 内部触发（含胜负检测）
          break;
        }
        case 'battleUpgradeCard': {
          var fUp = window.__BATTLE_CARD__;
          if (fUp) {
            fUp.handleUpgrade(el.dataset.card);
            fullRefresh();
          }
          break;
        }
        case 'battleRemoveCard': {
          var fRm = window.__BATTLE_CARD__;
          if (fRm) {
            fRm.handleRemoveCard(el.dataset.card);
            fullRefresh();
          }
          break;
        }
        case 'battleDeckPresetToggle': {
          if (window.__BATTLE_CARD__) { window.__BATTLE_CARD__.handleDeckPresetToggle(el.dataset.card); fullRefresh(); }
          break;
        }
        case 'battleDeckPresetSave': {
          if (window.__BATTLE_CARD__) { window.__BATTLE_CARD__.handleDeckPresetSave(el.dataset.slot); fullRefresh(); }
          break;
        }
        case 'battleDeckPresetActivate': {
          if (window.__BATTLE_CARD__) { window.__BATTLE_CARD__.handleDeckPresetActivate(el.dataset.slot); fullRefresh(); }
          break;
        }
        case 'battleDeckPresetDeactivate': {
          if (window.__BATTLE_CARD__) { window.__BATTLE_CARD__.handleDeckPresetDeactivate(); fullRefresh(); }
          break;
        }
        case 'battleTutorialNext': {
          if (window.__BATTLE_CARD__) window.__BATTLE_CARD__.handleTutorialNext();
          break;
        }
        case 'battleTutorialSkip': {
          if (window.__BATTLE_CARD__) window.__BATTLE_CARD__.handleTutorialSkip();
          break;
        }
        case 'professionAction': {
          var fPA = facade();
          if (!fPA) break;
          try {
            var resPA = fPA.performProfessionAction();
            // V6.1 Game Feel：职业行动反馈
            try { if (window.__GAME_FEEL__) { window.__GAME_FEEL__.burstAt(el, { count: 10, color: '#a78bfa' }); window.__GAME_FEEL__.floatAt(el, resPA && resPA.summary ? resPA.summary : '行动完成', { kind: 'gain' }); } } catch (eGF) { /* 特效失败不影响游戏 */ }
            toast(resPA && resPA.summary ? resPA.summary : '行动完成。', 'success');
          } catch (ePA) { toast(errMsg(ePA), 'error'); }
          refresh();
          break;
        }
        case 'abandonBattle': {
          var fAbandon = facade();
          if (fAbandon) {
            try { fAbandon.abandonBattleRun(); toast('你退出了项目。', 'info'); } catch (e) { toast(errMsg(e), 'error'); }
            refresh();
          }
          break;
        }
        case 'closePopup':
          closePopup();
          refresh();
          break;
        case 'goalRoute': {
          var fGoal = facade();
          var targetGoalId = el.dataset.goalId || '';
          var actionType = el.dataset.goalType || '';
          var targetSystem = el.dataset.goalSys || '';
          // Re-validate before routing so stale recommendations never misroute
          if (fGoal && typeof fGoal.queryNextGoalAdvice === 'function') {
            try {
              var fresh = fGoal.queryNextGoalAdvice();
              if (fresh && fresh.primary && fresh.primary.goalId === targetGoalId) {
                actionType = fresh.primary.actionType;
                targetSystem = fresh.primary.targetSystem;
              } else if (fresh && fresh.primary && targetGoalId) {
                toast('目标状态已更新，已为你刷新推荐', 'info');
                fullRefresh();
                break;
              }
            } catch (e) { /* fallback to dataset */ }
          }
          routeGoalAction(actionType, targetSystem);
          break;
        }
        case 'goalDismiss': {
          var fDismiss = facade();
          var dismissId = el.dataset.goalId || '';
          if (fDismiss && typeof fDismiss.dismissNextGoal === 'function' && dismissId) {
            if (fDismiss.dismissNextGoal(dismissId)) {
              toast('已暂缓该推荐（10 分钟内降低权重）', 'info');
              fullRefresh();
            }
          }
          break;
        }
        case 'assignedDone': {
          var fDone = facade();
          if (!fDone) break;
          try {
            var done = fDone.completeAssignedTask(el.dataset.id);
            toast(done && done.summary ? done.summary : '任务完成。', 'success');
          } catch (e) { toast(errMsg(e), 'error'); }
          closePopup();
          refresh();
          break;
        }
        case 'assignedRefuse': {
          var fRefuse = facade();
          if (!fRefuse) break;
          try {
            var refused = fRefuse.refuseAssignedTask(el.dataset.id);
            toast(refused && refused.summary ? refused.summary : '已搁置。', 'info');
          } catch (e) { toast(errMsg(e), 'error'); }
          closePopup();
          refresh();
          break;
        }
        case 'startDefense':
          if (V2) {
            var fPromotion = facade();
            var promotionProjection = null;
            try { promotionProjection = fPromotion && fPromotion.queryPromotionCheckV2 ? fPromotion.queryPromotionCheckV2() : null; } catch (e) { promotionProjection = null; }
            dispatchNextModal({
              id: 'promotion:requested', kind: 'PROMOTION', projection: promotionProjection,
              open: function () { V2.showDefenseModal(); },
            });
          }
          break;
        case 'doSettle': {
          var fSettle = facade();
          if (fSettle) {
            try {
              var view = fSettle.settleDay();
              toast('结算完成：' + view.title + ' · 评级 ' + view.rank, 'success');
            } catch (e) { toast(errMsg(e), 'error'); }
            fullRefresh();
          }
          break;
        }
        case 'devAdvance':
          cmd('devAdvanceTime', Number(el.dataset.arg));
          toast('DEV: 时间已推进', 'info');
          break;
        case 'devJump':
          cmd('devJumpToHour', Math.floor(Number(el.dataset.arg) / 60), Number(el.dataset.arg) % 60);
          toast('DEV: 已跳转', 'info');
          break;
        case 'devNextDay':
          cmd('devJumpToHour', 9, 0);
          toast('DEV: 次日 09:00', 'info');
          break;
        case 'devMind':
          cmd('devSetMind', Number(el.dataset.arg));
          break;
        case 'devDemon':
          cmd('devSetDemon', Number(el.dataset.arg));
          break;
        case 'devMaterial': {
          var matId = el.dataset.arg === '10' ? 'mat_lingcao' : 'mat_page';
          var n = el.dataset.arg === '10' ? 10 : 5;
          cmd('devGrantMaterial', matId, n);
          break;
        }
        case 'devEvent': {
          var fDev = facade();
          if (fDev && fDev.devForceEvent(el.dataset.arg)) toast('DEV: 事件已触发', 'info');
          else toast('触发失败', 'error');
          break;
        }
        case 'techEquip': {
          var fT = facade();
          if (fT) {
            var owned = fT.queryOwnedTechniques();
            var eqd = fT.queryEquippedTechniques();
            var slot = -1;
            for (var si = 0; si < 3; si++) {
              if (eqd[si] === el.dataset.id) { slot = -2; break; }
              if (eqd[si] === null && slot === -1) slot = si;
            }
            if (slot === -2) { toast('已装备该功法', 'info'); break; }
            if (slot === -1) slot = 2;
            cmdResult('v2EquipTechnique', '装备成功', slot, el.dataset.id);
          }
          break;
        }
        case 'techUnequip':
          cmd('v2EquipTechnique', Number(el.dataset.slot), null);
          break;
        case 'techUpgrade':
          cmdResult('v2UpgradeTechnique', '升级成功', el.dataset.id);
          break;
        case 'equipItem': {
          var fE = facade();
          if (fE) {
            var slotMap = { DESK: 'DESK', BADGE: 'BADGE', ACCESSORY: 'ACCESSORY' };
            var slotGuess = el.dataset.slot && el.dataset.slot !== 'DESK' ? el.dataset.slot : guessSlot(fE, el.dataset.id);
            cmdResult('v2EquipItem', '装备成功', slotGuess, el.dataset.id);
          }
          break;
        }
        case 'equipUnequip':
          cmd('v2EquipItem', el.dataset.slot, null);
          break;
        case 'start':
          cmdResult('startTask', '任务已开始', el.dataset.id);
          break;
        case 'claim':
          cmdResult('claimTask', '任务奖励已领取', el.dataset.id);
          cmd('cleanupClaimedTasks');
          break;
        case 'craft':
          // V11-S2：成功反馈带品质（CraftResult.quality），失败由 cmdResult 显示 reason
          cmdResult('craft', function (r) {
            var qLabel = { normal: '普通', good: '良品', fine: '上品', perfect: '极品' }[r && r.quality];
            return '炼制成功！' + (qLabel ? '【' + qLabel + '】' : '');
          }, el.dataset.id);
          break;


        case 'shopBuy': {
          var sf = facade();
          if (!sf) { console.warn('[overlay] shopBuy unavailable'); break; }
          try {
            var sr = sf.buyShopGoods(el.dataset.id);
            if (sr.success) toast('购买成功', 'success');
            else toast(sr.reason || '购买失败', 'error');
          } catch (eSb) { toast(errMsg(eSb), 'error'); }
          refresh();
          break;
        }
        case 'talentUp': {
          var tf = facade();
          if (!tf) { console.warn('[overlay] talentUp unavailable'); break; }
          try {
            var tr = tf.upgradeTalentNode(el.dataset.id);
            if (tr.success) toast('天赋升级成功 Lv.' + tr.newRank, 'success');
            else toast(tr.reason || '无法升级', 'error');
          } catch (eTr) { toast(errMsg(eTr), 'error'); }
          refresh();
          break;
        }
        case 'talentReset': {
          var rf2 = facade();
          if (!rf2) { console.warn('[overlay] talentReset unavailable'); break; }
          try {
            var rr = rf2.resetTalentRoute(_talentTab);
            toast(rr.reason || '已重置', rr.success ? 'success' : 'error');
          } catch (eRr) { toast(errMsg(eRr), 'error'); }
          refresh();
          break;
        }
        case 'craftStart': {
          // V12-R3：炼丹队列——入炉（扣材料+登记完成时间戳），离线/挂机自然完成
          var csf = facade();
          if (!csf) { console.warn('[overlay] craftStart unavailable'); break; }
          try {
            var cr = csf.startCraft(el.dataset.id);
            if (cr.success) {
              toast('已入丹炉，炼制中…', 'success');
            } else {
              toast(cr.reason || '无法开始炼制', 'error');
            }
          } catch (eCs) { toast(errMsg(eCs), 'error'); }
          refresh();
          break;
        }
        case 'craftClaim': {
          // V12-R3：领取成品（同事务清队列键，防重复领取）
          var ccf = facade();
          if (!ccf) { console.warn('[overlay] craftClaim unavailable'); break; }
          try {
            var cc = ccf.claimCraft(el.dataset.id);
            if (cc.ready && cc.success) {
              var qLabel2 = { normal: '普通', good: '良品', fine: '上品', perfect: '极品' }[cc.quality || 'normal'];
              toast('炼成【' + qLabel2 + '】' + el.dataset.id, 'success');
            } else if (cc.ready === false && cc.remainingSeconds !== undefined) {
              toast('尚未炼成，剩余 ' + cc.remainingSeconds + 's', 'info');
            } else {
              toast(cc.reason || '无法领取', 'error');
            }
          } catch (eCc) { toast(errMsg(eCc), 'error'); }
          refresh();
          break;
        }
        case 'realmBreakthrough': {
          // V12-R1：渡劫突破（事务化在 RealmService 内完成；这里只做反馈与刷新）
          var brf = facade();
          if (!brf) { console.warn('[overlay] realmBreakthrough unavailable'); break; }
          try {
            var br = brf.breakthroughRealm();
            if (br.success) {
              try { if (window.__GAME_FEEL__) window.__GAME_FEEL__.promotion(); } catch (eGF2) { /* 特效失败不影响突破 */ }
              toast('渡劫成功！晋入 ' + (br.name || '新境界') + (br.cultivationBonus ? ' · 修炼效率 +' + Math.round(br.cultivationBonus * 100) + '%' : ''), 'success');
            } else {
              try { if (window.__GAME_FEEL__) { window.__GAME_FEEL__.shake('heavy'); } } catch (eGF3) { /* ignore */ }
              toast(br.reason || '渡劫失败，道心不减', 'error');
            }
          } catch (eBr) { toast(errMsg(eBr), 'error'); }
          refresh();
          break;
        }
        case 'promote': {
          var promo = readPromotion();
          var f = facade();
          if (!f) { console.warn('[overlay] promote unavailable'); break; }
          try {
            var r = f.promote(promo.optionId);
            if (r.success) {
              // V6.1 Game Feel：晋升成功大演出（粒子+震屏+音效+横幅）
              try { if (window.__GAME_FEEL__) window.__GAME_FEEL__.promotion(); } catch (eGF) { /* 特效失败不影响游戏 */ }
              toast('渡劫成功！晋升 ' + (r.newLevel ? 'Lv.' + r.newLevel : ''), 'success');
            } else {
              // V6.1 Game Feel：渡劫失败反馈
              try { if (window.__GAME_FEEL__) { window.__GAME_FEEL__.shake('heavy'); window.__GAME_FEEL__.floatAt(el, '渡劫失败', { kind: 'damage' }); } } catch (eGF) { /* 特效失败不影响游戏 */ }
              toast(r.reason || '渡劫失败', 'error');
            }
          } catch (e) { toast(errMsg(e), 'error'); }
          refresh();
          break;
        }
        case 'promoRetry': {
          var pf = facade();
          if (!pf) { console.warn('[overlay] promo retry unavailable'); break; }
          showAdPopup({
            onComplete: function () {
              try {
                pf.showRewardedAdSync('PROMOTION_RETRY', 'PROMOTION_RETRY');
                toast('重试机会已获得', 'success');
              } catch (e) { toast(errMsg(e), 'error'); }
              refresh();
            },
          });
          break;
        }
        case 'sect': {
          var cur = readSects().currentId;
          var sectId = el.dataset.id;
          var sectName = (readSects().sects.filter(function (s) { return s.id === sectId; })[0] || {}).name || '新宗门';
          if (!cur) {
            cmdResult('changeSect', '已拜入' + sectName, sectId);
          } else {
            showDialog('转宗确认', '转宗需要 <b>24 小时</b>冷却，确定要转投 ' + escHtml(sectName) + ' 吗？', [
              { label: '取消', cls: 'gray' },
              { label: '确定转宗', cls: 'gold', onClick: function () { cmdResult('changeSect', '已转投新宗门', sectId); } },
            ], { locked: true });
          }
          break;
        }
        case 'visit':
          cmdResult('sendFriendGift', '拜访成功，已赠送好友灵石', el.dataset.id);
          break;
        case 'copyInvite':
          copyText('NM-2026-XX88');
          toast('邀请码已复制', 'success');
          break;
        case 'claimAch':
          cmd('claimAchievement', el.dataset.id);
          toast('成就奖励已领取', 'success');
          break;
        case 'toggle': {
          var key = el.dataset.key;
          var st = overlaySettings();
          st[key] = !st[key];
          el.className = 'ux-btn ux-btn--' + (st[key] ? 'gold' : 'gray') + ' ux-btn--sm';
          el.textContent = st[key] ? '开' : '关';
          // V10 ULTIMATE §16：音效开关同步到 WebAudio 引擎。
          try {
            if (key === 'sfx' && window.__UI_SFX__) window.__UI_SFX__.setEnabled(st.sfx);
            if (key === 'sfx' && st.sfx) window.__UI_SFX__.play('CLICK');
            // V10.1（遗留 #6）：背景音乐开关 → 程序化 BGM 兜底引擎
            if (key === 'bgm' && window.__UI_SFX__ && window.__UI_SFX__.setBgmEnabled) window.__UI_SFX__.setBgmEnabled(st.bgm);
          } catch (eSfxT) { /* 同步失败不影响设置 */ }
          // V11-F2：同步持久化设置（S3 链路——下次启动 AudioService 自动应用）。
          try {
            var ssvc = facade() && facade().context && facade().context.settings;
            if (ssvc) {
              if (key === 'sfx') ssvc.setSfxEnabled(st.sfx);
              if (key === 'bgm') ssvc.setMusicEnabled(st.bgm);
            }
          } catch (eSync) { /* 持久化失败不影响本地开关 */ }
          break;
        }
        case 'clearSave':
          showDialog('清空存档', '确定要<b style="color:var(--neg)">删除全部存档</b>吗？此操作不可恢复。', [
            { label: '取消', cls: 'gray' },
            {
              label: '确定清空', cls: 'blue', onClick: function () {
                try { facade() && facade().clearSave(); toast('存档已清空', 'success'); }
                catch (e) { toast(errMsg(e), 'error'); }
                refresh();
              },
            },
          ], { locked: true });
          break;
      }
    };

    /* V6.1 AI NPC：回车发送 */
    overlay.onkeydown = function (e) {
      if (e.key !== 'Enter') return;
      var inp = e.target;
      if (inp && inp.id === 'AiChatInput' && inp.value.trim()) {
        e.preventDefault();
        if (!_aiSending) aiSendMessage(_aiActiveNpc, inp.value);
      }
    };
  }

  function guessSlot(f, equipmentId) {
    // 兜底按 id 关键词猜槽位（按钮未携带 data-slot 时）。
    if (/keyboard|monitor|cup|chair|cactus|pillow|desk|filter|mug|plant|hoodie|thinkpad|lunch|footrest|stand/i.test(equipmentId)) return 'DESK';
    if (/badge|usb|token|doc|book|cable/i.test(equipmentId)) return 'BADGE';
    return 'ACCESSORY';
  }

  function copyText(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (e) { /* noop */ }
  }

  /* ═════════════════════════════════════════════════════════
     §8. Hide Cocos canvas (overlay replaces native UI)
     ═════════════════════════════════════════════════════════ */

  function hideCocosUI() {
    var canvas = document.querySelector('#GameDiv canvas');
    if (canvas) { canvas.style.opacity = '0'; canvas.style.pointerEvents = 'none'; }
    var container = document.getElementById('Cocos3dGameContainer');
    if (container) { container.style.opacity = '0'; container.style.pointerEvents = 'none'; }
  }

  /* ═════════════════════════════════════════════════════════
     §9. Public API
     ═════════════════════════════════════════════════════════ */

  /* V8.0 V7.4：子模块（ui-battle-card 等）通过 window.__UI_OVERLAY__.refresh
     触发界面更新——该引用此前从未被创建，5 处调用全部静默失效：
     出牌选中态不渲染、目标高亮缺失。指向同一公共 API。 */
  window.__UI_OVERLAY__ = { refresh: refresh, toast: toast, closePopup: closePopup };

    window.UiOverlay = {
    cmd: cmd,
    toast: toast,
    refresh: refresh,
    fullRefresh: fullRefresh,
    goto: function (page) { _subPage = String(page || '').toUpperCase(); fullRefresh(); },
    openMessenger: function (conversationId) {
      _screen = 'HOME'; _subPage = 'MESSENGER';
      // V6.1: 'ai:xxx' 格式直接打开AI NPC对话
      if (conversationId && conversationId.indexOf('ai:') === 0) {
        _aiActiveNpc = conversationId.slice(3);
        aiGetMessages(_aiActiveNpc);
      } else {
        _aiActiveNpc = null;
        _messengerActiveConversation = conversationId || null;
      }
      _messengerReplyMessageId = null;
      fullRefresh();
    },
    showAdPopup: showAdPopup,
    showOfflinePopup: function () {
      var f = facade();
      if (!f || typeof f.prepareWelcomeBack !== 'function') return;
      var welcome = f.prepareWelcomeBack();
      showOfflinePopup(welcome.settlementId);
    },
    showWelcomeBackPopup: showWelcomeBackPopup,
    showDialog: showDialog,
    closePopup: closePopup,
    dispatchNextModal: dispatchNextModal,
    /* DEV/测试直连：绕过仲裁器优先级，直接渲染战斗结算/技能三选一 */
    showBattleOutcome: function () { maybeShowBattleModals(); },
  };

  /* ═════════════════════════════════════════════════════════
     §10. Init
     ═════════════════════════════════════════════════════════ */

  function init() {
    // F11: 存档读取失败时 bootstrap 已渲染致命错误屏 — overlay 不得覆盖它
    if (window.__NIUNA_LOAD_FAILED__) {
      console.warn('[UI] load-failed state active — overlay stays idle (error screen preserved)');
      return;
    }
    console.log('[UI] Web V1 overlay initializing...');
    hideCocosUI();
    fullRefresh();

    /* 轮询 Facade — 就绪后切真实数据 + 离线收益检查 */
    var attempts = 0;
    var poll = setInterval(function () {
      attempts += 1;
      if (facade()) {
        clearInterval(poll);
        if (_facadeInitialized) return;
        _facadeInitialized = true;
        console.log('[UI] GameFacade ready — switching to live data');
        // BUG-003 修复：facade 就绪时立即占位 _startupWelcomePending（早于首次 refresh/subscribeEvents），
        // 避免 1200ms 展示延迟窗口内被低优先级弹窗（周末活动/日结/职场事件）抢占 #PopupLayer。
        _startupWelcomeSessionId = 'boot-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 10000).toString(36);
        _startupWelcomeShownInSession = false;
        _startupWelcomeRetryCount = 0;
        _startupWelcomePending = true;
        _startupWelcomeReadyAt = Date.now() + 1200;
        recordModalTrace('queued', 'startup:welcome', 8, 'facade_ready_reserve');
        subscribeEvents();
        var bootSessionId = _startupWelcomeSessionId;
        if (_startupWelcomeDelayTimer) clearTimeout(_startupWelcomeDelayTimer);
        _startupWelcomeDelayTimer = setTimeout(function () {
          _startupWelcomeDelayTimer = null;
          if (bootSessionId !== _startupWelcomeSessionId) return;
          dispatchNextModal();
        }, 1200);
        refresh();
      } else if (attempts >= 100) {
        clearInterval(poll);
        console.warn('[UI] GameFacade not found after 30s — overlay idle (no demo mode)');
      }
    }, 300);

    /* V2 UI 桥接初始化 */
    function initV2Bridge() {
      if (!window.V2UI) return false;
      window.V2UI.init({
        facade: facade,
        $: $, $$: $$, escHtml: escHtml, img: img, icon: icon, fmtNum: fmtNum, hms: hms,
        emptyState: emptyState, reqRow: reqRow, kpiShortLabel: kpiShortLabel,
        popupLayer: popupLayer, closePopup: closePopup, popupOpen: popupOpen,
        toast: toast, errMsg: errMsg, refresh: refresh,
      });
      V2 = window.V2UI;
      fullRefresh();
      return true;
    }
    if (!initV2Bridge()) {
      var v2Poll = setInterval(function () {
        if (initV2Bridge()) clearInterval(v2Poll);
      }, 500);
    }

    /* V5.9-F-Z：主页面可玩性面板桥接（与 V2UI 同款注入模式）。 */
    function initV59fBridge() {
      if (!window.__V59F__) return false;
      window.__V59F__.init({
        facade: facade, escHtml: escHtml, toast: toast, errMsg: errMsg, refresh: refresh,
      });
      return true;
    }
    if (!initV59fBridge()) {
      var v59fPoll = setInterval(function () {
        if (initV59fBridge()) clearInterval(v59fPoll);
      }, 500);
    }

    /* P0 合成盘主玩法桥接（与 V2UI/V59F 同款注入模式）。 */
    function initMergeBridge() {
      if (!window.__MERGE__) return false;
      window.__MERGE__.init({
        facade: facade, escHtml: escHtml, toast: toast, errMsg: errMsg, refresh: refresh,
      });
      return true;
    }
    if (!initMergeBridge()) {
      var mergePoll = setInterval(function () {
        if (initMergeBridge()) clearInterval(mergePoll);
      }, 500);
    }

    /* V6.3：自动战斗区域桥接（与 V2UI/V59F/MERGE 同款注入模式）。 */
    function initV63Bridge() {
      if (!window.__V63__) return false;
      window.__V63__.init({
        facade: facade, escHtml: escHtml, toast: toast, errMsg: errMsg, refresh: refresh,
        goto: function(page) { _screen = page; _subPage = null; fullRefresh(); },
        onUiEvent: function(cat, cb) { return onUiEvent(cat, cb); },
      });
      return true;
    }
    if (!initV63Bridge()) {
      var v63Poll = setInterval(function () {
        if (initV63Bridge()) clearInterval(v63Poll);
      }, 500);
    }

    /* 主刷新循环: 倒计时/冷却/事件/V2 弹窗/V4 战斗弹窗 */
    setInterval(function () {
      _cdCache = {};
      if (!popupOpen()) {
        refresh();
        dispatchNextModal();
      }
      /* V6.3: 战斗局部刷新（血条/技能冷却实时更新） */
      try { if (window.__V63__ && window.__V63__.tick) window.__V63__.tick(); } catch (e) { /* tick失败不影响主循环 */ }
    }, 1000);
  }

  function subscribeEvents() {
    var f = facade();
    if (!f || !f.onUiEvent) return;
    ['STATE_CHANGED', 'RESOURCE_CHANGED', 'WORK_MODE_CHANGED', 'CAREER_CHANGED', 'BUFF_CHANGED'].forEach(function (cat) {
      try {
        var unsub = f.onUiEvent(cat, function (ev) {
          /* V5.7：周日结算就绪 → 牛马周报弹窗 */
          if (ev && ev.source === 'weekSettlementReady') {
            setTimeout(v57WeeklySettlementModal, 400);
          }
          if (ev && ev.source === 'secretEventFired' && ev.detail && ev.detail.name) {
            toast('隐藏事件触发：' + ev.detail.name, 'success');
          }
          if (ev && ev.source === 'offerReceived') {
            setTimeout(v58maybeShowOfferModal, 400);
          }
          if (ev && ev.source === 'burnoutTriggered' && ev.detail && ev.detail.text) {
            toast(ev.detail.text, 'error');
          }
          if (ev && ev.source === 'milestoneReached' && ev.detail && ev.detail.text) {
            toast('里程碑 D' + ev.detail.day + '：' + ev.detail.text, 'success');
          }
          if (ev && ev.source === 'fatigueCritical' && ev.detail && ev.detail.text) {
            toast(ev.detail.text, 'error');
          }
          setTimeout(refresh, 60);
        });
        if (typeof unsub === 'function') _unsubs.push(unsub);
      } catch (e) { /* noop */ }
    });
  }

  /* V10.1：页面隐藏/关闭时立即落盘 —— 自动保存间隔（60s）内的进度不因刷新丢失（H5 存档连续性）。 */
  function flushSave() {
    var f = facade();
    if (f && typeof f.save === 'function') {
      try { f.save(); } catch (e) { /* 存档失败不阻塞卸载 */ }
    }
  }
  window.addEventListener('pagehide', flushSave);
  window.addEventListener('beforeunload', flushSave);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushSave();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
