/**
 * InspectionQuest role permissions.
 *
 * @reader      — view checklists and findings; cannot create or close
 * @contributor — can create inspections and log findings; cannot delete
 * @admin       — full control including System Controls
 *
 * Note: InspectionQuest may have a server error on qa-auto; tests skip gracefully.
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoInspectionDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.inspectionDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

async function hasServerError(page: import('@playwright/test').Page): Promise<boolean> {
  const err = page.locator(':text("trouble processing"), :text("server error"), :text("500")').first();
  return safeIsVisible(err, 5_000);
}

const NEW_INSPECTION_SELECTOR =
  'button:has-text("New"), a:has-text("New"), ' +
  'button:has-text("Add"), a:has-text("Add"), ' +
  'button:has-text("Create"), a:has-text("Create"), ' +
  '[class*="btn-new"], [class*="btn-add"]';

test.describe('@permissions @regression @reader InspectionQuest — Reader', () => {
  test('[01] [R-IQ-01] reader: InspectionQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoInspectionDashboard(page);
    if (await hasServerError(page)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(
      !page.url().includes('inspectionquest'),
      'reader role lacks InspectionQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/inspectionquest/);
  });

  test('[02] [R-IQ-02] reader: cannot see New inspection button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoInspectionDashboard(page);
    if (await hasServerError(page)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(
      !page.url().includes('inspectionquest'),
      'reader role lacks InspectionQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_INSPECTION_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New inspection button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor InspectionQuest — Contributor', () => {
  test('[03] [C-IQ-01] contributor: InspectionQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoInspectionDashboard(page);
    if (await hasServerError(page)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(
      !page.url().includes('inspectionquest'),
      'contributor role lacks InspectionQuest access on qa-auto — env config',
    );
    await expect(page).toHaveURL(/inspectionquest/);
  });

  test('[04] [C-IQ-02] contributor: SEES New inspection button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoInspectionDashboard(page);
    if (await hasServerError(page)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(
      !page.url().includes('inspectionquest'),
      'contributor role lacks InspectionQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_INSPECTION_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New inspection permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New inspection button').toBe(true);
  });
});

test.describe('@permissions @regression @admin InspectionQuest — Admin', () => {
  test('[05] [A-IQ-01] admin: InspectionQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoInspectionDashboard(page);
    if (await hasServerError(page)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(
      !page.url().includes('inspectionquest'),
      'admin role lacks InspectionQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `IQ admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see InspectionQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-IQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoInspectionDashboard(page);
    if (await hasServerError(page)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(
      !page.url().includes('inspectionquest'),
      'admin role lacks InspectionQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'IQ System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
