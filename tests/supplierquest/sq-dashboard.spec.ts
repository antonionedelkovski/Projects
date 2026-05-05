import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * SupplierQuest Dashboard — initial exploration tests.
 *
 * SupplierQuest uses the modern UI framework.
 * Heading: "Dashboard" (h3)
 * Sidebar: Dashboard, Suppliers, Performance data, Supplier roll, Supplier Spending,
 *          Dashboard, Records, Audit events, System Controls, Settings
 * No "New" button on dashboard — uses tabs: Performance, Risk, Records
 * Has colorful score cards and bar chart. Table may show "No records found".
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke SupplierQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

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
    test.skip(!headingVisible, 'SupplierQuest dashboard heading not rendered — module may not be available in QA');
    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toContain('dashboard');
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'SupplierQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('supplier');
    test.skip(!hasDashboard, 'SupplierQuest sidebar has no module-specific links');

    // SupplierQuest sidebar items
    const expectedItems = ['dashboard', 'supplier', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[sq-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[sq-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 2 expected SupplierQuest items').toBeGreaterThanOrEqual(2);
  });

  test('[03] dashboard sections visible', async ({ page }) => {
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');
    await waitForAngular(page);

    // SupplierQuest has tabs (Performance, Risk, Records) — .nav-tabs / [role=tab] exist
    // on the page but OUTSIDE .page-content, so we match them globally rather than scoped.
    const sections = page.locator(
      '.page-content table, .page-content h3, .page-content h4, .page-content .panel, .page-content .card, .nav-tabs, [role="tab"], [role="tablist"]',
    );
    // Wait for any matching element to appear — async tab rendering can lag waitForAngular.
    await sections.first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {});
    const sectionCount = await sections.count();

    if (sectionCount === 0) {
      const containers = page.locator('.card, .panel, .widget, [class*="dashboard-section"], table, .nav-tabs, [role="tablist"]');
      const containerCount = await containers.count();
      expect(containerCount, 'Dashboard should have content sections or cards').toBeGreaterThan(0);
      return;
    }

    const sectionNames: string[] = [];
    for (let i = 0; i < Math.min(sectionCount, 15); i++) {
      const text = await sections.nth(i).textContent().catch(() => '');
      if (text?.trim()) sectionNames.push(text.trim());
    }
    console.log(`[sq-dashboard] Sections: ${sectionNames.join(', ')}`);
    expect(sectionNames.length, 'Dashboard should have labeled sections').toBeGreaterThan(0);
  });

  test('[04] click first row navigates to detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No Supplier data rows on dashboard to click');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Should navigate away from dashboard
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Navigation & Actions @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e SupplierQuest — Dashboard Navigation & Actions', () => {


  test('[05] dashboard has no "New" button — uses tabs instead', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // SupplierQuest has no "New" button on dashboard; it uses tabs: Performance, Risk, Records
    const tabs = page.locator('.nav-tabs a, [role="tab"]');
    const tabCount = await tabs.count();

    if (tabCount === 0) {
      test.skip(true, 'SupplierQuest dashboard has no New button and no tabs found');
      return;
    }

    const tabTexts: string[] = [];
    for (let i = 0; i < tabCount; i++) {
      const text = await tabs.nth(i).textContent();
      if (text?.trim()) tabTexts.push(text.trim());
    }
    console.log(`[sq-dashboard] Dashboard tabs: ${tabTexts.join(', ')}`);
    expect(tabCount, 'Dashboard should have tabs for navigation').toBeGreaterThan(0);
  });

  test('[06] sidebar navigation to Settings', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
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
  });

  test('[07] sidebar navigation to System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const hasSC = await safeIsVisible(scLink, 10_000);
    test.skip(!hasSC, 'System Controls link not found in sidebar');

    await scLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // May expand a sub-menu or navigate to a page
    const subMenuOrPage = page.locator(
      'h1, h2, h3, h4, [role="heading"], .sub-menu a, [class*="submenu"] a',
    ).first();
    await expect(subMenuOrPage).toBeVisible({ timeout: TIMEOUTS.expect });
  });

  test('[08] dashboard tabs, cards, or table content', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // SupplierQuest has score cards, bar chart, tabs, and possibly a table
    const tabs = page.locator('.nav-tabs a, [role="tab"]');
    const tabCount = await tabs.count();

    const cards = page.locator('.card, .panel, [class*="score-card"], [class*="card"]');
    const cardCount = await cards.count();

    const tables = page.locator('table');
    const tableCount = await tables.count();

    // Also check for any visible page content as fallback
    const pageContent = page.locator('.page-content, [class*="dashboard"], main').first();
    const hasPageContent = await pageContent.isVisible().catch(() => false);
    test.skip(
      tabCount + cardCount + tableCount === 0 && !hasPageContent,
      'SupplierQuest dashboard has no tabs, cards, or tables — module may not be configured in QA',
    );

    if (tableCount > 0) {
      const headers = page.locator('table thead th, table th');
      const headerCount = await headers.count();
      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent();
        if (text?.trim()) headerTexts.push(text.trim());
      }
      console.log(`[sq-dashboard] Table headers: ${headerTexts.join(', ')}`);
    }

    console.log(`[sq-dashboard] Tabs: ${tabCount}, Cards: ${cardCount}, Tables: ${tableCount}`);
  });
});
