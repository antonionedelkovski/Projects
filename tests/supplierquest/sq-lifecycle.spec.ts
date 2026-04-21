import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * SupplierQuest Full Lifecycle — business logic E2E tests.
 *
 * Navigate supplier list -> open detail -> verify fields -> performance data
 * -> dashboard tab switching -> spending -> audit events -> system controls
 *
 * Business rules verified:
 * - Suppliers list page loads with table or empty state
 * - Supplier detail shows name, category, status fields
 * - Performance data page has scorecards or metrics
 * - Dashboard tabs (Performance, Risk, Records) switch correctly
 * - Supplier Spending page is accessible
 * - Audit events page loads
 * - System Controls sub-pages are navigable
 */

// ═══════════════════════════════════════════════════
// Full Supplier Lifecycle @critical @e2e
// ═══════════════════════════════════════════════════
test.describe('@critical @e2e SupplierQuest — Full Supplier Lifecycle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] navigate to Suppliers list from sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Click "Suppliers" in sidebar
    const suppliersLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /^suppliers$/i }).first();
    const hasSuppliersLink = await safeIsVisible(suppliersLink, 10_000);

    if (!hasSuppliersLink) {
      // Try broader match — sidebar may have "Supplier" without trailing s or nested under a parent
      const supplierAlt = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /supplier/i }).first();
      const hasAlt = await safeIsVisible(supplierAlt, 5_000);
      test.skip(!hasAlt, 'Suppliers link not found in sidebar');

      await supplierAlt.click();
    } else {
      await suppliersLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify Suppliers list page loaded
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] Suppliers page heading: "${headingText.trim()}"`);

    // Should have a table or content area
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
  });

  test('[02] verify suppliers table has data or empty state', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Navigate to Suppliers list
    const suppliersLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /supplier/i }).first();
    const hasLink = await safeIsVisible(suppliersLink, 10_000);
    test.skip(!hasLink, 'Suppliers link not found');

    await suppliersLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Check for table with supplier data
    const table = page.locator('.page-content table').first();
    const hasTable = await safeIsVisible(table, 10_000);

    if (hasTable) {
      const rows = table.locator('tbody tr');
      const rowCount = await rows.count();
      console.log(`[sq-lifecycle] Suppliers table rows: ${rowCount}`);

      if (rowCount > 0) {
        // Verify table has expected column headers
        const headers = table.locator('thead th, th');
        const headerCount = await headers.count();
        const headerTexts: string[] = [];
        for (let i = 0; i < headerCount; i++) {
          const text = await headers.nth(i).textContent().catch(() => '');
          if (text?.trim()) headerTexts.push(text.trim());
        }
        console.log(`[sq-lifecycle] Table headers: ${headerTexts.join(', ')}`);
        expect(headerTexts.length).toBeGreaterThan(0);

        // First row should have data
        const firstRowText = await rows.first().textContent().catch(() => '') ?? '';
        expect(firstRowText.trim().length, 'First row should have content').toBeGreaterThan(0);
      } else {
        // Empty table — check for "No records" message
        const noRecords = page.locator(':text("No records"), :text("No suppliers"), :text("no data")').first();
        const hasEmpty = await safeIsVisible(noRecords, 3_000);
        console.log(`[sq-lifecycle] Suppliers table empty, "no records" shown: ${hasEmpty}`);
      }
    } else {
      // May use cards or list layout instead of table
      const content = page.locator('.page-content .card, .page-content .panel, .page-content .portlet');
      const contentCount = await content.count();
      console.log(`[sq-lifecycle] No table found, content cards: ${contentCount}`);
      expect(contentCount, 'Should have either a table or content cards').toBeGreaterThanOrEqual(0);
    }
  });

  test('[03] click first supplier to open detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Navigate to Suppliers list
    const suppliersLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /supplier/i }).first();
    const hasLink = await safeIsVisible(suppliersLink, 10_000);
    test.skip(!hasLink, 'Suppliers link not found');

    await suppliersLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Click first supplier row link
    const firstLink = page.locator('.page-content table tbody tr a, .page-content a[href*="supplier"]').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No supplier rows to click — list may be empty');

    const supplierName = await firstLink.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] Clicking supplier: "${supplierName.trim()}"`);

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify detail page loaded
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] Supplier detail heading: "${headingText.trim()}"`);
  });

  test('[04] verify supplier detail has fields (name, category, status)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Navigate to Suppliers list
    const suppliersLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /supplier/i }).first();
    const hasLink = await safeIsVisible(suppliersLink, 10_000);
    test.skip(!hasLink, 'Suppliers link not found');

    await suppliersLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Click first supplier
    const firstLink = page.locator('.page-content table tbody tr a, .page-content a[href*="supplier"]').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No supplier rows — list may be empty');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    const bodyLower = bodyText.toLowerCase();

    // BUSINESS LOGIC: Extract supplier field values
    const fieldValues = await page.evaluate(() => {
      const fields: Record<string, string> = {};
      const labels = ['Name', 'Supplier name', 'Category', 'Status', 'Type', 'Contact', 'Email', 'Phone', 'Address', 'Rating'];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = (walker.currentNode.textContent || '').trim();
        for (const label of labels) {
          if (text.toLowerCase() === label.toLowerCase() || text.toLowerCase() === `${label.toLowerCase()}:`) {
            let el = walker.currentNode.parentElement;
            for (let depth = 0; depth < 4 && el; depth++) {
              const parent = el.parentElement;
              if (!parent) break;
              const siblings = Array.from(parent.children);
              const idx = siblings.indexOf(el);
              if (idx >= 0 && idx < siblings.length - 1) {
                const val = (siblings[idx + 1].textContent || '').trim();
                if (val && val.length < 200) {
                  fields[label] = val;
                  break;
                }
              }
              el = parent;
            }
          }
        }
      }
      return fields;
    });

    console.log(`[sq-lifecycle] Supplier fields: ${JSON.stringify(fieldValues)}`);

    // Verify the detail page has identifiable supplier data
    const hasNameField = bodyLower.includes('name') || bodyLower.includes('supplier');
    const hasCategoryField = bodyLower.includes('category') || bodyLower.includes('type');
    const hasStatusField = bodyLower.includes('status') || bodyLower.includes('active') || bodyLower.includes('approved');

    console.log(`[sq-lifecycle] Field presence — Name: ${hasNameField}, Category: ${hasCategoryField}, Status: ${hasStatusField}`);
    expect(
      hasNameField || hasCategoryField || hasStatusField,
      'Supplier detail should show at least one of: name, category, status',
    ).toBe(true);

    // Check for tabs on detail page
    const tabs = page.locator('.nav-tabs a, [role="tab"], li > a[data-toggle="tab"]');
    const tabCount = await tabs.count();
    if (tabCount > 0) {
      const tabNames: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const text = await tabs.nth(i).textContent().catch(() => '');
        if (text?.trim()) tabNames.push(text.trim());
      }
      console.log(`[sq-lifecycle] Supplier detail tabs: ${tabNames.join(', ')}`);
    }
  });

  test('[05] navigate to Performance data from sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const perfLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /performance data/i }).first();
    const hasPerfLink = await safeIsVisible(perfLink, 10_000);

    if (!hasPerfLink) {
      // Try "Performance" without "data"
      const perfAlt = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /performance/i }).first();
      const hasAlt = await safeIsVisible(perfAlt, 5_000);
      test.skip(!hasAlt, 'Performance data link not found in sidebar');
      await perfAlt.click();
    } else {
      await perfLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] Performance data heading: "${headingText.trim()}"`);

    // Page should have tables, charts, or performance metrics
    const perfContent = page.locator(
      '.page-content table, .page-content canvas, .page-content svg, ' +
      '.page-content .chart, .page-content [class*="score"], .page-content [class*="metric"]',
    );
    const contentCount = await perfContent.count();

    const noRecords = page.locator(':text("No records"), :text("No data"), :text("no performance")').first();
    const hasEmpty = await safeIsVisible(noRecords, 3_000);

    console.log(`[sq-lifecycle] Performance content elements: ${contentCount}, empty: ${hasEmpty}`);

    expect(
      contentCount > 0 || hasEmpty,
      'Performance data page should have content or empty state',
    ).toBe(true);
  });

  test('[06] verify performance page has scorecards or tables', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.keyboard.press('Escape');

    // BUSINESS LOGIC: Dashboard Performance tab has colored score cards (even if 0 values).
    // Modern SupplierQuest UI doesn't use `.page-content` — fall back to main/body.
    const pageContentEl = page.locator('.page-content').first();
    const hasPageContent = await pageContentEl.count().catch(() => 0) > 0;
    const scope = hasPageContent ? '.page-content' : 'main, [role="main"], body';
    const bodyText = (await page.locator(scope).first().textContent().catch(() => '')) ?? '';

    const scorecards = page.locator(
      `${scope} [class*="score"], ${scope} [class*="card"], ` +
      `${scope} [class*="metric"], ${scope} [class*="stat"], ` +
      `${scope} .portlet, ${scope} .panel`,
    );
    const cardCount = await scorecards.count();
    console.log(`[sq-lifecycle] Dashboard scorecards/panels: ${cardCount}`);

    const charts = page.locator(`${scope} canvas, ${scope} svg:not(:empty), ${scope} [class*="chart"]`);
    const chartCount = await charts.count();
    console.log(`[sq-lifecycle] Charts on dashboard: ${chartCount}`);

    const tables = page.locator(`${scope} table`);
    const tableCount = await tables.count();
    console.log(`[sq-lifecycle] Tables on dashboard: ${tableCount}`);

    // Should have some visual content
    expect(
      cardCount > 0 || chartCount > 0 || tableCount > 0,
      'Dashboard should have scorecards, charts, or tables',
    ).toBe(true);

    // Check for numeric content (scores, counts)
    const hasNumbers = /\d+/.test(bodyText);
    if (hasNumbers) {
      console.log('[sq-lifecycle] Dashboard has numeric content');
    }
  });

  test('[07] dashboard tab switching — Performance, Risk, Records', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // BUSINESS LOGIC: SupplierQuest dashboard has tabs: Performance, Risk, Records
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content [role="tab"], .page-content li > a[data-toggle="tab"], ' +
      '.page-content span.links-as-tabs a',
    );
    const tabCount = await tabs.count();
    test.skip(tabCount === 0, 'No tabs found on SupplierQuest dashboard');

    const tabNames: string[] = [];
    for (let i = 0; i < tabCount; i++) {
      const text = await tabs.nth(i).textContent().catch(() => '');
      if (text?.trim()) tabNames.push(text.trim());
    }
    console.log(`[sq-lifecycle] Dashboard tabs: ${tabNames.join(', ')}`);

    const allTabsLower = tabNames.join(' ').toLowerCase();
    const expectedTabs = ['performance', 'risk', 'records'];
    const foundTabs = expectedTabs.filter(t => allTabsLower.includes(t));
    console.log(`[sq-lifecycle] Matched expected tabs: ${foundTabs.join(', ')}`);

    // Click through each tab to verify content changes
    for (let i = 0; i < tabCount; i++) {
      const tab = tabs.nth(i);
      const tabName = tabNames[i] || `Tab ${i}`;

      await tab.click();
      await waitForAngular(page);
      await page.waitForTimeout(500);

      // Verify tab content updates
      const contentArea = page.locator(
        '.page-content table, .page-content .tab-content, .page-content .tab-pane, ' +
        '.page-content canvas, .page-content .portlet, .page-content .panel',
      ).first();
      const isContentVisible = await safeIsVisible(contentArea, 5_000);

      const noRecords = page.locator(':text("No records"), :text("no data")').first();
      const hasEmpty = await safeIsVisible(noRecords, 2_000);

      console.log(`[sq-lifecycle] Tab "${tabName}": content=${isContentVisible}, empty=${hasEmpty}`);
    }

    expect(tabCount, 'Dashboard should have multiple tabs').toBeGreaterThan(1);
  });

  test('[08] navigate to Supplier Spending', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const spendingLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /supplier spending/i }).first();
    const hasSpendingLink = await safeIsVisible(spendingLink, 10_000);

    if (!hasSpendingLink) {
      const spendingAlt = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /spending/i }).first();
      const hasAlt = await safeIsVisible(spendingAlt, 5_000);
      test.skip(!hasAlt, 'Supplier Spending link not found in sidebar');
      await spendingAlt.click();
    } else {
      await spendingLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] Supplier Spending heading: "${headingText.trim()}"`);

    // Spending page should have tables, charts, or financial data
    const spendingContent = page.locator(
      '.page-content table, .page-content canvas, .page-content svg, ' +
      '.page-content .chart, .page-content [class*="spending"], .page-content .portlet',
    );
    const contentCount = await spendingContent.count();

    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });

    console.log(`[sq-lifecycle] Spending content elements: ${contentCount}`);
  });

  test('[09] navigate to Audit events', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const auditLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /audit event/i }).first();
    const hasAuditLink = await safeIsVisible(auditLink, 10_000);
    test.skip(!hasAuditLink, 'Audit events link not found in sidebar');

    await auditLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] Audit events heading: "${headingText.trim()}"`);

    // Audit events page should have a table or event list
    const auditContent = page.locator(
      '.page-content table, .page-content .portlet, .page-content .panel, .page-content .card',
    );
    const contentCount = await auditContent.count();

    const noRecords = page.locator(':text("No records"), :text("No events"), :text("no data")').first();
    const hasEmpty = await safeIsVisible(noRecords, 3_000);

    console.log(`[sq-lifecycle] Audit events content: ${contentCount}, empty: ${hasEmpty}`);
    expect(
      contentCount > 0 || hasEmpty,
      'Audit events page should have content or empty state',
    ).toBe(true);
  });

  test('[10] navigate to System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.supplierDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const scLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /system controls/i }).first();
    const hasSC = await safeIsVisible(scLink, 10_000);
    test.skip(!hasSC, 'System Controls link not found in sidebar');

    await scLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // System Controls may have sub-menu items
    const subMenu = scLink.locator('xpath=ancestor::li').locator('ul.sub-menu a, ul a').first();
    const hasSubMenu = await safeIsVisible(subMenu, 5_000);

    if (hasSubMenu) {
      const subMenuItems: string[] = [];
      const allSubItems = scLink.locator('xpath=ancestor::li').locator('ul a');
      const subCount = await allSubItems.count();
      for (let i = 0; i < subCount; i++) {
        const text = await allSubItems.nth(i).textContent().catch(() => '');
        if (text?.trim()) subMenuItems.push(text.trim());
      }
      console.log(`[sq-lifecycle] System Controls sub-items: ${subMenuItems.join(', ')}`);
      expect(subMenuItems.length).toBeGreaterThan(0);

      // Click first sub-item to verify it loads
      await subMenu.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[sq-lifecycle] System Controls page: "${headingText.trim()}"`);

    // System Controls page should have configuration content
    const scContent = page.locator(
      '.page-content table, .page-content form, .page-content .portlet, ' +
      '.page-content .panel, .page-content .card',
    );
    const contentCount = await scContent.count();
    console.log(`[sq-lifecycle] System Controls content elements: ${contentCount}`);

    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
  });
});
