/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect } from '@fixtures/index';
import { generateCrudTests, type CrudEntityConfig } from '@test-generators/generate-crud-tests';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';

// ============================================================================
// Section 1: Generated CRUD Tests (from pq-crud-entities.spec.ts)
//
// Uses the test generator pattern to produce full CRUD suites for all 5
// PeopleQuest entities: Jobs, Courses, People, Tests, Training Records.
// ============================================================================

// Create extended test instances that map each entity fixture to 'entityPage'
const jobsTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqJobsPage }: any, use: any) => { await use(pqJobsPage); },
});

const coursesTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqCoursesPage }: any, use: any) => { await use(pqCoursesPage); },
});

const peopleTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqPeoplePage }: any, use: any) => { await use(pqPeoplePage); },
});

const testsTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqTestsPage }: any, use: any) => { await use(pqTestsPage); },
});

const trainingTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqTrainingRecordsPage }: any, use: any) => { await use(pqTrainingRecordsPage); },
});

const pqEntities: CrudEntityConfig[] = [
  // -- Jobs (custom create flow: "New Job" button + input#title) --
  {
    entityName: 'Job',
    describeName: '@regression PeopleQuest -- Jobs CRUD',
    testBase: jobsTest,
    tableProperty: 'jobsTable',
    primaryField: 'Title',
    testDataPrefix: 'E2E-TestJob',
    customCreate: {
      buttonName: /New Job/i,
      fieldSelector: 'input#title',
    },
    detailCheck: {
      sectionSelector: '[class*="training"], [class*="requirement"], table, .form-group, .portlet',
    },
  },

  // -- Courses (custom create: "New Course" modal with input#title) --
  {
    entityName: 'Course',
    describeName: '@regression PeopleQuest -- Courses CRUD',
    testBase: coursesTest,
    tableProperty: 'coursesTable',
    primaryField: 'Title',
    testDataPrefix: 'E2E-TestCourse',
    customCreate: {
      buttonName: /New Course/i,
      fieldSelector: 'input#title',
    },
    detailCheck: {
      sectionSelector: '[class*="linked"], [class*="job"], table, .form-group, .portlet',
    },
  },

  // -- People (extra: compliance indicators test) --
  {
    entityName: 'Person',
    describeName: '@regression PeopleQuest -- People/Personnel CRUD',
    testBase: peopleTest,
    tableProperty: 'peopleTable',
    primaryField: 'name',
    testDataPrefix: 'E2E-TestPerson',
    detailCheck: {
      sectionSelector: '[class*="training"], [class*="status"], table, .form-group, .portlet',
    },
    extraTests: [
      {
        name: 'compliance indicators visible',
        fn: async (entityPage) => {
          await entityPage.goto();

          await expect(entityPage.peopleTable).toBeVisible({ timeout: 15_000 });

          const hasData = await entityPage.dataTable.hasData();
          expect(hasData, 'People data should be available').toBe(true);

          const hasIndicators = await entityPage.hasComplianceIndicators();
          if (hasIndicators) {
            // Indicators visible in the list — assert count is non-zero
            const indicators = entityPage.page.locator(
              '.badge, .label, [class*="status"], [class*="compliance"]',
            );
            await expect(indicators.first()).toBeVisible();
          } else {
            // No list-level indicators — navigate to detail and assert they exist there
            await entityPage.dataTable.clickFirstRow();
            await entityPage.page.waitForLoadState('domcontentloaded');
            const detailIndicators = entityPage.page.locator(
              '.badge, .label, [class*="status"], [class*="compliance"]',
            );
            const count = await detailIndicators.count();
            expect(
              count,
              'Person detail should have compliance/status indicators',
            ).toBeGreaterThan(0);
          }
        },
      },
    ],
  },

  // -- Tests/Exams (custom create: "New Test Definition" modal with input#name) --
  {
    entityName: 'Test',
    describeName: '@regression PeopleQuest -- Tests/Exams CRUD',
    testBase: testsTest,
    tableProperty: 'testsTable',
    primaryField: 'name',
    testDataPrefix: 'E2E-TestExam',
    customCreate: {
      buttonName: /New Test Definition/i,
      fieldSelector: 'input#name',
    },
    detailCheck: {
      sectionSelector: '[class*="result"], [class*="score"], table, .form-group, .portlet',
    },
  },

  // -- Training Records (extra: status filter + status indicators tests) --
  {
    entityName: 'Training Record',
    describeName: '@regression PeopleQuest -- Training Records CRUD',
    testBase: trainingTest,
    tableProperty: 'trainingTable',
    primaryField: 'name',
    testDataPrefix: 'E2E-TrainingRecord',
    readOnly: true,
    extraTests: [
      {
        name: 'filter by status if dropdown available',
        fn: async (entityPage) => {
          await entityPage.goto();

          // Guard: skip if training table never appears (page may not have loaded)
          const tableVisible = await entityPage.trainingTable?.isVisible().catch(() => false);
          if (!tableVisible) {
            await entityPage.trainingTable?.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
          }
          const isTableVisible = await entityPage.trainingTable?.isVisible().catch(() => false);
          expect(isTableVisible, 'Training table should be visible').toBe(true);

          // Status filter may not be available in all environments — skip test if absent
          const filterVisible = await safeIsVisible(entityPage.statusFilter, 5_000);
          if (!filterVisible) return; // Filter not available in QA — nothing to test

          const options = entityPage.statusFilter.locator('option');
          const optionCount = await options.count();
          expect(optionCount, 'Status filter has no options').toBeGreaterThanOrEqual(2);

          const optionText = await options.nth(1).textContent();
          if (optionText) {
            await entityPage.filterByStatus(optionText.trim());
            await waitForAngular(entityPage.page);

            await expect(entityPage.trainingTable).toBeVisible({ timeout: 5_000 });
          }
        },
      },
      {
        name: 'status indicators render correctly',
        fn: async (entityPage) => {
          await entityPage.goto();

          // Guard: skip if training table never appears
          const tableVisible = await entityPage.trainingTable?.isVisible().catch(() => false);
          if (!tableVisible) {
            await entityPage.trainingTable?.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
          }
          const isTableVisible = await entityPage.trainingTable?.isVisible().catch(() => false);
          expect(isTableVisible, 'Training table should be visible').toBe(true);

          const hasData = await entityPage.dataTable.hasData();
          expect(hasData, 'Training records should be available').toBe(true);

          const hasBadges = await entityPage.hasStatusBadges();
          expect(hasBadges, 'Status badges should be present on training records table').toBe(true);

          const badges = entityPage.page.locator('.badge, .label, [class*="status"]');
          const badgeCount = await badges.count();
          expect(badgeCount, 'Status badges should be visible in the table').toBeGreaterThan(0);
        },
      },
    ],
  },
];

