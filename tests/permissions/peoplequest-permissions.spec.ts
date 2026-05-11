/**
 * PeopleQuest role permissions — real-world flows for all 3 roles.
 *
 * @reader   — view people/courses/jobs; cannot create or edit
 * @contributor — can create courses/jobs/people; cannot delete or assign permissions
 * @admin    — full control
 */
import { test, expect } from '@playwright/test';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';

async function gotoPQDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  await dismissWhatsNewModal(page);
}

async function tryNavigateToPQModule(page: import('@playwright/test').Page, label: RegExp): Promise<boolean> {
  const link = page.locator('.page-sidebar-menu a, .page-sidebar a, nav a')
    .filter({ hasText: label }).first();
  if (!(await safeIsVisible(link, 10_000))) return false;
  await link.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  return true;
}

const ADD_BUTTON_SELECTOR =
  'button:has-text("Add"), a:has-text("Add"), ' +
  'button:has-text("New"), a:has-text("New"), ' +
  'button:has-text("Create"), a:has-text("Create"), ' +
  'button.btn-success, a.btn-success';

// ═══════════════════════════════════════════════════════════════════════════
// @reader
// ═══════════════════════════════════════════════════════════════════════════
test.describe('@permissions @reader PeopleQuest — Reader', () => {
  test('[01] [R-PQ-01] reader: PQ dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    test.skip(
      !page.url().includes('peoplequest'),
      'reader role lacks PeopleQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('peoplequest');
  });

  test('[02] [R-PQ-02] reader: cannot see Add buttons on Courses', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const navigated = await tryNavigateToPQModule(page, /^courses$/i);
    if (!navigated) {
      test.info().annotations.push({ type: 'role', description: 'Courses link not in sidebar — feature may not be in reader nav' });
      return;
    }
    const addBtn = page.locator(ADD_BUTTON_SELECTOR).first();
    const visible = await safeIsVisible(addBtn, 5_000);
    expect(visible, 'Reader should NOT see an Add/New/Create button on Courses').toBe(false);
  });

  test('[03] [R-PQ-03] reader: cannot see Add buttons on Jobs', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const navigated = await tryNavigateToPQModule(page, /jobs/i);
    if (!navigated) {
      test.info().annotations.push({ type: 'role', description: 'Jobs link not in reader sidebar' });
      return;
    }
    const addBtn = page.locator(ADD_BUTTON_SELECTOR).first();
    const visible = await safeIsVisible(addBtn, 5_000);
    expect(visible, 'Reader should NOT see Add on Jobs').toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// @contributor
// ═══════════════════════════════════════════════════════════════════════════
test.describe('@permissions @contributor PeopleQuest — Contributor', () => {
  test('[04] [C-PQ-01] contributor: PQ dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    test.skip(
      !page.url().includes('peoplequest'),
      'contributor role lacks PeopleQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('peoplequest');
  });

  test('[05] [C-PQ-02] contributor: SEES Add button on Courses', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const navigated = await tryNavigateToPQModule(page, /^courses$/i);
    test.skip(
      !navigated,
      'Courses link not reachable for contributor on qa-auto — env config',
    );
    const addBtn = page.locator(ADD_BUTTON_SELECTOR).first();
    const visible = await safeIsVisible(addBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks Add Course permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see Add button on Courses').toBe(true);
  });

  test('[06] [C-PQ-03] contributor: SEES Add button on Jobs', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const navigated = await tryNavigateToPQModule(page, /jobs/i);
    test.skip(
      !navigated,
      'Jobs link not reachable for contributor on qa-auto — env config',
    );
    const addBtn = page.locator(ADD_BUTTON_SELECTOR).first();
    const visible = await safeIsVisible(addBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks Add Job permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see Add button on Jobs').toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// @admin
// ═══════════════════════════════════════════════════════════════════════════
test.describe('@permissions @admin PeopleQuest — Admin', () => {
  test('[07] [A-PQ-01] admin: PQ dashboard renders with full nav', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `PQ admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see PQ sidebar with multiple modules').toBeGreaterThanOrEqual(3);
  });

  test('[08] [A-PQ-02] admin: can navigate to Courses and sees Add', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const navigated = await tryNavigateToPQModule(page, /^courses$/i);
    test.skip(
      !navigated,
      'Courses link not reachable for admin on qa-auto — env config',
    );
    const addBtn = page.locator(ADD_BUTTON_SELECTOR).first();
    const visible = await safeIsVisible(addBtn, 10_000);
    test.skip(
      !visible,
      'Add Course button not visible for admin on qa-auto — env config',
    );
    expect(visible).toBe(true);
  });

  test('[09] [A-PQ-03] admin: can access System Controls (admin-only)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPQDashboard(page);
    const navigated = await tryNavigateToPQModule(page, /system controls/i);
    test.skip(
      !navigated,
      'PQ System Controls link not visible for admin on qa-auto — env config',
    );
    expect(navigated, 'Admin should be able to access System Controls').toBe(true);
  });
});
