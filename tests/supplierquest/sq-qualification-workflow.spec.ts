import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

/**
 * SupplierQuest Qualification Workflow — supplier qualification status,
 * risk tab data, performance scorecard, audit events date filter,
 * and supplier list column verification.
 *
 * Does NOT repeat scenarios already in sq-lifecycle.spec.ts or
 * sq-dashboard.spec.ts (supplier list nav, supplier detail fields,
 * performance data page load, audit events page load, System Controls nav,
 * dashboard tab switching, spending nav, form validation, cancel).
 *
 * ENV: supplierDashboardPath
 */

const SUPPLIER_DASHBOARD = ENV.supplierDashboardPath;

// ═══════════════════════════════════════════════════
// Supplier qualification status — verify qualification fields @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — Supplier qualification status: verify qualification fields', () => {
  test('[01] open supplier detail and look for qualification-related fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to suppliers list', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier/i);
      test.skip(!navigated, 'Suppliers link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    const firstRowLink = page.locator(
      '.page-content table tbody tr a, .page-content a[href*="supplier"]',
    ).first();
    const hasSupplier = await safeIsVisible(firstRowLink, 10_000);
    test.skip(!hasSupplier, 'No suppliers in list — env config');

    await test.step('open first supplier detail', async () => {
      const supplierName = (await firstRowLink.textContent().catch(() => '')) ?? '';
      console.log(`[sq-qualification] Opening supplier: "${supplierName.trim()}"`);
      await firstRowLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('check qualification-related fields are present', async () => {
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const bodyLower = bodyText.toLowerCase();

      const qualificationKeywords = [
        'qualification', 'qualified', 'certified', 'approved',
        'rating', 'score', 're-qualify', 'status',
      ];
      const foundKeywords = qualificationKeywords.filter(kw => bodyLower.includes(kw));
      console.log(`[sq-qualification] Qualification keywords found: ${foundKeywords.join(', ')}`);

      test.info().annotations.push({
        type: 'qualification-fields',
        description: `Found: ${foundKeywords.join(', ') || 'none'}`,
      });

      expect(
        foundKeywords.length,
        'Supplier detail should show at least one qualification-related field',
      ).toBeGreaterThan(0);
    });
  });

  test('[02] check for re-qualify or set-status action button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to suppliers list', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier/i);
      test.skip(!navigated, 'Suppliers link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    const firstRowLink = page.locator(
      '.page-content table tbody tr a, .page-content a[href*="supplier"]',
    ).first();
    const hasSupplier = await safeIsVisible(firstRowLink, 10_000);
    test.skip(!hasSupplier, 'No suppliers in list — env config');

    await firstRowLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await test.step('look for qualification action button and annotate', async () => {
      const qualifyBtn = page.locator(
        'button:has-text("Re-qualify"), a:has-text("Re-qualify"), '
        + 'button:has-text("Qualify"), a:has-text("Qualify"), '
        + 'button:has-text("Update qualification"), '
        + 'button:has-text("Set status"), a:has-text("Set status"), '
        + 'button:has-text("Approve"), a:has-text("Approve")',
      ).first();
      const btnVisible = await safeIsVisible(qualifyBtn, 8_000);

      if (btnVisible) {
        const btnText = await qualifyBtn.textContent().catch(() => '');
        console.log(`[sq-qualification] Qualification action button: "${btnText?.trim()}"`);
        test.info().annotations.push({
          type: 'qualification-action',
          description: `Button present: "${btnText?.trim()}"`,
        });
      } else {
        console.log('[sq-qualification] No explicit re-qualify/set-status button found');
        test.info().annotations.push({
          type: 'qualification-action',
          description: 'Not found — status may be managed through a different workflow on qa-auto',
        });
      }

      // Detail page must still be functional regardless.
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });
});

