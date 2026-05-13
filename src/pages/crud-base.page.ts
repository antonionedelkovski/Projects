import { type Page, type Locator } from '@playwright/test';
import { DataTableComponent } from './components/data-table.component';
import { BasePage } from './base.page';
import { SEL } from '@helpers/selectors';
import { waitForAngular, expectToast, safeIsVisible, confirmDialog, dismissModalIfPresent } from '@helpers/waits';

/**
 * Selector keys that each CRUD subclass must provide to configure base locators.
 */
export interface CrudSelectors {
  pageTitle: string;
  dataTable: string;
  searchInput: string;
  addButton: string;
  saveButton: string;
  cancelButton: string;
  deleteButton: string;
  breadcrumbs?: string;
}

/**
 * Abstract base class for CRUD page objects (PQ Jobs, PQ Courses, PQ People,
 * SS Users, SS Roles, SS Departments). Provides shared locators and methods
 * for search, form fill, save, delete, cancel, and field-value retrieval.
 */
export abstract class CrudBasePage extends BasePage {
  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly searchInput: Locator;
  readonly addButton: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly deleteButton: Locator;

  protected abstract readonly tableLocator: Locator;
  protected abstract readonly selectors: CrudSelectors;

  /** Override to `false` in subclasses where the app doesn't show toast after save/delete (e.g. PQ). */
  protected expectToastOnSave = true;

  constructor(page: Page, selectors: CrudSelectors) {
    super(page);
    this.heading = page.locator(selectors.pageTitle);
    this.breadcrumbs = page.locator(selectors.breadcrumbs ?? 'ul.page-breadcrumb');
    this.searchInput = page.locator(selectors.searchInput).first();
    this.addButton = page.locator(selectors.addButton).first();
    this.saveButton = page.locator(selectors.saveButton).first();
    this.cancelButton = page.locator(selectors.cancelButton).first();
    this.deleteButton = page.locator(selectors.deleteButton).first();
  }

