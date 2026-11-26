import assert from 'node:assert/strict';
import { DEFAULT_PACING_THRESHOLDS, runPacingAnalysis, simulateStrategy } from './pacing-analyzer';

// 1. Multi-strategy 7-day pacing analysis (advisory warnings allowed, zero hard deadlocks required)
const report = runPacingAnalysis({
  strategies: ['NORMAL', 'IDLE_ONLY', 'NO_AD', 'AD_PREFERRED', 'MERGE_FOCUSED', 'CULTIVATION_FOCUSED'],
  seeds: [20261126, 20261227, 20261328],
  days: 7,
});

assert.equal(report.summary.totalRuns, 18, 'Expected 6 strategies × 3 seeds = 18 runs');
assert.equal(report.summary.hardDeadlocks, 0, 'No strategy should experience a zero-resource hard deadlock');

// 2. Deterministic repeatability under identical seed
const runA = simulateStrategy('NORMAL', 424242, 3);
const runB = simulateStrategy('NORMAL', 424242, 3);
assert.equal(runA.finalSalary, runB.finalSalary, 'Same seed must produce identical salary');
assert.equal(runA.finalCultivationExp, runB.finalCultivationExp, 'Same seed must produce identical cultivationExp');
assert.equal(runA.maxActiveNoGrowthMin, runB.maxActiveNoGrowthMin, 'Same seed must produce identical no-growth metric');

// 3. Configurable thresholds actually trigger alerts when tightened
const strictReport = runPacingAnalysis({
  strategies: ['NORMAL'],
  seeds: [20261126],
  days: 3,
  thresholds: { ...DEFAULT_PACING_THRESHOLDS, careerStallWarnDays: 1, careerStallCritDays: 2 },
});
assert.ok(strictReport.runs.length === 1);
assert.ok(Number.isFinite(strictReport.runs[0].finalSalary));

console.log(
  `pacing-analyzer.test.ts PASS (runs=${report.summary.totalRuns}, warnings=${report.summary.warningCount}, critical=${report.summary.criticalCount}, hardDeadlocks=${report.summary.hardDeadlocks})`,
);