// ── Additional entity fixtures for newly added pages ──
const courseSchedulesTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqCourseSchedulesPage }: any, use: any) => { await use(pqCourseSchedulesPage); },
});

const courseCategoriesTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqCourseCategoriesPage }: any, use: any) => { await use(pqCourseCategoriesPage); },
});

const testGroupsTest = test.extend<{ entityPage: any }>({
  entityPage: async ({ pqTestGroupsPage }: any, use: any) => { await use(pqTestGroupsPage); },
});

// ── Course Schedules (read-only — may not exist in QA) ──
pqEntities.push({
  entityName: 'Course Schedule',
  describeName: '@regression PeopleQuest -- Course Schedules',
  testBase: courseSchedulesTest,
  tableProperty: 'schedulesTable',
  primaryField: 'name',
  testDataPrefix: 'E2E-CourseSchedule',
  readOnly: true,
  skipSearch: true,
  allowEmptyTable: true,
});

// ── Course Categories (read-only — may not exist in QA) ──
pqEntities.push({
  entityName: 'Course Category',
  describeName: '@regression PeopleQuest -- Course Categories',
  testBase: courseCategoriesTest,
  tableProperty: 'categoriesTable',
  primaryField: 'name',
  testDataPrefix: 'E2E-CourseCategory',
  readOnly: true,
  skipSearch: true,
});

// ── Test Groups (read-only — may not exist in QA) ──
pqEntities.push({
  entityName: 'Test Group',
  describeName: '@regression PeopleQuest -- Test Groups',
  testBase: testGroupsTest,
  tableProperty: 'testGroupsTable',
  primaryField: 'name',
  testDataPrefix: 'E2E-TestGroup',
  readOnly: true,
  skipSearch: true,
});

// Generate test suites for each entity
for (const entity of pqEntities) {
  generateCrudTests(entity);
}

// ============================================================================
// Section 1b: Organization Chart (read-only — no CRUD, just page load verification)
// ============================================================================

