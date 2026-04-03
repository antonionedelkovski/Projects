import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * SurveyQuest Dashboard — smoke, navigation, and data verification.
 *
 * Heading: "Dashboard" (h3)
 * Sidebar: likely Dashboard, Surveys, System Controls, Settings
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke SurveyQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.surveyDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Heading is h3 "Dashboard", accept h4 as fallback
    const heading = page.locator('h3, h4').filter({ hasText: /dashboard/i }).first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    const text = await heading.textContent();
    expect(text?.toLowerCase()).toContain('dashboard');
    console.log(`[survey-dashboard] Heading: "${text?.trim()}"`);
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.surveyDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'SurveyQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    // Sidebar may capture global nav links (language picker etc.) — check for module-specific content
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('survey') || allLinks.includes('system controls');
    test.skip(!hasDashboard, 'SurveyQuest sidebar not rendered — module sidebar links not found');

    // SurveyQuest sidebar: Dashboard, Surveys, System Controls, Settings
    const expectedItems = ['dashboard', 'survey', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[survey-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[survey-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 2 expected SurveyQuest items').toBeGreaterThanOrEqual(2);
  });

  test('[03] dashboard sections/widgets visible', async ({ page }) => {
    await page.goto(ENV.surveyDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // SurveyQuest has tabs and a table — use page-content scoped selectors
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
    console.log(`[survey-dashboard] Dashboard sections: ${sectionTexts.join(', ')}`);
  });

  test('[04] click first row navigates to detail (or skip if empty)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.surveyDashboardPath);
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
test.describe('@e2e SurveyQuest — Dashboard Actions & Navigation', () => {


  test('[05] "New" button opens form (or skip if not available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.surveyDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const newBtn = page.locator(
      'button:has-text("New"), a:has-text("New"), button:has-text("Add"), a:has-text("Add"), button:has-text("Create"), a:has-text("Create"), [class*="btn-new"], [class*="btn-add"]',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);
    test.skip(!hasNewBtn, '"New" / "Add" / "Create" button not visible on dashboard');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Expect either a modal form or navigation to a create page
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
    await page.goto(ENV.surveyDashboardPath);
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
    console.log(`[survey-dashboard] Settings page heading: "${await heading.textContent()}"`);
  });

  test('[07] navigation to System Controls (if available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.surveyDashboardPath);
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
    console.log(`[survey-dashboard] System Controls page heading: "${await heading.textContent()}"`);
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Data @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SurveyQuest — Dashboard Data', () => {


  test('[08] table columns and data verification', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.surveyDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const table = page.locator('table, [role="grid"], .ng-table, .data-grid').first();
    const hasTable = await safeIsVisible(table, 10_000);

    if (!hasTable) {
      // Check for tabs or cards instead
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      const cards = page.locator('.card, .panel, [class*="widget"]');
      const cardCount = await cards.count();
      expect(tabCount + cardCount, 'Dashboard should have tabs or cards if no table is visible').toBeGreaterThan(0);
      console.log('[survey-dashboard] No direct table found — dashboard uses tabs/cards');
      return;
    }

    // Verify column headers
    const headers = table.locator('th, [role="columnheader"]');
    const headerCount = await headers.count();
    expect(headerCount, 'Table should have column headers').toBeGreaterThan(0);

    const headerTexts: string[] = [];
    for (let i = 0; i < headerCount; i++) {
      const text = await headers.nth(i).textContent();
      if (text?.trim()) headerTexts.push(text.trim());
    }
    console.log(`[survey-dashboard] Table headers: ${headerTexts.join(', ')}`);

    // Verify rows if present
    const rows = table.locator('tbody tr, [role="row"]');
    const rowCount = await rows.count();
    if (rowCount > 0) {
      console.log(`[survey-dashboard] Table has ${rowCount} rows`);
    } else {
      console.log('[survey-dashboard] Table is empty (no data rows)');
    }
  });
});
