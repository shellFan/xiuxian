import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { selectNextPresentation, type PresentationCandidate } from '../../assets/scripts/v2/v2-event-service';

interface ModalTraceEntry {
  ts: number;
  event: string;
  modalId: string;
  sessionId: string;
  priority: number;
  reason: string;
}

interface TimerTask {
  id: number;
  at: number;
  intervalMs: number | null;
  fn: () => void;
  cleared: boolean;
}

class FakeElement {
  public id = '';
  public className = '';
  public style: Record<string, string> = {};
  public dataset: Record<string, string> = {};
  public attributes: Record<string, string> = {};
  public innerText = '';
  private _innerHTML = '';
  private listeners = new Map<string, Array<(ev: unknown) => void>>();
  public children: FakeElement[] = [];

  public constructor(public readonly tagName = 'DIV') {}

  public get innerHTML(): string {
    return this._innerHTML;
  }

  public set innerHTML(value: string) {
    this._innerHTML = String(value);
    this.children = [];
    this.listeners.clear();
  }

  public set textContent(value: string) {
    this._innerHTML = String(value ?? '');
  }

  public get textContent(): string {
    return this._innerHTML;
  }

  public setAttribute(k: string, v: string): void {
    this.attributes[k] = String(v);
  }

  public getAttribute(k: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
  }