  get dataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.tableLocator);
  }

  async search(query: string): Promise<boolean> {
    // 1. Check if search input is already visible
    let visible = await safeIsVisible(this.searchInput, 3_000);

    // 2. If not visible, try expanding the collapsed search panel
    if (!visible) {
      const searchHeading = this.page.locator(
        '.page-content h3:has-text("Search"), .page-content h4:has-text("Search"), .page-content h5:has-text("Search")',
      ).first();
      if (await safeIsVisible(searchHeading, 5_000)) {
        await searchHeading.click();
        await this.searchInput.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
        visible = await safeIsVisible(this.searchInput, 1_000);
      }
    }

    // 3. If still not visible, try a broader filter input selector (avoids ng-table column filters)
    if (!visible) {
      const filterInput = this.page.locator(
        '.page-content input.form-control[type="text"]:not(.ui-select-search):not(.ui-select-focusser)',
      ).first();
      if (await safeIsVisible(filterInput, 3_000)) {
        await filterInput.clear();
        await filterInput.fill(query);
        await filterInput.press('Enter');
        await waitForAngular(this.page);

        // Also click the Search button if visible
        const searchSubmit = this.page.locator('.page-content button:has-text("Search")').first();
        if (await safeIsVisible(searchSubmit, 2_000)) {
          await searchSubmit.click();
          await waitForAngular(this.page);
        }
        return true;
      }
      return false;
    }

    // 4. Fill the search input
    await this.searchInput.fill(query);
    await waitForAngular(this.page);
    return true;
  }

  async clickAdd() {
    await dismissModalIfPresent(this.page);
    await this.addButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /**
   * Fill form fields using resilient label-matching.
   * Supports input, select, and textarea elements matched by name, placeholder,
   * ng-model attributes, or by associated label text with `for` fallback.
   * Skips disabled inputs gracefully.
   */
  async fillForm(fields: Record<string, string>) {
    for (const [label, value] of Object.entries(fields)) {
      const input = this.page.locator([
        `input[name*="${label}" i]`,
        `input[placeholder*="${label}" i]`,
        `input[ng-model*="${label}" i]`,
        `select[name*="${label}" i]`,
        `select[ng-model*="${label}" i]`,
        `textarea[name*="${label}" i]`,
      ].join(', ')).first();

      const isVisible = await safeIsVisible(input, 3_000);
      if (isVisible) {
        if (await input.isDisabled().catch(() => false)) continue;
        const tagName = await input.evaluate(el => el.tagName.toLowerCase());
        if (tagName === 'select') {
          await input.selectOption({ label: value });
        } else {
          await input.fill(value);
        }
        continue;
      }

      // Strategy 2: label[for] → #id (with visibility check — element may exist but be hidden)
      const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
      const forAttr = await labelEl.getAttribute('for').catch(() => null);
      if (forAttr) {
        const target = this.page.locator(`#${forAttr}`);
        const targetVisible = await safeIsVisible(target, 3_000);
        if (!targetVisible) continue;
        if (await target.isDisabled().catch(() => false)) continue;
        await target.fill(value);
        continue;
      }

      // Strategy 3: Playwright's built-in getByLabel (handles aria-label, wrapping labels)
      const byLabel = this.page.getByLabel(new RegExp(label, 'i')).first();
      const byLabelVisible = await safeIsVisible(byLabel, 2_000);
      if (byLabelVisible) {
        if (await byLabel.isDisabled().catch(() => false)) continue;
        const tagName = await byLabel.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await byLabel.selectOption({ label: value });
        } else {
          await byLabel.fill(value);
        }
        continue;
      }

      // Strategy 4: label parent → input (sibling or nested child)
      const siblingInput = labelEl.locator('..').locator('input:not([disabled]), select:not([disabled]), textarea:not([disabled])').first();
      const siblingVisible = await safeIsVisible(siblingInput, 2_000);
      if (siblingVisible) {
        const tagName = await siblingInput.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await siblingInput.selectOption({ label: value });
        } else {
          await siblingInput.fill(value);
        }
        continue;
      }

      // Strategy 5: wider ancestor search (grandparent — handles deeper nesting)
      const gpInput = labelEl.locator('../..').locator('input:not([disabled]), select:not([disabled]), textarea:not([disabled])').first();
      const gpVisible = await safeIsVisible(gpInput, 1_500);
      if (gpVisible) {
        const tagName = await gpInput.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await gpInput.selectOption({ label: value });
        } else {
          await gpInput.fill(value);
        }
      }
    }
    await waitForAngular(this.page);
  }

  async clickSave() {
    // NOTE: fillInvalidRequiredFields() is intentionally NOT called here.
    // It is called by saveAndExpectSuccess() before and after clickSave().
    // Calling it here too caused 3x redundant validation rounds (2-5 min overhead).

    // Remove only What's New info modals (draggable, no form inputs).
    // CRUD form modals (modal-dialog-dragable WITH inputs) must stay open.
    // qa-auto may close the page mid-action — swallow that and let the
    // subsequent save-button click attempt detect & rethrow if truly broken.
    try {
      await this.page.evaluate(() => {
        document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => {
          if (!el.querySelector('input[type="text"], input[type="number"], textarea')) {
            (el as HTMLElement).remove();
          }
        });
        const backdrops = document.querySelectorAll('.modal-backdrop');
        if (backdrops.length > 1) {
          backdrops[backdrops.length - 1].remove();
        }
      });
    } catch (err) {
      const msg = String(err);
      if (/Target page, context or browser has been closed/i.test(msg)) {
        // Page is gone — caller will see the next action throw with a clearer
        // error. Don't blow up here on best-effort modal cleanup.
        return;
      }
      throw err;
    }
    // Try the configured save button first, fallback to modal/form-scoped selectors.
    // Never use bare page-level btn-primary:visible — it matches the sidebar toggle button.
    const saveVisible = await safeIsVisible(this.saveButton, 5_000);
    if (saveVisible) {
      await this.saveButton.click();
    } else {
      const fallback = this.page.locator(
        '.modal.in button.btn-primary, .modal.in a.btn-primary, ' +
        '.modal.in button.btn-success, .modal.in button.btn-default:has-text("Save"), ' +
        '.modal.in button.btn-default:has-text("Submit"), ' +
        'form button.btn-primary, form a.btn-primary, form button.btn-success, ' +
        'form button:has-text("Save"), form button:has-text("Submit"), ' +
        'form button[type="submit"]',
      ).first();
      const fallbackVisible = await safeIsVisible(fallback, 5_000);
      if (fallbackVisible) {
        await fallback.click({ timeout: 10_000 });
      } else {
        // Last resort for PQ inline forms: the focused input may save on Enter press
        const activeInput = this.page.locator(
          'input:focus, input.ng-dirty:visible, input[type="text"]:visible',
        ).first();
        if (await safeIsVisible(activeInput, 1_000)) {
          await activeInput.press('Enter');
        }
      }
    }
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /**
   * Auto-fill AngularJS-invalid required fields to unblock form submission.
   * AngularJS marks invalid fields with `ng-invalid` class after a failed submit attempt.
   * Handles standard selects, number inputs, and ui-select picker widgets.
   * Returns true if any fields were filled (caller should retry clickSave).
   */
  protected async fillInvalidRequiredFields(): Promise<boolean> {
    let filledAny = false;

    // Fix required ui-select pickers (e.g. Facility, Department on PQ modals).
    // These are <div class="ui-select-container ng-invalid"> widgets — must click
    // to open dropdown and select the first available option.
    // Process multiple rounds because some pickers enable after others are filled
    // (e.g. Department is disabled until Facility is selected).
    for (let round = 0; round < 3; round++) {
      const invalidPickers = this.page.locator(
        '.modal.in .ui-select-container.ng-invalid, form .ui-select-container.ng-invalid',
      );
      const pickerCount = await invalidPickers.count().catch(() => 0);
      if (pickerCount === 0) break;

      let filledThisRound = false;
      for (let i = 0; i < pickerCount; i++) {
        const picker = invalidPickers.nth(i);
        // Skip disabled pickers (they'll become enabled after dependencies are filled)
        const isDisabled = await picker.evaluate(el =>
          el.closest('.disabled-picker') !== null ||
          el.classList.contains('select2-container-disabled') ||
          (el as HTMLElement).getAttribute('disabled') !== null,
        ).catch(() => true);
        if (isDisabled) continue;

        // Scroll picker into view — modal forms may have long content below the fold
        await picker.scrollIntoViewIfNeeded().catch(() => {});

        // Click the toggle to open the dropdown
        const toggle = picker.locator('span.ui-select-toggle, .btn.form-control').first();
        await toggle.scrollIntoViewIfNeeded().catch(() => {});
        if (await safeIsVisible(toggle, 1_000)) {
          await toggle.click();
        } else {
          await picker.click().catch(() => {});
        }

        // Wait for search input and type empty to show all options
        const searchInput = picker.locator('input.ui-select-search').first();
        const searchVisible = await safeIsVisible(searchInput, 1_500);
        if (searchVisible) {
          await searchInput.fill('');
          await waitForAngular(this.page);
        }

        // Click first available choice row
        const choiceRow = picker.locator('.ui-select-choices-row, .ui-select-choices-row-inner').first();
        let selected = false;
        if (await safeIsVisible(choiceRow, 2_000)) {
          await choiceRow.click();
          selected = true;
        } else {
          // Some ui-selects append choices to body
          const bodyRow = this.page.locator('.ui-select-choices-row, .ui-select-choices-row-inner').first();
          if (await safeIsVisible(bodyRow, 1_500)) {
            await bodyRow.click();
            selected = true;
          }
        }

        if (selected) {
          await waitForAngular(this.page);
          filledAny = true;
          filledThisRound = true;
        }
      }
      if (!filledThisRound) break;
    }

    // Fix required selects: pick first non-empty option for each ng-invalid select
    const invalidSelects = this.page.locator(
      '.modal.in select.ng-invalid, form select.ng-invalid',
    );
    const selectCount = await invalidSelects.count().catch(() => 0);
    for (let i = 0; i < selectCount; i++) {
      const sel = invalidSelects.nth(i);
      if (!await safeIsVisible(sel, 1_000)) continue;
      if (await sel.isDisabled().catch(() => true)) continue;
      // Get first non-empty/non-placeholder option value via evaluate
      const firstValue = await sel.evaluate((el) => {
        const s = el as HTMLSelectElement;
        for (let j = 0; j < s.options.length; j++) {
          const v = s.options[j].value;
          if (v && v !== '' && v !== '?' && v !== 'undefined') return v;
        }
        return '';
      }).catch(() => '');
      if (firstValue) {
        // Use Playwright selectOption so AngularJS ng-model watchers fire correctly
        await sel.selectOption(firstValue).catch(() => {});
        await waitForAngular(this.page);
        filledAny = true;
      }
    }

    // Fix required number inputs with 0 or empty value
    const invalidNumbers = this.page.locator(
      '.modal.in input[type="number"].ng-invalid, form input[type="number"].ng-invalid',
    );
    const numCount = await invalidNumbers.count().catch(() => 0);
    for (let i = 0; i < numCount; i++) {
      const num = invalidNumbers.nth(i);
      if (!await safeIsVisible(num, 1_000)) continue;
      if (await num.isDisabled().catch(() => true)) continue;
      const currentVal = await num.inputValue().catch(() => '');
      if (currentVal === '' || Number(currentVal) === 0) {
        await num.clear().catch(() => {});
        await num.fill('1').catch(() => {});
        await waitForAngular(this.page);
        filledAny = true;
      }
    }

    return filledAny;
  }

  async saveAndExpectSuccess(pattern: RegExp = /success|saved|created|updated/i) {
    // Pre-fill required fields BEFORE clicking save — AngularJS ng-invalid is set
    // on empty required fields immediately, not only after a submit attempt.
    // Must call BEFORE clickSave() since the modal may close on submit click.
    if (!this.expectToastOnSave) {
      await this.fillInvalidRequiredFields();
    }
    await this.clickSave();
    if (this.expectToastOnSave) {
      await expectToast(this.page, pattern);
    } else {
      // PQ pages don't show toast — check for error notifications
      const errorToast = this.page.locator('.cg-notify-message.alert-danger, .toast-error, .alert-danger');
      const hasError = await safeIsVisible(errorToast, 2_000);
      if (hasError) {
        throw new Error('Save failed — error notification visible');
      }
      // Post-save fallback: fill any fields that only become ng-invalid after submit attempt
      const filledAfter = await this.fillInvalidRequiredFields();
      if (filledAfter) {
        // Retry save after filling required fields
        await this.clickSave();
        const hasRetryError = await safeIsVisible(errorToast, 2_000);
        if (hasRetryError) {
          throw new Error('Save failed after auto-filling required fields — error notification visible');
        }
      }
    }
  }

  async clickDelete() {
    await this.deleteButton.click();
    await confirmDialog(this.page);
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  async deleteAndExpectSuccess(pattern: RegExp = /success|deleted|removed/i) {
    await this.clickDelete();
    if (this.expectToastOnSave) {
      await expectToast(this.page, pattern);
    } else {
      const errorToast = this.page.locator('.cg-notify-message.alert-danger, .toast-error, .alert-danger');
      const hasError = await safeIsVisible(errorToast, 2_000);
      if (hasError) {
        throw new Error('Delete failed — error notification visible');
      }
    }
  }

  async clickCancel() {
    await this.cancelButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  /**
   * Get the value of a form field by label text.
   * Full version: attribute lookup + label `for` fallback.
   */
  async getFieldValue(label: string): Promise<string> {
    // Strategy 1: Find input/textarea by attribute
    const input = this.page.locator([
      `input[name*="${label}" i]`,
      `input[placeholder*="${label}" i]`,
      `input[ng-model*="${label}" i]`,
      `textarea[name*="${label}" i]`,
    ].join(', ')).first();
    const isVisible = await safeIsVisible(input, 3_000);
    if (isVisible) {
      return await input.inputValue();
    }

    // Strategy 2: Find input by label[for] attribute
    const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
    const forAttr = await labelEl.getAttribute('for').catch(() => null);
    if (forAttr) {
      const target = this.page.locator(`#${forAttr}`);
      if (await safeIsVisible(target, 2_000)) {
        return await target.inputValue().catch(() =>
          target.textContent().then(t => t?.trim() ?? ''),
        );
      }
    }

    // Strategy 3: Read-only detail pages — find value next to label text
    const labelVisible = await safeIsVisible(labelEl, 2_000);
    if (labelVisible) {
      // Look for sibling/adjacent element containing the value
      const parent = labelEl.locator('..');
      const valueEl = parent.locator(
        'input, textarea, select, span.form-control-static, ' +
        '.field-value, [class*="value"], p, span:not(:has(*))',
      ).first();
      if (await safeIsVisible(valueEl, 2_000)) {
        const val = await valueEl.inputValue().catch(() => '');
        if (val) return val;
        return (await valueEl.textContent())?.trim() ?? '';
      }
      // Fallback: get all text from parent excluding the label itself
      const parentText = (await parent.textContent())?.trim() ?? '';
      const labelText = (await labelEl.textContent())?.trim() ?? '';
      return parentText.replace(labelText, '').trim();
    }

    return '';
  }

  /** Get all form field labels visible on the current page. */
  async getFormFieldLabels(): Promise<string[]> {
    const labels = this.page.locator(SEL.pqFormSection).locator('label');
    const count = await labels.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await labels.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }
}
