/**
 * Reliability report — aggregates `results/test-history.jsonl` into
 * per-test stats over the last N runs.
 *
 * Usage:
 *   npx ts-node scripts/reliability-report.ts            # last 10 runs
 *   npx ts-node scripts/reliability-report.ts --runs=30  # last 30 runs
 *   npx ts-node scripts/reliability-report.ts --json     # machine-readable
 *
 * Run produces:
 *   - Top flaky tests (passed AND failed within the window)
 *   - Top slow tests (p95 duration)
 *   - Top retry-prone tests
 *   - Failure-category breakdown
 *   - Per-test record count (visibility into coverage of the history file)
 */
import * as fs from 'fs';
import * as path from 'path';
import { classifyFailure } from '../src/reporters/classify-failure';

interface HistoryRecord {
  runId: string;
  startedAt: string;
  endedAt: string;
  testId: string;
  title: string;
  file: string;
  project: string;
  status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
  duration: number;
  retry: number;
  totalRetries: number;
  errorFirstLine: string | null;
  errorCategory: string | null;
  env: string;
  gitSha: string;
  branch: string;
  ci: boolean;
}

interface PerTest {
  testId: string;
  project: string;
  file: string;
  records: HistoryRecord[];
}

function parseArgs(): { runs: number; json: boolean } {
  const args = process.argv.slice(2);
  let runs = 10;
  let json = false;
  for (const a of args) {
    if (a.startsWith('--runs=')) runs = Number(a.split('=')[1]) || 10;
    if (a === '--json') json = true;
  }
  return { runs, json };
}

function readHistory(): HistoryRecord[] {
  const file = path.resolve('results/test-history.jsonl');
  if (!fs.existsSync(file)) {
    console.error(`No history file at ${file}.`);
    console.error('Run the suite once with HistoryReporter enabled to create it.');
    process.exit(1);
  }
  const lines = fs.readFileSync(file, 'utf-8').split('\n').filter(Boolean);
  const records: HistoryRecord[] = [];
  for (const line of lines) {
    try {
      const r: HistoryRecord = JSON.parse(line);
      // Re-classify using the current logic so improvements to classify-failure.ts
      // retroactively fix historical data without a re-run.
      if (r.errorFirstLine) {
        r.errorCategory = classifyFailure(r.errorFirstLine);
      }
      records.push(r);
    } catch {
      // skip malformed lines (truncated writes, manual edits)
    }
  }
  return records;
}

function pickRecentRuns(records: HistoryRecord[], n: number): HistoryRecord[] {
  const runIds = Array.from(new Set(records.map((r) => r.runId)));
  runIds.sort((a, b) => (a < b ? 1 : -1));
  const keep = new Set(runIds.slice(0, n));
  return records.filter((r) => keep.has(r.runId));
}

function groupByTest(records: HistoryRecord[]): PerTest[] {
  const map = new Map<string, PerTest>();
  for (const r of records) {
    const existing = map.get(r.testId);
    if (existing) {
      existing.records.push(r);
    } else {
      map.set(r.testId, {
        testId: r.testId,
        project: r.project,
        file: r.file,
        records: [r],
      });
    }
  }
  return Array.from(map.values());
}

/** Final-attempt status per (testId, runId). retry=0 with no failed retries
 * after it counts as final; otherwise the row with the highest retry wins. */
function finalAttempts(records: HistoryRecord[]): HistoryRecord[] {
  const byRun = new Map<string, HistoryRecord>();
  for (const r of records) {
    const key = `${r.testId}|${r.runId}`;
    const prev = byRun.get(key);
    if (!prev || r.retry > prev.retry) byRun.set(key, r);
  }
  return Array.from(byRun.values());
}

function p95(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return sorted[idx];
}

function pad(s: string, n: number): string {
  return s.length >= n ? s.slice(0, n - 1) + '…' : s + ' '.repeat(n - s.length);
}

function fmtMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function main(): void {
  const { runs, json } = parseArgs();
  const all = readHistory();
  if (all.length === 0) {
    console.log('History file is empty.');
    return;
  }
  const slice = pickRecentRuns(all, runs);
  const distinctRuns = new Set(slice.map((r) => r.runId)).size;
  const finals = finalAttempts(slice);
  const tests = groupByTest(slice);

  // Flake: final-attempt passed AND failed at least once within the window.
  type FlakeRow = {
    testId: string;
    project: string;
    runs: number;
    passes: number;
    fails: number;
    flakeScore: number;
    retries: number;
  };
  const flakeRows: FlakeRow[] = [];

  // Slow: p95 of attempt durations.
  type SlowRow = { testId: string; project: string; p95: number; runs: number };
  const slowRows: SlowRow[] = [];

  // Retry-prone: count of attempts where retry > 0.
  type RetryRow = { testId: string; project: string; retries: number; runs: number };
  const retryRows: RetryRow[] = [];

  for (const t of tests) {
    const testFinals = finals.filter((r) => r.testId === t.testId);
    const runsForTest = testFinals.length;
    const passes = testFinals.filter((r) => r.status === 'passed').length;
    const fails = testFinals.filter(
      (r) => r.status === 'failed' || r.status === 'timedOut',
    ).length;
    const retries = t.records.filter((r) => r.retry > 0).length;
    const activeRuns = passes + fails;
    const flakeScore = passes > 0 && fails > 0 ? fails / activeRuns : 0;
    if (flakeScore > 0) {
      flakeRows.push({
        testId: t.testId,
        project: t.project,
        runs: runsForTest,
        passes,
        fails,
        flakeScore,
        retries,
      });
    }
    if (retries > 0) {
      retryRows.push({ testId: t.testId, project: t.project, retries, runs: runsForTest });
    }
    const durations = t.records
      .filter((r) => r.status === 'passed' || r.status === 'failed' || r.status === 'timedOut')
      .map((r) => r.duration);
    if (durations.length > 0) {
      slowRows.push({
        testId: t.testId,
        project: t.project,
        p95: p95(durations),
        runs: runsForTest,
      });
    }
  }

  // Category breakdown — final attempts only.
  const categoryCounts = new Map<string, number>();
  for (const r of finals) {
    if (r.status !== 'failed' && r.status !== 'timedOut') continue;
    const cat = r.errorCategory ?? 'other';
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
  }

  if (json) {
    console.log(
      JSON.stringify(
        {
          window: { runs, distinctRuns, attempts: slice.length, tests: tests.length },
          flaky: flakeRows.sort((a, b) => b.flakeScore - a.flakeScore).slice(0, 25),
          slow: slowRows.sort((a, b) => b.p95 - a.p95).slice(0, 25),
          retryProne: retryRows.sort((a, b) => b.retries - a.retries).slice(0, 25),
          categories: Object.fromEntries(categoryCounts),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`=== Reliability report ===`);
  console.log(
    `Window: last ${runs} runs requested, ${distinctRuns} found ` +
      `(${slice.length} attempts across ${tests.length} tests)`,
  );

  console.log('\n--- Top flaky tests (passed AND failed in window) ---');
  const flaky = flakeRows.sort((a, b) => b.flakeScore - a.flakeScore).slice(0, 15);
  if (flaky.length === 0) {
    console.log('  (none — no test both passed and failed within the window)');
  } else {
    console.log(`  ${pad('test', 70)} ${pad('project', 22)} pass/fail  flake%`);
    for (const r of flaky) {
      console.log(
        `  ${pad(r.testId, 70)} ${pad(r.project, 22)} ${r.passes}/${r.fails}      ${(r.flakeScore * 100).toFixed(0)}%`,
      );
    }
  }

  console.log('\n--- Top 15 slowest tests (p95 duration) ---');
  const slow = slowRows.sort((a, b) => b.p95 - a.p95).slice(0, 15);
  console.log(`  ${pad('test', 70)} ${pad('project', 22)} p95`);
  for (const r of slow) {
    console.log(`  ${pad(r.testId, 70)} ${pad(r.project, 22)} ${fmtMs(r.p95)}`);
  }

  console.log('\n--- Retry-prone tests (attempts with retry > 0) ---');
  const retry = retryRows.sort((a, b) => b.retries - a.retries).slice(0, 15);
  if (retry.length === 0) {
    console.log('  (none)');
  } else {
    console.log(`  ${pad('test', 70)} ${pad('project', 22)} retries`);
    for (const r of retry) {
      console.log(`  ${pad(r.testId, 70)} ${pad(r.project, 22)} ${r.retries}`);
    }
  }

  console.log('\n--- Failure categories (final attempts in window) ---');
  if (categoryCounts.size === 0) {
    console.log('  (no failed/timedOut final attempts in window)');
  } else {
    const order = ['env-network', 'env-data', 'timeout-action', 'assertion', 'other'];
    for (const cat of order) {
      const n = categoryCounts.get(cat) ?? 0;
      if (n > 0) console.log(`  ${pad(cat, 16)} ${n}`);
    }
  }
  console.log('');
}

main();
