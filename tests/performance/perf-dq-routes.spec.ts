import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import {
  measurePageLoad,
  assertRouteBudgetPercentile,
  recordTiming,
  installLcpObserver,
  percentile,
  type PageTimings,
} from '@helpers/perf-metrics';
import { waitForAngular } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';
import type { RouteKey } from '@config/perf-budgets';

const ITERATIONS = Number(process.env.PERF_ITERATIONS ?? 10);

test.describe('@perf DocuQuest page load', () => {
  test.describe.configure({ retries: 0 });

  test(`[01] Dashboard loads within budget (p95 of ${ITERATIONS})`, async ({ page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));
    await installLcpObserver(page);
    await runRouteBudget(page, 'docuquest.dashboard', ENV.dashboardPath);
  });

  test(`[02] Documents list loads within budget (p95 of ${ITERATIONS})`, async ({ page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));
    await installLcpObserver(page);
    await runRouteBudget(page, 'docuquest.documents', `${ENV.sitePath}/documents`);
  });

  test(`[03] Frontpage loads within budget (p95 of ${ITERATIONS})`, async ({ page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));
    await installLcpObserver(page);
    await runRouteBudget(page, 'docuquest.frontpage', ENV.sitePath);
  });

  test(`[04] Document detail loads within budget (p95 of ${ITERATIONS})`, async ({
    page,
    dashboardPage,
  }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 2));
    await installLcpObserver(page);

    // Resolve one real document URL by navigating via UI once,
    // then reuse that URL for every iteration.
    await dashboardPage.goto();
    await waitForAngular(page, 15_000);
    await page.waitForLoadState('networkidle').catch(() => {});

    const table = await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available on dashboard — cannot measure detail load');

    const id = await dashboardPage
      .navigateToFirstDocumentInTable(dashboardPage.issuedDocumentsTable)
      .catch(() => '');
    test.skip(!id, 'Could not resolve a document id from the dashboard');

    const detailUrl = page.url();
    await runRouteBudget(page, 'docuquest.documentDetail', detailUrl);
  });
});

async function runRouteBudget(
  page: import('@playwright/test').Page,
  routeKey: RouteKey,
  url: string,
): Promise<void> {
  // Warm-up (not recorded)
  await measurePageLoad(page, url);

  const samples: PageTimings[] = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const timings = await measurePageLoad(page, url);
    recordTiming(routeKey, timings, { iteration: i });
    samples.push(timings);
  }

  logSummary(routeKey, samples);
  const violations = assertRouteBudgetPercentile(routeKey, samples, { soft: true });
  expect(violations, `${routeKey} p90 violations:\n${violations.join('\n')}`).toHaveLength(0);
}

function logSummary(label: string, samples: PageTimings[]): void {
  const keys: (keyof PageTimings)[] = ['ttfb', 'domContent', 'load', 'angularStable', 'lcp'];
  const parts = keys
    .map((k) => {
      const vs = samples.map((s) => s[k]).filter((v): v is number => v !== null && v !== undefined);
      if (vs.length === 0) return `${k}=n/a`;
      return `${k} p50=${percentile(vs, 0.5)} p95=${percentile(vs, 0.95)}`;
    })
    .join('  ');
  console.log(`[perf] ${label}  ${parts}`);
}