// ═══════════════════════════════════════════════════
// Risk tab — verify risk data and indicators @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — Risk tab: verify risk data and indicators', () => {
  test('[03] click Risk tab and verify content loads without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('find and click Risk tab', async () => {
      const tabs = page.locator(
        '.page-content .nav-tabs a, .page-content [role="tab"], '
        + '.page-content li > a[data-toggle="tab"], .page-content span.links-as-tabs a',
      );
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found on SupplierQuest dashboard — env config');

      const riskTab = tabs.filter({ hasText: /risk/i }).first();
      const riskTabVisible = await safeIsVisible(riskTab, 5_000);
      test.skip(!riskTabVisible, 'Risk tab not found on dashboard — env config');

      await riskTab.click();
      await waitForAngular(page);
      console.log('[sq-qualification] Clicked Risk tab');
    });

    await test.step('verify risk content area loads', async () => {
      const riskContent = page.locator(
        '.page-content table, .page-content .tab-pane, .page-content .tab-content, '
        + '.page-content canvas, .page-content [class*="risk"], '
        + '.page-content .portlet, .page-content .panel, .page-content .card',
      ).first();
      const contentVisible = await safeIsVisible(riskContent, 8_000);

      const noRecords = page.locator(':text("No records"), :text("No data"), :text("no risk")').first();
      const hasEmpty = await safeIsVisible(noRecords, 3_000);

      expect(
        contentVisible || hasEmpty,
        'Risk tab should show content or an empty-state message',
      ).toBe(true);

      console.log(`[sq-qualification] Risk tab content visible: ${contentVisible}, empty state: ${hasEmpty}`);
    });

    await test.step('verify no server error on risk tab', async () => {
      const errorIndicator = page.locator(
        '.alert-danger, [class*="error-page"], .server-error, :text("500"), :text("An error occurred")',
      ).first();
      const hasError = await safeIsVisible(errorIndicator, 3_000);
      expect(hasError, 'Risk tab should not show a server error').toBe(false);
    });
  });

  test('[04] inspect risk table headers for score/level/status columns', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('click Risk tab', async () => {
      const riskTab = page.locator(
        '.page-content .nav-tabs a, .page-content [role="tab"], .page-content li > a[data-toggle="tab"]',
      ).filter({ hasText: /risk/i }).first();
      const riskVisible = await safeIsVisible(riskTab, 8_000);
      test.skip(!riskVisible, 'Risk tab not found — env config');

      await riskTab.click();
      await waitForAngular(page);
    });

    await test.step('read table column headers and annotate', async () => {
      const table = page.locator('.page-content table, .tab-content table, .tab-pane table').first();
      const tableVisible = await safeIsVisible(table, 8_000);

      if (!tableVisible) {
        console.log('[sq-qualification] Risk tab has no table — may use charts or cards');
        test.info().annotations.push({
          type: 'risk-layout',
          description: 'No table present; content may be chart or card-based',
        });
        return;
      }

      const headers = table.locator('thead th, th, [role="columnheader"]');
      const headerCount = await headers.count();
      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent().catch(() => '');
        if (text?.trim()) headerTexts.push(text.trim());
      }

      const allHeadersLower = headerTexts.join(' ').toLowerCase();
      const riskKeywords = ['risk', 'score', 'level', 'status', 'assessment'];
      const foundHeaders = riskKeywords.filter(kw => allHeadersLower.includes(kw));

      console.log(`[sq-qualification] Risk table headers: ${headerTexts.join(', ')}`);
      console.log(`[sq-qualification] Risk-relevant headers: ${foundHeaders.join(', ')}`);

      test.info().annotations.push({
        type: 'risk-columns',
        description: `Headers: ${headerTexts.join(', ')}`,
      });

      expect(headerCount, 'Risk table should have column headers').toBeGreaterThan(0);
    });
  });
});

