/**
 * Skip-Count Monitor
 *
 * Parses Playwright JSON results and fails if the skip rate exceeds a threshold.
 * This prevents "silent green" runs where most tests skip due to environment issues
 * while the suite still reports success.
 *
 * Usage:
 *   npx playwright test --reporter=json
 *   npx ts-node scripts/skip-monitor.ts [--threshold=30]
 *
 * Exit codes:
 *   0 — skip rate within threshold
 *   1 — skip rate exceeds threshold (or report not found)
 */
import fs from 'fs';
import path from 'path';

interface PlaywrightStats {
  expected: number;
  unexpected: number;
  flaky: number;
  skipped: number;
}

interface PlaywrightReport {
  stats: PlaywrightStats;
}

function main() {
  const args = process.argv.slice(2);
  const thresholdArg = args.find(a => a.startsWith('--threshold='));
  const threshold = thresholdArg ? parseInt(thresholdArg.split('=')[1], 10) : 30;

  const reportPath = path.resolve('results/results.json');

  if (!fs.existsSync(reportPath)) {
    console.error(`Report not found at ${reportPath}`);
    console.error('Run: npx playwright test (with json reporter enabled)');
    process.exit(1);
  }

  const report: PlaywrightReport = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
  const { expected, unexpected, flaky, skipped } = report.stats;

  const executed = expected + unexpected + flaky;
  const total = executed + skipped;

  if (total === 0) {
    console.error('No tests found in report.');
    process.exit(1);
  }

  const skipRate = (skipped / total) * 100;

  console.log('\n========================================');
  console.log('  SKIP-COUNT MONITOR');
  console.log('========================================\n');
  console.log(`  Total tests:     ${total}`);
  console.log(`  Executed:        ${executed}`);
  console.log(`    Passed:        ${expected}`);
  console.log(`    Failed:        ${unexpected}`);
  console.log(`    Flaky:         ${flaky}`);
  console.log(`  Skipped:         ${skipped}`);
  console.log(`  Skip rate:       ${skipRate.toFixed(1)}%`);
  console.log(`  Threshold:       ${threshold}%`);
  console.log('========================================\n');

  if (skipRate > threshold) {
    console.error(
      `FAIL: Skip rate ${skipRate.toFixed(1)}% exceeds ${threshold}% threshold.\n` +
      `This means ${skipped} of ${total} tests were skipped — the environment\n` +
      `may be degraded or test data may not have been seeded properly.\n` +
      `Review skipped tests to determine if this is a real issue.`,
    );
    process.exit(1);
  }

  console.log(`PASS: Skip rate ${skipRate.toFixed(1)}% is within the ${threshold}% threshold.`);
}

main();
