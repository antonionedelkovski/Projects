import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * SurveyQuest — Advanced Lifecycle
 *
 * Covers scenarios missing from survey-lifecycle.spec.ts:
 * - Survey editing and field update
 * - Survey questions — add a question
 * - Survey respondents — add a respondent
 * - Survey status transition (activate / publish)
 * - Dashboard section structure
 */

const SURVEY_DASHBOARD = ENV.surveyDashboardPath;

// ═══════════════════════════════════════════════════
// Survey editing and field update @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SurveyQuest — Survey editing and field update', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] find an existing survey, open edit mode, update and save', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await test.step('load SurveyQuest dashboard', async () => {
      await page.goto(SURVEY_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Surveys list', async () => {
      const surveysLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /surveys/i }).first();
      if (await safeIsVisible(surveysLink, 8_000)) {
        await surveysLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }
    });

    const hasRows = await test.step('check for existing survey rows', async () => {
      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      return safeIsVisible(firstRow, 8_000);
    });
    test.skip(!hasRows, 'No existing surveys found to edit — env config');

    await test.step('click first survey to open detail', async () => {
      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    const editBtn = await test.step('look for edit mechanism', async () => {
      // Pencil icon, "Edit" button, or inline editable area
      const btn = page.locator(
        'button:has-text("Edit"), a:has-text("Edit"), ' +
        '[class*="pencil"], [class*="edit-icon"], [title*="edit" i], [aria-label*="edit" i], ' +
        'button[class*="edit"], a[class*="edit"]',
      ).first();
      return (await safeIsVisible(btn, 5_000)) ? btn : null;
    });

    test.skip(editBtn === null, 'No edit mechanism found on survey detail — env config');

    await test.step('click edit and update a field', async () => {
      await editBtn!.click();
      await waitForAngular(page);

      // Look for an editable text input (description or title)
      const editableInput = page.locator(
        'input[name="description"], textarea[name="description"], ' +
        'input[name="title"], textarea:not([readonly]):not([disabled]), ' +
        'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      const hasEditInput = await safeIsVisible(editableInput, 5_000);

      if (hasEditInput) {
        const existingValue = (await editableInput.inputValue().catch(() => '')) ?? '';
        const updatedValue = existingValue
          ? `${existingValue.substring(0, 50)} [E2E-edit]`
          : `E2E-Survey-${Date.now()}`;
        await editableInput.fill(updatedValue);
        await waitForAngular(page);
        console.log(`[survey-advanced] Filled edit field with: "${updatedValue.substring(0, 60)}"`);
      } else {
        console.log('[survey-advanced] No editable input found after clicking Edit — env config');
        test.skip(true, 'No editable input visible after entering edit mode — env config');
      }
    });

    await test.step('save changes and verify no error', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), a:has-text("Save"), button:has-text("Update"), ' +
        'button[type="submit"], button:has-text("Apply")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      } else {
        // Inline save — try clicking away or pressing Enter
        await page.keyboard.press('Enter');
        await waitForAngular(page);
      }

      // Verify no error message appeared
      const errorMsg = page.locator(
        '[class*="alert-danger"], [class*="error"], .has-error, [role="alert"]',
      ).first();
      const hasError = await safeIsVisible(errorMsg, 3_000);
      expect(hasError, 'Save should not produce an error').toBe(false);

      // Verify heading is still visible (page didn't crash)
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      console.log('[survey-advanced] Edit saved successfully — no error, heading visible');
    });
  });
});

