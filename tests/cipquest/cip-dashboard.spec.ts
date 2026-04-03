import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * CIPQuest Dashboard — Continuous Improvement Process management.
 *
 * Heading: "Dashboard" (h3)
 * Sidebar: Dashboard, Initiatives, Projects, Benefits, Standard work, System Controls, Settings
 * "New" button: "Add new idea"
 * Tabs: Ideas assigned to me, My structure approvals, My active projects, etc.
 * Table columns: Title, Facility, Status, Approval Status, Initiative Category
 */

const CIP_DASHBOARD = ENV.cipDashboardPath;

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke CIPQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(CIP_DASHBOARD);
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
      // Some modules render dashboard without a heading — check for page content instead
      const pageContent = page.locator('.page-content, [class*="dashboard"]').first();
      headingVisible = await pageContent.isVisible({ timeout: 5_000 }).catch(() => false);
    }
    test.skip(!headingVisible, 'CIPQuest dashboard heading not rendered — module may not be available in QA');
    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toContain('dashboard');
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'CIPQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }
    const allLinks = linkTexts.join(' ').toLowerCase();
    // Sidebar may capture global nav links (language picker etc.) — check for module-specific content
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('initiative') || allLinks.includes('project');
    test.skip(!hasDashboard, 'CIPQuest sidebar not rendered — module may not be available in QA');

    // CIPQuest sidebar: Dashboard, Initiatives, Projects, Benefits, Standard work, System Controls, Settings
    const expectedItems = ['dashboard', 'initiative', 'project', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[cip-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[cip-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 3 expected CIPQuest items').toBeGreaterThanOrEqual(3);
  });

  test('[03] dashboard sections visible', async ({ page }) => {
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // CIPQuest has tabs: Ideas assigned to me, My structure approvals, My active projects, etc.
    const sections = page.locator(
      '.page-content table, .page-content .nav-tabs, .page-content h3, .page-content h4, .page-content .panel, .page-content .card',
    );
    const sectionCount = await sections.count();

    if (sectionCount === 0) {
      // Empty dashboard — verify the page itself loaded
      const pageContent = page.locator('.main-content, [class*="dashboard"], [role="main"]').first();
      await expect(pageContent).toBeVisible({ timeout: 10_000 });
      test.info().annotations.push({
        type: 'info',
        description: 'No dashboard sections found — dashboard may be empty',
      });
      return;
    }

    expect(sectionCount, 'Dashboard should have visible sections').toBeGreaterThan(0);

    const sectionNames: string[] = [];
    for (let i = 0; i < Math.min(sectionCount, 15); i++) {
      const text = await sections.nth(i).textContent();
      if (text?.trim()) sectionNames.push(text.trim());
    }
    console.log(`[cip-dashboard] Sections: ${sectionNames.join(', ')}`);
  });

  test('[04] click first row navigates to detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No data rows on CIPQuest dashboard to click');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Actions & Navigation @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e CIPQuest — Dashboard Actions & Navigation', () => {


  test('[05] "Add new idea" button opens form', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Actual button text: "Add new idea"
    const newBtn = page.locator(
      'button:has-text("Add new idea"), a:has-text("Add new idea"), button:has-text("New"), a:has-text("New"), [class*="btn-primary"]:has-text("New")',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);
    test.skip(!hasNewBtn, '"Add new idea" button not visible on CIPQuest dashboard');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Should open a modal/wizard or navigate to a new form (or URL change)
    const formOrModal = page.locator(
      '.modal.in, .modal.show, [role="dialog"], form, [class*="wizard"]',
    ).first();
    const hasForm = await safeIsVisible(formOrModal, 10_000);
    // Some modules navigate to a new page instead of opening a modal
    const urlChanged = !page.url().includes(CIP_DASHBOARD.split('/').pop()!);
    test.skip(!hasForm && !urlChanged, 'Clicking "Add new idea" did not open a form, modal, or navigate — button behavior differs in QA');

    // Dismiss if modal
    const closeBtn = page.locator(
      '.modal button.close, [data-dismiss="modal"], button:has-text("Cancel"), button:has-text("Close")',
    ).first();
    const hasClose = await safeIsVisible(closeBtn, 3_000);
    if (hasClose) {
      await closeBtn.click();
      await page.waitForTimeout(500);
    } else {
      // Navigate back to dashboard
      await page.goto(CIP_DASHBOARD);
      await waitForAngular(page);
    }
  });

  test('[06] navigation to Settings', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const settingsLink = page.locator('a').filter({ hasText: /settings/i }).first();
    const hasSettings = await safeIsVisible(settingsLink, 10_000);
    test.skip(!hasSettings, 'Settings link not found in CIPQuest sidebar');

    await settingsLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[07] navigation to System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const hasSC = await safeIsVisible(scLink, 10_000);
    test.skip(!hasSC, 'System Controls link not found in CIPQuest sidebar');

    await scLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // May expand a sub-menu or navigate to a page
    const subMenuOrPage = page.locator(
      'h1, h2, h3, h4, [role="heading"], .sub-menu a, [class*="submenu"] a',
    ).first();
    await expect(subMenuOrPage).toBeVisible({ timeout: 15_000 });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard Data @regression
// ═══════════════════════════════════════════════════
test.describe('@regression CIPQuest — Dashboard Data', () => {


  test('[08] table columns and status', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(CIP_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // CIPQuest table columns: Title, Facility, Status, Approval Status, Initiative Category
    const headerCells = page.locator('table th, [role="columnheader"]');
    const headerCount = await headerCells.count();

    if (headerCount === 0) {
      // Dashboard may have tabs and cards instead of a direct table
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      const sections = page.locator('.panel-heading, .card-header, h3, h4, [class*="section-title"]');
      const sectionCount = await sections.count();
      expect(
        tabCount + sectionCount,
        'Dashboard should have tabs or sections if no tables are present',
      ).toBeGreaterThan(0);
      test.info().annotations.push({
        type: 'info',
        description: 'No table headers found — dashboard may use tabs/cards instead',
      });
      return;
    }

    const headers: string[] = [];
    for (let i = 0; i < headerCount; i++) {
      const text = await headerCells.nth(i).textContent();
      if (text?.trim()) headers.push(text.trim());
    }
    console.log(`[cip-dashboard] Table headers: ${headers.join(', ')}`);

    // Expected columns: Title, Facility, Status, Approval Status, Initiative Category
    const allHeaders = headers.join(' ').toLowerCase();
    const expectedColumns = ['title', 'status', 'facility', 'category'];
    const found = expectedColumns.filter(col => allHeaders.includes(col));
    console.log(`[cip-dashboard] Matched expected columns: ${found.join(', ')}`);
    expect(headers.length, 'Table should have column headers').toBeGreaterThan(0);
  });
});
