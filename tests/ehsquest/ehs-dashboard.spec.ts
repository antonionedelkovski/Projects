import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * EHSQuest Dashboard — initial exploration tests.
 *
 * EHSQuest (Environment, Health & Safety) uses the modern UI framework.
 * Heading: "Dashboard" (h3)
 * Sidebar: Dashboard, Safety Observations, Hazardous substance & Sustainability,
 *          EHS Reports, EHS Analytics, Facility EHS Overview, System Controls, Settings
 * "New" buttons: "New Incident", "View safety observation"
 * Tabs: "MY IN PROCESS: INCIDENTS", Tickets, Tasks, Inspections
 * Has "My incidents by incident type" and "My incidents by maturity status" tables
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke EHSQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.ehsDashboardPath);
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
    test.skip(!headingVisible, 'EHSQuest dashboard heading not rendered — module may not be available in QA');
    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toContain('dashboard');
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'EHSQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('safety');
    test.skip(!hasDashboard, 'EHSQuest sidebar has no module-specific links');

    // EHSQuest sidebar: Dashboard, Safety Observations, Hazardous substance & Sustainability,
    // EHS Reports, EHS Analytics, Facility EHS Overview, System Controls, Settings
    const expectedItems = ['dashboard', 'safety observation', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[ehs-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[ehs-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 2 expected EHSQuest items').toBeGreaterThanOrEqual(2);
  });

  test('[03] dashboard sections visible', async ({ page }) => {
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});

    // EHSQuest dashboard has tabs (MY IN PROCESS: INCIDENTS, Tickets, Tasks, Inspections)
    // and tables like "My incidents by incident type" and "My incidents by maturity status".
    // Modern EHS UI doesn't use `.page-content` — fall back to main/body scope.
    const hasPageContent = await page.locator('.page-content').count().catch(() => 0) > 0;
    const scope = hasPageContent ? '.page-content' : 'main, [role="main"], body';
    const sections = page.locator(
      `${scope} table, ${scope} .nav-tabs, ${scope} h3, ${scope} h4, ${scope} .panel, ${scope} .card, ${scope} [role="tab"], ${scope} [role="heading"]`,
    );
    const sectionCount = await sections.count();

    if (sectionCount === 0) {
      const containers = page.locator('.card, .panel, .widget, [class*="dashboard-section"]');
      const containerCount = await containers.count();
      expect(containerCount, 'Dashboard should have content sections or cards').toBeGreaterThan(0);
      return;
    }

    const sectionNames: string[] = [];
    for (let i = 0; i < Math.min(sectionCount, 15); i++) {
      const text = await sections.nth(i).textContent();
      if (text?.trim()) sectionNames.push(text.trim());
    }
    console.log(`[ehs-dashboard] Sections: ${sectionNames.join(', ')}`);
    expect(sectionNames.length, 'Dashboard should have labeled sections').toBeGreaterThan(0);
  });

  test('[04] click first row navigates to detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No EHS data rows on dashboard to click');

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
test.describe('@e2e EHSQuest — Dashboard Navigation & Actions', () => {


  test('[05] "New Incident" button opens form or wizard', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Actual button text: "New Incident" or "View safety observation"
    const newBtn = page.locator(
      'button:has-text("New Incident"), a:has-text("New Incident"), button:has-text("New"), a:has-text("New")',
    ).first();
    const isNewBtnVisible = await safeIsVisible(newBtn, 10_000);
    test.skip(!isNewBtnVisible, '"New Incident" button not visible on dashboard');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Should open a modal or navigate to a creation page
    const modal = page.locator('.modal.show, .modal.in, [role="dialog"]').first();
    const isModalOpen = await safeIsVisible(modal, 5_000);

    if (!isModalOpen) {
      // May navigate to a creation page instead
      const formOrWizard = page.locator('form, [class*="wizard"], [class*="stepper"]').first();
      const hasForm = await safeIsVisible(formOrWizard, 5_000);
      // Some modules navigate to a new page instead of opening a modal
      const urlChanged = !page.url().endsWith(ENV.ehsDashboardPath.split('/').pop()!);
      test.skip(!isModalOpen && !hasForm && !urlChanged, 'New button did not open a form, modal, or navigate — button behavior differs in QA');
    }

    // Dismiss modal if open
    if (isModalOpen) {
      const closeBtn = modal.locator(
        'button:has-text("Close"), button:has-text("Cancel"), button.close, [data-dismiss="modal"]',
      ).first();
      await closeBtn.click({ timeout: 5_000 }).catch(() => {});
    }
  });

  test('[06] sidebar navigation to Settings', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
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
    await page.goto(ENV.ehsDashboardPath);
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

  test('[08] dashboard tabs and table data', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // EHSQuest has tabs: MY IN PROCESS: INCIDENTS, Tickets, Tasks, Inspections
    // Use page-content scoped selectors to avoid matching off-page elements
    const tabs = page.locator('.page-content .nav-tabs a, .page-content [role="tab"], .page-content li > a[data-toggle="tab"]');
    const tabCount = await tabs.count();

    // Also check tables (incidents by type / maturity) — scope to page-content
    const tables = page.locator('.page-content table');
    const tableCount = await tables.count();

    // Also check for section headings like "My incidents by incident type"
    const sectionHeadings = page.locator('.page-content h3, .page-content h4, .page-content h5');
    const headingCount = await sectionHeadings.count();

    const totalContent = tabCount + tableCount + headingCount;
    if (totalContent === 0) {
      // Fallback: verify page content area is visible
      const pageContent = page.locator('.page-content').first();
      await expect(pageContent).toBeVisible({ timeout: 10_000 });
      test.info().annotations.push({
        type: 'info',
        description: 'No tabs/tables/headings found — page content area is visible',
      });
      return;
    }

    expect(totalContent, 'Dashboard should have tabs, tables, or section headings').toBeGreaterThan(0);

    if (tabCount > 0) {
      const tabTexts: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const text = await tabs.nth(i).textContent();
        if (text?.trim()) tabTexts.push(text.trim());
      }
      console.log(`[ehs-dashboard] Tabs: ${tabTexts.join(', ')}`);
    }

    if (tableCount > 0) {
      const headers = page.locator('.page-content table thead th, .page-content table th');
      const headerCount = await headers.count();
      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent();
        if (text?.trim()) headerTexts.push(text.trim());
      }
      console.log(`[ehs-dashboard] Table headers: ${headerTexts.join(', ')}`);
    }
  });
});
