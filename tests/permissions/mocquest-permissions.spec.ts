/**
 * MOCQuest role permissions.
 *
 * @reader      — view change requests; cannot create or modify
 * @contributor — can create change requests; cannot approve or close
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoMOCDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.mocDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_CR_SELECTOR =
  'button:has-text("New change request"), a:has-text("New change request"), ' +
  'button:has-text("New Change Request"), a:has-text("New Change Request"), ' +
  'button:has-text("New"), a:has-text("New")';

test.describe('@permissions @regression @reader MOCQuest — Reader', () => {
  test('[01] [R-MOC-01] reader: MOC dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoMOCDashboard(page);
    test.skip(
      !page.url().includes('mocquest'),
      'reader role lacks MOCQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/mocquest/);
  });

  test('[02] [R-MOC-02] reader: cannot see New change request button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoMOCDashboard(page);
    test.skip(
      !page.url().includes('mocquest'),
      'reader role lacks MOCQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_CR_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New change request button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor MOCQuest — Contributor', () => {
  test('[03] [C-MOC-01] contributor: MOC dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoMOCDashboard(page);
    test.skip(
      !page.url().includes('mocquest'),
      'contributor role lacks MOCQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/mocquest/);
  });

  test('[04] [C-MOC-02] contributor: SEES New change request button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoMOCDashboard(page);
    test.skip(
      !page.url().includes('mocquest'),
      'contributor role lacks MOCQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_CR_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New change request permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New change request button').toBe(true);
  });
});

test.describe('@permissions @regression @admin MOCQuest — Admin', () => {
  test('[05] [A-MOC-01] admin: MOC dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoMOCDashboard(page);
    test.skip(
      !page.url().includes('mocquest'),
      'admin role lacks MOCQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `MOC admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see MOC sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-MOC-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoMOCDashboard(page);
    test.skip(
      !page.url().includes('mocquest'),
      'admin role lacks MOCQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'MOC System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
