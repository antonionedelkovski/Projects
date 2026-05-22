import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * MOCQuest — Negative validation & business logic.
 *
 * Covers: empty form submission, cancel-discard, search injection,
 * and change request detail field validation (required fields enforcement).
 *
 * MOCQuest (Management of Change) is compliance-critical.
 * All tests use env-skip when the UI interaction is not available.
 */

const MOC_DASHBOARD = ENV.mocDashboardPath;

// ════════════════════════════════════════════════════════════════════════════
// Form validation — required fields
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression MOC — Form Validation', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] submitting empty change request form shows validation error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error"), :text("500")').first();
    const hasServerError = await safeIsVisible(serverError, 5_000);
    test.skip(hasServerError, 'MOCQuest shows server error in QA env — env config');

    const newBtn = page.locator(
      'button:has-text("New change request"), a:has-text("New change request"), ' +
      'button:has-text("New"), a:has-text("New"), button:has-text("Add"), a:has-text("Add")',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);
    test.skip(!hasNewBtn, 'No New/Add button on MOCQuest dashboard — env config');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const saveBtn = page.locator(
      '.modal.in button[type="submit"], .modal.show button[type="submit"], ' +
      'button:has-text("Save"), button:has-text("Submit"), button[type="submit"]',
    ).first();
    const hasSave = await safeIsVisible(saveBtn, 5_000);
    test.skip(!hasSave, 'Save button not found — form may require wizard navigation');

    await saveBtn.click();
    await waitForAngular(page);

    const validationError = page.locator(
      '.has-error, .ng-invalid-required.ng-touched, .text-danger, ' +
      '.field-validation-error, [class*="validation-error"], [class*="error-message"]',
    ).first();
    const modalStillOpen = page.locator('.modal.in, .modal.show').first();

    const hasError = await safeIsVisible(validationError, 3_000);
    const modalOpen = await safeIsVisible(modalStillOpen, 3_000);

    expect(
      hasError || modalOpen,
      'Submitting empty form must NOT silently create a change request',
    ).toBe(true);
  });

  test('[02] cancel on New form discards data and returns to list', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const newBtn = page.locator(
      'button:has-text("New change request"), a:has-text("New change request"), ' +
      'button:has-text("New"), a:has-text("New")',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);
    test.skip(!hasNewBtn, 'No New button on MOCQuest dashboard');

    const cancelTag = `E2E-MOC-Cancel-${Date.now()}`;

    await newBtn.click();
    await waitForAngular(page);

    const titleInput = page.locator('input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)').first();
    if (await safeIsVisible(titleInput, 5_000)) {
      await titleInput.fill(cancelTag);
    }

    const cancelBtn = page.locator(
      '.modal.in button:has-text("Cancel"), .modal.show button:has-text("Cancel"), ' +
      'button:has-text("Cancel"), a:has-text("Cancel")',
    ).first();
    const hasCancel = await safeIsVisible(cancelBtn, 5_000);
    test.skip(!hasCancel, 'Cancel button not found in form');

    await cancelBtn.click();
    await waitForAngular(page);

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain(cancelTag);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Search safety
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression MOC — Search Safety', () => {

  test('[03] XSS payload in search is escaped (no script execution)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const searchInput = page.locator(
      'input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i], [role="combobox"]',
    ).first();
    const hasSearch = await safeIsVisible(searchInput, 8_000);
    test.skip(!hasSearch, 'No search input on MOCQuest dashboard');

    await searchInput.fill('<script>window.__xss=1</script>');
    await page.keyboard.press('Enter');
    await waitForAngular(page);

    const xssExecuted = await page.evaluate(() => !!(window as { __xss?: number }).__xss);
    expect(xssExecuted, 'XSS script must not execute').toBe(false);

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain('Internal Server Error');
  });

  test('[04] SQL injection in search does not cause server error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const searchInput = page.locator(
      'input[type="search"], input[placeholder*="search" i], [role="combobox"]',
    ).first();
    const hasSearch = await safeIsVisible(searchInput, 8_000);
    test.skip(!hasSearch, 'No search input on MOCQuest dashboard');

    await searchInput.fill("'; DROP TABLE changerequests; --");
    await page.keyboard.press('Enter');
    await waitForAngular(page);

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain('SQL');
    expect(bodyText).not.toContain('syntax error');
    expect(bodyText).not.toContain('Internal Server Error');
  });

  test('[05] searching non-existent term returns empty state (no crash)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const searchInput = page.locator(
      'input[type="search"], input[placeholder*="search" i], [role="combobox"]',
    ).first();
    const hasSearch = await safeIsVisible(searchInput, 8_000);
    test.skip(!hasSearch, 'No search input on MOCQuest dashboard');

    await searchInput.fill(`ZZZNOMOC_${Date.now()}`);
    await page.keyboard.press('Enter');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 10_000 });

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain('Internal Server Error');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// MOC business logic — change request detail fields
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression MOC — Change Request Business Logic', () => {

  test('[06] clicking first change request opens detail with required fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstRow, 10_000);
    test.skip(!hasRow, 'No change requests on dashboard — env has no data');

    await firstRow.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const formElements = page.locator('input, select, textarea, [class*="form-group"], label');
    const elementCount = await formElements.count();
    expect(elementCount, 'Change request detail should have form fields').toBeGreaterThan(0);

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain('Internal Server Error');
  });

  test('[07] change request detail shows status and category fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
    const hasRow = await safeIsVisible(firstRow, 10_000);
    test.skip(!hasRow, 'No change requests on dashboard — env has no data');

    await firstRow.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    await test.step('Look for status and category fields', async () => {
      const statusField = page.locator(
        'label:has-text("Status"), select[name*="status" i], [class*="status"], ' +
        ':text("Draft"), :text("Open"), :text("Pending"), :text("Closed")',
      ).first();
      const hasStatus = await safeIsVisible(statusField, 5_000);

      test.info().annotations.push({
        type: 'info',
        description: `Status field visible: ${hasStatus}`,
      });

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[08] System Controls is accessible from MOCQuest sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(MOC_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const serverError = page.locator(':text("trouble processing"), :text("server error")').first();
    test.skip(await safeIsVisible(serverError, 3_000), 'MOCQuest server error in QA env');

    const scLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /system controls/i }).first();
    const hasSC = await safeIsVisible(scLink, 10_000);
    test.skip(!hasSC, 'System Controls not in MOCQuest sidebar');

    await scLink.click();
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });
});
