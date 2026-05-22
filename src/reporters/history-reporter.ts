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
import { execSync } from 'child_process';
import { classifyFailure, stripAnsi, type FailureCategory } from './classify-failure';

/**
 * HistoryReporter — append-only JSONL of every test attempt across runs.
 *
 * One record per attempt (retries emit separate rows). The file accumulates
 * across runs so the reliability-report script can compute per-test
 * pass-rate, p95 duration, flake-score over the last N runs.
 *
 * Output: results/test-history.jsonl
 *
 * Disable for a single run with HISTORY_OFF=1.
 */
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
  errorCategory: FailureCategory | null;
  env: string;
  gitSha: string;
  branch: string;
  ci: boolean;
}

class HistoryReporter implements Reporter {
  private historyFile = path.resolve(process.cwd(), 'results', 'test-history.jsonl');
  private stream?: fs.WriteStream;
  private runId: string = '';
  private runStartedAt: string = '';
  private runEndedAt: string = '';
  private gitSha: string = '';
  private branch: string = '';
  private env: string;
  private ci: boolean;
  private disabled: boolean;

  constructor() {
    this.env = process.env.TEST_ENV ?? 'qa';
    this.ci = !!process.env.CI;
    this.disabled = !!process.env.HISTORY_OFF;
  }

  onBegin(_config: FullConfig, _suite: Suite): void {
    if (this.disabled) return;
    const dir = path.dirname(this.historyFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    this.stream = fs.createWriteStream(this.historyFile, { flags: 'a' });

    this.gitSha = safeGit('git rev-parse --short HEAD');
    this.branch = safeGit('git rev-parse --abbrev-ref HEAD');
    this.runStartedAt = new Date().toISOString();
    this.runId = `${this.runStartedAt}|${this.gitSha || 'no-git'}`;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (this.disabled || !this.stream) return;

    const titlePath = test.titlePath();
    const project = titlePath[1] ?? '';
    const file = test.location.file
      ? path.relative(process.cwd(), test.location.file).replace(/\\/g, '/')
      : '';
    const title = titlePath.slice(3).filter(Boolean).join(' > ');
    const testId = `${file} > ${title}`;

    const status =
      result.status === 'failed' ||
      result.status === 'passed' ||
      result.status === 'timedOut' ||
      result.status === 'skipped' ||
      result.status === 'interrupted'
        ? result.status
        : 'failed';

    let errorFirstLine: string | null = null;
    let errorCategory: FailureCategory | null = null;
    if (result.error) {
      const cleaned = stripAnsi(result.error.message ?? '');
      errorFirstLine = cleaned.split('\n')[0].slice(0, 300);
      const fullBlob = cleaned + ' ' + stripAnsi(result.error.stack ?? '');
      errorCategory = classifyFailure(fullBlob);
    }

    const record: HistoryRecord = {
      runId: this.runId,
      startedAt: this.runStartedAt,
      endedAt: new Date().toISOString(),
      testId,
      title,
      file,
      project,
      status,
      duration: result.duration,
      retry: result.retry,
      totalRetries: test.retries ?? 0,
      errorFirstLine,
      errorCategory,
      env: this.env,
      gitSha: this.gitSha,
      branch: this.branch,
      ci: this.ci,
    };

    this.stream.write(JSON.stringify(record) + '\n');
  }

  async onEnd(_result: FullResult): Promise<void> {
    if (this.disabled || !this.stream) return;
    this.runEndedAt = new Date().toISOString();
    await new Promise<void>((resolve) => this.stream!.end(resolve));
    // Surface run boundaries on stdout so CI logs link to the JSONL.
    // Single ASCII line; matches TestLogReporter conventions.
    console.log(
      `=== HistoryReporter: appended to ${path.relative(process.cwd(), this.historyFile)} ` +
        `(runId=${this.runId}, endedAt=${this.runEndedAt}) ===`,
    );
  }
}

function safeGit(cmd: string): string {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

export default HistoryReporter;
