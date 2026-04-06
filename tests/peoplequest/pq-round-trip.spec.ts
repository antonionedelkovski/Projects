import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { safeIsVisible, waitForAngular } from '@helpers/waits';
import { cleanupEntities, type CleanupTask } from '@helpers/serial-cleanup';

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: Module Data Round-Trip (from pq-module-data-round-trip.spec.ts)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e PeopleQuest Module Data Round-Trip', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const jobName = `E2E-RoundTrip-Job-${ts}`;
  const courseName = `E2E-RoundTrip-Course-${ts}`;
  let jobCreated = false;
  let courseCreated = false;

  test('[01] Create a Job for round-trip testing', async ({ pqJobsPage }) => {
    await pqJobsPage.goto();
    await expect(pqJobsPage.addButton).toBeVisible({ timeout: 5_000 });

    await pqJobsPage.clickAdd();
    await pqJobsPage.fillForm({ title: jobName });
    await pqJobsPage.saveAndExpectSuccess();

    // Verify creation by navigating back to list
    await pqJobsPage.goto();
    await pqJobsPage.search(jobName);
    await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const found = await pqJobsPage.dataTable.containsText(jobName);
    expect(found, `Job "${jobName}" should appear in list after creation`).toBe(true);
    jobCreated = true;
    console.log(`[PQ] Created Job: "${jobName}"`);
  });

  test('[02] Create a Course for round-trip testing', async ({ pqCoursesPage }) => {
    await pqCoursesPage.goto();
    await expect(pqCoursesPage.addButton).toBeVisible({ timeout: 5_000 });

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

  test('[03] Cleanup — delete Course', async ({ pqCoursesPage }) => {
    test.skip(!courseCreated, 'Course was not created in previous step');

    await pqCoursesPage.goto();
    await pqCoursesPage.search(courseName);
    await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    try {
      await pqCoursesPage.clickCourse(courseName);
    } catch {
      return; // Course not found — nothing to delete
    }

    const deleteVisible = await safeIsVisible(pqCoursesPage.deleteButton, 5_000);
    if (!deleteVisible) return;

    try {
      await pqCoursesPage.deleteAndExpectSuccess();
      console.log(`[PQ] Deleted Course: "${courseName}"`);
    } catch {
      // Cleanup failure is non-critical — course may have dependencies preventing deletion
    }
  });

  test('[04] Cleanup — delete Job', async ({ pqJobsPage }) => {
    test.skip(!jobCreated, 'Job was not created in previous step');

    await pqJobsPage.goto();
    try {
      await pqJobsPage.search(jobName);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await pqJobsPage.dataTable.clickRowByText(jobName);
      await pqJobsPage.page.waitForLoadState('domcontentloaded');
      await waitForAngular(pqJobsPage.page);
    } catch {
      return; // Cleanup: entity not found on page, nothing to delete
    }

    const deleteVisible = await safeIsVisible(pqJobsPage.deleteButton, 5_000);
    if (!deleteVisible) return; // Cleanup: delete button not available

    try {
      await pqJobsPage.deleteAndExpectSuccess();
      console.log(`[PQ] Deleted Job: "${jobName}"`);
    } catch {
      // Cleanup failure is non-critical — What's New modal may intercept the confirm dialog
      console.log(`[PQ] Failed to delete Job: "${jobName}" — cleanup non-critical`);
    }
  });

  test.afterAll(async ({ browser }) => {
    const tasks: CleanupTask[] = [];
    if (jobCreated) tasks.push({ pageObjectName: 'jobs', entityName: jobName });
    if (courseCreated) tasks.push({ pageObjectName: 'courses', entityName: courseName });
    await cleanupEntities(browser, tasks);
  });
});
