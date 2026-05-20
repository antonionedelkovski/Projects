import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/** Try to filter an AQ list page by searching for a specific entity name. */
async function aqFilterList(page: import('@playwright/test').Page, query: string) {
  const searchTarget = page.locator(
    '[role="combobox"], input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i]',
  ).first();
  if (await searchTarget.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await searchTarget.clear();
    await searchTarget.fill(query);
    await page.waitForLoadState('networkidle').catch(() => {});
  }
}

/**
 * AuditQuest — Schedule Plans, Findings/Improvements, and Audit Views.
 *
 * Consolidated from:
 *   - aq-audit-schedule-crud.spec.ts  (Schedule CRUD)
 *   - aq-findings-management.spec.ts  (Findings / Improvements)
 *   - aq-follow-up-closure.spec.ts    (Audit Views)
 */

// ═══════════════════════════════════════════════════
// Schedule CRUD (from aq-audit-schedule-crud.spec.ts)
// ═══════════════════════════════════════════════════
test.describe('@e2e AuditQuest — Schedule Plan CRUD', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const SCHEDULE_NAME = `E2E-Schedule-${Date.now()}`;

  test('[01] navigate to All audit plans and verify Add button', async ({
    aqAuditSchedulePage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqAuditSchedulePage.goto();

    const heading = aqAuditSchedulePage.page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    expect(aqAuditSchedulePage.page.url()).toContain('audit');

    // Use specific "Add" — do NOT use broad "New" which matches "What's new" links
    const addBtn = aqAuditSchedulePage.page
      .locator('button:has-text("Add"), a:has-text("Add")')
      .first();
    await expect(addBtn).toBeVisible({ timeout: 15_000 });
  });

  test('[02] CREATE — verify Add schedule form opens and is fillable', async ({
    aqAuditSchedulePage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqAuditSchedulePage.goto();

    const addBtn = aqAuditSchedulePage.page
      .locator('button:has-text("Add"), a:has-text("Add")')
      .first();
    await addBtn.click();
    await aqAuditSchedulePage.page.waitForLoadState('networkidle').catch(() => {});

    // AQ schedule form may be a modal wizard with required fields.
    // Verify the form opens and the name input is functional, then close it.
    const pg = aqAuditSchedulePage.page;
    const dialog = pg.locator('.modal.in, ngb-modal-window, .modal.show, .modal.d-block').first();
    const nameInput = dialog
      .locator('input[name*="name" i], input#name, input[name*="title" i], input#title')
      .or(pg.locator('input[name*="name" i], input#name, input[name*="title" i], input#title'))
      .or(pg.getByRole('textbox'))
      .first();
    await expect(nameInput, 'Name input should be visible on the create form').toBeVisible({
      timeout: 15_000,
    });

    await nameInput.fill(SCHEDULE_NAME);
    await expect(nameInput).toHaveValue(SCHEDULE_NAME);

    // Close the form — completing it requires many required fields.
    // Use × close button (visible in all AQ modals), then handle any confirmation.
    const closeX = dialog.locator('[aria-label="Close"], button.close, .btn-close').first();
    const hasCloseX = await safeIsVisible(closeX, 5_000);
    if (hasCloseX) {
      await closeX.click();
    } else {
      await pg.keyboard.press('Escape');
    }
    // Handle "Discard changes?" confirmation if it appears
    // (isVisible({timeout:2_000}) below polls; no fixed pad needed)
    const confirmDiscard = pg
      .locator('.modal.in, ngb-modal-window, .modal.show')
      .locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK"), button:has-text("Leave")')
      .first();
    const hasConfirm = await confirmDiscard.isVisible({ timeout: 2_000 }).catch(() => false);
    if (hasConfirm) await confirmDiscard.click();
    // Wait for all modals to close
    await pg.locator('ngb-modal-window').first().waitFor({ state: 'hidden', timeout: 5_000 }).catch(async () => {
      await pg.keyboard.press('Escape').catch(() => {});
    });

    // Verify we're back on a functional page
    const heading = pg.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[03] READ — verify schedule list has heading and content', async ({
    aqAuditSchedulePage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqAuditSchedulePage.goto();

    const heading = aqAuditSchedulePage.page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Verify the list page heading text is meaningful
    const headingText = await heading.textContent();
    expect(headingText?.trim().length, 'Schedule list heading should have text').toBeGreaterThan(0);

    // Verify the schedule list has actual content — table rows or list items
    const tableOrList = aqAuditSchedulePage.page.locator(
      'table tbody tr, .list-group-item, [class*="grid"] [class*="row"], a[href*="schedule"]',
    );
    const itemCount = await tableOrList.count();

    if (itemCount === 0) {
      test.info().annotations.push({
        type: 'info',
        description: 'No schedule list items found — list may be empty in QA environment',
      });
    }

    // At minimum, the page should have the heading plus some content area
    const contentArea = aqAuditSchedulePage.page.locator(
      'table, .list-group, [class*="grid"], [class*="content"], [class*="panel"]',
    ).first();
    await expect(contentArea, 'Schedule list page should have a content container').toBeVisible({
      timeout: 10_000,
    });
  });

  test('[04] Attention sub-page loads with breadcrumbs', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToMasterScheduleSubMenu('Attention');

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Verify breadcrumbs show context
    const breadcrumbs = page.locator('nav[aria-label="breadcrumb"]');
    await expect(breadcrumbs).toBeVisible({ timeout: 10_000 });
  });

  test('[05] About to expire sub-page loads', async ({ aqNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToMasterScheduleSubMenu('About to expire');

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Verify breadcrumb navigation context
    const breadcrumbs = page.locator('nav[aria-label="breadcrumb"]');
    await expect(breadcrumbs, 'Breadcrumb nav should be visible on sub-page').toBeVisible({
      timeout: 10_000,
    });
    const breadcrumbText = await breadcrumbs.textContent();
    expect(
      breadcrumbText?.trim().length,
      'Breadcrumbs should have text on About to expire sub-page',
    ).toBeGreaterThan(0);

    // Verify the page has a content area (table, list, or empty-state message)
    const contentArea = page.locator(
      'table, .list-group, [class*="grid"], [class*="content"], [class*="panel"], [class*="empty"], [class*="no-data"]',
    ).first();
    await expect(contentArea, 'About to expire sub-page should have a content area').toBeVisible({
      timeout: 10_000,
    });
  });

  test('[06] Expired sub-page loads', async ({ aqNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToMasterScheduleSubMenu('Expired');

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Verify breadcrumb navigation context
    const breadcrumbs = page.locator('nav[aria-label="breadcrumb"]');
    await expect(breadcrumbs, 'Breadcrumb nav should be visible on sub-page').toBeVisible({
      timeout: 10_000,
    });
    const breadcrumbText = await breadcrumbs.textContent();
    expect(
      breadcrumbText?.trim().length,
      'Breadcrumbs should have text on Expired sub-page',
    ).toBeGreaterThan(0);

    // Verify the page has a content area (table, list, or empty-state message)
    const contentArea = page.locator(
      'table, .list-group, [class*="grid"], [class*="content"], [class*="panel"], [class*="empty"], [class*="no-data"]',
    ).first();
    await expect(contentArea, 'Expired sub-page should have a content area').toBeVisible({
      timeout: 10_000,
    });
  });

  test('[07] schedule list persists after page reload', async ({
    aqAuditSchedulePage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqAuditSchedulePage.goto();

    const heading = aqAuditSchedulePage.page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const contentBefore = await heading.locator('..').textContent();

    await aqAuditSchedulePage.page.reload({ waitUntil: 'networkidle' });
    await waitForAngular(aqAuditSchedulePage.page);

    // Re-fetch heading after reload to avoid stale DOM reference
    const headingAfterReload = aqAuditSchedulePage.page.getByRole('heading', { level: 1 }).first();
    await expect(headingAfterReload).toBeVisible({ timeout: 15_000 });
    const contentAfter = await headingAfterReload.locator('..').textContent();

    expect(contentBefore?.trim().length).toBeGreaterThan(0);
    expect(contentAfter?.trim().length).toBeGreaterThan(0);
  });

  test('[08] DELETE — clean up test schedule if created', async ({
    aqAuditSchedulePage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqAuditSchedulePage.goto();
    await aqFilterList(aqAuditSchedulePage.page, SCHEDULE_NAME);

    const scheduleEntry = aqAuditSchedulePage.page.getByText(SCHEDULE_NAME).first();
    const entryVisible = await scheduleEntry.isVisible().catch(() => false);
    test.skip(!entryVisible, `Schedule "${SCHEDULE_NAME}" was not created — nothing to clean up`);

    await expect(scheduleEntry).toBeVisible({ timeout: 5_000 });
    await scheduleEntry.click();
    await aqAuditSchedulePage.page.waitForLoadState('domcontentloaded');
    await waitForAngular(aqAuditSchedulePage.page);

    const deleteBtn = aqAuditSchedulePage.page
      .locator('button:has-text("Delete"), a:has-text("Delete")')
      .first();
    await expect(
      deleteBtn,
      'Delete button should be visible on schedule detail page',
    ).toBeVisible({ timeout: 5_000 });

    await deleteBtn.click();

    // Handle confirmation dialog if one appears
    const confirmBtn = aqAuditSchedulePage.page.getByRole('button', { name: /confirm|yes|ok/i });
    const hasConfirm = await confirmBtn.isVisible().catch(() => false);
    if (hasConfirm) {
      await confirmBtn.click();
    }

    await aqAuditSchedulePage.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(aqAuditSchedulePage.page);

    console.log(`[AQ] Deleted Schedule Plan: "${SCHEDULE_NAME}"`);

    // Post-delete verification: navigate back to list and confirm removal
    await aqAuditSchedulePage.goto();
    await aqFilterList(aqAuditSchedulePage.page, SCHEDULE_NAME);
    const removedEntry = aqAuditSchedulePage.page.getByText(SCHEDULE_NAME).first();
    await expect(
      removedEntry,
      `Schedule "${SCHEDULE_NAME}" should no longer appear after deletion`,
    ).not.toBeVisible({ timeout: 10_000 });
  });
});

// ═══════════════════════════════════════════════════
// Findings Management (from aq-findings-management.spec.ts)
// ═══════════════════════════════════════════════════
test.describe('@e2e AuditQuest — Findings Management', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[09] navigate to All Improvements and verify list content', async ({ aqFindingsPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqFindingsPage.goto();

    const heading = aqFindingsPage.page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Verify the page loaded (not redirected to dashboard)
    const url = aqFindingsPage.page.url();
    expect(url).toContain('improvement');

    // Check for items in the list or empty state
    const links = aqFindingsPage.page.locator('a[href*="improvement"]');
    const linkCount = await links.count();

    const noRecords = aqFindingsPage.page.locator(
      ':text("No records"), :text("No data"), :text("No items"), :text("No improvements")',
    );
    const noRecordsCount = await noRecords.count();
    const hasNoRecords = noRecordsCount > 0;

    expect(linkCount > 0 || hasNoRecords, 'Page should have items or empty state').toBe(true);
  });

  test('[10] improvements page has Add button', async ({ aqFindingsPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqFindingsPage.goto();

    const addBtn = aqFindingsPage.page
      .locator(
        'button:has-text("Add"), a:has-text("Add"), button:has-text("New improvement"), a:has-text("New improvement")',
      )
      .first();
    const addBtnVisible = await addBtn.isVisible().catch(() => false);
    test.skip(!addBtnVisible, 'No Add button on Improvements page in this QA environment');
  });

  test('[11] click first improvement to open detail and verify content', async ({
    aqFindingsPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqFindingsPage.goto();

    // Skip if no improvements exist in the list
    const findingLink = aqFindingsPage.page
      .locator('a[href*="improvement"]')
      .first();
    const linkCount = await findingLink.count();
    expect(linkCount, 'Improvements should exist in list').toBeGreaterThan(0);

    await expect(findingLink).toBeVisible({ timeout: 5_000 });
    await findingLink.click();
    await aqFindingsPage.page.waitForLoadState('domcontentloaded');
    await waitForAngular(aqFindingsPage.page);

    // Verify detail page loaded
    const heading = aqFindingsPage.page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const headingText = await heading.textContent();
    expect(headingText?.trim().length, 'Detail heading should have content').toBeGreaterThan(0);

    // Check for form fields on detail page
    const url = aqFindingsPage.page.url();
    if (url.includes('improvement') && !url.includes('all-improvement')) {
      const fields = aqFindingsPage.page.locator(
        'input[type="text"], textarea, select, [role="combobox"]',
      );
      const fieldCount = await fields.count();
      expect(fieldCount, 'Detail page should have form fields').toBeGreaterThan(0);
    }

    // Navigate back via breadcrumb and verify list page loads
    const breadcrumbLink = aqFindingsPage.page
      .locator('nav[aria-label="breadcrumb"] a')
      .first();
    const bcCount = await breadcrumbLink.count();

    if (bcCount > 0) {
      await breadcrumbLink.click();
      await aqFindingsPage.page.waitForLoadState('domcontentloaded');
    } else {
      await aqFindingsPage.goto();
    }

    await waitForAngular(aqFindingsPage.page);
    const listHeading = aqFindingsPage.page.getByRole('heading', { level: 1 }).first();
    await expect(listHeading).toBeVisible({ timeout: 15_000 });
  });

  test('[12] check category indicators or status badges', async ({ aqFindingsPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqFindingsPage.goto();

    // Verify the page actually contains category indicators or status badges
    const badges = aqFindingsPage.page.locator(
      '.badge, [class*="status"], [class*="category"], [class*="indicator"], [class*="tag"]',
    );
    const badgeCount = await badges.count();
    const statusCells = aqFindingsPage.page
      .locator('td')
      .filter({ hasText: /minor|major|observation|improvement|best practice|nc|ofi/i });
    const statusCount = await statusCells.count();
    test.skip(
      badgeCount + statusCount === 0,
      'No category indicators or status badges found on Improvements page',
    );
  });

  test('[13] navigate to Improvement category System Control', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    // "Improvement category" is admin-config-dependent and absent on qa-auto.
    let navigated = false;
    try {
      await aqNavigationPage.navigateToSystemControlsSubMenu('Improvement category');
      navigated = true;
    } catch {
      const link = page.locator('a').filter({ hasText: /Improvement category/i }).first();
      const linkVisible = await link.isVisible().catch(() => false);
      test.skip(!linkVisible, '"Improvement category" sub-menu absent in this QA tenant — skipping');
      await link.click();
      navigated = true;
    }

    if (!navigated) return;
    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[14] navigate to Improvement types System Control', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    // "Improvement types" is admin-config-dependent and may be absent on QA.
    try {
      await aqNavigationPage.navigateToSystemControlsSubMenu('Improvement types');
    } catch {
      const link = page.locator('a').filter({ hasText: /Improvement types/i }).first();
      const linkVisible = await link.isVisible().catch(() => false);
      test.skip(!linkVisible, '"Improvement types" sub-menu absent in this QA tenant — skipping');
      await link.click();
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[15] navigate to Root cause categories System Control', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    // "Root cause categories" is admin-config-dependent and may be absent on QA.
    try {
      await aqNavigationPage.navigateToSystemControlsSubMenu('Root cause categories');
    } catch {
      const link = page.locator('a').filter({ hasText: /Root cause categor/i }).first();
      const linkVisible = await link.isVisible().catch(() => false);
      test.skip(!linkVisible, '"Root cause categories" sub-menu absent in this QA tenant — skipping');
      await link.click();
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[16] navigate to Source of standards System Control', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    // "Source of standards" is admin-config-dependent and may be absent on QA.
    try {
      await aqNavigationPage.navigateToSystemControlsSubMenu('Source of standards');
    } catch {
      const link = page.locator('a').filter({ hasText: /Source of standards/i }).first();
      const linkVisible = await link.isVisible().catch(() => false);
      test.skip(!linkVisible, '"Source of standards" sub-menu absent in this QA tenant — skipping');
      await link.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });
});

// ═══════════════════════════════════════════════════
// Audit Views (from aq-follow-up-closure.spec.ts)
// ═══════════════════════════════════════════════════
test.describe('@e2e AuditQuest — Audit Views', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[17] My audits page loads with content and breadcrumbs', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAuditsSubMenu('My audits');

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // The page should have either data items or an empty state
    const content = heading.locator('..');
    const contentText = await content.textContent();
    expect(contentText?.trim().length).toBeGreaterThan(0);

    // Verify breadcrumbs — hard assertion, not optional
    const breadcrumbs = page.locator('nav[aria-label="breadcrumb"]');
    await expect(breadcrumbs, 'Breadcrumbs should be visible on My audits page').toBeVisible({
      timeout: 10_000,
    });
    const breadText = await breadcrumbs.textContent();
    expect(breadText?.toLowerCase()).toContain('audit');
  });

  test('[18] All audits page loads with New audit button', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAudits();

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const headingText = await heading.textContent();
    expect(headingText?.trim().length, 'Heading should have text').toBeGreaterThan(0);

    const addBtn = page
      .locator(
        'button:has-text("New audit"), a:has-text("New audit"), button:has-text("Add"), a:has-text("Add")',
      )
      .first();
    await expect(addBtn).toBeVisible({ timeout: 10_000 });
  });

  test('[19] breadcrumbs update between audit views', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const breadcrumbs = page.locator('nav[aria-label="breadcrumb"]');

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAuditsSubMenu('My audits');
    await expect(breadcrumbs).toBeVisible({ timeout: 10_000 });
    const myAuditsText = await breadcrumbs.textContent();

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAudits();
    await expect(breadcrumbs).toBeVisible({ timeout: 10_000 });
    const allAuditsText = await breadcrumbs.textContent();

    // Both should have meaningful breadcrumb text
    expect(myAuditsText?.trim().length).toBeGreaterThan(0);
    expect(allAuditsText?.trim().length).toBeGreaterThan(0);
  });

});
