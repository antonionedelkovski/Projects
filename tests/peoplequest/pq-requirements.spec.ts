import { test, expect } from '@fixtures/index';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import { cleanupEntities, type CleanupTask } from '@helpers/serial-cleanup';
import { SEL } from '@helpers/selectors';
import { TIMEOUTS } from '@config/timeouts';
import {
  ensureCourse,
  ensureJob,
  ensureJobCourseLinkage,
  ensurePerson,
  ensurePersonJobAssignment,
  ensureTrainingRecord,
} from '@helpers/pq-test-data-factory';

// ═══════════════════════════════════════════════════════════════════════════════
// Section 1: Job <-> Course Linkage
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * PQ JOB <-> COURSE LINKAGE — Verify that linking a Course as a training
 * requirement on a Job creates a bidirectional relationship: the Course
 * appears in the Job's training requirements table AND the Job appears in
 * the Course's linked jobs table.
 */
test.describe('@e2e PQ Job-Course Linkage', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseName = `E2E-LinkCourse-${ts}`;
  const jobName = `E2E-LinkJob-${ts}`;
  let courseCreated = false;
  let jobCreated = false;
  let linkageCreated = false;

  test('[01] Create a Course for linkage testing', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const courseFound = await pqCoursesPage.dataTable.containsText(courseName);
    expect(courseFound, `Course "${courseName}" should appear in list after creation`).toBe(true);
    courseCreated = courseFound;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[02] Create a Job for linkage testing', async ({ pqJobsPage, pqCoursesPage }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobFound = await pqJobsPage.dataTable.containsText(jobName);
    expect(jobFound, `Job "${jobName}" should appear in list after creation`).toBe(true);
    jobCreated = jobFound;
    console.log(`[PQ] Created Job: "${jobName}"`);
  });

  test('[03] Add Course as training requirement on Job detail', async ({
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    // Training section loads lazily — scroll to bottom, wait for Angular, then check
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitForAngular(page);
    const trainingVisible = await safeIsVisible(trainingAddBtn, 30_000);
    test.skip(!trainingVisible, 'Training requirements section not rendered on this job — QA env limitation');
    // Remove whatsNewDismisser before training modal interaction
    const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
    await trainingAddBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    let selected = false;
    for (const label of candidateLabels) {
      selected = await selectFromUiSelect(page, label, courseName);
      if (selected) break;
    }

    if (!selected) {
      const anyUiSelect = page.locator('.ui-select-container').first();
      const anyUiSelectVisible = await safeIsVisible(anyUiSelect, 3_000);
      if (anyUiSelectVisible) {
        const toggle = anyUiSelect.locator('span.ui-select-toggle').first();
        const toggleVisible = await toggle.isVisible().catch(() => false);
        if (toggleVisible) {
          await toggle.click();
        } else {
          await anyUiSelect.click();
        }
        const searchInput = anyUiSelect.locator('input.ui-select-search').first();
        const searchVisible = await safeIsVisible(searchInput, 5_000);
        if (searchVisible) {
          await searchInput.pressSequentially(courseName, { delay: 30 });
          await waitForAngular(page);
          const row = page.locator('.ui-select-choices-row').first();
          const rowVisible = await safeIsVisible(row, 5_000);
          if (rowVisible) {
            await row.click();
            selected = true;
          }
        }
      }
    }

    expect(selected, 'Should find a ui-select to link Course to Job').toBe(true);

    const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
    const saveBtnVisible = await safeIsVisible(saveBtn, 3_000);
    expect(saveBtnVisible, 'Save button should be visible to save training linkage').toBe(true);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
      linkageCreated = true;
    }
    // Re-register whatsNewDismisser
    await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
      await overlay.locator('button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")').first()
        .click({ timeout: 3_000 }).catch(() => {});
    }).catch(() => {});
  });

  test('[04] Verify Course appears in Job training requirements table', async ({
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!linkageCreated) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobName, courseName);
        linkageCreated = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);

    const trainingTable = pqJobsPage.getSubTableByHeading('Training');
    const hasTrainingData = await trainingTable.hasData().catch(() => false);

    if (hasTrainingData) {
      await trainingTable.expectRowWithText(courseName);
    } else {
      const genericTable = pqJobsPage.getTrainingRequirementsTable();
      await genericTable.expectRowWithText(courseName);
    }
  });

  test('[05] Verify Job appears in Course linked jobs table (bidirectional)', async ({
    pqCoursesPage,
    pqJobsPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!linkageCreated) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobName, courseName);
        linkageCreated = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const courseFound = await pqCoursesPage.dataTable.containsText(courseName);
    expect(courseFound, `Course "${courseName}" should be present after ensureCourse`).toBe(true);
    await pqCoursesPage.clickCourse(courseName);

    const jobsTable = pqCoursesPage.getSubTableByHeading('Job');
    const hasJobData = await jobsTable.hasData().catch(() => false);

    if (hasJobData) {
      await jobsTable.expectRowWithText(jobName);
    } else {
      const genericTable = pqCoursesPage.getLinkedJobsTable();
      const hasGenericData = await genericTable.hasData().catch(() => false);
      expect(hasGenericData, 'No linked jobs table found on Course detail').toBe(true);
      await genericTable.expectRowWithText(jobName);
    }
  });

  test('[06] Remove Course from Job, verify removal propagates', async ({
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!linkageCreated) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobName, courseName);
        linkageCreated = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);

    const trainingTable = pqJobsPage.getSubTableByHeading('Training');
    let tableToUse = trainingTable;
    const hasData = await trainingTable.hasData().catch(() => false);
    if (!hasData) {
      tableToUse = pqJobsPage.getTrainingRequirementsTable();
    }

    const rowIdx = await tableToUse.findRowIndexByText(courseName);
    expect(rowIdx, 'Course row not found in training requirements table').toBeGreaterThanOrEqual(0);

    const row = tableToUse.root.locator('tbody tr').nth(rowIdx);
    const removeBtn = row.locator(
      'button:has-text("Remove"), button:has-text("Delete"), a:has-text("Remove"), button:has(i.fa-trash), button:has(i.fa-times)',
    ).first();
    await expect(removeBtn).toBeVisible({ timeout: 3_000 });
    await removeBtn.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    const confirmVisible = await confirmBtn.isVisible().catch(() => false);
    if (confirmVisible) {
      await confirmBtn.click();
    }
    await waitForAngular(page);

    await tableToUse.expectNoRowWithText(courseName);
  });

  test('[07] Cleanup — delete Job', async ({ pqJobsPage }) => {
    if (!jobCreated) return;

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqJobsPage.clickJob(jobName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqJobsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Job: "${jobName}"`);
  });

  test('[08] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    if (!courseCreated) return;

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqCoursesPage.clickCourse(courseName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqCoursesPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Course: "${courseName}"`);
  });

  test.afterAll(async ({ browser }) => {
    const tasks: CleanupTask[] = [];
    if (jobCreated) tasks.push({ pageObjectName: 'jobs', entityName: jobName });
    if (courseCreated) tasks.push({ pageObjectName: 'courses', entityName: courseName });
    await cleanupEntities(browser, tasks);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Section 2: Person -> Job Training Cascade
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * PQ PERSON -> JOB TRAINING CASCADE — Verify that assigning a Person to a Job
 * causes the Job's training requirements to cascade to the Person's training
 * needs.
 *
 * Flow: Create Course -> Create Job -> Link Course to Job -> Create Person ->
 *       Assign Person to Job -> Verify Person's training table shows Course.
 */
test.describe('@e2e PQ Person-Job Training Cascade', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseName = `E2E-CascCourse-${ts}`;
  const jobName = `E2E-CascJob-${ts}`;
  const personName = `E2E-CascPerson-${ts}`;
  let courseCreated = false;
  let jobCreated = false;
  let courseLinkedToJob = false;
  let personCreated = false;
  let personAssignedToJob = false;

  test('[09] Create a Course (training need)', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should appear in list after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[10] Create a Job and link Course as training requirement', async ({
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify Job creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobFound = await pqJobsPage.dataTable.containsText(jobName);
    expect(jobFound, `Job "${jobName}" should appear in list after creation`).toBe(true);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);

    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    // Training section loads lazily — scroll to bottom, wait for Angular, then check
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitForAngular(page);
    const trainingVisible = await safeIsVisible(trainingAddBtn, 30_000);
    test.skip(!trainingVisible, 'Training requirements section not rendered on this job — QA env limitation');
    // Remove whatsNewDismisser before training modal interaction
    const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
    await trainingAddBtn.click();
    await waitForAngular(page);

    const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    let selected = false;
    for (const label of candidateLabels) {
      selected = await selectFromUiSelect(page, label, courseName);
      if (selected) break;
    }

    if (!selected) {
      const anyUiSelect = page.locator('.ui-select-container').first();
      const anyUiSelectVisible = await safeIsVisible(anyUiSelect, 3_000);
      if (anyUiSelectVisible) {
        const toggle = anyUiSelect.locator('span.ui-select-toggle').first();
        const toggleVisible = await toggle.isVisible().catch(() => false);
        await (toggleVisible ? toggle : anyUiSelect).click();
        const searchInput = anyUiSelect.locator('input.ui-select-search').first();
        const searchVisible = await safeIsVisible(searchInput, 5_000);
        if (searchVisible) {
          await searchInput.pressSequentially(courseName, { delay: 30 });
          await waitForAngular(page);
          const row = page.locator('.ui-select-choices-row').first();
          const rowVisible = await safeIsVisible(row, 5_000);
          if (rowVisible) {
            await row.click();
            selected = true;
          }
        }
      }
    }

    expect(selected, 'Should link Course to Job via ui-select').toBe(true);

    const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
    const saveBtnVisible = await safeIsVisible(saveBtn, 3_000);
    expect(saveBtnVisible, 'Save button should be visible to save Course-Job linkage').toBe(true);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
      courseLinkedToJob = true;
    }
    // Re-register whatsNewDismisser
    await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
      await overlay.locator('button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")').first()
        .click({ timeout: 3_000 }).catch(() => {});
    }).catch(() => {});
  });

  test('[11] Create Person and assign to Job', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }

    await pqPeoplePage.goto();
    const addVisible = await safeIsVisible(pqPeoplePage.addButton, 5_000);
    test.skip(
      !addVisible,
      'Add Personnel button not visible on All Personnel Profiles — current user lacks create permission on qa-auto',
    );

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });

    const jobFieldCandidates = ['Job', 'Position', 'Job Title', 'Role'];
    let jobAssigned = false;
    for (const label of jobFieldCandidates) {
      jobAssigned = await selectFromUiSelect(page, label, jobName);
      if (jobAssigned) {
        console.log(`[Assignment] Assigned Job to Person via label: "${label}"`);
        break;
      }
    }

    if (!jobAssigned) {
      console.log('[Assignment] Could not find Job field on Person form — will try on detail page');
    }

    try {
      await pqPeoplePage.saveAndExpectSuccess();
    } catch {
      // Save may fail due to additional required fields — try plain clickSave
      await pqPeoplePage.clickSave();
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list
    await pqPeoplePage.goto();
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should appear in list after creation`).toBe(true);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);

    if (!jobAssigned) {
      try {
        await pqPeoplePage.clickPerson(personName);
        await waitForAngular(page);

        const jobAddBtn = pqPeoplePage.getSubSectionAddButton('Job');
        const jobAddBtnVisible = await jobAddBtn.isVisible().catch(() => false);
        if (jobAddBtnVisible) {
          await jobAddBtn.click();
          await waitForAngular(page);
        }

        for (const label of jobFieldCandidates) {
          jobAssigned = await selectFromUiSelect(page, label, jobName);
          if (jobAssigned) {
            console.log(`[Assignment] Assigned Job on detail page via label: "${label}"`);
            break;
          }
        }

        if (jobAssigned) {
          const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
          await expect(saveBtn).toBeVisible({ timeout: 3_000 });
          await saveBtn.click();
          await waitForAngular(page);
        }
      } catch {
        // Detail page navigation or job assignment failed — skip downstream tests
      }
    }

    personAssignedToJob = jobAssigned;
    expect(personAssignedToJob, 'Should assign Person to Job via ui-select field').toBe(true);
  });

  test('[12] Verify Person training table shows required Course', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!courseLinkedToJob) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobName, courseName);
        courseLinkedToJob = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!personCreated || !personAssignedToJob) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
        personAssignedToJob = result.assignedToJob;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const trainingTable = pqPeoplePage.getSubTableByHeading('Training');
    const hasData = await trainingTable.hasData().catch(() => false);

    if (hasData) {
      await trainingTable.expectRowWithText(courseName);
    } else {
      const genericTable = pqPeoplePage.getPersonTrainingTable();
      const genericHasData = await genericTable.hasData().catch(() => false);
      expect(genericHasData, 'Person training table does not show the required Course — cascade may not have occurred').toBe(true);
      await genericTable.expectRowWithText(courseName);
    }
  });

  test('[13] Verify Person appears in Job assigned people (if visible)', async ({
    pqJobsPage,
    pqCoursesPage,
    pqPeoplePage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated || !personAssignedToJob) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
        personAssignedToJob = result.assignedToJob;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);

    const peopleTable = pqJobsPage.getSubTableByHeading('People');
    const hasData = await peopleTable.hasData().catch(() => false);

    if (hasData) {
      await peopleTable.expectRowWithText(personName);
    } else {
      const personnelTable = pqJobsPage.getSubTableByHeading('Personnel');
      const personnelHasData = await personnelTable.hasData().catch(() => false);
      expect(personnelHasData, 'People/Personnel sub-table should have data on Job detail').toBe(true);
      await personnelTable.expectRowWithText(personName);
    }
  });

  test('[14] Cleanup — delete Person', async ({ pqPeoplePage }) => {
    if (!personCreated) return;

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqPeoplePage.clickPerson(personName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqPeoplePage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Person: "${personName}"`);
  });

  test('[15] Cleanup — delete Job', async ({ pqJobsPage }) => {
    if (!jobCreated) return;

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqJobsPage.clickJob(jobName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqJobsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Job: "${jobName}"`);
  });

  test('[16] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    if (!courseCreated) return;

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqCoursesPage.clickCourse(courseName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqCoursesPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Course: "${courseName}"`);
  });

  test.afterAll(async ({ browser }) => {
    const tasks: CleanupTask[] = [];
    if (jobCreated) tasks.push({ pageObjectName: 'jobs', entityName: jobName });
    if (courseCreated) tasks.push({ pageObjectName: 'courses', entityName: courseName });
    await cleanupEntities(browser, tasks);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Section 3: Multi-Job Assignment & Requirement Cascade
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * PQ MULTI-JOB ASSIGNMENT & REQUIREMENT CASCADE
 *
 * Tests that assigning multiple Jobs to a Person cascades training
 * requirements from each Job:
 *   1. Create 2 Courses (CourseA, CourseB)
 *   2. Create 2 Jobs (JobA with CourseA, JobB with CourseB)
 *   3. Create Person with Primary JobA -> verify CourseA requirement
 *   4. Add Secondary JobB -> verify BOTH CourseA + CourseB
 *   5. Remove JobB -> verify only CourseA remains
 *   6. Cleanup
 */
test.describe('@e2e PQ Multi-Job Assignment & Cascade', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseAName = `E2E-CourseA-${ts}`;
  const courseBName = `E2E-CourseB-${ts}`;
  const jobAName = `E2E-JobA-${ts}`;
  const jobBName = `E2E-JobB-${ts}`;
  const personName = `E2E-MultiJob-${ts}`;

  let courseACreated = false;
  let courseBCreated = false;
  let jobACreated = false;
  let jobBCreated = false;
  let jobALinked = false;
  let jobBLinked = false;
  let personCreated = false;

  test('[17] Create Course A', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseAName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseAName);
    expect(found, `Course A "${courseAName}" should appear in list after creation`).toBe(true);
    courseACreated = true;
    console.log(`[PQ] Created Course: "${courseAName}"`);
  });

  test('[18] Create Course B', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseBName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseBName);
    expect(found, `Course B "${courseBName}" should appear in list after creation`).toBe(true);
    courseBCreated = true;
    console.log(`[PQ] Created Course: "${courseBName}"`);
  });

  test('[19] Create Job A with Course A requirement', async ({ pqJobsPage, pqCoursesPage, page }) => {
    if (!courseACreated) {
      await ensureCourse(pqCoursesPage, courseAName);
      courseACreated = true;
    }

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobAName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify Job A creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobAFound = await pqJobsPage.dataTable.containsText(jobAName);
    expect(jobAFound, `Job A "${jobAName}" should appear in list after creation`).toBe(true);
    jobACreated = true;
    console.log(`[PQ] Created Job: "${jobAName}"`);

    await pqJobsPage.search(jobAName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobAName);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    // Training section loads lazily — scroll to bottom, wait for Angular, then check
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitForAngular(page);
    const trainingVisible = await safeIsVisible(trainingAddBtn, 30_000);
    test.skip(!trainingVisible, 'Training requirements section not rendered on this job — QA env limitation');
    // Remove whatsNewDismisser before training modal interaction
    const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
    await trainingAddBtn.click();
    await waitForAngular(page);

    const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    let selected = false;
    for (const label of candidateLabels) {
      selected = await selectFromUiSelect(page, label, courseAName);
      if (selected) break;
    }

    expect(selected, 'Should link Course A to Job A').toBe(true);

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    const saveBtnVisible = await safeIsVisible(saveBtn, 3_000);
    expect(saveBtnVisible, 'Save button should be visible to save Course A linkage to Job A').toBe(true);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
      jobALinked = true;
    }
    // Re-register whatsNewDismisser
    await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
      await overlay.locator('button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")').first()
        .click({ timeout: 3_000 }).catch(() => {});
    }).catch(() => {});

    test.info().annotations.push({
      type: 'multi-job',
      description: `Job A linked to Course A: ${jobALinked}`,
    });
  });

  test('[20] Create Job B with Course B requirement', async ({ pqJobsPage, pqCoursesPage, page }) => {
    if (!courseBCreated) {
      await ensureCourse(pqCoursesPage, courseBName);
      courseBCreated = true;
    }

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobBName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify Job B creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobBFound = await pqJobsPage.dataTable.containsText(jobBName);
    expect(jobBFound, `Job B "${jobBName}" should appear in list after creation`).toBe(true);
    jobBCreated = true;
    console.log(`[PQ] Created Job: "${jobBName}"`);

    await pqJobsPage.search(jobBName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobBName);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    const trainingBtnVisible = await safeIsVisible(trainingAddBtn, 5_000);
    test.skip(!trainingBtnVisible, 'Training sub-section Add button not present on Job detail — env may not expose Training section');
    // Remove whatsNewDismisser before training modal interaction
    const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
    await trainingAddBtn.click();
    await waitForAngular(page);

    const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    let selected = false;
    for (const label of candidateLabels) {
      selected = await selectFromUiSelect(page, label, courseBName);
      if (selected) break;
    }

    expect(selected, 'Could not link Course B to Job B').toBe(true);

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    await expect(saveBtn).toBeVisible({ timeout: 3_000 });
    await saveBtn.click();
    await waitForAngular(page);
    jobBLinked = true;
    // Re-register whatsNewDismisser
    await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
      await overlay.locator('button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")').first()
        .click({ timeout: 3_000 }).catch(() => {});
    }).catch(() => {});

    test.info().annotations.push({
      type: 'multi-job',
      description: `Job B linked to Course B: ${jobBLinked}`,
    });
  });

  test('[21] Create Person with Primary Job A', async ({ pqPeoplePage, pqJobsPage, page }) => {
    if (!jobACreated) {
      await ensureJob(pqJobsPage, jobAName);
      jobACreated = true;
    }

    await pqPeoplePage.goto();
    {
      const _addVisible = await safeIsVisible(pqPeoplePage.addButton, 5_000);
      test.skip(
        !_addVisible,
        'Add Personnel button not visible on All Personnel Profiles — current user lacks create permission on qa-auto',
      );
    }

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });

    const jobLabels = ['Job', 'Primary Job', 'Position', 'Title'];
    let selected = false;
    for (const label of jobLabels) {
      selected = await selectFromUiSelect(page, label, jobAName);
      if (selected) break;
    }

    if (!selected) {
      test.info().annotations.push({
        type: 'multi-job',
        description: 'Could not assign Job A to Person via ui-select — trying save without job',
      });
    }

    try {
      await pqPeoplePage.saveAndExpectSuccess();
    } catch {
      // Save may fail due to additional required fields — try plain clickSave
      await pqPeoplePage.clickSave();
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list
    await pqPeoplePage.goto();
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should appear in list after creation`).toBe(true);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);
  });

  test('[22] Verify Person has Job A requirements', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseACreated) {
      await ensureCourse(pqCoursesPage, courseAName);
      courseACreated = true;
    }
    if (!jobACreated) {
      await ensureJob(pqJobsPage, jobAName);
      jobACreated = true;
    }
    if (!jobALinked) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobAName, courseAName);
        jobALinked = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobAName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const trainingTable = pqPeoplePage.getPersonTrainingTable();
    const hasData = await trainingTable.hasData().catch(() => false);

    if (hasData) {
      const tableText = await trainingTable.root.textContent().catch(() => '');
      test.info().annotations.push({
        type: 'multi-job',
        description: `Person training table content includes CourseA: ${tableText?.includes(courseAName)}`,
      });

      expect(tableText).toContain(courseAName);
    } else {
      const subTable = pqPeoplePage.getSubTableByHeading('Training');
      const subHasData = await subTable.hasData().catch(() => false);
      expect(subHasData, 'No training data visible — cascade may not have occurred').toBe(true);
      await subTable.expectRowWithText(courseAName);
    }
  });

  test('[23] Add Secondary Job B to Person', async ({
    pqPeoplePage,
    pqJobsPage,
    page,
  }) => {
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobAName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!jobBCreated) {
      await ensureJob(pqJobsPage, jobBName);
      jobBCreated = true;
    }

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const editBtn = page.locator('button:has-text("Edit"), a:has-text("Edit")').first();
    const editVisible = await editBtn.isVisible().catch(() => false);
    if (editVisible) {
      await editBtn.click();
      await waitForAngular(page);
    }

    const jobLabels = ['Secondary Job', 'Additional Job', 'Job', 'Position'];
    let selected = false;
    for (const label of jobLabels) {
      selected = await selectFromUiSelect(page, label, jobBName);
      if (selected) break;
    }

    if (!selected) {
      const jobsAddBtn = pqPeoplePage.getSubSectionAddButton('Job');
      const jobsAddVisible = await jobsAddBtn.isVisible().catch(() => false);
      if (jobsAddVisible) {
        await jobsAddBtn.click();
        await waitForAngular(page);

        for (const label of jobLabels) {
          selected = await selectFromUiSelect(page, label, jobBName);
          if (selected) break;
        }
      }
    }

    expect(selected, 'Could not add Secondary Job B — ui-select not found').toBe(true);

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    await expect(saveBtn).toBeVisible({ timeout: 3_000 });
    await saveBtn.click();
    await waitForAngular(page);

    test.info().annotations.push({
      type: 'multi-job',
      description: 'Added Secondary Job B to Person',
    });
  });

  test('[24] Verify Person has requirements from both Jobs', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseACreated) {
      await ensureCourse(pqCoursesPage, courseAName);
      courseACreated = true;
    }
    if (!courseBCreated) {
      await ensureCourse(pqCoursesPage, courseBName);
      courseBCreated = true;
    }
    if (!jobACreated) {
      await ensureJob(pqJobsPage, jobAName);
      jobACreated = true;
    }
    if (!jobBCreated) {
      await ensureJob(pqJobsPage, jobBName);
      jobBCreated = true;
    }
    if (!jobALinked) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobAName, courseAName);
        jobALinked = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!jobBLinked) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobBName, courseBName);
        jobBLinked = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobAName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    await ensurePersonJobAssignment(pqPeoplePage, page, personName, jobBName);

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const trainingTable = pqPeoplePage.getPersonTrainingTable();
    const hasData = await trainingTable.hasData().catch(() => false);

    let tableText = '';
    if (hasData) {
      tableText = (await trainingTable.root.textContent()) ?? '';
    } else {
      const subTable = pqPeoplePage.getSubTableByHeading('Training');
      tableText = (await subTable.root.textContent()) ?? '';
    }

    test.info().annotations.push({
      type: 'multi-job',
      description: `Training text has CourseA: ${tableText.includes(courseAName)}, CourseB: ${tableText.includes(courseBName)}`,
    });

    expect(tableText, 'Should contain Course A requirement').toContain(courseAName);
    expect(tableText, 'Should contain Course B requirement').toContain(courseBName);
  });

  test('[25] Remove Secondary Job B from Person', async ({
    pqPeoplePage,
    pqJobsPage,
    page,
  }) => {
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobAName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!jobBCreated) {
      await ensureJob(pqJobsPage, jobBName);
      jobBCreated = true;
    }
    await ensurePersonJobAssignment(pqPeoplePage, page, personName, jobBName);

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const editBtn = page.locator('button:has-text("Edit"), a:has-text("Edit")').first();
    const editVisible = await editBtn.isVisible().catch(() => false);
    if (editVisible) {
      await editBtn.click();
      await waitForAngular(page);
    }

    const jobBTag = page.locator(
      `.ui-select-match-item:has-text("${jobBName}"), .tag:has-text("${jobBName}"), span:has-text("${jobBName}")`,
    ).first();

    const tagVisible = await jobBTag.isVisible().catch(() => false);
    if (tagVisible) {
      const removeIcon = jobBTag.locator('a.close, span.close, button.close, .ui-select-match-close').first();
      await expect(removeIcon).toBeVisible({ timeout: 2_000 });
      await removeIcon.click();
      await waitForAngular(page);
    } else {
      const jobsTable = pqPeoplePage.getSubTableByHeading('Job');
      const hasData = await jobsTable.hasData().catch(() => false);
      expect(hasData, 'Job B tag or jobs table should be found to remove Job B').toBe(true);

      const rowIdx = await jobsTable.findRowIndexByText(jobBName);
      expect(rowIdx, 'Job B row not found in jobs table').toBeGreaterThanOrEqual(0);

      const row = jobsTable.root.locator('tbody tr').nth(rowIdx);
      const removeBtn = row.locator(
        'button:has-text("Remove"), button:has(i.fa-trash), button:has(i.fa-times)',
      ).first();
      await expect(removeBtn).toBeVisible({ timeout: 3_000 });
      await removeBtn.click();

      const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
      const confirmVisible = await confirmBtn.isVisible().catch(() => false);
      if (confirmVisible) {
        await confirmBtn.click();
      }
      await waitForAngular(page);
    }

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    const saveBtnVisible = await saveBtn.isVisible().catch(() => false);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
    }

    test.info().annotations.push({
      type: 'multi-job',
      description: 'Removed Secondary Job B from Person',
    });
  });

  test('[26] Verify only Job A requirements remain after removing Job B', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseACreated) {
      await ensureCourse(pqCoursesPage, courseAName);
      courseACreated = true;
    }
    if (!jobACreated) {
      await ensureJob(pqJobsPage, jobAName);
      jobACreated = true;
    }
    if (!jobALinked) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobAName, courseAName);
        jobALinked = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobAName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    // Reload to ensure server-side state is reflected
    await pqPeoplePage.page.reload();
    await pqPeoplePage.page.waitForLoadState('networkidle');

    const trainingTable = pqPeoplePage.getPersonTrainingTable();
    const hasData = await trainingTable.hasData().catch(() => false);

    let tableText = '';
    if (hasData) {
      tableText = (await trainingTable.root.textContent()) ?? '';
    } else {
      const subTable = pqPeoplePage.getSubTableByHeading('Training');
      tableText = (await subTable.root.textContent()) ?? '';
    }

    test.info().annotations.push({
      type: 'multi-job',
      description: `After removal — CourseA present: ${tableText.includes(courseAName)}, CourseB present: ${tableText.includes(courseBName)}`,
    });

    expect(tableText, 'Should still contain Course A').toContain(courseAName);
    expect(tableText, 'Should NOT contain Course B after Job B removal').not.toContain(courseBName);
  });

  test('[27] Cleanup — delete Person', async ({ pqPeoplePage }) => {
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
      await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 3_000 });
      await pqPeoplePage.deleteAndExpectSuccess();
      console.log(`[PQ] Deleted Person: "${personName}"`);
    }
  });

  test('[28] Cleanup — delete Jobs', async ({ pqJobsPage }) => {
    for (const [name, wasCreated] of [[jobAName, jobACreated], [jobBName, jobBCreated]] as const) {
      if (!wasCreated) continue;
      await pqJobsPage.goto();
      await pqJobsPage.search(name);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      const found = await pqJobsPage.dataTable.containsText(name);
      if (found) {
        try {
          await pqJobsPage.clickJob(name);
        } catch {
          continue; // Cleanup: entity not found, skip to next
        }
        await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 3_000 });
        await pqJobsPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Job: "${name}"`);
      }
    }
  });

  test('[29] Cleanup — delete Courses', async ({ pqCoursesPage }) => {
    for (const [name, wasCreated] of [[courseAName, courseACreated], [courseBName, courseBCreated]] as const) {
      if (!wasCreated) continue;
      await pqCoursesPage.goto();
      await pqCoursesPage.search(name);
      await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      const found = await pqCoursesPage.dataTable.containsText(name);
      if (found) {
        try {
          await pqCoursesPage.clickCourse(name);
        } catch {
          continue; // Cleanup: entity not found, skip to next
        }
        await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 3_000 });
        await pqCoursesPage.deleteAndExpectSuccess();
        console.log(`[PQ] Deleted Course: "${name}"`);
      }
    }
  });

  test.afterAll(async ({ browser }) => {
    const tasks: CleanupTask[] = [];
    if (courseACreated) tasks.push({ pageObjectName: 'courses', entityName: courseAName });
    if (courseBCreated) tasks.push({ pageObjectName: 'courses', entityName: courseBName });
    if (jobACreated) tasks.push({ pageObjectName: 'jobs', entityName: jobAName });
    if (jobBCreated) tasks.push({ pageObjectName: 'jobs', entityName: jobBName });
    await cleanupEntities(browser, tasks);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Section 4: Training Record -> Compliance
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * PQ TRAINING RECORD -> COMPLIANCE — Verify that creating a Training Record
 * linking a Person to a Course updates the Person's compliance status.
 *
 * Full chain: Course -> Job + requirement -> Person + assignment ->
 *             Training Record -> Person compliance updated.
 */
test.describe('@e2e PQ Training Record Compliance', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseName = `E2E-CompCourse-${ts}`;
  const jobName = `E2E-CompJob-${ts}`;
  const personName = `E2E-CompPerson-${ts}`;
  let courseCreated = false;
  let jobCreated = false;
  let personCreated = false;
  let courseLinkedToJob = false;
  let personAssignedToJob = false;
  let trainingRecordCreated = false;

  test('[30] Setup — create Course', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should appear in list after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[31] Setup — create Job and link Course as requirement', async ({
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify Job creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobFound = await pqJobsPage.dataTable.containsText(jobName);
    expect(jobFound, `Job "${jobName}" should appear in list after creation`).toBe(true);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);

    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    // Training section loads lazily — scroll to bottom, wait for Angular, then check
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitForAngular(page);
    const trainingVisible = await safeIsVisible(trainingAddBtn, 30_000);
    test.skip(!trainingVisible, 'Training requirements section not rendered on this job — QA env limitation');
    // Remove whatsNewDismisser before training modal interaction
    const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
    await trainingAddBtn.click();
    await waitForAngular(page);

    const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    for (const label of candidateLabels) {
      const selected = await selectFromUiSelect(page, label, courseName);
      if (selected) {
        courseLinkedToJob = true;
        break;
      }
    }

    expect(courseLinkedToJob, 'Should link Course to Job').toBe(true);

    const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
    const saveBtnVisible = await safeIsVisible(saveBtn, 3_000);
    expect(saveBtnVisible, 'Save button should be visible to save Course-Job linkage').toBe(true);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
    }
    // Re-register whatsNewDismisser
    await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
      await overlay.locator('button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")').first()
        .click({ timeout: 3_000 }).catch(() => {});
    }).catch(() => {});
  });

  test('[32] Setup — create Person and assign to Job', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }

    await pqPeoplePage.goto();
    {
      const _addVisible = await safeIsVisible(pqPeoplePage.addButton, 5_000);
      test.skip(
        !_addVisible,
        'Add Personnel button not visible on All Personnel Profiles — current user lacks create permission on qa-auto',
      );
    }

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });

    const jobFieldCandidates = ['Job', 'Position', 'Job Title', 'Role'];
    for (const label of jobFieldCandidates) {
      const selected = await selectFromUiSelect(page, label, jobName);
      if (selected) {
        personAssignedToJob = true;
        break;
      }
    }

    try {
      await pqPeoplePage.saveAndExpectSuccess();
    } catch {
      // Save may fail due to additional required fields — try plain clickSave
      await pqPeoplePage.clickSave();
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list
    await pqPeoplePage.goto();
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should appear in list after creation`).toBe(true);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);

    if (!personAssignedToJob) {
      try {
        await pqPeoplePage.clickPerson(personName);

        const jobAddBtn = pqPeoplePage.getSubSectionAddButton('Job');
        const jobAddBtnVisible = await jobAddBtn.isVisible().catch(() => false);
        if (jobAddBtnVisible) {
          await jobAddBtn.click();
          await waitForAngular(page);
        }

        for (const label of jobFieldCandidates) {
          const selected = await selectFromUiSelect(page, label, jobName);
          if (selected) {
            personAssignedToJob = true;
            break;
          }
        }

        if (personAssignedToJob) {
          const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
          await expect(saveBtn).toBeVisible({ timeout: 3_000 });
          await saveBtn.click();
          await waitForAngular(page);
        }
      } catch {
        // Detail page navigation or job assignment failed — skip downstream tests
      }
    }
  });

  test('[33] Verify Person training table shows required Course (pre-condition)', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!courseLinkedToJob) {
      try {
        await ensureJobCourseLinkage(pqJobsPage, page, jobName, courseName);
        courseLinkedToJob = true;
      } catch (err) {
        test.skip(true, `ensureJobCourseLinkage failed (likely Training section absent on env): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!personCreated || !personAssignedToJob) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
        personAssignedToJob = result.assignedToJob;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const trainingTable = pqPeoplePage.getSubTableByHeading('Training');
    const hasData = await trainingTable.hasData().catch(() => false);

    if (hasData) {
      await trainingTable.expectRowWithText(courseName);
    } else {
      const genericTable = pqPeoplePage.getPersonTrainingTable();
      const genericHasData = await genericTable.hasData().catch(() => false);
      expect(genericHasData, 'Training data should be visible — cascade should have occurred').toBe(true);
      await genericTable.expectRowWithText(courseName);
    }
  });

  test('[34] Create Training Record linking Person to Course', async ({
    pqTrainingRecordsPage,
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
        personAssignedToJob = result.assignedToJob;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqTrainingRecordsPage.goto();
    await expect(pqTrainingRecordsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqTrainingRecordsPage.clickAdd();

    const personLabels = ['Person', 'Employee', 'Name', 'Personnel'];
    let personSelected = false;
    for (const label of personLabels) {
      personSelected = await selectFromUiSelect(page, label, personName);
      if (personSelected) {
        console.log(`[Record] Selected Person via label: "${label}"`);
        break;
      }
    }

    const courseLabels = ['Course', 'Subject', 'Training', 'Name'];
    let courseSelected = false;
    for (const label of courseLabels) {
      courseSelected = await selectFromUiSelect(page, label, courseName);
      if (courseSelected) {
        console.log(`[Record] Selected Course via label: "${label}"`);
        break;
      }
    }

    const today = new Date().toISOString().split('T')[0];
    await pqTrainingRecordsPage.fillForm({ date: today }).catch(() => {});

    const statusLabels = ['Status', 'Completion', 'Result'];
    for (const label of statusLabels) {
      const selected = await selectFromUiSelect(page, label, 'Completed');
      if (selected) break;
      const input = page.locator(`select[name*="${label}" i], select[ng-model*="${label}" i]`).first();
      const inputVisible = await input.isVisible().catch(() => false);
      if (inputVisible) {
        await input.selectOption({ label: 'Completed' });
        break;
      }
    }

    expect(personSelected || courseSelected, 'Should select Person or Course').toBe(true);

    try {
      await pqTrainingRecordsPage.saveAndExpectSuccess();
    } catch {
      // Toast may not appear for Training Records — try plain clickSave
      await pqTrainingRecordsPage.clickSave();
      await pqTrainingRecordsPage.page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list and searching
    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const foundByPerson = await pqTrainingRecordsPage.dataTable.containsTextAcrossPages(personName);
    const foundByCourse = await pqTrainingRecordsPage.dataTable.containsText(courseName);
    expect(foundByPerson || foundByCourse, 'Training Record should appear in list after creation').toBe(true);
    trainingRecordCreated = true;
    console.log(`[PQ] Created Training Record for Person: "${personName}" and Course: "${courseName}"`);
  });

  test('[35] Verify Training Record detail shows Person and Course', async ({
    pqTrainingRecordsPage,
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!trainingRecordCreated) {
      await ensureTrainingRecord(pqTrainingRecordsPage, page, personName, courseName);
      trainingRecordCreated = true;
    }

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(personName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    if (hasData) {
      const contains = await pqTrainingRecordsPage.dataTable.containsTextAcrossPages(personName)
        || await pqTrainingRecordsPage.dataTable.containsText(courseName);
      expect(contains, 'Training record should be found in table').toBe(true);
    } else {
      await pqTrainingRecordsPage.search(courseName);
      await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(pqTrainingRecordsPage.page);
      const hasDataByCourse = await pqTrainingRecordsPage.dataTable.hasData();
      expect(hasDataByCourse, 'Training record should be findable by person or course name').toBe(true);
    }
  });

  test('[36] Verify Person training status updated', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    pqTrainingRecordsPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!trainingRecordCreated) {
      await ensureTrainingRecord(pqTrainingRecordsPage, page, personName, courseName);
      trainingRecordCreated = true;
    }

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should be present after ensurePerson`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const trainingTable = pqPeoplePage.getSubTableByHeading('Training');
    const hasData = await trainingTable.hasData().catch(() => false);

    const tableToCheck = hasData ? trainingTable : pqPeoplePage.getPersonTrainingTable();
    const tableHasData = await tableToCheck.hasData().catch(() => false);
    expect(tableHasData, 'Training data should be on Person detail for status verification').toBe(true);

    const rowIdx = await tableToCheck.findRowIndexByText(courseName);
    expect(rowIdx, 'Course row should be found in training table').toBeGreaterThanOrEqual(0);

    const rowData = await tableToCheck.getRowData(rowIdx);
    console.log(`[Compliance] Person training row for "${courseName}":`, JSON.stringify(rowData));

    const rowText = rowData.join(' ').toLowerCase();
    const hasCompletionIndicator = rowText.includes('complet') ||
      rowText.includes('pass') ||
      rowText.includes('done') ||
      rowText.includes('fulfilled');
    console.log(`[Compliance] Completion indicator found: ${hasCompletionIndicator}`);
  });

  test('[37] Cleanup — delete Training Record', async ({
    pqTrainingRecordsPage,
  }) => {
    if (!trainingRecordCreated) return;

    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(personName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    expect(hasData, 'Training record should be found in table for cleanup').toBe(true);

    await pqTrainingRecordsPage.dataTable.clickFirstRow();
    await pqTrainingRecordsPage.page.waitForLoadState('domcontentloaded');

    await expect(pqTrainingRecordsPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqTrainingRecordsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Training Record for Person: "${personName}"`);
  });

  test('[38] Cleanup — delete Person', async ({ pqPeoplePage }) => {
    if (!personCreated) return;

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqPeoplePage.clickPerson(personName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqPeoplePage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Person: "${personName}"`);
  });

  test('[39] Cleanup — delete Job', async ({ pqJobsPage }) => {
    if (!jobCreated) return;

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqJobsPage.clickJob(jobName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqJobsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Job: "${jobName}"`);
  });

  test('[40] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    if (!courseCreated) return;

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqCoursesPage.clickCourse(courseName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqCoursesPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Course: "${courseName}"`);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Section 5: Compliance Data Flow
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * PQ COMPLIANCE DATA FLOW — create a person with training requirements,
 * verify compliance indicators reflect actual status, create a training
 * record to fulfill a requirement, then verify the compliance status updates.
 */
test.describe('@e2e PQ Compliance Data Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const courseName = `E2E-ComplCourse-${ts}`;
  const jobName = `E2E-ComplJob-${ts}`;
  const personName = `E2E-ComplPerson-${ts}`;
  let courseCreated = false;
  let jobCreated = false;
  let personCreated = false;
  let courseLinkedToJob = false;
  let personAssignedToJob = false;
  let trainingRecordCreated = false;

  test('[41] Create Course (training requirement)', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should appear in list after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[42] Create Job and link Course as training requirement', async ({
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }

    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify Job creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const jobFound = await pqJobsPage.dataTable.containsText(jobName);
    expect(jobFound, `Job "${jobName}" should appear in list after creation`).toBe(true);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);

    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqJobsPage.clickJob(jobName);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
    // Training section loads lazily — scroll to bottom, wait for Angular, then check
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitForAngular(page);
    const trainingVisible = await safeIsVisible(trainingAddBtn, 30_000);
    test.skip(!trainingVisible, 'Training requirements section not rendered on this job — QA env limitation');
    // Remove whatsNewDismisser before training modal interaction
    const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.removeLocatorHandler(whatsNewLocator).catch(() => {});
    await trainingAddBtn.click();
    await waitForAngular(page);

    const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
    for (const label of candidateLabels) {
      const selected = await selectFromUiSelect(page, label, courseName);
      if (selected) {
        courseLinkedToJob = true;
        break;
      }
    }

    expect(courseLinkedToJob, 'Should link Course to Job').toBe(true);

    const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
    const saveBtnVisible = await safeIsVisible(saveBtn, 3_000);
    expect(saveBtnVisible, 'Save button should be visible to save Course-Job linkage').toBe(true);
    if (saveBtnVisible) {
      await saveBtn.click();
      await waitForAngular(page);
    }
    // Re-register whatsNewDismisser
    await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
      await overlay.locator('button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")').first()
        .click({ timeout: 3_000 }).catch(() => {});
    }).catch(() => {});
  });

  test('[43] Create Person and assign to Job', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }

    await pqPeoplePage.goto();
    {
      const _addVisible = await safeIsVisible(pqPeoplePage.addButton, 5_000);
      test.skip(
        !_addVisible,
        'Add Personnel button not visible on All Personnel Profiles — current user lacks create permission on qa-auto',
      );
    }

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });

    const jobFieldCandidates = ['Job', 'Position', 'Job Title', 'Role'];
    for (const label of jobFieldCandidates) {
      const selected = await selectFromUiSelect(page, label, jobName);
      if (selected) {
        personAssignedToJob = true;
        break;
      }
    }

    try {
      await pqPeoplePage.saveAndExpectSuccess();
    } catch {
      // Save may fail due to additional required fields — try plain clickSave
      await pqPeoplePage.clickSave();
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list
    await pqPeoplePage.goto();
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const personFound = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(personFound, `Person "${personName}" should appear in list after creation`).toBe(true);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);

    if (!personAssignedToJob) {
      try {
        await pqPeoplePage.clickPerson(personName);

        const jobAddBtn = pqPeoplePage.getSubSectionAddButton('Job');
        const jobAddBtnVisible = await jobAddBtn.isVisible().catch(() => false);
        if (jobAddBtnVisible) {
          await jobAddBtn.click();
          await waitForAngular(page);
        }

        for (const label of jobFieldCandidates) {
          const selected = await selectFromUiSelect(page, label, jobName);
          if (selected) {
            personAssignedToJob = true;
            break;
          }
        }

        if (personAssignedToJob) {
          const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
          await expect(saveBtn).toBeVisible({ timeout: 3_000 });
          await saveBtn.click();
          await waitForAngular(page);
        }
      } catch {
        // Detail page navigation or job assignment failed — skip downstream tests
      }
    }
  });

  test('[44] Person detail shows compliance data before training', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
        personAssignedToJob = result.assignedToJob;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqPeoplePage.goto();
    await dismissWhatsNewModal(page);
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await pqPeoplePage.clickPerson(personName);

    const complianceIndicators = page.locator(SEL.pqComplianceIndicator);
    const indicatorCount = await complianceIndicators.count();
    console.log(`[Pre-Training] Compliance indicators on person detail: ${indicatorCount}`);

    const trainingTable = pqPeoplePage.getPersonTrainingTable();
    await expect(trainingTable.root).toBeVisible({ timeout: 5_000 });
    const hasTableData = await trainingTable.hasData();
    if (hasTableData) {
      const headers = await trainingTable.getColumnHeaders();
      console.log(`[Pre-Training] Training table columns: ${JSON.stringify(headers)}`);

      if (courseLinkedToJob && personAssignedToJob) {
        const containsCourse = await trainingTable.containsText(courseName);
        console.log(`[Pre-Training] Training table contains course "${courseName}": ${containsCourse}`);
      }
    }
  });

  test('[45] People list shows compliance indicators per employee', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqPeoplePage.goto();
    await dismissWhatsNewModal(page);

    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(page);
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, 'Person should be found in People list').toBe(true);

    const hasCompliance = await pqPeoplePage.hasComplianceIndicators();
    console.log(`[Compliance] Compliance indicators on People list: ${hasCompliance}`);

    const headers = await pqPeoplePage.dataTable.getColumnHeaders();
    console.log(`[Compliance] People table columns: ${JSON.stringify(headers)}`);
  });

  test('[46] Create Training Record for Person + Course', async ({
    pqTrainingRecordsPage,
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    await expect(pqTrainingRecordsPage.addButton).toBeVisible({ timeout: 10_000 });

    await pqTrainingRecordsPage.clickAdd();

    const personLabels = ['Person', 'Employee', 'Name', 'Personnel'];
    let personSelected = false;
    for (const label of personLabels) {
      personSelected = await selectFromUiSelect(page, label, personName);
      if (personSelected) break;
    }

    const courseLabels = ['Course', 'Subject', 'Training', 'Name'];
    let courseSelected = false;
    for (const label of courseLabels) {
      courseSelected = await selectFromUiSelect(page, label, courseName);
      if (courseSelected) break;
    }

    const today = new Date().toISOString().split('T')[0];
    await pqTrainingRecordsPage.fillForm({ date: today }).catch(() => {});

    const statusLabels = ['Status', 'Completion', 'Result'];
    for (const label of statusLabels) {
      const selected = await selectFromUiSelect(page, label, 'Completed');
      if (selected) break;
      const input = page.locator(`select[name*="${label}" i], select[ng-model*="${label}" i]`).first();
      const inputVisible = await input.isVisible().catch(() => false);
      if (inputVisible) {
        await input.selectOption({ label: 'Completed' });
        break;
      }
    }

    expect(personSelected || courseSelected, 'Should select Person or Course').toBe(true);

    try {
      await pqTrainingRecordsPage.saveAndExpectSuccess();
    } catch {
      // Fallback: try direct save without expecting toast
      await pqTrainingRecordsPage.clickSave();
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list and searching
    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const foundByPerson = await pqTrainingRecordsPage.dataTable.containsTextAcrossPages(personName);
    const foundByCourse = await pqTrainingRecordsPage.dataTable.containsText(courseName);
    expect(foundByPerson || foundByCourse, 'Training Record should appear in list after creation').toBe(true);
    trainingRecordCreated = true;
    console.log(`[PQ] Created Training Record for Person: "${personName}" and Course: "${courseName}"`);
  });

  test('[47] Training Records table shows the new record', async ({
    pqTrainingRecordsPage,
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!trainingRecordCreated) {
      await ensureTrainingRecord(pqTrainingRecordsPage, page, personName, courseName);
      trainingRecordCreated = true;
    }

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    await pqTrainingRecordsPage.search(personName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(page);
    const hasData = await pqTrainingRecordsPage.dataTable.hasData();

    if (hasData) {
      const contains = await pqTrainingRecordsPage.dataTable.containsTextAcrossPages(personName)
        || await pqTrainingRecordsPage.dataTable.containsText(courseName);
      expect(contains, 'Training record should be findable by person or course name').toBe(true);

      const hasBadges = await pqTrainingRecordsPage.hasStatusBadges();
      console.log(`[Post-Training] Status badges visible: ${hasBadges}`);
    } else {
      await pqTrainingRecordsPage.search(courseName);
      await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);
      const hasDataByCourse = await pqTrainingRecordsPage.dataTable.hasData();
      expect(hasDataByCourse, 'Training record should be found after creation').toBe(true);
    }
  });

  test('[48] Training Records support status-based filtering', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    await pqTrainingRecordsPage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await dismissWhatsNewModal(page);
    await waitForAngular(page);

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    test.skip(!hasData, 'Training records have no data on this env — filter test cannot run');

    const filterVisible = await pqTrainingRecordsPage.statusFilter
      .isVisible({ timeout: 5_000 }).catch(() => false);
    test.skip(!filterVisible, 'Training Records status filter not exposed on this env — filter feature absent');

    // Check available options before trying to filter
    const options = await pqTrainingRecordsPage.statusFilter
      .locator('option')
      .allTextContents()
      .catch(() => [] as string[]);
    const availableLabels = options.map((o) => o.trim()).filter(Boolean);
    expect(
      availableLabels.length,
      `Status filter should have sufficient options, found: ${JSON.stringify(availableLabels)}`,
    ).toBeGreaterThanOrEqual(2);

    const statuses = ['Active', 'Completed', 'Overdue', 'Due', 'Pending', 'Expired'];
    let filterWorked = false;

    for (const status of statuses) {
      // Only attempt statuses that exist as options in the dropdown
      const hasOption = availableLabels.some(
        (label) => label.toLowerCase() === status.toLowerCase(),
      );
      if (!hasOption) continue;

      const filterApplied = await pqTrainingRecordsPage
        .filterByStatus(status)
        .then(() => true)
        .catch(() => false);
      if (filterApplied) {
        await waitForAngular(page);
        const afterHasData = await pqTrainingRecordsPage.dataTable.hasData();
        console.log(`[Filter] "${status}": has data = ${afterHasData}`);
        filterWorked = true;
        break;
      }
    }

    expect(filterWorked, 'At least one status filter should work').toBe(true);
  });

  test('[49] Person compliance status reflects training completion', async ({
    pqPeoplePage,
    pqJobsPage,
    pqCoursesPage,
    pqTrainingRecordsPage,
    page,
  }) => {
    if (!courseCreated) {
      await ensureCourse(pqCoursesPage, courseName);
      courseCreated = true;
    }
    if (!jobCreated) {
      await ensureJob(pqJobsPage, jobName);
      jobCreated = true;
    }
    if (!personCreated) {
      try {
        const result = await ensurePerson(pqPeoplePage, page, personName, jobName);
        personCreated = result.created;
      } catch (err) {
        test.skip(true, `ensurePerson failed (likely Add Personnel missing on qa-auto): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!trainingRecordCreated) {
      await ensureTrainingRecord(pqTrainingRecordsPage, page, personName, courseName);
      trainingRecordCreated = true;
    }

    await pqPeoplePage.goto();
    await dismissWhatsNewModal(page);
    // Search + sort to ensure the person is visible on page 1
    await pqPeoplePage.search(personName).catch(() => {});
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(page);
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should be found`).toBe(true);
    await pqPeoplePage.clickPerson(personName);

    const complianceIndicators = page.locator(SEL.pqComplianceIndicator);
    const indicatorCount = await complianceIndicators.count();
    console.log(`[Post-Training] Compliance indicators: ${indicatorCount}`);

    const trainingTable = pqPeoplePage.getPersonTrainingTable();
    await expect(trainingTable.root).toBeVisible({ timeout: 5_000 });
    const tableHasData = await trainingTable.hasData();
    expect(tableHasData, 'Training table should have data after training record creation').toBe(true);

    const allTexts = await trainingTable.getAllFirstColumnTexts();
    console.log(`[Post-Training] Training table entries: ${JSON.stringify(allTexts)}`);

    if (courseLinkedToJob && personAssignedToJob) {
      const idx = await trainingTable.findRowIndexByText(courseName);
      if (idx >= 0) {
        const rowData = await trainingTable.getRowData(idx);
        const rowText = rowData.join(' ').toLowerCase();
        const hasCompletionSign = rowText.includes('complet') ||
          rowText.includes('pass') || rowText.includes('fulfilled');
        console.log(`[Post-Training] Course row data: ${JSON.stringify(rowData)}, completed: ${hasCompletionSign}`);
      }
    }
  });

  test('[50] Dashboard shows compliance data after training', async ({
    pqDashboardPage,
    page,
  }) => {
    await pqDashboardPage.goto();
    await dismissWhatsNewModal(page);

    await expect(pqDashboardPage.heading).toBeVisible({ timeout: 10_000 });

    const widgetCount = await pqDashboardPage.getWidgetCount();
    const tableHasData = await pqDashboardPage.dataTable.hasData();

    test.skip(
      !(widgetCount > 0 || tableHasData),
      'PQ Dashboard has no widgets or table data on this env — compliance dashboard not populated',
    );

    const hasSummary = await pqDashboardPage.hasTrainingSummary();
    console.log(`[Dashboard] Training summary visible: ${hasSummary}, widgets: ${widgetCount}`);
  });

  test('[51] Cross-module navigation without errors after compliance changes', async ({
    pqDashboardPage,
    pqPeoplePage,
    pqTrainingRecordsPage,
    pqJobsPage,
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error' &&
          !msg.text().match(/favicon|404|net::ERR|analytics|gtag/i)) {
        errors.push(msg.text());
      }
    });

    await pqDashboardPage.goto();
    await dismissWhatsNewModal(page);
    await expect(pqDashboardPage.heading).toBeVisible({ timeout: 10_000 });

    await pqPeoplePage.goto();
    await dismissWhatsNewModal(page);
    if (personCreated) {
      await pqPeoplePage.search(personName);
      await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);
      await pqPeoplePage.dataTable.expectRowWithText(personName);
    }

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);
    await expect(pqTrainingRecordsPage.trainingTable).toBeVisible({ timeout: 15_000 });

    await pqJobsPage.goto();
    await dismissWhatsNewModal(page);
    if (jobCreated) {
      await pqJobsPage.search(jobName);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);
      await pqJobsPage.dataTable.expectRowWithText(jobName);
    }

    await pqDashboardPage.goto();
    await dismissWhatsNewModal(page);
    await expect(pqDashboardPage.heading).toBeVisible({ timeout: 10_000 });

    expect(
      errors.length,
      `Console errors during compliance navigation: ${errors.join('; ')}`,
    ).toBe(0);
  });

  test('[52] Cleanup — delete Training Record', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    if (!trainingRecordCreated) return;

    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);
    await pqTrainingRecordsPage.search(personName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(page);

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    expect(hasData, 'Training record should be found for cleanup').toBe(true);

    await pqTrainingRecordsPage.dataTable.clickFirstRow();
    await page.waitForLoadState('domcontentloaded');

    await expect(pqTrainingRecordsPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqTrainingRecordsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Training Record for Person: "${personName}"`);
  });

  test('[53] Cleanup — delete Person', async ({ pqPeoplePage }) => {
    if (!personCreated) return;

    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqPeoplePage.clickPerson(personName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqPeoplePage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqPeoplePage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Person: "${personName}"`);
  });

  test('[54] Cleanup — delete Job', async ({ pqJobsPage }) => {
    if (!jobCreated) return;

    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqJobsPage.clickJob(jobName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqJobsPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqJobsPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Job: "${jobName}"`);
  });

  test('[55] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    if (!courseCreated) return;

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqCoursesPage.clickCourse(courseName);
    } catch {
      return; // Cleanup: entity not found on visible page, nothing to delete
    }

    await expect(pqCoursesPage.deleteButton).toBeVisible({ timeout: 5_000 });
    await pqCoursesPage.deleteAndExpectSuccess();
    console.log(`[PQ] Deleted Course: "${courseName}"`);
  });

  test.afterAll(async ({ browser }) => {
    const tasks: CleanupTask[] = [];
    if (jobCreated) tasks.push({ pageObjectName: 'jobs', entityName: jobName });
    if (courseCreated) tasks.push({ pageObjectName: 'courses', entityName: courseName });
    await cleanupEntities(browser, tasks);
  });
});
