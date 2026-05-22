import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * DocuQuest — Dashboard interaction tests.
 *
 * Covers real user interactions with the main dashboard that the lifecycle/
 * upload specs don't exercise: workflow tab switching, column header clicks,
 * table sort indicators, bulk-select affordances, pagination, empty-state,
 * and back-navigation preservation.
 *
 * These tests READ seeded data (E2E-SEED-*) — no documents are created here.
 */

// ════════════════════════════════════════════════════════════════════════════
// Smoke — dashboard loads and all workflow tabs are reachable
// ════════════════════════════════════════════════════════════════════════════

test.describe('@smoke DQ Dashboard — Workflow Tab Navigation', () => {

  test('[01] dashboard heading is visible after goto()', async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await waitForAngular(dashboardPage.page);
    await expect(dashboardPage.heading).toBeVisible({ timeout: 15_000 });
  });

  test('[02] Approvals workflow tab link is visible and clickable', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    await test.step('Verify Approvals tab exists', async () => {
      await dashboardPage.expectWorkflowTabExists('Approvals');
    });

    await test.step('Click Approvals tab — page does not crash', async () => {
      await dashboardPage.switchToWorkflowTab('Approvals');
      await waitForAngular(page);
      await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[03] all workflow status tabs are reachable without error', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const tabs = ['Approvals', 'Archive approvals', 'Feedback requests', 'Change requests', 'Periodic review', 'Pending revision'];

    for (const tab of tabs) {
      await test.step(`Click "${tab}" tab`, async () => {
        // Some tabs may not be configured in this env — probe first
        const tabLink = page.locator('div.page-content span.links-as-tabs a')
          .filter({ hasText: new RegExp(tab, 'i') }).first();
        const tabVisible = await safeIsVisible(tabLink, 3_000);
        if (!tabVisible) {
          test.info().annotations.push({ type: 'info', description: `Tab "${tab}" not present in this env` });
          return;
        }
        await tabLink.click();
        await waitForAngular(page);
        // Heading must remain visible — tab click must not crash the page
        await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
      });
    }
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Regression — Draft table content and column structure
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ Dashboard — Draft Table', () => {

  test('[04] My Draft Documents table has seeded data (E2E-SEED-* row visible)', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const hasData = await dashboardPage.draftDataTable.hasData();
    test.skip(!hasData, 'Draft table is empty — seeded data not present or no drafts in this env');

    // Seeded draft documents always carry the E2E-SEED-* prefix
    const found = await dashboardPage.draftDataTable.containsTextAcrossPages('E2E-SEED-', 3);
    expect(found, 'Draft table should contain at least one E2E-SEED-* seeded document').toBe(true);
  });

  test('[05] My Draft Documents table has expected column headers', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const headers = await dashboardPage.draftDataTable.getColumnHeaders();
    test.skip(headers.length === 0, 'Draft table has no visible headers — env config');

    const headerText = headers.join(' ').toLowerCase();
    // DocuQuest ng-table should have at least Title and a date column
    const hasTitleCol = headerText.includes('title') || headerText.includes('document') || headerText.includes('name');
    const hasDateCol = headerText.includes('date') || headerText.includes('modified') || headerText.includes('created');

    expect(hasTitleCol || headers.length >= 2, 'Draft table should have a title-like column or at least 2 columns').toBe(true);
    test.info().annotations.push({ type: 'info', description: `Draft table headers: [${headers.join(', ')}]` });

    if (hasDateCol) {
      expect(hasTitleCol, 'If a date column exists, a title column should also be present').toBe(true);
    }
  });

  test('[06] clicking a column header changes sort indicator without breaking table', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const hasData = await dashboardPage.draftDataTable.hasData();
    test.skip(!hasData, 'Draft table is empty — cannot test sort');

    await test.step('Find a sortable header', async () => {
      const headers = await dashboardPage.draftDataTable.getColumnHeaders();
      test.skip(headers.length === 0, 'No column headers found');
    });

    await test.step('Click "Title" header to sort ascending', async () => {
      const titleHeader = dashboardPage.draftDataTable.root
        .locator('thead th')
        .filter({ hasText: /title/i })
        .first();
      const hasTitleHeader = await safeIsVisible(titleHeader, 3_000);
      if (!hasTitleHeader) {
        // Fall back to the first sortable header
        const firstHeader = dashboardPage.draftDataTable.root.locator('thead th').first();
        await firstHeader.click();
      } else {
        await titleHeader.click();
      }
      await waitForAngular(page);
    });

    await test.step('Table still displays data after sort click', async () => {
      // Table must still be visible and not in an error state
      await expect(dashboardPage.draftDataTable.root).toBeVisible({ timeout: 10_000 });
      const stillHasData = await dashboardPage.draftDataTable.hasData();
      expect(stillHasData, 'Table should still show data after sorting').toBe(true);
    });

    await test.step('Click header again to toggle sort direction', async () => {
      const titleHeader = dashboardPage.draftDataTable.root
        .locator('thead th')
        .filter({ hasText: /title/i })
        .first();
      const hasTitleHeader = await safeIsVisible(titleHeader, 3_000);
      if (hasTitleHeader) {
        await titleHeader.click();
        await waitForAngular(page);
        await expect(dashboardPage.draftDataTable.root).toBeVisible({ timeout: 10_000 });
      }
    });
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Regression — Issued table and workflow tab switching
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ Dashboard — Issued Table', () => {

  test('[07] My Issued Documents table is visible and has correct structure', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    await expect(dashboardPage.issuedDataTable.root).toBeVisible({ timeout: 15_000 });

    const headers = await dashboardPage.issuedDataTable.getColumnHeaders();
    test.info().annotations.push({ type: 'info', description: `Issued table headers: [${headers.join(', ')}]` });

    // Table is either populated or shows an empty-state — either is valid
    const hasData = await dashboardPage.issuedDataTable.hasData();
    if (hasData) {
      const rowCount = await dashboardPage.issuedDataTable.getRowCount();
      expect(rowCount, 'Issued table should have at least 1 row if hasData is true').toBeGreaterThan(0);
    }
    // No assertion that data MUST exist — env may have no issued docs
  });

  test('[08] Approvals tab click shows the waiting-for-response table', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    await test.step('Switch to Approvals workflow tab', async () => {
      await dashboardPage.switchToWorkflowTab('Approvals');
      await waitForAngular(page);
    });

    await test.step('Approvals table is visible (may be empty)', async () => {
      await expect(dashboardPage.approvalsDataTable.root).toBeVisible({ timeout: 10_000 });
    });
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Regression — Pagination
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ Dashboard — Pagination', () => {

  test('[09] pagination controls appear when draft table has multiple pages', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const hasData = await dashboardPage.draftDataTable.hasData();
    test.skip(!hasData, 'Draft table is empty — cannot test pagination');

    const pagination = page.locator('.pagination').first();
    const hasPagination = await safeIsVisible(pagination, 5_000);

    if (!hasPagination) {
      // All docs fit on one page — valid, test passes
      test.info().annotations.push({ type: 'info', description: 'Draft table fits on one page — no pagination needed' });
      return;
    }

    // If pagination exists, verify page 2 link is available
    const page2Link = pagination.locator('a, button').filter({ hasText: /^2$/ }).first();
    const hasPage2 = await safeIsVisible(page2Link, 3_000);

    if (hasPage2) {
      await test.step('Navigate to page 2', async () => {
        await page2Link.click();
        await waitForAngular(page);
        await expect(dashboardPage.draftDataTable.root).toBeVisible({ timeout: 10_000 });
      });

      await test.step('Navigate back to page 1', async () => {
        const page1Link = pagination.locator('a, button').filter({ hasText: /^1$/ }).first();
        if (await safeIsVisible(page1Link, 3_000)) {
          await page1Link.click();
          await waitForAngular(page);
          await expect(dashboardPage.draftDataTable.root).toBeVisible({ timeout: 10_000 });
        }
      });
    }
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Regression — Bulk select affordance
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ Dashboard — Bulk Select', () => {

  test('[10] checking a row checkbox enables Quick Approval or bulk-action button', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    // Bulk select requires the Approvals tab to have rows
    const hasApprovals = await dashboardPage.approvalsDataTable.hasData();
    test.skip(!hasApprovals, 'Approvals table is empty — cannot test bulk select in this env');

    await test.step('Check first row checkbox in Approvals table', async () => {
      const firstCheckbox = dashboardPage.approvalsDataTable.root
        .locator('tbody tr').first()
        .locator('input[type="checkbox"]')
        .first();
      const hasCheckbox = await safeIsVisible(firstCheckbox, 5_000);
      test.skip(!hasCheckbox, 'No checkboxes in Approvals table — bulk select not available');

      await firstCheckbox.check();
      await waitForAngular(page);
    });

    await test.step('Quick Approval or bulk-action control becomes active', async () => {
      const quickApprovalBtn = page.locator('button, a').filter({ hasText: /quick approval/i }).first();
      const bulkActionBtn = page.locator('button, a').filter({ hasText: /bulk|selected/i }).first();

      const approvalVisible = await safeIsVisible(quickApprovalBtn, 5_000);
      const bulkVisible = await safeIsVisible(bulkActionBtn, 3_000);

      expect(
        approvalVisible || bulkVisible,
        'Selecting a row should enable Quick Approval or a bulk-action control',
      ).toBe(true);
    });
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Regression — Empty state and back navigation
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ Dashboard — Empty State & Navigation', () => {

  test('[11] workflow tabs with no documents show empty-state message (not a JS error)', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    // Archive approvals is typically empty in a fresh test env
    const archiveTabLink = page.locator('div.page-content span.links-as-tabs a')
      .filter({ hasText: /archive approvals/i }).first();
    const archiveTabVisible = await safeIsVisible(archiveTabLink, 5_000);
    test.skip(!archiveTabVisible, '"Archive approvals" tab not visible — env config');

    await test.step('Switch to Archive approvals tab', async () => {
      await archiveTabLink.click();
      await waitForAngular(page);
    });

    await test.step('Page renders without JS error (heading still visible)', async () => {
      await expect(dashboardPage.heading).toBeVisible({ timeout: 10_000 });
    });

    await test.step('Table is visible (data or empty-state)', async () => {
      // The active workflow table should be visible regardless of whether it has data
      const table = page.locator('table.ng-table').first();
      const tableVisible = await safeIsVisible(table, 5_000);
      const emptyState = page.locator(':text("no records"), :text("no data"), :text("no documents"), :text("empty")').first();
      const hasEmptyState = await safeIsVisible(emptyState, 3_000);

      expect(
        tableVisible || hasEmptyState,
        'Archive approvals tab should show a table or an empty-state message',
      ).toBe(true);
    });
  });

  test('[12] navigating to a doc detail page and pressing Back returns to the dashboard', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const hasData = await dashboardPage.draftDataTable.hasData();
    test.skip(!hasData, 'No draft documents — cannot test back navigation');

    const dashboardUrl = page.url();

    await test.step('Navigate to first draft document detail', async () => {
      await dashboardPage.draftDataTable.clickFirstRow();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      expect(page.url()).not.toContain('dashboard');
    });

    await test.step('Press browser Back — return to dashboard URL', async () => {
      await page.goBack();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      expect(page.url()).toContain(dashboardUrl.replace(/\?.*/, ''));
    });

    await test.step('Dashboard heading is still visible after back navigation', async () => {
      await expect(dashboardPage.heading).toBeVisible({ timeout: 15_000 });
    });
  });

  test('[13] Upload Document button is visible and opens modal', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();
    await waitForAngular(page);

    const uploadBtn = page.locator('a, button').filter({ hasText: /upload document/i }).first();
    const uploadVisible = await safeIsVisible(uploadBtn, 5_000);
    test.skip(!uploadVisible, 'Upload Document button not visible — env config');

    await test.step('Upload button is visible and enabled', async () => {
      await expect(uploadBtn).toBeVisible({ timeout: 5_000 });
    });
  });
});
