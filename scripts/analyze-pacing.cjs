'use strict';

const fs = require('node:fs');
const path = require('node:path');

const compiledModule = path.join(process.cwd(), 'tests', '.compiled', 'tests', 'economy', 'pacing-analyzer.js');
if (!fs.existsSync(compiledModule)) {
  console.error('Compiled pacing-analyzer not found. Run npm test / tsc first.');
  process.exit(1);
}

const { runPacingAnalysis } = require(compiledModule);
const days = Math.max(1, Number(process.env.PACING_DAYS || 7) || 7);
const seedCount = Math.max(1, Number(process.env.PACING_SEEDS || 20) || 20);
const seeds = Array.from({ length: seedCount }, (_, i) => 20261126 + i * 101);

const report = runPacingAnalysis({ days, seeds });
const reportsDir = path.join(process.cwd(), 'reports');
fs.mkdirSync(reportsDir, { recursive: true });
fs.writeFileSync(path.join(reportsDir, 'pacing-report.json'), JSON.stringify(report, null, 2), 'utf8');

const lines = [
  '# PacingAnalyzer V1 Report',
  '',
  `- Generated: ${report.generatedAt}`,
  `- Horizon: ${days} days | Seeds per strategy: ${seedCount} | Total runs: ${report.summary.totalRuns}`,
  `- Warnings: ${report.summary.warningCount} | Critical: ${report.summary.criticalCount} | Hard Deadlocks: ${report.summary.hardDeadlocks}`,
  '',
  '## Sample Alerts (Top 15)',
];
for (const w of report.warnings.slice(0, 15)) {
  lines.push(`- **[PACING ${w.severity}]** \`${w.code}\` | strategy=\`${w.strategy}\` | seed=${w.seed} | day=${w.day} | ${w.message}`);
}
if (report.warnings.length === 0) lines.push('- No pacing alerts triggered.');
fs.writeFileSync(path.join(reportsDir, 'pacing-report.md'), lines.join('\n') + '\n', 'utf8');

console.log(`=== PacingAnalyzer V1 Summary (${days}d × ${seedCount} seeds) ===`);
console.log(`Runs: ${report.summary.totalRuns} | Warnings: ${report.summary.warningCount} | Critical: ${report.summary.criticalCount} | Hard Deadlocks: ${report.summary.hardDeadlocks}`);
console.log('Reports written to reports/pacing-report.json and reports/pacing-report.md');
