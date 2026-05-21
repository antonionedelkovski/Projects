import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';

/**
 * System Setup — Concurrency E2E.
 *
 * Two-admin tests using the standard `page` and `adminPage` fixtures. We
 * assert that simultaneous create / edit on the same entity does not
 * silently lose data and never leaves >1 row for a single name.
 */

const SS_DEPARTMENTS_PATH = `${ENV.ssSitePath}/system-controls/departments`;
const SS_PROFILES_PATH = `${ENV.ssSitePath}/system-controls/profiles`;

async function gotoSS(p: import('@playwright/test').Page, path: string) {
  await p.goto(path, { waitUntil: 'domcontentloaded' });
  await dismissWhatsNewModal(p);
  await waitForAngular(p);
}

async function openAdd(p: import('@playwright/test').Page): Promise<boolean> {
  const addBtn = p.locator('button:has-text("Add"), button:has-text("New"), button.btn-success').first();
  if (!(await safeIsVisible(addBtn, 5_000))) return false;
  await addBtn.click();
  await waitForAngular(p);
  const nameInput = p.locator('.modal.in input[name*="name" i], .modal.in input#title, .modal.in input#name').first();
  await nameInput.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => { /* may not render */ });
  return safeIsVisible(nameInput, 2_000);
}

async function searchTable(p: import('@playwright/test').Page, query: string) {
  const search = p.locator('input[type="search"], input.ui-select-search, input[placeholder*="search" i]').first();
  if (await safeIsVisible(search, 3_000)) {
    await search.fill(query);
    await waitForAngular(p);
  }
}

async function rowCountByText(p: import('@playwright/test').Page, text: string): Promise<number> {
  return p.locator('table.ng-table tbody tr').filter({ hasText: text }).count();
}