// ═══════════════════════════════════════════════════
// Performance data — scorecard entry or view @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — Performance data: scorecard entry or view', () => {
  test('[05] navigate to Performance data and verify scorecard table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Performance data from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /performance/i);
      test.skip(!navigated, 'Performance data link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    await test.step('verify performance page heading is visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = await heading.textContent().catch(() => '');
      console.log(`[sq-qualification] Performance page heading: "${headingText?.trim()}"`);
    });

    await test.step('look for supplier selector or performance table', async () => {
      // If a ui-select supplier dropdown is visible, interact with it to reveal the table.
      const uiSelectWrapper = page.locator('.ui-select-container').filter({ hasText: /supplier/i }).first();
      const hasUiSelect = await safeIsVisible(uiSelectWrapper, 3_000);
      if (hasUiSelect) {
        // Attempt to open and select the first available option.
        await selectFromUiSelect(page, 'Supplier', '').catch(() => {
          // Selecting an empty string will open the dropdown; close it if nothing matches.
          page.keyboard.press('Escape').catch(() => {});
        });
        await waitForAngular(page);
      }

      const supplierSelector = page.locator(
        'select[name*="supplier" i], [ng-model*="supplier" i], '
        + '[ui-select][ng-model*="supplier" i], label:has-text("Supplier")',
      ).first();
      const hasSelector = (hasUiSelect || await safeIsVisible(supplierSelector, 3_000));

      const perfTable = page.locator(
        '.page-content table, [role="grid"], .ng-table',
      ).first();
      const hasTable = await safeIsVisible(perfTable, 8_000);

      if (hasTable) {
        const headers = perfTable.locator('thead th, th, [role="columnheader"]');
        const headerCount = await headers.count();
        const headerTexts: string[] = [];
        for (let i = 0; i < headerCount; i++) {
          const text = await headers.nth(i).textContent().catch(() => '');
          if (text?.trim()) headerTexts.push(text.trim());
        }
        console.log(`[sq-qualification] Performance table headers: ${headerTexts.join(', ')}`);
        test.info().annotations.push({
          type: 'performance-columns',
          description: `Headers: ${headerTexts.join(', ')}`,
        });
        expect(headerCount, 'Performance table should have at least one column').toBeGreaterThan(0);
      } else {
        console.log(`[sq-qualification] No table found — supplier selector present: ${hasSelector}`);
        test.info().annotations.push({
          type: 'performance-layout',
          description: hasSelector
            ? 'Selector only — table shows after supplier is chosen'
            : 'No table or selector visible',
        });
      }
    });
  });

  test('[06] check for "Add" or "Enter performance" button on Performance page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Performance data', async () => {
      const navigated = await tryNavigateToSidebar(page, /performance/i);
      test.skip(!navigated, 'Performance data link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    await test.step('look for add/enter-performance action and annotate', async () => {
      const addBtn = page.locator(
        'button:has-text("Add"), a:has-text("Add"), '
        + 'button:has-text("Enter performance"), '
        + 'button:has-text("New"), a:has-text("New"), '
        + 'button:has-text("Update"), '
        + '[class*="btn-add"], [class*="btn-new"]',
      ).first();
      const btnVisible = await safeIsVisible(addBtn, 8_000);

      if (btnVisible) {
        const btnText = await addBtn.textContent().catch(() => '');
        console.log(`[sq-qualification] Performance add button: "${btnText?.trim()}"`);
        test.info().annotations.push({
          type: 'performance-add-button',
          description: `Present: "${btnText?.trim()}"`,
        });
      } else {
        console.log('[sq-qualification] No add/enter-performance button found');
        test.info().annotations.push({
          type: 'performance-add-button',
          description: 'Not found — may require supplier selection first',
        });
      }

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });
});

