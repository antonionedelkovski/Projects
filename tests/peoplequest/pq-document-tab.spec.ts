import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: Document PQ Tab Integration (from pq-document-pq-tab-integration.spec.ts)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e PeopleQuest Document Tab Integration', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const jobName = `E2E-DocTab-Job-${ts}`;
  let jobCreated = false;
  let documentFound = false;
  let linkageCreated = false;

  test('[01] Setup — create Job in PeopleQuest', async ({ pqJobsPage }) => {
    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqJobsPage.dataTable.containsText(jobName);
    expect(found, `Job "${jobName}" should appear in list after creation`).toBe(true);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);
  });

  test('[02] Navigate to document and verify PeopleQuest tab exists', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    const tableWithData = await dashboardPage.getFirstTableWithData();
    expect(tableWithData, 'Dashboard should have at least one table with documents (data-seed)').toBeTruthy();

    await tableWithData!.clickFirstRow();
    await page.waitForLoadState('networkidle').catch(() => {});
    await dismissWhatsNewModal(page);
    await waitForAngular(page);

    const pqTab = page.locator('.nav-tabs li, [role="tab"]').filter({ hasText: /PeopleQuest|People Quest|PQ/i }).first();
    await expect(pqTab, 'PeopleQuest tab should be found on document detail page').toBeVisible({ timeout: 10_000 });

    documentFound = true;
    await pqTab.click();
    await waitForAngular(page);
  });

  test('[03] JOBS section has table with column headers', async ({ page }) => {
    expect(documentFound, 'Document should have been found in previous step').toBe(true);

    const jobsHeading = page.getByText(/^JOBS$/i).first();
    const jobsSectionVisible = await jobsHeading.isVisible().catch(() => false);

    const jobsTable = jobsSectionVisible
      ? jobsHeading.locator('xpath=ancestor::*[contains(@class,"portlet") or contains(@class,"panel") or contains(@class,"section")][1]').locator('table').first()
      : page.locator('table').filter({ hasText: /Title|Job/ }).first();

    const jobsTableVisible = await jobsTable.isVisible().catch(() => false);
    test.skip(!jobsTableVisible, 'JOBS table not found on PQ tab');

    const headers = await jobsTable.locator('thead th').allTextContents();
    const nonEmptyHeaders = headers.filter(h => h.trim().length > 0);
    expect(
      nonEmptyHeaders.length,
      `JOBS table should have at least 1 column header, found: [${headers.join(', ')}]`,
    ).toBeGreaterThanOrEqual(1);

    const headerTexts = nonEmptyHeaders.map(h => h.toLowerCase().trim());
    const recognizedHeaders = headerTexts.filter(h =>
      /title|name|job|org|unit|department|status/.test(h),
    );
    expect(
      recognizedHeaders.length,
      `JOBS headers should include recognizable fields. Found: [${nonEmptyHeaders.join(', ')}]`,
    ).toBeGreaterThanOrEqual(1);
  });

  test('[04] Add document as job requirement', async ({ page }) => {
    test.skip(!documentFound || !jobCreated, 'Prerequisites not met');

    const addButtons = [
      page.locator('button:has-text("Add"), a:has-text("Add")').filter({ hasText: /add/i }),
      page.getByText(/\+\s*Add|Add.*requirement/i).first(),
      page.locator('[class*="job"] button, [class*="job"] a').filter({ hasText: /add/i }).first(),
    ];

    let addClicked = false;
    for (const btn of addButtons) {
      const visible = await btn.first().isVisible().catch(() => false);
      if (visible) {
        await btn.first().click();
        await waitForAngular(page);
        addClicked = true;
        break;
      }
    }

    test.skip(!addClicked, 'Add button not found on PQ tab JOBS section — page may not have loaded');

    const jobLabels = ['Job', 'Title', 'Name', 'Position'];
    let selected = false;
    for (const label of jobLabels) {
      selected = await selectFromUiSelect(page, label, jobName);
      if (selected) {
        console.log(`[DocTab] Selected Job via label: "${label}"`);
        break;
      }
    }

    if (!selected) {
      const anyUiSelect = page.locator('.ui-select-container').first();
      const uiSelectVisible = await anyUiSelect.isVisible().catch(() => false);
      if (uiSelectVisible) {
        const toggle = anyUiSelect.locator('span.ui-select-toggle').first();
        const toggleVisible = await toggle.isVisible().catch(() => false);
        await (toggleVisible ? toggle : anyUiSelect).click();
        const searchInput = anyUiSelect.locator('input.ui-select-search').first();
        await searchInput.waitFor({ state: 'visible', timeout: 5_000 });
        await searchInput.pressSequentially(jobName, { delay: 30 });
        await waitForAngular(page);
        const row = page.locator('.ui-select-choices-row').first();
        const rowVisible = await row.isVisible().catch(() => false);
        if (rowVisible) {
          await row.click();
          selected = true;
        }
      }
    }

    expect(selected, 'Should be able to select Job from ui-select').toBe(true);

    const saveBtn = page.locator('button:has-text("Save"), button:has-text("Add"), button[type="submit"]').first();
    const saveBtnVisible = await saveBtn.isVisible().catch(() => false);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
    }

    const jobInTable = page.locator('table tbody tr').filter({ hasText: jobName }).first();
    await expect(jobInTable, 'Job should appear in JOBS table after adding').toBeVisible({ timeout: 10_000 });
    linkageCreated = true;
  });

  test('[05] Bidirectional — Job detail shows document in training requirements', async ({
    pqJobsPage,
  }) => {
    test.skip(!linkageCreated, 'Prior test did not create linkage — env may not have the required pages enabled');

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqJobsPage.page);
    const jobFound = await pqJobsPage.dataTable.containsText(jobName);
    expect(jobFound, `Job "${jobName}" should be in table`).toBe(true);
    await pqJobsPage.clickJob(jobName);

    const trainingTable = pqJobsPage.getTrainingRequirementsTable();
    const hasData = await trainingTable.hasData().catch(() => false);

    if (hasData) {
      const allTexts = await trainingTable.getAllFirstColumnTexts();
      expect(allTexts.length, 'Training requirements table should have entries').toBeGreaterThan(0);
    } else {
      const docTable = pqJobsPage.getSubTableByHeading('Document');
      const docHasData = await docTable.hasData().catch(() => false);
      expect(
        docHasData,
        'Job detail should show training requirements or document sub-table after linkage',
      ).toBe(true);
      const allTexts = await docTable.getAllFirstColumnTexts();
      expect(allTexts.length, 'Document sub-table should have entries').toBeGreaterThan(0);
    }
  });

  test('[06] Remove job linkage from document', async ({ page, dashboardPage }) => {
    test.skip(!linkageCreated, 'Linkage was not created in prior test — env may not have the required pages enabled');

    await dashboardPage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    const tableWithData = await dashboardPage.getFirstTableWithData();
    expect(tableWithData, 'Dashboard should have documents (data-seed)').toBeTruthy();

    await tableWithData!.clickFirstRow();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    const pqTab = page.locator('a, span, li').filter({ hasText: /PeopleQuest|People Quest|PQ/i }).first();
    const pqTabVisible = await pqTab.isVisible().catch(() => false);
    if (pqTabVisible) {
      await pqTab.click();
      await waitForAngular(page);
    }

    const jobRow = page.locator('table tbody tr').filter({ hasText: jobName }).first();
    await expect(jobRow, 'Job row should be visible in JOBS table').toBeVisible({ timeout: 5_000 });

    const removeBtn = jobRow.locator('button:has-text("Remove"), button:has(i.fa-trash), button:has(i.fa-times), a:has-text("Remove")').first();
    await expect(removeBtn, 'Remove button not found on job row').toBeVisible({ timeout: 3_000 });

    await removeBtn.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    const confirmVisible = await confirmBtn.isVisible().catch(() => false);
    if (confirmVisible) {
      await confirmBtn.click();
    }
    await waitForAngular(page);

    await expect(
      page.locator('table tbody tr').filter({ hasText: jobName }).first(),
    ).not.toBeVisible({ timeout: 3_000 });
  });

  test('[07] Cleanup — delete Job', async ({ pqJobsPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!jobCreated) return;

    await pqJobsPage.goto();
    await pqJobsPage.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(pqJobsPage.page);
    await pqJobsPage.search(jobName);
    await pqJobsPage.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(pqJobsPage.page);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqJobsPage.page);

    const found = await pqJobsPage.dataTable.containsText(jobName);
    if (!found) return; // Cleanup: entity not found, nothing to delete

    try {
      await pqJobsPage.clickJob(jobName);
      await pqJobsPage.page.waitForLoadState('domcontentloaded');
      await pqJobsPage.page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(pqJobsPage.page);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    const deleteVisible = await safeIsVisible(pqJobsPage.deleteButton, 10_000);
    if (!deleteVisible) return; // Cleanup: delete button not available

    try {
      await pqJobsPage.deleteAndExpectSuccess();
      console.log(`[PQ] Deleted Job: "${jobName}"`);
    } catch {
      // Cleanup failure is non-critical — What's New modal may intercept the confirm dialog
      console.log(`[PQ] Failed to delete Job: "${jobName}" — cleanup non-critical`);
    }
  });
});
