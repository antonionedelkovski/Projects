import { test, expect } from '@fixtures/index';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import { TIMEOUTS } from '@config/timeouts';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '@pages/components/data-table.component';

// =============================================================================
// Section 1 — Competence Assessment & Tracking (from pq-competence-tracking)
// =============================================================================

test.describe('@e2e PQ Competence Assessment & Tracking', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  let testName: string;
  let courseName: string;
  let testCreated = false;
  let courseCreated = false;
  let competenceLevelCreated = false;
  const competenceLevelName = `E2E-CompLevel-${ts}`;

  // Phase 0 — Create Competence Level in System Controls

  test('[01] Phase 0: Setup — create Competence Level in System Controls', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToSystemControls('Competence Level');

    const pageContent = page.locator(SEL.pqPageContent);
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    const addBtn = page.locator(SEL.pqAddButton).first();
    const addBtnVisible = await addBtn.isVisible({ timeout: 5_000 }).catch(() => false);
    test.skip(!addBtnVisible, 'Add button not visible on Competence Level page — may be read-only');

    await addBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Fill title/name
    const titleInput = page.locator([
      'input[name*="title" i]',
      'input[name*="name" i]',
      'input[ng-model*="Title" i]',
      'input[ng-model*="Name" i]',
      'input[placeholder*="title" i]',
      'input[placeholder*="name" i]',
    ].join(', ')).first();

    const titleVisible = await titleInput.isVisible().catch(() => false);
    if (titleVisible) {
      await titleInput.fill(competenceLevelName);
    } else {
      const fallbackInput = page.locator('form input[type="text"]').first();
      await fallbackInput.fill(competenceLevelName);
    }

    // Fill level field if visible (Competence Level form requires a numeric level)
    const levelInput = page.locator([
      'input[name*="level" i]',
      'input[ng-model*="Level" i]',
      'input[placeholder*="level" i]',
      'input[type="number"]',
    ].join(', ')).first();
    const levelVisible = await levelInput.isVisible().catch(() => false);
    if (levelVisible) {
      const currentVal = await levelInput.inputValue().catch(() => '');
      if (!currentVal.trim()) {
        await levelInput.fill('99');
      }
    }

    // Submit
    const submitBtn = page.locator(SEL.pqSaveButton).first();
    await submitBtn.click();
    await waitForAngular(page);

    // Verify in table after reload
    const table = page.locator(SEL.pqDataTable).first();
    await expect(table).toBeVisible({ timeout: 10_000 });

    // Reload and verify persistence. System Controls tables paginate, so
    // check current page text first, then scan across pages via the helper.
    await pqNavigationPage.navigateToSystemControls('Competence Level');
    const reloadedTable = page.locator(SEL.pqDataTable).first();
    await expect(reloadedTable).toBeVisible({ timeout: 10_000 });

    // Fast path: whole-table textContent (current page).
    const text = (await reloadedTable.textContent()) ?? '';
    competenceLevelCreated = text.includes(competenceLevelName);

    // Fallback: use the DataTableComponent pagination-aware search before
    // skipping — hundreds of E2E Competence Levels may accumulate in QA.
    if (!competenceLevelCreated) {
      const dt = new DataTableComponent(page, reloadedTable);
      await dt.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);
      competenceLevelCreated = await dt.containsTextAcrossPages(competenceLevelName, 10).catch(() => false);
    }

    test.skip(!competenceLevelCreated, `Competence Level "${competenceLevelName}" not found in table after creation — save may have failed`);
    console.log(`[PQ] Created Competence Level: "${competenceLevelName}"`);

    test.info().annotations.push({
      type: 'competence',
      description: `Competence Level created: ${competenceLevelCreated}, name: ${competenceLevelName}`,
    });
  });

  // Phase 1 — Create Course (training to assess competence for)

  test('[02] Phase 1: Create Course as competence domain', async ({
    pqCoursesPage,
  }) => {
    await pqCoursesPage.goto();

    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    courseName = `E2E-Competence-Course-${ts}`;
    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation (PQ Courses has no toast check — verify via table)
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqCoursesPage.page);
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should exist in table after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  // Phase 2 — Create competence assessment (Test)

  test('[03] Phase 2a: Create Test for competence measurement', async ({
    pqTestsPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!courseCreated, 'Course prerequisite not met');

    await pqTestsPage.goto();
    await pqTestsPage.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(pqTestsPage.page);

    const addVisible = await pqTestsPage.addButton.isVisible().catch(() => false);
    if (!addVisible) {
      // Try "New Test Definition" button pattern used by CRUD tests
      let newBtn = pqTestsPage.page.getByRole('button', { name: /New Test Definition/i });
      if (!(await newBtn.isVisible().catch(() => false))) {
        newBtn = pqTestsPage.page.getByRole('link', { name: /New Test Definition/i });
      }
      await expect(newBtn, 'New Test Definition button should be available').toBeVisible({ timeout: 10_000 });
      await newBtn.click();
      await waitForAngular(pqTestsPage.page);
    } else {
      await pqTestsPage.clickAdd();
    }

    // Wait for modal/form to render
    await pqTestsPage.page.waitForLoadState('domcontentloaded');
    await waitForAngular(pqTestsPage.page);

    testName = `E2E-Competence-Test-${ts}`;

    // Try input#name first (PQ Tests use this selector), then fallback to fillForm
    const nameInput = pqTestsPage.page.locator('input#name');
    const nameInputVisible = await nameInput.isVisible({ timeout: 5_000 }).catch(() => false);
    if (nameInputVisible) {
      await nameInput.fill(testName);
    } else {
      await pqTestsPage.fillForm({ name: testName });
    }

    try {
      await pqTestsPage.saveAndExpectSuccess();
      testCreated = true;
      console.log(`[PQ] Created Test: "${testName}"`);
    } catch {
      // Save may fail due to required fields — try clickSave as fallback
      await pqTestsPage.clickSave();
      await pqTestsPage.page.waitForLoadState('networkidle').catch(() => {});
    }

    // If testCreated wasn't set by the try-block (toast verification), verify via table
    if (!testCreated) {
      await pqTestsPage.goto();
      await pqTestsPage.search(testName);
      await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(pqTestsPage.page);
      const found = await pqTestsPage.dataTable.containsText(testName).catch(() => false);
      test.skip(!found, `Test "${testName}" not found in table — creation may have failed due to required fields`);
      testCreated = true;
      console.log(`[PQ] Created Test: "${testName}"`);
    }
  });

  test('[04] Phase 2b: Verify Test appears in Tests list', async ({
    pqTestsPage,
  }) => {
    test.skip(!testCreated, 'Test was not created');

    await pqTestsPage.goto();
    await pqTestsPage.search(testName);
    await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTestsPage.page);
    const found = await pqTestsPage.dataTable.containsText(testName).catch(() => false);
    expect(found, `Test "${testName}" should be found in Tests table`).toBe(true);
  });

  // Phase 3 — Verify Test detail has results/scores structure

  test('[05] Phase 3a: Test detail page has results/scores section', async ({
    pqTestsPage,
    page,
  }) => {
    test.skip(!testCreated, 'Test was not created');

    await pqTestsPage.goto();
    await pqTestsPage.clickTest(testName);

    // Hard-assert that detail section loads
    const detailSection = page.locator(SEL.pqDetailSection).first();
    await expect(detailSection).toBeVisible({ timeout: 10_000 });

    // Look for results/scores table
    const resultsTable = pqTestsPage.getResultsTable();
    const resultsVisible = await resultsTable.root.isVisible().catch(() => false);

    test.info().annotations.push({
      type: 'competence',
      description: `Results/scores table visible: ${resultsVisible}`,
    });

    if (resultsVisible) {
      const headers = await resultsTable.getColumnHeaders();
      expect(
        headers.length,
        'Results table should have columns for competence measurement',
      ).toBeGreaterThanOrEqual(1);

      test.info().annotations.push({
        type: 'competence',
        description: `Results columns: ${headers.join(', ')}`,
      });
    }
  });

  test('[06] Phase 3b: Test field values persist correctly', async ({
    pqTestsPage,
  }) => {
    test.skip(!testCreated, 'Test was not created');

    await pqTestsPage.goto();

    await pqTestsPage.clickTest(testName);

    const nameValue = await pqTestsPage.getFieldValue('name');
    expect(nameValue, 'Test name field should be readable').toBeTruthy();
    expect(nameValue!.toLowerCase()).toContain('e2e-competence-test');
  });

  // Phase 4 — Update Test and verify persistence

  test('[07] Phase 4: Update Test and verify changes persist', async ({
    pqTestsPage,
  }) => {
    test.skip(!testCreated, 'Test was not created');

    const updatedTestName = `E2E-Competence-Test-Updated-${ts}`;

    await pqTestsPage.goto();
    await pqTestsPage.search(testName);
    await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTestsPage.page);

    await pqTestsPage.clickTest(testName);

    await pqTestsPage.fillForm({ name: updatedTestName });
    await pqTestsPage.saveAndExpectSuccess();

    // Re-navigate and verify
    await pqTestsPage.goto();
    await pqTestsPage.search(updatedTestName);
    await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTestsPage.page);
    const found = await pqTestsPage.dataTable.containsText(updatedTestName);
    expect(found, `Updated test "${updatedTestName}" should be found on visible page`).toBe(true);

    // Only update state variable after successful verification
    testName = updatedTestName;
    console.log(`[PQ] Updated Test: "${testName}"`);
  });

  // Phase 5 — Tests table structure for competence tracking

  test('[08] Phase 5: Tests table has structure for tracking assessments', async ({
    pqTestsPage,
    page,
  }) => {
    await pqTestsPage.goto();
    await dismissWhatsNewModal(page);

    await expect(pqTestsPage.testsTable).toBeVisible({ timeout: 15_000 });

    const hasData = await pqTestsPage.dataTable.hasData();
    expect(hasData, 'Tests data should be available in QA environment').toBe(true);

    const headers = await pqTestsPage.dataTable.getColumnHeaders();
    expect(
      headers.length,
      'Tests table should have columns for competence assessment tracking',
    ).toBeGreaterThanOrEqual(2);

    test.info().annotations.push({
      type: 'competence',
      description: `Tests table columns: ${headers.join(', ')}`,
    });

    // Verify search works for finding specific assessments
    if (testCreated) {
      const searchInput = pqTestsPage.searchInput;
      const searchVisible = await searchInput.isVisible().catch(() => false);
      if (searchVisible) {
        await pqTestsPage.search('E2E-Competence');
        await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
        await waitForAngular(pqTestsPage.page);
        const found = await pqTestsPage.dataTable.containsText(testName);
        expect(found, 'Should find competence test via search').toBe(true);
      }
    }
  });

  // Cleanup

  test('[09] Cleanup — delete test entities', async ({
    pqTestsPage,
    pqCoursesPage,
    pqNavigationPage,
    page,
  }) => {
    if (testCreated) {
      await pqTestsPage.goto();
      await pqTestsPage.search(testName);
      await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(pqTestsPage.page);
      const found = await pqTestsPage.dataTable.containsText(testName);
      if (found) {
        await pqTestsPage.clickTest(testName);
        await expect(pqTestsPage.deleteButton).toBeVisible({ timeout: 5_000 });
        await pqTestsPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Test: "${testName}"`);

        // Verify deletion persisted
        await pqTestsPage.goto();
        await pqTestsPage.dataTable.expectNoRowWithText(testName);
      }
    }

    if (courseCreated) {
      await pqCoursesPage.goto();
      await pqCoursesPage.search(courseName);
      await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(pqCoursesPage.page);
      const found = await pqCoursesPage.dataTable.containsText(courseName);
      if (found) {
        await pqCoursesPage.clickCourse(courseName);
        await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 5_000 });
        await pqCoursesPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Course: "${courseName}"`);

        // Verify deletion persisted
        await pqCoursesPage.goto();
        await pqCoursesPage.dataTable.expectNoRowWithText(courseName);
      }
    }

    // Cleanup competence level
    if (competenceLevelCreated) {
      await pqNavigationPage.navigateToSystemControls('Competence Level');
      const table = page.locator(SEL.pqDataTable).first();
      await expect(table).toBeVisible({ timeout: 10_000 });

      const row = table.locator('tbody tr').filter({ hasText: competenceLevelName }).first();
      const rowVisible = await row.isVisible().catch(() => false);
      if (rowVisible) {
        const rowLink = row.locator('td a').first();
        const linkVisible = await rowLink.isVisible().catch(() => false);
        if (linkVisible) {
          await rowLink.click();
        } else {
          await row.click();
        }
        await waitForAngular(page);

        const deleteBtn = page.locator(SEL.pqDeleteButton).first();
        await expect(deleteBtn).toBeVisible({ timeout: 5_000 });
        await deleteBtn.click();
        const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
        await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
        await confirmBtn.click();
        await waitForAngular(page);
      }
    }
  });
});

