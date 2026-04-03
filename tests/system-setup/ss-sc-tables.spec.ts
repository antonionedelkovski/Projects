import { test, expect } from '@fixtures/index';
import { waitForAngular } from '@helpers/waits';
import { SEL } from '@helpers/selectors';

// ═══════════════════════════════════════════════════
// SC Tables (from ss-system-controls-tables.spec.ts)
// ═══════════════════════════════════════════════════

/**
 * System Setup — System Controls table rendering and data presence E2E.
 * One representative test per sidebar section group verifies:
 *   - Page loads with a title
 *   - Data table renders
 *   - Table has column headers
 */
test.describe('@e2e System Setup — System Controls Tables', () => {
  // Representative: direct 2-level sidebar link
  test('[01] Engineering change numbers — page loads with table', async ({
    ssNavigationPage,
    page,
  }) => {
    await ssNavigationPage.navigateToDashboard();
    await ssNavigationPage.navigateToSubItem('System Controls', 'Engineering change numbers');
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify page title
    const title = page.locator('h3.page-title');
    await expect(title).toBeVisible({ timeout: 15_000 });
    const titleText = await title.textContent();
    expect(titleText?.toLowerCase()).toMatch(/change|number|engineering/);

    // Verify data table is present
    const table = page.locator(SEL.ssDataTable).first();
    await expect(table, 'Engineering change numbers page should have a data table').toBeVisible({ timeout: 10_000 });

    // Verify table has column headers
    const headers = table.locator('thead th');
    const headerCount = await headers.count();
    expect(headerCount, 'Engineering change numbers table should have column headers').toBeGreaterThan(0);
  });

  // Representative: 3-level sidebar item
  test('[02] Customers (3-level) — page loads with table', async ({
    ssNavigationPage,
    page,
  }) => {
    await ssNavigationPage.navigateToDashboard();
    await ssNavigationPage.navigateToSubSubItem('System Controls', 'Customers', 'Customers');
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const title = page.locator('h3.page-title');
    await expect(title).toBeVisible({ timeout: 15_000 });
    const titleText = await title.textContent();
    expect(titleText?.toLowerCase()).toMatch(/customer/);

    const table = page.locator(SEL.ssDataTable).first();
    await expect(table, 'Customers page should have a data table').toBeVisible({ timeout: 10_000 });

    const headers = table.locator('thead th');
    const headerCount = await headers.count();
    expect(headerCount, 'Customers table should have column headers').toBeGreaterThan(0);
  });

  // Representative: Facility System Controls
  test('[03] Facility — Business split — page loads', async ({
    ssNavigationPage,
    page,
  }) => {
    await ssNavigationPage.navigateToDashboard();
    await ssNavigationPage.navigateToSubItem('Facility System Controls', 'Business split');
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const title = page.locator('h3.page-title, h1').first();
    await expect(title).toBeVisible({ timeout: 15_000 });
    const titleText = await title.textContent();
    expect(titleText?.toLowerCase()).toMatch(/business|split/);
  });

  // Representative: Settings pages
  test('[04] Settings — Modules Sequencing — page loads', async ({
    ssNavigationPage,
    page,
  }) => {
    await ssNavigationPage.navigateToDashboard();
    await ssNavigationPage.navigateToSubItem('Settings', 'Modules Sequencing');
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const title = page.locator('h3.page-title, h1').first();
    await expect(title).toBeVisible({ timeout: 15_000 });
    const titleText = await title.textContent();
    expect(titleText?.toLowerCase()).toMatch(/module|sequenc/);
  });
});
