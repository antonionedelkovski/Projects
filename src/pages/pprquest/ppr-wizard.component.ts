import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PRRQuest "New Problem" wizard — single-page modal form.
 *
 * Modal type: Bootstrap 3 modal (div.modal.fade.in) — NOT ngb-modal-window
 * Comboboxes: ui-select (AngularJS) — NOT ng-select
 *
 * Required fields (all on one page):
 *   - Title* (text input)
 *   - Problem category* (ui-select combobox)
 *   - Problem type* (ui-select combobox)
 *   - Responsible facility* (ui-select combobox)
 *   - Corrective Actions* (text input)
 *   - Problem description* (TinyMCE rich text editor — MUST use iframe typing, not API)
 *   - Reported date* (pre-filled)
 *
 * Non-required:
 *   - Problem profile (disabled/readonly)
 *   - Upload attachment (optional)
 *
 * Buttons: Submit, Cancel
 */
export class PPRWizardComponent {
  readonly page: Page;
  readonly modal: Locator;
  readonly saveButton: Locator;
  readonly closeButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.modal = page.locator(SEL.pprWizardModal).first();
    this.saveButton = this.modal.locator('button:has-text("Submit"), button:has-text("Save"), button[type="submit"]').first();
    this.closeButton = this.modal.locator('button:has-text("Cancel"), [aria-label="Close"], button.close, .btn-close, button:has-text("Close")').first();
  }

  /** Check if the wizard modal is open. */
  async isVisible(): Promise<boolean> {
    return safeIsVisible(this.modal, 5_000);
  }

  /**
   * Fill the single-page wizard form with all required fields.
   */
  async fillRequiredFields(data: { title?: string }) {
    // Wait for wizard content to render
    await this.modal.locator('input, select, .ui-select-container').first().waitFor({ state: 'visible', timeout: 10_000 });

    // Fill Title
    if (data.title) {
      const titleInput = this.page.locator(SEL.pprWizardTitleInput).first();
      if (await safeIsVisible(titleInput, 3_000)) {
        await titleInput.scrollIntoViewIfNeeded();
        await titleInput.fill(data.title);
      } else {
        // Fallback: first non-readonly text input
        const fallback = this.page.locator(SEL.pprWizardTitleFallback).first();
        await fallback.scrollIntoViewIfNeeded();
        await fallback.fill(data.title);
      }
    }

    // Fill all required ui-select comboboxes (Problem category, Problem type, Responsible facility)
    await this.autoFillRequiredComboboxes();

    // Fill Corrective Actions text input
    await this.fillCorrectiveActions();

    // Fill description via TinyMCE iframe typing (API doesn't update Angular model)
    await this.fillDescription('E2E automated test problem description');

    // Fill any remaining required text inputs that are empty
    await this.fillRemainingRequiredInputs();

    await waitForAngular(this.page);
  }

  /** Click Submit to save the wizard form. */
  async clickSave() {
    await this.scrollModalBody();
    const saveBtn = this.page.locator(SEL.pprWizardSubmit).first();
    await saveBtn.scrollIntoViewIfNeeded().catch(() => {});
    await saveBtn.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Dismiss the wizard modal + handle "Discard changes?" confirmation. */
  async dismiss() {
    const cancelBtn = this.page.locator(SEL.pprWizardCancel).first();
    if (await safeIsVisible(cancelBtn, 2_000)) {
      await cancelBtn.click();
    } else {
      const xBtn = this.page.locator(SEL.pprWizardCloseX).first();
      if (await safeIsVisible(xBtn, 2_000)) {
        await xBtn.click();
      }
    }
    // Handle "Discard changes?" confirmation if it appears
    const discardBtn = this.page.locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")').first();
    if (await safeIsVisible(discardBtn, 3_000)) {
      await discardBtn.click();
    }
    await this.modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
  }

  /** Extract visible validation error messages. */
  async getValidationErrors(): Promise<string[]> {
    const errors = this.page.locator(SEL.pprWizardErrors);
    const count = await errors.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await errors.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  /**
   * Fill the Corrective Actions text input.
   * This is a required text field discovered via form diagnostics.
   */
  private async fillCorrectiveActions() {
    const caInput = this.page.locator(SEL.pprWizardCorrectiveActions).first();
    if (await safeIsVisible(caInput, 3_000)) {
      await caInput.scrollIntoViewIfNeeded();
      await caInput.fill('E2E corrective action');
      console.log('[ppr-wizard] Corrective Actions filled');
    }
  }

  /**
   * Fill the Problem description field by typing into TinyMCE iframe.
   *
   * IMPORTANT: TinyMCE API (setContent/save) does NOT update the Angular model.
   * Must click into iframe body and type via keyboard to trigger proper events.
   */
  private async fillDescription(text: string) {
    // Find TinyMCE iframe inside the modal
    const tinyIframe = this.page.locator(SEL.pprWizardTinyIframe).first();
    if (await safeIsVisible(tinyIframe, 30_000)) {
      await tinyIframe.scrollIntoViewIfNeeded().catch(() => {});

      // Strategy 1: Click iframe and type via keyboard (preferred — triggers Angular model update)
      try {
        await tinyIframe.click({ timeout: 20_000 });
        await waitForAngular(this.page);
        await this.page.keyboard.type(text, { delay: 10 });
        await waitForAngular(this.page);
        console.log('[ppr-wizard] Description filled via iframe typing');
        return;
      } catch {
        console.log('[ppr-wizard] Iframe click failed, trying frame content');
      }

      // Strategy 2: Access the frame content directly
      try {
        const frame = tinyIframe.contentFrame();
        const body = frame.locator('body');
        await body.click();
        await body.fill(text);
        console.log('[ppr-wizard] Description filled via frame body');
        await waitForAngular(this.page);
        return;
      } catch {
        console.log('[ppr-wizard] Frame body fill failed, trying textarea fallback');
      }
    }

    // Fallback: try direct textarea
    const textarea = this.page.locator('.modal.in textarea[name="description"]').first();
    if (await safeIsVisible(textarea, 5_000)) {
      await textarea.scrollIntoViewIfNeeded().catch(() => {});
      await textarea.fill(text);
      await textarea.dispatchEvent('input');
      console.log('[ppr-wizard] Description filled via textarea (fallback)');
    } else {
      console.log('[ppr-wizard] WARNING: Could not fill description — no input found');
    }
  }

  /**
   * Fill any remaining required text/number inputs that are still empty and invalid.
   * Catches fields we may not have known about.
   */
  private async fillRemainingRequiredInputs() {
    const invalidInputs = this.page.locator(SEL.pprWizardInvalidRequired);
    const count = await invalidInputs.count();
    for (let i = 0; i < count; i++) {
      const input = invalidInputs.nth(i);
      const isVis = await input.evaluate(el => (el as HTMLElement).offsetParent !== null).catch(() => false);
      if (!isVis) continue;

      const name = await input.getAttribute('name').catch(() => '');
      const type = await input.getAttribute('type').catch(() => 'text');
      await input.scrollIntoViewIfNeeded().catch(() => {});

      if (type === 'number') {
        await input.fill('1');
      } else {
        await input.fill('E2E test value');
      }
      console.log(`[ppr-wizard] Filled remaining required input: ${name}`);
    }
  }

  /**
   * Auto-fill all visible required ui-select comboboxes.
   * Uses container-scoped locators to click the correct dropdown options.
   */
  private async autoFillRequiredComboboxes() {
    const modalEl = this.page.locator(SEL.pprWizardUiSelectContainers);
    const count = await modalEl.count();
    console.log(`[ppr-wizard] Found ${count} ui-select containers in modal`);

    for (let i = 0; i < count; i++) {
      const container = modalEl.nth(i);

      const state = await container.evaluate(el => ({
        hasValue: el.classList.contains('ng-not-empty'),
        isDisabled: el.classList.contains('ui-select-disabled') || el.querySelector('button[disabled]') !== null,
        isVisible: (el as HTMLElement).offsetParent !== null,
      })).catch(() => ({ hasValue: false, isDisabled: true, isVisible: false }));

      if (state.hasValue) continue;
      if (state.isDisabled) continue;
      if (!state.isVisible) continue;

      try {
        await this.fillSingleUiSelect(container, i);
      } catch (err) {
        console.log(`[ppr-wizard] Failed to fill ui-select #${i}: ${String(err).substring(0, 80)}`);
        await this.page.keyboard.press('Escape');
        await waitForAngular(this.page);
      }
    }
  }

  /**
   * Fill a single ui-select container:
   * 1. Click toggle → opens dropdown
   * 2. Type "a" into search → triggers AJAX option loading
   * 3. Click first option from WITHIN container (scoped to avoid stale options)
   */
  private async fillSingleUiSelect(container: Locator, index: number) {
    const toggle = container.locator('span.ui-select-toggle, [aria-label="Select box activate"], .selectize-input').first();
    await toggle.scrollIntoViewIfNeeded({ timeout: 5_000 });
    await toggle.click();
    await waitForAngular(this.page);

    // Type into search input to trigger AJAX option loading
    const searchInput = container.locator('input.ui-select-search').first();
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.pressSequentially('a', { delay: 50 });
      // AJAX load needs real time — wait for options to appear (QA server can be slow)
      await container.locator('.ui-select-choices-row').first()
        .waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});

      // If still no options, try clearing and typing a different letter
      const firstCheck = await container.locator('.ui-select-choices-row').count();
      if (firstCheck === 0) {
        await searchInput.clear();
        await searchInput.pressSequentially('e', { delay: 50 });
        await container.locator('.ui-select-choices-row').first()
          .waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
      }
    }

    // Click first option WITHIN this container
    const options = container.locator('.ui-select-choices-row');
    const optionCount = await options.count();

    if (optionCount > 0) {
      const optText = await options.first().textContent().catch(() => '');
      await options.first().click();
      await waitForAngular(this.page);
      const filled = await container.evaluate(el => el.classList.contains('ng-not-empty'));
      console.log(`[ppr-wizard] ui-select #${index}: selected "${optText?.trim().substring(0, 40)}", filled=${filled}`);
    } else {
      console.log(`[ppr-wizard] ui-select #${index}: no options found`);
      await this.page.keyboard.press('Escape');
      await waitForAngular(this.page);
    }
  }

  /** Scroll modal body to bottom to reveal any buttons below the fold. */
  private async scrollModalBody() {
    await this.page.evaluate(() => {
      const modal = document.querySelector('.modal.in');
      const scrollable = modal?.querySelector('.modal-body') || modal?.querySelector('.modal-content');
      scrollable?.scrollTo(0, scrollable.scrollHeight);
    }).catch(() => {});
    await waitForAngular(this.page);
  }
}
