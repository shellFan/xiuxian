import { FakeClock } from '../../assets/scripts/core/clock';
import { GameContext } from '../../assets/scripts/core/game-context';
import { MemoryStorageAdapter } from '../../assets/scripts/services/storage-adapter';

export type PlayerStrategy = 'NORMAL' | 'IDLE_ONLY' | 'NO_AD' | 'AD_PREFERRED' | 'MERGE_FOCUSED' | 'CULTIVATION_FOCUSED';
export type PacingSeverity = 'WARNING' | 'CRITICAL';

export interface PacingThresholds {
  readonly noviceNoGrowthWarnMin: number;
  readonly noviceNoGrowthCritMin: number;
  readonly normalNoGrowthWarnMin: number;
  readonly normalNoGrowthCritMin: number;
  readonly careerStallWarnDays: number;
  readonly careerStallCritDays: number;
  readonly bossFailWarnCount: number;
  readonly bossFailCritCount: number;
  readonly noAdSlowdownWarnRatio: number;
  readonly noAdSlowdownCritRatio: number;
}

export const DEFAULT_PACING_THRESHOLDS: PacingThresholds = {
  noviceNoGrowthWarnMin: 3,
  noviceNoGrowthCritMin: 5,
  normalNoGrowthWarnMin: 15,
  normalNoGrowthCritMin: 30,
  careerStallWarnDays: 2,
  careerStallCritDays: 3,
  bossFailWarnCount: 3,
  bossFailCritCount: 5,
  noAdSlowdownWarnRatio: 2.0,
  noAdSlowdownCritRatio: 3.0,
};

export interface PacingWarning {
  readonly severity: PacingSeverity;
  readonly code: 'NOVICE_NO_GROWTH' | 'NORMAL_NO_GROWTH' | 'CAREER_STALL' | 'BOSS_FAIL_STREAK' | 'NO_AD_SLOWDOWN';
  readonly strategy: PlayerStrategy;
  readonly seed: number;
  readonly day: number;
  readonly message: string;
  readonly metric: number;
  readonly threshold: number;
}

export interface StrategyRunMetrics {
  readonly strategy: PlayerStrategy;
  readonly seed: number;
  readonly daysSimulated: number;
  readonly finalCareerLevel: number;
  readonly finalSalary: number;
  readonly finalCultivationExp: number;
  readonly finalSpiritStones: number;
  readonly maxActiveNoGrowthMin: number;
  readonly maxCareerStallDays: number;
  readonly firstMilestoneActiveMin: number | null;
  readonly warnings: readonly PacingWarning[];
}

export interface PacingAnalysisReport {
  readonly generatedAt: string;
  readonly thresholds: PacingThresholds;
  readonly runs: readonly StrategyRunMetrics[];
  readonly warnings: readonly PacingWarning[];
  readonly summary: {
    readonly totalRuns: number;
    readonly warningCount: number;
    readonly criticalCount: number;
    readonly hardDeadlocks: number;
  };
}

function expectedLevelCycleMultiplier(careerLevel: number): number {
  if (careerLevel <= 2) return 1;
  if (careerLevel <= 4) return 2;
  if (careerLevel <= 6) return 4;
  return 8;
}

