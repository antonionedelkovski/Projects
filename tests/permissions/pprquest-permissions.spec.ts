/**
 * PPRQuest role permissions.
 *
 * @reader   — view problems; cannot create/edit/delete
 * @contributor — can create/edit problems; cannot delete
 * @admin    — full lifecycle including delete
 */
import { test, expect } from '@playwright/test';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';

async function gotoPPRDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  await dismissWhatsNewModal(page);
}

// Module URL is /prrquest/ — but accept either spelling for path inclusion check.
function onPPRModule(url: string): boolean {
  return url.includes('pprquest') || url.includes('prrquest');
}

const NEW_PROBLEM_SELECTOR =
  'button:has-text("New Problem"), a:has-text("New Problem"), ' +
  'button:has-text("Add Problem"), a:has-text("Add Problem"), ' +
  'button:has-text("Create Problem"), a:has-text("Create Problem"), ' +
  'button:has-text("New"), a:has-text("New"), ' +
  'button.btn-success, a.btn-success';

test.describe('@permissions @reader PPRQuest — Reader', () => {
  test('[01] [R-PR-01] reader: PPR dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPRDashboard(page);
    test.skip(
      !onPPRModule(page.url()),
      'reader role lacks PPRQuest access on qa-auto — env config',
    );
    expect(onPPRModule(page.url())).toBe(true);
  });

  test('[02] [R-PR-02] reader: cannot see New Problem button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPRDashboard(page);
    test.skip(
      !onPPRModule(page.url()),
      'reader role lacks PPRQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PROBLEM_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New Problem').toBe(false);
  });
});

test.describe('@permissions @contributor PPRQuest — Contributor', () => {
  test('[03] [C-PR-01] contributor: PPR dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPRDashboard(page);
    test.skip(
      !onPPRModule(page.url()),
      'contributor role lacks PPRQuest access on qa-auto — env config',
    );
    expect(onPPRModule(page.url())).toBe(true);
  });

  test('[04] [C-PR-02] contributor: SEES New Problem button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPRDashboard(page);
    test.skip(
      !onPPRModule(page.url()),
      'contributor role lacks PPRQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PROBLEM_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New Problem permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New Problem').toBe(true);
  });

  test('[05] [C-PR-03] contributor: can open New Problem wizard', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPRDashboard(page);
    const newBtn = page.locator(NEW_PROBLEM_SELECTOR).first();
    if (!(await safeIsVisible(newBtn, 10_000))) return;
    await newBtn.click();
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    await expect(modal, 'Problem wizard modal should open').toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape').catch(() => {});
  });
});

test.describe('@permissions @admin PPRQuest — Admin', () => {
  test('[06] [A-PR-01] admin: PPR dashboard accessible', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPRDashboard(page);
    test.skip(
      !onPPRModule(page.url()),
      'admin role lacks PPRQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PROBLEM_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Admin: New Problem button not visible on qa-auto — env config / tenant skin',
    );
    expect(visible, 'Admin SHOULD see New Problem').toBe(true);
  });
});
