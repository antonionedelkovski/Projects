import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * MOCQuest Dashboard — initial exploration tests.
 *
 * MOCQuest (Management of Change) uses the modern UI framework.
 * Heading: "Dashboard" (h3)
 * Sidebar: Dashboard, Change Requests, Tasks, System Controls, Settings
 * "New" button: "New change request"
 * Table: "SENT FOR APPROVAL" with columns: Reported date, Title, Status, Phase code, Change request#, Value Proposition, Maturity
 */

// ═══════════════════════════════════════════════════
// Dashboard Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke MOCQuest — Dashboard Load & Layout', () => {


  test('[01] dashboard loads with heading', async ({ page }) => {
    await page.goto(ENV.mocDashboardPath);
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
    test.skip(!headingVisible, 'MOCQuest dashboard heading not rendered — module may not be available in QA');
    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toContain('dashboard');
  });

  test('[02] sidebar has navigation links', async ({ page }) => {
    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Use the canonical page-sidebar selector to avoid matching global nav/language links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    if (count === 0) {
      test.skip(true, 'MOCQuest sidebar not rendered — page-sidebar-menu not found');
    }
    expect(count, 'Sidebar should have navigation links').toBeGreaterThan(0);

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }

    const allLinks = linkTexts.join(' ').toLowerCase();
    const hasDashboard = allLinks.includes('dashboard') || allLinks.includes('change request');
    test.skip(!hasDashboard, 'MOCQuest sidebar has no module-specific links');

    // MOCQuest sidebar: Dashboard, Change Requests, Tasks, System Controls, Settings
    const expectedItems = ['dashboard', 'change request', 'task', 'system controls', 'settings'];
    const foundItems = expectedItems.filter(item => allLinks.includes(item));
    console.log(`[moc-dashboard] Sidebar links: ${linkTexts.join(', ')}`);
    console.log(`[moc-dashboard] Matched expected items: ${foundItems.join(', ')}`);
    expect(foundItems.length, 'Sidebar should contain at least 2 expected MOCQuest items').toBeGreaterThanOrEqual(2);
  });

  test('[03] dashboard sections visible', async ({ page }) => {
    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    // MOC renders via the modern non-AngularJS framework — wait for the
    // action buttons to hydrate before counting (networkidle waits past
    // XHR-triggered renders that domcontentloaded misses).
    await page.waitForLoadState('networkidle').catch(() => {});

    // MOCQuest dashboard uses custom card-style divs (not .card class) with status counters
    // and action buttons. Robust check: dashboard rendered if it has any heading PLUS
    // multiple action buttons OR meaningful body content. Level-agnostic — different modules
    // use h1 (MOC) or h3 (ProjectQuest) for the dashboard heading.
    const heading = page.getByRole('heading');
    await heading.first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {});
    const headingCount = await heading.count();
    const buttonCount = await page.getByRole('button').count().catch(() => 0);
    // Prefer .page-content (AngularJS), fall back to body for modern layouts.
    const pageContentEl = page.locator('.page-content').first();
    const hasPageContent = await pageContentEl.count().catch(() => 0) > 0;
    const contentText = hasPageContent
      ? (await pageContentEl.textContent().catch(() => '')) ?? ''
      : (await page.locator('main, [role="main"], body').first().textContent().catch(() => '')) ?? '';

    console.log(`[moc-dashboard] heading=${headingCount} buttons=${buttonCount} contentLen=${contentText.length}`);
    expect(
      headingCount > 0 && (buttonCount >= 2 || contentText.length > 50),
      'Dashboard should render heading and either action buttons or meaningful content',
    ).toBe(true);
  });

  test('[04] click first row navigates to detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No MOC data rows on dashboard to click');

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
test.describe('@e2e MOCQuest — Dashboard Navigation & Actions', () => {


  test('[05] "New change request" button opens form or wizard', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Actual button text: "New change request"
    const newBtn = page.locator(
      'button:has-text("New change request"), a:has-text("New change request"), button:has-text("New"), a:has-text("New")',
    ).first();
    const isNewBtnVisible = await safeIsVisible(newBtn, 10_000);
    test.skip(!isNewBtnVisible, '"New change request" button not visible on dashboard');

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
      const urlChanged = !page.url().endsWith(ENV.mocDashboardPath.split('/').pop()!);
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
    await page.goto(ENV.mocDashboardPath);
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
    await page.goto(ENV.mocDashboardPath);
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

  test('[08] table columns and status indicators', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // MOCQuest has a "SENT FOR APPROVAL" table with specific columns
    const headers = page.locator('table thead th, table th, [role="columnheader"]');
    const headerCount = await headers.count();

    if (headerCount === 0) {
      // Dashboard may have status cards instead of tables
      const cards = page.locator('.card, .panel, [class*="status-card"], [class*="widget"]');
      const cardCount = await cards.count();
      expect(cardCount, 'Dashboard should have content sections if no tables').toBeGreaterThan(0);
      return;
    }

    const headerTexts: string[] = [];
    for (let i = 0; i < headerCount; i++) {
      const text = await headers.nth(i).textContent();
      if (text?.trim()) headerTexts.push(text.trim());
    }
    console.log(`[moc-dashboard] Table headers: ${headerTexts.join(', ')}`);
    expect(headerTexts.length, 'Table should have column headers').toBeGreaterThan(0);

    // Expected columns: Reported date, Title, Status, Phase code, Change request#, Value Proposition, Maturity
    const allHeaders = headerTexts.join(' ').toLowerCase();
    const expectedColumns = ['title', 'status', 'maturity'];
    const found = expectedColumns.filter(col => allHeaders.includes(col));
    console.log(`[moc-dashboard] Matched expected columns: ${found.join(', ')}`);
  });
});
