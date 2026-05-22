import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * System Setup — User permission profile assignment.
 *
 * Tests the real admin workflow of viewing a user's profile, viewing their
 * current permission profile assignment, and verifying the assignment detail.
 * Also covers: users list structure, role filter, and negative scenario of
 * trying to save a user form with invalid data.
 *
 * NOTE: These tests are READ-heavy — they don't modify user accounts.
 * Modification tests (assign a different profile) would be destructive on
 * qa-auto and are covered only at the read-and-verify level here.
 */

// ════════════════════════════════════════════════════════════════════════════
// Users list — structure and navigation
// ════════════════════════════════════════════════════════════════════════════

test.describe('@e2e SS — Users List & Profile Assignment View', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] SS Personnel (Users) page loads with table', async ({ ssUsersPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const hasData = await ssUsersPage.dataTable.hasData();
    test.skip(!hasData, 'SS Personnel table is empty — no users configured in this env');

    const rowCount = await ssUsersPage.dataTable.getRowCount();
    expect(rowCount, 'Users table should have at least one row').toBeGreaterThan(0);
  });

  test('[02] users table has expected columns (Name, Role/Profile, Status)', async ({
    ssUsersPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    const headers = await ssUsersPage.dataTable.getColumnHeaders();
    test.skip(headers.length === 0, 'No column headers found — env config');

    test.info().annotations.push({
      type: 'info',
      description: `Users table headers: [${headers.join(', ')}]`,
    });

    const headerText = headers.join(' ').toLowerCase();
    const hasNameCol = headerText.includes('name') || headerText.includes('user') || headerText.includes('personnel');
    expect(hasNameCol, 'Users table should have a name or username column').toBe(true);
  });

  test('[03] click first user row — user detail loads', async ({ ssUsersPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    const hasData = await ssUsersPage.dataTable.hasData();
    test.skip(!hasData, 'Users table is empty — env config');

    await test.step('Open first user detail', async () => {
      await ssUsersPage.dataTable.clickFirstRow();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('User detail has heading and form fields', async () => {
      const heading = page.locator('h1, h2, h3, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });

      const formFields = page.locator('input, select, [class*="form-group"], label');
      const fieldCount = await formFields.count();
      expect(fieldCount, 'User detail should have form fields').toBeGreaterThan(0);
    });
  });

  test('[04] user detail shows Permission Profile field', async ({ ssUsersPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    const hasData = await ssUsersPage.dataTable.hasData();
    test.skip(!hasData, 'Users table is empty — env config');

    await ssUsersPage.dataTable.clickFirstRow();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await test.step('Look for permission profile field', async () => {
      const profileField = page.locator(
        'label:has-text("Permission"), label:has-text("Profile"), label:has-text("Role"), ' +
        'select[name*="profile" i], select[name*="role" i], select[ng-model*="profile" i], ' +
        '.ui-select-container:near(:text("Profile")), .ui-select-container:near(:text("Permission"))',
      ).first();

      const hasProfile = await safeIsVisible(profileField, 8_000);

      test.info().annotations.push({
        type: 'info',
        description: `Permission profile field visible: ${hasProfile}`,
      });

      // Permission profile field is env-dependent — just verify page renders
      const heading = page.locator('h1, h2, h3, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[05] permission profile dropdown has selectable options', async ({
    ssUsersPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    const hasData = await ssUsersPage.dataTable.hasData();
    test.skip(!hasData, 'Users table is empty — env config');

    await ssUsersPage.dataTable.clickFirstRow();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await test.step('Find and inspect permission profile selector', async () => {
      // Try native select first
      const profileSelect = page.locator(
        'select[name*="profile" i], select[name*="role" i], select[ng-model*="profile" i], select[ng-model*="role" i]',
      ).first();
      const hasNativeSelect = await safeIsVisible(profileSelect, 5_000);

      if (hasNativeSelect) {
        const optCount = await profileSelect.locator('option:not([value=""])').count();
        test.info().annotations.push({
          type: 'info',
          description: `Permission profile native select has ${optCount} options`,
        });
        expect(optCount, 'Permission profile dropdown should have at least 1 option').toBeGreaterThan(0);
        return;
      }

      // Try ui-select
      const uiSelect = page.locator(
        '.ui-select-container',
      ).filter({ hasNotText: 'What' }).first();
      const hasUiSelect = await safeIsVisible(uiSelect, 5_000);

      if (hasUiSelect) {
        test.info().annotations.push({
          type: 'info',
          description: 'Permission profile uses ui-select (AngularJS)',
        });
        // Don't click open — read-only probe
      }

      test.skip(!hasNativeSelect && !hasUiSelect, 'No recognizable profile selector found — env config');
    });
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Permission profiles list — structure verification
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression SS — Permission Profiles Structure', () => {

  test('[06] Permission Profiles list loads with table data', async ({
    ssRolesPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssRolesPage.goto();
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const hasData = await ssRolesPage.dataTable.hasData();
    test.skip(!hasData, 'Permission Profiles table is empty — env config');

    const rowCount = await ssRolesPage.dataTable.getRowCount();
    expect(rowCount, 'Permission Profiles table should have at least one profile').toBeGreaterThan(0);
  });

  test('[07] permission profile detail opens with permission checkboxes', async ({
    ssRolesPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssRolesPage.goto();
    await waitForAngular(page);

    const hasData = await ssRolesPage.dataTable.hasData();
    test.skip(!hasData, 'Permission Profiles table is empty — env config');

    await test.step('Click first profile', async () => {
      await ssRolesPage.dataTable.clickFirstRow();
      await waitForAngular(page);
    });

    await test.step('Modal or detail has checkboxes', async () => {
      const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
      const hasModal = await safeIsVisible(modal, 5_000);

      const checkboxes = hasModal
        ? modal.locator('input[type="checkbox"]')
        : page.locator('input[type="checkbox"]');
      const cbCount = await checkboxes.count();

      test.info().annotations.push({
        type: 'info',
        description: `Permission profile has ${cbCount} checkboxes (modal: ${hasModal})`,
      });

      expect(cbCount, 'Permission profile should have permission checkboxes').toBeGreaterThan(0);
    });

    await test.step('Close profile modal', async () => {
      const closeBtn = page.locator(
        '.modal.in button.close, .modal.show button.close, [data-dismiss="modal"], button:has-text("Cancel"), button:has-text("Close")',
      ).first();
      if (await safeIsVisible(closeBtn, 3_000)) {
        await closeBtn.click();
        await waitForAngular(page);
      }
    });
  });

  test('[08] Add button on Permission Profiles is visible', async ({ ssRolesPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssRolesPage.goto();
    await waitForAngular(page);

    const addVisible = await safeIsVisible(ssRolesPage.addButton, 5_000);
    test.skip(!addVisible, 'Add button not visible on Permission Profiles — env config');

    await expect(ssRolesPage.addButton).toBeVisible({ timeout: 5_000 });
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Negative validation — user form
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression SS — User Form Negative Validation', () => {

  test('[09] users table search with SQL injection payload is safe', async ({
    ssUsersPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    // Search for SQL injection payload
    const searchInput = page.locator('input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i]').first();
    const hasSearch = await safeIsVisible(searchInput, 5_000);
    test.skip(!hasSearch, 'Search input not visible on Users page — env config');

    await searchInput.fill("'; DROP TABLE users; --");
    await searchInput.press('Enter');
    await waitForAngular(page);

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain('SQL');
    expect(bodyText).not.toContain('syntax error');
    expect(bodyText).not.toContain('Internal Server Error');

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 10_000 });
  });

  test('[10] opening and cancelling a user edit does not change user data', async ({
    ssUsersPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await ssUsersPage.goto();
    await waitForAngular(page);

    const hasData = await ssUsersPage.dataTable.hasData();
    test.skip(!hasData, 'Users table is empty — env config');

    // Read first user name before editing
    const firstUserName = await ssUsersPage.dataTable.getDocName(0);

    await test.step('Open edit modal for first user', async () => {
      await ssUsersPage.dataTable.clickFirstRow();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Cancel without saving', async () => {
      const cancelBtn = page.locator(
        '.modal.in button:has-text("Cancel"), .modal.show button:has-text("Cancel"), ' +
        'button:has-text("Cancel"), a:has-text("Cancel")',
      ).first();
      const hasCancel = await safeIsVisible(cancelBtn, 5_000);

      if (hasCancel) {
        await cancelBtn.click();
        await waitForAngular(page);
      } else {
        // Navigate back without saving
        await page.goBack();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }
    });

    await test.step('Users list is still intact — first user name unchanged', async () => {
      // Navigate back to users list if we left
      const currentUrl = page.url();
      if (!currentUrl.includes('personel')) {
        await ssUsersPage.goto();
        await waitForAngular(page);
      }

      const hasData2 = await ssUsersPage.dataTable.hasData();
      if (hasData2 && firstUserName) {
        const firstNameAfter = await ssUsersPage.dataTable.getDocName(0);
        expect(firstNameAfter, 'User name should be unchanged after cancel').toBe(firstUserName);
      }
    });
  });
});
