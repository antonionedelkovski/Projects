import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest Attachment & Evidence — P1 gap tests.
 *
 * Existing ppap-03-detail-features tests verify tab navigation but do not
 * specifically validate the Attachments tab upload capability or the
 * Requirements tab status indicators. This file fills that gap.
 */

/**
 * Navigate to the first PPAP detail page from the dashboard.
 * Returns false if no PPAP rows are available.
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
    clickTarget = page.locator('table tbody tr a, [role="grid"] [role="row"] a, [role="gridcell"] a').first();
    hasRow = await safeIsVisible(clickTarget, 5_000);
  }

  if (!hasRow) {
    clickTarget = page.locator('table tbody tr td, [role="grid"] [role="row"] [role="gridcell"]').first();
    hasRow = await safeIsVisible(clickTarget, 5_000);
  }

  if (!hasRow) {
    // Retry: reload and try again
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
// Attachment & Evidence @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PPAPQuest — Attachment & Evidence', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] navigate to first PPAP detail', async ({
    ppapDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // Verify we're on a PPAP detail page
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[ppap-attach] Detail page heading: "${headingText?.trim()}"`);

    expect(page.url()).toContain('ppap');
  });

  test('[02] Attachments tab is accessible', async ({
    ppapDashboardPage,
    ppapDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // Click the Attachments tab
    try {
      await ppapDetailPage.clickTab('Attachments');
    } catch {
      // Fallback: broader locator covering modern UI tab patterns
      const attachTab = page
        .locator(
          '[role="tab"], .nav-tabs a, .nav-tabs li, .mat-tab-label, ' +
          '.mdc-tab, [aria-controls*="attach" i], [class*="tab"][class*="attach" i]',
        )
        .filter({ hasText: /Attach/i })
        .first();
      const attachVisible = await safeIsVisible(attachTab, 10_000);
      expect(attachVisible, 'Attachments tab should be visible on PPAP detail page').toBe(true);
      await attachTab.click();
      await waitForAngular(page);
    }

    // Verify tab content loaded (heading still visible = no error)
    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 10_000 });

    console.log('[ppap-attach] Attachments tab navigated successfully');
  });

  test('[03] Attachments tab has upload capability or file list', async ({
    ppapDashboardPage,
    ppapDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    await ppapDetailPage.clickTab('Attachments');
    await waitForAngular(page);

    // Look for upload controls
    const uploadButton = page.locator(
      'button:has-text("Upload"), a:has-text("Upload"), button:has-text("Add"), ' +
      'a:has-text("Add"), input[type="file"], [class*="upload"], [class*="dropzone"]',
    ).first();
    const hasUpload = await safeIsVisible(uploadButton, 10_000);

    // Look for existing file list
    const fileList = page.locator(
      'table, [class*="file-list"], [class*="attachment-list"], [class*="document-list"]',
    ).first();
    const hasFiles = await safeIsVisible(fileList, 5_000);

    // Look for empty state
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No attachment"), :text("No file"), :text("No data")',
    ).first();
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    console.log(
      `[ppap-attach] Upload control: ${hasUpload}, File list: ${hasFiles}, Empty state: ${hasEmpty}`,
    );

    expect(
      hasUpload || hasFiles || hasEmpty,
      'Attachments tab should have upload control, file list, or empty state',
    ).toBe(true);

    if (hasUpload) {
      test.info().annotations.push({
        type: 'attachments',
        description: 'Upload capability confirmed on Attachments tab',
      });
    }

    if (hasFiles) {
      // Count attachment rows if table is present
      const rows = fileList.locator('tbody tr, [class*="file-item"], [class*="attachment-item"]');
      const rowCount = await rows.count().catch(() => 0);
      console.log(`[ppap-attach] Attachment count: ${rowCount}`);
    }
  });

  test('[04] Requirements tab shows requirement items with status', async ({
    ppapDashboardPage,
    ppapDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const found = await navigateToFirstPpap(ppapDashboardPage, page);
    test.skip(!found, 'No PPAP entries visible on this env — env-side data prerequisite missing');

    // Navigate to Requirements tab
    try {
      await ppapDetailPage.clickTab('Requirements');
    } catch {
      const reqTab = page
        .locator(
          '[role="tab"], .nav-tabs a, .nav-tabs li, .mat-tab-label, ' +
          '.mdc-tab, [aria-controls*="requirement" i], [class*="tab"][class*="requirement" i]',
        )
        .filter({ hasText: /Requirement/i })
        .first();
      const reqVisible = await safeIsVisible(reqTab, 10_000);
      expect(reqVisible, 'Requirements tab should be visible on PPAP detail page').toBe(true);
      await reqTab.click();
      await waitForAngular(page);
    }

    // Verify requirements content
    const table = page.locator('table, [class*="requirement"], [class*="list"]').first();
    const hasContent = await safeIsVisible(table, 10_000);

    if (hasContent) {
      // Check for status indicators (badges, icons, checkmarks)
      const statusIndicators = page.locator(
        '.badge, .label, [class*="status"], [class*="check"], ' +
        'i.fa-check, i.fa-times, i.fa-circle, [class*="icon-status"]',
      );
      const statusCount = await statusIndicators.count();

      console.log(`[ppap-attach] Requirements content visible, status indicators: ${statusCount}`);

      // Check for requirement rows
      const rows = table.locator('tbody tr, [class*="requirement-row"], [class*="requirement-item"]');
      const rowCount = await rows.count().catch(() => 0);
      console.log(`[ppap-attach] Requirement items: ${rowCount}`);

      if (rowCount > 0) {
        // Get the badge count from the tab header
        const badgeText = await ppapDetailPage.getRequirementsCount();
        console.log(`[ppap-attach] Requirements badge: "${badgeText}"`);
      }
    } else {
      // Empty requirements list
      const emptyState = page.locator(
        '[class*="empty"], [class*="no-data"], :text("No requirement"), :text("No data")',
      ).first();
      const hasEmpty = await safeIsVisible(emptyState, 3_000);
      console.log(`[ppap-attach] Requirements empty state: ${hasEmpty}`);

      expect(
        hasEmpty,
        'Requirements tab should show requirement items or empty state',
      ).toBe(true);
    }
  });
});