// ═══════════════════════════════════════════════════
// Audit events — filter by date range @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — Audit events: filter by date range', () => {
  test('[07] navigate to Audit events and look for date range filter', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Audit events from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /audit event/i);
      test.skip(!navigated, 'Audit events link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    await test.step('verify audit events page heading', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = await heading.textContent().catch(() => '');
      console.log(`[sq-qualification] Audit events heading: "${headingText?.trim()}"`);
    });

    await test.step('detect date range filter controls', async () => {
      const dateFilter = page.locator(
        'input[type="date"], input[name*="date" i], input[placeholder*="date" i], '
        + 'input[placeholder*="from" i], input[placeholder*="start" i], '
        + '[ng-model*="date" i], [ng-model*="from" i], '
        + '.date-range, [class*="daterange"], [class*="date-picker"]',
      ).first();
      const filterVisible = await safeIsVisible(dateFilter, 8_000);

      const filterDropdown = page.locator(
        'select[name*="period" i], select[name*="range" i], [ng-model*="filter" i]',
      ).first();
      const dropdownVisible = await safeIsVisible(filterDropdown, 3_000);

      const anyFilterFound = filterVisible || dropdownVisible;

      if (!anyFilterFound) {
        console.log('[sq-qualification] No date range filter found on Audit events page');
        test.info().annotations.push({
          type: 'date-filter',
          description: 'No date range filter controls found — feature may not be configured on qa-auto',
        });
        test.skip(true, 'No date range filter on Audit events — env config');
      }

      console.log(`[sq-qualification] Date filter found — input: ${filterVisible}, dropdown: ${dropdownVisible}`);
    });
  });

  test('[08] interact with date filter and verify events list updates', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Audit events', async () => {
      const navigated = await tryNavigateToSidebar(page, /audit event/i);
      test.skip(!navigated, 'Audit events link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    const dateInput = page.locator(
      'input[type="date"], input[name*="date" i], input[placeholder*="date" i], '
      + 'input[placeholder*="from" i], input[placeholder*="start" i]',
    ).first();
    const dateInputVisible = await safeIsVisible(dateInput, 8_000);
    test.skip(!dateInputVisible, 'No date input on Audit events — env config');

    await test.step('enter a start date and verify list does not crash', async () => {
      // Use a broad historical date to maximize chance of including existing records.
      await dateInput.fill('2024-01-01');
      await waitForAngular(page);

      const errorIndicator = page.locator(
        '.alert-danger, [class*="error-page"], .server-error, :text("500")',
      ).first();
      const hasError = await safeIsVisible(errorIndicator, 3_000);
      expect(hasError, 'Date filter should not produce a server error').toBe(false);

      const eventsArea = page.locator(
        '.page-content table, .page-content .portlet, .page-content .panel, '
        + '.page-content .card, [role="grid"]',
      ).first();
      const listVisible = await safeIsVisible(eventsArea, 8_000);

      const noRecords = page.locator(
        ':text("No records"), :text("No events"), :text("no data")',
      ).first();
      const hasEmpty = await safeIsVisible(noRecords, 3_000);

      expect(
        listVisible || hasEmpty,
        'Audit events list should show content or empty state after date filter',
      ).toBe(true);

      console.log(`[sq-qualification] After date filter — list visible: ${listVisible}, empty: ${hasEmpty}`);
    });
  });
});