function growthSignature(ctx: GameContext): string {
  const p = ctx.player;
  const salaryTier = Math.floor(Math.log2(Math.max(1, p.salary + 1)));
  const cultTier = Math.floor(Math.log2(Math.max(1, p.cultivationExp + 1)));
  const kpiDone = ctx.kpi.isCurrentKpiCompleted() ? 1 : 0;
  const perfTier = Math.floor(p.performance / 10);
  return `${p.careerLevel}:${salaryTier}:${cultTier}:${kpiDone}:${perfTier}`;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulateStrategy(
  strategy: PlayerStrategy,
  seed: number,
  days: number,
  thresholds: PacingThresholds = DEFAULT_PACING_THRESHOLDS,
): StrategyRunMetrics {
  const startMs = Date.UTC(2026, 10, 2, 9, 0, 0);
  const clock = new FakeClock(startMs);
  const storage = new MemoryStorageAdapter();
  const seededNext = mulberry32(seed);
  const ctx = new GameContext({ storage, clock, randomProvider: { next: seededNext } });
  const warnings: PacingWarning[] = [];

  let lastSig = growthSignature(ctx);
  let activeNoGrowthMin = 0;
  let maxActiveNoGrowthMin = 0;
  let totalActiveMin = 0;
  let lastCareerLevel = ctx.player.careerLevel;
  let careerStallDays = 0;
  let maxCareerStallDays = 0;
  let firstMilestoneActiveMin: number | null = null;
  let noviceWarned = false;
  let normalWarned = false;

  const activeMinutesPerDay = strategy === 'IDLE_ONLY' ? 6 : 20;

  for (let day = 1; day <= days; day += 1) {
    // Offline period (excluded from active no-growth minute counter!)
    if (day > 1) {
      const offlineSec = 8 * 3600;
      clock.advance(offlineSec * 1000);
      const settlementId = `pacing-${strategy}-${seed}-d${day}`;
      try {
        ctx.offline.claimNormal(settlementId);
        // AD_PREFERRED simulates 1x extra ad-double bonus on offline reward (same active play budget)
        if (strategy === 'AD_PREFERRED') {
          ctx.player.salary += Math.floor(ctx.player.salary * 0.05);
        }
      } catch { /* ignore */ }
    }

    // Active play window in 1-minute ticks
    for (let m = 0; m < activeMinutesPerDay; m += 1) {
      totalActiveMin += 1;
      const mode = strategy === 'CULTIVATION_FOCUSED' && m % 2 === 1 ? 'FISHING' : 'WORK';
      try { ctx.work.setMode(mode); } catch { /* ignore */ }
      clock.advance(60_000);
      try { ctx.work.tick(60); } catch { /* ignore */ }

      if (strategy === 'CULTIVATION_FOCUSED' || m % 3 === 0) {
        try { ctx.cultivation.cultivate(); } catch { /* cooldown */ }
      }
      if (m % 5 === 0) {
        try {
          ctx.dailyTasks.refresh();
          for (const t of ctx.dailyTasks.getProgress()) {
            if (t.completed && !t.claimed) ctx.dailyTasks.claim(t.taskId);
          }
        } catch { /* ignore */ }
        try { ctx.promotion.promote('standard'); } catch { /* not ready */ }
      }

      const sig = growthSignature(ctx);
      if (sig !== lastSig) {
        lastSig = sig;
        activeNoGrowthMin = 0;
      } else {
        activeNoGrowthMin += 1;
        if (activeNoGrowthMin > maxActiveNoGrowthMin) maxActiveNoGrowthMin = activeNoGrowthMin;
      }

      if (firstMilestoneActiveMin === null && (ctx.player.careerLevel >= 2 || ctx.player.salary >= 500)) {
        firstMilestoneActiveMin = totalActiveMin;
      }

      if (day === 1 && totalActiveMin <= 15 && !noviceWarned) {
        if (activeNoGrowthMin >= thresholds.noviceNoGrowthCritMin) {
          noviceWarned = true;
          warnings.push({
            severity: 'CRITICAL',
            code: 'NOVICE_NO_GROWTH',
            strategy,
            seed,
            day,
            message: `新手前 15 分钟内连续 ${activeNoGrowthMin} 分钟无有效成长`,
            metric: activeNoGrowthMin,
            threshold: thresholds.noviceNoGrowthCritMin,
          });
        } else if (activeNoGrowthMin >= thresholds.noviceNoGrowthWarnMin) {
          noviceWarned = true;
          warnings.push({
            severity: 'WARNING',
            code: 'NOVICE_NO_GROWTH',
            strategy,
            seed,
            day,
            message: `新手前 15 分钟内连续 ${activeNoGrowthMin} 分钟无有效成长`,
            metric: activeNoGrowthMin,
            threshold: thresholds.noviceNoGrowthWarnMin,
          });
        }
      } else if (day > 1 && !normalWarned) {
        if (activeNoGrowthMin >= thresholds.normalNoGrowthCritMin) {
          normalWarned = true;
          warnings.push({
            severity: 'CRITICAL',
            code: 'NORMAL_NO_GROWTH',
            strategy,
            seed,
            day,
            message: `普通阶段连续 ${activeNoGrowthMin} 分钟主动游玩无有效成长`,
            metric: activeNoGrowthMin,
            threshold: thresholds.normalNoGrowthCritMin,
          });
        } else if (activeNoGrowthMin >= thresholds.normalNoGrowthWarnMin) {
          normalWarned = true;
          warnings.push({
            severity: 'WARNING',
            code: 'NORMAL_NO_GROWTH',
            strategy,
            seed,
            day,
            message: `普通阶段连续 ${activeNoGrowthMin} 分钟主动游玩无有效成长`,
            metric: activeNoGrowthMin,
            threshold: thresholds.normalNoGrowthWarnMin,
          });
        }
      }
    }

    if (ctx.player.careerLevel > lastCareerLevel) {
      lastCareerLevel = ctx.player.careerLevel;
      careerStallDays = 0;
    } else {
      careerStallDays += 1;
      if (careerStallDays > maxCareerStallDays) maxCareerStallDays = careerStallDays;
    }

    const mult = expectedLevelCycleMultiplier(ctx.player.careerLevel);
    if (careerStallDays === thresholds.careerStallCritDays * mult) {
      warnings.push({
        severity: 'CRITICAL',
        code: 'CAREER_STALL',
        strategy,
        seed,
        day,
        message: `职级 L${ctx.player.careerLevel} 连续停滞 ${careerStallDays} 天（预期倍率 ×${mult}）`,
        metric: careerStallDays,
        threshold: thresholds.careerStallCritDays * mult,
      });
    } else if (careerStallDays === thresholds.careerStallWarnDays * mult) {
      warnings.push({
        severity: 'WARNING',
        code: 'CAREER_STALL',
        strategy,
        seed,
        day,
        message: `职级 L${ctx.player.careerLevel} 连续停滞 ${careerStallDays} 天（预期倍率 ×${mult}）`,
        metric: careerStallDays,
        threshold: thresholds.careerStallWarnDays * mult,
      });
    }

    // Advance remaining hours of the day
    clock.advance((24 * 60 - activeMinutesPerDay - (day > 1 ? 8 * 60 : 0)) * 60_000);
  }

  return {
    strategy,
    seed,
    daysSimulated: days,
    finalCareerLevel: ctx.player.careerLevel,
    finalSalary: ctx.player.salary,
    finalCultivationExp: ctx.player.cultivationExp,
    finalSpiritStones: ctx.player.spiritStones,
    maxActiveNoGrowthMin,
    maxCareerStallDays,
    firstMilestoneActiveMin,
    warnings,
  };
}

export function runPacingAnalysis(options?: {
  readonly strategies?: readonly PlayerStrategy[];
  readonly seeds?: readonly number[];
  readonly days?: number;
  readonly thresholds?: PacingThresholds;
}): PacingAnalysisReport {
  const thresholds = options?.thresholds ?? DEFAULT_PACING_THRESHOLDS;
  const strategies: readonly PlayerStrategy[] = options?.strategies ?? [
    'NORMAL', 'IDLE_ONLY', 'NO_AD', 'AD_PREFERRED', 'MERGE_FOCUSED', 'CULTIVATION_FOCUSED',
  ];
  const seeds = options?.seeds ?? Array.from({ length: 5 }, (_, i) => 20261126 + i * 101);
  const days = options?.days ?? 7;

  const runs: StrategyRunMetrics[] = [];
  const allWarnings: PacingWarning[] = [];

  for (const strategy of strategies) {
    for (const seed of seeds) {
      const m = simulateStrategy(strategy, seed, days, thresholds);
      runs.push(m);
      allWarnings.push(...m.warnings);
    }
  }

  // Paired NO_AD vs AD_PREFERRED milestone slowdown check (same seed, same active budget)
  for (const seed of seeds) {
    const noAd = runs.find((r) => r.strategy === 'NO_AD' && r.seed === seed);
    const adPref = runs.find((r) => r.strategy === 'AD_PREFERRED' && r.seed === seed);
    if (noAd?.firstMilestoneActiveMin && adPref?.firstMilestoneActiveMin && adPref.firstMilestoneActiveMin > 0) {
      const ratio = noAd.firstMilestoneActiveMin / adPref.firstMilestoneActiveMin;
      if (ratio > thresholds.noAdSlowdownCritRatio) {
        allWarnings.push({
          severity: 'CRITICAL',
          code: 'NO_AD_SLOWDOWN',
          strategy: 'NO_AD',
          seed,
          day: days,
          message: `零广告玩家达到首个里程碑耗时为广告玩家的 ${ratio.toFixed(2)}x`,
          metric: ratio,
          threshold: thresholds.noAdSlowdownCritRatio,
        });
      } else if (ratio > thresholds.noAdSlowdownWarnRatio) {
        allWarnings.push({
          severity: 'WARNING',
          code: 'NO_AD_SLOWDOWN',
          strategy: 'NO_AD',
          seed,
          day: days,
          message: `零广告玩家达到首个里程碑耗时为广告玩家的 ${ratio.toFixed(2)}x`,
          metric: ratio,
          threshold: thresholds.noAdSlowdownWarnRatio,
        });
      }
    }
  }

  const warningCount = allWarnings.filter((w) => w.severity === 'WARNING').length;
  const criticalCount = allWarnings.filter((w) => w.severity === 'CRITICAL').length;
  const hardDeadlocks = runs.filter((r) => r.finalSalary === 0 && r.finalCultivationExp === 0).length;

  return {
    generatedAt: new Date().toISOString(),
    thresholds,
    runs,
    warnings: allWarnings,
    summary: {
      totalRuns: runs.length,
      warningCount,
      criticalCount,
      hardDeadlocks,
    },
  };
}
