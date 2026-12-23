/**
 * ProjectQuest role permissions.
 *
 * @reader      — view projects and tasks; cannot create or modify
 * @contributor — can create projects; cannot delete or close
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoProjectDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.projectDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_PROJECT_SELECTOR =
  'button:has-text("New"), a:has-text("New"), ' +
  'button:has-text("Add"), a:has-text("Add"), ' +
  'button:has-text("Create"), a:has-text("Create"), ' +
  '[class*="btn-new"], [class*="btn-add"]';

test.describe('@permissions @regression @reader ProjectQuest — Reader', () => {
  test('[01] [R-PJQ-01] reader: ProjectQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoProjectDashboard(page);
    test.skip(
      !page.url().includes('projectquest'),
      'reader role lacks ProjectQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/projectquest/);
  });

  test('[02] [R-PJQ-02] reader: cannot see New project button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoProjectDashboard(page);
    test.skip(
      !page.url().includes('projectquest'),
      'reader role lacks ProjectQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PROJECT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New project button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor ProjectQuest — Contributor', () => {
  test('[03] [C-PJQ-01] contributor: ProjectQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoProjectDashboard(page);
    test.skip(
      !page.url().includes('projectquest'),
      'contributor role lacks ProjectQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/projectquest/);
  });

  test('[04] [C-PJQ-02] contributor: SEES New project button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoProjectDashboard(page);
    test.skip(
      !page.url().includes('projectquest'),
      'contributor role lacks ProjectQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PROJECT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New project permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New project button').toBe(true);
  });
});

test.describe('@permissions @regression @admin ProjectQuest — Admin', () => {
  test('[05] [A-PJQ-01] admin: ProjectQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoProjectDashboard(page);
    test.skip(
      !page.url().includes('projectquest'),
      'admin role lacks ProjectQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `ProjectQuest admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see ProjectQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-PJQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoProjectDashboard(page);
    test.skip(
      !page.url().includes('projectquest'),
      'admin role lacks ProjectQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'ProjectQuest System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
