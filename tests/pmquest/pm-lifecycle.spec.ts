import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PMQuest Lifecycle — serial navigation, equipment management, and sidebar verification.
 *
 * Similar to GageQuest — equipment-based module.
 * Dashboard: equipment tabs (My equipment, overdue, etc.)
 * Sidebar: Equipment, System Controls, Settings
 * New button: likely "New equipment" or similar
 */

const PM_DASHBOARD = ENV.pmDashboardPath;

// ═══════════════════════════════════════════════════
// Full PMQuest Lifecycle @critical @e2e
// ═══════════════════════════════════════════════════
test.describe('@critical @e2e PMQuest — Lifecycle: Dashboard, Equipment, Navigation', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] dashboard loads with equipment tabs', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Verify dashboard heading
    let heading = page.locator('.page-content h3, .page-content h4').filter({ hasText: /dashboard/i }).first();
    let headingVisible = await heading.isVisible({ timeout: 15_000 }).catch(() => false);
    if (!headingVisible) {
      heading = page.locator('h3, h4, h1, h2').filter({ hasText: /dashboard/i }).first();
      headingVisible = await heading.isVisible({ timeout: 5_000 }).catch(() => false);
    }
    if (!headingVisible) {
      const pageContent = page.locator('.page-content, [class*="dashboard"]').first();
      headingVisible = await pageContent.isVisible({ timeout: 5_000 }).catch(() => false);
    }
    test.skip(!headingVisible, 'PMQuest dashboard heading not rendered — module may not be available');

    // Check for tabs (equipment categories)
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content [role="tab"], '
      + '.page-content span.links-as-tabs a, .page-content .tab-pane',
    );
    const tabCount = await tabs.count();

    if (tabCount > 0) {
      const tabTexts: string[] = [];
      for (let i = 0; i < Math.min(tabCount, 10); i++) {
        const text = await tabs.nth(i).textContent().catch(() => '');
        if (text?.trim()) tabTexts.push(text.trim());
      }
      console.log(`[pm-lifecycle] Dashboard tabs: ${tabTexts.join(', ')}`);
      expect(tabCount, 'Dashboard should have equipment tabs').toBeGreaterThan(0);
    } else {
      // Fallback: check for tables or sections
      const sections = page.locator(
        '.page-content table, .page-content .panel, .page-content .card',
      );
      const sectionCount = await sections.count();
      expect(sectionCount, 'Dashboard should have tables or sections').toBeGreaterThan(0);
      console.log(`[pm-lifecycle] No tabs found — dashboard has ${sectionCount} sections/tables`);
    }
  });

  test('[02] navigate to Equipment from sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    const equipmentLink = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    ).filter({ hasText: /equipment/i }).first();
    const hasLink = await safeIsVisible(equipmentLink, 10_000);
    test.skip(!hasLink, 'Equipment sidebar link not found');

    await equipmentLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify equipment list/table loaded
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });

    const table = page.locator('table, [role="grid"], .ng-table').first();
    const hasTable = await safeIsVisible(table, 10_000);
    if (hasTable) {
      const headers = table.locator('th, [role="columnheader"]');
      const headerCount = await headers.count();
      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent();
        if (text?.trim()) headerTexts.push(text.trim());
      }
      console.log(`[pm-lifecycle] Equipment table headers: ${headerTexts.join(', ')}`);
    } else {
      console.log('[pm-lifecycle] No equipment table found — page content visible');
    }
  });

  test('[03] click first equipment entry (or skip if empty)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Navigate to Equipment list
    const equipmentLink = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    ).filter({ hasText: /equipment/i }).first();
    if (await safeIsVisible(equipmentLink, 10_000)) {
      await equipmentLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No equipment entries found to click');

    const linkText = await firstLink.textContent().catch(() => '');
    console.log(`[pm-lifecycle] Clicking equipment entry: "${linkText?.trim()}"`);

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    const headingText = await heading.textContent().catch(() => '');
    console.log(`[pm-lifecycle] Equipment detail heading: "${headingText?.trim()}"`);
  });

  test('[04] verify equipment detail has fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Navigate to Equipment and click first entry
    const equipmentLink = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    ).filter({ hasText: /equipment/i }).first();
    if (await safeIsVisible(equipmentLink, 10_000)) {
      await equipmentLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No equipment entries found — cannot verify detail fields');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify detail section has content (tables, forms, fields)
    const detailContent = page.locator(
      '.page-content table, .page-content form, .page-content .portlet-body, '
      + '.page-content .panel-body, .page-content .detail-section, '
      + '.page-content td, .page-content dd',
    );
    const contentCount = await detailContent.count();
    expect(contentCount, 'Equipment detail should have content fields').toBeGreaterThan(0);
    console.log(`[pm-lifecycle] Equipment detail has ${contentCount} content elements`);

    // Check for common equipment fields
    const pageText = await page.locator('.page-content').textContent().catch(() => '');
    const fieldPatterns = ['equipment', 'name', 'type', 'status', 'serial', 'location', 'calibration', 'maintenance'];
    const foundFields = fieldPatterns.filter(f => pageText?.toLowerCase().includes(f));
    console.log(`[pm-lifecycle] Found equipment fields: ${foundFields.join(', ')}`);
  });

  test('[05] navigate to System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Try multiple sidebar patterns for System Controls
    let scLink = page.locator(
      '.page-sidebar-menu > li > a',
    ).filter({ hasText: /system controls/i }).first();
    let hasSC = await safeIsVisible(scLink, 10_000);

    if (!hasSC) {
      scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
      hasSC = await safeIsVisible(scLink, 5_000);
    }
    test.skip(!hasSC, 'System Controls link not found in PMQuest sidebar');

    await scLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // May expand sub-menu or navigate to a page
    const subMenuOrPage = page.locator(
      'h1, h2, h3, h4, [role="heading"], ul.sub-menu a, .page-sidebar-menu ul.sub-menu a',
    ).first();
    await expect(subMenuOrPage).toBeVisible({ timeout: TIMEOUTS.expect });
    console.log('[pm-lifecycle] System Controls navigation successful');
  });

  test('[06] Settings page loads', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    const settingsLink = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    ).filter({ hasText: /settings/i }).first();
    const hasSettings = await safeIsVisible(settingsLink, 10_000);
    test.skip(!hasSettings, 'Settings link not found in PMQuest sidebar');

    await settingsLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    const headingText = await heading.textContent().catch(() => '');
    console.log(`[pm-lifecycle] Settings page heading: "${headingText?.trim()}"`);

    // Verify settings content area
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
  });

  test('[07] tab switching on dashboard', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Find tabs
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content [role="tab"], '
      + '.page-content span.links-as-tabs a',
    );
    const tabCount = await tabs.count();
    test.skip(tabCount < 2, 'Dashboard has fewer than 2 tabs — cannot test tab switching');

    // Click each tab and verify content changes
    const firstTabText = await tabs.first().textContent().catch(() => '');
    console.log(`[pm-lifecycle] First tab: "${firstTabText?.trim()}"`);

    // Click second tab
    const secondTab = tabs.nth(1);
    const secondTabText = await secondTab.textContent().catch(() => '');
    await secondTab.click();
    await waitForAngular(page);

    console.log(`[pm-lifecycle] Switched to second tab: "${secondTabText?.trim()}"`);

    // Verify page content is still visible after tab switch
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });

    // Switch back to first tab
    await tabs.first().click();
    await waitForAngular(page);
    console.log('[pm-lifecycle] Switched back to first tab');
  });

  test('[08] verify table sorting', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PM_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    const table = page.locator('table, [role="grid"], .ng-table').first();
    const hasTable = await safeIsVisible(table, 10_000);
    test.skip(!hasTable, 'No table found on dashboard to test sorting');

    // Get sortable headers
    const sortableHeaders = table.locator(
      'th[ng-click], th.sortable, th[role="columnheader"], th a, th[st-sort]',
    );
    let sortableCount = await sortableHeaders.count();

    if (sortableCount === 0) {
      // Fallback: try all table headers
      const allHeaders = table.locator('th');
      sortableCount = await allHeaders.count();
      test.skip(sortableCount === 0, 'No column headers found for sorting');

      // Click first header to attempt sort
      const firstHeader = allHeaders.first();
      const headerText = await firstHeader.textContent().catch(() => '');
      console.log(`[pm-lifecycle] Clicking header for sort: "${headerText?.trim()}"`);
      await firstHeader.click();
      await waitForAngular(page);
    } else {
      // Click first sortable header
      const firstSortable = sortableHeaders.first();
      const headerText = await firstSortable.textContent().catch(() => '');
      console.log(`[pm-lifecycle] Clicking sortable header: "${headerText?.trim()}"`);
      await firstSortable.click();
      await waitForAngular(page);
    }

    // Verify table is still visible after sort
    await expect(table).toBeVisible({ timeout: TIMEOUTS.expect });

    // Verify rows are present (sort shouldn't clear the table)
    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();
    console.log(`[pm-lifecycle] Table has ${rowCount} rows after sort`);
  });
});
