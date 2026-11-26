import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import { FakeClock } from '../../assets/scripts/core/clock';
import { GameFacade } from '../../assets/scripts/facade/game-facade';
import { MemoryStorageAdapter } from '../../assets/scripts/services/storage-adapter';

// 1. GameFacade.queryNextGoalAdvice + dismissNextGoal (10-min in-memory TTL, P0 non-dismissible)
{
  const clock = new FakeClock(Date.UTC(2026, 10, 26, 10, 0, 0));
  const storage = new MemoryStorageAdapter();
  const facade = new GameFacade({ storage, clock });

  const initial = facade.queryNextGoalAdvice();
  assert.ok(initial.primary && initial.top3.length >= 1, 'Facade must return valid next goal advice');

  // P0 blocking goal IDs must NEVER be dismissible
  assert.equal(facade.dismissNextGoal('blocking:incident'), false);
  assert.equal(facade.dismissNextGoal('blocking:decision'), false);

  // Dismissing a normal recommendation lowers its score for 10 minutes without modifying savedata
  const targetId = initial.primary.goalId;
  if (!targetId.startsWith('blocking:')) {
    assert.equal(facade.dismissNextGoal(targetId), true);
    const afterDismiss = facade.queryNextGoalAdvice();
    const dismissedItem = afterDismiss.top3.find((x) => x.goalId === targetId);
    if (dismissedItem) {
      assert.ok(dismissedItem.score <= initial.primary.score - 300, 'Dismissed item must receive -300 penalty');
    }
    // After 10 minutes TTL expires, original score returns
    clock.advance(10 * 60_000 + 1);
    const afterExpiry = facade.queryNextGoalAdvice();
    assert.equal(afterExpiry.primary.goalId, targetId, 'Dismissal must expire after 10 minutes');
  }

  // Verify dismissal state is NOT persisted in save data
  facade.context.saveService.save(facade.context.player);
  const rawSave = JSON.stringify(facade.context.player.toSaveData());
  assert.ok(!rawSave.includes('dismissedNextGoals'), 'Temporary dismissal must never be written to permanent save');
  facade.destroy();
}

// 2. GameFacade.queryBattleDiagnosis integration
{
  const clock = new FakeClock(Date.UTC(2026, 10, 26, 10, 0, 0));
  const facade = new GameFacade({ storage: new MemoryStorageAdapter(), clock });
  facade.context.player.mind = 10;
  const diag = facade.queryBattleDiagnosis({
    bossName: '画饼老板',
    endReason: 'DEFEAT_HP',
    bossRemainingHpRatio: 0.5,
    turnsElapsed: 2,
    maxTurns: 10,
  });
  assert.equal(diag.primary.causeCode, 'LOW_MIND', 'Facade diagnosis should automatically read player low mind');
  facade.destroy();
}

// 3. 100% GoalActionRouter mapping contract on real desktop/ui-overlay.js
{
  const overlayCode = readFileSync(join(process.cwd(), 'desktop', 'ui-overlay.js'), 'utf8');
  const sandbox: Record<string, unknown> = {
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    console: { log() {}, warn() {}, error() {} },
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
    innerWidth: 390,
    innerHeight: 844,
    document: {
      readyState: 'loading',
      body: { innerHTML: '' },
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      createElement() { return { innerHTML: '', textContent: '' }; },
      addEventListener() {},
    },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(overlayCode, sandbox, { filename: 'desktop/ui-overlay.js' });

  const router = sandbox.__GOAL_ACTION_ROUTER__ as {
    resolve: (actionType: string, targetSystem: string) => { mode: string; target: string };
  };
  assert.ok(router && typeof router.resolve === 'function', '__GOAL_ACTION_ROUTER__ must be exposed');

  const cases: Array<[string, string, string, string]> = [
    ['RESOLVE_BLOCKING_INCIDENT', 'incident', 'modal', 'incident'],
    ['RESOLVE_BLOCKING_INCIDENT', 'messenger', 'modal', 'incident'],
    ['PROMOTION_DEFENSE', 'promotion', 'nav', 'PROMOTION'],
    ['REALM_BREAKTHROUGH', 'realm', 'nav', 'CULTIVATION'],
    ['CLAIM_REWARD', 'alchemy', 'nav', 'CRAFT'],
    ['CLAIM_REWARD', 'offline', 'modal', 'offline'],
    ['CHALLENGE_BOSS', 'battle', 'nav', 'BATTLE'],
    ['COMPLETE_KPI', 'kpi', 'nav', 'TASKS'],
    ['KEY_MERGE', 'merge', 'nav', 'CAVE'],
    ['UPGRADE_GROWTH', 'equipment', 'nav', 'GROWTH'],
    ['UPGRADE_GROWTH', 'talent', 'nav', 'TALENTS'],
    ['ROUTINE_PROGRESS', 'cultivation', 'nav', 'CULTIVATION'],
    ['FALLBACK', 'home', 'nav', 'CAVE'],
  ];

  for (const [actionType, targetSystem, expectedMode, expectedTarget] of cases) {
    const res = router.resolve(actionType, targetSystem);
    assert.equal(res.mode, expectedMode, `Mode mismatch for ${actionType}/${targetSystem}`);
    assert.equal(res.target, expectedTarget, `Target mismatch for ${actionType}/${targetSystem}`);
  }
}

console.log('home-next-goal-router.test.ts PASS (Facade advisor + diagnosis + 13/13 GoalActionRouter mappings verified)');
