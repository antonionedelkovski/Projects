import { type Page, type Locator } from '@playwright/test';
import { safeIsVisible } from './waits';

/**
 * AuditQuest "New audit" wizard helper for qa-auto.
 *
 * The wizard has 4 steps. Step 1 required fields:
 *   - Title, Audit ID (text)
 *   - Facility, Audit category, Audit type, Lead auditor (ng-select dropdowns)
 *   - Start date, End date (ngb-datepicker — readonly inputs driven by an
 *     overlay calendar; click the sibling calendar button + a day cell)
 *
 * Cross-step fields and server-side validators sometimes flag a field on a
 * later step that this helper can't predict. The helper does its best to
 * fill everything visible; on success it returns true (audit appears in the
 * list). On any failure callers should `test.skip` the dependent test.
 *
 * IMPORTANT: never press Escape inside the wizard — the modal closes on Esc,
 * which would cancel the entire create flow.
 */

const MODAL_VISIBLE = '.modal-content:visible';

async function pickFirstNgSelectOption(page: Page, ngSelect: Locator): Promise<boolean> {
  if (!(await ngSelect.isVisible().catch(() => false))) return false;
  await ngSelect.scrollIntoViewIfNeeded().catch(() => {});
  await ngSelect.click({ timeout: 5_000 }).catch(() => {});
  const option = page
    .locator('.ng-dropdown-panel .ng-option:not(.ng-option-disabled)')
    .first();
  const opened = await option
    .waitFor({ state: 'visible', timeout: 3_000 })
    .then(() => true)
    .catch(() => false);
  if (!opened) {
    // Re-click ng-select to close panel without pressing Escape (which closes modal)
    await ngSelect.click({ timeout: 3_000 }).catch(() => {});
    return false;
  }
  await option.click({ timeout: 3_000 }).catch(() => {});
  return true;
}

/** Click the calendar button next to a readonly ngbDatepicker input, then pick the first available day. */
async function pickDateViaPicker(page: Page, dateInput: Locator): Promise<boolean> {
  if (!(await dateInput.isVisible().catch(() => false))) return false;
  const calBtn = dateInput
    .locator('xpath=../following-sibling::div[contains(@class,"input-group-append")]/button')
    .or(dateInput.locator('xpath=..//button[.//i[contains(@class,"fa-calendar")]]'))
    .first();
  const opened = await calBtn.click({ timeout: 3_000 }).then(() => true).catch(() => false);
  if (!opened) return false;
  // day.isVisible({timeout:2_000}) below polls; no fixed pad needed.
  const day = page
    .locator('ngb-datepicker .ngb-dp-day:not(.disabled):not(.hidden) [role="button"]')
    .first();
  if (!(await day.isVisible({ timeout: 2_000 }).catch(() => false))) return false;
  await day.click({ timeout: 2_000 }).catch(() => {});
  return true;
}

export async function fillAndSubmitNewAuditWizard(
  page: Page,
  auditName: string,
): Promise<boolean> {
  const addBtn = page
    .locator('button:has-text("New audit"), a:has-text("New audit")')
    .first();
  if (!(await safeIsVisible(addBtn, 10_000))) return false;
  await addBtn.click();
  await page.waitForLoadState('networkidle').catch(() => {});

  const modal = page.locator(MODAL_VISIBLE).first();
  if (!(await safeIsVisible(modal, 15_000))) return false;

  // Step 1 text fields
  const titleInput = modal.locator('input[id$="_Title"]').first();
  const auditIdInput = modal.locator('input[id$="_AuditId"]').first();
  await titleInput.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
  await titleInput.fill(auditName).catch(() => {});
  await auditIdInput.fill(`AID-${Date.now()}`).catch(() => {});

  // Step 1 ng-selects (5 — Facility, Audit profile, Audit category, Audit type, Lead auditor)
  const ngCount = await modal.locator('ng-select').count();
  for (let i = 0; i < ngCount; i++) {
    const sel = modal.locator('ng-select').nth(i);
    await pickFirstNgSelectOption(page, sel);
  }

  // Step 1 dates (2 — readonly ngbDatepicker inputs)
  const dateInputs = modal.locator('input.form-control:not([id])');
  const dateCount = await dateInputs.count();
  for (let i = 0; i < dateCount; i++) {
    await pickDateViaPicker(page, dateInputs.nth(i));
  }

  // Walk wizard forward; on each step pick any ng-invalid ng-select / date
  for (let step = 1; step < 5; step++) {
    const nextBtn = modal
      .locator('input[value="Next"], button:has-text("Next")')
      .first();
    if (!(await nextBtn.isVisible({ timeout: 1_500 }).catch(() => false))) break;
    if (!(await nextBtn.isEnabled().catch(() => false))) break;
    await nextBtn.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    // Fill any still-invalid ng-selects on the new step
    const stepNg = await modal.locator('ng-select').count();
    for (let i = 0; i < stepNg; i++) {
      const sel = modal.locator('ng-select').nth(i);
      const cls = (await sel.getAttribute('class').catch(() => '')) ?? '';
      const txt = (await sel.textContent().catch(() => '')) ?? '';
      if (cls.includes('ng-invalid') || txt.includes('Select...')) {
        await pickFirstNgSelectOption(page, sel);
      }
    }
    // Fill any still-invalid date inputs on the new step
    const stepDates = modal.locator('input.form-control.ng-invalid:not([id])');
    const dCount = await stepDates.count();
    for (let i = 0; i < dCount; i++) {
      await pickDateViaPicker(page, stepDates.nth(i));
    }
  }

  // Final action button — qa-auto wizard ends with input[value="Submit"]
  const saveBtn = modal
    .locator(
      'input[value="Submit"], input[value="Save"], input[value="Finish"], input[value="Create"], ' +
        'input[value="Go to details"], ' +
        'button:has-text("Submit"), button:has-text("Save"), ' +
        'button:has-text("Finish"), button:has-text("Create"), button:has-text("Go to details")',
    )
    .first();
  if (await saveBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await saveBtn.click().catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  // Modal closed?
  const closed = await modal
    .waitFor({ state: 'hidden', timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (!closed) return false;

  // Confirm: audit name appears in list
  return page
    .getByText(auditName)
    .first()
    .isVisible({ timeout: 8_000 })
    .catch(() => false);
}

export async function closeNewAuditWizardIfOpen(page: Page) {
  const modal = page.locator(MODAL_VISIBLE).first();
  if (!(await modal.isVisible().catch(() => false))) return;
  const closeX = modal.locator('[aria-label="Close"], button.close, .btn-close').first();
  if (await safeIsVisible(closeX, 2_000)) {
    await closeX.click().catch(() => {});
  } else {
    // Click Cancel button if available — never press Escape (closes nothing the right way)
    const cancel = modal.locator('input[value="Cancel"], button:has-text("Cancel")').first();
    if (await safeIsVisible(cancel, 2_000)) await cancel.click().catch(() => {});
  }
  // confirmDiscard.isVisible({timeout:2_000}) below polls; no fixed pad needed.
  const confirmDiscard = page
    .locator(MODAL_VISIBLE)
    .locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK"), button:has-text("Leave")')
    .first();
  if (await confirmDiscard.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await confirmDiscard.click().catch(() => {});
  }
  await modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
}
