/**
 * Flake-budget gate — reads the latest run's final attempts from
 * `results/test-history.jsonl`, joins on `.flake-budget.json`, and reports:
 *
 *   1. Modules whose failed/timedOut final-attempt count exceeds `max`.
 *   2. Assertion-bucket failures with no KNOWN-BUG reference (candidate real
 *      regressions — env failures classify as env-network/env-data, so an
 *      `assertion` that isn't a tracked bug is the thing we actually want to block).
 *
 * Default is WARN-ONLY (exit 0) so the budget can be calibrated over a few runs.
 * Flip to blocking with `--enforce` or `FLAKE_BUDGET_ENFORCE=1`.
 *
 * Usage:
 *   npx ts-node scripts/check-flake-budget.ts             # warn-only, latest run
 *   npx ts-node scripts/check-flake-budget.ts --enforce   # exit 1 on breach
 *   npx ts-node scripts/check-flake-budget.ts --run=<runId>
 */
import * as fs from 'fs';
import * as path from 'path';
import { classifyFailure } from '../src/reporters/classify-failure';

interface HistoryRecord {
  runId: string;
  testId: string;
  project: string;
  status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
  retry: number;
  errorFirstLine: string | null;
  errorCategory: string | null;
}

interface ModuleBudget {
  envBound?: number;
  max: number;
  knownBugs?: string[];
}

interface Budget {
  version: number;
  defaultMax: number;
  modules: Record<string, ModuleBudget>;
}

function parseArgs(): { enforce: boolean; run?: string } {
  const args = process.argv.slice(2);
  const enforce = args.includes('--enforce') || !!process.env.FLAKE_BUDGET_ENFORCE;
  const runArg = args.find((a) => a.startsWith('--run='));
  return { enforce, run: runArg?.split('=')[1] };
}

function readHistory(): HistoryRecord[] {
  const file = path.resolve('results/test-history.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as HistoryRecord];
      } catch {
        return [];
      }
    });
}

function latestRunId(records: HistoryRecord[]): string | undefined {
  // runId is `${ISO startedAt}|${gitSha}` — lexicographic max == most recent.
  return records.map((r) => r.runId).sort((a, b) => (a < b ? 1 : -1))[0];
}

/** One row per (testId, project) for the chosen run — highest retry wins. */
function finalAttempts(records: HistoryRecord[]): HistoryRecord[] {
  const byTest = new Map<string, HistoryRecord>();
  for (const r of records) {
    const key = `${r.project}|${r.testId}`;
    const prev = byTest.get(key);
    if (!prev || r.retry > prev.retry) byTest.set(key, r);
  }
  return [...byTest.values()];
}

function main(): void {
  const { enforce, run } = parseArgs();
  const all = readHistory();
  if (all.length === 0) {
    console.log('[flake-budget] No history file — nothing to check (first run?). Pass.');
    return;
  }

  const budget: Budget = JSON.parse(
    fs.readFileSync(path.resolve('.flake-budget.json'), 'utf-8'),
  );

  const runId = run ?? latestRunId(all);
  const runRecords = all.filter((r) => r.runId === runId);
  const finals = finalAttempts(runRecords);

  const fails = finals.filter((r) => r.status === 'failed' || r.status === 'timedOut');

  // 1. Per-module ceiling breaches.
  const byModule = new Map<string, number>();
  for (const r of fails) byModule.set(r.project, (byModule.get(r.project) ?? 0) + 1);

  const overBudget: { project: string; count: number; max: number }[] = [];
  for (const [project, count] of byModule) {
    const max = budget.modules[project]?.max ?? budget.defaultMax;
    if (count > max) overBudget.push({ project, count, max });
  }

  // 2. Assertion-bucket fails with no KNOWN-BUG reference (candidate regressions).
  const untrackedRegressions = fails.filter((r) => {
    const blob = r.errorFirstLine ?? '';
    const cat = r.errorCategory ?? classifyFailure(blob);
    if (cat !== 'assertion') return false;
    return !/KNOWN-BUG-/i.test(blob);
  });

  console.log(`=== Flake-budget gate (run=${runId}) ===`);
  console.log(
    `Mode: ${enforce ? 'ENFORCE (exit 1 on breach)' : 'warn-only (exit 0)'} · ` +
      `${finals.length} final attempts, ${fails.length} failed/timedOut`,
  );

  if (overBudget.length === 0) {
    console.log('\n[OK] No module over its failure ceiling.');
  } else {
    console.log('\n[BREACH] Modules over failure ceiling:');
    for (const o of overBudget.sort((a, b) => b.count - a.count)) {
      console.log(`  ${o.project}: ${o.count} fails > max ${o.max}`);
    }
  }

  if (untrackedRegressions.length === 0) {
    console.log('[OK] No assertion-bucket failures lacking a KNOWN-BUG reference.');
  } else {
    console.log(
      `\n[BREACH] ${untrackedRegressions.length} assertion-bucket failure(s) with no KNOWN-BUG ref ` +
        '(candidate real regressions):',
    );
    for (const r of untrackedRegressions.slice(0, 20)) {
      console.log(`  [${r.project}] ${r.testId}`);
      console.log(`      ${(r.errorFirstLine ?? '').slice(0, 160)}`);
    }
  }

  const breached = overBudget.length > 0 || untrackedRegressions.length > 0;
  if (breached && enforce) {
    console.log('\nFAIL: flake budget breached.');
    process.exit(1);
  }
  console.log(breached ? '\n(warn-only) Budget breached but not enforcing.' : '\nPass.');
}

main();
