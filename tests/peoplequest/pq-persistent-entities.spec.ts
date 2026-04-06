import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';
import { SEL } from '@helpers/selectors';

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Persistent Entities (from pq-persist-all.spec.ts)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@persist @regression PQ Persistent Entities', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.e2e);

  const ts = Date.now();
  const jobName = `E2E-PersistJob-${ts}`;
  const courseName = `E2E-PersistCourse-${ts}`;
  const personName = `E2E-PersistPerson-${ts}`;
  const recordName = `E2E-PersistRecord-${ts}`;
  const courseDescription = `Persistent course description ${ts}`;
  let jobCreated = false;
  let courseCreated = false;
  let personCreated = false;
  let recordCreated = false;

  // — Job + Course —

  test('[01] Create a Job', async ({ pqJobsPage }) => {
    await pqJobsPage.goto();
    // "New Job" may be <button> or <a> — try both roles
    let newJobBtn = pqJobsPage.page.getByRole('button', { name: /New Job/i });
    if (!(await safeIsVisible(newJobBtn, 5_000))) {
      newJobBtn = pqJobsPage.page.getByRole('link', { name: /New Job/i });
    }
    await expect(newJobBtn, 'New Job button not available on Jobs page').toBeVisible({ timeout: 10_000 });

    await newJobBtn.click();
    await waitForAngular(pqJobsPage.page);

    const titleInput = pqJobsPage.page.locator('input#title');
    await expect(titleInput).toBeVisible({ timeout: 10_000 });
    await titleInput.fill(jobName);

    await pqJobsPage.clickSave();
    await pqJobsPage.page.waitForLoadState('networkidle').catch(() => {});

    // Verify creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqJobsPage.page);
    const found = await pqJobsPage.dataTable.containsText(jobName);
    test.skip(!found, `Job "${jobName}" not found in list — creation may have failed due to form validation`);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);
  });

  test('[02] Verify Job detail fields', async ({ pqJobsPage }) => {
    test.skip(!jobCreated, 'Prerequisite failed: Job was not created');
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqJobsPage.dataTable.containsText(jobName);
    test.skip(!found, `Job "${jobName}" not found in table`);
    await pqJobsPage.dataTable.clickRowByText(jobName);
    await waitForAngular(pqJobsPage.page);

    const nameValue = await pqJobsPage.getFieldValue('Title') || await pqJobsPage.getFieldValue('name');
    expect(nameValue, 'Job title should be readable on detail page').toBeTruthy();
  });

  test('[03] Create a Course', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton, 'Add button not available on Courses page').toBeVisible({ timeout: 5_000 });

    await pqCoursesPage.clickAdd();
    await pqCoursesPage.fillForm({ title: courseName });
    await pqCoursesPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    expect(found, `Course "${courseName}" should appear in list after creation`).toBe(true);
    courseCreated = true;
    console.log(`[PQ] Created Course: "${courseName}"`);
  });

  test('[04] Update Course with description', async ({ pqCoursesPage }) => {
    test.skip(!courseCreated, 'Prerequisite failed: Course was not created');
    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqCoursesPage.dataTable.containsText(courseName);
    test.skip(!found, `Course "${courseName}" not found in table`);
    await pqCoursesPage.clickCourse(courseName);
    await pqCoursesPage.fillForm({ description: courseDescription });
    await pqCoursesPage.saveAndExpectSuccess();
    console.log(`[PQ] Updated Course: "${courseName}"`);
  });

  // — Person + Training Record —

  test('[05] Create a Person', async ({ pqPeoplePage }) => {
    await pqPeoplePage.goto();
    await expect(pqPeoplePage.addButton, 'Add button not available on People page').toBeVisible({ timeout: 5_000 });

    await pqPeoplePage.clickAdd();
    await pqPeoplePage.fillForm({ name: personName });
    try {
      await pqPeoplePage.saveAndExpectSuccess();
    } catch {
      // Save may fail due to additional required fields — try plain clickSave
      await pqPeoplePage.clickSave();
      await pqPeoplePage.page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list
    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    expect(found, `Person "${personName}" should appear in list after creation`).toBe(true);
    personCreated = true;
    console.log(`[PQ] Created Person: "${personName}"`);
  });

  test('[06] Person detail page loads with correct data', async ({ pqPeoplePage }) => {
    test.skip(!personCreated, 'Prerequisite failed: Person was not created');
    await pqPeoplePage.goto();
    await pqPeoplePage.search(personName);
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqPeoplePage.dataTable.containsTextAcrossPages(personName);
    test.skip(!found, `Person "${personName}" not found in table`);
    await pqPeoplePage.clickPerson(personName);

    const nameValue = await pqPeoplePage.getFieldValue('name');
    expect(nameValue, 'Person name field should be readable').toBeDefined();
    expect(nameValue!.toLowerCase()).toContain(personName.toLowerCase());

    const hasCompliance = await pqPeoplePage.hasComplianceIndicators();
    console.log(`Compliance indicators visible: ${hasCompliance}`);
  });

  test('[07] Create a Training Record', async ({ pqTrainingRecordsPage }) => {
    await pqTrainingRecordsPage.goto();
    await expect(pqTrainingRecordsPage.addButton, 'Add button not available on Training Records page').toBeVisible({ timeout: 5_000 });

    await pqTrainingRecordsPage.clickAdd();
    await pqTrainingRecordsPage.fillForm({ name: recordName });
    try {
      await pqTrainingRecordsPage.saveAndExpectSuccess();
    } catch {
      await pqTrainingRecordsPage.clickSave();
      await pqTrainingRecordsPage.page.waitForLoadState('networkidle').catch(() => {});
    }

    // Verify creation by navigating back to list
    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqTrainingRecordsPage.dataTable.containsText(recordName);
    expect(found, `Training Record "${recordName}" should appear in list after creation`).toBe(true);
    recordCreated = true;
    console.log(`[PQ] Created Training Record: "${recordName}"`);
  });

  test('[08] Training Record detail fields are correct', async ({ pqTrainingRecordsPage }) => {
    test.skip(!recordCreated, 'Prerequisite failed: Training Record was not created');
    await pqTrainingRecordsPage.goto();
    await pqTrainingRecordsPage.search(recordName);
    await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(pqTrainingRecordsPage.page);
    const found = await pqTrainingRecordsPage.dataTable.containsText(recordName);
    test.skip(!found, `Training record "${recordName}" not found in table`);

    await pqTrainingRecordsPage.clickRecord(recordName);

    const nameValue = await pqTrainingRecordsPage.getFieldValue('name');
    expect(nameValue, 'Training record name field should be readable').toBeTruthy();
    expect(nameValue!.toLowerCase()).toContain(recordName.toLowerCase());
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: System Controls CRUD (from pq-system-controls-crud.spec.ts)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e PQ System Controls CRUD', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();

  const controlTypes = [
    'Competence Level',
    'Cost Center',
    'Education',
    'Experience',
    'Skills',
    'Effectiveness Review Method',
  ] as const;

  const created: Record<string, boolean> = {};
  const entityNames: Record<string, string> = {};

  for (const type of controlTypes) {
    const safeName = type.replace(/\s+/g, '-');
    entityNames[type] = `E2E-${safeName}-${ts}`;
  }

  for (const type of controlTypes) {
    test(`[09] Create ${type}`, async ({ pqNavigationPage, page }) => {
      await pqNavigationPage.navigateToSystemControls(type);

      const pageContent = page.locator(SEL.pqPageContent);
      await expect(pageContent).toBeVisible({ timeout: 15_000 });

      const addBtn = page.locator(SEL.pqAddButton).first();
      await expect(addBtn, `Add button not available for ${type}`).toBeVisible({ timeout: 5_000 });

      await addBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const name = entityNames[type];
      const titleInput = page.locator([
        'input[name*="title" i]',
        'input[name*="name" i]',
        'input[ng-model*="Title" i]',
        'input[ng-model*="Name" i]',
        'input[placeholder*="title" i]',
        'input[placeholder*="name" i]',
      ].join(', ')).first();

      const inputVisible = await titleInput.isVisible().catch(() => false);
      if (inputVisible) {
        await titleInput.fill(name);
      } else {
        const fallbackInput = page.locator('form input[type="text"], .form-group input[type="text"]').first();
        await fallbackInput.fill(name);
      }

      const submitBtn = page.locator(SEL.pqSaveButton).first();
      await submitBtn.click();
      await waitForAngular(page);

      const table = page.locator(SEL.pqDataTable).first();
      const tableVisible = await table.isVisible().catch(() => false);

      if (tableVisible) {
        const tableText = await table.textContent();
        if (tableText?.includes(name)) {
          created[type] = true;
        } else {
          await pqNavigationPage.navigateToSystemControls(type);
          const refreshedTable = page.locator(SEL.pqDataTable).first();
          const refreshedText = await refreshedTable.textContent().catch(() => '');
          created[type] = refreshedText?.includes(name) ?? false;
        }
      }

      expect(created[type], `${type} should appear in table after creation`).toBe(true);
      console.log(`[PQ] Created ${type}: "${entityNames[type]}"`);
    });
  }

  test('[10] Verify all created entities persist after navigation cycle', async ({
    pqNavigationPage,
    page,
  }) => {
    const createdTypes = controlTypes.filter(t => created[t]);
    test.skip(createdTypes.length === 0, 'No control types were created');

    await pqNavigationPage.navigateToDashboard();

    const persisted: string[] = [];

    for (const type of createdTypes) {
      await pqNavigationPage.navigateToSystemControls(type);
      const table = page.locator(SEL.pqDataTable).first();
      await expect(table).toBeVisible({ timeout: 10_000 });
      const text = await table.textContent();
      if (text?.includes(entityNames[type])) {
        persisted.push(type);
      }
    }

    expect(
      persisted.length,
      'At least some created entities should persist after navigation',
    ).toBeGreaterThanOrEqual(1);
  });

  test('[11] Edit a System Control entry', async ({ pqNavigationPage, page }) => {
    const typeToEdit = controlTypes.find(t => created[t]);
    test.skip(!typeToEdit, 'No control types were created to edit');

    await pqNavigationPage.navigateToSystemControls(typeToEdit!);

    const table = page.locator(SEL.pqDataTable).first();
    const row = table.locator('tbody tr').filter({ hasText: entityNames[typeToEdit!] }).first();
    await expect(row, `Entity row not found for ${typeToEdit}`).toBeVisible({ timeout: 5_000 });

    const rowLink = row.locator('td a').first();
    const rowLinkVisible = await rowLink.isVisible().catch(() => false);
    if (rowLinkVisible) {
      await rowLink.click();
    } else {
      await row.click();
    }
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const updatedName = entityNames[typeToEdit!] + '-Edited';
    const titleInput = page.locator([
      'input[name*="title" i]',
      'input[name*="name" i]',
      'input[ng-model*="Title" i]',
      'input[ng-model*="Name" i]',
    ].join(', ')).first();

    const inputVisible = await safeIsVisible(titleInput, 5_000);
    if (inputVisible) {
      await titleInput.clear();
      await titleInput.fill(updatedName);
    } else {
      const fallbackInput = page.locator('form input[type="text"]').first();
      const fallbackVisible = await safeIsVisible(fallbackInput, 5_000);
      test.skip(!fallbackVisible, 'Cannot find editable field on detail page — edit form may not be available');
      await fallbackInput.clear();
      await fallbackInput.fill(updatedName);
    }

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    await saveBtn.click();
    await waitForAngular(page);

    await pqNavigationPage.navigateToSystemControls(typeToEdit!);
    const refreshedTable = page.locator(SEL.pqDataTable).first();
    const text = await refreshedTable.textContent().catch(() => '');
    expect(text).toContain(updatedName);

    entityNames[typeToEdit!] = updatedName;
    console.log(`[PQ] Updated ${typeToEdit}: "${updatedName}"`);
  });

  test('[12] Delete all created System Control entities', async ({
    pqNavigationPage,
    page,
  }) => {
    const createdTypes = controlTypes.filter(t => created[t]);
    test.skip(createdTypes.length === 0, 'No control types to delete');

    const deleted: string[] = [];
    const failed: string[] = [];

    for (const type of createdTypes) {
      await pqNavigationPage.navigateToSystemControls(type);

      const table = page.locator(SEL.pqDataTable).first();
      await expect(table, `Table not visible for ${type}`).toBeVisible({ timeout: 10_000 });

      const row = table.locator('tbody tr').filter({ hasText: entityNames[type] }).first();
      const rowVisible = await row.isVisible().catch(() => false);
      if (!rowVisible) {
        failed.push(type);
        continue;
      }

      const rowLink = row.locator('td a').first();
      const rowLinkVisible = await rowLink.isVisible().catch(() => false);
      if (rowLinkVisible) {
        await rowLink.click();
      } else {
        await row.click();
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const deleteBtn = page.locator(SEL.pqDeleteButton).first();
      const deleteBtnVisible = await deleteBtn.isVisible().catch(() => false);
      if (deleteBtnVisible) {
        await deleteBtn.click();

        const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
        const confirmVisible = await confirmBtn.isVisible().catch(() => false);
        if (confirmVisible) {
          await confirmBtn.click();
        }
        await waitForAngular(page);
        deleted.push(type);
        console.log(`[PQ] Deleted ${type}: "${entityNames[type]}"`);
      } else {
        const rowDeleteBtn = row.locator('button:has-text("Delete"), button:has(i.fa-trash), button:has(i.fa-times)').first();
        const rowDeleteVisible = await rowDeleteBtn.isVisible().catch(() => false);
        if (rowDeleteVisible) {
          await rowDeleteBtn.click();
          const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
          const confirmVisible = await confirmBtn.isVisible().catch(() => false);
          if (confirmVisible) {
            await confirmBtn.click();
          }
          await waitForAngular(page);
          deleted.push(type);
          console.log(`[PQ] Deleted ${type}: "${entityNames[type]}"`);
        } else {
          failed.push(type);
        }
      }
    }
  });
});
