import assert from 'node:assert/strict';
import { NextGoalAdvisorService, type NextGoalAdvisorInput } from '../../assets/scripts/services/next-goal-advisor-service';

const advisor = new NextGoalAdvisorService();
const NOW = Date.UTC(2026, 10, 26, 10, 0, 0);

// 1. P0 blocking incident MUST override everything, even expiring non-blocking incident + promotion + realm
{
  const res = advisor.advise({
    nowMs: NOW,
    hasBlockingIncident: true,
    blockingIncidentTitle: '核心支付集群雪崩',
    canPromote: true,
    canRealmBreakthrough: true,
    hasNonBlockingIncident: true,
    nonBlockingIncidentExpiresAt: NOW + 5 * 60_000,
  });
  assert.equal(res.primary.actionType, 'RESOLVE_BLOCKING_INCIDENT');
  assert.equal(res.primary.priority, 1000);
  assert.equal(res.top3.length, 3);
}

// 2. Promotion (P1=900 +100 mainline) beats Realm (P2=850 +100 mainline) and Alchemy claim (P3=800)
{
  const res = advisor.advise({
    nowMs: NOW,
    canPromote: true,
    careerLevel: 3,
    canRealmBreakthrough: true,
    realmName: '筑基初期',
    claimableAlchemyCount: 2,
  });
  assert.equal(res.primary.actionType, 'PROMOTION_DEFENSE');
  assert.equal(res.top3[1].actionType, 'REALM_BREAKTHROUGH');
  assert.equal(res.top3[2].actionType, 'CLAIM_REWARD');
}

// 3. Dynamic weight: expiring non-blocking incident (+200 => 950) beats non-expiring alchemy claim (800)
{
  const res = advisor.advise({
    nowMs: NOW,
    claimableAlchemyCount: 1,
    hasNonBlockingIncident: true,
    nonBlockingIncidentExpiresAt: NOW + 10 * 60_000,
  });
  assert.equal(res.primary.actionType, 'RESOLVE_INCIDENT');
  assert.equal(res.primary.score, 950);
}

// 4. Dynamic weight: dismissed recommendation (-300) yields to next candidate
{
  const res = advisor.advise({
    nowMs: NOW,
    canPromote: true,
    careerLevel: 2,
    canRealmBreakthrough: true,
    dismissedGoalIds: ['promotion:L3'],
  });
  assert.equal(res.primary.actionType, 'REALM_BREAKTHROUGH');
}

// 5. Determinism: identical input + timestamp produces deeply equal output
{
  const input: NextGoalAdvisorInput = {
    nowMs: NOW,
    kpiCompleted: false,
    kpiProgress: 0.65,
    canKeyMerge: true,
    mergeCountNeeded: 3,
    canUpgradeTalent: true,
  };
  const a = advisor.advise(input);
  const b = advisor.advise(input);
  assert.deepEqual(a, b);
  assert.equal(a.primary.actionType, 'COMPLETE_KPI');
}

// 6. Fallback when nothing actionable
{
  const res = advisor.advise({ nowMs: NOW, canCultivate: false });
  assert.equal(res.primary.actionType, 'FALLBACK');
  assert.equal(res.primary.priority, 100);
}

console.log('next-goal-advisor-service.test.ts PASS (6 contract scenarios verified)');