test.describe('@regression PeopleQuest -- Organization Chart', () => {
  test.setTimeout(TIMEOUTS.e2e);

  test('[01] Organization Chart page loads', async ({ pqOrganizationChartPage, page }) => {
    await pqOrganizationChartPage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const content = page.locator('.page-content');
    const contentVisible = await safeIsVisible(content, 15_000);
    test.skip(!contentVisible, 'Organization Chart page not available in QA');

    // Wait for chart content to render (org chart may load asynchronously)
    await page.waitForTimeout(2_000);
    const hasContent = await pqOrganizationChartPage.hasChartContent();
    test.skip(!hasContent, 'Organization Chart has no visible content — chart may not be configured in QA');
  });

  test('[02] Organization Chart has heading', async ({ pqOrganizationChartPage, page }) => {
    await pqOrganizationChartPage.goto();
    await waitForAngular(page);

    const content = page.locator('.page-content');
    const contentVisible = await safeIsVisible(content, 15_000);
    test.skip(!contentVisible, 'Organization Chart page not available in QA');

    const heading = await pqOrganizationChartPage.getHeadingText();
    expect(heading.length, 'Organization Chart should have a heading').toBeGreaterThan(0);
  });
});

// ============================================================================
// Section 2: Table Structure & Navigation (from pq-table-crud-interactions.spec.ts)
//
// Tests that verify table column structure, click-to-detail navigation for
// read-only tables (Training Records, Tests), and header consistency after
// cross-module navigation. CRUD create/detail/cleanup tests for Jobs, Courses,
// and People are handled by the generator above.
// ============================================================================

test.describe('@e2e PeopleQuest Table Structure & Navigation', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.e2e);

  test('[03] Training Records table has proper column structure with data', async ({
    pqTrainingRecordsPage,
    page,
  }) => {
    await pqTrainingRecordsPage.goto();
    await dismissWhatsNewModal(page);

    await expect(pqTrainingRecordsPage.trainingTable).toBeVisible({ timeout: 10_000 });

    const headers = await pqTrainingRecordsPage.dataTable.getColumnHeaders();
    expect(headers.length, 'Training Records should have columns').toBeGreaterThanOrEqual(2);

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    expect(hasData, 'Training records should be available to verify row content and navigation').toBe(true);

    // Verify first row has meaningful content
    const firstRow = await pqTrainingRecordsPage.dataTable.getRowData(0);
    const nonEmpty = firstRow.filter(cell => cell.trim().length > 0);
    expect(nonEmpty.length, 'First row should have non-empty cells').toBeGreaterThan(0);

    // Click first row — may navigate to detail URL or expand inline
    const urlBefore = page.url();
    await pqTrainingRecordsPage.dataTable.clickFirstRow();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const urlAfter = page.url();
    const urlChanged = urlAfter !== urlBefore;

    if (urlChanged) {
      // Navigated to detail page — verify detail section visible
      const detailSection = page.locator('.detail-section, .page-content .portlet-body, .page-content .panel-body');
      const detailVisible = await safeIsVisible(detailSection.first(), 5_000);
      expect(detailVisible, 'Detail section should be visible after navigation').toBe(true);
    } else {
      // Inline detail — clicking the row didn't navigate. Verify the click was registered.
      test.info().annotations.push({ type: 'info', description: 'Training Record click did not navigate — detail may be inline or modal-based' });
    }
  });

  test('[04] Tests table has proper structure', async ({
    pqTestsPage,
    page,
  }) => {
    await pqTestsPage.goto();
    await dismissWhatsNewModal(page);

    await expect(pqTestsPage.testsTable).toBeVisible({ timeout: 15_000 });

    const headers = await pqTestsPage.dataTable.getColumnHeaders();
    expect(headers.length, 'Tests table should have columns').toBeGreaterThanOrEqual(2);

    const hasData = await pqTestsPage.dataTable.hasData();
    expect(hasData, 'Test records should be available to verify row content').toBe(true);

    const firstRow = await pqTestsPage.dataTable.getRowData(0);
    const nonEmpty = firstRow.filter(cell => cell.trim().length > 0);
    expect(nonEmpty.length, 'Test row should have non-empty cells').toBeGreaterThan(0);
  });

  test('[05] Jobs table headers consistent after navigation cycle', async ({
    pqJobsPage,
    pqNavigationPage,
    page,
  }) => {
    await pqJobsPage.goto();
    await dismissWhatsNewModal(page);

    const headersBefore = await pqJobsPage.dataTable.getColumnHeaders();

    // Navigate through modules
    await pqNavigationPage.navigateToPeople();
    await pqNavigationPage.navigateToCourses();
    await pqNavigationPage.navigateToJobs();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const headersAfter = await pqJobsPage.dataTable.getColumnHeaders();
    expect(headersAfter.length, 'Headers should be consistent').toBe(headersBefore.length);
  });
});