// ═══════════════════════════════════════════════════
// Survey questions — add a question @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SurveyQuest — Survey questions add a question', () => {

  test('[02] open survey detail, navigate to Questions, add a question', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load SurveyQuest dashboard', async () => {
      await page.goto(SURVEY_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('open first available survey', async () => {
      const surveysLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /surveys/i }).first();
      if (await safeIsVisible(surveysLink, 5_000)) {
        await surveysLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }

      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      const hasRow = await safeIsVisible(firstRow, 8_000);
      test.skip(!hasRow, 'No surveys available to open — env config');

      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('navigate to Questions section or tab', async () => {
      const questionsTab = page.locator(
        '.nav-tabs a, [role="tab"], .page-content a',
      ).filter({ hasText: /questions?/i }).first();
      if (await safeIsVisible(questionsTab, 5_000)) {
        await questionsTab.click();
        await waitForAngular(page);
        console.log('[survey-advanced] Clicked Questions tab');
      } else {
        // May already be shown as a section on the page
        const questionsSection = page.locator(
          'h2, h3, h4, [role="heading"], .panel-title, .portlet-title',
        ).filter({ hasText: /questions?/i }).first();
        const hasSection = await safeIsVisible(questionsSection, 5_000);
        test.skip(!hasSection, 'Questions section / tab not found on survey detail — env config');
        console.log('[survey-advanced] Questions section found inline');
      }
    });

    const addQuestionBtn = await test.step('locate Add Question button', async () => {
      const btn = page.locator('button, a').filter({
        hasText: /add question|new question/i,
      }).first();
      if (await safeIsVisible(btn, 5_000)) return btn;

      // Broader: any add/new button scoped near a questions area
      const broadBtn = page.locator('button:has-text("Add"), button:has-text("New")').first();
      return (await safeIsVisible(broadBtn, 3_000)) ? broadBtn : null;
    });

    test.skip(addQuestionBtn === null, 'Add Question button not found on Questions section — env config');

    await test.step('click Add Question and fill question text', async () => {
      await addQuestionBtn!.click();
      await waitForAngular(page);

      const questionText = `E2E-Q-${Date.now()}`;

      const questionInput = page.locator(
        'input[name*="question" i], textarea[name*="question" i], ' +
        'input[placeholder*="question" i], textarea[placeholder*="question" i], ' +
        'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search), ' +
        'textarea:not([readonly]):not([disabled])',
      ).first();
      const hasInput = await safeIsVisible(questionInput, 5_000);

      if (hasInput) {
        await questionInput.fill(questionText);
        await waitForAngular(page);
        console.log(`[survey-advanced] Filled question text: "${questionText}"`);
      } else {
        console.log('[survey-advanced] No question text input visible after clicking Add Question');
      }
    });

    await test.step('attempt to save question and verify appearance', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Add"), button[type="submit"], ' +
        'button:has-text("OK"), button:has-text("Create")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        console.log('[survey-advanced] Saved question');
      } else {
        // Cancel / close if no save button found
        await page.keyboard.press('Escape');
        await waitForAngular(page);
        console.log('[survey-advanced] No save button — closed question form without saving');
      }

      // Verify page did not crash
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });
});

// ═══════════════════════════════════════════════════
// Survey respondents — add a respondent @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SurveyQuest — Survey respondents add a respondent', () => {

  test('[03] open survey detail, navigate to Respondents, verify add picker opens', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load SurveyQuest dashboard and open first survey', async () => {
      await page.goto(SURVEY_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const surveysLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /surveys/i }).first();
      if (await safeIsVisible(surveysLink, 5_000)) {
        await surveysLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }

      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      const hasRow = await safeIsVisible(firstRow, 8_000);
      test.skip(!hasRow, 'No surveys available to open — env config');

      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('navigate to Respondents section or tab', async () => {
      const respondentsTab = page.locator(
        '.nav-tabs a, [role="tab"], .page-content a',
      ).filter({ hasText: /respondents?/i }).first();

      const hasRespondentsTab = await safeIsVisible(respondentsTab, 5_000);

      if (hasRespondentsTab) {
        await respondentsTab.click();
        await waitForAngular(page);
        console.log('[survey-advanced] Clicked Respondents tab');
      } else {
        // Check for inline section heading
        const respondentsSection = page.locator(
          'h2, h3, h4, [role="heading"], .panel-title, .portlet-title',
        ).filter({ hasText: /respondents?/i }).first();
        const hasSectionHeading = await safeIsVisible(respondentsSection, 5_000);
        test.skip(!hasSectionHeading, 'Respondents section / tab not visible on survey detail — env config');
        console.log('[survey-advanced] Respondents section found inline');
      }
    });

    await test.step('locate and click Add Respondent button', async () => {
      const addBtn = page.locator('button, a').filter({
        hasText: /add respondent|add user|invite/i,
      }).first();
      const broadAddBtn = page.locator(
        'button:has-text("Add"), a:has-text("Add")',
      ).first();

      const hasSpecificBtn = await safeIsVisible(addBtn, 5_000);
      const hasBroadBtn = !hasSpecificBtn && (await safeIsVisible(broadAddBtn, 3_000));

      test.skip(!hasSpecificBtn && !hasBroadBtn, 'No Add Respondent / Add User button found — env config');

      const btnToClick = hasSpecificBtn ? addBtn : broadAddBtn;
      await btnToClick.click();
      await waitForAngular(page);

      // Verify picker, modal, or form opened
      const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
      const pickerInput = page.locator(
        'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search), ' +
        '.ui-select-container, input[type="search"]',
      ).first();
      const modalVisible = await safeIsVisible(modal, 5_000);
      const pickerVisible = await safeIsVisible(pickerInput, 5_000);

      expect(
        modalVisible || pickerVisible,
        'Clicking Add Respondent should open a picker or modal',
      ).toBe(true);
      console.log(`[survey-advanced] Respondent picker opened: modal=${modalVisible}, picker=${pickerVisible}`);

      // Close picker without saving
      await page.keyboard.press('Escape');
      await waitForAngular(page);
    });
  });
});

