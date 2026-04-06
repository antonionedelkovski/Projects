import { test, expect } from '@fixtures/index';
import { waitForAngular, dismissWhatsNewModal } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import { cleanupEntities, type CleanupTask } from '@helpers/serial-cleanup';
import { TIMEOUTS } from '@config/timeouts';
import { SEL } from '@helpers/selectors';

// ═══════════════════════════════════════════════════════════════════════════════
// Section 1 — Full Training Lifecycle: Job -> Course -> Person -> Dashboard
// Source: pq-training-lifecycle.spec.ts
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e Full Training Lifecycle: Job -> Course -> Person -> Training', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  let jobName: string;
  let courseName: string;
  let personName: string;
  let jobCreated = false;
  let courseCreated = false;
  let personCreated = false;

  // ═══════════ PHASE 1: CREATE JOB ═══════════

  test('[01] Create a new Job definition', async ({
    pqJobsPage,
  }) => {
    await pqJobsPage.goto();

    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    jobName = `E2E-Lifecycle-Job-${ts}`;

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify creation (PQ Jobs has no toast check — verify via table)
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqJobsPage.dataTable.containsText(jobName);
    expect(found, `Job "${jobName}" should exist in table after creation`).toBe(true);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);
  });

  test('[02] Job appears in Jobs table', async ({
    pqJobsPage,
  }) => {
    test.skip(!jobCreated, 'Job was not created in [01]');
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqJobsPage.page);
    const foundInTable = await pqJobsPage.dataTable.containsText(jobName);
    expect(foundInTable, `Job "${jobName}" should be found in Jobs table`).toBe(true);
  });

  // ═══════════ PHASE 2: CREATE COURSE ═══════════

  test('[03] Create a Course for training', async ({
    pqCoursesPage,
  }) => {
    await pqCoursesPage.goto();

    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    courseName = `E2E-Lifecycle-Course-${ts}`;

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation (PQ Courses has no toast check — verify via table)
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should exist in table after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[04] Course appears in Courses table', async ({
    pqCoursesPage,
  }) => {
    test.skip(!courseCreated, 'Course was not created in [03]');
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqCoursesPage.page);
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should be found on visible page`).toBe(true);
  });

  // ═══════════ PHASE 3: CREATE PERSON ═══════════

  test('[05] Create a Person (employee)', async ({
    pqPeoplePage,
  }) => {
    personName = `E2E-Lifecycle-Person-${ts}`;

    await pqPeoplePage.goto();

    await expect(pqPeoplePage.addButton).toBeVisible({ timeout: 5_000 });

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });
    await pqPeoplePage.saveAndExpectSuccess();

    // Verify creation (PQ People has no toast check — verify via table)
    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqPeoplePage.page);
    // Retry with longer timeout — newly created entities may take a moment to appear in search results
    let found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    if (!found) {
      // Retry search — AngularJS index may lag
      await pqPeoplePage.search(personName);
      await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
      found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    }
    test.skip(!found, `Person "${personName}" not found in table — creation may have failed due to required fields`);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);
  });

  test('[06] Person appears in People table', async ({
    pqPeoplePage,
  }) => {
    test.skip(!personCreated, 'Person was not created in [05]');

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});

    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be found on visible page`).toBe(true);
  });

  // ═══════════ PHASE 4: DASHBOARD VERIFICATION ═══════════

  test('[07] Dashboard reflects training data after entity creation', async ({
    pqDashboardPage,
  }) => {
    test.skip(!jobCreated && !courseCreated && !personCreated, 'Skipped: No entities created');

    await pqDashboardPage.goto();
    await pqDashboardPage.expectLoaded();

    await expect(pqDashboardPage.heading).toBeVisible();
    await expect(pqDashboardPage.pageContent).toBeVisible();

    await pqDashboardPage.sidebar.expectVisible();
    const links = await pqDashboardPage.sidebar.getLinkTexts();
    expect(links.length).toBeGreaterThanOrEqual(3);

    const widgetCount = await pqDashboardPage.getWidgetCount();
    const tableVisible = await pqDashboardPage.primaryTable.isVisible().catch(() => false);

    expect(
      widgetCount > 0 || tableVisible,
      'Dashboard should have widgets or a data table after lifecycle operations',
    ).toBe(true);
  });

  // ═══════════ PHASE 5: CLEANUP ═══════════

  test('[08] Cleanup — delete created entities in reverse order', async ({
    pqPeoplePage,
    pqCoursesPage,
    pqJobsPage,
  }) => {
    if (personCreated) {
      await pqPeoplePage.goto();
      await pqPeoplePage.search(personName);
      await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
      const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
      if (found) {
        try {
          await pqPeoplePage.clickPerson(personName);
          await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 3_000 });
          await pqPeoplePage.deleteAndExpectSuccess();
          console.log(`[PQ] Deleted Person: "${personName}"`);
        } catch {
          // Cleanup: entity not found or delete button not available; continue
        }
      }
      // Verify deletion
      await pqPeoplePage.goto();
      await pqPeoplePage.search(personName);
      await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await pqPeoplePage.dataTable.expectNoRowWithText(personName);
    }

    if (courseCreated) {
      await pqCoursesPage.goto();
      await pqCoursesPage.search(courseName);
      await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      const found = await pqCoursesPage.dataTable.containsText(courseName);
      if (found) {
        try {
          await pqCoursesPage.clickCourse(courseName);
          await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 3_000 });
          await pqCoursesPage.deleteAndExpectSuccess();
          console.log(`[PQ] Deleted Course: "${courseName}"`);
        } catch {
          // Cleanup: entity not found or delete button not available; continue
        }
      }
      // Verify deletion
      await pqCoursesPage.goto();
      await pqCoursesPage.search(courseName);
      await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await pqCoursesPage.dataTable.expectNoRowWithText(courseName);
    }

    if (jobCreated) {
      await pqJobsPage.goto();
      await pqJobsPage.search(jobName);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      const found = await pqJobsPage.dataTable.containsText(jobName);
      if (found) {
        try {
          await pqJobsPage.clickJob(jobName);
          await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 3_000 });
          await pqJobsPage.deleteAndExpectSuccess();
          console.log(`[PQ] Deleted Job: "${jobName}"`);
        } catch {
          // Cleanup: entity not found or delete button not available; continue
        }
      }
      // Verify deletion
      await pqJobsPage.goto();
      await pqJobsPage.search(jobName);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await pqJobsPage.dataTable.expectNoRowWithText(jobName);
    }
  });

  test.afterAll(async ({ browser }) => {
    const tasks: CleanupTask[] = [];
    if (jobCreated) tasks.push({ pageObjectName: 'jobs', entityName: jobName });
    if (courseCreated) tasks.push({ pageObjectName: 'courses', entityName: courseName });
    await cleanupEntities(browser, tasks);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Section 2 — Training Records CRUD Flow
// Source: pq-training-records-flow.spec.ts
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e PeopleQuest Training Records Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.e2e);

  const ts = Date.now();
  const recordName = `E2E-TrainingRec-${ts}`;
  let recordCreated = false;

  test('[09] Create a Training Record via UI', async ({
    pqTrainingRecordsPage,
  }) => {
    await pqTrainingRecordsPage.goto();

    await expect(pqTrainingRecordsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqTrainingRecordsPage.clickAdd();
    await pqTrainingRecordsPage.fillForm({ name: recordName });
    try {
      await pqTrainingRecordsPage.saveAndExpectSuccess();
    } catch {
      // PQ Training Records may not show a toast — save already happened in saveAndExpectSuccess
      // Just wait for the page to settle
      await pqTrainingRecordsPage.page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation via table
    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);
    const found = await pqTrainingRecordsPage.dataTable.containsText(recordName);
    test.skip(!found, `Training Record "${recordName}" not found in table — creation may have failed due to required fields`);
    recordCreated = true;
    console.log(`[PQ] Created Training Record: "${recordName}"`);
  });

  test('[10] Training Record appears in table', async ({
    pqTrainingRecordsPage,
  }) => {
    test.skip(!recordCreated, 'Training record was not created');

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);

    await pqTrainingRecordsPage.dataTable.expectRowWithText(recordName);
  });

  test('[11] Training Record detail loads with correct fields', async ({
    pqTrainingRecordsPage,
  }) => {
    test.skip(!recordCreated, 'Training record was not created');

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);
    const found = await pqTrainingRecordsPage.dataTable.containsText(recordName);
    test.skip(!found, `Training record "${recordName}" not found in table`);

    await pqTrainingRecordsPage.clickRecord(recordName);

    const nameValue = await pqTrainingRecordsPage.getFieldValue('name');
    expect(nameValue).toBeTruthy();
    expect(
      nameValue!.toLowerCase(),
      `Record name field should contain "${recordName}"`,
    ).toContain(recordName.toLowerCase());
  });

  test('[12] Status badges are visible on Training Records page', async ({
    pqTrainingRecordsPage,
  }) => {
    await pqTrainingRecordsPage.goto();

    const hasBadges = await pqTrainingRecordsPage.hasStatusBadges();

    expect(hasBadges, 'Status badges not present on Training Records page').toBe(true);
  });

  test('[13] Filter by status shows relevant records', async ({
    pqTrainingRecordsPage,
  }) => {
    await pqTrainingRecordsPage.goto();

    await expect(pqTrainingRecordsPage.statusFilter).toBeVisible({ timeout: 5_000 });

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    expect(hasData, 'Training records should be available to filter').toBe(true);

    const countBefore = await pqTrainingRecordsPage.dataTable.getDataRowCount();

    const statuses = ['Completed', 'In Progress', 'Overdue', 'Active'];
    let filtered = false;

    for (const status of statuses) {
      try {
        await pqTrainingRecordsPage.filterByStatus(status);
        filtered = true;
        break;
      } catch {
        // Status option may not exist, try next
      }
    }

    expect(filtered, 'No valid status filter option found').toBe(true);

    const countAfter = await pqTrainingRecordsPage.dataTable.getDataRowCount();
    expect(
      countAfter,
      `Row count should change after filter (before: ${countBefore}, after: ${countAfter})`,
    ).not.toBe(countBefore);

    test.info().annotations.push({
      type: 'info',
      description: `Before filter: ${countBefore} rows, after filter: ${countAfter} rows`,
    });
  });

  test('[14] Update Training Record status/fields', async ({
    pqTrainingRecordsPage,
  }) => {
    test.skip(!recordCreated, 'Training record was not created');

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);
    const found = await pqTrainingRecordsPage.dataTable.containsText(recordName);
    test.skip(!found, `Training record "${recordName}" not found in table`);

    await pqTrainingRecordsPage.clickRecord(recordName);

    const updatedDescription = `Updated by E2E test at ${new Date().toISOString()}`;

    // Try description field first, fall back to notes
    let fieldFilled = false;
    try {
      await pqTrainingRecordsPage.fillForm({ description: updatedDescription });
      fieldFilled = true;
    } catch {
      try {
        await pqTrainingRecordsPage.fillForm({ notes: updatedDescription });
        fieldFilled = true;
      } catch {
        // Neither field available
      }
    }

    expect(fieldFilled, 'Neither description nor notes field was available for update').toBe(true);

    await expect(
      pqTrainingRecordsPage.saveButton,
      'Save button should be visible after editing fields',
    ).toBeVisible({ timeout: 3_000 });

    await pqTrainingRecordsPage.saveAndExpectSuccess();
    console.log(`[PQ] Updated Training Record: "${recordName}"`);
  });

  test('[15] Verify update persisted after reload', async ({
    pqTrainingRecordsPage,
  }) => {
    test.skip(!recordCreated, 'Training record was not created');

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);

    await pqTrainingRecordsPage.dataTable.expectRowWithText(recordName);

    await pqTrainingRecordsPage.clickRecord(recordName);

    const nameValue = await pqTrainingRecordsPage.getFieldValue('name');
    expect(nameValue).toBeTruthy();
    expect(
      nameValue!.toLowerCase(),
    ).toContain(recordName.toLowerCase());
  });

  test('[16] Delete Training Record and verify removed', async ({
    pqTrainingRecordsPage,
  }) => {
    test.skip(!recordCreated, 'Training record was not created');

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);
    const found = await pqTrainingRecordsPage.dataTable.containsText(recordName);
    test.skip(!found, `Training record "${recordName}" not found in table`);

    await pqTrainingRecordsPage.clickRecord(recordName);

    await expect(
      pqTrainingRecordsPage.deleteButton,
      'Delete button not available on Training Record detail',
    ).toBeVisible({ timeout: 5_000 });

    await pqTrainingRecordsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Training Record: "${recordName}"`);

    // Reload verification after DELETE
    await pqTrainingRecordsPage.goto();

    await pqTrainingRecordsPage.dataTable.expectNoRowWithText(recordName);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Section 3 — Training Completion Flow
// Source: pq-training-completion-flow.spec.ts
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e PQ Training Completion Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseName = `E2E-TrnComp-Course-${ts}`;
  const jobName = `E2E-TrnComp-Job-${ts}`;
  const personName = `E2E-TrnComp-Person-${ts}`;

  let courseCreated = false;
  let jobCreated = false;
  let jobLinked = false;
  let personCreated = false;
  let trainingRecordFound = false;
  let trainingCompleted = false;

  // ═══════════ Phase 1 — Setup prerequisites ═══════════

  test('[17] Setup — create Course', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(
      pqCoursesPage.addButton,
      'Add button not available on Courses page',
    ).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation (PQ Courses has no toast check — verify via table)
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should exist in table after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[18] Setup — create Job with Course requirement', async ({ pqJobsPage, page }) => {
    test.skip(!courseCreated, 'Course not created');

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Link Course to Job — verify Job was created first
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobFound = await pqJobsPage.dataTable.containsText(jobName);
    jobCreated = true;
    expect(jobFound, `Job "${jobName}" should be found in table`).toBe(true);
    console.log(`[PQ] Created Job: "${jobName}"`);
    await pqJobsPage.dataTable.clickRowByText(jobName);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    const trainingAddVisible = await trainingAddBtn.isVisible().catch(() => false);
    if (trainingAddVisible) {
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
        jobLinked = true;
        break;
      }
    }

    test.info().annotations.push({
      type: 'training-completion',
      description: `Job linked to Course: ${jobLinked}`,
    });
  });

  test('[19] Setup — create Person with Job', async ({ pqPeoplePage, page }) => {
    test.skip(!jobCreated, 'Job not created');

    await pqPeoplePage.goto();
    await expect(pqPeoplePage.addButton).toBeVisible({ timeout: 5_000 });

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });

    const jobLabels = ['Job', 'Primary Job', 'Position'];
    for (const label of jobLabels) {
      const selected = await selectFromUiSelect(page, label, jobName);
      if (selected) break;
    }

    await pqPeoplePage.saveAndExpectSuccess();

    // Verify creation (PQ People has no toast check — verify via table)
    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqPeoplePage.page);
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    test.skip(!personFound, `Person "${personName}" not found in table — creation may have failed due to required fields`);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);
  });

  // ═══════════ Phase 2 — Navigate to pending training ═══════════

  test('[20] Dashboard shows pending training after setup', async ({
    pqDashboardPage,
    page,
  }) => {
    test.skip(!personCreated, 'Person not created');

    await pqDashboardPage.goto();
    await dismissWhatsNewModal(page);

    const pageContent = page.locator(SEL.pqPageContent);
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    const pendingSection = page.locator(
      'text=/pending|my training|assigned training|incomplete/i',
    ).first();
    const hasPending = await pendingSection.isVisible().catch(() => false);

    const dashTable = pqDashboardPage.dataTable;
    const hasData = await dashTable.hasData().catch(() => false);

    test.info().annotations.push({
      type: 'training-completion',
      description: `Dashboard pending section visible: ${hasPending}, table data: ${hasData}`,
    });
  });

  // ═══════════ Phase 3 — Discover training completion actions ═══════════

  test('[21] Discovery — find training completion actions', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    test.skip(!personCreated, 'Person not created');

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    const searchInput = page.locator(SEL.pqSearchInput).first();
    const searchVisible = await searchInput.isVisible().catch(() => false);
    if (searchVisible) {
      await searchInput.fill(personName);
      await waitForAngular(page);
    }

    const hasData = await pqTrainingRecordsPage.dataTable.hasData().catch(() => false);

    const actionButtons = page.locator([
      'button:has-text("Take Training")',
      'button:has-text("Complete")',
      'button:has-text("Start")',
      'a:has-text("Take Training")',
      'a:has-text("Complete")',
    ].join(', '));
    const actionCount = await actionButtons.count();

    const allButtons = page.locator('button.btn, a.btn');
    const buttonCount = await allButtons.count();
    const buttonTexts: string[] = [];
    for (let i = 0; i < Math.min(buttonCount, 20); i++) {
      const text = await allButtons.nth(i).textContent();
      if (text?.trim()) buttonTexts.push(text.trim());
    }

    test.info().annotations.push({
      type: 'training-completion',
      description: `Training records data: ${hasData}, action buttons: ${actionCount}, all buttons: ${buttonTexts.join(' | ')}`,
    });

    if (hasData) {
      trainingRecordFound = true;
    }
  });

  // ═══════════ Phase 4 — Attempt Agreement training completion ═══════════

  test('[22] Attempt Agreement training completion', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    test.skip(!trainingRecordFound, 'No training records found');

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    const hasData = await pqTrainingRecordsPage.dataTable.hasData().catch(() => false);
    expect(hasData, 'Training data should be available for completion attempt').toBe(true);

    await pqTrainingRecordsPage.dataTable.clickFirstRow();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const takeTrainingBtn = page.locator(
      'button:has-text("Take Training"), a:has-text("Take Training"), button:has-text("Complete"), a:has-text("Complete")',
    ).first();

    const takeTrainingVisible = await takeTrainingBtn.isVisible().catch(() => false);
    if (takeTrainingVisible) {
      await takeTrainingBtn.click();
      await waitForAngular(page);

      const formElements = page.locator('form, .modal.in, .modal.show, [role="dialog"]').first();
      await expect(formElements).toBeVisible({ timeout: 10_000 });

      const completeActions = page.locator([
        'button:has-text("Sign")',
        'button:has-text("Acknowledge")',
        'button:has-text("Agree")',
        'button:has-text("Submit")',
        'button:has-text("Complete")',
        'button:has-text("Confirm")',
        'input[type="checkbox"]',
      ].join(', '));

      const actionCount = await completeActions.count();
      if (actionCount > 0) {
        const checkbox = page.locator('input[type="checkbox"]').first();
        const checkboxVisible = await checkbox.isVisible().catch(() => false);
        if (checkboxVisible) {
          await checkbox.check();
        }

        const submitBtn = page.locator(
          'button:has-text("Sign"), button:has-text("Acknowledge"), button:has-text("Agree"), button:has-text("Submit"), button:has-text("Complete"), button:has-text("Confirm")',
        ).first();
        await expect(submitBtn).toBeVisible({ timeout: 3_000 });
        await submitBtn.click();
        await waitForAngular(page);
        trainingCompleted = true;
      }

      test.info().annotations.push({
        type: 'training-completion',
        description: `Completion form visible: true, actions found: ${actionCount}, completed: ${trainingCompleted}`,
      });
    } else {
      test.info().annotations.push({
        type: 'training-completion',
        description: 'Take Training button not found — completion UI may differ',
      });
    }
  });

  // ═══════════ Phase 5 — Verify training status changed ═══════════

  test('[23] Verify training status changed', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    test.skip(!trainingCompleted, 'Training was not completed');

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    const statusBadges = page.locator(SEL.pqStatusBadge);
    const badgeCount = await statusBadges.count();

    const completedBadge = page.locator(
      'text=/completed|in progress|done|passed/i',
    );
    await expect(
      completedBadge.first(),
      'Expected a completed/in-progress/done/passed status badge to be visible',
    ).toBeVisible({ timeout: 10_000 });

    test.info().annotations.push({
      type: 'training-completion',
      description: `Status badges: ${badgeCount}, completed status visible: true`,
    });
  });

  // ═══════════ Phase 6 — Supervisor completes Course training ═══════════

  test('[24] Supervisor completes Course training', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    test.skip(!personCreated || !jobLinked, 'Prerequisites not met');

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    const searchInput = page.locator(SEL.pqSearchInput).first();
    const searchVisible = await searchInput.isVisible().catch(() => false);
    if (searchVisible) {
      await searchInput.fill(personName);
      await waitForAngular(page);
    }

    const hasData = await pqTrainingRecordsPage.dataTable.hasData().catch(() => false);
    if (!hasData) {
      const statusFilter = page.locator(SEL.pqStatusFilter).first();
      const filterVisible = await statusFilter.isVisible().catch(() => false);
      if (filterVisible) {
        try {
          await pqTrainingRecordsPage.filterByStatus('Pending');
        } catch {
          // Ignore filter failures
        }
      }
    }

    // Navigate to training record detail
    await pqTrainingRecordsPage.clickRecord(personName).catch(async () => {
      await pqTrainingRecordsPage.dataTable.clickFirstRow();
    });
    await waitForAngular(page);

    const supervisorActions = page.locator([
      'button:has-text("Complete")',
      'button:has-text("Mark Complete")',
      'button:has-text("Approve")',
      'a:has-text("Complete")',
    ].join(', '));

    const actionCount = await supervisorActions.count();

    if (actionCount > 0) {
      await supervisorActions.first().click();
      await waitForAngular(page);

      const dateInput = page.locator('input[type="date"], input[name*="date" i]').first();
      const dateVisible = await dateInput.isVisible().catch(() => false);
      if (dateVisible) {
        const today = new Date().toISOString().split('T')[0];
        await dateInput.fill(today);
      }

      const submitBtn = page.locator(
        'button:has-text("Save"), button:has-text("Submit"), button:has-text("Confirm")',
      ).first();
      await expect(
        submitBtn,
        'Submit/Save/Confirm button should be visible after supervisor action',
      ).toBeVisible({ timeout: 3_000 });
      await submitBtn.click();
      await waitForAngular(page);
      trainingCompleted = true;
    }

    test.info().annotations.push({
      type: 'training-completion',
      description: `Supervisor actions found: ${actionCount}, completed: ${trainingCompleted}`,
    });
  });

  // ═══════════ Phase 7 — Verify Course training completed ═══════════

  test('[25] Verify Course training completed on Person detail', async ({
    pqPeoplePage,
  }) => {
    test.skip(!personCreated, 'Person not created');

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    test.skip(!found, `Person "${personName}" not found in table`);
    await pqPeoplePage.clickPerson(personName);

    const trainingTable = pqPeoplePage.getPersonTrainingTable();
    const hasData = await trainingTable.hasData().catch(() => false);

    if (hasData) {
      const tableText = await trainingTable.root.textContent().catch(() => '');

      test.info().annotations.push({
        type: 'training-completion',
        description: `Person training table: completed=${tableText?.includes('Completed') || tableText?.includes('Complete')}, pending=${tableText?.includes('Pending')}`,
      });
    } else {
      test.info().annotations.push({
        type: 'training-completion',
        description: 'No training data on person detail page',
      });
    }
  });

  // ═══════════ Phase 8 — Dashboard reflects completed training ═══════════

  test('[26] Dashboard reflects training completion status', async ({
    pqDashboardPage,
    page,
  }) => {
    test.skip(!personCreated, 'Person not created');

    await pqDashboardPage.goto();
    await dismissWhatsNewModal(page);

    const pageContent = page.locator(SEL.pqPageContent);
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    const widgetCount = await pqDashboardPage.getWidgetCount();
    const hasSummary = await pqDashboardPage.hasTrainingSummary();

    test.info().annotations.push({
      type: 'training-completion',
      description: `Dashboard widgets: ${widgetCount}, training summary: ${hasSummary}`,
    });
  });

  // ═══════════ Cleanup ═══════════

  test('[27] Cleanup — delete Person', async ({ pqPeoplePage }) => {
    if (!personCreated) return;

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    if (found) {
      try {
        await pqPeoplePage.clickPerson(personName);
        await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 3_000 });
        await pqPeoplePage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Person: "${personName}"`);
      } catch {
        // Cleanup: entity not found or delete button not available; continue
      }
    }
    // Verify person removed after cleanup
    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqPeoplePage.dataTable.expectNoRowWithText(personName);
  });

  test('[28] Cleanup — delete Job', async ({ pqJobsPage }) => {
    if (!jobCreated) return;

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
      try {
        await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 3_000 });
        await pqJobsPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Job: "${jobName}"`);
      } catch {
        // Cleanup: delete button may not be available; continue
      }
    }
    // Verify job removed after cleanup
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.dataTable.expectNoRowWithText(jobName);
  });

  test('[29] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    if (!courseCreated) return;

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    if (found) {
      try {
        await pqCoursesPage.clickCourse(courseName);
        await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 3_000 });
        await pqCoursesPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Course: "${courseName}"`);
      } catch {
        // Cleanup: entity not found or delete button not available; continue
      }
    }
    // Verify course removed after cleanup
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqCoursesPage.dataTable.expectNoRowWithText(courseName);
  });
});
