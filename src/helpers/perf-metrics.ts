import { type Page, expect } from '@playwright/test';
import { waitForAngular } from '@helpers/waits';
import {
  ROUTE_BUDGETS,
  ACTION_BUDGETS,
  type RouteKey,
  type ActionKey,
  type RouteBudget,
} from '@config/perf-budgets';
import fs from 'fs';
import path from 'path';

export interface PageTimings {
  ttfb: number;
  domContent: number;
  load: number;
  angularStable: number;
  interactive: number;
  lcp: number | null;
}

interface RawTiming {
  responseStart: number;
  domContentLoadedEventEnd: number;
  loadEventEnd: number;
  navigationStart: number;
}

let lcpScriptInstalled = false;

/**
 * Install an LCP observer on every new document before navigation.
 * Result accumulates on window.__lcp — read after the page settles.
 * Safe to call multiple times per test; init-script is registered once.
 */
export async function installLcpObserver(page: Page): Promise<void> {
  if (lcpScriptInstalled) return;
  await page.addInitScript(() => {
    (window as unknown as { __lcp: number | null }).__lcp = null;
    try {
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          (window as unknown as { __lcp: number | null }).__lcp = entry.startTime;
        }
      });
      obs.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      // PerformanceObserver unsupported — leave __lcp null
    }
  });
  lcpScriptInstalled = true;
}

/**
 * Navigate to a URL and capture full page-load timings.
 * Uses the Performance Navigation Timing API + a pre-installed LCP observer.
 * Caller must have invoked installLcpObserver(page) before first navigation.
 */
export async function measurePageLoad(page: Page, url: string): Promise<PageTimings> {
  const navStart = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  const raw = await page.evaluate<RawTiming>(() => {
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (nav) {
      return {
        responseStart: nav.responseStart,
        domContentLoadedEventEnd: nav.domContentLoadedEventEnd,
        loadEventEnd: nav.loadEventEnd,
        navigationStart: 0,
      };
    }
    const t = performance.timing;
    return {
      responseStart: t.responseStart - t.navigationStart,
      domContentLoadedEventEnd: t.domContentLoadedEventEnd - t.navigationStart,
      loadEventEnd: t.loadEventEnd - t.navigationStart,
      navigationStart: 0,
    };
  });

  await waitForAngular(page, 15_000);
  const angularStable = Date.now() - navStart;

  const lcp = await page.evaluate<number | null>(() => {
    const v = (window as unknown as { __lcp: number | null }).__lcp;
    return v !== null ? Math.round(v) : null;
  });

  return {
    ttfb: Math.round(raw.responseStart),
    domContent: Math.round(raw.domContentLoadedEventEnd),
    load: Math.round(raw.loadEventEnd) || angularStable,
    angularStable,
    interactive: Math.max(Math.round(raw.domContentLoadedEventEnd), angularStable),
    lcp,
  };
}

/**
 * Measure a user-initiated action (click/search/submit) — wall-clock time
 * from calling the action until Angular reports stable again.
 */
export async function measureAction(page: Page, action: () => Promise<void>): Promise<number> {
  const start = Date.now();
  await action();
  await waitForAngular(page, 15_000);
  return Date.now() - start;
}

/**
 * Compute the p-th percentile of a numeric sample (simple nearest-rank).
 * Exported for tests that need to report p50/p95 in logs.
 */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1);
  return sorted[Math.max(0, idx)];
}

/**
 * Assert a chosen percentile across multiple samples against a route budget.
 * Defaults to p90 — with ~10 samples, p90 tolerates one environmental outlier
 * while still catching real regressions that shift the whole distribution.
 * Bump `p` toward 0.95 when samples increase (e.g. CI with 30+ iterations).
 */
export function assertRouteBudgetPercentile(
  routeKey: RouteKey,
  samples: PageTimings[],
  options: { soft?: boolean; p?: number } = {},
): string[] {
  const p = options.p ?? 0.9;
  const budget = ROUTE_BUDGETS[routeKey] as RouteBudget;
  const violations: string[] = [];

  for (const key of Object.keys(budget) as (keyof RouteBudget)[]) {
    const limit = budget[key];
    if (limit === undefined) continue;

    const values = samples
      .map((s) => s[key])
      .filter((v): v is number => v !== null && v !== undefined);
    if (values.length === 0) continue;

    const observed = percentile(values, p);
    if (observed > limit) {
      const pLabel = `p${Math.round(p * 100)}`;
      violations.push(
        `${routeKey}.${key}: ${pLabel}=${observed}ms > ${limit}ms (n=${values.length})`,
      );
    }
  }

  if (violations.length > 0 && !options.soft) {
    expect(violations, `Perf budget violations on ${routeKey}`).toHaveLength(0);
  }
  return violations;
}

export function assertActionBudget(actionKey: ActionKey, durationMs: number): void {
  const { action } = ACTION_BUDGETS[actionKey];
  expect(durationMs, `${actionKey} exceeded action budget`).toBeLessThanOrEqual(action);
}

/**
 * Append one timing record to results/perf.jsonl for trend analysis.
 * One JSON object per line — easy to tail, diff, or feed into a spreadsheet.
 */
export function recordTiming(
  label: string,
  timings: PageTimings | { action: number },
  extra: Record<string, unknown> = {},
): void {
  const dir = path.resolve('results');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const record = {
    ts: new Date().toISOString(),
    label,
    ...timings,
    ...extra,
  };
  fs.appendFileSync(path.join(dir, 'perf.jsonl'), JSON.stringify(record) + '\n');
}

