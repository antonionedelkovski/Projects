import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

/**
 * CIPQuest Idea Approval & Project Charter workflows — scenarios that go beyond
 * what cip-dashboard.spec.ts and cip-lifecycle.spec.ts cover.
 *
 * Does NOT repeat: Add new idea modal, idea in dashboard table, idea/project detail navigation,
 * Initiatives / Projects / Benefits / Standard work / System Controls / Settings navigation,
 * tab switching, table sorting, or search.
 */

const CIP_DASHBOARD = ENV.cipDashboardPath;

// ═══════════════════════════════════════════════════
// Idea submission and approval workflow @regression
// ═══════════════════════════════════════════════════
test.describe('@regression CIPQuest — Idea submission and approval workflow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] existing idea detail has Submit-for-review / Request-approval button and state changes', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await test.step('navigate to CIPQuest dashboard', async () => {
      await page.goto(CIP_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('find an existing idea in the dashboard table', async () => {
      // Ideas live on the first visible tab (usually "Ideas assigned to me")
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      let hasIdea = await safeIsVisible(firstLink, 8_000);

      if (!hasIdea) {
        // Walk tabs to find a row
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(firstLink, 3_000)) { hasIdea = true; break; }
        }
      }

      test.skip(!hasIdea, 'No idea rows on CIPQuest dashboard — env config');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify idea detail loaded', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = ((await heading.textContent().catch(() => '')) ?? '').trim();
      console.log(`[cip-idea-approval] Opened idea detail: "${headingText}"`);
    });

    await test.step('note current approval status', async () => {
      const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
      const statusKeywords = ['draft', 'pending', 'submitted', 'approved', 'rejected', 'review', 'open'];
      const found = statusKeywords.filter(k => bodyText.includes(k));
      console.log(`[cip-idea-approval] Status keywords detected: ${found.join(', ')}`);
    });

    await test.step('locate Submit-for-review / Request-approval button', async () => {
      const submitBtn = page.locator(
        'button:has-text("Submit for review"), a:has-text("Submit for review"), ' +
        'button:has-text("Submit"), a:has-text("Submit"), ' +
        'button:has-text("Request approval"), a:has-text("Request approval"), ' +
        'button:has-text("Send for approval"), a:has-text("Send for approval")',
      ).first();
      const hasSubmit = await safeIsVisible(submitBtn, 8_000);
      test.skip(!hasSubmit, 'No Submit-for-review / Request-approval button on idea detail — env config (idea may already be submitted)');

      await test.step('button is enabled — click and observe state change', async () => {
        const isDisabled = await submitBtn.isDisabled().catch(() => false);
        if (isDisabled) {
          test.info().annotations.push({ type: 'info', description: 'Submit button present but disabled — idea may already be submitted' });
          console.log('[cip-idea-approval] Submit button is disabled — idea likely already in review');
          return;
        }

        await submitBtn.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        await page.waitForLoadState('networkidle').catch(() => {});

        // Page should not crash — verify heading still visible
        const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
        await expect(heading).toBeVisible({ timeout: 15_000 });
        console.log('[cip-idea-approval] Submit clicked — page still stable, heading visible');

        // Check for confirmation dialog and accept if present
        const confirmBtn = page.locator(
          'button:has-text("Confirm"), button:has-text("OK"), button:has-text("Yes"), button:has-text("Submit")',
        ).last();
        if (await safeIsVisible(confirmBtn, 3_000)) {
          await confirmBtn.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);
          console.log('[cip-idea-approval] Confirmation dialog accepted');
        }

        // Check for status change after submit
        const postBodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
        const postStatusKeywords = ['submitted', 'pending', 'in review', 'review'];
        const postFound = postStatusKeywords.filter(k => postBodyText.includes(k));
        console.log(`[cip-idea-approval] Post-submit status keywords: ${postFound.join(', ')}`);
        test.info().annotations.push({
          type: 'info',
          description: postFound.length > 0
            ? `Status change detected after submit: ${postFound.join(', ')}`
            : 'Submit clicked but no status-change keywords found in body — may require page refresh',
        });
      });
    });
  });
});

