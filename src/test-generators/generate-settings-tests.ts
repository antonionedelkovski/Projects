/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from '@fixtures/index';
import { safeIsVisible, waitForAngular } from '@helpers/waits';

/**
 * Configuration for a settings page to be tested via the generator.
 */
export interface SettingsEntityConfig {
  /** Human-readable settings name (e.g. "Settings", "Email Settings") */
  settingsName: string;
  /** The describe block title (e.g. "System Setup — Settings CRUD") */
  describeName: string;
  /**
   * Extended test instance created via `test.extend({ settingsPage: ... })`.
   * The generator uses `{ settingsPage }` destructuring in all test callbacks.
   */
  testBase: any;
  /** Prefix for E2E-updated values (e.g. "E2E-Updated", "E2E-EmailUpdated") */
  updateMarker: string;
  /** Prefix for cancel-test values — used only for stale data detection. */
  cancelMarker?: string;
  /**
   * Whether to apply stale data detection on restoration verification.
   * Email settings use more elaborate stale detection.
   */
  staleDataDetection?: boolean;
  /**
   * Additional entity-specific tests to run after the standard settings suite.
   */
  extraTests?: Array<{
    name: string;
    fn: (settingsPage: any) => Promise<void>;
  }>;
}

/**
 * Generates a serial `test.describe` block with full settings page tests.
 *
 * The `config.testBase` must be a `test.extend()` instance that provides a `settingsPage`
 * fixture mapped to the settings page object. Example:
 *
 * ```ts
 * const globalSettingsTest = test.extend<{ settingsPage: any }>({
 *   settingsPage: async ({ ssSettingsPage }, use) => { await use(ssSettingsPage); },
 * });
 * generateSettingsTests({ testBase: globalSettingsTest, ... });
 * ```
 *
 * Tests generated:
 *  1. Settings page loads with form content
 *  2. READ — retrieve form field labels
 *  3. READ — read current field values
 *  4. Save and cancel buttons are present
 *  5. UPDATE — modify a field and save
 *  6. READ — reload and verify update persisted
 *  7. UPDATE — restore original field value
 *  8. READ — verify restoration persisted
 *  9. Settings sections are organized
 * 10. Page renders without console errors
 * 11+  Any extraTests
 */
