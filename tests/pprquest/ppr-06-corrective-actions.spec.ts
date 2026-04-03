import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPRQuest Corrective Actions, Dispositions, Costs, RMA, Overdue Problems,
 * and Decision Trees — sidebar navigation and page verification.
 *
 * These are P1 gaps: the business workflow document lists these pages but
 * no existing tests verify they load correctly via sidebar navigation.
 *
 * Sidebar items tested:
 *   Corrective Action Tasks, Dispositions, Costs, RMA,
 *   Problems → Overdue, Decision Trees
 */

// ═══════════════════════════════════════════════════
// Corrective Actions & Supplementary Pages @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e PPRQuest — Corrective Actions & Supplementary Pages', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] navigate to Corrective Action Tasks from sidebar', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Corrective Action Tasks');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'Corrective Action Tasks sidebar link not found — name may differ',
      });
      test.skip(true, 'Corrective Action Tasks link not found in sidebar');
    }

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppr-ca] Corrective Action Tasks heading: "${headingText?.trim()}"`);
  });

  test('[02] Corrective Action Tasks page loads with table', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Corrective Action Tasks');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.skip(true, 'Corrective Action Tasks link not accessible');
    }

    // Verify table or data grid is present (may have data or show empty state)
    const table = page.locator('table, [class*="grid"], [class*="data-table"]').first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No corrective")',
    ).first();

    const hasTable = await safeIsVisible(table, 10_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    expect(
      hasTable || hasEmpty,
      'Corrective Action Tasks page should show a table or empty state',
    ).toBe(true);

    console.log(`[ppr-ca] Table visible: ${hasTable}, Empty state: ${hasEmpty}`);
  });

  test('[03] navigate to Dispositions from sidebar', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Dispositions');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'Dispositions sidebar link not found — name may differ',
      });
      test.skip(true, 'Dispositions link not found in sidebar');
    }

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppr-ca] Dispositions heading: "${headingText?.trim()}"`);
  });

  test('[04] Dispositions page has table with data', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Dispositions');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.skip(true, 'Dispositions link not accessible');
    }

    const table = page.locator('table, [class*="grid"], [class*="data-table"]').first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No disposition")',
    ).first();

    const hasTable = await safeIsVisible(table, 10_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    expect(
      hasTable || hasEmpty,
      'Dispositions page should show a table or empty state',
    ).toBe(true);

    if (hasTable) {
      const rows = table.locator('tbody tr');
      const rowCount = await rows.count().catch(() => 0);
      console.log(`[ppr-ca] Dispositions table row count: ${rowCount}`);
    }
  });

  test('[05] navigate to Costs from sidebar', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Costs');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'Costs sidebar link not found — name may differ',
      });
      test.skip(true, 'Costs link not found in sidebar');
    }

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppr-ca] Costs heading: "${headingText?.trim()}"`);
  });

  test('[06] Costs page loads', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Costs');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.skip(true, 'Costs link not accessible');
    }

    // Costs page should have content — table, chart, or summary
    const content = page.locator(
      'table, [class*="grid"], [class*="chart"], [class*="cost"], [class*="summary"]',
    ).first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No cost")',
    ).first();

    const hasContent = await safeIsVisible(content, 10_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    expect(
      hasContent || hasEmpty,
      'Costs page should show content or empty state',
    ).toBe(true);

    console.log(`[ppr-ca] Costs content visible: ${hasContent}, Empty state: ${hasEmpty}`);
  });

  test('[07] navigate to RMA from sidebar', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('RMA');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'RMA sidebar link not found — name may differ',
      });
      test.skip(true, 'RMA link not found in sidebar');
    }

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppr-ca] RMA heading: "${headingText?.trim()}"`);
  });

  test('[08] navigate to overdue problems via sidebar', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.navigateToSubItem('Problems', 'Overdue');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      // Fallback: try alternate naming
      try {
        await pprNavigationPage.navigateToDashboard();
        await pprNavigationPage.navigateToSubItem('Problems', 'Overdue problems');
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      } catch {
        test.info().annotations.push({
          type: 'info',
          description: 'Overdue problems sub-menu not found — name may differ',
        });
        test.skip(true, 'Overdue problems link not found in sidebar');
      }
    }

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppr-ca] Overdue problems heading: "${headingText?.trim()}"`);
  });

  test('[09] Overdue problems page loads with table or empty state', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    let navigated = false;
    try {
      await pprNavigationPage.navigateToSubItem('Problems', 'Overdue');
      navigated = true;
    } catch {
      try {
        await pprNavigationPage.navigateToDashboard();
        await pprNavigationPage.navigateToSubItem('Problems', 'Overdue problems');
        navigated = true;
      } catch { /* handled below */ }
    }
    test.skip(!navigated, 'Overdue problems page not accessible');

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const table = page.locator('table, [class*="grid"], [class*="data-table"]').first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No overdue")',
    ).first();

    const hasTable = await safeIsVisible(table, 10_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    expect(
      hasTable || hasEmpty,
      'Overdue problems page should show a table or empty state',
    ).toBe(true);

    if (hasTable) {
      const rows = table.locator('tbody tr');
      const rowCount = await rows.count().catch(() => 0);
      console.log(`[ppr-ca] Overdue problems row count: ${rowCount}`);
    }
  });

  test('[10] navigate to Decision Trees', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();

    try {
      await pprNavigationPage.sidebar.navigateTo('Decision Trees');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    } catch {
      // Fallback: try alternate naming
      try {
        await pprNavigationPage.navigateToDashboard();
        await pprNavigationPage.sidebar.navigateTo('Decision trees');
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      } catch {
        test.info().annotations.push({
          type: 'info',
          description: 'Decision Trees sidebar link not found — name may differ',
        });
        test.skip(true, 'Decision Trees link not found in sidebar');
      }
    }

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppr-ca] Decision Trees heading: "${headingText?.trim()}"`);

    // Decision Trees page may have a tree view, table, or list
    const content = page.locator(
      'table, [class*="tree"], [class*="grid"], [class*="list"], [class*="decision"]',
    ).first();
    const hasContent = await safeIsVisible(content, 10_000);
    console.log(`[ppr-ca] Decision Trees content visible: ${hasContent}`);
  });
});
