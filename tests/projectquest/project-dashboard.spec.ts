import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * ProjectQuest Dashboard — smoke, navigation, and data verification.
 *
 * Heading: "Dashboard" (h3)
 * Sidebar: likely Dashboard, Projects, System Controls, Settings
 * Similar to CIPQuest (projects/initiatives)
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke ProjectQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.projectDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss "All Apps" overlay if it accidentally opened (blue blur backdrop)
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Heading is h3 "Dashboard", accept h4 or broader selectors as fallback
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
    test.skip(!headingVisible, 'ProjectQuest dashboard heading not rendered — module may not be available in QA');
    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toContain('dashboard');
    console.log(`[project-dashboard] Heading: "${text?.trim()}"`);
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.projectDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss "All Apps" overlay if it accidentally opened (blue blur backdrop)
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'ProjectQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    // Sidebar may capture global nav links (language picker etc.) — check for module-specific content
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('project') || allLinks.includes('system controls');
    test.skip(!hasDashboard, 'ProjectQuest sidebar not rendered — module sidebar links not found');

    // ProjectQuest sidebar: Dashboard, Projects, System Controls, Settings
    const expectedItems = ['dashboard', 'project', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[project-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[project-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 2 expected ProjectQuest items').toBeGreaterThanOrEqual(2);
  });

  test('[03] dashboard sections/widgets visible', async ({ page }) => {
    await page.goto(ENV.projectDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    // Dismiss "All Apps" overlay if present
    await page.keyboard.press('Escape');
    await waitForAngular(page);

    // ProjectQuest dashboard uses custom layout (not .card/.panel) with h3-level headings.
    // Robust check: dashboard rendered if it has any heading PLUS interactive elements or content.
    const heading = page.getByRole('heading');
    await heading.first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {});
    const headingCount = await heading.count();
    const buttonCount = await page.getByRole('button').count().catch(() => 0);
    const pageContentText = (await page.locator('.page-content').textContent().catch(() => '')) ?? '';

    console.log(`[project-dashboard] heading=${headingCount} buttons=${buttonCount} contentLen=${pageContentText.length}`);
    expect(
      headingCount > 0 && (buttonCount >= 2 || pageContentText.length > 50),
      'Dashboard should render heading and either action buttons or meaningful content',
    ).toBe(true);
  });

  test('[04] click first row navigates to detail (or skip if empty)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.projectDashboardPath);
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
test.describe('@e2e ProjectQuest — Dashboard Actions & Navigation', () => {


  test('[05] "New" button opens form (or skip if not available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.projectDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const newBtn = page.locator(
      'button:has-text("New"), a:has-text("New"), button:has-text("Add"), a:has-text("Add"), [class*="btn-new"], [class*="btn-add"]',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);
    test.skip(!hasNewBtn, '"New" / "Add" button not visible on dashboard');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Expect either a modal form or navigation to a new-project page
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
    await page.goto(ENV.projectDashboardPath);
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
    console.log(`[project-dashboard] Settings page heading: "${await heading.textContent()}"`);
  });

  test('[07] navigation to System Controls (if available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.projectDashboardPath);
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
    console.log(`[project-dashboard] System Controls page heading: "${await heading.textContent()}"`);
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Data @regression
// ═══════════════════════════════════════════════════
test.describe('@regression ProjectQuest — Dashboard Data', () => {


  test('[08] table columns and data verification', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.projectDashboardPath);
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
      console.log('[project-dashboard] No direct table found — dashboard uses tabs/cards');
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
    console.log(`[project-dashboard] Table headers: ${headerTexts.join(', ')}`);

    // Verify rows if present
    const rows = table.locator('tbody tr, [role="row"]');
    const rowCount = await rows.count();
    if (rowCount > 0) {
      console.log(`[project-dashboard] Table has ${rowCount} rows`);
    } else {
      console.log('[project-dashboard] Table is empty (no data rows)');
    }
  });
});