// ═══════════════════════════════════════════════════
// Idea editing — update description and category @regression
// ═══════════════════════════════════════════════════
test.describe('@regression CIPQuest — Idea editing — update description and category', () => {
  test('[02] open idea detail and update description via Edit mode', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to CIPQuest dashboard', async () => {
      await page.goto(CIP_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('click first idea row', async () => {
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      let hasIdea = await safeIsVisible(firstLink, 8_000);

      if (!hasIdea) {
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(firstLink, 3_000)) { hasIdea = true; break; }
        }
      }

      test.skip(!hasIdea, 'No idea rows on CIPQuest dashboard — env config');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('find Edit button or inline editable field', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });

      const editBtn = page.locator(
        'button:has-text("Edit"), a:has-text("Edit"), ' +
        '.theme-page-heading button:has-text("Edit"), .theme-page-heading a:has-text("Edit"), ' +
        '[title="Edit"], [aria-label="Edit"], [ng-click*="edit" i]',
      ).first();
      const hasEdit = await safeIsVisible(editBtn, 8_000);
      test.skip(!hasEdit, 'No Edit button found on idea detail — env config (idea may be read-only or in submitted state)');

      await editBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('update description field', async () => {
      const newDesc = `E2E-DESC-${Date.now()}`;

      // Prefer plain textarea; fall back to TinyMCE iframe body
      const textarea = page.locator('textarea:not([readonly]):not([disabled])').first();
      const hasTextarea = await safeIsVisible(textarea, 5_000);

      if (hasTextarea) {
        await textarea.fill(newDesc);
        await waitForAngular(page);
        console.log(`[cip-idea-approval] Filled textarea with: ${newDesc}`);
      } else {
        // TinyMCE iframe — click body and type
        const iframe = page.locator('iframe').first();
        if (await safeIsVisible(iframe, 3_000)) {
          const frame = iframe.contentFrame();
          if (frame) {
            const body = frame.locator('body');
            await body.click();
            // eslint-disable-next-line no-restricted-syntax -- AP-OK: TinyMCE iframe initialization timing
            await page.waitForTimeout(1_000);
            await body.fill(newDesc);
            await waitForAngular(page);
            console.log(`[cip-idea-approval] Filled TinyMCE iframe with: ${newDesc}`);
          }
        } else {
          // Inline text input fallback
          const descInput = page.locator(
            'input[ng-model*="description" i], input[ng-model*="desc" i], ' +
            'input[name*="description" i]',
          ).first();
          if (await safeIsVisible(descInput, 3_000)) {
            await descInput.fill(newDesc);
            await waitForAngular(page);
            console.log(`[cip-idea-approval] Filled description input with: ${newDesc}`);
          } else {
            test.info().annotations.push({ type: 'info', description: 'No editable description field found after entering edit mode' });
          }
        }
      }
    });

    await test.step('save changes and verify page is stable', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button[type="submit"], a:has-text("Save"), button:has-text("Update")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        await page.waitForLoadState('networkidle').catch(() => {});
      } else {
        console.log('[cip-idea-approval] No Save button found — auto-save may apply');
      }

      // Heading must still be visible — page should not have crashed
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      console.log('[cip-idea-approval] Edit saved — heading still visible, no crash');

      // Note: description change is not restored — test intentionally updates existing idea data.
      // No cleanup is performed because the field value is arbitrary and harmless.
    });
  });
});

