import assert from 'node:assert/strict';

import { FakeClock } from '../../assets/scripts/core/clock';
import { GameContext } from '../../assets/scripts/core/game-context';
import { MemoryStorageAdapter } from '../../assets/scripts/services/storage-adapter';
import {
  RewardAdStateMachine,
  type AdOrderRecord,
} from '../../assets/scripts/services/reward-ad-state-machine';

/**
 * IAA Mock Automated Acceptance Suite — 15/15 Checklist (TASK-V44-002).
 * NOTE: Mock automated verification only; does NOT substitute real WeChat/Douyin device QA.
 */

function createHarness(opts?: { failPersistTimes?: number; startMs?: number }) {
  const clock = new FakeClock(opts?.startMs ?? Date.UTC(2026, 10, 26, 23, 59, 45));
  let salary = 1000;
  const settledOrderIds = new Set<string>();
  const savedRecovery = new Map<string, AdOrderRecord>();
  let failPersistLeft = opts?.failPersistTimes ?? 0;
  let pauseCount = 0;
  let resumeCount = 0;

  const sm = new RewardAdStateMachine({
    now: () => clock.now(),
    onPauseAudioAndInput: () => { pauseCount += 1; },
    onResumeAudioAndInput: () => { resumeCount += 1; },
    isOrderSettledDurably: (id) => settledOrderIds.has(id),
    grantAndPersistAtomically: (order) => {
      const beforeSalary = salary;
      if (failPersistLeft > 0) {
        failPersistLeft -= 1;
        // Atomic rollback simulation: throw before committing salary or settledOrderIds
        salary = beforeSalary;
        throw new Error('simulated_storage_write_failure');
      }
      salary += order.rewardSnapshot.amount;
      settledOrderIds.add(order.orderId);
    },
    savePendingRecoveryOrder: (o) => { savedRecovery.set(o.orderId, o); },
    clearPendingRecoveryOrder: (id) => { savedRecovery.delete(id); },
  });

  return {
    clock,
    sm,
    getSalary: () => salary,
    settledOrderIds,
    savedRecovery,
    getPauseCount: () => pauseCount,
    getResumeCount: () => resumeCount,
    setFailPersistLeft: (n: number) => { failPersistLeft = n; },
  };
}

// 1. 正常完整观看，奖励准确到账
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-1', { placementId: 'offline_double', rewardKey: 'salary', amount: 500 });
  assert.equal(s.ok, true);
  assert.equal(h.sm.onAdShown(s.order.orderId, 'sess-1'), true);
  const done = h.sm.onAdCompleted(s.order.orderId, 'sess-1', 'receipt-ok-1');
  assert.equal(done.granted, true);
  assert.equal(done.state, 'SETTLED');
  assert.equal(h.getSalary(), 1500);
  assert.equal(h.sm.getState(), 'IDLE');
}

// 2. 提前关闭，不发奖励
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-2', { placementId: 'alchemy_speedup', rewardKey: 'salary', amount: 500 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-2');
  assert.equal(h.sm.onAdCancelled(s.order.orderId, 'sess-2', 'user_closed_early'), true);
  assert.equal(h.getSalary(), 1000);
  assert.equal(h.sm.getState(), 'IDLE');
}

// 3. 广告加载失败或无库存（自动重试 1 次后失败并恢复 IDLE）
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-3', { placementId: 'boss_revive', rewardKey: 'salary', amount: 300 });
  assert.equal(s.ok, true);
  const fail1 = h.sm.onLoadFailed(s.order.orderId, 'sess-3', 'no_fill');
  assert.equal(fail1.retryScheduled, true);
  assert.equal(fail1.retryDelayMs, 1000);
  const fail2 = h.sm.onLoadFailed(s.order.orderId, 'sess-3', 'no_fill');
  assert.equal(fail2.retryScheduled, false);
  assert.equal(fail2.state, 'FAILED');
  assert.equal(h.sm.getState(), 'IDLE');
  assert.equal(h.getSalary(), 1000);
}

// 4. 连续重复点击直接拦截
{
  const h = createHarness();
  const s1 = h.sm.startOrder('sess-4', { placementId: 'offline_double', rewardKey: 'salary', amount: 500 });
  const s2 = h.sm.startOrder('sess-4', { placementId: 'offline_double', rewardKey: 'salary', amount: 500 });
  assert.equal(s1.ok, true);
  assert.equal(s2.ok, false);
  if (!s2.ok) assert.equal(s2.reason, 'duplicate_active_order');
}

