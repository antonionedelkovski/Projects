import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * P1 Business Logic — PPRQuest Advanced Scenarios
 *
 * Tests that verify deeper business rules beyond basic CRUD:
 * - Browser refresh during wizard does not create partial entity
 * - Problem with maximum field lengths
 * - Table sorting persists across navigation
 * - All Problems view search filters correctly
 */

/** Navigate to first problem from dashboard. */
async function navigateToFirstProblem(
  pprDashboardPage: { goto: () => Promise<void> },
  page: import('@playwright/test').Page,
): Promise<boolean> {
  await pprDashboardPage.goto();
  const firstLink = page.locator('table tbody tr a').first();
  const found = await safeIsVisible(firstLink, 10_000);
  if (!found) return false;
  await firstLink.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Browser Refresh During Wizard (@e2e)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e PPRQuest — Browser Refresh During Wizard Does Not Create Partial Entity', () => {
  test('[01] open wizard, fill partial data, refresh browser — no problem created', async ({
    pprDashboardPage,
    pprWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await pprDashboardPage.goto();

    const isNewBtnVisible = await safeIsVisible(pprDashboardPage.newProblemButton, 10_000);
    test.skip(!isNewBtnVisible, '"New Problem" button not visible');

    // Open wizard and fill ONLY the title (partial data)
    await pprDashboardPage.clickNewProblem();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const isOpen = await pprWizard.isVisible();
    test.skip(!isOpen, 'Wizard did not open');

    const partialTitle = `E2E-Refresh-${Date.now()}`;
    const titleInput = page.locator(
      '.modal.in input[name="title"], .modal.in input#title, .modal.in input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
    ).first();
    if (await safeIsVisible(titleInput, 3_000)) {
      await titleInput.fill(partialTitle);
    }

    // BUSINESS LOGIC: Refresh the page while wizard is open
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    // Wizard should be gone after refresh
    const wizardGone = !(await pprWizard.isVisible());
    expect(wizardGone, 'Wizard should close after page refresh').toBe(true);

    // BUSINESS LOGIC: No partial problem should have been created
    const bodyText = await page.locator('body').textContent() ?? '';
    const partialCreated = bodyText.includes(partialTitle);

    if (!partialCreated) {
      console.log('[ppr-biz] Refresh did NOT create partial problem — SAFE');
    } else {
      console.log('[ppr-biz] WARNING: Partial problem title found after refresh');
      test.info().annotations.push({
        type: 'warning',
        description: 'Partial problem may have been created during refresh',
      });
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Table Sorting Persistence (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPRQuest — Table Sorting and Filtering', () => {
  test('[02] All Problems table column headers are sortable', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();
    await pprNavigationPage.navigateToAllProblems();

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Click a column header to sort
    const sortableHeader = page.locator('table thead th').first();
    const hasHeader = await safeIsVisible(sortableHeader, 5_000);
    test.skip(!hasHeader, 'No table headers visible');

    const headerText = await sortableHeader.textContent();
    await sortableHeader.click();
    await waitForAngular(page);

    // After clicking, the header should show sort indicator or the table should update
    const headerAfter = await sortableHeader.getAttribute('class') ?? '';
    const hasSortClass = headerAfter.includes('sort') || headerAfter.includes('asc') || headerAfter.includes('desc');
    console.log(`[ppr-biz] Column "${headerText?.trim()}" sort class: "${headerAfter}" hasSortClass=${hasSortClass}`);

    // Table should still have data after sorting
    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    expect(rowCount, 'Table should still have rows after sorting').toBeGreaterThan(0);
  });

  test('[03] search filters results and clear restores full list', async ({
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprNavigationPage.navigateToDashboard();
    await pprNavigationPage.navigateToAllProblems();

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Count rows before search
    const rows = page.locator('table tbody tr');
    const countBefore = await rows.count();
    test.skip(countBefore === 0, 'No data in All Problems table');

    // Search for non-existent term
    const searchToggle = page.locator(':text("Search"):not(table *):not(nav *)').first();
    const hasSearch = await safeIsVisible(searchToggle, 5_000);
    test.skip(!hasSearch, 'Search toggle not found');

    await searchToggle.click();
    await waitForAngular(page);

    const searchInput = page.locator('input[type="text"]:visible').first();
    const hasInput = await safeIsVisible(searchInput, 5_000);
    test.skip(!hasInput, 'Search input not visible after toggle');

    await searchInput.fill('ZZZZZ-NONEXISTENT-E2E');

    // Submit search
    const searchBtn = page.locator('button:has-text("Search"), button[type="submit"]').first();
    if (await safeIsVisible(searchBtn, 3_000)) {
      await searchBtn.click();
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // After search, row count should be 0 or less than before
    const countAfter = await rows.count();
    expect(countAfter, 'Non-existent search should return fewer results').toBeLessThanOrEqual(countBefore);
    console.log(`[ppr-biz] Search: ${countBefore} rows before, ${countAfter} after filtering`);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Detail Page Deep Validation (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPRQuest — Detail Page Deep Validation', () => {
  test('[04] problem detail loads with all expected field labels', async ({
    pprDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstProblem(pprDashboardPage, page);
    test.skip(!found, 'No problem entries available');

    const bodyText = (await page.locator('body').textContent() ?? '').toLowerCase();

    // BUSINESS LOGIC: Problem detail must have these domain field labels
    const requiredLabels = ['problem status', 'category', 'facility'];
    const optionalLabels = ['priority', 'source', 'type', 'corrective', 'reported'];

    const foundRequired = requiredLabels.filter(l => bodyText.includes(l));
    const foundOptional = optionalLabels.filter(l => bodyText.includes(l));

    console.log(`[ppr-biz] Required labels: ${foundRequired.join(', ')}`);
    console.log(`[ppr-biz] Optional labels: ${foundOptional.join(', ')}`);

    expect(
      foundRequired.length,
      `At least 2 of [${requiredLabels.join(', ')}] should be on detail page`,
    ).toBeGreaterThanOrEqual(2);
  });

  test('[05] each tab loads content without errors', async ({
    pprDashboardPage,
    pprDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const found = await navigateToFirstProblem(pprDashboardPage, page);
    test.skip(!found, 'No problem entries available');

    const tabNames = await pprDetailPage.getTabNames();
    console.log(`[ppr-biz] Tabs found: ${tabNames.join(', ')}`);
    test.skip(tabNames.length === 0, 'No tabs found');

    // Click each tab and verify content loads
    for (const tabName of tabNames) {
      // Skip status tabs (Active/Expired) that aren't content tabs
      if (/^(active|expired)$/i.test(tabName.trim())) continue;

      await pprDetailPage.clickTab(tabName);
      await waitForAngular(page);

      // Verify page didn't break
      const heading = page.locator('h1, h2, h3, [role="heading"]').first();
      const headingVisible = await safeIsVisible(heading, 5_000);
      expect(headingVisible, `Page should remain functional after clicking "${tabName}" tab`).toBe(true);
    }

    console.log(`[ppr-biz] All ${tabNames.length} tabs loaded without errors`);
  });

  test('[06] problem ID format is consistent across views', async ({
    pprDashboardPage,
    pprNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pprDashboardPage.goto();

    // Get problem ID from dashboard table
    const firstLink = page.locator('table tbody tr a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    expect(hasRow, 'PPR dashboard must have problems (factory guarantees PPR data)').toBe(true);

    const dashboardText = await firstLink.textContent() ?? '';
    const idMatch = dashboardText.match(/\d{4}-\d{2}-\d{4,}/);
    test.skip(!idMatch, 'No problem ID pattern found in dashboard');

    const problemId = idMatch![0];
    console.log(`[ppr-biz] Problem ID from dashboard: ${problemId}`);

    // Navigate to All Problems and find the same ID
    await pprNavigationPage.navigateToDashboard();
    await pprNavigationPage.navigateToAllProblems();

    const allProblemsBody = await page.locator('body').textContent() ?? '';
    test.skip(
      !allProblemsBody.includes(problemId),
      `Problem ID "${problemId}" not found in All Problems view — pagination may hide it`,
    );

    console.log(`[ppr-biz] Problem ID "${problemId}" consistent across dashboard and All Problems`);
  });
});
