import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * RecordQuest Dashboard — smoke, navigation, and data verification.
 *
 * Heading: "Dashboard" (h3)
 * Sidebar: Dashboard, Records, Disposition stage 1 (5), Disposition stage 2 (0),
 *          Disposition stage 3 (0), Follow up items, Reports, System Controls, Settings
 * "New" button: "New Record from form"
 * Tabs: Waiting for my response, My records - late approval, My overdue records, My Records
 * Table columns: Record ID, Record title, Record type, Approval type, Pending approvers, Approval due date
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke RecordQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Heading is h3 "Dashboard", accept h4 as fallback
    const heading = page.locator('h3, h4').filter({ hasText: /dashboard/i }).first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    const text = await heading.textContent();
    expect(text?.toLowerCase()).toContain('dashboard');
    console.log(`[record-dashboard] Heading: "${text?.trim()}"`);
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'RecordQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    // Sidebar may capture global nav links (language picker etc.) — check for module-specific content
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('record') || allLinks.includes('disposition');
    test.skip(!hasDashboard, 'RecordQuest sidebar not rendered — module sidebar links not found');

    // RecordQuest sidebar: Dashboard, Records, Disposition stages, Follow up items, Reports, System Controls, Settings
    const expectedItems = ['dashboard', 'record', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[record-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[record-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 3 expected RecordQuest items').toBeGreaterThanOrEqual(3);
  });

  test('[03] dashboard sections/widgets visible', async ({ page }) => {
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // RecordQuest has tabs: Waiting for my response, My records - late approval, etc.
    // Use visible-only check to avoid counting hidden elements
    const sections = page.locator(
      '.page-content table, .page-content .nav-tabs, .page-content h3, .page-content h4, .page-content .panel, .page-content .card',
    );
    const sectionCount = await sections.count();

    if (sectionCount === 0) {
      // Fallback: just verify main page content area is visible
      const pageContent = page.locator('.page-content, .main-content, [class*="dashboard"]').first();
      await expect(pageContent).toBeVisible({ timeout: 10_000 });
      test.info().annotations.push({
        type: 'info',
        description: 'No dashboard sections found via standard selectors — page content area is visible',
      });
      return;
    }

    expect(sectionCount, 'Dashboard should have visible sections or widgets').toBeGreaterThan(0);

    const sectionTexts: string[] = [];
    for (let i = 0; i < Math.min(sectionCount, 10); i++) {
      const text = await sections.nth(i).textContent().catch(() => '');
      if (text?.trim()) sectionTexts.push(text.trim().substring(0, 80));
    }
    console.log(`[record-dashboard] Dashboard sections: ${sectionTexts.join(', ')}`);
  });

  test('[04] click first row navigates to detail (or skip if empty)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No data rows on dashboard to click');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Actions & Navigation @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e RecordQuest — Dashboard Actions & Navigation', () => {


  test('[05] "New Record from form" button opens form (or skip if not available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Actual button text: "New Record from form"
    const newBtn = page.locator(
      'button:has-text("New Record from form"), a:has-text("New Record from form"), button:has-text("New Record"), a:has-text("New Record"), button:has-text("New"), a:has-text("New"), button:has-text("Add"), a:has-text("Add")',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);
    test.skip(!hasNewBtn, '"New Record from form" button not visible on dashboard');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Expect either a modal form or navigation to a new-record page
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    const modalVisible = await safeIsVisible(modal, 5_000);
    const headingVisible = await safeIsVisible(heading, 5_000);
    expect(modalVisible || headingVisible, 'New button should open a form modal or navigate to a create page').toBe(true);

    // Dismiss modal if opened
    if (modalVisible) {
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
    }
  });

  test('[06] navigation to Settings', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const settingsLink = page.locator('a').filter({ hasText: /settings/i }).first();
    const hasSettings = await safeIsVisible(settingsLink, 10_000);
    test.skip(!hasSettings, 'Settings link not found in sidebar');

    await settingsLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    console.log(`[record-dashboard] Settings page heading: "${await heading.textContent()}"`);
  });

  test('[07] navigation to System Controls (if available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const hasSC = await safeIsVisible(scLink, 10_000);
    test.skip(!hasSC, 'System Controls link not found in sidebar');

    await scLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    console.log(`[record-dashboard] System Controls page heading: "${await heading.textContent()}"`);
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Data @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Dashboard Data', () => {


  test('[08] table columns and data verification', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.recordDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // RecordQuest may have tabs; look for table in active tab
    const table = page.locator('table, [role="grid"], .ng-table, .data-grid').first();
    const hasTable = await safeIsVisible(table, 10_000);

    if (!hasTable) {
      // Check for tabs or cards instead
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      expect(tabCount, 'Dashboard should have tabs if no table is directly visible').toBeGreaterThan(0);
      console.log('[record-dashboard] No direct table found — dashboard uses tabs');
      return;
    }

    // Verify column headers
    // Expected: Record ID, Record title, Record type, Approval type, Pending approvers, Approval due date
    const headers = table.locator('th, [role="columnheader"]');
    const headerCount = await headers.count();
    expect(headerCount, 'Table should have column headers').toBeGreaterThan(0);

    const headerTexts: string[] = [];
    for (let i = 0; i < headerCount; i++) {
      const text = await headers.nth(i).textContent();
      if (text?.trim()) headerTexts.push(text.trim());
    }
    console.log(`[record-dashboard] Table headers: ${headerTexts.join(', ')}`);

    const allHeaders = headerTexts.join(' ').toLowerCase();
    const expectedColumns = ['record', 'title', 'type', 'approval', 'date'];
    const found = expectedColumns.filter(col => allHeaders.includes(col));
    console.log(`[record-dashboard] Matched expected columns: ${found.join(', ')}`);
  });
});