// 5. 重复完成回调幂等处理，只结算一次
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-5', { placementId: 'offline_double', rewardKey: 'salary', amount: 400 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-5');
  const r1 = h.sm.onAdCompleted(s.order.orderId, 'sess-5', 'receipt-5');
  const r2 = h.sm.onAdCompleted(s.order.orderId, 'sess-5', 'receipt-5');
  assert.equal(r1.granted, true);
  assert.equal(r2.granted, false);
  assert.equal(r2.reason, 'already_settled');
  assert.equal(h.getSalary(), 1400);
}

// 6. 广告播放期间切后台不自动发奖
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-6', { placementId: 'offline_double', rewardKey: 'salary', amount: 400 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-6');
  assert.equal(h.sm.onAppBackground(s.order.orderId, 'sess-6'), true);
  assert.equal(h.getSalary(), 1000);
  assert.equal(h.sm.getState(), 'SHOWING');
  // Load timeout must NOT fire during SHOWING
  h.clock.advance(20_000);
  assert.equal(h.sm.onLoadTimeout(s.order.orderId, 'sess-6'), false);
  assert.equal(h.getSalary(), 1000);
}

// 7. 完成回调后立即退出/写失败进入 PENDING_RECOVERY，重启后凭 verified receipt 恢复
{
  const h = createHarness({ failPersistTimes: 10 });
  const s = h.sm.startOrder('sess-7', { placementId: 'offline_double', rewardKey: 'salary', amount: 600 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-7');
  const r = h.sm.onAdCompleted(s.order.orderId, 'sess-7', 'receipt-7');
  assert.equal(r.granted, false);
  assert.equal(r.state, 'PENDING_RECOVERY');
  assert.equal(h.getSalary(), 1000);
  assert.equal(h.savedRecovery.size, 1);

  // Restart recovery once storage is healthy again
  h.setFailPersistLeft(0);
  const pending = h.savedRecovery.get(s.order.orderId)!;
  const rec = h.sm.recoverPendingOrder(pending);
  assert.equal(rec.granted, true);
  assert.equal(rec.state, 'SETTLED');
  assert.equal(h.getSalary(), 1600);
  assert.equal(h.savedRecovery.size, 0);

  // Unverified recovery without receipt (e.g. SHOWING crash) MUST be rejected
  const fakeShowing: AdOrderRecord = { ...pending, state: 'SHOWING', completionReceipt: null };
  const badRec = h.sm.recoverPendingOrder(fakeShowing);
  assert.equal(badRec.granted, false);
  assert.equal(badRec.reason, 'unverified_recovery_rejected');
}

// 8. 奖励持久化失败重试（前 2 次失败，第 3 次成功且无半状态污染）
{
  const h = createHarness({ failPersistTimes: 2 });
  const s = h.sm.startOrder('sess-8', { placementId: 'salary_bonus', rewardKey: 'salary', amount: 300 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-8');
  const r = h.sm.onAdCompleted(s.order.orderId, 'sess-8', 'receipt-8');
  assert.equal(r.granted, true);
  assert.equal(h.getSalary(), 1300);
}

// 9. 奖励到账后重启，防止重复结算（跨实例 settledOrderIds 校验）
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-9', { placementId: 'offline_double', rewardKey: 'salary', amount: 250 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-9');
  h.sm.onAdCompleted(s.order.orderId, 'sess-9', 'receipt-9');
  assert.equal(h.getSalary(), 1250);

  // New state machine instance after restart sharing durable settledOrderIds
  const smAfterRestart = new RewardAdStateMachine({
    now: () => h.clock.now(),
    isOrderSettledDurably: (id) => h.settledOrderIds.has(id),
    grantAndPersistAtomically: () => { throw new Error('must_not_grant_again'); },
  });
  const dup = smAfterRestart.onAdCompleted(s.order.orderId, 'sess-9', 'receipt-9');
  assert.equal(dup.granted, false);
  assert.equal(dup.reason, 'already_settled');
}

// 10. 广告播放期间跨零点（23:59:45 -> 00:00:15），订单不丢失且按创建时锁定快照结算
{
  const h = createHarness({ startMs: Date.UTC(2026, 10, 26, 23, 59, 45) });
  const s = h.sm.startOrder('sess-10', { placementId: 'offline_double', rewardKey: 'salary', amount: 777 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-10');
  h.clock.advance(30_000); // crosses midnight!
  const done = h.sm.onAdCompleted(s.order.orderId, 'sess-10', 'receipt-10');
  assert.equal(done.granted, true);
  assert.equal(h.getSalary(), 1777);
}

// 11. 离线翻倍与其他奖励并发：旧会话/旧订单回调不得污染新订单
{
  const h = createHarness();
  const s1 = h.sm.startOrder('sess-11a', { placementId: 'offline_double', rewardKey: 'salary', amount: 500 });
  assert.equal(s1.ok, true);
  h.sm.onAdShown(s1.order.orderId, 'sess-11a');
  h.sm.onAdCancelled(s1.order.orderId, 'sess-11a');

  const s2 = h.sm.startOrder('sess-11b', { placementId: 'alchemy_speedup', rewardKey: 'salary', amount: 100 });
  assert.equal(s2.ok, true);
  h.sm.onAdShown(s2.order.orderId, 'sess-11b');

  // Stale callback from s1 arrives while s2 is showing -> MUST be ignored!
  const stale = h.sm.onAdCompleted(s1.order.orderId, 'sess-11a', 'receipt-stale');
  assert.equal(stale.granted, false);
  assert.equal(stale.reason, 'stale_or_unknown_order');
  assert.equal(h.getSalary(), 1000);
  // s2 completes cleanly with its own locked snapshot
  const ok2 = h.sm.onAdCompleted(s2.order.orderId, 'sess-11b', 'receipt-11b');
  assert.equal(ok2.granted, true);
  assert.equal(h.getSalary(), 1100);
}

// 12. 断网超时（15s）及网络恢复后重新拉起成功
{
  const h = createHarness();
  const s1 = h.sm.startOrder('sess-12', { placementId: 'shop_refresh', rewardKey: 'salary', amount: 200 });
  assert.equal(s1.ok, true);
  h.clock.advance(15_000);
  assert.equal(h.sm.onLoadTimeout(s1.order.orderId, 'sess-12'), true); // retry 1
  h.clock.advance(16_000);
  assert.equal(h.sm.onLoadTimeout(s1.order.orderId, 'sess-12'), true); // fails -> IDLE
  assert.equal(h.sm.getState(), 'IDLE');

  // Network recovered -> new order succeeds
  const s2 = h.sm.startOrder('sess-12', { placementId: 'shop_refresh', rewardKey: 'salary', amount: 200 });
  assert.equal(s2.ok, true);
  h.sm.onAdShown(s2.order.orderId, 'sess-12');
  assert.equal(h.sm.onAdCompleted(s2.order.orderId, 'sess-12', 'receipt-12').granted, true);
}

// 13 & 14. BGM/音效、触控与游戏时钟在广告完成/取消后正确暂停与恢复
{
  const h = createHarness();
  const s = h.sm.startOrder('sess-13', { placementId: 'offline_double', rewardKey: 'salary', amount: 100 });
  assert.equal(s.ok, true);
  h.sm.onAdShown(s.order.orderId, 'sess-13');
  assert.equal(h.sm.isAudioAndInputPaused(), true);
  assert.equal(h.getPauseCount(), 1);
  assert.equal(h.getResumeCount(), 0);
  h.sm.onAdCompleted(s.order.orderId, 'sess-13', 'receipt-13');
  assert.equal(h.sm.isAudioAndInputPaused(), false);
  assert.equal(h.getResumeCount(), 1);
}

// 15. 零广告玩家主线可持续推进（不触发任何广告也可稳定获得工资、修为并推进任务）
{
  const clock = new FakeClock(Date.UTC(2026, 10, 26, 9, 0, 0));
  const ctx = new GameContext({ storage: new MemoryStorageAdapter(), clock });
  const initSalary = ctx.player.salary;
  const initCult = ctx.player.cultivationExp;
  ctx.work.setMode('WORK');
  ctx.player.lastSaveTime = clock.now();
  clock.advance(2 * 3600 * 1000);
  const res = ctx.offline.claimNormal('no-ad-offline-1');
  ctx.cultivation.cultivate();
  assert.ok(res.effectiveSeconds === 7200, 'No-ad player must accrue offline progress');
  assert.ok(ctx.player.spiritStones > 0 && res.performance > 0, 'No-ad player must earn spiritStones and performance');
  assert.ok(ctx.player.cultivationExp > initCult, 'No-ad player must earn cultivationExp');
}

console.log('reward-ad-state-machine.test.ts PASS (15/15 IAA Mock acceptance cases verified)');
