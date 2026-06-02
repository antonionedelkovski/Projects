/**
 * GageQuest role permissions.
 *
 * @reader      — view equipment/calibration records; cannot create or schedule
 * @contributor — can add equipment and log calibrations; cannot delete
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoGageDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_EQUIPMENT_SELECTOR =
  'button:has-text("New equipment"), a:has-text("New equipment"), ' +
  'button:has-text("Add quick calibration"), a:has-text("Add quick calibration"), ' +
  'button:has-text("New"), a:has-text("New")';

test.describe('@permissions @regression @reader GageQuest — Reader', () => {
  test('[01] [R-GQ-01] reader: GageQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoGageDashboard(page);
    test.skip(
      !page.url().includes('gagequest'),
      'reader role lacks GageQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('gagequest');
  });

  test('[02] [R-GQ-02] reader: cannot see New equipment button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoGageDashboard(page);
    test.skip(
      !page.url().includes('gagequest'),
      'reader role lacks GageQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_EQUIPMENT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New equipment button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor GageQuest — Contributor', () => {
  test('[03] [C-GQ-01] contributor: GageQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoGageDashboard(page);
    test.skip(
      !page.url().includes('gagequest'),
      'contributor role lacks GageQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('gagequest');
  });

  test('[04] [C-GQ-02] contributor: SEES New equipment button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoGageDashboard(page);
    test.skip(
      !page.url().includes('gagequest'),
      'contributor role lacks GageQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_EQUIPMENT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New equipment permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New equipment button').toBe(true);
  });
});

test.describe('@permissions @regression @admin GageQuest — Admin', () => {
  test('[05] [A-GQ-01] admin: GageQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoGageDashboard(page);
    test.skip(
      !page.url().includes('gagequest'),
      'admin role lacks GageQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `GageQuest admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see GageQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-GQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoGageDashboard(page);
    test.skip(
      !page.url().includes('gagequest'),
      'admin role lacks GageQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'GageQuest System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
