import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';

/**
 * Upload Modal Component — encapsulates the Upload Document modal form.
 *
 * Extracted from DashboardPage to follow component-based POM architecture.
 */
export class UploadModalComponent {
  private readonly page: Page;

  /** Scoped locator for the active (visible) Bootstrap modal.
   * Uses .first() to target a single modal — the upload modal may have [modal-dialog-dragable]
   * which the whatsNew dismisser targets, so we scope to the first visible modal only.
   * The whatsNewDismisser auto-fixture handles What's New modals before each action.
   */
  private get activeModal() {
    return this.page.locator('.modal.in:visible, .modal.show:visible').first();
  }

  /** Scoped locator for the modal body inside the active modal. */
  private get activeModalBody() {
    return this.activeModal.locator(SEL.modalBody).first();
  }

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Re-registers the whatsNewDismisser locator handler after upload operations.
   * Called in finally blocks to restore the handler that was removed by
   * clickUploadDocument() to prevent interference with the upload modal.
   */
  async reregisterWhatsNewHandler() {
    const page = this.page;
    const whatsNewModal = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    // Remove any stale handler first (idempotent)
    await page.removeLocatorHandler(whatsNewModal).catch(() => {});
    await page.addLocatorHandler(whatsNewModal, async (overlay) => {
      const closeBtn = overlay.locator(
        'button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")',
      ).first();
      await closeBtn.click({ timeout: 3_000 }).catch(async () => {
        // Force-remove ONLY the What's New dragable modal (no form inputs).
        // NEVER remove dragable modals that contain form inputs — those are CRUD forms.
        await page.evaluate(() => {
          document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => {
            if (!el.querySelector('input[type="text"], input[type="number"], textarea')) {
              (el as HTMLElement).remove();
            }
          });
        }).catch(() => {});
      });
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
      // Clean up backdrop + modal-open ONLY if NO modals of any kind remain in the DOM.
      await page.evaluate(() => {
        const allModals = document.querySelectorAll('.modal');
        if (allModals.length === 0) {
          document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
          document.body.classList.remove('modal-open');
        }
      }).catch(() => {});
    });
  }

  /**
   * Opens a ui-select picker inside the upload modal, selects the first
   * real data choice (skips counter / "load more" rows).
   *
   * Optimised for speed: modal-open/body checks are done ONCE in fillAndSubmit,
   * choice selection uses a single page.evaluate() instead of per-row locator calls.
   */
  async pickFromModal(
    container: Locator,
    searchTerm?: string,
    choiceIndex = 0,
  ): Promise<boolean> {
    const page = this.page;

    // Scroll target into view & open the picker
    await container.scrollIntoViewIfNeeded();
    const toggle = container.locator('span.btn.form-control.ui-select-toggle').first();
    await toggle.click({ force: true }).catch(() => container.click({ force: true }));

    // Wait for dropdown to appear (short timeout — modal already loaded)
    await page.locator('.ui-select-choices:visible').first()
      .waitFor({ state: 'visible', timeout: 3_000 }).catch(() => {});

    // Type search term if provided (fast: 10ms delay per key)
    if (searchTerm) {
      const search = page.locator('input.ui-select-search:visible').first();
      if (await search.isVisible().catch(() => false)) {
        await search.clear();
        await search.pressSequentially(searchTerm, { delay: 10 });
        await page.locator('.ui-select-choices-row:visible').first()
          .waitFor({ state: 'visible', timeout: 3_000 }).catch(() => {});
      }
    }

    // Find and click the Nth valid choice in a SINGLE evaluate call
    // (avoids serial CDP round-trips per row)
    const clicked = await page.evaluate((targetIndex: number) => {
      const rows = document.querySelectorAll('.ui-select-choices-row');
      let validIndex = 0;
      for (const row of rows) {
        if (!(row as HTMLElement).offsetParent) continue; // skip hidden
        const t = (row.textContent ?? '').trim();
        const skip = /^\d+$/.test(t) || /^\d+\s*\/\s*\d+$/.test(t)
          || t.toLowerCase().includes('more') || t.length <= 1;
        if (!skip) {
          if (validIndex === targetIndex) {
            (row as HTMLElement).click();
            return true;
          }
          validIndex++;
        }
      }
      return false;
    }, choiceIndex);

    if (clicked) {
      await page.locator('.ui-select-choices:visible').first()
        .waitFor({ state: 'hidden', timeout: 2_000 }).catch(() => {});
    } else {
      await page.keyboard.press('Tab');
    }

    return clicked;
  }

  /**
   * Picks from a ui-select dropdown with a single retry.
   * Handles AngularJS dependent dropdowns where options may load asynchronously.
   */
  private async pickRequired(container: Locator, searchTerm?: string, choiceIndex = 0): Promise<boolean> {
    let picked = await this.pickFromModal(container, searchTerm, choiceIndex);
    if (!picked) {
      // Brief wait for async data to load, then retry once
      await this.page.waitForTimeout(1_500);
      picked = await this.pickFromModal(container, searchTerm, choiceIndex);
    }
    return picked;
  }

  /**
   * Fills all empty single-select ui-select dropdowns in the current modal.
   * Uses DOM-based approach to avoid Playwright locator handler interference.
   */
  private async fillAllEmptyUiSelects(page: Page): Promise<number> {
    let filled = 0;
    // Keep filling until no more empty selects remain (max 10 iterations for safety)
    for (let i = 0; i < 10; i++) {
      const opened = await page.evaluate(() => {
        const modal = document.querySelector('.modal.in, .modal.show');
        if (!modal) return false;
        // Find the FIRST empty ui-select (has visible placeholder)
        for (const container of Array.from(modal.querySelectorAll('.ui-select-container'))) {
          if (!(container as HTMLElement).offsetParent) continue;
          const ph = container.querySelector('.ui-select-placeholder');
          if (!ph || !(ph as HTMLElement).offsetParent) continue;
          // Check it's a single-select (not multi-select)
          if (container.classList.contains('ui-select-multiple')) continue;
          const toggle = container.querySelector(
            'span.btn.form-control.ui-select-toggle, .ui-select-toggle',
          );
          if (toggle) {
            (toggle as HTMLElement).click();
            return true;
          }
        }
        return false;
      });
      if (!opened) break;

      // Wait for dropdown choices to appear
      await page.locator('.ui-select-choices-row:visible').first()
        .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});

      // Click the first valid choice
      const picked = await page.evaluate(() => {
        const rows = document.querySelectorAll('.ui-select-choices-row');
        for (const row of rows) {
          if (!(row as HTMLElement).offsetParent) continue;
          const t = (row.textContent ?? '').trim();
          if (t.length > 1 && !/^\d+$/.test(t) && !/^\d+\s*\/\s*\d+$/.test(t)
            && !t.toLowerCase().includes('more')) {
            (row as HTMLElement).click();
            return true;
          }
        }
        return false;
      });
      if (picked) filled++;
      await page.waitForTimeout(500);
    }
    return filled;
  }

  /**
   * Fills the Upload Document modal form and submits it.
   * Returns the HTTP status of the upload POST, or 0 on failure.
   *
   * @param filePath - Path to the file to upload
   * @param overrides - Optional overrides for testing:
   *   - title: Custom document title (default: auto-generated)
   *   - skipRequiredField: Name of a required field to skip (for negative testing).
   *     Valid values: 'title', 'profile', 'docType', 'department', 'referenceNumber',
   *     'retention', 'hardCopy', 'owner', 'file'
   *   - profileIndex: Index of the profile to select (0-based, default: 0).
   *     Useful for cycling through profiles to find one with approval workflows.
   */
  async fillAndSubmit(
    filePath: string,
    overrides?: { title?: string; skipRequiredField?: string; profileIndex?: number; profileName?: string; submitTimeout?: number },
  ): Promise<number> {
    const page = this.page;
    const uniqueId = Date.now();
    const skip = overrides?.skipRequiredField;

    // Wait for the upload modal body to fully render.
    await expect(this.activeModalBody).toBeVisible({ timeout: 30_000 });

    // Match rows by label text — the form uses <div> elements for labels (not <label> tags),
    // so use hasText to match any row containing the label text in its subtree.
    const getRow = (label: string) =>
      this.activeModal.locator('.modal-body .row, .modal-body .form-group')
        .filter({ hasText: label })
        .first();

    // 1. Title — use multiple selectors for resilience
    if (skip !== 'title') {
      const titleInput = this.activeModal.locator('input[name="title"]')
        .or(this.activeModal.getByLabel('Title'))
        .first();
      await titleInput.waitFor({ state: 'visible', timeout: 15_000 });
      await titleInput.fill(overrides?.title ?? `E2E-Upload-${uniqueId}`);
    }

    // 2. Document profile (left column of combined row)
    if (skip !== 'profile') {
      const profileRow = getRow('Document profile');
      const profilePicker = profileRow.locator('[class*="col-"]').first().locator('.ui-select-container').first();
      await this.pickRequired(profilePicker, overrides?.profileName, overrides?.profileIndex ?? 0);
    }

    // 3. Document Type (options load after Profile is chosen).
    // "Document profile" and "Document Type" share the same .row container,
    // so Playwright's hasText/getRow can't distinguish them reliably.
    // Use page.evaluate() to find the label's parent column and its ui-select directly.
    if (skip !== 'docType') {
      // Brief wait for Document Type options to load after Profile selection
      await page.waitForTimeout(1_000);

      // DOM-based: find the "Document Type" label, navigate to parent, open its ui-select
      const docTypeOpened = await page.evaluate(() => {
        const modal = document.querySelector('.modal.in, .modal.show');
        if (!modal) return false;
        // Find elements whose own text (not descendants) contains "Document Type"
        for (const el of modal.querySelectorAll('div, span, label')) {
          const ownText = Array.from(el.childNodes)
            .filter(n => n.nodeType === Node.TEXT_NODE)
            .map(n => n.textContent ?? '')
            .join('');
          if (!/Document Type/i.test(ownText)) continue;
          // Navigate to parent container and find the ui-select toggle
          const parent = el.parentElement;
          if (!parent) continue;
          const uiSelect = parent.querySelector('.ui-select-container');
          if (!uiSelect || !(uiSelect as HTMLElement).offsetParent) continue;
          const toggle = uiSelect.querySelector(
            'span.btn.form-control.ui-select-toggle, .ui-select-toggle, span.btn.form-control',
          );
          if (toggle) {
            (toggle as HTMLElement).click();
            return true;
          }
        }
        return false;
      });

      if (docTypeOpened) {
        // Wait for dropdown choices to appear
        await page.locator('.ui-select-choices-row:visible').first()
          .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
        // Click the first valid choice via DOM
        await page.evaluate(() => {
          const rows = document.querySelectorAll('.ui-select-choices-row');
          for (const row of rows) {
            if (!(row as HTMLElement).offsetParent) continue;
            const t = (row.textContent ?? '').trim();
            if (t.length > 1 && !/^\d+$/.test(t) && !/^\d+\s*\/\s*\d+$/.test(t)
              && !t.toLowerCase().includes('more')) {
              (row as HTMLElement).click();
              return;
            }
          }
        });
        await page.waitForTimeout(500);
      } else {
        // Fallback: find first visible ui-select with a placeholder
        const fallbackPicked = await page.evaluate(() => {
          const modal = document.querySelector('.modal.in, .modal.show');
          if (!modal) return false;
          for (const container of modal.querySelectorAll('.ui-select-container')) {
            if (!(container as HTMLElement).offsetParent) continue;
            const ph = container.querySelector('.ui-select-placeholder');
            if (!ph || !(ph as HTMLElement).offsetParent) continue;
            const toggle = container.querySelector(
              'span.btn.form-control.ui-select-toggle, .ui-select-toggle',
            );
            if (toggle) {
              (toggle as HTMLElement).click();
              return true;
            }
          }
          return false;
        });
        if (fallbackPicked) {
          await page.locator('.ui-select-choices-row:visible').first()
            .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
          await page.evaluate(() => {
            const rows = document.querySelectorAll('.ui-select-choices-row');
            for (const row of rows) {
              if (!(row as HTMLElement).offsetParent) continue;
              const t = (row.textContent ?? '').trim();
              if (t.length > 1 && !/^\d+$/.test(t)) {
                (row as HTMLElement).click();
                return;
              }
            }
          });
          await page.waitForTimeout(500);
        }
      }
    }

    // 3b. Facility — required on qa-auto's upload form (absent on portalqa).
    // Use first option as default (typically a per-tenant placeholder).
    const facilityRow = getRow('Facility');
    if (await safeIsVisible(facilityRow.locator('.ui-select-container').first(), 1_500)) {
      await this.pickRequired(facilityRow.locator('.ui-select-container').first());
    }

    // 4. Department.
    // qa-auto auto-populates Department after Document Type selection. Only
    // pick a value if the ui-select is still empty after the auto-populate.
    if (skip !== 'department') {
      const deptContainer = getRow('Department').locator('.ui-select-container').first();
      const alreadyFilled = await deptContainer
        .evaluate((el) => el.classList.contains('ng-not-empty'))
        .catch(() => false);
      if (!alreadyFilled) {
        await this.pickRequired(deptContainer);
      }
    }

    // 5. Reference Number (enabled after Document Type is selected).
    // qa-auto auto-populates this — preserve the auto-populated value if any.
    if (skip !== 'referenceNumber') {
      const refInput = this.activeModal.locator('input[name="referenceNumber"]:visible').first();
      await refInput.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
      const enabled = await refInput.isEnabled().catch(() => false);
      if (enabled) {
        const existing = (await refInput.inputValue().catch(() => '')) ?? '';
        if (!existing.trim()) {
          await refInput.fill(`REF-${uniqueId}`);
        }
      }
    }

    // 7. Revision
    const revInput = this.activeModal.locator('input[name="revision"]');
    if (await revInput.isVisible() && !(await revInput.isDisabled())) {
      const val = await revInput.inputValue();
      if (!val) await revInput.fill('1.0');
    }

    // 8. Retention Category (may not exist on all profiles)
    if (skip !== 'retention') {
      const retentionContainer = getRow('Retention Category').locator('.ui-select-container').first();
      if (await safeIsVisible(retentionContainer, 3_000)) {
        await this.pickRequired(retentionContainer);
      }
    }

    // 9. Hard Copy Locations
    if (skip !== 'hardCopy') {
      const hardCopyContainer = getRow('Hard Copy Locations').locator('.ui-select-container').first();
      if (await safeIsVisible(hardCopyContainer, 3_000)) {
        await this.pickRequired(hardCopyContainer);
      }
    }

    // 10. Document owner. qa-auto auto-populates this after Document Type;
    // preserve auto-populated value rather than overwriting it.
    if (skip !== 'owner') {
      const ownerPicker = getRow('Document owner').or(getRow('Document Owner')).locator('.ui-select-container').first();
      const ownerFilled = await ownerPicker
        .evaluate((el) => el.classList.contains('ng-not-empty'))
        .catch(() => false);
      if (!ownerFilled) {
        let picked = await this.pickRequired(ownerPicker);
        if (!picked) {
          picked = await this.pickRequired(ownerPicker, 'a');
        }
      }
    }

    // 10b. Date Created (qa-auto-only required datepicker — absent on portalqa).
    // qa-auto auto-populates this after Document Type. Only fill if empty.
    const dateCreatedRow = getRow('Date Created');
    const dpInput = dateCreatedRow.locator('input[name^="datepicker_"]').first();
    if (await safeIsVisible(dpInput, 1_500)) {
      const existingDate = (await dpInput.inputValue().catch(() => '')) ?? '';
      if (!existingDate.trim()) {
        const today = new Date();
        const dateStr = `${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`;
        await dpInput.click().catch(() => {});
        await dpInput.fill('').catch(() => {});
        await dpInput.type(dateStr, { delay: 20 }).catch(() => {});
        await dpInput.press('Tab').catch(() => {});
      }
    }

    // 11. Attach file. qa-auto's "Upload Document" widget uses an ng-file-upload
      // pseudo-button which proxies to a hidden <input type="file">. Make the
      // input visible briefly so setInputFiles can target it reliably, then
      // dispatch a `change` event to trigger ng-file-upload's handler.
    if (skip !== 'file' && filePath) {
      const fileInput = this.activeModal.locator('input[type="file"]').last();
      await fileInput.evaluate((el) => {
        const inp = el as HTMLInputElement;
        inp.style.display = 'block';
        inp.style.opacity = '1';
        inp.style.position = 'static';
        inp.removeAttribute('disabled');
      }).catch(() => {});
      await fileInput.setInputFiles(filePath);
      await fileInput.evaluate((el) => {
        (el as HTMLInputElement).dispatchEvent(new Event('change', { bubbles: true }));
        return (el as HTMLInputElement).files?.length ?? 0;
      });
      // Wait for the upload to register in the widget (file row should appear).
      await page.waitForTimeout(1_500);
    }

    // Close any open dropdowns by clicking the modal header area
    const modalHeader = this.activeModal.locator('.modal-header').first();
    if (await modalHeader.isVisible().catch(() => false)) {
      await modalHeader.click({ position: { x: 10, y: 10 } }).catch(() => {});
      await page.waitForTimeout(300);
    }

    // Submit — wizard step 1 uses "Save" button
    const submitBtn = this.activeModal.locator('button[type="submit"], button:has-text("Save"):not(:has-text("Save and close"))').first();

    // Passively capture the upload POST status via an event listener.
    // This avoids the race-condition of Promise.race + waitForResponse:
    // if the response filter missed the POST URL, the waitForResponse
    // timeout would reject first and shadow a still-pending modal-close.
    let capturedStatus: number | null = null;
    const onResponse = (resp: { request(): { method(): string }; url(): string; status(): number }) => {
      if (resp.request().method() !== 'POST') return;
      const url = resp.url();
      if (/\/Get[A-Z]/i.test(url)) return;
      if (/document|upload|draft/i.test(url)) {
        capturedStatus = resp.status();
      }
    };
    page.on('response', onResponse);

    try {
      await submitBtn.scrollIntoViewIfNeeded();
      await submitBtn.click();

      // Handle wizard steps 2+ (multi-step upload wizard in QA app).
      // After clicking step 1's "Save" button, the modal may:
      //   (a) Stay open — wizard advances to step 2 within the same modal
      //   (b) Briefly fade out/in during step transition (caught as "hidden")
      //   (c) Close — app redirects to document detail page with "Continue wizard form"
      // Wait for the POST response and then check modal state to avoid false "hidden" detections.
      const fs2 = await import('fs');
      await page.waitForTimeout(3_000); // Wait for save POST + modal transition animation
      let quickClosed = !(await this.activeModal.isVisible().catch(() => false));
      fs2.appendFileSync('.test-data/wizard-debug.log',
        `${new Date().toISOString()} quickClosed=${quickClosed} skip=${skip}\n`);

      // If modal appears closed, double-check by waiting a bit more (AngularJS digest)
      if (quickClosed && !skip) {
        await page.waitForTimeout(2_000);
        quickClosed = !(await this.activeModal.isVisible().catch(() => false));
        fs2.appendFileSync('.test-data/wizard-debug.log',
          `${new Date().toISOString()} quickClosed after recheck=${quickClosed}\n`);
      }

      // Case (c): Modal truly closed → click "Continue wizard form" to re-open wizard
      if (quickClosed && !skip) {
        const continueBtn = page.locator('a:has-text("Continue wizard form"), button:has-text("Continue wizard form")').first();
        const hasContinue = await continueBtn.isVisible().catch(() => false);
        fs2.appendFileSync('.test-data/wizard-debug.log',
          `${new Date().toISOString()} hasContinueBtn=${hasContinue} url=${page.url()}\n`);
        if (hasContinue) {
          // Use force:true to bypass any overlay issues
          await continueBtn.click({ force: true });
          await page.waitForTimeout(3_000);
          // Check if modal opened (with broader selector)
          const modalNow = await page.locator('.modal:visible').first().isVisible().catch(() => false);
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} modalAfterContinue=${modalNow}\n`);
          if (modalNow) {
            quickClosed = false;
            await page.waitForTimeout(1_500);
          }
        }
      }

      if (!quickClosed && !skip) {
        // Modal still open — wizard step 2+ ("Additional Fields").
        // Advance through ALL remaining steps with "Next" → "Finish" on the last step.
        // "Save and close" exits early and leaves wizard incomplete ("Continue wizard form").
        await page.waitForTimeout(1_500);

        let previousHeading = '';
        let stuckCount = 0;
        const maxSteps = 10; // Safety limit
        for (let step = 2; step <= maxSteps; step++) {
          const modalVisible = await this.activeModal.isVisible().catch(() => false);
          if (!modalVisible) break;

          // Snapshot current form state for debugging and stuck detection
          const formState = await page.evaluate(() => {
            const modal = document.querySelector('.modal.in, .modal.show');
            if (!modal) return { buttons: [] as string[], emptySelects: 0, heading: '', validation: [] as string[] };
            const buttons = Array.from(modal.querySelectorAll('button'))
              .filter(b => (b as HTMLElement).offsetParent)
              .map(b => (b.textContent ?? '').trim()).filter(t => t.length > 0);
            const emptySelects = Array.from(modal.querySelectorAll('.ui-select-container'))
              .filter(c => (c as HTMLElement).offsetParent && c.querySelector('.ui-select-placeholder')
                && !c.classList.contains('ui-select-multiple')).length;
            const heading = (modal.querySelector('.modal-header h4, .modal-header h3, .modal-title') as HTMLElement)?.innerText?.trim() ?? '';
            const validation = Array.from(modal.querySelectorAll('.text-danger, .has-error, .validation-error'))
              .filter(el => (el as HTMLElement).offsetParent)
              .map(el => (el.textContent ?? '').trim())
              .filter(t => t.length > 1 && t !== '*');
            return { buttons, emptySelects, heading, validation };
          });
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} step=${step} heading="${formState.heading}" emptySelects=${formState.emptySelects}\n` +
            `  buttons: ${JSON.stringify(formState.buttons)}\n` +
            `  validation: ${JSON.stringify(formState.validation)}\n`);

          // Detect if stuck on same step (same heading = form didn't change)
          if (formState.heading === previousHeading && previousHeading !== '') {
            stuckCount++;
            if (stuckCount >= 3) {
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} STUCK on "${formState.heading}" — using "Save and close" to exit\n`);
              await page.evaluate(() => {
                const modal = document.querySelector('.modal.in, .modal.show');
                if (!modal) return;
                const btn = Array.from(modal.querySelectorAll('button'))
                  .find(b => /save and close/i.test((b.textContent ?? '').trim()));
                if (btn) (btn as HTMLElement).click();
              });
              await page.waitForTimeout(3_000);
              // Handle confirmation dialog if it appears
              await page.evaluate(() => {
                const modal = document.querySelector('.modal.in, .modal.show');
                if (!modal) return;
                const btn = Array.from(modal.querySelectorAll('button'))
                  .find(b => /confirm/i.test((b.textContent ?? '').trim()));
                if (btn) (btn as HTMLElement).click();
              });
              await this.activeModal.waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => {});
              break;
            }
          } else {
            stuckCount = 0;
          }
          previousHeading = formState.heading;

          // Debug: log empty select structure to diagnose why fillAllEmptyUiSelects may fail
          if (formState.emptySelects > 0) {
            const selectInfo = await page.evaluate(() => {
              const modal = document.querySelector('.modal.in, .modal.show');
              if (!modal) return [];
              return Array.from(modal.querySelectorAll('.ui-select-container'))
                .filter(c => (c as HTMLElement).offsetParent
                  && c.querySelector('.ui-select-placeholder')
                  && !c.classList.contains('ui-select-multiple'))
                .map(c => ({
                  cls: c.className.substring(0, 80),
                  hasToggle: !!c.querySelector('span.btn.form-control.ui-select-toggle, .ui-select-toggle'),
                  firstChild: c.children[0] ? `<${c.children[0].tagName} class="${c.children[0].className?.substring(0, 60)}">` : 'none',
                  snippet: (c as HTMLElement).innerHTML.substring(0, 150),
                }));
            });
            fs2.appendFileSync('.test-data/wizard-debug.log',
              `${new Date().toISOString()} step=${step} selectInfo: ${JSON.stringify(selectInfo)}\n`);
          }

          // Fill all empty single-select ui-select dropdowns
          const filled = await this.fillAllEmptyUiSelects(page);

          // Fill empty required text inputs using Playwright's fill() method.
          // This properly triggers AngularJS ng-model bindings (unlike native value setter).
          // Fill each empty text input/textarea using Playwright's fill().
          // Process inputs and textareas separately for better targeting.
          let textsFilled = 0;

          // Fill empty text inputs (not search, not date)
          const textInputs = this.activeModal.locator(
            'input[type="text"]:visible:not([disabled]):not([readonly]):not(.ui-select-search)',
          );
          for (let i = 0; i < await textInputs.count(); i++) {
            const input = textInputs.nth(i);
            const val = await input.inputValue().catch(() => '');
            if (val.trim()) continue;
            const name = await input.getAttribute('name').catch(() => '') ?? '';
            if (/date|picker|calendar|search/i.test(name)) continue;
            const hasDateAddon = await input.locator('..').locator('.input-group-addon').count().catch(() => 0);
            if (hasDateAddon > 0) continue;
            await input.fill(`E2E-Auto-${Date.now()}`).catch(() => {});
            textsFilled++;
          }

          // Fill empty textareas
          const textareas = this.activeModal.locator(
            'textarea:visible:not([disabled]):not([readonly])',
          );
          for (let i = 0; i < await textareas.count(); i++) {
            const ta = textareas.nth(i);
            const val = await ta.inputValue().catch(() => '');
            if (val.trim()) continue;
            await ta.fill(`E2E-Auto-Description-${Date.now()}`).catch(() => {});
            textsFilled++;
          }

          // Handle radio buttons — select first option in each unchecked group
          const radiosFilled = await page.evaluate(() => {
            const modal = document.querySelector('.modal.in, .modal.show');
            if (!modal) return 0;
            let count = 0;
            const groups = new Set<string>();
            for (const radio of Array.from(modal.querySelectorAll('input[type="radio"]'))) {
              const r = radio as HTMLInputElement;
              if (!r.offsetParent || r.disabled) continue;
              const name = r.name || r.getAttribute('ng-model') || '';
              if (!name || groups.has(name)) continue;
              // Check if any radio in this group is already selected
              const groupRadios = Array.from(modal.querySelectorAll(`input[type="radio"][name="${r.name}"]`)) as HTMLInputElement[];
              const anyChecked = groupRadios.some(gr => gr.checked);
              if (anyChecked) { groups.add(name); continue; }
              // Select first visible radio in this group
              r.click();
              groups.add(name);
              count++;
            }
            return count;
          });

          // NOTE: Do NOT check unchecked checkboxes on wizard steps.
          // Checking random checkboxes can enable new required fields that block advancement.
          // Only check checkboxes in the document picker modal (handled separately).
          const checksFilled = 0;

          // Handle native <select> elements with no value selected
          const nativeSelectsFilled = await page.evaluate(() => {
            const modal = document.querySelector('.modal.in, .modal.show');
            if (!modal) return 0;
            let count = 0;
            for (const sel of Array.from(modal.querySelectorAll('select'))) {
              const s = sel as HTMLSelectElement;
              if (!s.offsetParent || s.disabled) continue;
              // Skip if already has a non-empty value
              if (s.value && s.value !== '' && s.selectedIndex > 0) continue;
              // Select first non-empty option
              for (let i = 1; i < s.options.length; i++) {
                if (s.options[i].value && s.options[i].value !== '') {
                  s.value = s.options[i].value;
                  s.selectedIndex = i;
                  s.dispatchEvent(new Event('change', { bubbles: true }));
                  count++;
                  break;
                }
              }
            }
            return count;
          });

          // Force AngularJS to process changes (digest cycle)
          if (textsFilled > 0 || radiosFilled > 0 || checksFilled > 0 || nativeSelectsFilled > 0) {
            await page.evaluate(() => {
              try {
                const el = document.querySelector('[ng-app]');
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                if (el) (window as any).angular?.element(el).injector().get('$rootScope').$apply();
              } catch { /* ignore */ }
            });
            await page.waitForTimeout(500);
          }

          // Fill empty multi-select ui-selects (single-selects handled above).
          // Some wizard steps have multi-select pickers for related documents.
          for (let ms = 0; ms < 5; ms++) {
            const msOpened = await page.evaluate(() => {
              const modal = document.querySelector('.modal.in, .modal.show');
              if (!modal) return false;
              for (const container of Array.from(modal.querySelectorAll('.ui-select-container.ui-select-multiple'))) {
                if (!(container as HTMLElement).offsetParent) continue;
                if (container.querySelectorAll('.ui-select-match-item').length > 0) continue;
                const search = container.querySelector('input.ui-select-search');
                if (search && (search as HTMLElement).offsetParent) {
                  (search as HTMLElement).click();
                  return true;
                }
              }
              return false;
            });
            if (!msOpened) break;
            await page.waitForTimeout(1_000);
            await page.evaluate(() => {
              const rows = document.querySelectorAll('.ui-select-choices-row');
              for (const row of rows) {
                if (!(row as HTMLElement).offsetParent) continue;
                const t = (row.textContent ?? '').trim();
                if (t.length > 1 && !/^\d+$/.test(t) && !t.toLowerCase().includes('more')) {
                  (row as HTMLElement).click();
                  return;
                }
              }
            });
            await page.waitForTimeout(500);
          }

          // Handle "Select Document/s" buttons on Impact analysis steps.
          // The picker opens as a full-page overlay with checkboxes + per-row "Select" buttons.
          // IMPORTANT: The picker's CONFIRM button is "Submit" (not per-row "Select").
          // Flow: click "Select Document/s" → check checkbox → click picker "Submit" → close picker.
          if (/impact analysis/i.test(formState.heading) && !/justification/i.test(formState.heading)) {
            // Check if there are already selected documents (table with entries below "Affected documents")
            const hasAffectedDocs = await page.evaluate(() => {
              const modal = document.querySelector('.modal.in, .modal.show');
              if (!modal) return false;
              const text = modal.textContent ?? '';
              return /showing \d+ to \d+ of \d+ entries/i.test(text);
            });
            if (!hasAffectedDocs) {
              const clickedSelectDocs = await page.evaluate(() => {
                const modal = document.querySelector('.modal.in, .modal.show');
                if (!modal) return false;
                const btns = Array.from(modal.querySelectorAll('button, a.btn'))
                  .filter(b => (b as HTMLElement).offsetParent && /select document/i.test((b.textContent ?? '').trim()));
                if (btns.length > 0) { (btns[0] as HTMLElement).click(); return true; }
                return false;
              });
              if (clickedSelectDocs) {
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} clicked "Select Document/s"\n`);
                await page.waitForTimeout(3_000);
                // Check first unchecked checkbox to mark a document
                await page.evaluate(() => {
                  const cbs = Array.from(document.querySelectorAll('input[type="checkbox"]'))
                    .filter(cb => (cb as HTMLElement).offsetParent && !(cb as HTMLInputElement).checked);
                  if (cbs.length > 0) (cbs[0] as HTMLInputElement).click();
                });
                await page.waitForTimeout(1_000);
                // Close picker with its "Submit" button (NOT per-row "Select" buttons).
                // The picker's Submit appears first in DOM, before the wizard's buttons.
                await page.evaluate(() => {
                  const btns = Array.from(document.querySelectorAll('button, a.btn'))
                    .filter(b => (b as HTMLElement).offsetParent);
                  const submit = btns.find(b => /^submit$/i.test((b.textContent ?? '').trim()));
                  if (submit) (submit as HTMLElement).click();
                });
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} picker closed with Submit\n`);
                await page.waitForTimeout(3_000);
              }
            } else {
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} already has affected documents — skipping picker\n`);
            }
          }

          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} step=${step} uiSelects=${filled} texts=${textsFilled} radios=${radiosFilled} checks=${checksFilled} nativeSelects=${nativeSelectsFilled}\n`);
          await page.waitForTimeout(500);

          // qa-auto Approval CONFIRMATION step: signature is "Add stage" +
          // "Request Approval" + validation "Approvers for dynamic approval".
          // Pick the first available approver in any required-approvers picker
          // before clicking the progress button (else "Save and close" is the
          // only option and it leaves the doc in "Continue wizard form" state).
          const isApprovalConfirmation =
            formState.buttons.some((b) => /Add stage/i.test(b)) &&
            formState.buttons.some((b) => /Request Approval/i.test(b));
          if (isApprovalConfirmation) {
            // Approvers on qa-auto's CONFIRMATION step is a TYPEAHEAD text
            // input (not a .ui-select-container). Find the input scoped to the
            // "Stage # N" section's "Approvers *" label, focus it, type the
            // admin user (isoadmin), wait for the dropdown, then click the
            // first matching choice.
            const approverInputName = await page.evaluate(() => {
              const modal = document.querySelector('.modal.in, .modal.show');
              if (!modal) return '';
              // Find label whose text begins with "Approvers"
              const labels = Array.from(modal.querySelectorAll('label, .control-label, .field-label, span, div'));
              const approverLabel = labels.find((l) => {
                const ownText = Array.from(l.childNodes)
                  .filter((n) => n.nodeType === Node.TEXT_NODE)
                  .map((n) => n.textContent ?? '')
                  .join('').trim();
                return /^Approvers?\b/i.test(ownText) && ownText.length < 60;
              });
              if (!approverLabel) return '';
              // Search forward in DOM for the next visible text/search input.
              const root = approverLabel.parentElement?.parentElement ?? approverLabel.parentElement;
              if (!root) return '';
              const inputs = Array.from(root.querySelectorAll<HTMLInputElement>(
                'input[type="text"]:not([readonly]):not([disabled]), input[type="search"]:not([readonly]):not([disabled])',
              ));
              const target = inputs.find((i) => i.offsetParent !== null && !i.classList.contains('ui-select-focusser'));
              if (!target) return '';
              target.focus();
              target.scrollIntoView({ block: 'center' });
              return target.getAttribute('name') ?? target.id ?? 'approver-input';
            });
            if (approverInputName) {
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} found approver input "${approverInputName}"\n`);
              await page.keyboard.type(process.env.DQ_ADMIN_USERNAME ?? 'isoadmin', { delay: 50 });
              await page.waitForTimeout(1_500);
              const choicePicked = await page.evaluate(() => {
                // ng-tags-input renders suggestions as .suggestion-list .suggestion-item or similar.
                const candidates = Array.from(document.querySelectorAll(
                  '.suggestion-item, .suggestion-list li, .typeahead .dropdown-menu li, .ui-select-choices-row, [role="option"]',
                ));
                const visible = candidates.find((c) => (c as HTMLElement).offsetParent);
                if (visible) {
                  (visible as HTMLElement).click();
                  return true;
                }
                return false;
              });
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} approver suggestion clicked: ${choicePicked}\n`);
              await page.waitForTimeout(500);
            }
          }

          // Close any open dropdowns before clicking wizard button
          const hdr = this.activeModal.locator('.modal-header').first();
          if (await hdr.isVisible().catch(() => false)) {
            await hdr.click({ position: { x: 10, y: 10 } }).catch(() => {});
            await page.waitForTimeout(300);
          }

          // Click wizard progression button.
          // Priority: Next (advance) > Finish (complete) > Submit (last step) > Confirm (dialog)
          // IMPORTANT: Use Playwright's .click() (not native DOM click) for Submit/Finish
          // to properly trigger AngularJS form submission handlers.
          let clickedBtn = '';
          const hasNext = formState.buttons.some(b => /\bnext\b/i.test(b));
          if (hasNext) {
            // "Next" — use native click (fast, no form submission needed)
            clickedBtn = await page.evaluate(() => {
              const modal = document.querySelector('.modal.in, .modal.show');
              if (!modal) return '';
              const btn = Array.from(modal.querySelectorAll('button, a.btn'))
                .filter(b => (b as HTMLElement).offsetParent)
                .find(b => /\bnext\b/i.test((b.textContent ?? '').trim()));
              if (btn) { (btn as HTMLElement).click(); return (btn.textContent ?? '').trim(); }
              return '';
            });
          } else {
            // Submit/Finish/Save — qa-auto uses "Save" (NOT "Save and close")
            // to advance wizard parts. Find a visible button whose trimmed text
            // matches one of these labels exactly via JS evaluate (Playwright's
            // :text-is pseudo proved unreliable here).
            const clicked = await page.evaluate(() => {
              const modal = document.querySelector('.modal.in, .modal.show');
              if (!modal) return '';
              // Try Request Approval before generic Submit/Finish so the
              // qa-auto CONFIRMATION step transitions the doc into a usable
              // submitted-for-approval state instead of "Save and close" which
              // leaves it as an incomplete wizard.
              const targets = ['Request Approval', 'Submit', 'Finish', 'Confirm', 'Save'];
              for (const target of targets) {
                const btn = Array.from(modal.querySelectorAll('button, a.btn'))
                  .find((b) => {
                    const el = b as HTMLElement;
                    if (!el.offsetParent) return false;
                    if ((el as HTMLButtonElement).disabled) return false;
                    const txt = (el.textContent ?? '').trim();
                    return txt === target;
                  });
                if (btn) {
                  (btn as HTMLElement).click();
                  return target;
                }
              }
              return '';
            });
            if (clicked) {
              clickedBtn = clicked;
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} clicked exact-text "${clicked}"\n`);
              await page.waitForTimeout(2_000);
            }
          }
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} step=${step} clickedBtn="${clickedBtn}"\n`);
          if (!clickedBtn) {
            // No Next/Finish/Submit/Confirm found — try "Save and close" as last resort
            await this.activeModal.locator('button:has-text("Save and close")').first()
              .click().catch(() => {});
          }

          // Wait for step transition: modal may briefly fade out then reappear with next step.
          // Don't use waitFor(hidden) — it catches the brief fade between steps.
          await page.waitForTimeout(3_000);
          // Double-check: if modal is gone, wait a bit more to confirm it's truly done
          if (!(await this.activeModal.isVisible().catch(() => false))) {
            await page.waitForTimeout(2_000);
          }
        }

        const finalModal = await this.activeModal.isVisible().catch(() => false);
        fs2.appendFileSync('.test-data/wizard-debug.log',
          `${new Date().toISOString()} WIZARD DONE — modal still visible: ${finalModal}\n`);

        // After wizard completes, check for "Continue wizard form" and re-enter if needed.
        if (!finalModal) {
          await page.waitForTimeout(1_500);
          await page.waitForLoadState('networkidle').catch(() => {});
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} Post-wizard URL: ${page.url()}\n`);
        }
      }

      // After wizard modal closes, check if "Continue wizard form" appears.
      // If it does, the wizard couldn't be completed (known issue with impact analysis).
      // Log it and move on — the document IS created in Draft state.
      // Callers (lifecycle tests) handle this via tryCompleteImpactAnalysis() or profile fallback.
      if (!skip) {
        await page.waitForTimeout(1_500);
        await page.waitForLoadState('networkidle').catch(() => {});
        const continueBtn = page.locator('a:has-text("Continue wizard form"), button:has-text("Continue wizard form")').first();
        const hasContinue = await continueBtn.isVisible().catch(() => false);
        if (hasContinue) {
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} WIZARD INCOMPLETE — "Continue wizard form" visible. Document created but wizard not finalized.\n`);
        } else {
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} Wizard complete — no "Continue wizard form" visible.\n`);
        }
      }

      // Primary signal: modal closes (upload accepted) or stays open (validation blocked).
      // When skipRequiredField is set (negative validation tests), use a short timeout —
      // the form should either block immediately or we don't need to wait long.
      const submitTimeout = skip ? 10_000 : (overrides?.submitTimeout ?? 60_000);
      const modalClosed = quickClosed || await this.activeModal
        .waitFor({ state: 'hidden', timeout: submitTimeout })
        .then(() => true)
        .catch(() => false);

      if (modalClosed) {
        // Modal closed = server accepted the upload.
        // Return the captured POST status, or 200 if the listener
        // didn't match (e.g. endpoint URL changed).
        return capturedStatus ?? 200;
      }

      // Modal still open = form validation blocked submission
      return 0;
    } finally {
      page.off('response', onResponse);
      // Re-register the whatsNewDismisser handler that was removed by
      // clickUploadDocument() so subsequent test steps have the handler.
      await this.reregisterWhatsNewHandler().catch(() => {});
    }
  }
}