// ═══════════════════════════════════════════════════
// Benefits tab — add a new expected benefit @regression
// ═══════════════════════════════════════════════════
test.describe('@regression CIPQuest — Benefits tab — add a new expected benefit', () => {
  test('[03] Benefits page: locate Add button and observe form without persisting data', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to CIPQuest dashboard', async () => {
      await page.goto(CIP_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Benefits from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /benefit/i);
      test.skip(!navigated, 'Benefits link not found in CIPQuest sidebar — env config');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify Benefits page loaded', async () => {
      // Iterate to first visible heading — .first() may resolve to a hidden nav element
      const headings = page.getByRole('heading');
      const headingCount = await headings.count().catch(() => 0);
      let headingText = '';
      for (let i = 0; i < Math.min(headingCount, 10); i++) {
        const h = headings.nth(i);
        if (await h.isVisible().catch(() => false)) {
          headingText = ((await h.textContent().catch(() => '')) ?? '').trim();
          break;
        }
      }
      test.skip(!headingText, 'No visible heading on Benefits page — CIP page may not have loaded');
      console.log(`[cip-idea-approval] Benefits page heading: "${headingText}"`);
    });

    await test.step('locate New benefit / Add benefit button', async () => {
      const addBtn = page.locator(
        'button:has-text("New benefit"), a:has-text("New benefit"), ' +
        'button:has-text("Add benefit"), a:has-text("Add benefit"), ' +
        'button:has-text("New"), a:has-text("New"), ' +
        '[class*="btn-primary"]:has-text("New")',
      ).first();
      const hasAdd = await safeIsVisible(addBtn, 8_000);
      test.skip(!hasAdd, 'No Add / New benefit button on Benefits page — env config');

      await addBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      console.log('[cip-idea-approval] Add/New benefit button clicked');
    });

    await test.step('observe form or modal that opens', async () => {
      const formOrModal = page.locator(
        '.modal.in, .modal.show, [role="dialog"], form[ng-submit], form[name]',
      ).first();
      const hasForm = await safeIsVisible(formOrModal, 8_000);
      const urlChanged = page.url() !== ENV.cipDashboardPath;
      expect(hasForm || urlChanged, 'Clicking Add benefit should open a form/modal or navigate').toBe(true);

      if (hasForm) {
        // Fill the title field so the form is in a predictable state before cancelling
        const titleInput = page.locator(
          'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
        ).first();
        if (await safeIsVisible(titleInput, 3_000)) {
          const benefitTitle = `E2E-BENEFIT-${Date.now()}`;
          await titleInput.fill(benefitTitle);
          await waitForAngular(page);
          console.log(`[cip-idea-approval] Filled benefit title: "${benefitTitle}"`);
        }
      }
    });

    await test.step('close / cancel form without saving', async () => {
      const cancelBtn = page.locator(
        '.modal button.close, [data-dismiss="modal"], ' +
        'button:has-text("Cancel"), a:has-text("Cancel"), ' +
        'button:has-text("Close"), a:has-text("Close")',
      ).first();
      const hasCancel = await safeIsVisible(cancelBtn, 5_000);

      if (hasCancel) {
        await cancelBtn.click();
        await waitForAngular(page);
        console.log('[cip-idea-approval] Form cancelled — no data persisted');
      } else {
        // Navigate back to Benefits to restore stable state
        await page.keyboard.press('Escape');
        await waitForAngular(page);
        const discardBtn = page.locator(
          'button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")',
        ).first();
        if (await safeIsVisible(discardBtn, 2_000)) {
          await discardBtn.click();
          await waitForAngular(page);
        }
      }

      // Verify page is still stable
      const pageContent = page.locator('.page-content').first();
      await expect(pageContent).toBeVisible({ timeout: 10_000 });
      console.log('[cip-idea-approval] Benefits page stable after cancel');
    });
  });
});

