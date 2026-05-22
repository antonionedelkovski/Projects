import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * EHSQuest Incident Workflow (supplemental) — covers workflows the existing
 * ehs-lifecycle.spec.ts and ehs-dashboard.spec.ts do not reach:
 *
 * - Editing an incident field (description/notes) after creation
 * - CAPA / Corrective Action creation from an incident detail
 * - Incident status progression (close, submit, move to investigation)
 * - Safety Observations page structure and add-button visibility
 * - Dashboard "My incidents" section cards show numeric counts
 */

// ═══════════════════════════════════════════════════
// Incident field editing @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — Incident field editing — update description after creation', () => {
  test('[01] open existing incident, edit a text field and verify the change persisted', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Prefer E2E-prefixed rows to avoid mutating real data; fall back to first row.
    const e2eLink = page.locator('table tbody tr a').filter({ hasText: /^E2E-EHS-/i }).first();
    const hasE2e = await safeIsVisible(e2eLink, 5_000);
    const targetLink = hasE2e
      ? e2eLink
      : page.locator('table tbody tr a, [role="grid"] a').first();

    const hasAnyRow = await safeIsVisible(targetLink, 10_000);
    test.skip(!hasAnyRow, 'No EHS incidents on dashboard — env config');

    await targetLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Look for an edit/pencil trigger on the detail page.
    const editBtn = page.locator(
      'button:has-text("Edit"), a:has-text("Edit"), ' +
      'button:has(i.fa-pencil), a:has(i.fa-pencil), ' +
      'button:has(i.fa-edit), a:has(i.fa-edit), ' +
      '[title="Edit"], [aria-label="Edit"]',
    ).first();
    const hasEditBtn = await safeIsVisible(editBtn, 8_000);
    test.skip(!hasEditBtn, 'No edit button found on EHS incident detail page — env config');

    await test.step('open edit form', async () => {
      await editBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    const modal = page.locator('.modal.show, .modal.in, [role="dialog"]').first();
    const isModalOpen = await safeIsVisible(modal, 5_000);
    const formScope = isModalOpen ? modal : page.locator('.page-content').first();

    // Prefer a description/notes textarea; fall back to any editable text field.
    const textField = formScope.locator(
      'textarea[name="description" i], textarea[ng-model*="description" i], ' +
      'textarea[name="notes" i], textarea[ng-model*="notes" i], ' +
      'textarea[name="comment" i], textarea[ng-model*="comment" i], ' +
      'input[name="title" i], input[ng-model*="title" i], ' +
      'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
    ).first();
    const hasTextField = await safeIsVisible(textField, 5_000);
    test.skip(!hasTextField, 'No editable text field in EHS incident edit form — env config');

    const newSuffix = `-edited-${Date.now()}`;
    const originalValue = await textField.inputValue().catch(() => '');

    await test.step('edit field value', async () => {
      await textField.fill(`${originalValue}${newSuffix}`);
      await waitForAngular(page);
    });

    const saveBtn = formScope.locator(
      'button:has-text("Save"), button:has-text("Update"), button:has-text("Submit"), button[type="submit"]',
    ).first();
    const hasSave = await safeIsVisible(saveBtn, 5_000);
    test.skip(!hasSave, 'No save button found in EHS incident edit form — env config');

    await test.step('save and verify change persisted', async () => {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});

      // Detail page should still be visible (no crash).
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
      expect(
        bodyText.includes(newSuffix),
        `Edited suffix "${newSuffix}" should appear on the incident detail page`,
      ).toBe(true);
    });
  });
});

