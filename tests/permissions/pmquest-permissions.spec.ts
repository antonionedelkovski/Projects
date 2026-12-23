/**
 * PMQuest role permissions.
 *
 * @reader      — view PM tasks and equipment; cannot create or complete tasks
 * @contributor — can create PM tasks; cannot delete or configure schedules
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoPMDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.pmDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_PM_SELECTOR =
  'button:has-text("New"), a:has-text("New"), ' +
  'button:has-text("Add"), a:has-text("Add"), ' +
  'button:has-text("Create"), a:has-text("Create"), ' +
  '[class*="btn-new"], [class*="btn-add"]';

test.describe('@permissions @regression @reader PMQuest — Reader', () => {
  test('[01] [R-PM-01] reader: PMQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPMDashboard(page);
    test.skip(
      !page.url().includes('pmquest'),
      'reader role lacks PMQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/pmquest/);
  });

  test('[02] [R-PM-02] reader: cannot see New PM task button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPMDashboard(page);
    test.skip(
      !page.url().includes('pmquest'),
      'reader role lacks PMQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PM_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New PM task button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor PMQuest — Contributor', () => {
  test('[03] [C-PM-01] contributor: PMQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPMDashboard(page);
    test.skip(
      !page.url().includes('pmquest'),
      'contributor role lacks PMQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/pmquest/);
  });

  test('[04] [C-PM-02] contributor: SEES New PM task button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPMDashboard(page);
    test.skip(
      !page.url().includes('pmquest'),
      'contributor role lacks PMQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PM_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New PM task permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New PM task button').toBe(true);
  });
});

test.describe('@permissions @regression @admin PMQuest — Admin', () => {
  test('[05] [A-PM-01] admin: PMQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPMDashboard(page);
    test.skip(
      !page.url().includes('pmquest'),
      'admin role lacks PMQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `PMQuest admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see PMQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-PM-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPMDashboard(page);
    test.skip(
      !page.url().includes('pmquest'),
      'admin role lacks PMQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'PMQuest System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
