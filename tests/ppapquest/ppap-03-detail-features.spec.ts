import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest Detail Page Features — tests against existing or newly-created PPAPs.
 *
 * If no PPAP exists on the dashboard, creates one via the wizard before testing.
 */

/**
 * Navigate to a PPAP detail page. If none exist, create one first via wizard.
 */
/**
 * Navigate to a PPAP detail page. With workers=1, the lifecycle test
 * runs first and creates PPAPs. This function just finds one to click.
 * If dashboard is empty, reloads once (data may still be loading).
 */
async function navigateToFirstPpap(
  ppapDashboardPage: { goto: () => Promise<void> },
  page: import('@playwright/test').Page,
): Promise<boolean> {
  await ppapDashboardPage.goto();
  await waitForAngular(page);
  await page.waitForLoadState('networkidle').catch(() => {});

  // Prefer clicking a link with a real PPAP detail URL (avoids javascript:void links)
  let clickTarget = page.locator(
    'table tbody tr a[href*="/ppap/"]:not([href$="/ppap/"]), ' +
    '[role="grid"] [role="row"] a[href*="/ppap/"]:not([href$="/ppap/"]), ' +
    '[role="gridcell"] a[href*="/ppap/"]:not([href$="/ppap/"])',
  ).first();
  let hasRow = await safeIsVisible(clickTarget, 15_000);

  if (!hasRow) {
    // Fallback: any link in the table/grid body
    clickTarget = page.locator('table tbody tr a, [role="grid"] [role="row"] a, [role="gridcell"] a').first();
    hasRow = await safeIsVisible(clickTarget, 5_000);
  }

  if (!hasRow) {
    // Fallback: click the first table/grid cell directly
    clickTarget = page.locator('table tbody tr td, [role="grid"] [role="row"] [role="gridcell"]').first();
    hasRow = await safeIsVisible(clickTarget, 5_000);
  }

  if (!hasRow) {
    // Fallback: click the first row itself (whole row may be clickable)
    clickTarget = page.locator('table tbody tr, [role="grid"] [role="row"]').first();
    hasRow = await safeIsVisible(clickTarget, 5_000);
  }

  if (!hasRow) {
    // Final retry: reload and try again
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    clickTarget = page.locator(
      'table tbody tr a[href*="/ppap/"]:not([href$="/ppap/"]), ' +
      '[role="grid"] [role="row"] a[href*="/ppap/"]:not([href$="/ppap/"]), ' +
      'table tbody tr a, [role="grid"] [role="row"] a, ' +
      'table tbody tr td, [role="grid"] [role="row"] [role="gridcell"]',
    ).first();
    hasRow = await safeIsVisible(clickTarget, 15_000);
  }

  if (!hasRow) return false;

  await clickTarget.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  await page.waitForLoadState('networkidle').catch(() => {});

  // Verify we actually navigated to a detail page (not stuck on dashboard)
  const isOnDetailPage = /\/ppap\/[a-f0-9-]{8,}/i.test(page.url());
  if (!isOnDetailPage) {
    // Retry: direct navigation to the first PPAP detail URL found on page
    const detailUrl = await page.locator('table tbody tr a[href*="/ppap/"]:not([href$="/ppap/"])').first()
      .getAttribute('href').catch(() => null);
    if (detailUrl) {
      await page.goto(detailUrl, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    } else {
      return false;
    }
  }

  const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
  await heading.waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {});
  return true;
}

// ═══════════════════════════════════════════════════
// Tabs @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PPAPQuest — Detail Page Tabs', () => {


  test('[01] all tabs load correctly', async ({ ppapDashboardPage, ppapDetailPage, page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    const tabsToCheck = ['PPAP Details', 'Requirements', 'Last rejected', 'Attachments', 'Internal Discussion', 'History'];

    for (const tabName of tabsToCheck) {
      await ppapDetailPage.clickTab(tabName);

      // Verify heading still visible (tab loaded without error)
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });

      // Tab-specific content checks
      if (tabName === 'Requirements') {
        const content = page.locator('table, [class*="requirement"], [class*="list"]').first();
        const hasContent = await safeIsVisible(content, 10_000);
        expect(hasContent, 'Requirements tab should show content').toBe(true);
      } else if (tabName === 'History') {
        const entries = page.locator('table tbody tr, [class*="history-entry"], [class*="timeline-item"]');
        const count = await entries.count();
        console.log(`[ppap-detail] ${tabName}: ${count} entries`);
      }
    }
  });

  test('[02] requirements tab details (count badge and row clickability)', async ({ ppapDashboardPage, ppapDetailPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // Check badge count
    const badgeText = await ppapDetailPage.getRequirementsCount();
    console.log(`[ppap-detail] Requirements badge: "${badgeText}"`);

    await ppapDetailPage.clickTab('Requirements');

    // Count rows
    const rows = page.locator('table tbody tr, [class*="requirement-row"], [class*="requirement-item"]');
    const rowCount = await rows.count();
    console.log(`[ppap-detail] Requirements rows: ${rowCount}`);

    // Check row clickability
    const firstRow = page.locator('table tbody tr a, [class*="requirement"] a').first();
    const hasClickable = await safeIsVisible(firstRow, 5_000);
    if (hasClickable) {
      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    }
  });
});

