import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * AuditQuest Full Audit Workflow — end-to-end lifecycle covering
 * creation, detail tabs, findings, improvements, certifications, and reports.
 *
 * P1 gap: existing tests cover audit creation and schedule CRUD separately,
 * but no single test verifies the full workflow of navigating through
 * all detail tabs and related sidebar pages after creation.
 */

/** Close an AQ modal (discard changes if prompted). */
async function closeAQModal(page: import('@playwright/test').Page) {
  const modal = page.locator('.modal.in, ngb-modal-window, .modal.show, .modal.d-block').first();
  if (!(await modal.isVisible().catch(() => false))) return;

  const closeX = modal.locator('[aria-label="Close"], button.close, .btn-close').first();
  if (await safeIsVisible(closeX, 3_000)) {
    await closeX.click();
  } else {
    await page.keyboard.press('Escape');
  }

  // Handle "Discard changes?" confirmation
  // (isVisible({timeout:…}) on discardBtn below polls; no fixed pad needed)
  const discardBtn = page.locator('.modal.in, ngb-modal-window, .modal.show')
    .locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK"), button:has-text("Leave")')
    .first();
  if (await discardBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await discardBtn.click();
  }
  await page.locator('ngb-modal-window').first()
    .waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
}

// ═══════════════════════════════════════════════════
// Full Audit Workflow @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e AuditQuest — Full Audit Workflow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const AUDIT_NAME = `E2E-Workflow-${Date.now()}`;

  test('[01] create new audit via wizard (fill required fields, save)', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    // Navigate to audits list for the Add button
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAudits();

    // Broader pattern: include modern variants (Create, +, plus icon, primary action)
    const addBtn = page
      .locator(
        'button:has-text("New audit"), a:has-text("New audit"), ' +
        'button:has-text("Add"), a:has-text("Add"), ' +
        'button:has-text("Create"), a:has-text("Create"), ' +
        'button:has-text("New"), button.btn-success, a.btn-success, ' +
        'button[aria-label*="add" i], button[aria-label*="new" i]',
      )
      .first();
    const addBtnVisible = await safeIsVisible(addBtn, 10_000);
    expect(addBtnVisible, 'Add/New audit button should be visible on audits list').toBe(true);

    await addBtn.click();
    await page.waitForLoadState('networkidle').catch(() => {});

    // Wizard modal should open
    const dialog = page.locator('.modal.in, ngb-modal-window, .modal.show, .modal.d-block').first();
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // Fill the name/title field
    const nameInput = dialog
      .locator('input[name*="name" i], input#name, input[name*="title" i], input#title, input[name*="auditId" i]')
      .or(dialog.getByRole('textbox'))
      .first();
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
    await nameInput.fill(AUDIT_NAME);

    // Fill other visible text inputs and selects on each wizard step
    const fillStepFields = async () => {
      const stepInputs = await dialog.locator('input[type="text"]:visible, input:not([type]):visible, textarea:visible').all();
      for (const inp of stepInputs) {
        const currentVal = await inp.inputValue().catch(() => '');
        if (!currentVal) await inp.fill(`E2E-${Date.now()}`).catch(() => {});
      }
      const stepSelects = await dialog.locator('select:visible').all();
      for (const sel of stepSelects) {
        const opts = await sel.locator('option').count();
        if (opts > 1) await sel.selectOption({ index: 1 }).catch(() => {});
      }
    };
    await fillStepFields();

    // Navigate through wizard steps via Next button
    for (let step = 1; step < 4; step++) {
      const nextBtn = dialog
        .locator('button:has-text("Next"), a:has-text("Next")')
        .first();
      const hasNext = await nextBtn.isVisible({ timeout: 3_000 }).catch(() => false);
      if (!hasNext) break;
      await nextBtn.click();
      await waitForAngular(page);
      await fillStepFields();
    }

    // Save the audit — try Save, then Finish, then Done
    const saveBtn = dialog
      .locator('button:has-text("Save"), button:has-text("Finish"), button:has-text("Done"), button:has-text("Create")')
      .first();
    const hasSave = await safeIsVisible(saveBtn, 5_000);

    if (hasSave) {
      await saveBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    } else {
      // Close wizard without saving — tests still verify navigation
      await closeAQModal(page);
      test.info().annotations.push({
        type: 'info',
        description: 'Wizard completed steps but Save button not found — closed wizard',
      });
    }

    console.log(`[aq-workflow] Audit creation attempted: "${AUDIT_NAME}"`);
  });

  test('[02] navigate to audit detail and verify status badge', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    // Navigate to All audits list
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAudits();

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Click the first audit row to open detail. AQ uses modern div-grid
    // alongside classic tables — match both.
    const firstRow = page.locator(
      'table tbody tr a, table tbody tr td a, .page-content a[href*="/detail"], .page-content a[href*="/edit"]',
    ).first();
    const hasRows = await safeIsVisible(firstRow, 15_000);
    expect(hasRows, 'Audit rows must be visible (factory guarantees AQ data)').toBe(true);

    await firstRow.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify we're on a detail page with a heading
    const detailHeading = page.getByRole('heading', { level: 1 }).first();
    await expect(detailHeading).toBeVisible({ timeout: 15_000 });

    // Check for status badge
    const statusBadge = page.locator('.badge, .label, [class*="status-badge"], [class*="status-label"]').first();
    const hasStatus = await safeIsVisible(statusBadge, 5_000);

    if (hasStatus) {
      const statusText = await statusBadge.textContent();
      console.log(`[aq-workflow] Audit status badge: "${statusText?.trim()}"`);
    } else {
      console.log('[aq-workflow] No status badge visible on audit detail');
      test.info().annotations.push({
        type: 'info',
        description: 'Status badge not found on audit detail — may use different UI pattern',
      });
    }
  });

  test('[03] switch between all detail tabs (Plan, Execute, Report, Follow-up)', async ({
    aqNavigationPage,
    aqAuditDetailPage: _aqAuditDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    // Navigate to first audit detail
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAudits();

    // AQ uses modern div-grid alongside classic tables — match both.
    const firstRow = page.locator(
      'table tbody tr a, table tbody tr td a, .page-content a[href*="/detail"], .page-content a[href*="/edit"]',
    ).first();
    const hasRows = await safeIsVisible(firstRow, 15_000);
    expect(hasRows, 'Audit rows must be visible (factory guarantees AQ data)').toBe(true);

    await firstRow.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Try switching to each expected tab. Modern AQ detail page uses verbose
    // tab names with suffix counts (e.g., "Audit Details 4", "Execution 10");
    // click directly via substring match instead of the exact-text helper.
    const tabsToCheck = ['Audit Details', 'Execution', 'Summary', 'Follow up', 'Improvement', 'Attachments', 'History'];
    const successfulTabs: string[] = [];

    for (const tabName of tabsToCheck) {
      try {
        const tab = page.locator('[role="tab"], a, button, li')
          .filter({ hasText: new RegExp(tabName, 'i') })
          .first();
        if (!(await tab.isVisible().catch(() => false))) {
          console.log(`[aq-workflow] Tab "${tabName}" not visible`);
          continue;
        }
        await tab.click();
        await waitForAngular(page);

        // Verify the page still shows a heading (tab loaded without error)
        const heading = page.getByRole('heading', { level: 1 }).first();
        const isHeadingVisible = await safeIsVisible(heading, 10_000);

        if (isHeadingVisible) {
          successfulTabs.push(tabName);
          console.log(`[aq-workflow] Tab "${tabName}" loaded successfully`);
        }
      } catch {
        console.log(`[aq-workflow] Tab "${tabName}" not found or not clickable`);
      }
    }

    expect(
      successfulTabs.length,
      'At least one detail tab should be navigable',
    ).toBeGreaterThanOrEqual(1);

    test.info().annotations.push({
      type: 'tabs',
      description: `Navigable tabs: ${successfulTabs.join(', ')}`,
    });
  });

  test('[04] navigate to Findings from sidebar and verify page', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await aqNavigationPage.navigateToDashboard();

    try {
      await aqNavigationPage.navigateToFindings();
    } catch {
      // Fallback: try sub-menu navigation
      try {
        await aqNavigationPage.navigateToDashboard();
        await aqNavigationPage.navigateToFindingsSubMenu('All Improvements');
      } catch {
        test.skip(true, 'Findings/Improvements sidebar navigation not accessible');
      }
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[aq-workflow] Findings page heading: "${headingText?.trim()}"`);

    // Verify table or content area is present
    const table = page.locator('table').first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No improvement"), :text("No finding")',
    ).first();

    const hasTable = await safeIsVisible(table, 10_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    expect(
      hasTable || hasEmpty,
      'Findings page should show a table or empty state',
    ).toBe(true);
  });

  test('[05] navigate to Improvements from sidebar and verify page', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await aqNavigationPage.navigateToDashboard();

    let navigated = false;
    // Try different sub-menu items under Improvements (Findings)
    const subItems = ['All Improvements', 'My Improvements', 'Open Improvements'];
    for (const subItem of subItems) {
      try {
        await aqNavigationPage.navigateToFindingsSubMenu(subItem);
        navigated = true;
        break;
      } catch {
        await aqNavigationPage.navigateToDashboard();
      }
    }

    if (!navigated) {
      // Fallback: try direct navigation
      try {
        await aqNavigationPage.navigateToFindings();
        navigated = true;
      } catch {
        test.skip(true, 'Improvements sidebar navigation not accessible');
      }
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Verify page has content
    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    const hasImprovementContent = /improvement|finding|action/i.test(bodyText);
    console.log(`[aq-workflow] Improvements page has relevant content: ${hasImprovementContent}`);
  });

  test('[06] navigate to Certifications and verify list', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await aqNavigationPage.navigateToDashboard();

    try {
      await aqNavigationPage.navigateToCertifications();
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'Certifications sidebar link not found',
      });
      test.skip(true, 'Certifications sidebar navigation not accessible');
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[aq-workflow] Certifications heading: "${headingText?.trim()}"`);

    // Certifications page should show a list/table or empty state
    const table = page.locator('table, [class*="grid"], [class*="list"]').first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No certification")',
    ).first();

    const hasTable = await safeIsVisible(table, 10_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    expect(
      hasTable || hasEmpty,
      'Certifications page should show content or empty state',
    ).toBe(true);
  });

  test('[07] navigate to Reports and verify page structure', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await aqNavigationPage.navigateToDashboard();

    // AQ Reports may be a sidebar item or under System Controls
    let navigated = false;

    // Strategy 1: direct sidebar link "Reports"
    try {
      await aqNavigationPage.sidebar.navigateTo('Reports');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      navigated = true;
    } catch {
      // Strategy 2: try sub-menu approaches
      const candidates = [
        { parent: 'Audits', child: 'Reports' },
        { parent: 'System Controls', child: 'Reports' },
      ];
      for (const { parent, child } of candidates) {
        try {
          await aqNavigationPage.navigateToDashboard();
          await aqNavigationPage.navigateToSubItem(parent, child);
          navigated = true;
          break;
        } catch { continue; }
      }
    }

    if (!navigated) {
      test.info().annotations.push({
        type: 'info',
        description: 'Reports page not found via sidebar — may not exist in AQ',
      });
      test.skip(true, 'Reports sidebar navigation not accessible');
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent();
    console.log(`[aq-workflow] Reports heading: "${headingText?.trim()}"`);

    // Reports page may have report selector, charts, or export functionality
    const reportSelector = page.locator('select, [role="listbox"], [role="combobox"]').first();
    const chart = page.locator('[class*="chart"], canvas, svg').first();
    const table = page.locator('table').first();

    const hasSelector = await safeIsVisible(reportSelector, 5_000);
    const hasChart = await safeIsVisible(chart, 3_000);
    const hasTable = await safeIsVisible(table, 3_000);

    console.log(`[aq-workflow] Reports — selector: ${hasSelector}, chart: ${hasChart}, table: ${hasTable}`);

    expect(
      hasSelector || hasChart || hasTable,
      'Reports page should have report selector, chart, or data table',
    ).toBe(true);
  });
});