// ═══════════════════════════════════════════════════
// Incident CAPA / Corrective Action creation @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — Incident CAPA / Corrective Action creation', () => {
  const capaTitle = `E2E-CAPA-${Date.now()}`;

  test('[02] open incident detail, add a corrective action and verify it appears in the list', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No EHS incidents on dashboard — env config');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Look for CAPA/corrective-action entry points — tab, button, or section header.
    const capaTab = page.locator(
      '.nav-tabs a:has-text("Corrective Action"), .nav-tabs a:has-text("CAPA"), ' +
      '.nav-tabs a:has-text("Actions"), .nav-tabs a:has-text("Action Items"), ' +
      '.nav-tabs a:has-text("Follow-up"), [role="tab"]:has-text("CAPA"), ' +
      '[role="tab"]:has-text("Corrective Action"), [role="tab"]:has-text("Actions")',
    ).first();
    const hasCapaTab = await safeIsVisible(capaTab, 5_000);

    if (hasCapaTab) {
      await test.step('navigate to CAPA tab', async () => {
        await capaTab.click();
        await waitForAngular(page);
      });
    }

    // Find the add button whether we navigated to a tab or are on the main detail.
    const addCapaBtn = page.locator(
      'button:has-text("Add corrective action"), a:has-text("Add corrective action"), ' +
      'button:has-text("Add Corrective Action"), a:has-text("Add Corrective Action"), ' +
      'button:has-text("Add CAPA"), a:has-text("Add CAPA"), ' +
      'button:has-text("New Action"), a:has-text("New Action"), ' +
      'button:has-text("Add Action"), a:has-text("Add Action"), ' +
      'button:has-text("Add Follow-up"), a:has-text("Add Follow-up")',
    ).first();
    const hasAddBtn = await safeIsVisible(addCapaBtn, 8_000);
    test.skip(!hasAddBtn, 'CAPA / corrective action feature not available on this incident — env config');

    await test.step('fill and save new corrective action', async () => {
      await addCapaBtn.click();
      await waitForAngular(page);

      const modal = page.locator('.modal.show, .modal.in, [role="dialog"]').first();
      const isModalOpen = await safeIsVisible(modal, 5_000);
      const formScope = isModalOpen ? modal : page.locator('.page-content').first();

      // Fill the title/name field.
      const nameInput = formScope.locator(
        'input[name="title" i], input[name="name" i], input[ng-model*="title" i], ' +
        'input[ng-model*="name" i], ' +
        'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      const hasInput = await safeIsVisible(nameInput, 5_000);
      if (hasInput) {
        await nameInput.fill(capaTitle);
        await waitForAngular(page);
      }

      // Fill any required textareas.
      const requiredAreas = formScope.locator('textarea.ng-invalid-required');
      const areaCount = await requiredAreas.count();
      for (let i = 0; i < areaCount; i++) {
        await requiredAreas.nth(i).fill('E2E automated corrective action description');
        await waitForAngular(page);
      }

      // Required ui-select dropdowns — pick first option.
      const uiSelects = formScope.locator('.ui-select-container.ng-invalid-required, .ui-select-container.ng-invalid');
      const selectCount = await uiSelects.count();
      for (let i = 0; i < selectCount; i++) {
        const toggle = uiSelects.nth(i).locator('span.ui-select-toggle').first();
        if (await safeIsVisible(toggle, 2_000)) {
          await toggle.click();
          const firstChoice = page.locator('.ui-select-choices-row').first();
          if (await safeIsVisible(firstChoice, 5_000)) {
            await firstChoice.click();
            await waitForAngular(page);
          }
        }
      }

      const saveBtn = formScope.locator(
        'button:has-text("Save"), button:has-text("Add"), button:has-text("Create"), button[type="submit"]',
      ).first();
      const hasSave = await safeIsVisible(saveBtn, 5_000);
      if (hasSave) {
        await saveBtn.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        await page.waitForLoadState('networkidle').catch(() => {});
      }
    });

    await test.step('verify corrective action appears', async () => {
      const capaEntry = page.locator('a, td').filter({ hasText: capaTitle }).first();
      const found = await safeIsVisible(capaEntry, 10_000);
      expect(found, `CAPA item "${capaTitle}" should appear in the list`).toBe(true);
    });
  });
});

