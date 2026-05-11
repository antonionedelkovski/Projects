import type {
  Reporter,
  FullConfig,
  FullResult,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';
import * as fs from 'fs';
import * as path from 'path';

/**
 * TestLogReporter — verbose per-test start/end logging.
 *
 * Emits, for every test:
 *   ▶ START   [project] describe › title
 *   ✓ PASS    [project] describe › title (3.4s)
 *   ✘ FAIL    [project] describe › title (3.4s) — <first error line>
 *   ⊘ SKIP    [project] describe › title (reason)
 *
 * Writes the same lines to `results/test-log.txt` (truncated per run).
 */
class TestLogReporter implements Reporter {
  private logFile = path.resolve(process.cwd(), 'results', 'test-log.txt');
  private logStream?: fs.WriteStream;

  onBegin(_config: FullConfig, suite: Suite): void {
    const dir = path.dirname(this.logFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    this.logStream = fs.createWriteStream(this.logFile, { flags: 'w' });

    const total = suite.allTests().length;
    const header = `=== Test run started ${new Date().toISOString()} — ${total} tests ===`;
    this.write(header);
  }

  onTestBegin(test: TestCase, _result: TestResult): void {
    this.write(`▶ START   ${this.label(test)}`);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const dur = `${(result.duration / 1000).toFixed(1)}s`;
    const label = this.label(test);

    if (result.status === 'passed') {
      this.write(`✓ PASS    ${label} (${dur})`);
      return;
    }
    if (result.status === 'skipped') {
      const reason = test.annotations.find((a) => a.type === 'skip')?.description ?? '';
      this.write(`⊘ SKIP    ${label}${reason ? ` (${reason})` : ''}`);
      return;
    }
    if (result.status === 'timedOut') {
      this.write(`✘ TIMEOUT ${label} (${dur})`);
      return;
    }
    if (result.status === 'interrupted') {
      this.write(`✘ INTERRUPTED ${label} (${dur})`);
      return;
    }
    // failed
    const firstErrLine = (result.error?.message ?? 'unknown error').split('\n')[0].slice(0, 200);
    const retryNote = result.retry > 0 ? ` [retry ${result.retry}]` : '';
    this.write(`✘ FAIL    ${label}${retryNote} (${dur}) — ${firstErrLine}`);
  }

  onEnd(result: FullResult): Promise<void> | void {
    this.write(`=== Test run finished status=${result.status} ===`);
    this.logStream?.end();
  }

  /** Build "[project] describe › title" from a TestCase. */
  private label(test: TestCase): string {
    // titlePath = [<root>, <project>, <file>, ...<describe blocks>, <title>]
    const path = test.titlePath();
    const project = path[1] || '';
    const describePlusTitle = path.slice(3).filter(Boolean).join(' › ');
    const projectLabel = project ? `[${project}] ` : '';
    return `${projectLabel}${describePlusTitle}`;
  }

  private write(line: string): void {
    console.log(line);
    this.logStream?.write(line + '\n');
  }
}

export default TestLogReporter;
