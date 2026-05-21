import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible, waitForAngular } from '@helpers/waits';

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

    // Scroll target into view & open the picker.
    // scrollIntoViewIfNeeded uses the closest scrollable ancestor; on the upload
    // modal that's the modal-body. Run a JS scroll as a backup — Playwright's
    // helper can fail to find a scroll-parent for absolutely-positioned pickers,
    // and the subsequent click then fails with "Element is outside of the viewport".
    await container.scrollIntoViewIfNeeded().catch(() => {});
    await container.evaluate((el) => {
      const scrollable = el.closest('.modal-body, .modal-content, .modal') as HTMLElement | null;
      if (scrollable) {
        const r = el.getBoundingClientRect();
        const sr = scrollable.getBoundingClientRect();
        if (r.top < sr.top || r.bottom > sr.bottom) {
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
        }
      } else {
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    }).catch(() => {});
    const toggle = container.locator('span.btn.form-control.ui-select-toggle').first();
    // Try Playwright click first (handles event dispatch correctly). If the
    // element is positioned outside the viewport in a way Playwright refuses
    // to click even with force:true, fall back to a DOM-level .click() via
    // evaluate — that bypasses viewport checks entirely.
    let opened = await toggle.click({ force: true }).then(() => true).catch(() => false);
    if (!opened) opened = await container.click({ force: true }).then(() => true).catch(() => false);
    if (!opened) {
      opened = await container.evaluate((el) => {
        const t = el.querySelector('span.btn.form-control.ui-select-toggle, .ui-select-toggle')
          ?? el.querySelector('.ui-select-match, span.btn.form-control')
          ?? el;
        (t as HTMLElement).click();
        return true;
      }).catch(() => false);
    }

    // Wait for dropdown to appear (short timeout — modal already loaded)
    await page.locator('.ui-select-choices:visible').first()
      .waitFor({ state: 'visible', timeout: 3_000 }).catch(() => {});

    // Type search term if provided (fast: 10ms delay per key).
    // Prefer the search input scoped to THIS container (in some layouts
    // a different picker's search is also visible on the page-level).
    if (searchTerm) {
      const scopedSearch = container.locator('input.ui-select-search').first();
      const pageSearch = page.locator('input.ui-select-search:visible').first();
      const search = (await scopedSearch.isVisible().catch(() => false))
        ? scopedSearch
        : pageSearch;
      if (await search.isVisible().catch(() => false)) {
        await search.clear();
        await search.pressSequentially(searchTerm, { delay: 20 });
        // waitFor({state:'visible', timeout:5_000}) below covers the typeahead delay.
        await page.locator('.ui-select-choices-row:visible').first()
          .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
      }
    }

    // Find and click the matching choice. When searchTerm is provided,
    // search ALL .ui-select-choices-row in the document (across all dropdowns)
    // for an exact/prefix/contains match before falling back to Nth row.
    // Critical for qa-auto: typeahead is unreliable for Profile picker — the
    // dropdown sometimes shows the full unfiltered list, where the first
    // alphabetical entry is "Chicago Work Instructions" not "Test".
    // Also scroll matched row into view in case it's below the fold of a
    // scroll-constrained choices list.
    const clicked = await page.evaluate(
      ({ targetIndex, term }: { targetIndex: number; term: string }) => {
        const rows = document.querySelectorAll('.ui-select-choices-row');
        const valid: HTMLElement[] = [];
        for (const row of rows) {
          // Don't gate on offsetParent — choices inside a scrolled list may
          // be off-screen but still selectable.
          const el = row as HTMLElement;
          const t = (el.textContent ?? '').trim();
          const skip = /^\d+$/.test(t) || /^\d+\s*\/\s*\d+$/.test(t)
            || t.toLowerCase().includes('more') || t.length <= 1;
          if (!skip) valid.push(el);
        }
        if (valid.length === 0) return false;
        const clickRow = (el: HTMLElement) => {
          el.scrollIntoView({ block: 'center' });
          el.click();
        };
        if (term) {
          const lower = term.toLowerCase();
          const exact = valid.find((r) => (r.textContent ?? '').trim().toLowerCase() === lower);
          if (exact) { clickRow(exact); return true; }
          const startsWith = valid.find((r) => (r.textContent ?? '').trim().toLowerCase().startsWith(lower));
          if (startsWith) { clickRow(startsWith); return true; }
          const contains = valid.find((r) => (r.textContent ?? '').toLowerCase().includes(lower));
          if (contains) { clickRow(contains); return true; }
        }
        const target = valid.filter((r) => (r as HTMLElement).offsetParent).at(targetIndex);
        if (!target) return false;
        clickRow(target);
        return true;
      },
      { targetIndex: choiceIndex, term: searchTerm ?? '' },
    );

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
      await waitForAngular(page);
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
      // (AngularJS AJAX dependent on profile change)
      await waitForAngular(page);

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
        await waitForAngular(page);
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
          await waitForAngular(page);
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
      // The file-upload service updates Angular state; waitForAngular catches it.
      await waitForAngular(page);
    }

    // Close any open dropdowns by clicking the modal header area
    // (next code is the wizard Save click; Playwright auto-waits for actionability)
    const modalHeader = this.activeModal.locator('.modal-header').first();
    if (await modalHeader.isVisible().catch(() => false)) {
      await modalHeader.click({ position: { x: 10, y: 10 } }).catch(() => {});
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
            // Previous 3s wait already covered the modal-reopen transition.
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
            await waitForAngular(page);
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
            await waitForAngular(page);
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
            await waitForAngular(page);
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
                await waitForAngular(page);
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
            // qa-auto's Approvers picker is a .ui-select-container that's
            // empty/pristine at the approval-confirmation step. Use Playwright
            // Locators with auto-waiting (more reliable than page.evaluate).
            const emptyApproverPicker = this.activeModal.locator(
              '.ui-select-container.ng-empty:visible',
            ).first();
            const pickerVisible = await emptyApproverPicker.isVisible().catch(() => false);
            const approverFillResult: { found: boolean; reason: string; name?: string } = pickerVisible
              ? { found: true, reason: 'ui-select-container-locator' }
              : { found: false, reason: 'no empty/pristine ui-select-container' };

            if (pickerVisible) {
              await emptyApproverPicker.scrollIntoViewIfNeeded().catch(() => {});
              // Click the toggle to open the dropdown.
              const toggle = emptyApproverPicker.locator('.ui-select-toggle, .ui-select-match').first();
              await toggle.click({ force: true }).catch(() => emptyApproverPicker.click({ force: true }));
              await page.waitForTimeout(800);
            }

            fs2.appendFileSync('.test-data/wizard-debug.log',
              `${new Date().toISOString()} step=${step} approver-fill: ${JSON.stringify(approverFillResult)}\n`);

            if (approverFillResult.found) {
              // The Approvers picker excludes the currently logged-in user — you can't be
              // your own approver. The data-seed flow is logged in as DQ_USERNAME, so we
              // search for the OTHER admin (`automation_admin`). Hard-coded because both
              // DQ_USERNAME and DQ_ADMIN_USERNAME may resolve to the same value (`isoadmin`)
              // in some envs, making "the other admin" non-derivable from env vars alone.
              // Mirrors the rule in configure-approval-workflow.setup.ts.
              const adminUser = 'automation_admin';

              // Type the search term so the picker's typeahead populates its
              // backing user list. We need at least one visible choice row to
              // confirm items have loaded before the scope walk runs.
              const searchInput = page.locator('.ui-select-search:visible').first();
              if (await searchInput.isVisible({ timeout: 2_000 }).catch(() => false)) {
                await searchInput.fill(adminUser);
                await page.locator('.ui-select-choices-row:visible').first()
                  .waitFor({ state: 'visible', timeout: 5_000 })
                  .catch(() => {});
              }

              // Primary strategy: click the visible matching row. The ng-click on
              // the row invokes the wrapper directive's full onSelect chain, which
              // propagates to the outer form's ng-model. If this commits (ng-empty
              // class clears), we skip the more invasive scope-walk fallback.
              let rowClickCommitted = false;
              const matchRow = page.locator('.ui-select-choices-row:visible')
                .filter({ hasText: new RegExp(adminUser, 'i') }).first();
              if (await matchRow.isVisible({ timeout: 2_000 }).catch(() => false)) {
                await matchRow.click({ force: true }).catch(() => {});
                await waitForAngular(page);
                rowClickCommitted = !(await emptyApproverPicker.evaluate(
                  (el) => el.classList.contains('ng-empty'),
                ).catch(() => true));
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} approver row-click: committed=${rowClickCommitted}\n`);
              }

              // Commit path: walk $rootScope to find the empty
              // <DQ-RECORD-ADMINISTRATOR-PICKER-MULTIPLE> wrapper, recursively
              // scan its descendants for the user item, then call the inner
              // ui-select's $select.select(item) — same code path ng-click on a
              // visible row invokes. Necessary because qa-auto sets
              // $compileProvider.debugInfoEnabled(false), so we can't use
              // angular.element(el).scope() and clicking the row visually fires
              // the event handler but the synthetic-click context doesn't pass
              // the right item reference. Discovered via WRAPPER-DIAG dump
              // 2026-05-05; full investigation in project memory.
              const wrapperResult = rowClickCommitted
                ? { ok: true, reason: 'row-click committed (skipped scope walk)' }
                : await page.evaluate((searchTerm: string) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const ng = (window as any).angular;
                  if (!ng) return { ok: false, reason: 'no angular' };
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const $rootScope = ng.element(document.body).injector().get('$rootScope') as any;
                  if (!$rootScope) return { ok: false, reason: 'no rootScope' };

                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  type Scope = any;
                  const wrappers: Scope[] = [];
                  const seen = new Set<Scope>();
                  function walk(s: Scope, depth: number): void {
                    if (!s || seen.has(s) || depth > 30) return;
                    seen.add(s);
                    if (typeof s.OnSelectIntl === 'function' && 'model' in s && 'data' in s) {
                      wrappers.push(s);
                    }
                    let c = s.$$childHead;
                    while (c) { walk(c, depth + 1); c = c.$$nextSibling; }
                  }
                  walk($rootScope, 0);
                  if (wrappers.length === 0) {
                    return { ok: false, reason: 'no DQ picker wrapper scope found' };
                  }

                  // Pick the empty wrapper that's a multiple-select (the Approvers picker).
                  // model is null/undefined/empty-array when nothing's selected.
                  const target = wrappers.find((s) => {
                    const m = s.model;
                    const empty = !m || (Array.isArray(m) && m.length === 0);
                    return empty && s.isMultiple !== false;
                  }) ?? wrappers[0];
                  if (!target) return { ok: false, reason: 'no empty wrapper' };

                  // qa-auto items have shape { IsGroup, Personel, Group, ... } where
                  // Personel can be a nested object with custom field names. Brute-force
                  // by stringifying the item and searching for the term — any item whose
                  // JSON form contains "automation_admin" anywhere matches.
                  const lower = searchTerm.toLowerCase();
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  function matches(it: any): boolean {
                    if (!it || typeof it !== 'object') return false;
                    try {
                      const seenObjs = new WeakSet();
                      const json = JSON.stringify(it, (_k, v) => {
                        if (v && typeof v === 'object') {
                          if (seenObjs.has(v as object)) return undefined;
                          seenObjs.add(v as object);
                        }
                        return v;
                      });
                      return json.toLowerCase().includes(lower);
                    } catch {
                      return false;
                    }
                  }

                  // Recursively walk every descendant scope of the wrapper, plus
                  // the wrapper's own properties, finding ANY array of user-shaped
                  // objects. The qa-auto picker stores the typeahead-fetched users
                  // in a deep child scope (ng-repeat creates a scope chain) — not
                  // on the wrapper itself.
                  const sourcesFound: { path: string; len: number }[] = [];

                  function scanScope(s: Scope, path: string, depth: number, seen: Set<Scope>): unknown {
                    if (!s || seen.has(s) || depth > 20) return null;
                    seen.add(s);
                    // Inspect own properties
                    for (const k of Object.keys(s)) {
                      if (k.startsWith('$$') || k === '$root' || k === '$parent') continue;
                      const v = s[k];
                      if (Array.isArray(v) && v.length > 0) {
                        const first = v[0];
                        if (first && typeof first === 'object') {
                          const o = first as Record<string, unknown>;
                          // Heuristic: look for user-shape (Personel/IsGroup/username)
                          if ('Personel' in o || 'IsGroup' in o || 'username' in o
                              || 'userName' in o || 'displayName' in o) {
                            sourcesFound.push({ path: `${path}.${k}`, len: v.length });
                            const m = (v as unknown[]).find(matches);
                            if (m) return m;
                          }
                        }
                      }
                    }
                    // Walk children (depth-first)
                    let c = s.$$childHead;
                    while (c) {
                      const found = scanScope(c, `${path}.<child>`, depth + 1, seen);
                      if (found) return found;
                      c = c.$$nextSibling;
                    }
                    return null;
                  }

                  // Scan the wrapper subtree first; if the user isn't there,
                  // scan from $rootScope (in case the picker's data store lives
                  // on a sibling controller). Each scan owns its own seen-set.
                  let item = scanScope(target, 'wrapper', 0, new Set());
                  if (!item) item = scanScope($rootScope, 'root', 0, new Set());

                  if (!item) {
                    const desc = (v: unknown): string => {
                      if (v === null) return 'null';
                      if (v === undefined) return 'undef';
                      if (Array.isArray(v)) return `arr[${v.length}]`;
                      if (typeof v === 'function') return 'fn';
                      if (typeof v === 'object') return `obj{${Object.keys(v as object).slice(0, 5).join(',')}}`;
                      return typeof v;
                    };
                    return {
                      ok: false,
                      reason: `no user matching "${searchTerm}" — data=${desc(target.data)} static=${desc(target.staticData)} userArrays found=${JSON.stringify(sourcesFound.slice(0, 6))}`,
                    };
                  }

                  // Commit via the inner ui-select's $select.select(item) — same
                  // path ng-click on a row uses. The wrapper's OnSelectIntl tries
                  // to access this.$select but $select lives on a CHILD scope, not
                  // on the wrapper. Find the inner $select by walking descendants
                  // and call its select() method directly.
                  //
                  // CRITICAL: AngularJS scope graphs can contain cycles (e.g. via
                  // $$prevSibling -> $$nextSibling oscillations or $root references
                  // baked into custom directives). Without a `seen` set + depth
                  // limit, this recursion can hang the page.evaluate worker
                  // indefinitely — Playwright's per-test timeout doesn't fire on
                  // a hung JS task. Cap at depth 30 + cycle-break.
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  function findInnerSelect(s: Scope, depth: number, seen: Set<Scope>): any {
                    if (!s || seen.has(s) || depth > 30) return null;
                    seen.add(s);
                    if (s.$select && typeof s.$select.select === 'function') return s.$select;
                    let c = s.$$childHead;
                    while (c) {
                      const found = findInnerSelect(c, depth + 1, seen);
                      if (found) return found;
                      c = c.$$nextSibling;
                    }
                    return null;
                  }
                  const innerSelect = findInnerSelect(target, 0, new Set());
                  let commitPath: string;
                  if (!innerSelect) {
                    // Fallback: try OnSelectIntl on the wrapper anyway (some
                    // wrapper variants do work this way).
                    try {
                      target.OnSelectIntl(item);
                      if (typeof $rootScope.$apply === 'function') $rootScope.$apply();
                      commitPath = 'wrapper.OnSelectIntl';
                    } catch (e) {
                      return { ok: false, reason: `no inner $select; OnSelectIntl threw: ${String(e).slice(0, 100)}` };
                    }
                  } else {
                    try {
                      innerSelect.select(item, true);
                      if (typeof $rootScope.$apply === 'function') $rootScope.$apply();
                      commitPath = 'inner $select.select';
                    } catch (e) {
                      return { ok: false, reason: `inner $select.select threw: ${String(e).slice(0, 100)}` };
                    }
                  }

                  const o = item as Record<string, unknown>;
                  const named = String(
                    o.name ?? o.username ?? o.userName
                    ?? (o.Personel as Record<string, unknown> | undefined)?.username
                    ?? '<unknown>'
                  ).slice(0, 60);
                  return { ok: true, reason: `${commitPath} committed: ${named}` };
                }, adminUser);
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} approver wrapper-write: ${JSON.stringify(wrapperResult)}\n`);

              // If the wrapper path didn't commit, fall back to the scope-graph
              // $select.select() approach (kept for any non-DQ-wrapped pickers).
              const writeResult = wrapperResult.ok
                ? wrapperResult
                : await page.evaluate((searchTerm: string) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const ng = (window as any).angular;
                const modal = document.querySelector('.modal.in, .modal.show');
                if (!ng || !modal) return { ok: false, reason: 'no angular or modal' };

                // 1. Get $rootScope via the injector — this works even when
                //    debugInfoEnabled is false. Walk the scope graph from the root
                //    to collect every scope that has a $select controller.
                let $rootScope: { $$childHead?: unknown; $apply?: (fn?: () => void) => void } | null = null;
                try {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  $rootScope = ng.element(document.body).injector().get('$rootScope') as any;
                } catch {
                  return { ok: false, reason: 'could not get $rootScope from injector' };
                }
                if (!$rootScope) return { ok: false, reason: 'no $rootScope' };

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                type Scope = any;
                const pickerScopes: Scope[] = [];
                // CRITICAL: cycle-break + depth limit. AngularJS scope graphs
                // can contain cycles via $$prevSibling/$root references; without
                // a `seen` set this can hang the page.evaluate worker for hours
                // (Playwright timeouts don't fire on hung JS). See `walk` at
                // line ~867 for the same defense in the wrapper path.
                const fallbackSeen = new Set<Scope>();
                function walk(s: Scope, depth: number) {
                  if (!s || fallbackSeen.has(s) || depth > 30) return;
                  fallbackSeen.add(s);
                  if (s.$select && typeof s.$select.select === 'function') {
                    pickerScopes.push(s);
                  }
                  let c = s.$$childHead;
                  while (c) { walk(c, depth + 1); c = c.$$nextSibling; }
                }
                walk($rootScope as Scope, 0);
                if (pickerScopes.length === 0) {
                  return { ok: false, reason: 'no scope with $select found' };
                }

                // 2. Choose the picker that is currently OPEN (the dropdown the user
                //    just typed into). If multiple are open, pick the one whose
                //    $select.search matches our term (or first as fallback).
                const lower = searchTerm.toLowerCase();
                let target: Scope = null;
                for (const s of pickerScopes) {
                  const $sel = s.$select;
                  if ($sel.open === true && typeof $sel.search === 'string'
                      && $sel.search.toLowerCase().includes(lower)) {
                    target = s; break;
                  }
                }
                if (!target) {
                  for (const s of pickerScopes) {
                    if (s.$select.open === true) { target = s; break; }
                  }
                }
                // Last fallback: any picker whose $select has populated items[]/refresh items
                if (!target) {
                  for (const s of pickerScopes) {
                    const items = s.$select.items;
                    if (Array.isArray(items) && items.length > 0) { target = s; break; }
                  }
                }
                if (!target) {
                  const summary = pickerScopes.slice(0, 5).map((s) => ({
                    open: !!s.$select.open,
                    search: s.$select.search ?? '(none)',
                    items: Array.isArray(s.$select.items) ? s.$select.items.length : typeof s.$select.items,
                    multiple: !!s.$select.multiple,
                  }));
                  return { ok: false, reason: `no suitable picker among ${pickerScopes.length}: ${JSON.stringify(summary)}` };
                }

                // 3. Find the matching item on the target picker. ui-select stores
                //    the visible/filtered rows in $select.items; the unfiltered set
                //    is in $select.parserResult.source or $select.refreshItems().
                const itemSources: unknown[][] = [];
                const $sel = target.$select;
                if (Array.isArray($sel.items)) itemSources.push($sel.items as unknown[]);
                if ($sel.parserResult && Array.isArray($sel.parserResult.source)) {
                  itemSources.push($sel.parserResult.source as unknown[]);
                }
                if (Array.isArray($sel.choices)) itemSources.push($sel.choices as unknown[]);

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let match: any = null;
                for (const arr of itemSources) {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const m = arr.find((it: any) => {
                    if (!it || typeof it !== 'object') return false;
                    const o = it as Record<string, unknown>;
                    const fields = [o.username, o.userName, o.name, o.userPrincipalName, o.displayName];
                    return fields.some((f) => typeof f === 'string' && f.toLowerCase().includes(lower));
                  });
                  if (m) { match = m; break; }
                }
                if (!match) {
                  // Dump the items so we can see why nothing matched.
                  const sizes = itemSources.map((a) => a.length).join(',');
                  const sample = itemSources.flat().slice(0, 5).map((it) => {
                    if (!it || typeof it !== 'object') return String(it).slice(0, 60);
                    const o = it as Record<string, unknown>;
                    const keys = Object.keys(o).slice(0, 8).join(',');
                    const named = String(o.name ?? o.username ?? o.userName ?? o.displayName ?? o.id ?? '?');
                    return `{name:"${named.slice(0, 40)}",keys:[${keys}]}`;
                  }).join(' | ');
                  const pickers = pickerScopes.slice(0, 5).map((s) => ({
                    open: !!s.$select.open,
                    search: s.$select.search ?? '(none)',
                    items: Array.isArray(s.$select.items) ? s.$select.items.length : typeof s.$select.items,
                    multiple: !!s.$select.multiple,
                  }));
                  return { ok: false, reason: `no match for "${searchTerm}" across [${sizes}] items. pickers=${JSON.stringify(pickers)} sample=${sample}` };
                }

                // 4. Call $select.select() — same handler ng-click would invoke.
                try {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  ((target.$select as any).select as (item: unknown, skipFocusser?: boolean) => void)(match, true);
                  if (typeof $rootScope.$apply === 'function') $rootScope.$apply();
                } catch (e) {
                  return { ok: false, reason: `select() threw: ${String(e).slice(0, 100)}` };
                }

                const o = match as Record<string, unknown>;
                const matchedName = String(o.name ?? o.username ?? o.userName ?? o.displayName ?? '<unknown>').slice(0, 60);
                return { ok: true, reason: `selected via injector path: ${matchedName}` };
              }, adminUser);

              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} approver scope-write: ${JSON.stringify(writeResult)}\n`);

              // One-time diagnostic dump on first failure — gives us scope shape,
              // items-array candidates, and the row->container chain so we can
              // write a correct fix without trial-and-error.
              if (!writeResult.ok) {
                const diag = await page.evaluate((searchTerm: string) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const ng = (window as any).angular;
                  const modal = document.querySelector('.modal.in, .modal.show');
                  if (!modal) return { reason: 'no modal' };

                  // Visibility helper
                  function vis(el: Element): boolean {
                    const e = el as HTMLElement;
                    if (e.offsetParent !== null) return true;
                    const r = e.getBoundingClientRect();
                    return r.width > 0 && r.height > 0;
                  }

                  // Find any visible "row-like" element using all reasonable selectors
                  const selectors = [
                    '.ui-select-choices-row',
                    '.ui-select-choices-row-inner',
                    '[role="option"]',
                    '.ui-select-choices li',
                  ];
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const findings: any = { selectorsFound: {} };
                  let sampleRow: Element | null = null;
                  for (const sel of selectors) {
                    const found = Array.from(modal.querySelectorAll(sel)).filter(vis);
                    findings.selectorsFound[sel] = found.length;
                    if (!sampleRow && found.length > 0) sampleRow = found[0];
                  }

                  // Dump sample row info if any
                  if (sampleRow) {
                    findings.sampleRowTag = sampleRow.tagName;
                    findings.sampleRowClass = sampleRow.className;
                    findings.sampleRowText = (sampleRow.textContent ?? '').trim().slice(0, 80);
                    findings.sampleRowOuterHtmlLength = sampleRow.outerHTML.length;
                    // Try .scope() at each ancestor up to the modal
                    const chain: { tag: string; cls: string; hasScope: boolean; scopeKeys?: string[] }[] = [];
                    let cur: Element | null = sampleRow;
                    let hops = 0;
                    while (cur && cur !== modal && hops < 12) {
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const sc = ng ? (ng.element(cur).scope() as any) : null;
                      chain.push({
                        tag: cur.tagName,
                        cls: (cur.className || '').toString().slice(0, 60),
                        hasScope: !!sc,
                        scopeKeys: sc ? Object.keys(sc).filter(k => !k.startsWith('$$')).slice(0, 25) : undefined,
                      });
                      cur = cur.parentElement;
                      hops++;
                    }
                    findings.ancestorChain = chain;
                  }

                  // Find the active picker container and dump $select shape
                  const containers = Array.from(modal.querySelectorAll('.ui-select-container')).filter(vis);
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  findings.containers = containers.map((c, i) => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const s = ng ? (ng.element(c).scope() as any) : null;
                    if (!s) return { i, hasScope: false };
                    const $sel = s.$select;
                    if (!$sel) return { i, hasScope: true, hasSelect: false, scopeKeys: Object.keys(s).filter(k => !k.startsWith('$$')).slice(0, 20) };
                    const selectedRaw = $sel.selected;
                    const selectedCount = Array.isArray(selectedRaw) ? selectedRaw.length : (selectedRaw ? 1 : 0);
                    return {
                      i,
                      classes: c.className.slice(0, 60),
                      open: !!$sel.open,
                      multiple: !!$sel.multiple,
                      selectedCount,
                      search: $sel.search ?? '(undefined)',
                      // Try every plausible items path
                      items_len: Array.isArray($sel.items) ? $sel.items.length : (typeof $sel.items),
                      choices_len: Array.isArray($sel.choices) ? $sel.choices.length : (typeof $sel.choices),
                      allChoices_len: Array.isArray($sel.allChoices) ? $sel.allChoices.length : (typeof $sel.allChoices),
                      parserResult_keys: $sel.parserResult ? Object.keys($sel.parserResult).slice(0, 10) : '(none)',
                      $selectKeys: Object.keys($sel).filter(k => !k.startsWith('$$')).slice(0, 30),
                      hasSelectMethod: typeof $sel.select === 'function',
                    };
                  });

                  findings.searchTerm = searchTerm;
                  findings.angularVersion = ng?.version?.full ?? '(no version)';
                  findings.debugInfoEnabled = (() => {
                    try {
                      // angular debug info: when off, .scope() returns undefined for non-debug elements
                      // but $rootScope.$$debugAvailable is a heuristic
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const root = ng?.element(document.body).injector?.()?.get?.('$rootScope') as any;
                      return root ? '(rootScope retrieved)' : '(no rootScope)';
                    } catch (e) {
                      return `(err: ${String(e).slice(0, 50)})`;
                    }
                  })();
                  return findings;
                }, adminUser);
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} APPROVER-DIAG: ${JSON.stringify(diag)}\n`);

                // Wrapper-directive scope walker — looks for the custom
                // <DQ-RECORD-ADMINISTRATOR-PICKER-MULTIPLE>'s controller and dumps
                // any property/method that might be the actual commit path.
                const wrapperDiag = await page.evaluate(() => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const ng = (window as any).angular;
                  if (!ng) return { error: 'no angular' };
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const $rootScope = ng.element(document.body).injector().get('$rootScope') as any;
                  if (!$rootScope) return { error: 'no rootScope' };

                  // Walk every scope from $rootScope, collect "interesting" ones —
                  // those with array properties shaped like a user-list, or with
                  // methods named add*/select*/approver*/assign*.
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  type Scope = any;
                  const interesting: Array<Record<string, unknown>> = [];
                  const seen = new Set<Scope>();

                  function describe(s: Scope, depth: number): void {
                    if (!s || seen.has(s) || depth > 25) return;
                    seen.add(s);

                    const own = Object.keys(s).filter((k) => !k.startsWith('$$') && k !== '$root' && k !== '$parent');
                    const methodKeys = own.filter((k) => typeof s[k] === 'function');
                    const arrayKeys = own.filter((k) => Array.isArray(s[k]));
                    const objKeys = own.filter((k) => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]));

                    // Heuristics
                    const namedLikeApprover = methodKeys.filter((k) =>
                      /add|select|approver|assign|commit|save|set|push/i.test(k));
                    const arrayHoldingUserlikeObjects = arrayKeys.filter((k) => {
                      const a = s[k] as unknown[];
                      if (a.length === 0) return false;
                      const first = a[0];
                      if (!first || typeof first !== 'object') return false;
                      const o = first as Record<string, unknown>;
                      return ('Personel' in o || 'IsGroup' in o || 'username' in o || 'userName' in o);
                    });
                    const ctrlPath = objKeys.filter((k) => /vm|ctrl|model|form/i.test(k));

                    if (namedLikeApprover.length > 0 || arrayHoldingUserlikeObjects.length > 0 || ctrlPath.length > 0) {
                      // Inspect the controller-like objects deeper
                      const ctrlInspect: Record<string, unknown> = {};
                      for (const k of ctrlPath.slice(0, 3)) {
                        const v = s[k] as Record<string, unknown>;
                        const innerKeys = Object.keys(v || {}).slice(0, 25);
                        const innerMethods = innerKeys.filter((kk) => typeof v[kk] === 'function');
                        const innerArrays = innerKeys.filter((kk) => Array.isArray(v[kk]));
                        ctrlInspect[k] = { keys: innerKeys.slice(0, 15), methods: innerMethods, arrays: innerArrays };
                      }
                      interesting.push({
                        depth,
                        ownKeys: own.slice(0, 25),
                        methodKeys: methodKeys.slice(0, 15),
                        approverLikeMethods: namedLikeApprover,
                        userArrayKeys: arrayHoldingUserlikeObjects,
                        userArraySamples: arrayHoldingUserlikeObjects.slice(0, 2).map((k) => {
                          const a = s[k] as unknown[];
                          return { key: k, len: a.length, first: a[0] ? Object.keys(a[0] as object).slice(0, 8) : null };
                        }),
                        ctrlPath,
                        ctrlInspect,
                      });
                    }

                    let c = s.$$childHead;
                    while (c) { describe(c, depth + 1); c = c.$$nextSibling; }
                  }

                  describe($rootScope, 0);
                  return { count: interesting.length, scopes: interesting.slice(0, 12) };
                });
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} WRAPPER-DIAG: ${JSON.stringify(wrapperDiag).slice(0, 4000)}\n`);
              }

              let clickedFirst = writeResult.ok;

              // Fallback: if scope-write failed (e.g. items[] empty / search didn't trigger),
              // try the legacy click path. This preserves behavior for forms whose typeahead
              // works differently.
              if (!clickedFirst) {
                const choiceRow = page.locator(
                  '.ui-select-choices-row:visible, [role="option"]:visible, ' +
                  '.ui-select-choices .ui-select-choices-row-inner:visible',
                ).first();
                try {
                  await choiceRow.waitFor({ state: 'visible', timeout: 5_000 });
                  const rowText = await choiceRow.textContent().catch(() => '');
                  await choiceRow.click({ force: true });
                  clickedFirst = true;
                  fs2.appendFileSync('.test-data/wizard-debug.log',
                    `${new Date().toISOString()} step=${step} approver click-fallback: clicked="${(rowText ?? '').trim().slice(0, 60)}"\n`);
                } catch {
                  fs2.appendFileSync('.test-data/wizard-debug.log',
                    `${new Date().toISOString()} step=${step} approver-no-rows: ${writeResult.reason ?? 'unknown'}\n`);
                }

                // Commit dance only after the click path — the scope-write already triggered
                // $apply so it doesn't need this.
                if (clickedFirst) {
                  if (await searchInput.isVisible({ timeout: 1_000 }).catch(() => false)) {
                    await searchInput.press('Tab').catch(() => {});
                  }
                  const modalBody = this.activeModal.locator('.modal-body').first();
                  await modalBody.click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
                }
              }
              await waitForAngular(page);

              // Diagnostic check + AngularJS-scope rescue:
              // Multi-select ui-select widgets often refuse to commit a selection from a
              // synthetic click — the choice row click registers visually but $select.selected
              // stays empty, so the form payload omits the approver and validation fails server-side.
              // If our click didn't commit, fall back to writing directly into $select.selected
              // via AngularJS scope + $apply. This bypasses the picker UI entirely and binds the
              // approver into the form model the same way a real user click eventually would.
              //
              // If the page navigates mid-evaluate (modal closed = upload accepted), the
              // execution context is destroyed; that's success — skip rescue and let the
              // outer flow detect modal closure.
              const preCheck = await page.evaluate(() => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const ng = (window as any).angular;
                const modal = document.querySelector('.modal.in, .modal.show');
                if (!ng || !modal) return { selectedCount: 0, modalGone: !modal };
                const containers = Array.from(modal.querySelectorAll('.ui-select-container'))
                  .filter((el) => (el as HTMLElement).offsetParent !== null);
                for (const c of containers) {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const scope = ng.element(c).scope() as any;
                  const sel = scope?.$select?.selected;
                  if (Array.isArray(sel) && sel.length > 0) return { selectedCount: sel.length, modalGone: false };
                  if (sel && !Array.isArray(sel)) return { selectedCount: 1, modalGone: false };
                }
                return { selectedCount: 0, modalGone: false };
              }).catch(() => ({ selectedCount: 1, modalGone: true }));

              if (preCheck.modalGone) {
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} approver-rescue: modal already closed/navigated — skipping\n`);
              } else if (preCheck.selectedCount === 0) {
                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} approver-rescue: click did not commit, attempting scope-write\n`);

                const rescueResult = await page.evaluate((searchTerm: string) => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const ng = (window as any).angular;
                  const modal = document.querySelector('.modal.in, .modal.show');
                  if (!ng || !modal) return { ok: false, reason: 'no angular or modal' };

                  // Find the empty Approvers ui-select container.
                  const containers = Array.from(modal.querySelectorAll('.ui-select-container'))
                    .filter((el) => (el as HTMLElement).offsetParent !== null);
                  let target: Element | null = null;
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  let targetScope: any = null;
                  for (const c of containers) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const s = ng.element(c).scope() as any;
                    const sel = s?.$select?.selected;
                    const isEmpty = !sel || (Array.isArray(sel) && sel.length === 0);
                    if (isEmpty && s?.$select?.items) {
                      target = c;
                      targetScope = s;
                      break;
                    }
                  }
                  if (!target || !targetScope) return { ok: false, reason: 'no empty container with items found' };

                  const items: unknown[] = targetScope.$select.items ?? [];
                  if (items.length === 0) return { ok: false, reason: 'items list is empty' };

                  // Find an item whose username/userName/name matches our search term.
                  const lower = searchTerm.toLowerCase();
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const match = items.find((it: any) => {
                    if (!it || typeof it !== 'object') return false;
                    const o = it as Record<string, unknown>;
                    const fields = [o.username, o.userName, o.name, o.userPrincipalName, o.displayName];
                    return fields.some((f) => typeof f === 'string' && f.toLowerCase().includes(lower));
                  });
                  if (!match) {
                    const sample = items.slice(0, 3).map((it) => {
                      if (!it || typeof it !== 'object') return String(it).slice(0, 40);
                      const o = it as Record<string, unknown>;
                      return JSON.stringify({ name: o.name, username: o.username, userName: o.userName }).slice(0, 80);
                    }).join(' | ');
                    return { ok: false, reason: `no match for "${searchTerm}" in ${items.length} items. Sample: ${sample}` };
                  }

                  // Commit by setting $select.selected then triggering AngularJS digest.
                  if (Array.isArray(targetScope.$select.selected)) {
                    targetScope.$select.selected.push(match);
                  } else {
                    targetScope.$select.selected = match;
                  }
                  // Close the dropdown so the wizard validator runs against the committed value.
                  if (typeof targetScope.$select.close === 'function') {
                    targetScope.$select.close();
                  }
                  targetScope.$apply();

                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const m = match as any;
                  const matchedName = String(m.name ?? m.username ?? m.userName ?? '<unknown>').slice(0, 60);
                  return { ok: true, reason: `committed via $apply: ${matchedName}` };
                }, 'automation_admin');

                fs2.appendFileSync('.test-data/wizard-debug.log',
                  `${new Date().toISOString()} step=${step} approver-rescue: ${JSON.stringify(rescueResult)}\n`);
                await waitForAngular(page);
              }

              // Verify by inspecting the actual AngularJS model — NOT the ng-not-empty class.
              // For multi-select, ng-not-empty can be set by typing in the search input even
              // when the underlying selected[] array is still empty. We need to read the
              // bound array directly.
              const verified = await page.evaluate(() => {
                const modal = document.querySelector('.modal.in, .modal.show');
                if (!modal) return { committed: false, classes: '', selectedCount: 0, model: '' };
                const containers = Array.from(modal.querySelectorAll('.ui-select-container'))
                  .filter((el) => (el as HTMLElement).offsetParent !== null);
                const ngNotEmpty = containers.find((c) => c.className.includes('ng-not-empty'));

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const ng = (window as any).angular;
                let selectedCount = 0;
                let modelDump = '';
                if (ng) {
                  for (const c of containers) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const scope = ng.element(c).scope() as any;
                    const sel = scope?.$select?.selected;
                    if (Array.isArray(sel) && sel.length > 0) {
                      selectedCount = sel.length;
                      modelDump = sel.map((s: unknown) => {
                        if (s && typeof s === 'object') {
                          const o = s as Record<string, unknown>;
                          return String(o.name ?? o.username ?? o.userName ?? o.id ?? JSON.stringify(s).slice(0, 60));
                        }
                        return String(s);
                      }).join(', ');
                      break;
                    } else if (sel && !Array.isArray(sel)) {
                      selectedCount = 1;
                      const o = sel as Record<string, unknown>;
                      modelDump = String(o.name ?? o.username ?? o.userName ?? o.id ?? JSON.stringify(sel).slice(0, 60));
                      break;
                    }
                  }
                }
                return {
                  committed: selectedCount > 0,
                  classes: ngNotEmpty?.className.slice(0, 80) ?? '(none ng-not-empty)',
                  selectedCount,
                  model: modelDump.slice(0, 120),
                };
              });
              fs2.appendFileSync('.test-data/wizard-debug.log',
                `${new Date().toISOString()} step=${step} approver verified: ${JSON.stringify(verified)}\n`);
            }
          }

          // Close any open dropdowns before clicking wizard button
          const hdr = this.activeModal.locator('.modal-header').first();
          if (await hdr.isVisible().catch(() => false)) {
            await hdr.click({ position: { x: 10, y: 10 } }).catch(() => {});
            // Next code is the wizard button click; Playwright auto-waits for actionability.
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
          // Previous 3s already covers the transition; no secondary pad needed.
        }

        const finalModal = await this.activeModal.isVisible().catch(() => false);
        fs2.appendFileSync('.test-data/wizard-debug.log',
          `${new Date().toISOString()} WIZARD DONE — modal still visible: ${finalModal}\n`);

        // After wizard completes, check for "Continue wizard form" and re-enter if needed.
        // networkidle below covers the post-wizard navigation.
        if (!finalModal) {
          await page.waitForLoadState('networkidle').catch(() => {});
          fs2.appendFileSync('.test-data/wizard-debug.log',
            `${new Date().toISOString()} Post-wizard URL: ${page.url()}\n`);
        }
      }

      // After wizard modal closes, check if "Continue wizard form" appears.
      // If it does, the wizard couldn't be completed (known issue with impact analysis).
      // Log it and move on — the document IS created in Draft state.
      // Callers (lifecycle tests) handle this via tryCompleteImpactAnalysis() or profile fallback.
      // networkidle below covers the post-wizard navigation.
      if (!skip) {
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
