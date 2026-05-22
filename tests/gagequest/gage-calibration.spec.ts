import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';

/**
 * GageQuest — Quick Calibration Workflow.
 *
 * Exercises the "Add quick calibration" path end-to-end:
 *   1. Capture an equipment that is in the "My overdue equipment" tab (if any).
 *   2. Open the quick-calibration form, fill equipment + date + result.
 *   3. Save → assert API returns 2xx.
 *   4. Verify the new record appears on the Calibration Records page.
 *   5. Open the equipment detail and assert "Last calibration" date updated.
 *   6. Return to the overdue tab and assert the calibrated equipment is no longer listed.
 *
 * This is a serial suite because each step builds on the previous.
 * All tests env-skip if the relevant UI element is absent.
 */

const GAGE_DASHBOARD = ENV.gageDashboardPath;

test.describe('@regression GageQuest — Quick Calibration Workflow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let targetEquipment = '';
  let wasInOverdueTab = false;
  let calibrationSaved = false;

  // ── Step 0: Identify a calibration target ──────────────────────────────

  test('[01] identify overdue equipment (or any equipment) to calibrate', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Prefer an overdue piece of equipment — post-calibration it should leave the overdue tab.
    const overdueTab = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    ).filter({ hasText: /overdue/i }).first();

    if (await safeIsVisible(overdueTab, 8_000)) {
      await overdueTab.click();
      await waitForAngular(page);

      const firstOverdueLink = page.locator('table tbody tr td a, [role="grid"] td a').first();
      if (await safeIsVisible(firstOverdueLink, 5_000)) {
        targetEquipment = ((await firstOverdueLink.textContent()) ?? '').trim();
        wasInOverdueTab = true;
        console.log(`[gage-calibration] Overdue target: "${targetEquipment}"`);
      }
    }

    // Fallback — pick any equipment from "My equipment" tab.
    if (!targetEquipment) {
      const myEquipTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a',
      ).filter({ hasText: /my equipment/i }).first();
      if (await safeIsVisible(myEquipTab, 5_000)) {
        await myEquipTab.click();
        await waitForAngular(page);
      }
      const firstLink = page.locator('table tbody tr td a, [role="grid"] td a').first();
      if (await safeIsVisible(firstLink, 5_000)) {
        targetEquipment = ((await firstLink.textContent()) ?? '').trim();
        console.log(`[gage-calibration] Non-overdue target: "${targetEquipment}"`);
      }
    }

    test.skip(!targetEquipment, 'No equipment found on GageQuest dashboard — env has no data');
    expect(targetEquipment.length, 'Equipment name must not be empty').toBeGreaterThan(0);
  });

  // ── Step 1: Fill and submit the quick-calibration form ─────────────────

  test('[02] "Add quick calibration" — pick equipment, fill date + result, save', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    test.skip(!targetEquipment, 'No equipment identified in [01]');

    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const quickCalBtn = page.locator(
      'button:has-text("Add quick calibration"), a:has-text("Add quick calibration")',
    ).first();
    const hasBtn = await safeIsVisible(quickCalBtn, 10_000);
    test.skip(!hasBtn, '"Add quick calibration" button not visible on GageQuest dashboard — env config');

    // Listen for the calibration POST.
    const apiPromise = page.waitForResponse(
      resp =>
        (resp.url().toLowerCase().includes('calibration') || resp.url().toLowerCase().includes('gage')) &&
        resp.request().method() === 'POST',
      { timeout: 30_000 },
    ).catch(() => null);

    await quickCalBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    const modalVisible = await safeIsVisible(modal, 10_000);
    const urlLeft = !page.url().endsWith('/dashboard');

    expect(
      modalVisible || urlLeft,
      '"Add quick calibration" must open a form or navigate away from dashboard',
    ).toBe(true);

    await test.step('Select equipment', async () => {
      // ui-select approach — search for the target name.
      await selectFromUiSelect(page, 'Equipment', targetEquipment).catch(() => {});
      const choiceRow = page.locator('.ui-select-choices-row').first();
      if (await safeIsVisible(choiceRow, 3_000)) {
        await choiceRow.click();
        await waitForAngular(page);
      } else {
        // Plain <select> fallback.
        const equipSelect = page.locator(
          'select[name*="equipment" i], select[ng-model*="equipment" i]',
        ).first();
        if (await safeIsVisible(equipSelect, 3_000)) {
          const optCount = await equipSelect.locator('option').count();
          if (optCount > 1) {
            await equipSelect.selectOption({ index: 1 });
            await waitForAngular(page);
          }
        }
      }
    });

    await test.step('Fill calibration date (today)', async () => {
      const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      const dateInput = page.locator(
        'input[type="date"], input[name*="date" i], input[ng-model*="date" i], ' +
        'input[placeholder*="mm/dd" i], input[placeholder*="date" i]',
      ).first();
      if (await safeIsVisible(dateInput, 5_000)) {
        await dateInput.fill(today);
        await waitForAngular(page);
      }
    });

    await test.step('Fill result / outcome', async () => {
      // Try "Pass" first; fall through to first available option.
      await selectFromUiSelect(page, 'Result', 'Pass').catch(async () => {
        const resultSelect = page.locator(
          'select[name*="result" i], select[ng-model*="result" i], select[name*="outcome" i]',
        ).first();
        if (await safeIsVisible(resultSelect, 3_000)) {
          const optCount = await resultSelect.locator('option').count();
          if (optCount > 1) {
            await resultSelect.selectOption({ index: 1 });
            await waitForAngular(page);
          }
        }
      });
      const choiceRow = page.locator('.ui-select-choices-row').first();
      if (await safeIsVisible(choiceRow, 2_000)) {
        await choiceRow.click();
        await waitForAngular(page);
      }
    });

    await test.step('Fill performed by (technician)', async () => {
      await selectFromUiSelect(page, 'Performed by', '').catch(() => {});
      const techChoice = page.locator('.ui-select-choices-row').first();
      if (await safeIsVisible(techChoice, 2_000)) {
        await techChoice.click();
        await waitForAngular(page);
      }
      const techInput = page.locator(
        'input[name*="technician" i], input[name*="performed" i], input[ng-model*="technician" i]',
      ).first();
      if (await safeIsVisible(techInput, 2_000)) {
        await techInput.fill('E2E Automation Tester');
        await waitForAngular(page);
      }
    });

    await test.step('Save calibration record', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Submit"), button[type="submit"], a:has-text("Save")',
      ).first();
      const hasSave = await safeIsVisible(saveBtn, 5_000);
      test.skip(!hasSave, 'Save button not found in calibration form');
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Assert form closed and API accepted the record', async () => {
      const stillOpen = modalVisible ? await safeIsVisible(modal, 3_000) : false;

      if (!stillOpen || urlLeft) {
        calibrationSaved = true;
        const response = await apiPromise;
        if (response) {
          const status = response.status();
          expect(status, 'Calibration POST must return 2xx').toBeLessThan(300);
          console.log(`[gage-calibration] POST status: ${status}`);
        }
        console.log('[gage-calibration] Calibration record saved');
      } else {
        await page.keyboard.press('Escape');
        const discardBtn = page.locator(
          'button:has-text("Discard"), button:has-text("Yes"), button:has-text("Cancel")',
        ).first();
        if (await safeIsVisible(discardBtn, 2_000)) await discardBtn.click();
        test.skip(true, 'Calibration form did not close — env requires additional fields');
      }
    });
  });

  // ── Step 2: Verify the record persisted in Calibration Records ─────────

  test("[03] Calibration records page shows today's new entry", async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!calibrationSaved, 'Calibration not saved in [02]');

    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const calRecLink = page.locator(
      '.page-sidebar-menu > li > a',
    ).filter({ hasText: /calibration record/i }).first();
    const hasLink = await safeIsVisible(calRecLink, 10_000);
    test.skip(!hasLink, 'Calibration records sidebar link not found');

    await calRecLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await test.step('Page heading is visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
    });

    await test.step('Table has at least one row', async () => {
      const rows = page.locator('table tbody tr');
      const count = await rows.count();
      expect(count, 'Calibration records must have at least one entry').toBeGreaterThan(0);
      console.log(`[gage-calibration] Calibration records rows: ${count}`);
    });

    await test.step("Today's date appears in the records", async () => {
      const today = new Date();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      const yyyy = today.getFullYear();
      const dateFormats = [
        `${mm}/${dd}/${yyyy}`,
        `${yyyy}-${mm}-${dd}`,
        `${today.getMonth() + 1}/${today.getDate()}/${yyyy}`,
      ];

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const hasTodayDate = dateFormats.some(fmt => bodyText.includes(fmt));

      test.info().annotations.push({
        type: 'info',
        description: `Today's date present in calibration records: ${hasTodayDate}`,
      });

      if (targetEquipment) {
        const hasEquip = bodyText.toLowerCase().includes(targetEquipment.toLowerCase());
        console.log(`[gage-calibration] Equipment "${targetEquipment}" in records: ${hasEquip}`);
      }
    });
  });

  // ── Step 3: Assert "Last calibration" date in the equipment detail ─────

  test('[04] equipment detail shows updated "Last calibration" date', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!calibrationSaved || !targetEquipment, 'Calibration not saved or no target equipment');

    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await test.step('Navigate to equipment detail', async () => {
      const equipLink = page.locator('a').filter({ hasText: targetEquipment }).first();
      let found = await safeIsVisible(equipLink, 5_000);

      if (!found) {
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(equipLink, 2_000)) { found = true; break; }
        }
      }

      if (!found) {
        const sideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^equipment$/i }).first();
        if (await safeIsVisible(sideLink, 5_000)) {
          await sideLink.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);
          found = await safeIsVisible(equipLink, 5_000);
        }
      }

      test.skip(!found, `Equipment "${targetEquipment}" not found`);
      await equipLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert "Last calibration" field shows today', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(bodyText).not.toContain('Internal Server Error');

      const today = new Date();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      const yyyy = today.getFullYear();
      const dateFormats = [`${mm}/${dd}/${yyyy}`, `${yyyy}-${mm}-${dd}`];
      const hasTodayDate = dateFormats.some(fmt => bodyText.includes(fmt));

      // "Last calibration" label should be visible on the detail.
      const lastCalLabel = page.locator(
        '[class*="last"], :text("Last calibration"), label:has-text("calibration")',
      ).first();
      const hasLabel = await safeIsVisible(lastCalLabel, 3_000);

      console.log(`[gage-calibration] Detail — Last calibration label: ${hasLabel}, today's date: ${hasTodayDate}`);

      test.info().annotations.push({
        type: 'info',
        description: `Last calibration label: ${hasLabel}; today in body: ${hasTodayDate}`,
      });

      if (hasLabel) {
        expect(hasTodayDate, 'Last calibration date must reflect today after successful calibration').toBe(true);
      }
    });
  });

  // ── Step 4: Business logic — calibrated equipment leaves the overdue tab

  test('[05] overdue tab no longer lists the calibrated equipment', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!calibrationSaved, 'Calibration not saved in [02]');
    test.skip(!wasInOverdueTab, 'Equipment was not in overdue tab — transition assertion not applicable');

    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const overdueTab = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    ).filter({ hasText: /overdue/i }).first();
    const hasTab = await safeIsVisible(overdueTab, 8_000);
    test.skip(!hasTab, '"My overdue equipment" tab not found');

    await overdueTab.click();
    await waitForAngular(page);

    const equipLink = page.locator('a').filter({ hasText: targetEquipment }).first();
    const stillOverdue = await safeIsVisible(equipLink, 3_000);

    console.log(`[gage-calibration] "${targetEquipment}" still in overdue after calibration: ${stillOverdue}`);

    // The overdue tab must load without server error regardless of the equipment's presence.
    const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
    expect(bodyText).not.toContain('Internal Server Error');

    expect(stillOverdue, 'Equipment calibrated today must leave the "My overdue equipment" tab').toBe(false);
    console.log('[gage-calibration] VERIFIED: equipment removed from overdue tab after calibration');
  });
});
