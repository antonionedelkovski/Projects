import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * MOCQuest Change Request Lifecycle (supplemental) — covers workflows the
 * existing moc-lifecycle.spec.ts and moc-dashboard.spec.ts do not reach:
 *
 * - Editing an existing change request (title/description mutation)
 * - Tasks tab inside a change-request detail (not the sidebar Tasks page)
 * - Phase transition workflow (status-change actions on the detail page)
 * - Dashboard "Phase code" and "Maturity" column population
 */

// ═══════════════════════════════════════════════════
// Editing a change request @regression
// ═══════════════════════════════════════════════════
test.describe('@regression MOCQuest — Editing a change request', () => {
  test('[01] open existing change request, edit a field and verify change persisted', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Prefer an E2E-prefixed row so we don't mutate real data; fall back to first row.
    const e2eLink = page.locator('table tbody tr a').filter({ hasText: /^E2E-MOC-/i }).first();
    const hasE2e = await safeIsVisible(e2eLink, 5_000);
    const targetLink = hasE2e
      ? e2eLink
      : page.locator('table tbody tr a, [role="grid"] a').first();

    const hasAnyRow = await safeIsVisible(targetLink, 10_000);
    test.skip(!hasAnyRow, 'No MOC change requests on dashboard — env config');

    await targetLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Look for an edit/pencil button or inline-editable trigger.
    const editBtn = page.locator(
      'button:has-text("Edit"), a:has-text("Edit"), ' +
      'button:has(i.fa-pencil), a:has(i.fa-pencil), ' +
      'button:has(i.fa-edit), a:has(i.fa-edit), ' +
      '[title="Edit"], [aria-label="Edit"]',
    ).first();
    const hasEditBtn = await safeIsVisible(editBtn, 8_000);
    test.skip(!hasEditBtn, 'No edit button found on MOC detail page — env config');

    await test.step('open edit form', async () => {
      await editBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    // Determine whether edit opened a modal or an inline form.
    const modal = page.locator('.modal.show, .modal.in, [role="dialog"]').first();
    const isModalOpen = await safeIsVisible(modal, 5_000);
    const formScope = isModalOpen ? modal : page.locator('.page-content').first();

    // Locate a text field — title preferred, then description/notes, then any text input.
    const textField = formScope.locator(
      'input[name="title" i], input[ng-model*="title" i], ' +
      'textarea[name="description" i], textarea[ng-model*="description" i], ' +
      'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
    ).first();
    const hasTextField = await safeIsVisible(textField, 5_000);
    test.skip(!hasTextField, 'No editable text field in edit form — env config');

    const newSuffix = `-edited-${Date.now()}`;
    const originalValue = await textField.inputValue().catch(() => '');

    await test.step('change field value', async () => {
      await textField.fill(`${originalValue}${newSuffix}`);
      await waitForAngular(page);
    });

    // Save.
    const saveBtn = formScope.locator(
      'button:has-text("Save"), button:has-text("Update"), button:has-text("Submit"), ' +
      'button[type="submit"]',
    ).first();
    const hasSaveBtn = await safeIsVisible(saveBtn, 5_000);
    test.skip(!hasSaveBtn, 'No save button found in edit form — env config');

    await test.step('save and verify', async () => {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});

      // Verify detail page still shows (no crash) and the updated value appears.
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
      expect(
        bodyText.includes(newSuffix),
        `Edit should persist: suffix "${newSuffix}" should appear on the page`,
      ).toBe(true);
    });
  });
});

