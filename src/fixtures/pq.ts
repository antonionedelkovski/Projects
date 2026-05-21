import { test as base } from '@playwright/test';
import { PQDashboardPage } from '@pages/peoplequest/pq-dashboard.page';
import { PQJobsPage } from '@pages/peoplequest/pq-jobs.page';
import { PQPeoplePage } from '@pages/peoplequest/pq-people.page';
import { PQTrainingRecordsPage } from '@pages/peoplequest/pq-training-records.page';
import { PQCoursesPage } from '@pages/peoplequest/pq-courses.page';
import { PQTestsPage } from '@pages/peoplequest/pq-tests.page';
import { PQReportsPage } from '@pages/peoplequest/pq-reports.page';
import { PQOrganizationChartPage } from '@pages/peoplequest/pq-organization-chart.page';
import { PQCourseSchedulesPage } from '@pages/peoplequest/pq-course-schedules.page';
import { PQCourseCategoriesPage } from '@pages/peoplequest/pq-course-categories.page';
import { PQTestGroupsPage } from '@pages/peoplequest/pq-test-groups.page';
import { PQNavigationPage } from '@pages/peoplequest/pq-navigation.page';
import { PeopleFactory } from '@helpers/pq-test-data-factory';

/**
 * PeopleQuest fixtures: 12 page objects + PeopleFactory.
 *
 * PeopleFactory depends only on PQ POMs (no cross-module deps), so this file
 * extends `base` rather than `sharedTest`. The final `mergeTests` in
 * `index.ts` composes this with the rest.
 */
export type PqFixtures = {
  pqDashboardPage: PQDashboardPage;
  pqJobsPage: PQJobsPage;
  pqPeoplePage: PQPeoplePage;
  pqTrainingRecordsPage: PQTrainingRecordsPage;
  pqCoursesPage: PQCoursesPage;
  pqTestsPage: PQTestsPage;
  pqReportsPage: PQReportsPage;
  pqOrganizationChartPage: PQOrganizationChartPage;
  pqCourseSchedulesPage: PQCourseSchedulesPage;
  pqCourseCategoriesPage: PQCourseCategoriesPage;
  pqTestGroupsPage: PQTestGroupsPage;
  pqNavigationPage: PQNavigationPage;
  peopleFactory: PeopleFactory;
};

export const pqTest = base.extend<PqFixtures>({
  pqDashboardPage: async ({ page }, use) => {
    await use(new PQDashboardPage(page));
  },
  pqJobsPage: async ({ page }, use) => {
    await use(new PQJobsPage(page));
  },
  pqPeoplePage: async ({ page }, use) => {
    await use(new PQPeoplePage(page));
  },
  pqTrainingRecordsPage: async ({ page }, use) => {
    await use(new PQTrainingRecordsPage(page));
  },
  pqCoursesPage: async ({ page }, use) => {
    await use(new PQCoursesPage(page));
  },
  pqTestsPage: async ({ page }, use) => {
    await use(new PQTestsPage(page));
  },
  pqReportsPage: async ({ page }, use) => {
    await use(new PQReportsPage(page));
  },
  pqOrganizationChartPage: async ({ page }, use) => {
    await use(new PQOrganizationChartPage(page));
  },
  pqCourseSchedulesPage: async ({ page }, use) => {
    await use(new PQCourseSchedulesPage(page));
  },
  pqCourseCategoriesPage: async ({ page }, use) => {
    await use(new PQCourseCategoriesPage(page));
  },
  pqTestGroupsPage: async ({ page }, use) => {
    await use(new PQTestGroupsPage(page));
  },
  pqNavigationPage: async ({ page }, use) => {
    await use(new PQNavigationPage(page));
  },
  peopleFactory: async ({ page, pqJobsPage, pqCoursesPage, pqPeoplePage }, use) => {
    const factory = new PeopleFactory(page, pqJobsPage, pqCoursesPage, pqPeoplePage);
    await use(factory);
    await factory.cleanup();
  },
});