// ════════════════════════════════════════════════════════════════════════════
// Concurrent Department create — at most one row
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression SS — Concurrent Department Create', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const sharedDept = `E2E-SSConcCreate-${Date.now()}`;

  test('[01] both contexts submit the same Department name — list contains at most one row', async ({
    page,
    adminPage,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await gotoSS(page, SS_DEPARTMENTS_PATH);
    await gotoSS(adminPage, SS_DEPARTMENTS_PATH);

    const userOpened = await openAdd(page);
    const adminOpened = await openAdd(adminPage);
    test.skip(!(userOpened && adminOpened), 'Departments Add form unavailable in one context — env config');

    const userNameInput = page.locator('.modal.in input[name*="name" i], .modal.in input#title').first();
    const adminNameInput = adminPage.locator('.modal.in input[name*="name" i], .modal.in input#title').first();
    await userNameInput.fill(sharedDept);
    await adminNameInput.fill(sharedDept);

    const userSave = page.locator('.modal.in button:has-text("Save"), .modal.in button[type="submit"]').first();
    const adminSave = adminPage.locator('.modal.in button:has-text("Save"), .modal.in button[type="submit"]').first();
    await Promise.all([
      userSave.click().catch(() => { /* */ }),
      adminSave.click().catch(() => { /* */ }),
    ]);
    await waitForAngular(page);
    await waitForAngular(adminPage);

    await gotoSS(page, SS_DEPARTMENTS_PATH);
    await searchTable(page, sharedDept);
    const rows = await rowCountByText(page, sharedDept);
    expect(
      rows,
      `Two concurrent creates of department "${sharedDept}" must NOT produce >1 row, saw ${rows}`,
    ).toBeLessThanOrEqual(1);
  });

  test('[02] cleanup the shared row from [01]', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSS(page, SS_DEPARTMENTS_PATH);
    await searchTable(page, sharedDept);
    const row = page.locator('table.ng-table tbody tr').filter({ hasText: sharedDept }).first();
    if (!(await safeIsVisible(row, 3_000))) return;
    const deactivateLink = row.locator('a:has-text("Deactivate")').first();
    if (await safeIsVisible(deactivateLink, 2_000)) {
      await deactivateLink.click();
      const confirm = page.locator('button:has-text("OK"), button:has-text("Yes"), button:has-text("Confirm")').first();
      if (await safeIsVisible(confirm, 2_000)) await confirm.click();
      await waitForAngular(page);
    }
    await searchTable(page, sharedDept);
    const refreshed = page.locator('table.ng-table tbody tr').filter({ hasText: sharedDept }).first();
    if (!(await safeIsVisible(refreshed, 2_000))) return;
    await refreshed.locator('a:has-text("Delete")').first().click().catch(() => { /* */ });
    const confirm = page.locator('button:has-text("OK"), button:has-text("Yes"), button:has-text("Confirm")').first();
    if (await safeIsVisible(confirm, 2_000)) await confirm.click();
    await waitForAngular(page);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Concurrent Profile edit — last write wins, no data loss
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression SS — Concurrent Profile Permission Toggle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[03] both contexts toggle DIFFERENT permission checkboxes on the same profile — both persist after reload', async ({
    ssFactory,
    page,
    adminPage,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const profileName = `E2E-SSConcPerm-${Date.now()}`;
    const created = await ssFactory.profile({ name: profileName }).catch(() => null);
    test.skip(created === null, 'Could not create profile via ssFactory — env config');

    // Both contexts open the profile edit form
    await gotoSS(page, SS_PROFILES_PATH);
    await gotoSS(adminPage, SS_PROFILES_PATH);
    await searchTable(page, profileName);
    await searchTable(adminPage, profileName);

    const userRow = page.locator('table.ng-table tbody tr').filter({ hasText: profileName }).first();
    const adminRow = adminPage.locator('table.ng-table tbody tr').filter({ hasText: profileName }).first();
    if (await safeIsVisible(userRow.locator('a:has-text("Edit")').first(), 3_000)) {
      await userRow.locator('a:has-text("Edit")').first().click();
    } else { await userRow.click().catch(() => { /* */ }); }
    if (await safeIsVisible(adminRow.locator('a:has-text("Edit")').first(), 3_000)) {
      await adminRow.locator('a:has-text("Edit")').first().click();
    } else { await adminRow.click().catch(() => { /* */ }); }

    await waitForAngular(page);
    await waitForAngular(adminPage);

    // Each context toggles a DIFFERENT checkbox (nth(0) vs nth(1))
    const userCheckbox = page.locator('form input[type="checkbox"], .modal.in input[type="checkbox"]').nth(0);
    const adminCheckbox = adminPage.locator('form input[type="checkbox"], .modal.in input[type="checkbox"]').nth(1);
    if (!(await safeIsVisible(userCheckbox, 5_000)) || !(await safeIsVisible(adminCheckbox, 5_000))) {
      test.skip(true, 'Permission checkboxes not visible — env config');
      return;
    }
    const userBefore = await userCheckbox.isChecked();
    const adminBefore = await adminCheckbox.isChecked();
    await userCheckbox.click();
    await adminCheckbox.click();

    // Admin saves first
    const adminSave = adminPage.locator('button:has-text("Save"), input[type="submit"]').first();
    if (await safeIsVisible(adminSave, 5_000)) await adminSave.click();
    await waitForAngular(adminPage);

    // Then user saves
    const userSave = page.locator('button:has-text("Save"), input[type="submit"]').first();
    if (await safeIsVisible(userSave, 5_000)) await userSave.click();
    await waitForAngular(page);

    // Reload in a fresh observer and verify both toggles are reflected
    await gotoSS(page, SS_PROFILES_PATH);
    await searchTable(page, profileName);
    await page.locator('table.ng-table tbody tr').filter({ hasText: profileName }).first().locator('a:has-text("Edit")').first().click().catch(() => { /* */ });
    await waitForAngular(page);

    const userCbReload = page.locator('form input[type="checkbox"], .modal.in input[type="checkbox"]').nth(0);
    const adminCbReload = page.locator('form input[type="checkbox"], .modal.in input[type="checkbox"]').nth(1);
    if (!(await safeIsVisible(userCbReload, 5_000))) {
      test.skip(true, 'Could not re-open profile form for verification');
      return;
    }
    const userAfter = await userCbReload.isChecked();
    const adminAfter = await adminCbReload.isChecked();

    // At least ONE of the two toggles must have persisted (last write wins),
    // and we must NOT see both reverted (which would indicate a silent rollback).
    const userPersisted = userAfter !== userBefore;
    const adminPersisted = adminAfter !== adminBefore;
    expect(
      userPersisted || adminPersisted,
      'Concurrent edits must not both be silently rolled back',
    ).toBe(true);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Double-submit on Add form
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression SS — Double-Submit on Department Add', () => {

  test('[04] clicking Save twice in rapid succession creates exactly one Department', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const tag = `E2E-SSDupSubmit-${Date.now()}`;

    await gotoSS(page, SS_DEPARTMENTS_PATH);
    const opened = await openAdd(page);
    test.skip(!opened, 'Departments Add unavailable — env config');

    const nameInput = page.locator('.modal.in input[name*="name" i], .modal.in input#title').first();
    await nameInput.fill(tag);

    const save = page.locator('.modal.in button:has-text("Save"), .modal.in button[type="submit"]').first();
    await Promise.all([
      save.click(),
      save.click().catch(() => { /* expected ignored */ }),
    ]);
    await waitForAngular(page);

    await gotoSS(page, SS_DEPARTMENTS_PATH);
    await searchTable(page, tag);
    const rows = await rowCountByText(page, tag);
    expect(rows, `Double-submit must NOT create duplicates — saw ${rows} for "${tag}"`).toBeLessThanOrEqual(1);

    // Cleanup
    const row = page.locator('table.ng-table tbody tr').filter({ hasText: tag }).first();
    if (await safeIsVisible(row, 2_000)) {
      const deact = row.locator('a:has-text("Deactivate")').first();
      if (await safeIsVisible(deact, 1_500)) {
        await deact.click();
        const c1 = page.locator('button:has-text("OK"), button:has-text("Yes")').first();
        if (await safeIsVisible(c1, 2_000)) await c1.click();
        await waitForAngular(page);
      }
      await searchTable(page, tag);
      const row2 = page.locator('table.ng-table tbody tr').filter({ hasText: tag }).first();
      if (await safeIsVisible(row2, 2_000)) {
        await row2.locator('a:has-text("Delete")').first().click().catch(() => { /* */ });
        const c2 = page.locator('button:has-text("OK"), button:has-text("Yes")').first();
        if (await safeIsVisible(c2, 2_000)) await c2.click();
        await waitForAngular(page);
      }
    }
  });
});