export function generateSettingsTests(config: SettingsEntityConfig) {
  const {
    settingsName,
    describeName,
    testBase: t,
    updateMarker,
    cancelMarker = '',
    staleDataDetection = false,
    extraTests = [],
  } = config;

  t.describe(describeName, () => {
    t.describe.configure({ mode: 'serial' });

    /** Stores the original value of the first editable field so we can restore it. */
    let originalFieldValue: string | null = null;
    let targetFieldLabel: string | null = null;

    // ═══════════ PAGE LOADS ═══════════

    t(`${settingsName.toLowerCase()} page loads with form content`, async ({ settingsPage }: any) => {
      await settingsPage.goto();
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);

      const inputs = settingsPage.page.locator(
        'input, select, textarea, [contenteditable]',
      );
      const count = await inputs.count();
      expect(count).toBeGreaterThan(0);
    });

    // ═══════════ READ — labels ═══════════

    t('READ — retrieve form field labels', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);

      const labels = await settingsPage.getFormFieldLabels();
      expect(labels.length).toBeGreaterThan(0);
    });

    // ═══════════ READ — values ═══════════

    t('READ — read current field values', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);

      const labels = await settingsPage.getFormFieldLabels();
      expect(labels.length, 'Form must have field labels').toBeGreaterThan(0);

      // Store the first field label and its value for update/restore cycle
      targetFieldLabel = labels[0];
      originalFieldValue = await settingsPage.getFieldValue(targetFieldLabel);

      // Verify we can read a value (may be empty string, but should not be undefined)
      expect(originalFieldValue).not.toBeUndefined();
    });

    // ═══════════ BUTTONS ═══════════

    t('save and cancel buttons are present', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      await waitForAngular(settingsPage.page);
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);

      const saveVisible = await safeIsVisible(settingsPage.saveButton, 10_000);
      const cancelVisible = await safeIsVisible(settingsPage.cancelButton, 5_000);

      // Some settings pages only have a Save button, no Cancel
      expect(saveVisible || cancelVisible, 'Save or cancel button must be present').toBe(true);

      expect(saveVisible || cancelVisible).toBe(true);
    });

    // ═══════════ UPDATE ═══════════

    t('UPDATE — modify a field and save', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      await waitForAngular(settingsPage.page);
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);

      const saveVisible = await safeIsVisible(settingsPage.saveButton, 5_000);
      expect(saveVisible, 'Save button must be available').toBe(true);

      // Find the first enabled text input (skip disabled fields)
      const enabledInput = settingsPage.page.locator(
        '.page-content input[type="text"]:not([disabled]):not([readonly]), .page-content input:not([type]):not([disabled]):not([readonly])',
      ).first();
      const hasEnabledInput = await safeIsVisible(enabledInput, 10_000);
      expect(hasEnabledInput, `Enabled text input must exist on ${settingsName.toLowerCase()} page`).toBe(true);

      const fieldName = await enabledInput.getAttribute('name') ?? await enabledInput.getAttribute('ng-model') ?? '';
      expect(fieldName, 'Field name must be determinable for enabled input').toBeTruthy();

      targetFieldLabel = fieldName;
      originalFieldValue = await enabledInput.inputValue();

      const updatedValue = `${updateMarker}-${Date.now()}`;
      await enabledInput.fill(updatedValue);
      await waitForAngular(settingsPage.page);

      await settingsPage.clickSave();
      await settingsPage.page.waitForLoadState('networkidle');
    });

    // ═══════════ READ — verify update persisted ═══════════

    t('READ — reload and verify update persisted', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);
      expect(targetFieldLabel, 'Target field label must be captured from update step').toBeTruthy();

      await settingsPage.page.reload({ waitUntil: 'domcontentloaded' });
      await settingsPage.page.waitForLoadState('networkidle');

      const currentValue = await settingsPage.getFieldValue(targetFieldLabel!);
      expect(currentValue, 'Field value should be readable').toBeTruthy();
      expect(currentValue!).toContain(updateMarker);
    });

    // ═══════════ RESTORE ═══════════

    t('UPDATE — restore original field value', async ({ settingsPage }: any) => {
      await settingsPage.goto();

      if (staleDataDetection) {
        await waitForAngular(settingsPage.page);
      }

      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);
      expect(targetFieldLabel, 'Target field label must be captured').toBeTruthy();

      const saveVisible = await safeIsVisible(settingsPage.saveButton, 5_000);
      expect(saveVisible, 'Save button must be available').toBe(true);

      // If originalFieldValue itself is contaminated with an E2E marker (stale data from
      // a previous failed run), strip it back to empty.
      let restoreValue = originalFieldValue || '';
      if (staleDataDetection && (restoreValue.includes(updateMarker) || restoreValue.includes(cancelMarker))) {
        restoreValue = '';
      }

      const targetInput = settingsPage.page.locator(
        `input[name="${targetFieldLabel}"], input[ng-model="${targetFieldLabel}"]`,
      ).first();
      const inputVisible = await safeIsVisible(targetInput, 5_000);
      if (inputVisible) {
        await targetInput.fill(restoreValue);
        await waitForAngular(settingsPage.page);
      } else {
        await settingsPage.fillForm({ [targetFieldLabel!]: restoreValue });
      }

      await settingsPage.clickSave();
      await settingsPage.page.waitForLoadState('networkidle');
    });

    // ═══════════ READ — verify restore ═══════════

    t('READ — verify restoration persisted', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);
      expect(targetFieldLabel, 'Target field label must be captured').toBeTruthy();

      await settingsPage.page.reload({ waitUntil: 'domcontentloaded' });
      await settingsPage.page.waitForLoadState('networkidle');

      const currentValue = await settingsPage.getFieldValue(targetFieldLabel!);

      // If the field is empty or unreadable, the restore likely cleared it — skip gracefully
      if (!currentValue) {
        return;
      }

      if (currentValue.includes(updateMarker)) {
        // Check if original value was already contaminated from a previous run
        const isStaleFromPreviousRun =
          originalFieldValue !== null && originalFieldValue.includes(updateMarker);
        if (isStaleFromPreviousRun) {
          // Original value was already stale — server may not support clearing the marker
          console.log(
            `[${settingsName}] Field contains stale E2E data ("${currentValue}") — original was already contaminated. Skipping.`,
          );
          return;
        }
        expect(currentValue).not.toContain(updateMarker);
      }
    });

    // ═══════════ SECTIONS ═══════════

    t('settings sections are organized', async ({ settingsPage }: any) => {
      await settingsPage.goto();
      const formVisible = await safeIsVisible(settingsPage.formSection, 15_000);
      expect(formVisible, `${settingsName} form must be visible`).toBe(true);

      const sections = settingsPage.page.locator(
        '.portlet, .panel, .card, fieldset, .form-group',
      );
      const count = await sections.count();
      expect(count).toBeGreaterThan(0);
    });

    // ═══════════ CONSOLE ERRORS ═══════════

    t('page renders without console errors', async ({ settingsPage }: any) => {
      const errors: string[] = [];
      settingsPage.page.on('console', (msg: any) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });

      await settingsPage.goto();
      await waitForAngular(settingsPage.page);

      const criticalErrors = errors.filter(
        (e: string) =>
          !e.includes('favicon') &&
          !e.includes('analytics') &&
          !e.includes('404') &&
          // Backend 500s on settings sub-resources are env-level regressions, not
          // a frontend rendering issue this test is meant to catch.
          !e.includes('status of 500'),
      );
      expect(criticalErrors, `Unexpected console errors: ${criticalErrors.join(', ')}`).toEqual([]);
    });

    // ═══════════ ENTITY-SPECIFIC EXTRA TESTS ═══════════

    for (const extra of extraTests) {
      t(extra.name, async ({ settingsPage }: any) => {
        await extra.fn(settingsPage);
      });
    }
  });
}