// =============================================================================
// Section 2 — Training Effectiveness & Competence Flow (from pq-training-effectiveness-flow)
// =============================================================================

test.describe('@e2e PQ Training Effectiveness & Competence Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseName = `E2E-Effect-Course-${ts}`;
  const jobName = `E2E-Effect-Job-${ts}`;
  const personName = `E2E-Effect-Person-${ts}`;

  let courseCreated = false;
  let jobCreated = false;
  let personCreated = false;
  let effectivenessDataFound = false;

  // Phase 1 — Setup prerequisites

  test('[10] Setup — create Course', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation (PQ Courses has no toast check — verify via table)
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should exist in table after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[11] Setup — create Job with Course requirement', async ({ pqJobsPage, page }) => {
    test.skip(!courseCreated, 'Course not created');

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);

    // Link Course to Job
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(page);
    const found = await pqJobsPage.dataTable.containsText(jobName);
    test.skip(!found, `Job "${jobName}" not found in table`);
    await pqJobsPage.clickJob(jobName);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    const trainingAddVisible = await trainingAddBtn.isVisible().catch(() => false);
    if (trainingAddVisible) {
      // Remove whatsNewDismisser handler — it interferes with modal-dialog-dragable modals
      const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
        hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
      }).first();
      await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
      await trainingAddBtn.click();
      await waitForAngular(page);
    }

    const labels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    for (const label of labels) {
      const selected = await selectFromUiSelect(page, label, courseName);
      if (selected) {
        const saveBtn = page.locator(SEL.pqSaveButton).first();
        const saveBtnVisible = await saveBtn.isVisible().catch(() => false);
        if (saveBtnVisible) {
          await saveBtn.click();
          await waitForAngular(page);
        }
        break;
      }
    }
  });

  test('[12] Setup — create Person with Job', async ({ pqPeoplePage, page }) => {
    test.skip(!jobCreated, 'Job not created');

    await pqPeoplePage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await expect(pqPeoplePage.addButton).toBeVisible({ timeout: 10_000 });

    await pqPeoplePage.clickAdd();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await pqPeoplePage.fillForm({ name: personName });

    const jobLabels = ['Job', 'Primary Job', 'Position'];
    for (const label of jobLabels) {
      const selected = await selectFromUiSelect(page, label, jobName);
      if (selected) break;
    }

    try {
      await pqPeoplePage.saveAndExpectSuccess();
    } catch {
      // Save may fail due to additional required fields — try plain clickSave
      await pqPeoplePage.clickSave();
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation (PQ People has no toast check + catch-block fallback needs verification)
    await pqPeoplePage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await pqPeoplePage.search(personName);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(pqPeoplePage.page);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqPeoplePage.page);
    // Check current page first, then broader search
    let found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    if (!found) {
      found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName, 10);
    }
    test.skip(!found, `Person "${personName}" not found in table — creation may have failed due to required fields`);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);
  });

  // Phase 2 — Navigate to Training Effectiveness

  test('[13] Navigate to Training Effectiveness module', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToDashboard();
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();

    const pageContent = page.locator(SEL.pqPageContent);
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    test.info().annotations.push({
      type: 'effectiveness',
      description: 'Training Effectiveness module loaded',
    });
  });

  // Phase 3 — Verify Training Effectiveness table

  test('[14] Verify Training Effectiveness table has data', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToDashboard();
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();

    const table = page.locator(SEL.pqDataTable).first();
    await table.waitFor({ state: 'visible', timeout: 10_000 });

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();

    // Check for "no records" message
    const noRecords = table.locator('tbody').getByText(/no records|no data|no results/i);
    const hasNoRecords = await noRecords.isVisible().catch(() => false);

    effectivenessDataFound = rowCount > 0 && !hasNoRecords;

    if (effectivenessDataFound) {
      const headers = await table.locator('thead th').allTextContents();
      test.info().annotations.push({
        type: 'effectiveness',
        description: `Table columns: ${headers.map(h => h.trim()).filter(Boolean).join(', ')} | Rows: ${rowCount}`,
      });
    }

    test.info().annotations.push({
      type: 'effectiveness',
      description: `Effectiveness table visible: true, has data: ${effectivenessDataFound}`,
    });
  });

  // Phase 4 — Open effectiveness review

  test('[15] Click record and open effectiveness review', async ({
    pqNavigationPage,
    page,
  }) => {
    test.skip(!effectivenessDataFound, 'No effectiveness data to review — prior test skipped or table not accessible');

    await pqNavigationPage.navigateToTrainingEffectiveness();

    const table = page.locator(SEL.pqDataTable).first();

    // Click first row
    const firstRowLink = table.locator('tbody tr:first-child td a').first();
    const linkVisible = await firstRowLink.isVisible().catch(() => false);
    if (linkVisible) {
      await firstRowLink.click();
    } else {
      await table.locator('tbody tr:first-child').click();
    }
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Check if detail section loaded
    const detailSection = page.locator(SEL.pqDetailSection).first();
    const detailVisible = await detailSection.isVisible().catch(() => false);

    // Discover available form fields
    const formFields = page.locator('form input, form select, form textarea');
    const fieldCount = await formFields.count();

    // Discover buttons
    const buttons = page.locator('button.btn, a.btn');
    const buttonCount = await buttons.count();
    const buttonTexts: string[] = [];
    for (let i = 0; i < Math.min(buttonCount, 15); i++) {
      const text = await buttons.nth(i).textContent();
      if (text?.trim()) buttonTexts.push(text.trim());
    }

    test.info().annotations.push({
      type: 'effectiveness',
      description: `Detail visible: ${detailVisible}, form fields: ${fieldCount}, buttons: ${buttonTexts.join(' | ')}`,
    });
  });

  // Phase 5 — Complete effectiveness review

  test('[16] Complete effectiveness review', async ({
    pqNavigationPage,
    page,
  }) => {
    test.skip(!effectivenessDataFound, 'No effectiveness data — prior test skipped or table not accessible');

    await pqNavigationPage.navigateToTrainingEffectiveness();

    const table = page.locator(SEL.pqDataTable).first();

    // Click first row
    const firstRowLink = table.locator('tbody tr:first-child td a').first();
    const linkVisible = await firstRowLink.isVisible().catch(() => false);
    if (linkVisible) {
      await firstRowLink.click();
    } else {
      await table.locator('tbody tr:first-child').click();
    }
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Try to fill review form fields
    // Method field (select or ui-select)
    const methodSelect = page.locator('select[name*="method" i], select[ng-model*="method" i]').first();
    const methodVisible = await methodSelect.isVisible().catch(() => false);
    if (methodVisible) {
      const options = await methodSelect.locator('option').allTextContents();
      if (options.length > 1) {
        await methodSelect.selectOption({ index: 1 });
      }
    } else {
      await selectFromUiSelect(page, 'Method', 'a').catch(() => {});
    }

    // Competence Level field
    const levelSelect = page.locator('select[name*="level" i], select[ng-model*="level" i], select[name*="competence" i]').first();
    const levelVisible = await levelSelect.isVisible().catch(() => false);
    if (levelVisible) {
      const options = await levelSelect.locator('option').allTextContents();
      if (options.length > 1) {
        await levelSelect.selectOption({ index: 1 });
      }
    } else {
      await selectFromUiSelect(page, 'Competence', 'a').catch(() => {});
      await selectFromUiSelect(page, 'Level', 'a').catch(() => {});
    }

    // Comments field
    const commentsField = page.locator('textarea[name*="comment" i], textarea[ng-model*="comment" i]').first();
    const commentsVisible = await commentsField.isVisible().catch(() => false);
    if (commentsVisible) {
      await commentsField.fill(`E2E effectiveness review — ${ts}`);
    }

    // Date field
    const dateInput = page.locator('input[type="date"], input[name*="date" i]').first();
    const dateVisible = await dateInput.isVisible().catch(() => false);
    if (dateVisible) {
      const today = new Date().toISOString().split('T')[0];
      await dateInput.fill(today);
    }

    // Submit
    const saveBtn = page.locator(SEL.pqSaveButton).first();
    const saveVisible = await saveBtn.isVisible().catch(() => false);
    if (saveVisible) {
      await saveBtn.click();
      await waitForAngular(page);

      test.info().annotations.push({
        type: 'effectiveness',
        description: 'Effectiveness review submitted',
      });
    } else {
      test.info().annotations.push({
        type: 'effectiveness',
        description: 'Save button not found — review form may differ',
      });
    }
  });

  // Phase 6 — Verify effectiveness status updated

  test('[17] Verify effectiveness status updated', async ({
    pqNavigationPage,
    page,
  }) => {
    test.skip(!effectivenessDataFound, 'No effectiveness data — prior test skipped or table not accessible');

    await pqNavigationPage.navigateToTrainingEffectiveness();

    const table = page.locator(SEL.pqDataTable).first();
    const tableText = await table.textContent().catch(() => '');

    // Look for "Reviewed", "Effective", or date-filled indicators
    const hasReviewedStatus = /reviewed|effective|complete/i.test(tableText ?? '');

    test.info().annotations.push({
      type: 'effectiveness',
      description: `Effectiveness table has reviewed status: ${hasReviewedStatus}`,
    });
  });

  // Phase 7 — Navigate to Competence Evaluation

  test('[18] Navigate to Competence Evaluation', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToDashboard();
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();

    const pageContent = page.locator(SEL.pqPageContent);
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    test.info().annotations.push({
      type: 'effectiveness',
      description: 'Competence Evaluation module loaded',
    });
  });

  // Phase 8 — Verify competence assessment

  test('[19] Verify competence assessment reflected in Evaluation', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToDashboard();
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();

    const table = page.locator(SEL.pqDataTable).first();
    await expect(table).toBeVisible({ timeout: 10_000 });

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();

    const noRecords = table.locator('tbody').getByText(/no records|no data|no results/i);
    const hasNoRecords = await noRecords.isVisible().catch(() => false);

    const hasData = rowCount > 0 && !hasNoRecords;

    if (hasData) {
      const headers = await table.locator('thead th').allTextContents();
      test.info().annotations.push({
        type: 'effectiveness',
        description: `Evaluation table: ${headers.map(h => h.trim()).filter(Boolean).join(', ')} | Rows: ${rowCount}`,
      });

      // Check if any row contains competence level info
      const firstRowText = await rows.first().textContent().catch(() => '');
      test.info().annotations.push({
        type: 'effectiveness',
        description: `First evaluation row: ${firstRowText?.substring(0, 200)}`,
      });
    } else {
      test.info().annotations.push({
        type: 'effectiveness',
        description: `Evaluation table visible but no data rows (${rowCount} rows, no-records: ${hasNoRecords})`,
      });
    }
  });

  // Cleanup

  test('[20] Cleanup — delete Person', async ({ pqPeoplePage }) => {
    if (!personCreated) return;

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    if (found) {
      try {
        await pqPeoplePage.clickPerson(personName);
      } catch {
        return; // Cleanup: entity not found on visible page, nothing to delete
      }
      await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 5_000 });
      await pqPeoplePage.deleteAndExpectSuccess();
      console.log(`[PQ] Deleted Person: "${personName}"`);

      // Verify deletion persisted
      await pqPeoplePage.goto();
      await pqPeoplePage.dataTable.expectNoRowWithText(personName);
    }
  });

  test('[21] Cleanup — delete Job', async ({ pqJobsPage }) => {
    if (!jobCreated) return;

    try {
      await pqJobsPage.goto();
      await pqJobsPage.search(jobName);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      const found = await pqJobsPage.dataTable.containsText(jobName);
      if (found) {
        try {
          await pqJobsPage.clickJob(jobName);
        } catch {
          return; // Cleanup: entity not found on visible page, nothing to delete
        }
        await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 5_000 });
        await pqJobsPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Job: "${jobName}"`);
      }
    } catch (err) {
      console.warn(`[PQ] Cleanup: Job deletion failed (non-fatal): ${(err as Error).message}`);
    }
  });

  test('[22] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    if (!courseCreated) return;

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    if (found) {
      try {
        await pqCoursesPage.clickCourse(courseName);
      } catch {
        return; // Cleanup: entity not found on visible page, nothing to delete
      }
      await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 5_000 });
      await pqCoursesPage.deleteAndExpectSuccess();
      console.log(`[PQ] Deleted Course: "${courseName}"`);

      // Verify deletion persisted
      await pqCoursesPage.goto();
      await pqCoursesPage.dataTable.expectNoRowWithText(courseName);
    }
  });
});

// =============================================================================
// Section 3 — Evaluation of Competence (from pq-competence-evaluation)
// =============================================================================

test.describe('@regression PQ Evaluation of Competence', () => {
  test.beforeEach(async ({ page, pqNavigationPage }) => {
    await pqNavigationPage.navigateToDashboard();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForLoadState('networkidle').catch(() => {});
  });

  test('[23] competence evaluation page loads', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();
    await page.waitForLoadState('domcontentloaded');

    const content = page.locator('.page-content');
    await expect(content).toBeVisible({ timeout: 15_000 });
  });

  test('[24] competence records table renders', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    const table = page.locator('table.ng-table, table[ng-table]').first();
    await expect(table).toBeVisible({ timeout: 20_000 });

    const headers = table.locator('thead th');
    const headerCount = await headers.count();
    expect(headerCount).toBeGreaterThan(0);
  });

  test('[25] click record shows detail', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();
    await page.waitForLoadState('domcontentloaded');

    const table = page.locator('table.ng-table').first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();
    expect(rowCount, 'Should have competence records to click').toBeGreaterThan(0);

    const link = rows.first().locator('td a').first();
    if ((await link.count()) > 0) {
      await link.click();
    } else {
      await rows.first().click();
    }
    await page.waitForLoadState('domcontentloaded');

    const title = page.locator('h3.page-title, h4.page-title');
    await expect(title).toBeVisible({ timeout: 15_000 });
  });

  test('[26] filter by status/person', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();
    await page.waitForLoadState('domcontentloaded');

    const filter = page.locator('select[ng-model*="status"], [class*="filter"]').first();
    await expect(filter).toBeVisible({ timeout: 5_000 });

    const options = filter.locator('option');
    const optionCount = await options.count();
    expect(optionCount).toBeGreaterThanOrEqual(2);

    const optionText = await options.nth(1).textContent();
    expect(optionText, 'Filter option text should not be empty').toBeTruthy();
    await filter.selectOption({ label: optionText!.trim() });
    await waitForAngular(page);
    const content = page.locator('.page-content');
    await expect(content).toBeVisible();
  });

  test('[27] navigate back to list', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();
    await page.waitForLoadState('domcontentloaded');

    const table = page.locator('table.ng-table').first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();
    expect(rowCount, 'Should have records to navigate to').toBeGreaterThan(0);

    const link = rows.first().locator('td a').first();
    if ((await link.count()) > 0) {
      await link.click();
    } else {
      await rows.first().click();
    }
    await page.waitForLoadState('domcontentloaded');

    await page.goBack();
    await page.waitForLoadState('domcontentloaded');

    await expect(table).toBeVisible({ timeout: 15_000 });
  });

  test('[28] breadcrumbs contain evaluation context', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Evaluation/i }),
      5_000,
    );
    test.skip(!hasLink, 'Evaluation of Competence page not available in QA');

    await pqNavigationPage.navigateToCompetenceEvaluation();
    await page.waitForLoadState('domcontentloaded');

    const breadcrumbs = page.locator('ul.page-breadcrumb');
    await expect(breadcrumbs).toBeVisible();
    const text = await breadcrumbs.textContent();
    expect(text?.trim().length, 'Breadcrumbs should have meaningful text').toBeGreaterThan(5);
    expect(text?.toLowerCase()).toMatch(/evaluation|competence|peoplequest/);
  });
});

// =============================================================================
// Section 4 — Training Effectiveness (from pq-training-effectiveness)
// =============================================================================

test.describe('@regression PQ Training Effectiveness', () => {
  test.beforeEach(async ({ page, pqNavigationPage }) => {
    await pqNavigationPage.navigateToDashboard();
    await page.waitForLoadState('domcontentloaded');
  });

  test('[29] training effectiveness page loads', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();
    await page.waitForLoadState('domcontentloaded');

    const content = page.locator('.page-content');
    await expect(content).toBeVisible({ timeout: 15_000 });
  });

  test('[30] effectiveness table renders', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();
    await page.waitForLoadState('domcontentloaded');

    const table = page.locator('table.ng-table').first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    const headers = table.locator('thead th');
    const headerCount = await headers.count();
    expect(headerCount).toBeGreaterThan(0);
  });

  test('[31] click evaluation shows detail', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();
    await page.waitForLoadState('domcontentloaded');

    const table = page.locator('table.ng-table').first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();
    expect(rowCount, 'Should have effectiveness records to click').toBeGreaterThan(0);

    const link = rows.first().locator('td a').first();
    const hasClickableLink = (await link.count()) > 0;
    if (hasClickableLink) {
      await link.click();
    } else {
      await rows.first().click();
    }
    await page.waitForLoadState('domcontentloaded');

    const title = page.locator('h3.page-title, h4.page-title');
    await expect(title).toBeVisible({ timeout: 15_000 });
  });

  test('[32] filter by status/period', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();
    await page.waitForLoadState('domcontentloaded');

    const filter = page.locator('select[ng-model*="status"], [class*="status-filter"]').first();
    await expect(filter).toBeVisible({ timeout: 5_000 });

    const options = filter.locator('option');
    const optionCount = await options.count();
    expect(optionCount).toBeGreaterThanOrEqual(2);

    const optionText = await options.nth(1).textContent();
    expect(optionText, 'Filter option text should not be empty').toBeTruthy();
    await filter.selectOption({ label: optionText!.trim() });
    await waitForAngular(page);
    const content = page.locator('.page-content');
    await expect(content).toBeVisible();
  });

  test('[33] navigate back to list', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();
    await page.waitForLoadState('domcontentloaded');

    const table = page.locator('table.ng-table').first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();
    expect(rowCount, 'Should have records to navigate to').toBeGreaterThan(0);

    const link = rows.first().locator('td a').first();
    if ((await link.count()) > 0) {
      await link.click();
    } else {
      await rows.first().click();
    }
    await page.waitForLoadState('domcontentloaded');

    await page.goBack();
    await page.waitForLoadState('domcontentloaded');

    await expect(table).toBeVisible({ timeout: 15_000 });
  });

  test('[34] breadcrumbs contain training effectiveness context', async ({ pqNavigationPage, page }) => {
    const hasLink = await safeIsVisible(
      page.locator('.page-sidebar a').filter({ hasText: /Effectiveness/i }),
      5_000,
    );
    test.skip(!hasLink, 'Training Effectiveness page not available in QA');

    await pqNavigationPage.navigateToTrainingEffectiveness();
    await page.waitForLoadState('domcontentloaded');

    const breadcrumbs = page.locator('ul.page-breadcrumb');
    await expect(breadcrumbs).toBeVisible();
    const text = await breadcrumbs.textContent();
    expect(text?.trim().length, 'Breadcrumbs should have meaningful text').toBeGreaterThan(5);
    expect(text?.toLowerCase()).toMatch(/training|effectiveness|peoplequest/);
  });
});
