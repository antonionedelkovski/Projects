/**
 * Flakiness Report Generator
 *
 * Parses Playwright JSON results from repeated runs (--repeat-each=5)
 * and flags any test that does not pass 100% of the time.
 *
 * Usage:
 *   npx playwright test --repeat-each=5 --reporter=json > results/results.json
 *   npx ts-node scripts/flakiness-report.ts
 */
import fs from 'fs';
import path from 'path';

interface TestResult {
  status: string;
}

interface Spec {
  title: string;
  tests: Array<{
    title: string;
    results: TestResult[];
  }>;
}

interface Suite {
  title: string;
  specs: Spec[];
  suites?: Suite[];
}

interface PlaywrightReport {
  suites: Suite[];
}

function collectSpecs(suite: Suite, parentTitle: string): Array<{ path: string; spec: Spec }> {
  const results: Array<{ path: string; spec: Spec }> = [];
  const currentPath = parentTitle ? `${parentTitle} > ${suite.title}` : suite.title;

  for (const spec of suite.specs) {
    results.push({ path: currentPath, spec });
  }

  for (const child of suite.suites || []) {
    results.push(...collectSpecs(child, currentPath));
  }

  return results;
}

function main() {
  const reportPath = path.resolve('results/results.json');

  if (!fs.existsSync(reportPath)) {
    console.error(`Report not found at ${reportPath}`);
    console.error('Run: npx playwright test --repeat-each=5 --reporter=json');
    process.exit(1);
  }

  const report: PlaywrightReport = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));

  const testMap = new Map<string, { pass: number; fail: number; flaky: number }>();

  for (const suite of report.suites) {
    for (const { path: suitePath, spec } of collectSpecs(suite, '')) {
      for (const test of spec.tests) {
        const key = `${suitePath} > ${spec.title} > ${test.title}`;
        const entry = testMap.get(key) || { pass: 0, fail: 0, flaky: 0 };

        for (const result of test.results) {
          if (result.status === 'passed') entry.pass++;
          else if (result.status === 'flaky') entry.flaky++;
          else entry.fail++;
        }

        testMap.set(key, entry);
      }
    }
  }

  console.log('\n========================================');
  console.log('  FLAKINESS REPORT');
  console.log('========================================\n');

  let flakyCount = 0;
  let stableCount = 0;

  for (const [name, counts] of testMap) {
    const total = counts.pass + counts.fail + counts.flaky;
    const failRate = (counts.fail + counts.flaky) / total;

    if (failRate > 0 && failRate < 1) {
      flakyCount++;
      console.log(`  FLAKY (${(failRate * 100).toFixed(0)}% failure rate): ${name}`);
      console.log(`    Pass: ${counts.pass}  Fail: ${counts.fail}  Flaky: ${counts.flaky}\n`);
    } else if (failRate === 0) {
      stableCount++;
    }
  }

  console.log('----------------------------------------');
  console.log(`  Total tests:  ${testMap.size}`);
  console.log(`  Stable:       ${stableCount}`);
  console.log(`  Flaky:        ${flakyCount}`);
  console.log(`  Flakiness %%:  ${((flakyCount / testMap.size) * 100).toFixed(1)}%`);
  console.log('========================================\n');

  // Exit with error code if flakiness exceeds threshold
  if (flakyCount / testMap.size > 0.05) {
    console.error('Flakiness exceeds 5% threshold!');
    process.exit(1);
  }
}

main();
