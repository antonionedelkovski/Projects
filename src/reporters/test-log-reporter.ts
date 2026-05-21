import type {
  Reporter,
  FullConfig,
  FullResult,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import * as fs from 'fs';
import * as path from 'path';

/**
 * TestLogReporter -- verbose per-test start/end + step logging.
 *
 * Emits, for every test:
 *   > START   [project] describe > title
 *     . STEP   <step name>
 *     . DONE   <step name> (1.2s)
 *   OK PASS   [project] describe > title (3.4s)
 *   X  FAIL   [project] describe > title (3.4s) -- <first error line>
 *   -  SKIP   [project] describe > title (reason)
 *
 * Writes the same lines to `results/test-log.txt` (truncated per run).
 * Tail live with:  Get-Content results/test-log.txt -Wait
 */
/**
 * Failure category taxonomy — emit at end-of-run so triage shows env noise
 * separated from real regressions.
 *
 *   env-network    qa-auto navigation/HTTP transient (ERR_*, 60s goto, frame detached)
 *   env-data       upload succeeded but row not visible / "should exist after seed"
 *                  / predicate timeout on dashboard refresh
 *   timeout-action Playwright auto-wait timeout (toBeVisible, locator.click)
 *   assertion      expect(...).toBe / toEqual / toMatch failed
 *   other          fallback
 */
type FailureCategory = 'env-network' | 'env-data' | 'timeout-action' | 'assertion' | 'other';

class TestLogReporter implements Reporter {
  private logFile = path.resolve(process.cwd(), 'results', 'test-log.txt');
  private logStream?: fs.WriteStream;
  private failuresByCategory: Map<FailureCategory, { label: string; firstError: string }[]> = new Map();

  onBegin(_config: FullConfig, suite: Suite): void {
    const dir = path.dirname(this.logFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    this.logStream = fs.createWriteStream(this.logFile, { flags: 'w' });

    const total = suite.allTests().length;
    const header = `=== Test run started ${new Date().toISOString()} -- ${total} tests ===`;
    this.write(header);
  }

  onTestBegin(test: TestCase, _result: TestResult): void {
    this.write(`>  START   ${this.label(test)}`);
  }

  onStepBegin(_test: TestCase, _result: TestResult, step: TestStep): void {
    // Only log user-authored test.step() calls; skip internal expect/fixture/pw:api noise.
    if (step.category !== 'test.step') return;
    this.write(`   .  STEP   ${step.title}`);
  }

  onStepEnd(_test: TestCase, _result: TestResult, step: TestStep): void {
    if (step.category !== 'test.step') return;
    const dur = `${(step.duration / 1000).toFixed(1)}s`;
    const err = step.error ? ` -- ${stripAnsi(step.error.message ?? '').split('\n')[0].slice(0, 160)}` : '';
    const marker = step.error ? 'X' : '.';
    this.write(`   ${marker}  DONE   ${step.title} (${dur})${err}`);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const dur = `${(result.duration / 1000).toFixed(1)}s`;
    const label = this.label(test);

    if (result.status === 'passed') {
      this.write(`OK PASS    ${label} (${dur})`);
      return;
    }
    if (result.status === 'skipped') {
      const reason = test.annotations.find((a) => a.type === 'skip')?.description ?? '';
      this.write(`-  SKIP    ${label}${reason ? ` (${reason})` : ''}`);
      return;
    }
    if (result.status === 'timedOut') {
      this.write(`X  TIMEOUT ${label} (${dur})`);
      return;
    }
    if (result.status === 'interrupted') {
      this.write(`X  INTERRUPTED ${label} (${dur})`);
      return;
    }
    // failed
    const firstErrLine = stripAnsi(result.error?.message ?? 'unknown error').split('\n')[0].slice(0, 200);
    const retryNote = result.retry > 0 ? ` [retry ${result.retry}]` : '';
    this.write(`X  FAIL    ${label}${retryNote} (${dur}) -- ${firstErrLine}`);

    // Classify only on final attempt (skip earlier retries to avoid double-count)
    if (result.retry === (test.retries ?? 0) || result.status === 'failed') {
      const fullErr = stripAnsi(result.error?.message ?? '') + ' ' + stripAnsi(result.error?.stack ?? '');
      const category = classifyFailure(fullErr);
      const bucket = this.failuresByCategory.get(category) ?? [];
      bucket.push({ label, firstError: firstErrLine });
      this.failuresByCategory.set(category, bucket);
    }
  }

  onEnd(result: FullResult): Promise<void> | void {
    this.write(`=== Test run finished status=${result.status} ===`);
    this.emitFailureBreakdown();
    this.logStream?.end();
  }

  private emitFailureBreakdown(): void {
    if (this.failuresByCategory.size === 0) return;
    this.write('');
    this.write('=== Failure breakdown by category ===');
    const order: FailureCategory[] = ['env-network', 'env-data', 'timeout-action', 'assertion', 'other'];
    for (const cat of order) {
      const items = this.failuresByCategory.get(cat) ?? [];
      if (items.length === 0) continue;
      this.write(`  ${cat.padEnd(15)} ${items.length}`);
      // First 3 representative failures per category
      for (const f of items.slice(0, 3)) {
        this.write(`    - ${f.label}`);
      }
      if (items.length > 3) this.write(`    ... and ${items.length - 3} more`);
    }
    this.write('');
    this.write('  Triage hint: env-network/env-data failures are typically qa-auto');
    this.write('  noise (rerun isolated to confirm). assertion failures are likely');
    this.write('  real regressions. timeout-action is ambiguous — check the trace.');
  }

  /** Build "[project] describe > title" from a TestCase. */
  private label(test: TestCase): string {
    // titlePath = [<root>, <project>, <file>, ...<describe blocks>, <title>]
    const path = test.titlePath();
    const project = path[1] || '';
    const describePlusTitle = path.slice(3).filter(Boolean).join(' > ');
    const projectLabel = project ? `[${project}] ` : '';
    return `${projectLabel}${describePlusTitle}`;
  }

  private write(line: string): void {
    const clean = toAscii(line);
    console.log(clean);
    this.logStream?.write(clean + '\n');
  }
}

/**
 * Classify a failure's error message + stack into one of the FailureCategory
 * buckets. Order matters — more specific patterns first.
 *
 * Patterns derived from actual failures observed during the 2026-05 hard-wait
 * cleanup engagement (see commit history: refactor(waits) slices).
 */
function classifyFailure(errorBlob: string): FailureCategory {
  // env-network: qa-auto transient navigation/HTTP errors
  if (/ERR_(CONNECTION_RESET|HTTP_RESPONSE_CODE_FAILURE|ABORTED|TIMED_OUT|NETWORK_CHANGED|EMPTY_RESPONSE)/i.test(errorBlob)) {
    return 'env-network';
  }
  if (/page\.(original)?[Gg]oto: Timeout \d+ms exceeded/.test(errorBlob)) {
    return 'env-network';
  }
  if (/frame was detached|net::ERR/i.test(errorBlob)) {
    return 'env-network';
  }

  // env-data: test data missing / not indexed (qa-auto data state issues)
  if (/should exist after ensureProblem|should exist after seed/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/should be in Draft Documents|should appear in Draft Documents/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/No row found containing/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Timeout \d+ms exceeded while waiting on the predicate/i.test(errorBlob)) {
    return 'env-data';
  }

  // timeout-action: Playwright auto-wait timeout (toBeVisible, click, etc.)
  if (/Timeout \d+ms exceeded\s*\n\s*Call log/i.test(errorBlob)) {
    return 'timeout-action';
  }
  if (/locator\.\w+: Timeout \d+ms exceeded/i.test(errorBlob)) {
    return 'timeout-action';
  }
  if (/Expect "to(Be|Have)\w+" with timeout \d+ms/i.test(errorBlob)) {
    return 'timeout-action';
  }

  // assertion: explicit expect mismatches (real test failures)
  if (/Expected:.*Received:/s.test(errorBlob)) {
    return 'assertion';
  }
  if (/expect\([^)]*\)\.(toBe|toEqual|toMatch|toContain|toHaveText|toHaveURL)/.test(errorBlob)) {
    return 'assertion';
  }

  return 'other';
}

/** Strip ANSI color/style escape sequences so logs are readable in plain tail/cat. */
function stripAnsi(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1B\[[0-9;]*m/g, '');
}

// Map common typographic glyphs (em dash, smart quotes, etc.) that appear in
// test titles/messages to ASCII equivalents, then drop any other non-ASCII
// codepoint. Windows PowerShell 5.1 Get-Content defaults to ANSI decoding, so
// UTF-8 multi-byte sequences in the log render as mojibake without this.
const ASCII_MAP: Record<number, string> = {
  0x00a0: ' ',   // non-breaking space
  0x2013: '-',   // en dash
  0x2014: '--',  // em dash
  0x2018: "'",   // left single quote
  0x2019: "'",   // right single quote (apostrophe)
  0x201c: '"',   // left double quote
  0x201d: '"',   // right double quote
  0x2026: '...', // ellipsis
  0x2022: '*',   // bullet
  0x203a: '>',   // right single angle quote
  0x2039: '<',   // left single angle quote
};
function toAscii(s: string): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp < 0x80) out += ch;
    else if (ASCII_MAP[cp] !== undefined) out += ASCII_MAP[cp];
    else out += '?';
  }
  return out;
}

export default TestLogReporter;