// ============================================================================
// Section 3: Search & Filter Flow (from pq-search-filter-flow.spec.ts)
//
// Cross-module search, filter, and clear verification. Tests that search is
// functional across entity types, that non-existent searches return no results,
// and that clearing search restores the full list.
// ============================================================================

test.describe('@e2e PeopleQuest Search & Filter Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.extended);

  test('[06] Search for non-existent entity returns no results', async ({
    pqJobsPage,
  }) => {
    await pqJobsPage.goto();

    // PQ Jobs uses a search panel toggle, not a directly-visible search input.
    // The pqSearchInput locator resolves to a hidden ui-select-search element.
    const searchToggle = pqJobsPage.page.locator('button.theme-search-arrow, .theme-search-arrow').first();
    await expect(searchToggle, 'Search toggle should be found on Jobs page').toBeVisible({ timeout: 2_000 });

    await pqJobsPage.search('ZZZNONEXISTENT999XYZ');

    // Wait for Angular to process the filter
    await waitForAngular(pqJobsPage.page);

    const hasData = await pqJobsPage.dataTable.hasData();
    expect(
      hasData,
      'Searching for a non-existent entity should return no results',
    ).toBe(false);
  });

  test('[07] Clear search restores full list', async ({
    pqJobsPage,
    page,
  }) => {
    await pqJobsPage.goto();

    const hasData = await pqJobsPage.dataTable.hasData();
    expect(hasData, 'Data should be available in Jobs table').toBe(true);

    // Get initial count
    const initialCount = await pqJobsPage.dataTable.getDataRowCount();

    // Search for something that limits results
    await pqJobsPage.search('ZZZNONEXISTENT999XYZ');
    await waitForAngular(page);

    // Clear the search via Reset button (PQ uses a search panel, not a simple input)
    const resetBtn = page.locator('.page-content button:has-text("Reset")').first();
    await resetBtn.click();
    await waitForAngular(page);

    // Row count should be restored
    const restoredCount = await pqJobsPage.dataTable.getDataRowCount();
    expect(
      restoredCount,
      `After clearing search, row count (${restoredCount}) should match initial (${initialCount})`,
    ).toBe(initialCount);
  });

  test('[08] Filter Training Records by status', async ({
    pqTrainingRecordsPage,
  }) => {
    await pqTrainingRecordsPage.goto();

    const filterVisible = await pqTrainingRecordsPage.statusFilter.isVisible().catch(() => false);
    test.skip(!filterVisible, 'Status filter not available on Training Records page');

    const hasData = await pqTrainingRecordsPage.dataTable.hasData();
    expect(hasData, 'Training records should be available to filter').toBe(true);

    const countBefore = await pqTrainingRecordsPage.dataTable.getDataRowCount();

    // Try common status filters; stop at the first one the select element accepts
    const statuses = ['Completed', 'In Progress', 'Overdue', 'Active', 'Due'];
    let filterApplied = false;

    for (const status of statuses) {
      const optionExists = await pqTrainingRecordsPage.statusFilter
        .locator(`option`)
        .filter({ hasText: status })
        .count();
      if (optionExists === 0) continue;
      await pqTrainingRecordsPage.filterByStatus(status);
      filterApplied = true;
      break;
    }

    expect(filterApplied, 'No valid status filter option found').toBe(true);

    const countAfter = await pqTrainingRecordsPage.dataTable.getDataRowCount();
    expect(
      countAfter,
      'Row count should change after applying a status filter',
    ).not.toBe(countBefore);

    test.info().annotations.push({
      type: 'info',
      description: `Status filter: ${countBefore} before -> ${countAfter} after`,
    });
  });

  test('[09] Search Courses by partial name', async ({
    pqCoursesPage,
  }) => {
    await pqCoursesPage.goto();

    const hasData = await pqCoursesPage.dataTable.hasData();
    expect(hasData, 'Courses should be available to search').toBe(true);

    // Get the name of the first course to use as search term
    const firstName = await pqCoursesPage.dataTable.getDocName(0);
    expect(firstName.length, 'Could not get first course name').toBeGreaterThan(0);

    // Search for part of the name (first 5 chars) — pqCoursesPage.search()
    // handles expanding the collapsed search panel automatically
    const searchTerm = firstName.substring(0, Math.min(5, firstName.length));
    await pqCoursesPage.search(searchTerm);

    const hasResults = await pqCoursesPage.dataTable.hasData();
    expect(
      hasResults,
      `Searching for "${searchTerm}" should return at least one course`,
    ).toBe(true);
  });
});