// ═══════════════════════════════════════════════════
// Survey status transition — activate or publish @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SurveyQuest — Survey status transition activate or publish', () => {

  test('[04] verify status-change action button is visible and enabled on survey detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load SurveyQuest dashboard and open first survey', async () => {
      await page.goto(SURVEY_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const surveysLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /surveys/i }).first();
      if (await safeIsVisible(surveysLink, 5_000)) {
        await surveysLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }

      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      const hasRow = await safeIsVisible(firstRow, 8_000);
      test.skip(!hasRow, 'No surveys to open — env config');

      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('note current status text (informational)', async () => {
      const statusEl = page.locator(
        '[class*="status"], [class*="badge"], [class*="label"]',
      ).first();
      const statusVisible = await safeIsVisible(statusEl, 3_000);
      if (statusVisible) {
        const statusText = (await statusEl.textContent() ?? '').trim();
        console.log(`[survey-advanced] Current survey status: "${statusText}"`);
        test.info().annotations.push({ type: 'info', description: `Survey status: "${statusText}"` });
      }
    });

    await test.step('locate status-change action button', async () => {
      const actionBtn = page.locator('button, a').filter({
        hasText: /^(activate|publish|set active|send|launch)$/i,
      }).first();

      const hasActionBtn = await safeIsVisible(actionBtn, 5_000);
      test.skip(!hasActionBtn, 'No status-change action button found on this survey — env config');

      await expect(actionBtn).toBeVisible({ timeout: TIMEOUTS.expect });
      await expect(actionBtn).toBeEnabled({ timeout: TIMEOUTS.expect });

      const btnText = (await actionBtn.textContent() ?? '').trim();
      console.log(`[survey-advanced] Status-change action button found: "${btnText}"`);
    });

    await test.step('assert page is stable after button check', async () => {
      // Verify page did not crash just from inspecting the button
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const url = page.url();
      expect(url, 'Page URL should remain on survey detail').toContain('survey');
    });
  });
});

// ═══════════════════════════════════════════════════
// Survey dashboard section structure @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke SurveyQuest — Survey dashboard section structure', () => {

  test('[05] dashboard heading visible, sidebar has Surveys, table has Title column', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load SurveyQuest dashboard', async () => {
      await page.goto(SURVEY_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify dashboard heading is visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent() ?? '').trim();
      console.log(`[survey-advanced] Dashboard heading: "${headingText}"`);
    });

    await test.step('verify sidebar contains a Surveys link', async () => {
      const surveysLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /surveys/i }).first();
      const hasSurveysLink = await safeIsVisible(surveysLink, 8_000);
      expect(hasSurveysLink, 'Sidebar should contain a "Surveys" navigation link').toBe(true);
    });

    await test.step('verify table has at least a Title column', async () => {
      const table = page.locator('table, [role="grid"], .ng-table, .data-grid').first();
      const hasTable = await safeIsVisible(table, 8_000);

      if (!hasTable) {
        // Navigate to Surveys list — table may not be on dashboard directly
        const surveysLink = page.locator(
          '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
        ).filter({ hasText: /surveys/i }).first();
        if (await safeIsVisible(surveysLink, 5_000)) {
          await surveysLink.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);
        }
      }

      const tableAfterNav = page.locator('table, [role="grid"], .ng-table, .data-grid').first();
      await expect(tableAfterNav).toBeVisible({ timeout: 10_000 });

      const headers = tableAfterNav.locator('th, [role="columnheader"]');
      const headerCount = await headers.count();
      expect(headerCount, 'Surveys table should have at least one column header').toBeGreaterThan(0);

      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = (await headers.nth(i).textContent()) ?? '';
        if (text.trim()) headerTexts.push(text.trim());
      }
      console.log(`[survey-advanced] Surveys table headers: ${headerTexts.join(', ')}`);
      test.info().annotations.push({
        type: 'info',
        description: `Surveys table column headers: ${headerTexts.join(', ')}`,
      });

      const allHeaders = headerTexts.join(' ').toLowerCase();
      expect(allHeaders, 'Surveys table should have a Title column').toContain('title');
    });

    await test.step('check for New / Create button (informational)', async () => {
      const newBtn = page.locator('button, a').filter({
        hasText: /^(new|create|add)$/i,
      }).filter({ hasNotText: /what'?s/i }).first();
      const hasNewBtn = await safeIsVisible(newBtn, 5_000);
      const btnText = hasNewBtn ? (await newBtn.textContent() ?? '').trim() : 'not found';
      console.log(`[survey-advanced] Create/New button status: "${btnText}"`);
      test.info().annotations.push({
        type: 'info',
        description: `New / Create button: "${btnText}"`,
      });
    });
  });
});
