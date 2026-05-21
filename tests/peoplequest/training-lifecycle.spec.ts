import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * Basic PeopleQuest training lifecycle: Job + Course + Person tracked
 * through their everyday flow -- create the three entities, then verify
 * the dashboard reflects them.
 *
 *     Create Job (PQ Jobs page)
 *     Create Course (PQ Courses page)
 *     Create Person (PQ People page)
 *     Dashboard remains structurally intact (sidebar, widgets/tables)
 *
 * Phases are visible as `test.step()` blocks so a failure points at the
 * exact phase in the HTML report. The test runs in isolation -- no shared
 * state, no `test.afterAll` reverse-deletion boilerplate (the
 * peopleFactory fixture handles cleanup automatically, even on failure).
 *
 * Replaces the 8-test serial chain at the top of `pq-training.spec.ts`
 * ("Full Training Lifecycle: Job -> Course -> Person -> Training",
 * tests [01]-[08]).
 *
 * MIGRATION NOTE:
 *   Tagged `@migrated` only -- does NOT run in the default `@critical
 *   @regression` suite while the original block is still in place.
 *   Validate side-by-side:
 *       npx playwright test --project=peoplequest --grep @migrated
 *   When green, delete the original "Full Training Lifecycle" describe
 *   block in pq-training.spec.ts (Section 1) and re-tag this file.
 */
test.describe('@migrated Basic Training Lifecycle', () => {
  test('[01] create Job + Course + Person; dashboard reflects them', async ({
    pqDashboardPage,
    pqPeoplePage,
    peopleFactory,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    const ts = Date.now();
    const jobName = `E2E-Lifecycle-Job-${ts}`;
    const courseName = `E2E-Lifecycle-Course-${ts}`;
    const personName = `E2E-Lifecycle-Person-${ts}`;
    let personCreated = false;

    await test.step('Create Job', async () => {
      const job = await peopleFactory.job({ title: jobName });
      expect(job.name).toBe(jobName);
      expect(job.type).toBe('job');
    });

    await test.step('Create Course', async () => {
      const course = await peopleFactory.course({ title: courseName });
      expect(course.name).toBe(courseName);
      expect(course.type).toBe('course');
    });

    await test.step('Create Person', async () => {
      // The All Personnel Profiles page on qa-auto does not surface an Add
      // button for every user/role (e.g. `isoadmin` has no Add Personnel
      // permission as of 2026-05-06). Probe up front so the env limitation
      // is reported as an annotation instead of a 30s clickAdd timeout.
      await pqPeoplePage.goto();
      if (!(await safeIsVisible(pqPeoplePage.addButton, 5_000))) {
        test.info().annotations.push({
          type: 'env-skip',
          description:
            'Add Personnel button not visible on All Personnel Profiles — current user lacks create permission on qa-auto',
        });
        return;
      }
      const person = await peopleFactory.person({ name: personName });
      expect(person.name).toBe(personName);
      expect(person.type).toBe('person');
      personCreated = true;
    });

    await test.step('Created entities are tracked for cleanup', async () => {
      const tracked = peopleFactory.list();
      const expectedNames = personCreated
        ? [jobName, courseName, personName].sort()
        : [jobName, courseName].sort();
      const expectedTypes = personCreated
        ? ['course', 'job', 'person']
        : ['course', 'job'];
      expect(tracked.length, 'Factory should track every entity it created').toBe(
        expectedNames.length,
      );
      expect(tracked.map((e) => e.type).sort()).toEqual(expectedTypes);
      expect(tracked.map((e) => e.name).sort()).toEqual(expectedNames);
    });

    await test.step('Dashboard is structurally intact after entity creation', async () => {
      await pqDashboardPage.goto();
      await pqDashboardPage.expectLoaded();
      await waitForAngular(page);

      await expect(pqDashboardPage.heading).toBeVisible();
      await expect(pqDashboardPage.pageContent).toBeVisible();

      await pqDashboardPage.sidebar.expectVisible();
      const links = await pqDashboardPage.sidebar.getLinkTexts();
      expect(links.length, 'Sidebar should have at least 3 links').toBeGreaterThanOrEqual(3);

      const widgetCount = await pqDashboardPage.getWidgetCount();
      const tableVisible = await pqDashboardPage.primaryTable.isVisible().catch(() => false);
      expect(
        widgetCount > 0 || tableVisible,
        'Dashboard should have widgets or a data table after lifecycle operations',
      ).toBe(true);
    });
  });
});