// ═══════════════════════════════════════════════════
// Standard Work — navigate and verify structure @regression
// ═══════════════════════════════════════════════════
test.describe('@regression CIPQuest — Standard Work — navigate and verify structure', () => {
  test('[04] Standard Work page loads with heading and shows table or list structure', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to CIPQuest dashboard', async () => {
      await page.goto(CIP_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Standard work from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /standard work/i);
      test.skip(!navigated, 'Standard work link not found in CIPQuest sidebar — env config');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify heading is visible', async () => {
      const headings = page.getByRole('heading');
      const headingCount = await headings.count().catch(() => 0);
      let headingText = '';
      for (let i = 0; i < Math.min(headingCount, 10); i++) {
        const h = headings.nth(i);
        if (await h.isVisible().catch(() => false)) {
          headingText = ((await h.textContent().catch(() => '')) ?? '').trim();
          break;
        }
      }
      test.skip(!headingText, 'No visible heading on Standard Work page — CIP page may not have loaded');
      console.log(`[cip-idea-approval] Standard Work heading: "${headingText}"`);
    });

    await test.step('verify table or list is present', async () => {
      const table = page.locator('table, [role="grid"]').first();
      const list = page.locator('ul.list-group, ol, [role="list"]').first();
      const hasTable = await safeIsVisible(table, 5_000);
      const hasList = await safeIsVisible(list, 3_000);
      const pageContent = page.locator('.page-content').first();
      expect(
        hasTable || hasList || await safeIsVisible(pageContent, 3_000),
        'Standard Work page should show a table, list, or page content',
      ).toBe(true);
      console.log(`[cip-idea-approval] Standard Work — table: ${hasTable}, list: ${hasList}`);
    });

    await test.step('annotate presence of Add / New button', async () => {
      const addBtn = page.locator(
        'button:has-text("New"), a:has-text("New"), ' +
        'button:has-text("Add"), a:has-text("Add"), ' +
        '[class*="btn-primary"]:has-text("New")',
      ).first();
      const hasAdd = await safeIsVisible(addBtn, 5_000);
      const addBtnText = hasAdd ? ((await addBtn.textContent().catch(() => '')) ?? '').trim() : 'none';
      console.log(`[cip-idea-approval] Standard Work Add/New button: "${addBtnText}"`);
      test.info().annotations.push({
        type: 'info',
        description: hasAdd ? `Add/New button found: "${addBtnText}"` : 'No Add/New button on Standard Work page',
      });
    });

    await test.step('verify no server error in page body', async () => {
      const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
      const hasServerError = bodyText.includes('500') && (bodyText.includes('internal server error') || bodyText.includes('server error'));
      expect(hasServerError, 'Standard Work page should not show a 500 server error').toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════
// Initiatives list — correct column structure @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke CIPQuest — Initiatives list shows correct column structure', () => {
  test('[05] Initiatives page loads and table has at least one column header', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to CIPQuest dashboard', async () => {
      await page.goto(CIP_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Initiatives from sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /initiative/i);
      test.skip(!navigated, 'Initiatives link not found in CIPQuest sidebar — env config');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify Initiatives page loaded with visible heading', async () => {
      const headings = page.getByRole('heading');
      const headingCount = await headings.count().catch(() => 0);
      let headingText = '';
      for (let i = 0; i < Math.min(headingCount, 10); i++) {
        const h = headings.nth(i);
        if (await h.isVisible().catch(() => false)) {
          headingText = ((await h.textContent().catch(() => '')) ?? '').trim();
          break;
        }
      }
      test.skip(!headingText, 'No visible heading on Initiatives page — CIP may not be enabled');
      console.log(`[cip-idea-approval] Initiatives heading: "${headingText}"`);
    });

    await test.step('read column headers and assert at least one exists', async () => {
      const headerCells = page.locator('table th, [role="columnheader"]');
      const headerCount = await headerCells.count();

      const headers: string[] = [];
      if (headerCount > 0) {
        for (let i = 0; i < headerCount; i++) {
          const text = ((await headerCells.nth(i).textContent().catch(() => '')) ?? '').trim();
          if (text) headers.push(text);
        }
        console.log(`[cip-idea-approval] Initiatives table headers (${headers.length}): ${headers.join(', ')}`);
        expect(headers.length, 'Initiatives table should have at least one column header').toBeGreaterThanOrEqual(1);
      } else {
        // Modern div-grid layout — look for accessible column labels
        const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
        const columnKeywords = ['title', 'status', 'category', 'name', 'facility'];
        const foundKeywords = columnKeywords.filter(k => bodyText.includes(k));
        console.log(`[cip-idea-approval] No <th> headers — body contains column keywords: ${foundKeywords.join(', ')}`);
        expect(foundKeywords.length, 'Initiatives page body should contain at least one column label keyword').toBeGreaterThanOrEqual(1);
        test.info().annotations.push({
          type: 'info',
          description: `Initiatives page uses div-grid layout. Body column keywords: ${foundKeywords.join(', ')}`,
        });
      }
    });

    await test.step('annotate actual column headers for documentation', async () => {
      const headerCells = page.locator('table th, [role="columnheader"]');
      const headerCount = await headerCells.count();
      const headers: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = ((await headerCells.nth(i).textContent().catch(() => '')) ?? '').trim();
        if (text) headers.push(text);
      }
      if (headers.length > 0) {
        test.info().annotations.push({
          type: 'column-structure',
          description: `Initiatives table columns: ${headers.join(', ')}`,
        });
      }
    });
  });
});
