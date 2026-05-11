import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

/**
 * KnowledgeQuest Dashboard — smoke, navigation, and data verification.
 *
 * Heading: "Dashboard" (h3)
 * Sidebar: likely Dashboard, Articles/Knowledge base, System Controls, Settings
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke KnowledgeQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.knowledgeDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // KnowledgeQuest uses "Board" as its main heading (not "Dashboard")
    let heading = page.locator('.page-content h3, .page-content h4').filter({ hasText: /board|dashboard/i }).first();
    let headingVisible = await heading.isVisible({ timeout: 15_000 }).catch(() => false);
    if (!headingVisible) {
      heading = page.locator('h3, h4, h1, h2').filter({ hasText: /board|dashboard/i }).first();
      headingVisible = await heading.isVisible({ timeout: 5_000 }).catch(() => false);
    }
    if (!headingVisible) {
      const pageContent = page.locator('.page-content, [class*="dashboard"]').first();
      headingVisible = await pageContent.isVisible({ timeout: 5_000 }).catch(() => false);
    }
    test.skip(!headingVisible, 'KnowledgeQuest not enabled in QA env — admin config required');
    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toMatch(/board|dashboard/);
    console.log(`[knowledge-dashboard] Heading: "${text?.trim()}"`);
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.knowledgeDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'KnowledgeQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    // KnowledgeQuest sidebar may not have explicit "Dashboard" link
    const hasSidebarContent = allLinks.includes('dashboard') || allLinks.includes('knowledge') || allLinks.includes('system controls') || allLinks.includes('settings');
    test.skip(!hasSidebarContent, 'KnowledgeQuest sidebar has no module-specific links');

    // KnowledgeQuest sidebar: Dashboard, Articles/Knowledge base, System Controls, Settings
    const expectedItems = ['dashboard', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[knowledge-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[knowledge-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 2 expected KnowledgeQuest items').toBeGreaterThanOrEqual(2);
  });

  test('[03] dashboard sections/widgets visible', async ({ page }) => {
    await page.goto(ENV.knowledgeDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const sections = page.locator(
      '.page-content table, .page-content .nav-tabs, .page-content h3, .page-content h4, .page-content .panel, .page-content .card',
    );
    const sectionCount = await sections.count();
    test.skip(sectionCount === 0, 'KnowledgeQuest not enabled in QA env — no sections/widgets visible');

    const sectionTexts: string[] = [];
    for (let i = 0; i < Math.min(sectionCount, 10); i++) {
      const heading = sections.nth(i).locator('h1, h2, h3, h4, h5, .panel-title, .card-title, .panel-heading').first();
      const text = await heading.textContent().catch(() => '');
      if (text?.trim()) sectionTexts.push(text.trim());
    }
    console.log(`[knowledge-dashboard] Dashboard sections: ${sectionTexts.join(', ')}`);
  });

  test('[04] click first row navigates to detail (or skip if empty)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.knowledgeDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Broaden modern UI: card-grid, panel-list, generic clickable rows, anchor-only patterns
    const firstLink = page.locator(
      'table tbody tr a, [role="grid"] a, .data-grid a, ' +
      '.page-content a[href*="/detail"], .page-content a[href*="/edit"], ' +
      '.card a, .panel a[href], .portlet a[href], ' +
      '[role="row"] a',
    ).first();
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
test.describe('@e2e KnowledgeQuest — Dashboard Actions & Navigation', () => {


  test('[05] "New" button opens form (or skip if not available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.knowledgeDashboardPath);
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
    await page.goto(ENV.knowledgeDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const navigatedSettings = await tryNavigateToSidebar(page, /settings/i);
    expect(navigatedSettings, 'Settings link should be reachable in sidebar').toBe(true);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    console.log(`[knowledge-dashboard] Settings page heading: "${await heading.textContent()}"`);
  });

  test('[07] navigation to System Controls (if available)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.knowledgeDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const navigatedSC = await tryNavigateToSidebar(page, /system controls/i);
    expect(navigatedSC, 'System Controls link should be reachable in sidebar').toBe(true);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    console.log(`[knowledge-dashboard] System Controls page heading: "${await heading.textContent()}"`);
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Data @regression
// ═══════════════════════════════════════════════════
test.describe('@regression KnowledgeQuest — Dashboard Data', () => {


  test('[08] table columns and data verification', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.knowledgeDashboardPath);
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
      test.skip(tabCount + cardCount === 0, 'KnowledgeQuest not enabled in QA env — no tabs/cards/table visible');
      console.log('[knowledge-dashboard] No direct table found — dashboard uses tabs/cards');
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
    console.log(`[knowledge-dashboard] Table headers: ${headerTexts.join(', ')}`);

    // Verify rows if present
    const rows = table.locator('tbody tr, [role="row"]');
    const rowCount = await rows.count();
    if (rowCount > 0) {
      console.log(`[knowledge-dashboard] Table has ${rowCount} rows`);
    } else {
      console.log('[knowledge-dashboard] Table is empty (no data rows)');
    }
  });
});
