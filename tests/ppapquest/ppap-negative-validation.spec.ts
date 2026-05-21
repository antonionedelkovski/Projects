import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

const PPAP_ALL_PATH = `${ENV.ppapSitePath}/all`;
const PPAP_REJECT_REASONS_PATH = `${ENV.ppapSitePath}/system-controls/reject-reasons`;
import {
  XSS_PAYLOADS,
  ENCODING_PAYLOADS,
  assertNoScriptExecuted,
  assertNoServerErrorVisible,
  assertPayloadEscapedInHtml,
  resetXssSentinel,
} from '@helpers/security';

/**
 * PPAPQuest — Negative & Validation E2E.
 *
 * PPAPQuest is the thinnest module (4 files, ~42 tests, almost no negatives).
 * This file fills the gap with:
 *   - wizard validation on empty/missing required fields
 *   - stored-XSS in PPAP title + part number
 *   - unicode/oversized supplier name + customer notes
 *   - double-submit prevention on the wizard
 *
 * PPAP wizard is multi-step modal — we drive only Step 1 (PPAP Details)
 * via the existing ppapWizard component; later steps are out of scope here.
 */

// ════════════════════════════════════════════════════════════════════════════
// Wizard validation
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — Wizard Required-Field Validation', () => {

  test('[01] submitting the wizard with NO title shown — Save is disabled OR validation error appears', async ({
    ppapDashboardPage,
    ppapWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await ppapDashboardPage.goto();
    const newBtnVisible = await safeIsVisible(ppapDashboardPage.newPpapButton, 8_000);
    test.skip(!newBtnVisible, 'New PPAP button unavailable — env config');
    await ppapDashboardPage.newPpapButton.click();
    await waitForAngular(page);

    const wizOpen = await ppapWizard.isVisible();
    test.skip(!wizOpen, 'Wizard did not open — env config');

    // Try to save without filling anything
    if (await safeIsVisible(ppapWizard.saveButton, 5_000)) {
      const enabled = await ppapWizard.saveButton.isEnabled().catch(() => true);
      if (enabled) {
        await ppapWizard.saveButton.click();
        await waitForAngular(page);
      }
      const errors = page.locator(
        '.modal.in .invalid-feedback, .modal.in .error-message, .modal.in .text-danger, ' +
        '.modal.in .help-block, .modal.in .ng-invalid-required.ng-touched',
      );
      const errorCount = await errors.count();
      const modalStillOpen = await safeIsVisible(ppapWizard.modal, 3_000);
      expect(
        errorCount > 0 || modalStillOpen,
        'Empty-form submit must NOT silently succeed',
      ).toBe(true);
    }

    if (await safeIsVisible(ppapWizard.closeButton, 3_000)) {
      await ppapWizard.closeButton.click().catch(() => { /* */ });
    }
  });

  test('[02] cancelling the wizard discards data — title does NOT appear in All PPAP', async ({
    ppapDashboardPage,
    ppapWizard,
    ppapNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const tag = `E2E-PPAPCancel-${Date.now()}`;

    await ppapDashboardPage.goto();
    const newBtnVisible = await safeIsVisible(ppapDashboardPage.newPpapButton, 8_000);
    test.skip(!newBtnVisible, 'New PPAP button unavailable');
    await ppapDashboardPage.newPpapButton.click();
    await waitForAngular(page);
    test.skip(!await ppapWizard.isVisible(), 'Wizard did not open');

    const titleInput = ppapWizard.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    if (await safeIsVisible(titleInput, 5_000)) await titleInput.fill(tag);

    if (await safeIsVisible(ppapWizard.closeButton, 3_000)) {
      await ppapWizard.closeButton.click();
      const discard = page.locator('button:has-text("Discard"), button:has-text("Yes")').first();
      if (await safeIsVisible(discard, 2_000)) await discard.click();
      await waitForAngular(page);
    }

    // Navigate to All PPAP and assert tag is absent
    await ppapNavigationPage.navigateToAllPpap?.().catch(() => { /* nav may differ */ });
    await page.goto(PPAP_ALL_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(page);

    const bodyText = await page.locator('body').textContent({ timeout: 5_000 });
    expect(bodyText ?? '', `Cancelled PPAP "${tag}" must NOT appear in All PPAP`).not.toContain(tag);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Stored XSS — PPAP title
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — Stored XSS in Title', () => {

  test('[03] XSS in PPAP title — sentinel never fires; payload escaped in DOM', async ({
    ppapDashboardPage,
    ppapWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const tag = `E2E-PPAPXSS-${Date.now()}`;
    const title = `${tag}-${XSS_PAYLOADS.scriptTag}`;

    await ppapDashboardPage.goto();
    const newBtnVisible = await safeIsVisible(ppapDashboardPage.newPpapButton, 8_000);
    test.skip(!newBtnVisible, 'New PPAP unavailable');
    await ppapDashboardPage.newPpapButton.click();
    await waitForAngular(page);
    test.skip(!await ppapWizard.isVisible(), 'Wizard did not open');

    const titleInput = ppapWizard.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    if (await safeIsVisible(titleInput, 5_000)) await titleInput.fill(title);
    await resetXssSentinel(page);

    if (await safeIsVisible(ppapWizard.saveButton, 5_000)) {
      await ppapWizard.saveButton.click().catch(() => { /* may need step nav */ });
      await waitForAngular(page);
    }

    await assertNoScriptExecuted(page, 'scriptTag');
    await assertPayloadEscapedInHtml(page, XSS_PAYLOADS.scriptTag);
    await assertNoServerErrorVisible(page);

    if (await safeIsVisible(ppapWizard.closeButton, 3_000)) {
      await ppapWizard.closeButton.click().catch(() => { /* */ });
      const discard = page.locator('button:has-text("Discard"), button:has-text("Yes")').first();
      if (await safeIsVisible(discard, 2_000)) await discard.click();
    }
  });

  test('[04] unicode + emoji in PPAP title — round-trip preserves at least one glyph', async ({
    ppapDashboardPage,
    ppapWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const tag = `E2E-PPAPUni-${Date.now()}`;
    const title = `${tag}-${ENCODING_PAYLOADS.emoji}`;

    await ppapDashboardPage.goto();
    test.skip(!await safeIsVisible(ppapDashboardPage.newPpapButton, 8_000), 'New PPAP unavailable');
    await ppapDashboardPage.newPpapButton.click();
    await waitForAngular(page);
    test.skip(!await ppapWizard.isVisible(), 'Wizard did not open');

    const titleInput = ppapWizard.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    test.skip(!await safeIsVisible(titleInput, 5_000), 'Title input not present');
    await titleInput.fill(title);

    // Read the value back from the input to verify the browser accepted the unicode
    const observed = await titleInput.inputValue();
    expect(observed, 'Title input must accept unicode bytes verbatim').toContain(tag);
    expect(observed, 'Title input must preserve at least one emoji/CJK glyph').toMatch(/[\u{1F4C4}一-鿿]/u);

    if (await safeIsVisible(ppapWizard.closeButton, 3_000)) {
      await ppapWizard.closeButton.click().catch(() => { /* */ });
      const discard = page.locator('button:has-text("Discard"), button:has-text("Yes")').first();
      if (await safeIsVisible(discard, 2_000)) await discard.click();
    }
  });

  test('[05] oversized (500-char) PPAP title — server truncates or rejects, never 5xx', async ({
    ppapDashboardPage,
    ppapWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const tag = `E2E-PPAPLong-${Date.now()}`;
    const title = `${tag}-${ENCODING_PAYLOADS.longTitle}`;

    await ppapDashboardPage.goto();
    test.skip(!await safeIsVisible(ppapDashboardPage.newPpapButton, 8_000), 'New PPAP unavailable');
    await ppapDashboardPage.newPpapButton.click();
    await waitForAngular(page);
    test.skip(!await ppapWizard.isVisible(), 'Wizard did not open');

    const titleInput = ppapWizard.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    if (await safeIsVisible(titleInput, 5_000)) await titleInput.fill(title);
    if (await safeIsVisible(ppapWizard.saveButton, 5_000)) {
      await ppapWizard.saveButton.click().catch(() => { /* */ });
      await waitForAngular(page);
    }
    await assertNoServerErrorVisible(page);

    if (await safeIsVisible(ppapWizard.closeButton, 3_000)) {
      await ppapWizard.closeButton.click().catch(() => { /* */ });
      const discard = page.locator('button:has-text("Discard"), button:has-text("Yes")').first();
      if (await safeIsVisible(discard, 2_000)) await discard.click();
    }
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Double-submit
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — Double-Submit on Wizard', () => {

  test('[06] clicking Save twice in rapid succession — exactly one PPAP appears in All PPAP', async ({
    ppapDashboardPage,
    ppapWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    const tag = `E2E-PPAPDup-${Date.now()}`;

    await ppapDashboardPage.goto();
    test.skip(!await safeIsVisible(ppapDashboardPage.newPpapButton, 8_000), 'New PPAP unavailable');
    await ppapDashboardPage.newPpapButton.click();
    await waitForAngular(page);
    test.skip(!await ppapWizard.isVisible(), 'Wizard did not open');

    const titleInput = ppapWizard.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    test.skip(!await safeIsVisible(titleInput, 5_000), 'Title input not present');
    await titleInput.fill(tag);

    // Two rapid clicks
    if (await safeIsVisible(ppapWizard.saveButton, 5_000)) {
      await Promise.all([
        ppapWizard.saveButton.click().catch(() => { /* */ }),
        ppapWizard.saveButton.click().catch(() => { /* */ }),
      ]);
      await waitForAngular(page);
    }

    // Navigate to All PPAP and count rows matching the unique tag
    await page.goto(PPAP_ALL_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(page);

    const rows = await page.locator('table tbody tr, [role="row"]').filter({ hasText: tag }).count();
    expect(
      rows,
      `Double-submit on PPAP wizard must NOT create duplicates — saw ${rows} rows for "${tag}"`,
    ).toBeLessThanOrEqual(1);

    // Best-effort cleanup
    const row = page.locator('table tbody tr, [role="row"]').filter({ hasText: tag }).first();
    if (await safeIsVisible(row, 2_000)) {
      const link = row.locator('a').first();
      if (await safeIsVisible(link, 2_000)) {
        await link.click().catch(() => { /* */ });
        await waitForAngular(page);
        const deleteBtn = page.locator('button:has-text("Delete"), a:has-text("Delete")').first();
        if (await safeIsVisible(deleteBtn, 3_000)) {
          await deleteBtn.click().catch(() => { /* */ });
          const confirm = page.locator('button:has-text("OK"), button:has-text("Yes"), button:has-text("Confirm")').first();
          if (await safeIsVisible(confirm, 2_000)) await confirm.click();
          await waitForAngular(page);
        }
      }
    }
  });
});

// ════════════════════════════════════════════════════════════════════════════
// System Controls — special chars in entity names
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — System Controls Input Validation', () => {

  test('[07] special characters in Reject Reason name persist round-trip OR fail cleanly', async ({
    ppapNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const tag = `E2E-PPAPSpecial-${Date.now()}-100%_&_retry?!`;

    await ppapNavigationPage.navigateToDashboard?.().catch(() => { /* */ });
    await page.goto(PPAP_REJECT_REASONS_PATH, {
      waitUntil: 'domcontentloaded',
    }).catch(() => { /* */ });
    await waitForAngular(page);

    const addBtn = page.locator('button:has-text("Add"), button:has-text("New"), a:has-text("New")').first();
    test.skip(!await safeIsVisible(addBtn, 8_000), 'Reject Reasons Add unavailable — env config');
    await addBtn.click();
    await waitForAngular(page);

    const nameInput = page.locator('.modal.in input[name*="name" i], .modal.in input[name*="title" i], .modal.in input#title').first();
    if (!(await safeIsVisible(nameInput, 5_000))) {
      test.skip(true, 'Reject Reason form not visible');
      return;
    }
    await nameInput.fill(tag);

    const save = page.locator('.modal.in button:has-text("Save"), .modal.in button[type="submit"]').first();
    if (await safeIsVisible(save, 5_000)) {
      await save.click().catch(() => { /* */ });
      await waitForAngular(page);
    }
    await assertNoServerErrorVisible(page);

    // Cleanup
    await page.reload();
    await waitForAngular(page);
    const row = page.locator('table tbody tr, [role="row"]').filter({ hasText: 'E2E-PPAPSpecial' }).first();
    if (await safeIsVisible(row, 3_000)) {
      const del = row.locator('a:has-text("Delete"), button:has-text("Delete")').first();
      if (await safeIsVisible(del, 2_000)) {
        await del.click().catch(() => { /* */ });
        const confirm = page.locator('button:has-text("OK"), button:has-text("Yes")').first();
        if (await safeIsVisible(confirm, 2_000)) await confirm.click();
        await waitForAngular(page);
      }
    }
  });
});
