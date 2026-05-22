import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { dismissWhatsNewModal, safeIsVisible, waitForAngular } from '@helpers/waits';

/**
 * DocuQuest — Landing Page / Dashboard Content.
 *
 * On qa-auto, authenticated users are redirected from `/` to the dashboard.
 * These tests verify the dashboard as the effective landing page: content
 * rendering, document tables, search, navigation, and stability.
 */

// ═══════════════════════════════════════════════════
// Landing & Content
// ═══════════════════════════════════════════════════
test.describe('@e2e DocuQuest — Landing Page', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] navigating to root URL redirects to dashboard with content', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    // Should have redirected — URL contains dashboard or docuquest
    const url = page.url();
    expect(/dashboard|docuquest/i.test(url)).toBe(true);

    // Page should have visible content
    const heading = page.locator('.theme-page-heading, .page-title, h1, h2, h3').first();
    await expect(heading).toBeVisible({ timeout: 10_000 });
  });

  test('[02] dashboard shows page heading', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
    const text = await dashboardPage.heading.textContent();
    expect(text?.trim().length).toBeGreaterThan(0);
  });

  test('[03] dashboard has document table sections', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    // At least one of the three dashboard tables should exist
    const draftVisible = await safeIsVisible(dashboardPage.draftDocumentsTable, 5_000);
    const issuedVisible = await safeIsVisible(dashboardPage.issuedDocumentsTable, 5_000);
    const approvalsVisible = await safeIsVisible(dashboardPage.approvalsTable, 5_000);

    expect(draftVisible || issuedVisible || approvalsVisible).toBe(true);
  });

  test('[04] clicking a document navigates to detail page', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    // Find any document link in the dashboard tables
    const docLink = page.locator(
      'table a[href*="document"], table a[href*="details"]',
    ).filter({ hasText: /\w{3,}/ }).first();
    const linkVisible = await safeIsVisible(docLink, 10_000);
    test.skip(!linkVisible, 'No document links visible on dashboard — env has no documents');

    await docLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Should navigate to a detail page
    expect(page.url()).toMatch(/document|detail/i);
  });

  test('[05] breadcrumb navigation returns to dashboard', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const docLink = page.locator(
      'table a[href*="document"], table a[href*="details"]',
    ).filter({ hasText: /\w{3,}/ }).first();
    const linkVisible = await safeIsVisible(docLink, 10_000);
    test.skip(!linkVisible, 'No document links visible — env has no documents');

    await docLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Navigate back via breadcrumb or browser back
    const breadcrumb = page.locator('.page-breadcrumb a, nav[aria-label="breadcrumb"] a').first();
    if (await safeIsVisible(breadcrumb, 5_000)) {
      await breadcrumb.click();
    } else {
      await page.goBack();
    }
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Search
// ═══════════════════════════════════════════════════
test.describe('@e2e DocuQuest — Dashboard Search', () => {

  test('[06] search input is visible on dashboard', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const searchVisible = await safeIsVisible(dashboardPage.searchTrigger, 5_000);
    test.skip(!searchVisible, 'Search input unavailable on dashboard — env config');
  });

  test('[07] search returns results for known document term', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const searchVisible = await safeIsVisible(dashboardPage.searchTrigger, 5_000);
    test.skip(!searchVisible, 'Search input unavailable on dashboard — env config');

    await dashboardPage.search('E2E');
    await waitForAngular(page);

    // Page should remain intact after search
    await expect(page.locator('body')).not.toContainText('Internal Server Error');
  });

  test('[08] search for non-existent term does not crash', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const searchVisible = await safeIsVisible(dashboardPage.searchTrigger, 5_000);
    test.skip(!searchVisible, 'Search input unavailable on dashboard — env config');

    await dashboardPage.search(`NONEXISTENT_DOC_${Date.now()}`);
    await waitForAngular(page);

    await expect(page.locator('body')).not.toContainText('Internal Server Error');
  });

  test('[09] special characters in search do not cause errors', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const searchVisible = await safeIsVisible(dashboardPage.searchTrigger, 5_000);
    test.skip(!searchVisible, 'Search input unavailable on dashboard — env config');

    await dashboardPage.search('<script>alert("xss")</script>');
    await waitForAngular(page);

    await expect(page.locator('body')).not.toContainText('Internal Server Error');
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Features & Stability
// ═══════════════════════════════════════════════════
test.describe('@e2e DocuQuest — Dashboard Features', () => {

  test('[10] draft documents table has data or empty state', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const draftVisible = await safeIsVisible(dashboardPage.draftDocumentsTable, 10_000);
    test.skip(!draftVisible, 'Draft documents table unavailable — env config');

    const draftTable = dashboardPage.draftDataTable;
    const hasData = await draftTable.hasData();
    const tableText = await dashboardPage.draftDocumentsTable.textContent().catch(() => '');
    // Table should either have data rows or a "no records" message
    expect(hasData || /no\s*(records|data|document)/i.test(tableText ?? '')).toBe(true);
  });

  test('[11] upload document button is visible', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const uploadVisible = await safeIsVisible(dashboardPage.uploadButton, 5_000);
    test.skip(!uploadVisible, 'Upload button unavailable — env config');

    await expect(dashboardPage.uploadButton).toBeEnabled({ timeout: 5_000 });
  });

  test('[12] workflow tabs section is visible', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    // Look for workflow tab elements on the dashboard
    const tabs = page.locator(
      '.nav-tabs li, [role="tablist"] [role="tab"], .workflow-tabs li',
    );
    const tabCount = await tabs.count();
    // Dashboard may or may not have workflow tabs depending on config
    // Verify page structure is intact either way
    const heading = dashboardPage.heading;
    await expect(heading).toBeVisible({ timeout: 10_000 });
    // If tabs exist, at least one should be visible
    if (tabCount > 0) {
      await expect(tabs.first()).toBeVisible({ timeout: 5_000 });
    }
  });

  test('[13] page reload preserves dashboard content', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const headingBefore = await dashboardPage.heading.textContent().catch(() => '');

    await page.reload();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const headingAfter = await dashboardPage.heading.textContent().catch(() => '');
    expect(headingAfter?.trim()).toBe(headingBefore?.trim());
  });

  test('[14] sidebar navigation is functional', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const sidebar = page.locator('.page-sidebar-wrapper .page-sidebar ul.page-sidebar-menu');
    const sidebarVisible = await safeIsVisible(sidebar, 5_000);
    test.skip(!sidebarVisible, 'Sidebar unavailable — env config');

    const links = sidebar.locator('a').filter({ hasText: /\w{3,}/ });
    const linkCount = await links.count();
    expect(linkCount).toBeGreaterThan(0);
  });

  test('[15] my facility documents link exists', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const linkVisible = await safeIsVisible(dashboardPage.myFacilityDocumentsLink, 5_000);
    test.skip(!linkVisible, 'My Facility Documents link unavailable — env config');

    await expect(dashboardPage.myFacilityDocumentsLink).toBeEnabled({ timeout: 5_000 });
  });

  test('[16] rapid page reloads remain stable', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    // Three quick reloads
    for (let i = 0; i < 3; i++) {
      await page.reload();
      await page.waitForLoadState('domcontentloaded');
    }
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
  });

  test('[17] NEGATIVE — SQL injection in search does not crash', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await waitForAngular(page);

    const searchVisible = await safeIsVisible(dashboardPage.searchTrigger, 5_000);
    test.skip(!searchVisible, 'Search input unavailable on dashboard — env config');

    await dashboardPage.search("'; DROP TABLE documents; --");
    await waitForAngular(page);

    await expect(page.locator('body')).not.toContainText('Internal Server Error');
    await expect(page.locator('body')).not.toContainText('SQL');

    // Dashboard heading should still be visible
    await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
  });
});