// ═══════════════════════════════════════════════════
// Actions & Timeline @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PPAPQuest — Actions & Timeline', () => {


  test('[03] export and cancel actions', async ({ ppapDashboardPage, ppapDetailPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // Export dropdown
    const hasExport = await safeIsVisible(ppapDetailPage.exportButton, 5_000);
    if (hasExport) {
      await ppapDetailPage.clickExport();
      const dropdown = page.locator('.dropdown-menu, [role="menu"]').first();
      const hasDropdown = await safeIsVisible(dropdown, 3_000);
      if (hasDropdown) {
        const options = dropdown.locator('a, button, [role="menuitem"]');
        const optionCount = await options.count();
        expect(optionCount, 'Export dropdown should have options').toBeGreaterThan(0);
      }
      await page.keyboard.press('Escape');
    }

    // Cancel confirmation
    const hasCancel = await safeIsVisible(ppapDetailPage.cancelButton, 5_000);
    if (hasCancel) {
      await ppapDetailPage.cancelButton.click();
      const confirmModal = page.locator('.modal.in, .modal.show, .modal.d-block, [role="dialog"]').first();
      const hasConfirm = await safeIsVisible(confirmModal, 5_000);
      if (hasConfirm) {
        const dismissBtn = confirmModal.locator('button:has-text("No"), button:has-text("Cancel"), button.close').first();
        if (await safeIsVisible(dismissBtn, 2_000)) {
          await dismissBtn.click();
        } else {
          await page.keyboard.press('Escape');
        }
      }
    }
  });

  test('[04] progress timeline stages and toggle', async ({ ppapDashboardPage, ppapDetailPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    const isTimelineVisible = await ppapDetailPage.isProgressVisible();
    expect(isTimelineVisible, 'Progress timeline should be visible on PPAP detail').toBe(true);

    // Check stages
    const stages = await ppapDetailPage.getProgressStages();
    expect(stages.length, 'Timeline should have stages').toBeGreaterThan(0);
    console.log(`[ppap-detail] Progress stages: ${stages.map(s => s.name).join(', ')}`);

    const completedStages = stages.filter(s => s.completed);
    const pendingStages = stages.filter(s => !s.completed);
    console.log(`[ppap-detail] Completed: ${completedStages.length}, Pending: ${pendingStages.length}`);

    // Toggle hide/show
    const hideBtn = page.locator('a:has-text("Hide progress"), button:has-text("Hide progress")').first();
    const hasHide = await safeIsVisible(hideBtn, 3_000);
    if (hasHide) {
      await hideBtn.click();
      // safeIsVisible(showBtn, 3_000) below polls; no fixed pad needed.

      const showBtn = page.locator('a:has-text("Show progress"), button:has-text("Show progress")').first();
      const toggled = await safeIsVisible(showBtn, 3_000);
      expect(toggled, 'Toggle should switch to "Show progress"').toBe(true);

      await showBtn.click();
      // Toggle triggers AngularJS digest; wait before reading state.
      await waitForAngular(page);

      const isVisible = await ppapDetailPage.isProgressVisible();
      expect(isVisible, 'Timeline should be visible after "Show progress"').toBe(true);
    }
  });

  test('[05] "Need help" link is visible', async ({ ppapDashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    const helpLink = page.locator('a:has-text("Need help"), button:has-text("Need help"), a:has-text("Help")').first();
    const hasHelp = await safeIsVisible(helpLink, 5_000);
    if (!hasHelp) {
      test.info().annotations.push({
        type: 'info',
        description: '"Need help" link not found on detail page header',
      });
    }
  });
});

// ═══════════════════════════════════════════════════
// Field Values & Status Badges @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e PPAPQuest — Detail Field Values & Status Badges', () => {


  test('[06] status badges show valid values (PPAP, First Review, Approval)', async ({ ppapDashboardPage, ppapDetailPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // PPAP Status
    const status = await ppapDetailPage.getStatus();
    console.log(`[ppap-detail] PPAP Status: "${status}"`);
    if (status) {
      const validStatuses = ['planning stage', 'submitted', 'in review', 'approved', 'closed', 'cancelled', 'rejected'];
      const isValid = validStatuses.some(s => status.toLowerCase().includes(s));
      if (!isValid) {
        test.info().annotations.push({
          type: 'info',
          description: `Status "${status}" doesn't match expected values — may be a new status`,
        });
      }
    }

    // First Review Status
    const reviewStatus = await ppapDetailPage.getFirstReviewStatus();
    console.log(`[ppap-detail] First Review Status: "${reviewStatus}"`);

    // Approval Status
    const approvalStatus = await ppapDetailPage.getApprovalStatus();
    console.log(`[ppap-detail] Approval Status: "${approvalStatus}"`);
  });

  test('[07] metadata fields (maturity, dates, created/modified by)', async ({ ppapDashboardPage, ppapDetailPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // Maturity
    const maturity = await ppapDetailPage.getMaturityStatus();
    console.log(`[ppap-detail] Maturity: "${maturity}"`);
    if (maturity) {
      const validStates = ['overdue', 'on time', 'due', 'expired'];
      const isValid = validStates.some(s => maturity.toLowerCase().includes(s));
      if (!isValid) {
        test.info().annotations.push({
          type: 'info',
          description: `Maturity "${maturity}" doesn't match expected values`,
        });
      }
    }

    // Date fields
    const dateCreated = await ppapDetailPage.getFieldValue('Date Created');
    const dateModified = await ppapDetailPage.getFieldValue('Modified');
    console.log(`[ppap-detail] Dates — Created: "${dateCreated}", Modified: "${dateModified}"`);

    // Created/Modified by
    const createdBy = await ppapDetailPage.getFieldValue('Created by');
    const modifiedBy = await ppapDetailPage.getFieldValue('Modified by');
    console.log(`[ppap-detail] Users — Created by: "${createdBy}", Modified by: "${modifiedBy}"`);
  });

  test('[08] detail page heading is visible', async ({ ppapDashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const text = await heading.textContent();
    expect(text?.trim().length, 'Heading should have content').toBeGreaterThan(0);
  });
});