  public addEventListener(type: string, fn: (ev: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  public click(): void {
    for (const fn of this.listeners.get('click') ?? []) fn({ target: this, preventDefault() {}, stopPropagation() {} });
  }

  public querySelector(sel: string): FakeElement | null {
    if (sel === '.ux-modal-layer' && this._innerHTML.includes('ux-modal-layer')) return this;
    if (sel === '#WelcomeContinueBtn' && this._innerHTML.includes('WelcomeContinueBtn')) {
      const btn = this.ensureVirtualChild('WelcomeContinueBtn');
      return btn;
    }
    if (sel === '#WelcomeDoubleBtn' && this._innerHTML.includes('WelcomeDoubleBtn')) {
      return this.ensureVirtualChild('WelcomeDoubleBtn');
    }
    if (sel === '.ux-welcome-popup' && this._innerHTML.includes('ux-welcome-popup')) return this;
    return null;
  }

  public querySelectorAll(_sel: string): FakeElement[] {
    return [];
  }

  public classList = {
    add: (_c: string) => {},
    remove: (_c: string) => {},
    toggle: (_c: string) => {},
    contains: (_c: string) => false,
  };

  private virtualChildren = new Map<string, FakeElement>();
  private ensureVirtualChild(id: string): FakeElement {
    let el = this.virtualChildren.get(id);
    if (!el) {
      el = new FakeElement('BUTTON');
      el.id = id;
      this.virtualChildren.set(id, el);
    }
    return el;
  }
}

interface HarnessOptions {
  nowMs: number;
  isWeekend: boolean;
  hour: number;
  minute: number;
  effectiveSeconds: number;
  pendingDecisionCount?: number;
  hasProfession?: boolean;
  hasPendingEvents?: boolean;
  canSettleDay?: boolean;
  hasWorkplaceEvent?: boolean;
  hasS1Incident?: boolean;
  failPopupLayerTimes?: number;
  throwSummaryTimes?: number;
}

function createOverlayHarness(opts: HarnessOptions) {
  let nowMs = opts.nowMs;
  let nextTimerId = 1;
  const timers: TimerTask[] = [];
  let popupLayerFailLeft = opts.failPopupLayerTimes ?? 0;
  let throwSummaryLeft = opts.throwSummaryTimes ?? 0;

  const popupLayer = new FakeElement('DIV');
  popupLayer.id = 'PopupLayer';
  const uiOverlay = new FakeElement('DIV');
  uiOverlay.id = 'UiOverlay';
  const elements = new Map<string, FakeElement>([
    ['#PopupLayer', popupLayer],
    ['#UiOverlay', uiOverlay],
  ]);

  let v2OpenedKinds: string[] = [];
  let s1Active = !!opts.hasS1Incident;
  let weekendChosen = !opts.isWeekend;
  let canSettle = !!opts.canSettleDay;
  let workplaceActive = !!opts.hasWorkplaceEvent;

  const FakeDate = class extends Date {
    public constructor(...args: unknown[]) {
      if (args.length === 0) super(nowMs);
      else super(...(args as [number]));
    }
    public static override now(): number {
      return nowMs;
    }
  };

  const sandbox: Record<string, unknown> = {
    Date: FakeDate,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    console: { log() {}, warn() {}, error() {} },
    setTimeout(fn: () => void, ms = 0) {
      const id = nextTimerId++;
      timers.push({ id, at: nowMs + Math.max(0, Number(ms) || 0), intervalMs: null, fn, cleared: false });
      return id;
    },
    clearTimeout(id: number) {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
    setInterval(fn: () => void, ms = 100) {
      const id = nextTimerId++;
      const step = Math.max(1, Number(ms) || 100);
      timers.push({ id, at: nowMs + step, intervalMs: step, fn, cleared: false });
      return id;
    },
    clearInterval(id: number) {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
    document: {
      readyState: 'complete',
      body: uiOverlay,
      getElementById(id: string) {
        if (id === 'PopupLayer') {
          if (popupLayerFailLeft > 0) {
            popupLayerFailLeft -= 1;
            return null;
          }
          return popupLayer;
        }
        return elements.get(`#${id}`) ?? null;
      },
      querySelector(sel: string) {
        if (sel === '#PopupLayer') {
          if (popupLayerFailLeft > 0) {
            popupLayerFailLeft -= 1;
            return null;
          }
          return popupLayer;
        }
        if (sel === '#UiOverlay') return uiOverlay;
        if (sel === '#WelcomeContinueBtn') return popupLayer.querySelector('#WelcomeContinueBtn');
        if (sel === '#WelcomeDoubleBtn') return popupLayer.querySelector('#WelcomeDoubleBtn');
        return null;
      },
      querySelectorAll() {
        return [];
      },
      createElement(tag: string) {
        return new FakeElement(tag.toUpperCase());
      },
      addEventListener() {},
    },
    localStorage: {
      getItem() { return null; },
      setItem() {},
      removeItem() {},
    },
  };

  const win = sandbox;
  sandbox.window = win;
  sandbox.globalThis = win;
  sandbox.addEventListener = () => {};
  sandbox.removeEventListener = () => {};
  sandbox.innerWidth = 430;
  sandbox.innerHeight = 932;
  sandbox.requestAnimationFrame = (fn: () => void) => (sandbox.setTimeout as (f: () => void, ms: number) => number)(fn, 16);
  sandbox.cancelAnimationFrame = (id: number) => (sandbox.clearTimeout as (i: number) => void)(id);

  win.V2UI = {
    init() {},
    notifyPopupClosed() {},
    situationHtml() { return ''; },
    promotionPageHtml() { return ''; },
    maybeShowV2EventModal() {
      v2OpenedKinds.push('WORKPLACE');
      workplaceActive = false;
      popupLayer.innerHTML = '<div class="ux-modal-layer" data-v2="WORKPLACE"></div>';
    },
    maybeShowWeekendModal() {
      v2OpenedKinds.push('WEEKEND');
      weekendChosen = true;
      popupLayer.innerHTML = '<div class="ux-modal-layer" data-v2="WEEKEND"></div>';
    },
    maybeShowSettlementModal() {
      v2OpenedKinds.push('SETTLEMENT');
      canSettle = false;
      popupLayer.innerHTML = '<div class="ux-modal-layer" data-v2="SETTLEMENT"></div>';
    },
  };

  const pendingDecisionCount = opts.pendingDecisionCount ?? 0;
  win.__GAME_FACADE__ = {
    context: {
      player: {
        profession: opts.hasProfession === false ? undefined : 'java_backend',
        pendingEvents: opts.hasPendingEvents ? [{ uid: 'pe-1', eventId: 'task:1', priority: 'P1', occurredAt: nowMs - 1000 }] : [],
        incidents: [],
        activeTasks: [],
        assignedTasks: [],
        messages: [],
        gameDay: { dayIndex: 2 },
      },
    },
    subscribe() { return () => {}; },
    snapshot() {
      return {
        careerLevel: 2, salary: 1000, performance: 50, cultivationExp: 200,
        spiritStones: 20, mind: 80, maxMind: 100, workMode: 'WORK', isFishingMode: false,
        salaryEfficiency: 1, cultivationEfficiency: 1,
      };
    },
    queryCareer() { return { name: '初级牛马', realm: '炼气二层', requiredExp: 500 }; },
    queryKpi() { return { items: [] }; },
    queryGameClock() {
      return { hour: opts.hour, minute: opts.minute, weekday: opts.isWeekend ? 6 : 2, isWeekend: opts.isWeekend, isWorkingHours: opts.hour >= 9 && opts.hour < 18 };
    },
    queryGameDay() { return { dayIndex: 2, income: { salary: 100 } }; },
    queryCanSettleDay() { return canSettle; },
    queryWeekendOptions() { return opts.isWeekend ? [{ id: 'w1', title: '周末闭关' }] : []; },
    queryWeekendChosen() { return weekendChosen; },
    queryV2CurrentEvent() { return workplaceActive ? { id: 'ev-workplace-1' } : null; },
    queryIncidentState() {
      return { active: s1Active ? { id: 'inc-s1', severity: 'S1', type: 'OUTAGE' } : null };
    },
    queryOfflineDecisions() { return { session: null, current: null, items: [], overflowSummary: null }; },
    queryOfflineIsSettled() { return false; },
    claimOfflineReward() {},
    queryNextPresentation<T extends PresentationCandidate>(candidates: readonly T[]) {
      return selectNextPresentation(candidates);
    },
    prepareWelcomeBackSummary() {
      if (throwSummaryLeft > 0) {
        throwSummaryLeft -= 1;
        throw new Error('simulated_summary_error');
      }
      return {
        settlementId: 'offline-test-1',
        welcomeLine: { text: '牛马归位，继续内卷。' },
        simulation: {
          effectiveSeconds: opts.effectiveSeconds,
          capped: false,
          policyUsed: 'NORMAL',
          salary: 360,
          cultivation: 120,
          spiritStones: 12,
          workSeconds: opts.effectiveSeconds,
          fishingSeconds: 0,
          cultivatingSeconds: 0,
          overtimeSeconds: 0,
          eventsAutoResolved: 1,
          tasksCompleted: 0,
          pendingDecisionCount,
          incidentsRaised: 0,
        },
        decisions: { session: null, current: null, items: [], overflowSummary: null },
      };
    },
  };

  const overlayCode = readFileSync(join(process.cwd(), 'desktop', 'ui-overlay.js'), 'utf8');
  vm.runInNewContext(overlayCode, sandbox, { filename: 'desktop/ui-overlay.js' });

  function advanceBy(ms: number): void {
    const target = nowMs + ms;
    let guard = 0;
    while (guard++ < 500) {
      let next: TimerTask | null = null;
      for (const t of timers) {
        if (!t.cleared && t.at <= target && (!next || t.at < next.at)) next = t;
      }
      if (!next) break;
      nowMs = next.at;
      if (next.intervalMs !== null) next.at = nowMs + next.intervalMs;
      else next.cleared = true;
      next.fn();
    }
    nowMs = target;
  }

  return {
    popupLayer,
    advanceBy,
    clearS1() { s1Active = false; },
    closeCurrentModal() {
      const btn = popupLayer.querySelector('#WelcomeContinueBtn');
      if (btn) { btn.click(); return; }
      popupLayer.innerHTML = '';
    },
    getTrace(): ModalTraceEntry[] {
      return (win.__MODAL_TRACE__ as ModalTraceEntry[]) ?? [];
    },
    getV2OpenedKinds(): string[] {
      return v2OpenedKinds;
    },
  };
}

// 1. 14 组时段矩阵：7 个时段 × 工作日/周末（同时存在周末/日结/职场事件竞争）
const HOURS: Array<[number, number]> = [[0, 0], [1, 30], [3, 0], [6, 0], [12, 0], [18, 0], [23, 59]];
for (const isWeekend of [false, true]) {
  for (const [hour, minute] of HOURS) {
    const baseMs = new Date(2026, 10, isWeekend ? 21 : 24, hour, minute, 0).getTime();
    const h = createOverlayHarness({
      nowMs: baseMs,
      isWeekend,
      hour,
      minute,
      effectiveSeconds: 7200,
      canSettleDay: hour >= 18 || hour < 4,
      hasWorkplaceEvent: true,
    });

    // 300ms poll finds facade; during 1200ms startup delay, low-priority modals must NOT hijack PopupLayer
    h.advanceBy(800);
    assert.equal(h.popupLayer.innerHTML, '', `Low-priority modal hijacked during 1200ms delay at ${hour}:${minute} weekend=${isWeekend}`);
    assert.equal(h.getV2OpenedKinds().length, 0, `V2 modal must be deferred before welcome at ${hour}:${minute}`);

    // After 1200ms delay completes (300 + 1200 = 1500ms), welcome popup MUST render
    h.advanceBy(900);
    assert.ok(h.popupLayer.innerHTML.includes('ux-welcome-popup'), `Welcome popup must render at ${hour}:${minute} weekend=${isWeekend}`);

    const shownEntries = h.getTrace().filter((e) => e.modalId === 'startup:welcome' && e.event === 'shown');
    assert.equal(shownEntries.length, 1, `Welcome popup must be shown exactly once at ${hour}:${minute}`);

    // Close welcome popup -> deferred low-priority modal must NOT be dropped
    h.closeCurrentModal();
    h.advanceBy(50);
    assert.ok(h.getV2OpenedKinds().length >= 1, `Deferred low-priority modal should open after welcome closes at ${hour}:${minute}`);
  }
}

// 2. Offline 59s / 60s / 61s 边界
{
  const h59 = createOverlayHarness({ nowMs: Date.UTC(2026, 10, 21, 1, 30), isWeekend: true, hour: 1, minute: 30, effectiveSeconds: 59 });
  h59.advanceBy(1800);
  assert.ok(!h59.popupLayer.innerHTML.includes('ux-welcome-popup'), '59s offline with no pending must skip welcome');
  assert.ok(h59.getTrace().some((e) => e.event === 'skipped' && e.reason === 'offline_below_60s_and_no_pending'));
  assert.ok(h59.getV2OpenedKinds().includes('WEEKEND'), 'Skipped welcome must immediately redispatch deferred weekend modal');

  const h60 = createOverlayHarness({ nowMs: Date.UTC(2026, 10, 21, 1, 30), isWeekend: true, hour: 1, minute: 30, effectiveSeconds: 60 });
  h60.advanceBy(1800);
  assert.ok(h60.popupLayer.innerHTML.includes('ux-welcome-popup'), '60s offline must show welcome');

  const h61 = createOverlayHarness({ nowMs: Date.UTC(2026, 10, 21, 1, 30), isWeekend: true, hour: 1, minute: 30, effectiveSeconds: 61 });
  h61.advanceBy(1800);
  assert.ok(h61.popupLayer.innerHTML.includes('ux-welcome-popup'), '61s offline must show welcome');
}

// 3. 新账号存在待决策事项（无 profession 但有 pendingEvents）必须展示
{
  const hFreshPending = createOverlayHarness({
    nowMs: Date.UTC(2026, 10, 21, 2, 0),
    isWeekend: true,
    hour: 2,
    minute: 0,
    effectiveSeconds: 30,
    pendingDecisionCount: 1,
    hasProfession: false,
    hasPendingEvents: true,
  });
  hFreshPending.advanceBy(1800);
  assert.ok(hFreshPending.popupLayer.innerHTML.includes('ux-welcome-popup'), 'Account with pendingEvents must show welcome even without profession');
}

// 4. S1 事故与欢迎简报同时触发：S1(9) 优先弹出，不强关；关闭后欢迎简报(8)接续弹出
{
  const hS1 = createOverlayHarness({
    nowMs: Date.UTC(2026, 10, 21, 2, 30),
    isWeekend: true,
    hour: 2,
    minute: 30,
    effectiveSeconds: 7200,
    hasS1Incident: true,
  });
  hS1.advanceBy(1600);
  assert.ok(
    hS1.popupLayer.innerHTML.includes('S1 生产事故'),
    `S1 incident (priority 9) must win over startup:welcome (priority 8). html=${hS1.popupLayer.innerHTML.slice(0, 120)} trace=${JSON.stringify(hS1.getTrace())}`,
  );
  // Subsequent dispatch while S1 is open must not clobber S1
  hS1.advanceBy(600);
  assert.ok(hS1.popupLayer.innerHTML.includes('S1 生产事故'), 'Welcome must not force-close active S1 modal');
}

// 5. 渲染失败自动重试（500ms × 最多 3 次）：前 2 次失败，第 3 次恢复成功
{
  const hRetryOk = createOverlayHarness({
    nowMs: Date.UTC(2026, 10, 21, 3, 0),
    isWeekend: true,
    hour: 3,
    minute: 0,
    effectiveSeconds: 7200,
    throwSummaryTimes: 2,
  });
  hRetryOk.advanceBy(1600);
  assert.ok(!hRetryOk.popupLayer.innerHTML.includes('ux-welcome-popup'), 'Initial attempt fails');
  hRetryOk.advanceBy(1200);
  assert.ok(hRetryOk.popupLayer.innerHTML.includes('ux-welcome-popup'), 'Should succeed on retry once summary recovers');
  const retries = hRetryOk.getTrace().filter((e) => e.modalId === 'startup:welcome' && e.event === 'retry');
  const failed = hRetryOk.getTrace().filter((e) => e.modalId === 'startup:welcome' && e.event === 'render_failed');
  assert.ok(retries.length >= 1, 'Expected at least 1 scheduled retry before recovery');
  assert.equal(failed.length, 2, 'Expected 2 render_failed entries before 3rd attempt succeeds');
}

// 6. 重试耗尽（>3 次失败）：记录 suppressed(retry_exhausted) 并释放仲裁占位，不永久阻塞周末弹窗
{
  const hExhaust = createOverlayHarness({
    nowMs: Date.UTC(2026, 10, 21, 3, 15),
    isWeekend: true,
    hour: 3,
    minute: 15,
    effectiveSeconds: 7200,
    throwSummaryTimes: 10,
  });
  hExhaust.advanceBy(3600);
  assert.ok(
    hExhaust.getTrace().some((e) => e.modalId === 'startup:welcome' && e.event === 'suppressed' && e.reason.includes('retry_exhausted')),
    'Exhausted retries must log suppressed with retry_exhausted',
  );
  assert.ok(hExhaust.getV2OpenedKinds().includes('WEEKEND'), 'Released slot must allow deferred weekend modal to display');
}

console.log('welcome-modal-dispatch.test.ts PASS (14 temporal windows + offline 59/60/61s + S1 preemption + retry/exhaustion)');
