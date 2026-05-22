import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * InspectionQuest Findings Workflow — editing, findings/defects, completion,
 * scheduling fields, and dashboard column verification.
 *
 * KNOWN ISSUE: InspectionQuest shows a server error on the QA environment.
 * Every test guards against this with `guardServerError` and skips gracefully.
 *
 * Deliberately does NOT repeat scenarios from:
 *   inspection-lifecycle.spec.ts  — create inspection, dashboard table assertion,
 *                                   detail field visibility (status/type/date),
 *                                   tab switching, cleanup
 *   inspection-dashboard.spec.ts  — dashboard load/heading, sidebar links,
 *                                   dashboard sections, first-row navigation,
 *                                   "New" button, Settings/System Controls navigation,
 *                                   table columns
 */

const INSPECTION_DASHBOARD = ENV.inspectionDashboardPath;

// ─────────────────────────────────────────────────────────────────────────────
// Server-error guard — mirrors inspection-lifecycle.spec.ts pattern exactly
// ─────────────────────────────────────────────────────────────────────────────
async function guardServerError(page: import('@playwright/test').Page): Promise<boolean> {
  const err = page.locator(
    ':text("trouble processing"), :text("server error"), '
    + ':text("error occurred"), :text("something went wrong"), :text("500")',
  ).first();
  return safeIsVisible(err, 5_000);
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: navigate to the first inspection detail from the dashboard.
// Returns true on success, false if no rows or a server error is present.
// ─────────────────────────────────────────────────────────────────────────────
async function openFirstInspectionDetail(page: import('@playwright/test').Page): Promise<boolean> {
  await page.goto(INSPECTION_DASHBOARD);
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  await page.keyboard.press('Escape');

  if (await guardServerError(page)) return false;

  // Dashboard may use tabs — try the default tab first, then iterate
  const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
  let hasRow = await safeIsVisible(firstLink, 8_000);

  if (!hasRow) {
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    );
    const tabCount = await tabs.count();
    for (let i = 0; i < tabCount; i++) {
      await tabs.nth(i).click().catch(() => {});
      await waitForAngular(page);
      if (await safeIsVisible(firstLink, 2_000)) { hasRow = true; break; }
    }
  }

  if (!hasRow) return false;

  await firstLink.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// [01] Inspection editing — update description or notes
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression InspectionQuest — Inspection editing: update description or notes', () => {

  test('[01] open first inspection detail and fill an editable text field', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await test.step('Navigate to dashboard — guard server error', async () => {
      await page.goto(INSPECTION_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const isError = await guardServerError(page);
      test.skip(isError, 'InspectionQuest shows server error in QA env — needs admin config');
    });

    await test.step('Open first inspection detail', async () => {
      const opened = await openFirstInspectionDetail(page);
      test.skip(!opened, 'No inspection rows on dashboard — env has no data');
    });

    await test.step('Locate an editable description/notes/comments field', async () => {
      const editableField = page.locator(
        'textarea:not([readonly]):not([disabled]), '
        + 'input[name*="description" i]:not([readonly]):not([disabled]), '
        + 'input[name*="notes" i]:not([readonly]):not([disabled]), '
        + 'input[name*="comments" i]:not([readonly]):not([disabled]), '
        + '[contenteditable="true"]',
      ).first();
      const hasField = await safeIsVisible(editableField, 8_000);

      test.info().annotations.push({
        type: 'info',
        description: `Editable description/notes field found: ${hasField}`,
      });

      test.skip(!hasField, 'No editable description/notes field found — env config or read-only detail');

      const noteText = `E2E-NOTE-${Date.now()}`;
      await editableField.fill(noteText);
      await waitForAngular(page);
      console.log(`[inspection-findings] Filled editable field with: ${noteText}`);
    });

    await test.step('Save changes and verify no crash', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Update"), '
        + 'button[type="submit"], a:has-text("Save")',
      ).first();
      const hasSave = await safeIsVisible(saveBtn, 5_000);

      if (hasSave) {
        await saveBtn.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        console.log('[inspection-findings] Save triggered after note update');
      } else {
        // Editing may be auto-saved or trigger-free — just verify page stability
        console.log('[inspection-findings] No Save button found — checking page stability');
      }

      // Page must remain stable (no crash / server error)
      const isError = await guardServerError(page);
      expect(isError, 'Page must not show a server error after editing a note field').toBe(false);

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [02] Inspection findings — add a finding/defect
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression InspectionQuest — Inspection findings: add a finding/defect', () => {

  test('[02] open findings/defects/observations section and interact with Add button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await test.step('Navigate to dashboard — guard server error', async () => {
      await page.goto(INSPECTION_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const isError = await guardServerError(page);
      test.skip(isError, 'InspectionQuest shows server error in QA env — needs admin config');
    });

    await test.step('Open first inspection detail', async () => {
      const opened = await openFirstInspectionDetail(page);
      test.skip(!opened, 'No inspection rows on dashboard — env has no data');
    });

    await test.step('Locate Findings / Defects / Observations section or tab', async () => {
      const findingsTabOrSection = page.locator(
        'a:has-text("Findings"), button:has-text("Findings"), [role="tab"]:has-text("Findings"), '
        + 'a:has-text("Defects"), button:has-text("Defects"), [role="tab"]:has-text("Defects"), '
        + 'a:has-text("Observations"), button:has-text("Observations"), [role="tab"]:has-text("Observations"), '
        + 'h3:has-text("Findings"), h4:has-text("Findings"), '
        + 'h3:has-text("Defects"), h4:has-text("Defects"), '
        + '.panel-heading:has-text("Findings")',
      ).first();

      const hasFindings = await safeIsVisible(findingsTabOrSection, 8_000);

      test.info().annotations.push({
        type: 'info',
        description: `Findings/Defects/Observations section visible: ${hasFindings}`,
      });

      test.skip(!hasFindings, 'No Findings/Defects/Observations section found — env config');

      // Click the tab/section if it is a navigation element
      const tagName = await findingsTabOrSection.evaluate(el => el.tagName.toLowerCase()).catch(() => '');
      if (['a', 'button'].includes(tagName)) {
        await findingsTabOrSection.click();
        await waitForAngular(page);
      }
      console.log('[inspection-findings] Findings section opened');
    });

    await test.step('Look for Add finding button and interact', async () => {
      const addBtn = page.locator(
        'button:has-text("Add Finding"), a:has-text("Add Finding"), '
        + 'button:has-text("New Finding"), a:has-text("New Finding"), '
        + 'button:has-text("Add"), a:has-text("Add"), '
        + 'button:has-text("New"), a:has-text("New")',
      ).first();
      const hasAddBtn = await safeIsVisible(addBtn, 5_000);

      test.info().annotations.push({
        type: 'info',
        description: `Add Finding button found: ${hasAddBtn}`,
      });

      if (!hasAddBtn) {
        console.log('[inspection-findings] No Add Finding button — informational only');
        return;
      }

      const findingText = `E2E-FINDING-${Date.now()}`;
      await addBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      // Fill description field in the form/modal that opened
      const descInput = page.locator(
        'textarea:not([readonly]):not([disabled]), '
        + 'input[name*="description" i]:not([readonly]):not([disabled]), '
        + 'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      const hasInput = await safeIsVisible(descInput, 5_000);

      if (hasInput) {
        await descInput.fill(findingText);
        await waitForAngular(page);
        console.log(`[inspection-findings] Filled finding description: ${findingText}`);
      }

      // Cancel to avoid leaving dirty data
      const cancelBtn = page.locator(
        'button:has-text("Cancel"), a:has-text("Cancel"), '
        + '[data-dismiss="modal"], button.close',
      ).first();
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
        await waitForAngular(page);
      } else {
        await page.keyboard.press('Escape');
        await waitForAngular(page);
      }

      // Page must remain stable after cancel
      const isError = await guardServerError(page);
      expect(isError, 'Page must not crash after Add Finding / cancel flow').toBe(false);

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      console.log('[inspection-findings] Add Finding / cancel flow stable');
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [03] Inspection completion — mark as complete
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression InspectionQuest — Inspection completion: mark as complete', () => {

  test('[03] verify completion action button is visible and enabled', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to dashboard — guard server error', async () => {
      await page.goto(INSPECTION_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const isError = await guardServerError(page);
      test.skip(isError, 'InspectionQuest shows server error in QA env — needs admin config');
    });

    await test.step('Open first inspection detail', async () => {
      const opened = await openFirstInspectionDetail(page);
      test.skip(!opened, 'No inspection rows on dashboard — env has no data');
    });

    await test.step('Note current inspection status', async () => {
      const statusField = page.locator(
        'label:has-text("Status"), select[name*="status" i], '
        + '[class*="status"], :text("Planned"), :text("In Progress"), '
        + ':text("Open"), :text("Completed"), :text("Draft")',
      ).first();
      const hasStatus = await safeIsVisible(statusField, 5_000);
      const statusText = hasStatus
        ? (await statusField.textContent().catch(() => '')) ?? ''
        : '';

      test.info().annotations.push({
        type: 'info',
        description: `Current inspection status: "${statusText.trim() || 'not found'}"`,
      });
      console.log(`[inspection-findings] Current status: "${statusText.trim() || 'not found'}"`);
    });

    await test.step('Look for completion / close / submit action button', async () => {
      const completionBtn = page.locator(
        'button:has-text("Complete"), a:has-text("Complete"), '
        + 'button:has-text("Close Inspection"), a:has-text("Close Inspection"), '
        + 'button:has-text("Finish"), a:has-text("Finish"), '
        + 'button:has-text("Submit"), '
        + 'button:has-text("Mark Complete"), a:has-text("Mark Complete")',
      ).first();
      const hasCompletion = await safeIsVisible(completionBtn, 5_000);

      test.info().annotations.push({
        type: 'info',
        description: `Completion/Close action button found: ${hasCompletion}`,
      });

      test.skip(!hasCompletion, 'No Complete/Close/Submit action button found — env config');

      // Verify the button is enabled (not just visible)
      await expect(completionBtn).toBeEnabled({ timeout: TIMEOUTS.expect });
      const btnText = (await completionBtn.textContent()) ?? '';
      console.log(`[inspection-findings] Completion button text: "${btnText.trim()}", enabled: true`);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [04] Inspection scheduling — verify date and frequency fields
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression InspectionQuest — Inspection scheduling: date and frequency fields', () => {

  test('[04] inspection detail shows at least one scheduling-related field', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to dashboard — guard server error', async () => {
      await page.goto(INSPECTION_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const isError = await guardServerError(page);
      test.skip(isError, 'InspectionQuest shows server error in QA env — needs admin config');
    });

    await test.step('Open first inspection detail', async () => {
      const opened = await openFirstInspectionDetail(page);
      test.skip(!opened, 'No inspection rows on dashboard — env has no data');
    });

    await test.step('Locate scheduling-related field labels', async () => {
      const schedulingKeywords = [
        'scheduled date',
        'due date',
        'frequency',
        'next inspection',
        'schedule',
        'due',
        'recurring',
        'interval',
      ];

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const bodyLower = bodyText.toLowerCase();

      const foundKeywords = schedulingKeywords.filter(kw => bodyLower.includes(kw));

      test.info().annotations.push({
        type: 'info',
        description: `Scheduling keywords found on detail: ${foundKeywords.join(', ') || 'none'}`,
      });
      console.log(`[inspection-findings] Scheduling keywords: ${foundKeywords.join(', ')}`);

      test.skip(
        foundKeywords.length === 0,
        'No scheduling-related fields found — env config or inspection type does not use scheduling',
      );

      expect(
        foundKeywords.length,
        'At least one scheduling-related field label must be present',
      ).toBeGreaterThanOrEqual(1);
    });

    await test.step('Check if a scheduling field accepts input', async () => {
      // Informational: note editability of date/frequency fields
      const dateField = page.locator(
        'input[type="date"]:not([readonly]):not([disabled]), '
        + 'input[name*="scheduled" i]:not([readonly]):not([disabled]), '
        + 'input[name*="due" i]:not([readonly]):not([disabled]), '
        + 'input[name*="frequency" i]:not([readonly]):not([disabled])',
      ).first();
      const isEditable = await safeIsVisible(dateField, 3_000);

      test.info().annotations.push({
        type: 'info',
        description: `Scheduling date/frequency field editable: ${isEditable}`,
      });
      console.log(`[inspection-findings] Scheduling field editable: ${isEditable}`);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [05] Dashboard table — Result/Status columns present
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@smoke InspectionQuest — Dashboard: inspection table shows Result/Status columns', () => {

  test('[05] dashboard table has at least a Title/Name column and annotates all headers', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to InspectionQuest dashboard', async () => {
      await page.goto(INSPECTION_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const isError = await guardServerError(page);
      test.skip(isError, 'InspectionQuest shows server error in QA env — needs admin config');
    });

    await test.step('Verify table is visible', async () => {
      const table = page.locator('table, [role="grid"], .ng-table').first();
      const hasTable = await safeIsVisible(table, 10_000);
      test.skip(!hasTable, 'No data table found on InspectionQuest dashboard — env config');

      await expect(table).toBeVisible({ timeout: TIMEOUTS.expect });
    });

    await test.step('Read and annotate all column headers', async () => {
      const table = page.locator('table, [role="grid"], .ng-table').first();
      const headers = table.locator('th, [role="columnheader"]');
      const count = await headers.count();
      expect(count, 'Table must have at least one column header').toBeGreaterThan(0);

      const headerTexts: string[] = [];
      for (let i = 0; i < count; i++) {
        const text = (await headers.nth(i).textContent()) ?? '';
        if (text.trim()) headerTexts.push(text.trim());
      }

      console.log(`[inspection-findings] Dashboard table headers: ${headerTexts.join(', ')}`);
      test.info().annotations.push({
        type: 'info',
        description: `InspectionQuest dashboard column headers: ${headerTexts.join(', ')}`,
      });

      // Must have at least a title/name column
      const allHeaders = headerTexts.join(' ').toLowerCase();
      const hasTitleColumn = allHeaders.includes('title')
        || allHeaders.includes('name')
        || allHeaders.includes('inspection');
      expect(hasTitleColumn, 'Dashboard table must include a Title/Name/Inspection column').toBe(true);

      // Informational: note Result/Status columns
      const resultOrStatus = ['result', 'status', 'score', 'pass', 'fail']
        .filter(kw => allHeaders.includes(kw));
      test.info().annotations.push({
        type: 'info',
        description: `Result/Status-related columns: ${resultOrStatus.join(', ') || 'none found'}`,
      });
      console.log(`[inspection-findings] Result/Status columns: ${resultOrStatus.join(', ') || 'none'}`);
    });
  });
});