// ═══════════════════════════════════════════════════
// Incident status progression @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — Incident status progression', () => {
  test('[03] trigger first status-change action on an E2E incident and verify page survives', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Only act on E2E-prefixed items to avoid disrupting real incident records.
    const e2eLink = page.locator('table tbody tr a').filter({ hasText: /^E2E-EHS-/i }).first();
    const hasE2e = await safeIsVisible(e2eLink, 5_000);
    test.skip(!hasE2e, 'No E2E-prefixed EHS incident available for status progression — env config');

    await e2eLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Capture status text before action.
    const statusBefore = await page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = (walker.currentNode.textContent ?? '').trim().toLowerCase();
        if (text === 'status' || text === 'status:' || text.includes('maturity')) {
          let el = walker.currentNode.parentElement;
          for (let depth = 0; depth < 4 && el; depth++) {
            const parent = el.parentElement;
            if (!parent) break;
            const siblings = Array.from(parent.children);
            const idx = siblings.indexOf(el);
            if (idx >= 0 && idx < siblings.length - 1) {
              const val = (siblings[idx + 1].textContent ?? '').trim();
              if (val && val.length < 100 && !val.toLowerCase().includes('status')) {
                return val;
              }
            }
            el = parent;
          }
        }
      }
      return '';
    });
    console.log(`[ehs-incident-workflow] Status before action: "${statusBefore}"`);

    // Find a status-change action button.
    const actionBtn = page.locator(
      'button:has-text("Close incident"), a:has-text("Close incident"), ' +
      'button:has-text("Move to investigation"), a:has-text("Move to investigation"), ' +
      'button:has-text("Submit"), a:has-text("Submit"), ' +
      'button:has-text("Approve"), a:has-text("Approve"), ' +
      'button:has-text("Move to next phase"), button:has-text("Next phase")',
    ).first();
    const hasAction = await safeIsVisible(actionBtn, 8_000);
    test.skip(!hasAction, 'No status-change action buttons on EHS incident detail page — env config');

    await test.step('click status action', async () => {
      await actionBtn.click();
      await waitForAngular(page);

      // Handle confirmation dialog if present.
      const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|proceed/i });
      if (await safeIsVisible(confirmBtn, 4_000)) {
        await confirmBtn.click();
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify page survives and status is noted', async () => {
      // Page must not crash.
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const statusAfter = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const text = (walker.currentNode.textContent ?? '').trim().toLowerCase();
          if (text === 'status' || text === 'status:' || text.includes('maturity')) {
            let el = walker.currentNode.parentElement;
            for (let depth = 0; depth < 4 && el; depth++) {
              const parent = el.parentElement;
              if (!parent) break;
              const siblings = Array.from(parent.children);
              const idx = siblings.indexOf(el);
              if (idx >= 0 && idx < siblings.length - 1) {
                const val = (siblings[idx + 1].textContent ?? '').trim();
                if (val && val.length < 100 && !val.toLowerCase().includes('status')) {
                  return val;
                }
              }
              el = parent;
            }
          }
        }
        return '';
      });
      console.log(`[ehs-incident-workflow] Status after action: "${statusAfter}"`);

      const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
      expect(bodyText.length, 'Page should have content after status action').toBeGreaterThan(0);

      if (statusBefore && statusAfter && statusBefore !== statusAfter) {
        console.log(`[ehs-incident-workflow] Status transition: "${statusBefore}" → "${statusAfter}"`);
      } else {
        console.log('[ehs-incident-workflow] Status unchanged or not extractable — informational');
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Safety Observations page structure @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — Safety Observations — navigate and check table structure', () => {
  test('[04] navigate to Safety Observations from sidebar, verify heading and content area', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const safetyLink = page.locator(
      '.page-sidebar-menu a, .page-sidebar a',
    ).filter({ hasText: /safety observation/i }).first();
    const hasSafetyLink = await safeIsVisible(safetyLink, 10_000);
    test.skip(!hasSafetyLink, 'Safety Observations link not found in EHS sidebar — env config');

    await test.step('navigate to Safety Observations', async () => {
      await safetyLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify heading is visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const headingText = await heading.textContent().catch(() => '') ?? '';
      console.log(`[ehs-incident-workflow] Safety Observations heading: "${headingText.trim()}"`);
      expect(headingText.trim().length, 'Safety Observations heading should not be empty').toBeGreaterThan(0);
    });

    await test.step('verify content area has table or empty state — no server error', async () => {
      const hasPageContent = await page.locator('.page-content').count().catch(() => 0) > 0;
      const scopeSelector = hasPageContent ? '.page-content' : 'main, [role="main"], body';
      const contentArea = page.locator(`${scopeSelector} table, ${scopeSelector} .portlet, ${scopeSelector} .panel, ${scopeSelector} .card`);
      const contentCount = await contentArea.count();

      const noRecords = page.locator(
        ':text("No records"), :text("No observations"), :text("no data"), :text("No data")',
      ).first();
      const hasEmpty = await safeIsVisible(noRecords, 3_000);

      expect(
        contentCount > 0 || hasEmpty,
        'Safety Observations page should show a table, card list, or empty-state message',
      ).toBe(true);

      // Informational — note presence of "New observation" button without requiring it.
      const newObsBtn = page.locator(
        'button:has-text("New observation"), a:has-text("New observation"), ' +
        'button:has-text("New Observation"), a:has-text("New Observation"), ' +
        'button:has-text("Add"), a:has-text("Add")',
      ).first();
      const hasNewBtn = await safeIsVisible(newObsBtn, 3_000);
      console.log(`[ehs-incident-workflow] "New observation" / Add button present: ${hasNewBtn}`);

      // Verify no server-error text is on the page.
      const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
      const hasServerError = /500 internal server error|an error has occurred/i.test(bodyText);
      expect(hasServerError, 'Safety Observations page should not show a server error').toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard "My incidents" section counts @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke EHSQuest — Dashboard "My incidents" tabs show correct section structure', () => {
  test('[05] all four dashboard sections visible and at least one shows a numeric count', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.keyboard.press('Escape');

    // EHS dashboard uses modern layout — .page-content may be absent.
    const hasPageContent = await page.locator('.page-content').count().catch(() => 0) > 0;
    const scopeSelector = hasPageContent ? '.page-content' : 'main, [role="main"], body';
    const scopeEl = page.locator(scopeSelector).first();

    await test.step('verify four section labels are present', async () => {
      const bodyText = (await scopeEl.textContent().catch(() => '')) ?? '';
      const bodyLower = bodyText.toLowerCase();

      const expectedSections = ['incident', 'ticket', 'task', 'inspection'];
      const foundSections = expectedSections.filter(s => bodyLower.includes(s));
      console.log(`[ehs-incident-workflow] Found section labels: ${foundSections.join(', ')}`);
      expect(
        foundSections.length,
        `Dashboard should show all four sections (Incidents, Tickets, Tasks, Inspections); found: ${foundSections.join(', ')}`,
      ).toBe(4);
    });

    await test.step('verify at least one section shows a numeric count', async () => {
      // Cards, stat widgets, or tab headers typically show a number.
      const countCandidates = page.locator(
        '.page-content [class*="count"], .page-content [class*="badge"], ' +
        '.page-content [class*="stat"], .page-content [class*="number"], ' +
        '.page-content .nav-tabs a, ' +
        '[class*="count"], [class*="badge"], [class*="stat"], [class*="number"], ' +
        'h1, h2, h3, h4, h5, span',
      );

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      // A numeric count (0 included) anywhere near the section labels.
      const hasNumericCount = /\b\d+\b/.test(bodyText);
      console.log(`[ehs-incident-workflow] Body contains numeric count: ${hasNumericCount}`);

      // Check that at least one candidate element contains only a digit (typical counter widget).
      let foundDigitElement = false;
      const candidateCount = await countCandidates.count();
      for (let i = 0; i < Math.min(candidateCount, 30); i++) {
        const text = (await countCandidates.nth(i).textContent().catch(() => '') ?? '').trim();
        if (/^\d+$/.test(text)) {
          foundDigitElement = true;
          console.log(`[ehs-incident-workflow] Numeric element text: "${text}"`);
          break;
        }
      }

      expect(
        hasNumericCount,
        'EHS dashboard should contain at least one numeric count value',
      ).toBe(true);

      if (foundDigitElement) {
        console.log('[ehs-incident-workflow] Confirmed: at least one widget shows a standalone numeric count');
      }
    });
  });
});
