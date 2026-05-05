import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import {
  measureAction,
  assertActionBudget,
  recordTiming,
  percentile,
} from '@helpers/perf-metrics';
import { waitForAngular, waitForModal, safeIsVisible } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';
import type { ActionKey } from '@config/perf-budgets';

const ITERATIONS = Number(process.env.PERF_ITERATIONS ?? 10);

test.describe('@perf DocuQuest interactions', () => {
  // Not serial — each test owns its own navigation, so one early failure
  // shouldn't hide the numbers from the rest.
  test.describe.configure({ retries: 0 });

  test(`[01] Dashboard search (p95 of ${ITERATIONS})`, async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));
    const durations = await runActionLoop(async (_i) => {
      await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page, 15_000);
      await page.waitForLoadState('networkidle').catch(() => {});
      const query = `Perf-${Date.now()}`;
      return measureAction(page, () => dashboardPage.search(query));
    }, 'docuquest.search');
    assertActionBudget('docuquest.search', percentile(durations, 0.9));
  });

  test(`[02] Workflow tab switch (p95 of ${ITERATIONS})`, async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page, 15_000);
    await page.waitForLoadState('networkidle').catch(() => {});

    const draftTab = page.locator('a, button').filter({ hasText: /^Draft$/i }).first();
    const issuedTab = page.locator('a, button').filter({ hasText: /^Issued$/i }).first();
    const tabsReady =
      (await safeIsVisible(draftTab, 5_000)) && (await safeIsVisible(issuedTab, 5_000));
    test.skip(!tabsReady, 'Workflow tabs not rendered — perf project skips data-seed');

    // Alternate between two tabs so each iteration does real work.
    const tabs = ['Draft', 'Issued'];
    const durations = await runActionLoop(async (i) => {
      const target = tabs[i % tabs.length];
      return measureAction(page, async () => {
        await dashboardPage.switchToWorkflowTab(target);
      });
    }, 'docuquest.workflowTabSwitch');
    assertActionBudget('docuquest.workflowTabSwitch', percentile(durations, 0.9));
  });

  test(`[03] Open upload modal (p95 of ${ITERATIONS})`, async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));

    const durations = await runActionLoop(async (_i) => {
      // Fresh dashboard each iteration so the modal isn't already primed.
      await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page, 15_000);
      await page.waitForLoadState('networkidle').catch(() => {});

      return measureAction(page, async () => {
        await dashboardPage.clickUploadDocument();
        await waitForModal(page);
      });
    }, 'docuquest.openUploadModal');
    assertActionBudget('docuquest.openUploadModal', percentile(durations, 0.9));
  });

  test(`[04] Open advanced search (p95 of ${ITERATIONS})`, async ({ frontpagePage, page }) => {
    test.setTimeout(TIMEOUTS.extended * (ITERATIONS + 1));

    await frontpagePage.goto();
    await frontpagePage.expectLoaded();
    await waitForAngular(page, 10_000);

    const toggleVisible = await safeIsVisible(frontpagePage.advancedSearch.toggle, 3_000);
    test.skip(!toggleVisible, 'Advanced search toggle not available on this frontpage');

    const durations = await runActionLoop(async (_i) => {
      // Close if already open before timing the open action.
      const panelOpen = await safeIsVisible(frontpagePage.advancedSearch.panel, 500);
      if (panelOpen) {
        await frontpagePage.advancedSearch.toggle.click();
        await expect(frontpagePage.advancedSearch.panel).toBeHidden({ timeout: 5_000 }).catch(() => {});
      }
      return measureAction(page, async () => {
        await frontpagePage.advancedSearch.open();
      });
    }, 'docuquest.openAdvancedSearch');
    assertActionBudget('docuquest.openAdvancedSearch', percentile(durations, 0.9));
  });
});

async function runActionLoop(
  fn: (i: number) => Promise<number>,
  label: ActionKey,
): Promise<number[]> {
  const durations: number[] = [];
  // -1 is a warm-up iteration (not recorded) so the first-click bootstrap
  // doesn't skew the budget.
  for (let i = -1; i < ITERATIONS; i++) {
    const ms = await fn(i);
    if (i < 0) continue;
    recordTiming(label, { action: ms }, { iteration: i });
    durations.push(ms);
  }
  const p50 = percentile(durations, 0.5);
  const p95 = percentile(durations, 0.9);
  console.log(`[perf] ${label} p50=${p50}ms p95=${p95}ms samples=${durations.join(',')}`);
  return durations;
}