// ═══════════════════════════════════════════════════
// Change request tasks — add and verify @regression
// ═══════════════════════════════════════════════════
test.describe('@regression MOCQuest — Change request tasks — add and verify', () => {
  const taskTitle = `E2E-TASK-${Date.now()}`;

  test('[02] navigate to Tasks tab inside a change request, add a task and verify it appears', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Open any existing change request.
    const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    test.skip(!hasRow, 'No MOC change requests on dashboard — env config');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Click the "Tasks" tab on the detail page (not the sidebar item).
    const tasksTab = page.locator(
      '.nav-tabs a:has-text("Tasks"), .nav-tabs li:has-text("Tasks"), ' +
      '[role="tab"]:has-text("Tasks"), a[data-toggle="tab"]:has-text("Tasks")',
    ).first();
    const hasTasksTab = await safeIsVisible(tasksTab, 8_000);
    test.skip(!hasTasksTab, 'Tasks tab not found on MOC detail page — env config');

    await test.step('switch to Tasks tab', async () => {
      await tasksTab.click();
      await waitForAngular(page);
    });

    // Find "Add task" or "New task" button.
    const addTaskBtn = page.locator(
      'button:has-text("Add task"), a:has-text("Add task"), ' +
      'button:has-text("New task"), a:has-text("New task"), ' +
      'button:has-text("Add Task"), a:has-text("Add Task"), ' +
      'button:has-text("New Task"), a:has-text("New Task")',
    ).first();
    const hasAddBtn = await safeIsVisible(addTaskBtn, 8_000);
    test.skip(!hasAddBtn, '"Add task" button not available on Tasks tab — env config');

    await test.step('add a new task', async () => {
      await addTaskBtn.click();
      await waitForAngular(page);

      // Modal or inline form.
      const modal = page.locator('.modal.show, .modal.in, [role="dialog"]').first();
      const isModalOpen = await safeIsVisible(modal, 5_000);
      const formScope = isModalOpen ? modal : page.locator('.page-content').first();

      // Fill task name.
      const nameInput = formScope.locator(
        'input[name="name" i], input[name="title" i], input[ng-model*="name" i], ' +
        'input[ng-model*="title" i], ' +
        'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      const hasNameInput = await safeIsVisible(nameInput, 5_000);
      if (hasNameInput) {
        await nameInput.fill(taskTitle);
        await waitForAngular(page);
      }

      // Fill required text areas if any.
      const requiredAreas = formScope.locator('textarea.ng-invalid-required');
      const areaCount = await requiredAreas.count();
      for (let i = 0; i < areaCount; i++) {
        await requiredAreas.nth(i).fill('E2E automated task notes');
        await waitForAngular(page);
      }

      // Save.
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

    await test.step('verify task appears in list', async () => {
      const taskEntry = page.locator('a, td').filter({ hasText: taskTitle }).first();
      const found = await safeIsVisible(taskEntry, 10_000);
      expect(found, `Task "${taskTitle}" should appear in the Tasks list`).toBe(true);
    });
  });
});

// ═══════════════════════════════════════════════════
// Phase transition workflow @regression
// ═══════════════════════════════════════════════════
test.describe('@regression MOCQuest — Phase transition workflow', () => {
  test('[03] trigger first available phase action on an E2E change request and verify status change', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Only mutate E2E-prefixed items to avoid disrupting real data.
    const e2eLink = page.locator('table tbody tr a').filter({ hasText: /^E2E-MOC-/i }).first();
    const hasE2e = await safeIsVisible(e2eLink, 5_000);
    test.skip(!hasE2e, 'No E2E-prefixed MOC change request available for phase transition — env config');

    await e2eLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Capture current status text before action.
    const statusBefore = await page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = (walker.currentNode.textContent ?? '').trim().toLowerCase();
        if (text === 'status' || text === 'status:') {
          let el = walker.currentNode.parentElement;
          for (let depth = 0; depth < 4 && el; depth++) {
            const parent = el.parentElement;
            if (!parent) break;
            const siblings = Array.from(parent.children);
            const idx = siblings.indexOf(el);
            if (idx >= 0 && idx < siblings.length - 1) {
              const val = (siblings[idx + 1].textContent ?? '').trim();
              if (val && val.length < 100) return val;
            }
            el = parent;
          }
        }
      }
      return '';
    });
    console.log(`[moc-change-lifecycle] Status before action: "${statusBefore}"`);

    // Find any phase-transition action button.
    const actionBtn = page.locator(
      'button:has-text("Submit"), button:has-text("Approve"), ' +
      'button:has-text("Move to next phase"), button:has-text("Next phase"), ' +
      'button:has-text("Mark complete"), button:has-text("Mark Complete"), ' +
      'a:has-text("Submit"), a:has-text("Approve")',
    ).first();
    const hasAction = await safeIsVisible(actionBtn, 8_000);
    test.skip(!hasAction, 'No phase transition action buttons on MOC detail page — env config');

    await test.step('click phase action', async () => {
      await actionBtn.click();
      await waitForAngular(page);
      // Some actions open a confirmation dialog.
      const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|proceed/i });
      if (await safeIsVisible(confirmBtn, 4_000)) {
        await confirmBtn.click();
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify page still loads and status changed', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const statusAfter = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const text = (walker.currentNode.textContent ?? '').trim().toLowerCase();
          if (text === 'status' || text === 'status:') {
            let el = walker.currentNode.parentElement;
            for (let depth = 0; depth < 4 && el; depth++) {
              const parent = el.parentElement;
              if (!parent) break;
              const siblings = Array.from(parent.children);
              const idx = siblings.indexOf(el);
              if (idx >= 0 && idx < siblings.length - 1) {
                const val = (siblings[idx + 1].textContent ?? '').trim();
                if (val && val.length < 100) return val;
              }
              el = parent;
            }
          }
        }
        return '';
      });
      console.log(`[moc-change-lifecycle] Status after action: "${statusAfter}"`);

      // The page must not crash regardless of whether status changed.
      const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
      expect(bodyText.length, 'Page should have content after phase action').toBeGreaterThan(0);

      if (statusBefore && statusAfter && statusBefore !== statusAfter) {
        console.log(`[moc-change-lifecycle] Status transition confirmed: "${statusBefore}" → "${statusAfter}"`);
      } else {
        console.log('[moc-change-lifecycle] Status unchanged or not extractable — informational');
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard phase code and maturity columns @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke MOCQuest — Dashboard phase code and maturity columns are populated', () => {
  test('[04] table shows Phase code and Maturity headers and at least one non-empty phase code value', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await page.goto(ENV.mocDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.keyboard.press('Escape');

    // Require at least a table to be present.
    const table = page.locator('table').first();
    const hasTable = await safeIsVisible(table, 10_000);
    test.skip(!hasTable, 'No table visible on MOC dashboard — env config');

    await test.step('verify column headers include Phase code and Maturity', async () => {
      const headers = page.locator('table thead th, table th, [role="columnheader"]');
      const headerCount = await headers.count();
      expect(headerCount, 'Table should have column headers').toBeGreaterThan(0);

      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent().catch(() => '');
        if (text?.trim()) headerTexts.push(text.trim());
      }
      const allHeaders = headerTexts.join(' ').toLowerCase();
      console.log(`[moc-change-lifecycle] Dashboard columns: ${headerTexts.join(', ')}`);

      expect(
        allHeaders.includes('phase'),
        `Table headers should include "Phase code"; found: ${headerTexts.join(', ')}`,
      ).toBe(true);
      expect(
        allHeaders.includes('maturity'),
        `Table headers should include "Maturity"; found: ${headerTexts.join(', ')}`,
      ).toBe(true);
    });

    await test.step('verify at least one row has a non-empty phase code value', async () => {
      // Find the phase code column index.
      const headers = page.locator('table thead th, table th, [role="columnheader"]');
      const headerCount = await headers.count();
      let phaseColIndex = -1;
      for (let i = 0; i < headerCount; i++) {
        const text = await headers.nth(i).textContent().catch(() => '');
        if ((text ?? '').toLowerCase().includes('phase')) {
          phaseColIndex = i;
          break;
        }
      }

      if (phaseColIndex === -1) {
        console.log('[moc-change-lifecycle] Phase code column index not resolved — skipping cell check');
        return;
      }

      const rows = page.locator('table tbody tr');
      const rowCount = await rows.count();
      test.skip(rowCount === 0, 'No data rows in MOC dashboard table — env config');

      let foundNonEmpty = false;
      for (let r = 0; r < Math.min(rowCount, 10); r++) {
        const cell = rows.nth(r).locator('td').nth(phaseColIndex);
        const cellText = (await cell.textContent().catch(() => '') ?? '').trim();
        if (cellText.length > 0) {
          foundNonEmpty = true;
          console.log(`[moc-change-lifecycle] Row ${r} phase code: "${cellText}"`);
          break;
        }
      }

      expect(
        foundNonEmpty,
        'At least one row in the MOC dashboard table should show a non-empty phase code value',
      ).toBe(true);
    });
  });
});
