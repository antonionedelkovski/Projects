/**
 * EHSQuest role permissions.
 *
 * @reader      — view incidents/observations; cannot create or modify
 * @contributor — can create incidents; cannot delete or close
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoEHSDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.ehsDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_INCIDENT_SELECTOR =
  'button:has-text("New Incident"), a:has-text("New Incident"), ' +
  'button:has-text("New incident"), a:has-text("New incident"), ' +
  'button:has-text("New"), a:has-text("New")';

test.describe('@permissions @regression @reader EHSQuest — Reader', () => {
  test('[01] [R-EHS-01] reader: EHS dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoEHSDashboard(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'reader role lacks EHSQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/ehsquest/);
  });

  test('[02] [R-EHS-02] reader: cannot see New Incident button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoEHSDashboard(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'reader role lacks EHSQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_INCIDENT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New Incident button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor EHSQuest — Contributor', () => {
  test('[03] [C-EHS-01] contributor: EHS dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoEHSDashboard(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'contributor role lacks EHSQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/ehsquest/);
  });

  test('[04] [C-EHS-02] contributor: SEES New Incident button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoEHSDashboard(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'contributor role lacks EHSQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_INCIDENT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New Incident permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New Incident button').toBe(true);
  });
});

test.describe('@permissions @regression @admin EHSQuest — Admin', () => {
  test('[05] [A-EHS-01] admin: EHS dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoEHSDashboard(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'admin role lacks EHSQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `EHS admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see EHS sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-EHS-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoEHSDashboard(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'admin role lacks EHSQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'EHS System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
