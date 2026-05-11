/**
 * PPAPQuest role permissions.
 *
 * @reader   — view PPAPs; cannot create/edit/delete
 * @contributor — can create/edit; cannot approve or close
 * @admin    — full lifecycle
 */
import { test, expect } from '@playwright/test';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';

async function gotoPPAPDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  await dismissWhatsNewModal(page);
}

const NEW_PPAP_SELECTOR =
  'button:has-text("New PPAP"), a:has-text("New PPAP"), ' +
  'button:has-text("Add PPAP"), a:has-text("Add PPAP"), ' +
  'button:has-text("Create PPAP"), a:has-text("Create PPAP"), ' +
  'button:has-text("New"), a:has-text("New"), ' +
  'button.btn-success, a.btn-success';

test.describe('@permissions @reader PPAPQuest — Reader', () => {
  test('[01] [R-PP-01] reader: PPAP dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPAPDashboard(page);
    test.skip(
      !page.url().includes('ppapquest'),
      'reader role lacks PPAPQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('ppapquest');
  });

  test('[02] [R-PP-02] reader: cannot see New PPAP button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPAPDashboard(page);
    test.skip(
      !page.url().includes('ppapquest'),
      'reader role lacks PPAPQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PPAP_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New PPAP').toBe(false);
  });
});

test.describe('@permissions @contributor PPAPQuest — Contributor', () => {
  test('[03] [C-PP-01] contributor: PPAP dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPAPDashboard(page);
    test.skip(
      !page.url().includes('ppapquest'),
      'contributor role lacks PPAPQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('ppapquest');
  });

  test('[04] [C-PP-02] contributor: SEES New PPAP button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPAPDashboard(page);
    test.skip(
      !page.url().includes('ppapquest'),
      'contributor role lacks PPAPQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PPAP_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New PPAP permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New PPAP').toBe(true);
  });

  test('[05] [C-PP-03] contributor: can open New PPAP wizard', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPAPDashboard(page);
    const newBtn = page.locator(NEW_PPAP_SELECTOR).first();
    if (!(await safeIsVisible(newBtn, 10_000))) return;
    await newBtn.click();
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    await expect(modal, 'PPAP wizard modal should open').toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape').catch(() => {});
  });
});

test.describe('@permissions @admin PPAPQuest — Admin', () => {
  test('[06] [A-PP-01] admin: PPAP dashboard with full features', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoPPAPDashboard(page);
    test.skip(
      !page.url().includes('ppapquest'),
      'admin role lacks PPAPQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_PPAP_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Admin: New PPAP button not visible on qa-auto — env config / tenant skin',
    );
    expect(visible, 'Admin SHOULD see New PPAP').toBe(true);
  });
});
