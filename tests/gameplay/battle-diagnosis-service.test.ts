import assert from 'node:assert/strict';
import { BattleDiagnosisService } from '../../assets/scripts/services/battle-diagnosis-service';

const svc = new BattleDiagnosisService();

// 1. P0 low mind hard priority when impacting battle
{
  const res = svc.diagnose({
    bossName: '画饼老板',
    endReason: 'DEFEAT_HP',
    bossRemainingHpRatio: 0.45,
    turnsElapsed: 2,
    maxTurns: 12,
    mind: 15,
    maxMind: 100,
    mindImpactedBattle: true,
    canUpgradeEquipment: true,
    canUseOrCraftPill: true,
  });
  assert.equal(res.primary.causeCode, 'LOW_MIND');
  assert.equal(res.confidence, 'HIGH');
  assert.ok(res.alternatives.length <= 2);
}

// 2. P1 low survival when defeated in first 30% turns (with normal mind)
{
  const res = svc.diagnose({
    bossName: '裁员天尊',
    endReason: 'DEFEAT_HP',
    bossRemainingHpRatio: 0.6,
    turnsElapsed: 3,
    maxTurns: 12,
    mind: 85,
    maxMind: 100,
    canUpgradeEquipment: true,
    canUseOrCraftPill: true,
  });
  assert.equal(res.primary.causeCode, 'LOW_SURVIVAL');
  assert.equal(res.bossRemainingHpPct, 60);
  assert.equal(res.alternatives.length, 2);
}

// 3. P2 low DPS on timeout with boss HP >= 30%
{
  const res = svc.diagnose({
    bossName: 'KPI 巨兽',
    endReason: 'DEFEAT_TIMEOUT',
    bossRemainingHpRatio: 0.42,
    turnsElapsed: 15,
    maxTurns: 15,
    mind: 90,
    maxMind: 100,
    canUpgradeEquipment: true,
    canRealmBreakthrough: true,
  });
  assert.equal(res.primary.causeCode, 'LOW_DPS');
  assert.equal(res.alternatives[0].causeCode, 'REALM_READY');
}

// 4. Close call (<=10% HP) + consecutive fail streak >= 5
{
  const res = svc.diagnose({
    bossName: '甩锅主管',
    endReason: 'DEFEAT_HP',
    bossRemainingHpRatio: 0.08,
    turnsElapsed: 10,
    maxTurns: 12,
    mind: 80,
    maxMind: 100,
    consecutiveFailsOnBoss: 5,
    canAdjustDeck: true,
    canUpgradeTalent: true,
  });
  assert.equal(res.isCloseCall, true);
  assert.equal(res.streakLevel, 'DEEP');
  assert.equal(res.primary.causeCode, 'MECHANIC_MISMATCH');
}

// 5. Non-combat exit (QUIT / DISCONNECT / ERROR) must NEVER blame power gap
for (const reason of ['QUIT', 'DISCONNECT', 'ERROR'] as const) {
  const res = svc.diagnose({
    bossName: '加班心魔',
    endReason: reason,
    playerPower: 100,
    recommendedPower: 9999,
    mind: 5,
    maxMind: 100,
  });
  assert.equal(res.primary.causeCode, 'NON_COMBAT_EXIT');
  assert.equal(res.alternatives.length, 0);
}

// 6. Missing combat evidence degrades confidence to LOW and falls back cleanly without fabricating causes
{
  const res = svc.diagnose({
    bossName: '未知 Boss',
    endReason: 'DEFEAT_HP',
    mind: 90,
    maxMind: 100,
  });
  assert.equal(res.confidence, 'LOW');
  assert.equal(res.primary.causeCode, 'FALLBACK');
}

console.log('battle-diagnosis-service.test.ts PASS (6 diagnosis & boundary scenarios verified)');
