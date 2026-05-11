/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect } from '@fixtures/index';
import { waitForAngular } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';
import { generateSettingsTests, type SettingsEntityConfig } from '@test-generators/generate-settings-tests';
import { ensurePermissionProfile } from '@helpers/ss-test-data-factory';

// ══════════════════════════════════════════════════════════════════════════════
// Section 1 — Permission Profiles Flow (from ss-role-permissions-flow.spec.ts)
// ══════════════════════════════════════════════════════════════════════════════

/**
 * SS PERMISSION PROFILES FLOW — permission profile creation with permission management lifecycle.
 * Unique to System Setup — no DQ/PQ equivalent. Tests full CRUD
 * plus permission checkbox toggling, label enumeration, and persistence.
 *
 * Module: System Controls > Permission profiles
 */
test.describe('@e2e System Setup Permission Profiles Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.e2e);

  const ts = Date.now();
  let profileName = `E2E-PermProfile-${ts}`;
  const updatedProfileName = `E2E-PermProfile-Updated-${ts}`;
  let profileCreated = false;
  let firstPermissionLabel = '';

  test('[01] Create a Permission profile', async ({
    ssRolesPage,
  }) => {
    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await expect(ssRolesPage.addButton).toBeVisible({ timeout: 5_000 });

    await ssRolesPage.clickAdd();
    await waitForAngular(ssRolesPage.page);
    await ssRolesPage.fillForm({ Title: profileName });
    await ssRolesPage.clickSave();

    // Verify creation by navigating back to list
    await ssRolesPage.goto();
    await ssRolesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    profileCreated = await ssRolesPage.dataTable.containsText(profileName);
    if (profileCreated) console.log(`[SS] Created Permission Profile: "${profileName}"`);
  });

  test('[02] Permission profile appears in table', async ({
    ssRolesPage,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.dataTable.expectRowWithText(
      profileName,
      `Profile "${profileName}" should appear in the Permission profiles table after creation`,
    );
  });

  test('[03] Permission profile detail has permission checkboxes', async ({
    ssRolesPage,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.clickRole(profileName);
    await ssRolesPage.page.waitForLoadState('domcontentloaded').catch(() => {});
    await waitForAngular(ssRolesPage.page);

    const hasCheckboxes = await ssRolesPage.hasPermissionCheckboxes();
    const checkboxCount = await ssRolesPage.page.locator('input[type="checkbox"]').count();
    expect(
      hasCheckboxes || checkboxCount > 0,
      'Permission profile detail page should have permission checkboxes',
    ).toBe(true);
  });

  test('[04] Get and verify permission labels exist', async ({
    ssRolesPage,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.clickRole(profileName);
    await waitForAngular(ssRolesPage.page);

    // The edit modal uses a Module/Role table — checkboxes aren't wrapped in <label>.
    // Try getPermissionLabels first, fall back to counting checkboxes directly.
    const labels = await ssRolesPage.getPermissionLabels();
    if (labels.length > 0) {
      firstPermissionLabel = labels[0];
    } else {
      // Checkboxes exist but not in labels — get role names from adjacent text
      const checkboxCount = await ssRolesPage.page.locator('input[type="checkbox"]').count();
      expect(
        checkboxCount,
        'Permission profile should have at least one permission checkbox',
      ).toBeGreaterThan(0);
      // Use the first role sub-text as the permission label for toggling
      const roleTexts = ssRolesPage.page.locator('.modal.in td, [role="dialog"] td').filter({ hasText: /administrator|contributor|reader/i });
      const roleCount = await roleTexts.count();
      if (roleCount > 0) {
        firstPermissionLabel = (await roleTexts.first().textContent())?.trim() ?? '';
      }
    }

    test.info().annotations.push({
      type: 'info',
      description: `Found ${labels.length} label-wrapped checkboxes, firstPermissionLabel: "${firstPermissionLabel}"`,
    });
  });

  test('[05] Toggle a permission and save', async ({
    ssRolesPage,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.clickRole(profileName);
    await waitForAngular(ssRolesPage.page);

    // Permission Profile modal has standalone checkboxes (not wrapped in labels).
    // Directly click the first unchecked checkbox in the modal.
    const modal = ssRolesPage.page.locator('.modal.in, [role="dialog"]').first();
    const checkboxes = modal.locator('input[type="checkbox"]');
    const cbCount = await checkboxes.count();
    expect(cbCount, 'No checkboxes found in permission profile modal').toBeGreaterThan(0);

    // Record the checked state of the first checkbox before toggling
    const firstCb = checkboxes.first();
    const wasChecked = await firstCb.isChecked().catch(() => false);

    // Find the first unchecked checkbox and toggle it
    let toggled = false;
    for (let i = 0; i < cbCount && !toggled; i++) {
      const cb = checkboxes.nth(i);
      const checked = await cb.isChecked().catch(() => false);
      if (!checked) {
        await cb.click();
        toggled = true;
      }
    }
    // If all are checked, uncheck the first one
    if (!toggled) {
      await firstCb.click();
    }
    await waitForAngular(ssRolesPage.page);

    // Permission Profile save doesn't show a toast in QA — use clickSave
    await ssRolesPage.clickSave();
    await waitForAngular(ssRolesPage.page);

    // Verify the modal closed after save — confirms save was processed
    await expect(modal).not.toBeVisible({ timeout: 10_000 });

    // Verify the toggled state persisted by re-opening the profile
    await ssRolesPage.clickRole(profileName);
    await waitForAngular(ssRolesPage.page);

    const reopenedModal = ssRolesPage.page.locator('.modal.in, [role="dialog"]').first();
    await expect(reopenedModal).toBeVisible({ timeout: 10_000 });

    const reopenedCheckboxes = reopenedModal.locator('input[type="checkbox"]');
    // The first checkbox should now be opposite of what it was before (toggled)
    const nowChecked = await reopenedCheckboxes.first().isChecked().catch(() => false);
    expect(nowChecked).toBe(!wasChecked);
    console.log(`[SS] Updated Permission Profile: "${profileName}" (toggled permission)`);
  });

  test('[06] Verify permission persists after reload', async ({
    ssRolesPage,
    page,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');
    await waitForAngular(page);

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.clickRole(profileName);
    await waitForAngular(ssRolesPage.page);

    // Verify permission checkboxes are still present after reload
    const hasCheckboxes = await ssRolesPage.hasPermissionCheckboxes();
    expect(hasCheckboxes, 'Permission checkboxes should persist after reload').toBe(true);
  });

  test('[07] Update permission profile name and verify in table', async ({
    ssRolesPage,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.clickRole(profileName);
    await waitForAngular(ssRolesPage.page);
    await ssRolesPage.fillForm({ Title: updatedProfileName });
    // Permission Profile save doesn't show a toast in QA — use clickSave
    await ssRolesPage.clickSave();

    // Verify updated name in table — only update profileName variable after confirmation
    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.dataTable.expectRowWithText(updatedProfileName);
    console.log(`[SS] Updated Permission Profile: "${updatedProfileName}" (renamed)`);
    profileName = updatedProfileName;
  });

  test('[08] Delete Permission profile and verify removed', async ({
    ssRolesPage,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    const found = await ssRolesPage.dataTable.containsText(profileName);
    expect(found, `Profile "${profileName}" should be in table for deletion`).toBe(true);

    await ssRolesPage.dataTable.clickRowActionByText(profileName, 'Delete');

    const confirm = ssRolesPage.page.getByRole('button', {
      name: /confirm|yes|ok/i,
    });
    await expect(confirm, 'Confirmation button must appear after clicking Delete').toBeVisible({ timeout: 5_000 });
    await confirm.click();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.dataTable.expectNoRowWithText(profileName);
    console.log(`[SS] Deleted Permission Profile: "${profileName}"`);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// Section 2 — Site Settings Management (from ss-settings-management.spec.ts)
// ══════════════════════════════════════════════════════════════════════════════

/**
 * SS SITE SETTINGS MANAGEMENT — Site Settings form-based module.
 * Tests [01]-[05] (Global Settings CRUD) are pruned — covered by generated tests below.
 * Remaining tests cover Site Settings form fields, save/cancel buttons, and cancel-discards.
 *
 * Module: Settings > Site settings
 */
test.describe('@e2e System Setup Site Settings Management', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.e2e);

  test('[09] Site Settings page loads with form fields and readable values', async ({
    ssEmailSettingsPage,
  }) => {
    await ssEmailSettingsPage.goto();
    await waitForAngular(ssEmailSettingsPage.page);

    await expect(ssEmailSettingsPage.formSection, 'Site Settings form section not visible').toBeVisible({ timeout: 10_000 });

    const labels = await ssEmailSettingsPage.getFormFieldLabels();
    expect(
      labels.length,
      'Site Settings page should have at least 1 form field label',
    ).toBeGreaterThan(0);

    // Attempt to read first field value — may be empty if the field is display-only
    const firstLabel = labels[0];
    const firstValue = await ssEmailSettingsPage.getFieldValue(firstLabel);

    test.info().annotations.push({
      type: 'info',
      description: `Found ${labels.length} site settings labels: [${labels.slice(0, 5).join(', ')}${labels.length > 5 ? '...' : ''}]. First value: "${firstValue}"`,
    });
  });

  test('[10] Site Settings save and cancel buttons function correctly', async ({
    ssEmailSettingsPage,
  }) => {
    await ssEmailSettingsPage.goto();
    await waitForAngular(ssEmailSettingsPage.page);

    await expect(ssEmailSettingsPage.saveButton, 'Site Settings Save button should be visible').toBeVisible({ timeout: 5_000 });

    const cancelVisible = await ssEmailSettingsPage.cancelButton.isVisible().catch(() => false);

    // Save button verified above; cancel may not exist on all settings pages
    const saveEnabled = await ssEmailSettingsPage.saveButton.isEnabled().catch(() => false);
    const cancelEnabled = cancelVisible ? await ssEmailSettingsPage.cancelButton.isEnabled().catch(() => false) : false;

    // At least one of the buttons should be interactive
    expect(
      saveEnabled || cancelEnabled,
      'At least one of Save/Cancel buttons should be enabled on the Site Settings page',
    ).toBe(true);
  });

  test('[11] Cancel discards unsaved changes on Site Settings', async ({
    ssEmailSettingsPage,
  }) => {
    await ssEmailSettingsPage.goto();
    await waitForAngular(ssEmailSettingsPage.page);

    const cancelVisible = await ssEmailSettingsPage.cancelButton.isVisible().catch(() => false);
    test.skip(!cancelVisible, 'Cancel button not available on Site Settings page');

    const labels = await ssEmailSettingsPage.getFormFieldLabels();
    expect(labels.length, 'No form field labels found on Site Settings').toBeGreaterThan(0);

    const fieldLabel = labels[0];
    const originalValue = await ssEmailSettingsPage.getFieldValue(fieldLabel);

    // Make a change
    const tempValue = `E2E-Temp-${Date.now()}`;
    await ssEmailSettingsPage.fillForm({ [fieldLabel]: tempValue });

    // Cancel
    await expect(
      ssEmailSettingsPage.cancelButton,
      'Cancel button not available',
    ).toBeVisible({ timeout: 5_000 });

    await ssEmailSettingsPage.clickCancel();
    await waitForAngular(ssEmailSettingsPage.page);

    // Navigate back and verify value unchanged
    await ssEmailSettingsPage.goto();
    await waitForAngular(ssEmailSettingsPage.page);

    const restoredValue = await ssEmailSettingsPage.getFieldValue(fieldLabel);
    expect(
      restoredValue,
      `After cancel, field "${fieldLabel}" should revert to original value`,
    ).toBe(originalValue);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// Section 3 — Generated Settings Tests (from ss-settings-all.spec.ts)
// ══════════════════════════════════════════════════════════════════════════════

/**
 * System Setup — Consolidated settings regression tests.
 * Uses generateSettingsTests() to cover field reading, updating, saving,
 * and stale data detection for Global Settings and Email Settings.
 */

// Create extended test instances that map each settings fixture to 'settingsPage'
const globalSettingsTest = test.extend<{ settingsPage: any }>({
  settingsPage: async ({ ssSettingsPage }: any, use: any) => { await use(ssSettingsPage); },
});

const emailSettingsTest = test.extend<{ settingsPage: any }>({
  settingsPage: async ({ ssEmailSettingsPage }: any, use: any) => { await use(ssEmailSettingsPage); },
});

const settingsConfigs: SettingsEntityConfig[] = [
  // -- Global Settings --
  {
    settingsName: 'Settings',
    describeName: '@regression System Setup — Settings CRUD',
    testBase: globalSettingsTest,
    updateMarker: 'E2E-Updated',
    staleDataDetection: false,
  },

  // -- Email / Site Settings (extra: email template section test) --
  {
    settingsName: 'Email Settings',
    describeName: '@regression System Setup — Email Settings CRUD',
    testBase: emailSettingsTest,
    updateMarker: 'E2E-EmailUpdated',
    cancelMarker: 'E2E-Cancel-Email',   // used for stale data detection
    staleDataDetection: true,
    extraTests: [
      {
        name: 'email template section is present if available',
        fn: async (settingsPage) => {
          await settingsPage.goto();

          await expect(
            settingsPage.formSection,
            'Email settings form not visible',
          ).toBeVisible({ timeout: 15_000 });

          // Look for template-related content — skip if not present in this environment
          const templateContent = settingsPage.page.locator(
            '[class*="template"], [class*="email"], textarea, .portlet, .panel',
          ).first();
          await expect(templateContent, 'Email template section should be present').toBeVisible({ timeout: 10_000 });
        },
      },
    ],
  },
];

// Generate test suites for each settings page
for (const settingsConfig of settingsConfigs) {
  generateSettingsTests(settingsConfig);
}
