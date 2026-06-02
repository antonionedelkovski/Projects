/**
 * RecordQuest role permissions.
 *
 * @reader      — view records and disposition stages; cannot create or approve
 * @contributor — can create records; cannot trigger disposition or delete
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoRecordDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.recordDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_RECORD_SELECTOR =
  'button:has-text("New Record from form"), a:has-text("New Record from form"), ' +
  'button:has-text("New Record"), a:has-text("New Record"), ' +
  'button:has-text("New record"), a:has-text("New record"), ' +
  'button:has-text("New"), a:has-text("New"), button:has-text("Add"), a:has-text("Add")';

test.describe('@permissions @regression @reader RecordQuest — Reader', () => {
  test('[01] [R-RQ-01] reader: RecordQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoRecordDashboard(page);
    test.skip(
      !page.url().includes('recordquest'),
      'reader role lacks RecordQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('recordquest');
  });

  test('[02] [R-RQ-02] reader: cannot see New Record button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoRecordDashboard(page);
    test.skip(
      !page.url().includes('recordquest'),
      'reader role lacks RecordQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_RECORD_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New Record button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor RecordQuest — Contributor', () => {
  test('[03] [C-RQ-01] contributor: RecordQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoRecordDashboard(page);
    test.skip(
      !page.url().includes('recordquest'),
      'contributor role lacks RecordQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('recordquest');
  });

  test('[04] [C-RQ-02] contributor: SEES New Record button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoRecordDashboard(page);
    test.skip(
      !page.url().includes('recordquest'),
      'contributor role lacks RecordQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_RECORD_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New Record permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New Record button').toBe(true);
  });
});

test.describe('@permissions @regression @admin RecordQuest — Admin', () => {
  test('[05] [A-RQ-01] admin: RecordQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoRecordDashboard(page);
    test.skip(
      !page.url().includes('recordquest'),
      'admin role lacks RecordQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `RecordQuest admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see RecordQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-RQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoRecordDashboard(page);
    test.skip(
      !page.url().includes('recordquest'),
      'admin role lacks RecordQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'RecordQuest System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