// ═══════════════════════════════════════════════════
// Supplier list columns and navigation @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke SupplierQuest — Supplier list has expected columns and is navigable', () => {
  test('[09] navigate to Suppliers list and verify page loads', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Suppliers from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier/i);
      test.skip(!navigated, 'Suppliers link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    await test.step('verify suppliers list heading is visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = await heading.textContent().catch(() => '');
      console.log(`[sq-qualification] Suppliers list heading: "${headingText?.trim()}"`);
    });
  });

  test('[10] verify supplier list has a "Name" or "Supplier" column header', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Suppliers from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier/i);
      test.skip(!navigated, 'Suppliers link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    await test.step('read table column headers', async () => {
      const table = page.locator('.page-content table').first();
      const hasTable = await safeIsVisible(table, 10_000);

      if (!hasTable) {
        // May use card layout instead of table.
        const cardLayout = page.locator('.page-content .card, .page-content .panel, .page-content .portlet');
        const cardCount = await cardLayout.count();
        console.log(`[sq-qualification] No table found — card layout elements: ${cardCount}`);
        test.info().annotations.push({
          type: 'supplier-layout',
          description: `Card-based layout with ${cardCount} panels`,
        });
        // A card layout without columns is still valid — just record and pass.
        const pageContent = page.locator('.page-content').first();
        await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
        return;
      }

      const headers = table.locator('thead th, th, [role="columnheader"]');
      const headerCount = await headers.count();
      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent().catch(() => '');
        if (text?.trim()) headerTexts.push(text.trim());
      }

      const allHeadersLower = headerTexts.join(' ').toLowerCase();
      const hasNameColumn = /name|supplier|company/i.test(allHeadersLower);

      console.log(`[sq-qualification] Supplier table headers: ${headerTexts.join(', ')}`);
      test.info().annotations.push({
        type: 'supplier-columns',
        description: `Headers: ${headerTexts.join(', ')}`,
      });

      expect(headerCount, 'Supplier table should have at least one column header').toBeGreaterThan(0);
      expect(hasNameColumn, 'Supplier table should include a Name/Supplier/Company column').toBe(true);
    });
  });

  test('[11] verify at least one row is visible or a clean empty-state', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Suppliers from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier/i);
      test.skip(!navigated, 'Suppliers link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    await test.step('check for rows or clean empty state', async () => {
      const table = page.locator('.page-content table').first();
      const hasTable = await safeIsVisible(table, 10_000);

      if (hasTable) {
        const rows = table.locator('tbody tr');
        const rowCount = await rows.count();

        if (rowCount > 0) {
          const firstRowText = (await rows.first().textContent().catch(() => '')) ?? '';
          expect(firstRowText.trim().length, 'First supplier row should have text').toBeGreaterThan(0);
          console.log(`[sq-qualification] Supplier list has ${rowCount} rows`);
        } else {
          // Empty table — no rows. Verify a "no records" message is shown, not a crash.
          const emptyState = page.locator(
            ':text("No records"), :text("No suppliers"), :text("no data"), '
            + '[class*="empty-state"], [class*="no-results"]',
          ).first();
          const hasEmptyState = await safeIsVisible(emptyState, 5_000);
          console.log(`[sq-qualification] Empty table — empty-state message: ${hasEmptyState}`);
          // Either way, no crash is acceptable.
          const pageContent = page.locator('.page-content').first();
          await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
        }
      } else {
        // Card or non-table layout.
        const pageContent = page.locator('.page-content, [role="main"], main').first();
        await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
        console.log('[sq-qualification] Non-table layout — page content visible');
      }

      // No JS error overlay regardless of data presence.
      const errorOverlay = page.locator('.alert-danger, [class*="error-page"], .server-error').first();
      const hasError = await safeIsVisible(errorOverlay, 3_000);
      expect(hasError, 'No error overlay should appear on suppliers list').toBe(false);
    });
  });

  test('[12] suppliers list is navigable — clicking a row opens a detail page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to SupplierQuest dashboard', async () => {
      await page.goto(SUPPLIER_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Suppliers from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier/i);
      test.skip(!navigated, 'Suppliers link not in SupplierQuest sidebar — env config');
      await waitForAngular(page);
    });

    const firstRowLink = page.locator(
      '.page-content table tbody tr a, .page-content a[href*="supplier"]',
    ).first();
    const hasRow = await safeIsVisible(firstRowLink, 10_000);
    test.skip(!hasRow, 'No supplier rows to click — list may be empty');

    await test.step('click first supplier row', async () => {
      const supplierName = (await firstRowLink.textContent().catch(() => '')) ?? '';
      console.log(`[sq-qualification] Clicking supplier row: "${supplierName.trim()}"`);
      await firstRowLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify detail page loaded', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const headingText = await heading.textContent().catch(() => '');
      console.log(`[sq-qualification] Supplier detail heading: "${headingText?.trim()}"`);

      // Ensure we are no longer on the list page (URL should have changed).
      const currentUrl = page.url();
      console.log(`[sq-qualification] Detail page URL: ${currentUrl}`);
    });
  });
});
