import { type Page, type Locator, expect } from '@playwright/test';
import { safeIsVisible, waitForAngular } from '@helpers/waits';
import { SEL } from '@helpers/selectors';
import { BasePage } from '../base.page';
import { DocumentControlCenterComponent } from '../components/document-control-center.component';
import { RevisionHistoryComponent } from '../components/revision-history.component';
import { QrCodeModalComponent } from '../components/qr-code-modal.component';

/**
 * Document Detail Page Object.
 *
 * Represents the detail/edit page for a single document, reached by clicking
 * a document row in any dashboard table.
 *
 * URL pattern: /docuquest/sites/lawrence-qa/documents/details/{documentId}
 *
 * Workflow actions are `<a href="javascript:;">` links in the action bar,
 * with `<button>` elements used for Edit/Download/Share dropdowns.
 * Selectors match both `<a>` links and `<button>` for resilience.
 */
export class DocumentDetailPage extends BasePage {
  readonly expectedUrlPattern = /document/i;
  readonly expectedHeading = /.*/;

  // ── Action buttons ──
  readonly submitForApprovalButton: Locator;
  readonly requestChangesButton: Locator;
  readonly reviseButton: Locator;
  readonly archiveButton: Locator;
  readonly approveButton: Locator;
  readonly rejectButton: Locator;
  readonly issueButton: Locator;

  // ── Preview & Download ──
  readonly previewButton: Locator;
  readonly downloadDropdownToggle: Locator;
  readonly downloadMenuLink: Locator;
  readonly downloadNativeMenuLink: Locator;

  // ── Document metadata ──
  readonly documentTitle: Locator;

  // ── Components ──
  readonly controlCenter: DocumentControlCenterComponent;
  readonly revisionHistory: RevisionHistoryComponent;
  readonly qrCodeModal: QrCodeModalComponent;

  // ── Tabs ──
  readonly periodicReviewTab: Locator;
  readonly revisionsTab: Locator;
  readonly changeRequestTab: Locator;

  // ── Sticky Notes ──
  readonly stickyNoteTab: Locator;
  readonly stickyNoteAddButton: Locator;
  readonly stickyNoteForm: Locator;
  readonly stickyNoteTextInput: Locator;
  readonly stickyNoteReminderDate: Locator;
  readonly stickyNoteList: Locator;

  // ── Approval History ──
  readonly approvalHistoryLog: Locator;
  readonly workflowTypeIndicator: Locator;

  constructor(page: Page) {
    super(page);

    // Workflow actions can be <a href="javascript:;"> links OR <button> elements.
    // Different actions use different btn-* variants (btn-default, btn-info, etc.).
    // Match broadly and rely on .filter({ hasText }) to narrow down.
    const action =
      'a[href="javascript:;"], ' +
      'a[href="#"], ' +
      'a[href^="javascript"], ' +
      'button.btn.btn-sm';
    this.submitForApprovalButton = page.locator(action).filter({ hasText: /Submit for Approval/i });
    this.requestChangesButton = page.locator(action).filter({ hasText: /Request Change|Add change request/i });
    this.reviseButton = page.locator(action).filter({ hasText: /Revise|Resubmit/i });
    this.archiveButton = page.locator(action).filter({ hasText: /^\s*Archive\s*$/i });
    this.approveButton = page.locator(action).filter({ hasText: /^\s*Approve\s*$/i });
    this.rejectButton = page.locator(action).filter({ hasText: /^\s*Reject\s*$/i });
    this.issueButton = page.locator(action).filter({ hasText: /Issue/i });

    // Preview is an <a href="javascript:;"> action link (ng-click handler)
    this.previewButton = page.locator(SEL.previewButton).first();
    // Download is a Bootstrap dropdown: toggle button + menu with actual links
    this.downloadDropdownToggle = page.locator(SEL.downloadDropdownToggle).first();
    this.downloadMenuLink = page.locator(SEL.downloadMenuLink).first();
    this.downloadNativeMenuLink = page.locator(SEL.downloadNativeMenuLink).first();

    // The document detail title (e.g. "QA-002 / A - Internet policy") renders
    // inside a div.theme-page-heading (not h1/h2/h3). Include fallbacks.
    this.documentTitle = page.locator(
      '.theme-page-heading,' +
      ' h3.page-title, h4.page-title, h1.page-title, .page-title,' +
      ' .page-content-header h1, .content-header h1,' +
      ' h1.content-title, h3.content-title',
    ).first();

    // Components
    this.controlCenter = new DocumentControlCenterComponent(page);
    this.revisionHistory = new RevisionHistoryComponent(page);
    this.qrCodeModal = new QrCodeModalComponent(page);

    // Tabs
    this.periodicReviewTab = page.locator(SEL.periodicReviewTab).first();
    this.revisionsTab = page.locator(SEL.revisionsTab).first();
    this.changeRequestTab = page.locator(SEL.changeRequestTab).first();

    // Sticky Notes
    this.stickyNoteTab = page.locator(SEL.stickyNoteTab).first();
    this.stickyNoteAddButton = page.locator(SEL.stickyNoteAddButton).first();
    this.stickyNoteForm = page.locator(SEL.stickyNoteForm).first();
    this.stickyNoteTextInput = page.locator(SEL.stickyNoteTextInput).first();
    this.stickyNoteReminderDate = page.locator(SEL.stickyNoteReminderDate).first();
    this.stickyNoteList = page.locator(SEL.stickyNoteList).first();

    // Approval History
    this.approvalHistoryLog = page.locator(SEL.approvalHistoryLog).first();
    this.workflowTypeIndicator = page.locator(SEL.workflowTypeIndicator).first();
  }

  /** Assert the detail page has loaded. */
  async expectLoaded() {
    // First try the title element; fall back to URL-based verification
    // because the title selector varies across app pages.
    const titleVisible = await safeIsVisible(this.documentTitle, 5_000);
    if (!titleVisible) {
      await expect(this.page).toHaveURL(/document/i, { timeout: 15_000 });
    }
    // Wait for AJAX content (metadata, actions, tabs) to load
    await this.page.waitForLoadState('networkidle').catch(() => {});

    // Wait for AngularJS to finish rendering action buttons — they load
    // asynchronously AFTER networkidle via separate AJAX requests.
    await this.page.waitForFunction(() => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ng = (window as any).angular;
        if (!ng) return true;
        const injector = ng.element(document.body).injector();
        if (!injector) return true;
        const $http = injector.get('$http');
        return $http.pendingRequests.length === 0;
      } catch { return true; }
    }, { timeout: 10_000 }).catch(() => {});
  }

  /**
   * Get the "Edit" link for a collapsible section by heading text.
   *
   * DOM structure: container div > [heading div with text] + [edit div with "Edit" text].
   * Locate heading text → go up to container → find "Edit" sibling.
   */
  getSectionEditLink(sectionHeading: string): Locator {
    return this.page
      .getByText(sectionHeading).first()
      .locator('..')   // heading div
      .locator('..')   // container div
      .getByText('Edit', { exact: true }).first();
  }

  /** Extract the document ID from the current URL. Returns empty string on failure. */
  getDocumentId(): string {
    const match = this.page.url().match(/documents?\/(?:details\/)?(\d+|[a-f0-9-]+)/i);
    return match ? match[1] : '';
  }

  /** Get the page title text. */
  async getTitle(): Promise<string> {
    // Wait for AngularJS to resolve bindings in .theme-page-heading.
    // The template renders as "/ -" before model data loads (e.g. {{ref}} / {{rev}} - {{title}}).
    // Poll until the heading contains a meaningful title (length > 5 and not just "/ -").
    await this.page.waitForFunction(
      () => {
        const heading = document.querySelector('.theme-page-heading');
        if (!heading) return false;
        const text = (heading as HTMLElement).innerText?.trim() ?? '';
        return text.length > 5 && !/^\/?[\s/-]*$/.test(text);
      },
      { timeout: 10_000 },
    ).catch(() => {});

    // 1. Try extracting the title from .theme-page-heading via evaluate().
    // The title (e.g. "REF-xxx / A - Title") lives in a nested div inside
    // .theme-page-heading, alongside action buttons and embedded CSS/JS.
    // We find the deepest leaf element whose text matches the title pattern.
    const title = await this.page.evaluate(() => {
      const heading = document.querySelector('.theme-page-heading');
      if (!heading) return '';
      // Walk all descendant elements looking for a leaf node with the title.
      // Title pattern: contains " / " (reference / revision separator).
      const all = heading.querySelectorAll('*');
      for (const el of all) {
        const text = (el.textContent?.trim() ?? '');
        if (
          text.includes(' / ') &&
          text.length > 10 &&
          text.length < 300 &&
          el.querySelector('a, button, style, script') === null
        ) {
          return text;
        }
      }
      // Fallback: collect innerText lines before action keywords
      const raw = (heading as HTMLElement).innerText;
      const lines = raw.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);
      const stops = /^(back|delete|request|issue|preview|upload|download|share|get|edit)$/i;
      const parts: string[] = [];
      for (const line of lines) {
        if (stops.test(line)) break;
        parts.push(line);
      }
      return parts.join(' ').replace(/\s+/g, ' ');
    });
    if (title) return title;

    // 2. Try the known title locator (h3.page-title etc.)
    const titleVisible = await safeIsVisible(this.documentTitle, 3_000);
    if (titleVisible) {
      return (await this.documentTitle.textContent())?.trim() ?? '';
    }

    // 3. Try heading tags
    for (const tag of ['h1', 'h2', 'h3']) {
      const h = this.page.locator(tag).first();
      const vis = await safeIsVisible(h, 2_000);
      if (vis) {
        const text = (await h.textContent())?.trim() ?? '';
        if (text.length > 0) return text;
      }
    }

    // 4. Fall back to the browser document.title
    return await this.page.title();
  }

  /** Check if a specific action button is present on the current page. */
  async isActionAvailable(
    action: 'submit' | 'requestChanges' | 'revise' | 'archive' | 'approve' | 'reject' | 'issue',
    timeout = 15_000,
  ): Promise<boolean> {
    const map: Record<string, Locator> = {
      submit: this.submitForApprovalButton,
      requestChanges: this.requestChangesButton,
      revise: this.reviseButton,
      archive: this.archiveButton,
      approve: this.approveButton,
      reject: this.rejectButton,
      issue: this.issueButton,
    };
    // Use waitFor() which auto-waits for the element to become visible,
    // unlike isVisible() which returns immediately. AngularJS action bar
    // buttons load asynchronously after the 'actions-loaded' event.
    try {
      await map[action].first().waitFor({ state: 'visible', timeout });
      return true;
    } catch {
      return false;
    }
  }

  /** Click Submit for Approval and handle optional confirmation dialog. */
  async clickSubmitForApproval() {
    await this.submitForApprovalButton.click();
    await this.handleConfirmDialog();
  }

  /** Click Request Changes, fill the reason, and confirm. */
  async clickRequestChanges(reason: string) {
    const page = this.page;
    await this.requestChangesButton.first().click();

    // Wait for the reason input to appear in the modal/dialog.
    // safeIsVisible's 5s poll covers the modal-open transition.
    const reasonInput = page.locator(
      'textarea, input[name*="reason"], input[name*="comment"]',
    ).first();
    const reasonVisible = await safeIsVisible(reasonInput, 5_000);
    if (reasonVisible) {
      await reasonInput.fill(reason);
    }

    await this.handleConfirmDialog();

    // After the initial dialog, a wizard form may appear (e.g. Impact Analysis).
    // safeIsVisible's 3s poll below covers the dialog→wizard transition.
    const wizardProgress = page.locator('text=/Wizard progress/i, text=/Step \\d/i, .wizard-progress').first();
    const hasWizard = await safeIsVisible(wizardProgress, 3_000);

    if (hasWizard) {
      // Try completing wizard steps by clicking Next/Save/Submit on each step
      for (let step = 0; step < 6; step++) {
        const nextBtn = page.locator(
          'button:has-text("Next"), a:has-text("Next"), ' +
          'button:has-text("Save"), a:has-text("Save"), ' +
          'button:has-text("Submit"), a:has-text("Submit"), ' +
          'button:has-text("Complete"), a:has-text("Complete"), ' +
          'button:has-text("Finish"), a:has-text("Finish")',
        ).first();
        const nextVisible = await safeIsVisible(nextBtn, 3_000);
        if (!nextVisible) break;
        await nextBtn.click();
        // networkidle below covers wizard-step AJAX; no extra pad needed.
        await page.waitForLoadState('networkidle').catch(() => {});

        // Check if wizard is done (no more wizard progress indicator)
        const stillInWizard = await safeIsVisible(wizardProgress, 2_000);
        if (!stillInWizard) break;
      }
    }

    // Handle any final confirmation dialogs
    await this.handleConfirmDialog();
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Click Revise/Resubmit and handle dialog. */
  async clickRevise() {
    await this.reviseButton.first().click();
    await this.handleConfirmDialog();
  }

  /** Click Archive and handle dialog. */
  async clickArchive() {
    await this.archiveButton.first().click();
    await this.handleConfirmDialog();
  }

  /** Click Approve and handle dialog. */
  async clickApprove() {
    await this.approveButton.first().click();
    await this.handleConfirmDialog();
  }

  /** Click Reject, optionally fill reason, and handle dialog. */
  async clickReject(reason?: string) {
    await this.rejectButton.first().click();

    if (reason) {
      const reasonInput = this.page.locator(
        'textarea, input[name*="reason"], input[name*="comment"]',
      ).first();
      const visible = await safeIsVisible(reasonInput, 5_000);
      if (visible) await reasonInput.fill(reason);
    }

    await this.handleConfirmDialog();
  }

  /** Click Issue and handle the two-step modal flow. */
  async clickIssue() {
    await this.issueButton.first().click();
    await this.handleIssueModals();
  }

  /**
   * Submit for approval if available, otherwise issue directly.
   * Returns which path was taken so callers can branch accordingly.
   */
  async submitOrIssue(): Promise<'submitted' | 'issued'> {
    const page = this.page;
    await page.waitForLoadState('networkidle').catch(() => {});

    // Wait for AngularJS to finish rendering action buttons (they load via AJAX
    // after networkidle, and ng-click bindings need the digest cycle to complete).
    await page.waitForFunction(() => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const ng = (window as any).angular;
          if (!ng) return true;
          const injector = ng.element(document.body).injector();
          if (!injector) return true;
          const $http = injector.get('$http');
          return $http.pendingRequests.length === 0;
        } catch { return true; }
      }, { timeout: 15_000 }).catch(() => {});

    // Accept any browser-native dialogs (window.confirm/alert)
    page.on('dialog', async (dialog) => { await dialog.accept(); });

    // Use properly scoped action-bar locators (not getByRole which matches sidebar links).
    // Try "Submit for Approval" first
    const canSubmit = await this.isActionAvailable('submit');
    if (canSubmit) {
      await this.clickSubmitForApproval();
      return 'submitted';
    }

    // Try Issue — use page.evaluate() to click by exact text match.
    // Playwright locator clicks sometimes fail to trigger AngularJS ng-click
    // due to z-index/overlay issues or matching the wrong element.
    const canIssue = await this.isActionAvailable('issue');
    if (canIssue) {
      // Wait for Angular digest to complete (ensures ng-click is bound)
      await page.waitForFunction(() => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const ng = (window as any).angular;
          if (!ng) return true;
          const injector = ng.element(document.body).injector();
          if (!injector) return true;
          const $http = injector.get('$http');
          return $http.pendingRequests.length === 0;
        } catch { return true; }
      }, { timeout: 10_000 }).catch(() => {});

      // Remove the whatsNewDismisser handler before Issue click.
      // The handler fires before EVERY Playwright action and its side-effects
      // (clicking close buttons, removing DOM elements) can interfere with
      // modal interactions. Same pattern as clickUploadDocument().
      const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').first();
      await page.removeLocatorHandler(whatsNewLocator).catch(() => {});

      // Dismiss What's New if visible (via JS, not via handler)
      await page.evaluate(() => {
        const wn = document.querySelector('.modal[modal-dialog-dragable]') as HTMLElement | null;
        if (!wn) return;
        const closeBtn = wn.querySelector(
          'button.close, [data-dismiss="modal"], button.btn-default',
        ) as HTMLElement | null;
        if (closeBtn) closeBtn.click();
        else wn.style.display = 'none';
      });
      await whatsNewLocator.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});

      // Click Issue — with handler removed, Playwright's click works reliably
      await this.issueButton.first().click();

      await this.handleIssueModals();

      // Re-register the whatsNewDismisser handler
      await this.reregisterWhatsNewHandler().catch(() => {});
      return 'issued';
    }

    // Neither Submit nor Issue available — check for "Continue wizard form" and try to complete it
    const continueWizard = this.page.locator(
      'a:has-text("Continue wizard form"), button:has-text("Continue wizard form")',
    ).first();
    const hasWizard = await continueWizard.isVisible().catch(() => false);

    if (hasWizard) {
      // Try completing the wizard via tryCompleteImpactAnalysis
      const resolved = await this.tryCompleteImpactAnalysis().catch(() => false);
      if (resolved) {
        // Re-check after wizard completion
        const canSubmitNow = await this.isActionAvailable('submit', 5_000);
        if (canSubmitNow) {
          await this.clickSubmitForApproval();
          return 'submitted';
        }
        const canIssueNow = await this.isActionAvailable('issue', 5_000);
        if (canIssueNow) {
          const whatsNewLocator = this.page.locator('.modal[modal-dialog-dragable]').first();
          await this.page.removeLocatorHandler(whatsNewLocator).catch(() => {});
          await this.issueButton.first().click();
          await this.handleIssueModals();
          await this.reregisterWhatsNewHandler().catch(() => {});
          return 'issued';
        }
      }
    }

    throw new Error('Neither "Submit for Approval" nor "Issue" action is available');
  }

  /**
   * Re-registers the whatsNewDismisser locator handler.
   * Called after removing it for Issue/Submit modal flows.
   */
  async reregisterWhatsNewHandler() {
    const page = this.page;
    const whatsNewModal = page.locator('.modal[modal-dialog-dragable]').first();
    await page.removeLocatorHandler(whatsNewModal).catch(() => {});
    await page.addLocatorHandler(whatsNewModal, async (overlay) => {
      const closeBtn = overlay.locator(
        'button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")',
      ).first();
      await closeBtn.click({ timeout: 3_000 }).catch(async () => {
        await page.evaluate(() => {
          document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => el.remove());
        }).catch(() => {});
      });
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
      await page.evaluate(() => {
        const otherModals = document.querySelectorAll('.modal:not([modal-dialog-dragable])');
        if (otherModals.length === 0) {
          document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
          document.body.classList.remove('modal-open');
        }
      }).catch(() => {});
    });
  }

  /**
   * Handle the two-step Issue modal flow.
   *
   * VERIFIED FLOW (via debug test):
   *   1. Click Issue → ONE modal opens: "Issue Document" with Submit/Cancel
   *   2. Click Submit → SECOND modal appears: "CONFIRMATION: Have you confirmed
   *      the related documents?" with Confirm/Cancel
   *   3. Click Confirm → Success toast, document issued
   *
   * DO NOT reorder — Submit MUST come before Confirm. The Confirm button does
   * not exist until after Submit is clicked.
   *
   * Uses page.evaluate() for button clicks — Playwright locators have timing
   * issues with AngularJS modal z-index stacking.
   */
  private async handleIssueModals() {
    const page = this.page;

    // Wait for the Issue modal to appear
    const issueModal = page.locator('.modal.in:not([modal-dialog-dragable])').first();
    try {
      await expect(issueModal).toBeVisible({ timeout: 10_000 });
    } catch {
      return;
    }

    // Step 1: Click "Submit" via page.evaluate() to bypass z-index stacking issues.
    const submitClicked = await page.evaluate(() => {
      const modals = document.querySelectorAll('.modal.in:not([modal-dialog-dragable])');
      for (const modal of modals) {
        const btns = modal.querySelectorAll('button');
        for (const btn of btns) {
          const text = btn.textContent?.trim() ?? '';
          if (/submit/i.test(text) && !/cancel/i.test(text)) {
            (btn as HTMLElement).click();
            return text;
          }
        }
      }
      return null;
    });

    if (!submitClicked) {
      // Fallback: try clicking any primary/success button in the modal
      const fallbackClicked = await page.evaluate(() => {
        const modal = document.querySelector('.modal.in:not([modal-dialog-dragable])');
        if (!modal) return null;
        const primary = modal.querySelector('button.btn-primary, button.btn-success, button[type="submit"]') as HTMLElement | null;
        if (primary && !/cancel/i.test(primary.textContent ?? '')) {
          primary.click();
          return primary.textContent?.trim() ?? 'unknown';
        }
        return null;
      });
      if (!fallbackClicked) return;
    }

    // Wait for the Confirm modal to appear (AngularJS needs digest time)
    await waitForAngular(page);

    // Step 2: Click "Confirm" via page.evaluate()
    await page.evaluate(() => {
      const modals = document.querySelectorAll('.modal.in:not([modal-dialog-dragable])');
      for (const modal of modals) {
        const btns = modal.querySelectorAll('button');
        for (const btn of btns) {
          const text = btn.textContent?.trim() ?? '';
          if (/confirm/i.test(text) && !/cancel/i.test(text)) {
            (btn as HTMLElement).click();
            return;
          }
        }
      }
    });

    // Wait for all modals to close and the page to settle
    await issueModal.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Handle a single confirmation dialog/modal if one appears after clicking an action. */
  private async handleConfirmDialog() {
    const dialog = this.page.locator(
      '.modal.in, .modal.show, [role="dialog"], .sweet-alert, .swal2-container',
    ).first();

    try {
      await expect(dialog).toBeVisible({ timeout: 5_000 });

      const confirmBtn = dialog.getByRole('button', {
        name: /confirm|yes|ok|submit|issue|approve|proceed|save/i,
      }).first();

      try {
        await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
        await confirmBtn.click();
      } catch {
        // Fallback: click the first non-Cancel button in the dialog
        const buttons = dialog.locator('button');
        const count = await buttons.count();
        for (let i = 0; i < count; i++) {
          const btnText = ((await buttons.nth(i).textContent()) ?? '').toLowerCase().trim();
          if (btnText && !btnText.includes('cancel') && !btnText.includes('close') && btnText !== 'no') {
            await buttons.nth(i).click();
            break;
          }
        }
      }
    } catch {
      // No dialog appeared
    }

    await this.page.waitForLoadState('domcontentloaded');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Preview methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Check if the Preview button is visible on the page. */
  async isPreviewAvailable(timeout = 10_000): Promise<boolean> {
    try {
      await this.previewButton.waitFor({ state: 'visible', timeout });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Click the Preview button.
   *
   * In DocuQuest, Preview is an `<a href="javascript:;">` action link that
   * triggers an AngularJS ng-click handler. The preview can:
   *   1. Open a new browser tab/popup (window.open)
   *   2. Navigate within the SPA (URL hash change)
   *   3. Load an inline viewer (iframe/embed appears)
   *   4. Open a modal
   *
   * Returns `{ type, popup, url }` describing what happened.
   */
  async clickPreview(): Promise<{
    type: 'newTab' | 'navigation' | 'inline' | 'modal' | 'samePageAction';
    popup: import('@playwright/test').Page | null;
    url: string;
  }> {
    const page = this.page;
    const urlBefore = page.url();

    // Listen for a popup (new tab) before clicking
    const popupPromise = page.waitForEvent('popup', { timeout: 5_000 }).catch(() => null);

    await this.previewButton.click();

    // Check for new tab first (shortest wait — popup fires immediately)
    const popup = await popupPromise;
    if (popup) {
      await popup.waitForLoadState('domcontentloaded').catch(() => {});
      return { type: 'newTab', popup, url: popup.url() };
    }

    // Wait for AngularJS to process the click
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await waitForAngular(page);

    // Check if URL changed (SPA navigation)
    const urlAfter = page.url();
    if (urlAfter !== urlBefore) {
      return { type: 'navigation', popup: null, url: urlAfter };
    }

    // Check for modal-based preview
    const modalPreview = page.locator(
      '.modal.in:has(iframe), .modal.in:has(embed), .modal.show:has(iframe), [role="dialog"]:has(iframe)',
    ).first();
    if (await safeIsVisible(modalPreview, 2_000)) {
      return { type: 'modal', popup: null, url: urlAfter };
    }

    // Check for inline viewer (iframe/embed/object appearing on the page)
    const viewer = page.locator(SEL.previewViewer).first();
    if (await safeIsVisible(viewer, 2_000)) {
      return { type: 'inline', popup: null, url: urlAfter };
    }

    // The preview button was clicked but no obvious viewer appeared.
    // This is still valid — AngularJS might have loaded content in the existing DOM
    // (e.g., a PDF rendered directly in a div, or content loaded via ng-include).
    return { type: 'samePageAction', popup: null, url: urlAfter };
  }

  /** Get the preview viewer element if visible. */
  getPreviewViewer(): Locator {
    return this.page.locator(SEL.previewViewer).first();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Download methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Check if the Download dropdown toggle button is visible on the page. */
  async isDownloadAvailable(timeout = 10_000): Promise<boolean> {
    try {
      await this.downloadDropdownToggle.waitFor({ state: 'visible', timeout });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get a download URL from the dropdown menu via DOM evaluation.
   *
   * Uses `page.evaluate()` to click the toggle and read the href from the
   * dropdown, avoiding Playwright locator timing issues with Bootstrap
   * dropdown animations.
   *
   * @param native - If true, return "Download native" href instead
   * @returns The download URL string or empty string if not found
   */
  async getDownloadUrl(native = false): Promise<string> {
    const page = this.page;
    const hrefPattern = native ? 'download/nativedocument' : 'download/document';

    // Click the dropdown toggle to open the menu
    await this.downloadDropdownToggle.click();
    await waitForAngular(page);

    // Extract the href from the DOM
    const href = await page.evaluate((pattern) => {
      const links = document.querySelectorAll<HTMLAnchorElement>('a[href]');
      for (const link of links) {
        if (link.href.includes(pattern) && link.offsetParent !== null) {
          return link.href;
        }
      }
      // Also check hidden links in dropdown that may not yet be visible
      for (const link of links) {
        if (link.href.includes(pattern)) {
          return link.href;
        }
      }
      return '';
    }, hrefPattern);

    // Close dropdown
    await page.keyboard.press('Escape');
    await waitForAngular(page);

    return href;
  }

  /**
   * Verify a download URL is accessible and returns a file.
   *
   * Uses an in-browser `fetch()` call to make the request with the full
   * browser authentication context (cookies, CSRF tokens, session state).
   * The .NET backend rejects Playwright API context requests (500/405)
   * because they lack CSRF tokens — in-browser fetch solves this.
   */
  async verifyDownloadUrl(url: string): Promise<{
    ok: boolean;
    status: number;
    contentType: string;
    contentLength: number;
  }> {
    const result = await this.page.evaluate(async (downloadUrl: string) => {
      try {
        const resp = await fetch(downloadUrl, {
          method: 'GET',
          credentials: 'include',
        });
        return {
          ok: resp.ok,
          status: resp.status,
          contentType: resp.headers.get('content-type') ?? '',
          contentLength: parseInt(resp.headers.get('content-length') ?? '0', 10),
        };
      } catch {
        return { ok: false, status: 0, contentType: '', contentLength: 0 };
      }
    }, url);
    return result;
  }

  /**
   * Click the Download dropdown and then the download link via DOM click.
   *
   * Uses `page.evaluate()` to find and click the download `<a>` directly,
   * bypassing Playwright locator timing issues with Bootstrap dropdowns.
   * Listens for both `download` and `popup` events.
   *
   * @param native - If true, click "Download native" instead of "Download"
   * @param timeout - Event timeout in ms
   * Returns the Playwright `Download` object, a new `Page` popup, or `null`.
   */
  async clickDownload(
    native = false,
    timeout = 15_000,
  ): Promise<{ download: import('@playwright/test').Download | null; popup: import('@playwright/test').Page | null }> {
    const page = this.page;
    const hrefPattern = native ? 'download/nativedocument' : 'download/document';

    // Open the dropdown
    await this.downloadDropdownToggle.click();
    await waitForAngular(page);

    // Race download event and popup event
    const downloadPromise = page.waitForEvent('download', { timeout }).catch(() => null);
    const popupPromise = page.waitForEvent('popup', { timeout }).catch(() => null);

    // Click the download link directly via DOM
    const clicked = await page.evaluate((pattern) => {
      const links = document.querySelectorAll<HTMLAnchorElement>('a[href]');
      for (const link of links) {
        if (link.href.includes(pattern) && link.offsetParent !== null) {
          link.click();
          return true;
        }
      }
      // Fallback: click even if not visible (Bootstrap animation may not have finished)
      for (const link of links) {
        if (link.href.includes(pattern)) {
          link.click();
          return true;
        }
      }
      return false;
    }, hrefPattern);

    if (!clicked) {
      return { download: null, popup: null };
    }

    // Wait a bit for either event to fire
    const result = await Promise.race([
      downloadPromise.then(d => ({ download: d, popup: null })),
      popupPromise.then(p => ({ download: null, popup: p })),
      new Promise<{ download: null; popup: null }>(resolve =>
        setTimeout(() => resolve({ download: null, popup: null }), timeout),
      ),
    ]);

    return result;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Deep verification methods
  // ═══════════════════════════════════════════════════════════════════════════

  private static readonly ACTION_MAP = {
    submit: 'Submit for Approval',
    requestChanges: 'Request Change',
    revise: 'Revise',
    archive: 'Archive',
    approve: 'Approve',
    reject: 'Reject',
    issue: 'Issue',
  } as const;

  /** Get the document status text from the detail page (e.g., "Draft", "Issued", etc.). */
  async getDocumentStatus(): Promise<string> {
    // Status is typically shown in a label/badge near the title or in a metadata section
    const statusLocators = [
      this.page.locator('span.label, span.badge').first(),
      this.page.locator('[class*="status"]').first(),
      this.page.locator('td:has-text("Status") + td, th:has-text("Status") + td').first(),
    ];
    for (const loc of statusLocators) {
      const visible = await safeIsVisible(loc, 2_000);
      if (visible) {
        const text = (await loc.textContent())?.trim() ?? '';
        if (text.length > 0) return text;
      }
    }
    return '';
  }

  /** Get a list of all currently visible workflow action button labels. */
  async getAvailableActions(): Promise<string[]> {
    // Try action links first (primary), then fall back to button selectors
    const selectors = [
      'a[href="javascript:;"]',
      'a[href^="javascript"]',
      'button.btn.btn-sm',
      '.page-content button.btn',
      '.page-content a.btn',
    ];
    const actions: string[] = [];
    const seen = new Set<string>();

    for (const sel of selectors) {
      const buttons = this.page.locator(sel);
      const count = await buttons.count();
      for (let i = 0; i < count; i++) {
        const visible = await safeIsVisible(buttons.nth(i));
        if (visible) {
          const text = (await buttons.nth(i).textContent())?.trim() ?? '';
          if (text.length > 0 && !seen.has(text)) {
            seen.add(text);
            actions.push(text);
          }
        }
      }
      if (actions.length > 0) break;
    }
    return actions;
  }

  /** Assert that a specific action button IS visible on the detail page. */
  async expectActionAvailable(
    action: keyof typeof DocumentDetailPage.ACTION_MAP,
    message?: string,
  ) {
    const available = await this.isActionAvailable(action);
    expect(
      available,
      message ?? `Expected "${DocumentDetailPage.ACTION_MAP[action]}" button to be available`,
    ).toBe(true);
  }

  /** Assert that a specific action button is NOT visible on the detail page. */
  async expectActionNotAvailable(
    action: keyof typeof DocumentDetailPage.ACTION_MAP,
    message?: string,
  ) {
    // Use a short timeout for negative checks — we don't want to wait 10s
    // for something that shouldn't exist.
    const available = await this.isActionAvailable(action, 3_000);
    expect(
      available,
      message ?? `Expected "${DocumentDetailPage.ACTION_MAP[action]}" button to NOT be available`,
    ).toBe(false);
  }

  /** Get all visible metadata key-value pairs from the document detail page. */
  async getMetadataFields(): Promise<Record<string, string>> {
    const metadata: Record<string, string> = {};
    const page = this.page;

    // Strategy 1: Table-based metadata (th/td pairs)
    const rows = page.locator('.page-content table tr:has(th)');
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount; i++) {
      const cells = rows.nth(i).locator('th, td');
      const cellCount = await cells.count();
      if (cellCount >= 2) {
        const key = (await cells.first().textContent())?.trim() ?? '';
        const value = (await cells.nth(1).textContent())?.trim() ?? '';
        if (key && key.length < 50) metadata[key] = value;
      }
    }

    // Strategy 2: Definition list (dt/dd)
    const dts = page.locator('.page-content dt');
    const dtCount = await dts.count();
    for (let i = 0; i < dtCount; i++) {
      const key = (await dts.nth(i).textContent())?.trim() ?? '';
      const dd = page.locator('.page-content dd').nth(i);
      const value = (await dd.textContent())?.trim() ?? '';
      if (key) metadata[key] = value;
    }

    // Strategy 3: Label + value pattern in form groups (common AngularJS)
    if (Object.keys(metadata).length === 0) {
      const labels = page.locator('.page-content label');
      const labelCount = await labels.count();
      for (let i = 0; i < Math.min(labelCount, 20); i++) {
        const key = (await labels.nth(i).textContent())?.trim().replace(/:$/, '') ?? '';
        if (!key || key.length >= 50 || key.length < 2) continue;
        const parent = labels.nth(i).locator('..');
        const parentText = (await parent.textContent())?.trim() ?? '';
        const value = parentText.replace(key, '').replace(/^[:\s]+/, '').trim();
        if (value && value !== key) metadata[key] = value;
      }
    }

    // Strategy 4: Strong/bold labels followed by text (div-based layout)
    if (Object.keys(metadata).length === 0) {
      const strongLabels = page.locator('.page-content strong, .page-content b');
      const strongCount = await strongLabels.count();
      for (let i = 0; i < Math.min(strongCount, 20); i++) {
        const key = (await strongLabels.nth(i).textContent())?.trim().replace(/:$/, '') ?? '';
        if (!key || key.length >= 50 || key.length < 2) continue;
        const parent = strongLabels.nth(i).locator('..');
        const parentText = (await parent.textContent())?.trim() ?? '';
        const value = parentText.replace(key, '').replace(/^[:\s]+/, '').trim();
        if (value && value !== key) metadata[key] = value;
      }
    }

    // Strategy 5: Column-based divs in page content rows
    if (Object.keys(metadata).length === 0) {
      const contentDivs = page.locator('.page-content .row [class*="col-"]');
      const divCount = await contentDivs.count();
      for (let i = 0; i < Math.min(divCount, 30); i += 2) {
        const key = (await contentDivs.nth(i).textContent())?.trim().replace(/:$/, '') ?? '';
        if (!key || key.length >= 50 || key.length < 2) continue;
        if (i + 1 < divCount) {
          const value = (await contentDivs.nth(i + 1).textContent())?.trim() ?? '';
          if (value) metadata[key] = value;
        }
      }
    }

    // Strategy 6: Div-pair label/value (generic div > div:text("Label:") + div)
    // Common in modern Angular / Bootstrap card layouts where fields are rendered
    // as sibling divs inside a parent row div.
    // ALWAYS runs as a supplement — earlier strategies often miss fields like
    // "Revision:" that live in div-based layouts outside tables.
    {
      const knownLabels = [
        'Name:', 'Title:', 'Reference number:', 'Revision:', 'Department:',
        'Area:', 'Document profile:', 'Facility:', 'Document Type:',
        'Document tags:', 'Date Created:', 'Created by:', 'Date modified:',
        'Modified by:', 'Issued Date:', 'Hard Copy Locations:',
      ];
      for (const label of knownLabels) {
        const labelEl = page.getByText(label, { exact: true }).first();
        const visible = await safeIsVisible(labelEl, 1_000);
        if (!visible) continue;
        const sibling = labelEl.locator('~ *').first();
        const siblingVisible = await safeIsVisible(sibling, 500);
        if (siblingVisible) {
          const value = (await sibling.textContent())?.trim() ?? '';
          metadata[label.replace(/:$/, '')] = value;
        }
      }
    }

    return metadata;
  }

  /** Assert the document title matches the expected text. */
  async expectTitle(expected: string | RegExp) {
    if (typeof expected === 'string') {
      await expect(this.documentTitle).toHaveText(expected, { timeout: 10_000 });
    } else {
      await expect(this.documentTitle).toHaveText(expected, { timeout: 10_000 });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // QR Code methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Open the QR code modal. */
  async openQrCodeModal() {
    await this.qrCodeModal.open();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Sticky Notes methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Switch to the Sticky Notes tab. */
  async openStickyNotesTab() {
    await this.stickyNoteTab.click();
    await this.page.waitForLoadState('networkidle');
    await waitForAngular(this.page);
  }

  /**
   * Click the "+ Add sticky note" button to open the form modal.
   *
   * The modal is a `uib-modal-window` with `modal-dialog-dragable`.
   * Form fields: Title (required input), Message (required rich text editor),
   * Notification recipients (select), Reminder date, Completed checkbox.
   * Buttons: Submit, Cancel.
   */
  async openStickyNoteForm() {
    await this.stickyNoteAddButton.click();
    // Wait for the "Create sticky note" modal to appear
    const modal = this.page.locator('.modal.in, .modal.show, .modal.fade.in').first();
    await expect(modal).toBeVisible({ timeout: 10_000 });
  }

  /**
   * Create a sticky note with text and optional reminder date.
   *
   * The modal has:
   *   - Title: `input#title` (required)
   *   - Message: Rich text editor with contenteditable div (required)
   *   - Submit button
   */
  async createStickyNote(text: string, reminderDate?: string) {
    const page = this.page;
    const modal = page.locator('.modal.in, .modal.show, .modal.fade.in').first();

    // 1. Fill Title (required) — input#title
    const titleInput = modal.locator('input#title, input[name="title"]').first();
    await titleInput.waitFor({ state: 'visible', timeout: 5_000 });
    await titleInput.fill(text);

    // 2. Fill Message (required) — TinyMCE-style iframe editor
    // The editor uses an <iframe> whose body is the editing surface.
    // We must write into the iframe body AND trigger the hidden textarea update
    // so AngularJS picks up the change.
    const editorIframe = modal.locator('iframe').first();
    const iframeVisible = await safeIsVisible(editorIframe, 15_000);
    if (iframeVisible) {
      // Strategy 1 (preferred): Click iframe and type via keyboard — triggers Angular model update
      try {
        await editorIframe.click({ timeout: 10_000 });
        await page.keyboard.type(text, { delay: 10 });
        await waitForAngular(page);
      } catch {
        // Strategy 2: Direct frame body interaction
        const frame = editorIframe.contentFrame();
        const body = frame.locator('body');
        await body.click();
        await body.evaluate((el, content) => {
          el.innerHTML = `<p>${content}</p>`;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, text);
      }
      // Also update via TinyMCE API to sync Angular model (belt and suspenders)
      await page.evaluate((content) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tinyMCE = (window as any).tinymce || (window as any).tinyMCE;
        if (tinyMCE?.activeEditor) {
          tinyMCE.activeEditor.setContent(`<p>${content}</p>`);
          tinyMCE.activeEditor.fire('change');
          tinyMCE.activeEditor.fire('input');
          return;
        }
        // Fallback: find the hidden textarea and update it directly
        const modalEl = document.querySelector('.modal.in, .modal.show');
        if (modalEl) {
          const textareas = modalEl.querySelectorAll('textarea');
          for (const ta of textareas) {
            ta.value = `<p>${content}</p>`;
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            ta.dispatchEvent(new Event('change', { bubbles: true }));
          }
          // Trigger Angular digest
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const $ = (window as any).jQuery;
          if ($) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            $(modalEl).find('textarea').trigger('input').trigger('change');
          }
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const ngEl = (window as any).angular?.element(modalEl);
            if (ngEl?.scope) ngEl.scope().$apply();
          } catch { /* debug info disabled */ }
        }
      }, text);
      await waitForAngular(page);
    }

    // 3. Fill reminder date if provided
    if (reminderDate) {
      const dateInput = modal.locator('input[name*="date"], input[name*="reminder"], input[placeholder*="date"]').first();
      const dateVisible = await safeIsVisible(dateInput, 2_000);
      if (dateVisible) await dateInput.fill(reminderDate);
    }

    // 4. Click Submit
    const submitBtn = modal.locator('button:has-text("Submit")').first();
    await submitBtn.click();
    await modal.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
    await page.waitForLoadState('networkidle');
  }

  /** Delete a sticky note by clicking the delete/remove button on the note entry that contains the given text. */
  async deleteStickyNote(text: string) {
    const entry = this.page.locator(SEL.stickyNoteEntry).filter({ hasText: text }).first();
    const deleteBtn = entry.locator(
      'button:has-text("Delete"), button:has-text("Remove"), a:has-text("Delete"), ' +
      'button.close, button:has(i.fa-trash), button:has(i.fa-times), [class*="delete"], [class*="remove"]',
    ).first();
    const visible = await safeIsVisible(deleteBtn, 3_000);
    if (visible) {
      await deleteBtn.click();
      // Handle confirmation dialog if present
      const confirmBtn = this.page.getByRole('button', { name: /confirm|yes|ok|delete/i });
      const confirmVisible = await safeIsVisible(confirmBtn, 3_000);
      if (confirmVisible) {
        await confirmBtn.click();
      }
      await this.page.waitForLoadState('domcontentloaded');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Revisions tab methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Open the revisions tab. */
  async openRevisionsTab() {
    await this.revisionHistory.openTab();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Periodic Review tab methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Click the periodic review tab. */
  async openPeriodicReviewTab() {
    await this.periodicReviewTab.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Change Request methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Open the change request form. */
  async openChangeRequestForm() {
    await this.changeRequestTab.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Submit a change request with a reason. */
  async submitChangeRequest(reason: string) {
    const reasonInput = this.page.locator(SEL.changeRequestReasonInput).first();
    await reasonInput.waitFor({ state: 'visible', timeout: 5_000 });
    await reasonInput.fill(reason);
    const submitBtn = this.page.locator(SEL.changeRequestSubmitButton).first();
    await submitBtn.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Comment methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Get the comment input field (textarea or input near a comment section). */
  get commentInput(): Locator {
    return this.page.locator(
      'textarea[name*="comment"], textarea[name*="note"], ' +
      '[class*="comment"] textarea, [class*="note"] textarea, ' +
      '[class*="discussion"] textarea, ' +
      'input[name*="comment"], [class*="comment"] input[type="text"]',
    ).first();
  }

  /** Get the submit/add comment button. */
  get addCommentButton(): Locator {
    return this.page.locator(
      'button:has-text("Add Comment"), button:has-text("Add Note"), ' +
      'button:has-text("Submit"), button:has-text("Post"), ' +
      '[class*="comment"] button[type="submit"], ' +
      '[class*="note"] button[type="submit"]',
    ).first();
  }

  /** Get the comment list/section that displays existing comments. */
  get commentList(): Locator {
    return this.page.locator(
      '[class*="comment-list"], [class*="comments"], [class*="note-list"], ' +
      '[class*="discussion-list"], .comment-section, .notes-section',
    ).first();
  }

  /** Create a comment by filling the input and clicking submit. */
  async createComment(text: string) {
    await this.commentInput.waitFor({ state: 'visible', timeout: 5_000 });
    await this.commentInput.fill(text);
    await this.addCommentButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Get all visible comment texts from the comment list. */
  async getCommentTexts(): Promise<string[]> {
    // Expand the "Revision and related comments" section if it's collapsed.
    const revisionSection = this.page.getByText('Revision and related comments').first();
    try {
      const sectionVisible = await safeIsVisible(revisionSection, 3_000);
      if (sectionVisible) {
        await revisionSection.click();
        // safeIsVisible(list, 5_000) below covers the expand animation.
      }
    } catch { /* section may not exist */ }

    const list = this.commentList;
    const visible = await safeIsVisible(list, 5_000);
    if (!visible) return [];
    const text = (await list.textContent()) ?? '';
    return text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Approval History methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Get the workflow type (parallel, serial, voting). */
  async getWorkflowType(): Promise<string> {
    const visible = await safeIsVisible(this.workflowTypeIndicator, 3_000);
    if (!visible) return '';
    return (await this.workflowTypeIndicator.textContent())?.trim() ?? '';
  }

  /** Get approval history entries. */
  async getApprovalHistoryEntries(): Promise<Array<{ approver: string; action: string; date: string; comments: string }>> {
    const entries = this.page.locator(SEL.approvalHistoryEntry);
    const count = await entries.count();
    const result: Array<{ approver: string; action: string; date: string; comments: string }> = [];
    for (let i = 0; i < count; i++) {
      const cells = entries.nth(i).locator('td');
      const cellCount = await cells.count();
      result.push({
        approver: cellCount > 0 ? (await cells.nth(0).textContent())?.trim() ?? '' : '',
        action: cellCount > 1 ? (await cells.nth(1).textContent())?.trim() ?? '' : '',
        date: cellCount > 2 ? (await cells.nth(2).textContent())?.trim() ?? '' : '',
        comments: cellCount > 3 ? (await cells.nth(3).textContent())?.trim() ?? '' : '',
      });
    }
    return result;
  }

  /**
   * Attempts to complete impact analysis on the document detail page.
   * Called after wizard upload when "Continue wizard form" persists.
   *
   * Navigates to the Impact analysis tab, screenshots its content,
   * and attempts to complete all items. Returns true if impact analysis
   * was resolved (Issue/Submit button becomes available).
   */
  async tryCompleteImpactAnalysis(): Promise<boolean> {
    const page = this.page;
    const fs2 = await import('fs');

    // Click the "Impact analysis" tab
    const impactTab = page.locator('a').filter({ hasText: /Impact analysis/i }).first();
    const tabVisible = await impactTab.isVisible().catch(() => false);
    if (!tabVisible) {
      fs2.appendFileSync('.test-data/wizard-debug.log',
        `${new Date().toISOString()} tryCompleteImpactAnalysis: no Impact analysis tab found\n`);
      return false;
    }

    await impactTab.click();
    // networkidle covers the tab's AJAX load; no extra pad needed.
    await page.waitForLoadState('networkidle').catch(() => {});

    // Screenshot the impact analysis tab content
    await page.screenshot({ path: '.test-data/impact-analysis-tab.png', fullPage: false }).catch(() => {});

    // Dump the tab content for diagnostics
    const tabContent = await page.evaluate(() => {
      // Find the active tab pane content
      const activePane = document.querySelector('.tab-pane.active, .tab-content > .active');
      if (!activePane) return 'no active pane found';

      const items: string[] = [];
      // Look for table rows, list items, or any interactive elements
      for (const el of Array.from(activePane.querySelectorAll('tr, li, .row, .panel, .card, .list-group-item'))) {
        const text = (el.textContent ?? '').trim().substring(0, 200);
        if (text.length < 3) continue;
        const hasBtn = el.querySelector('button, a.btn, a[ng-click]');
        const hasInput = el.querySelector('input, textarea, select');
        items.push(`[${el.tagName}] btn=${!!hasBtn} input=${!!hasInput} "${text}"`);
      }

      // Also look for any buttons/links in the content area
      const buttons: string[] = [];
      for (const btn of Array.from(activePane.querySelectorAll('button, a.btn, a[ng-click]'))) {
        const b = btn as HTMLElement;
        if (!b.offsetParent) continue;
        buttons.push((b.textContent ?? '').trim().substring(0, 50));
      }

      // Look for any "Complete", "Edit", "Review", "Submit" buttons
      const allBtns = Array.from(document.querySelectorAll('button, a.btn, a[ng-click], a[href="javascript:;"]'))
        .filter(b => (b as HTMLElement).offsetParent)
        .map(b => (b.textContent ?? '').trim())
        .filter(t => /complete|review|edit|submit|approve|confirm|save/i.test(t));

      return `Items: ${items.length}\n${items.join('\n')}\nButtons in pane: [${buttons.join(', ')}]\nAction buttons: [${allBtns.join(', ')}]`;
    });

    fs2.appendFileSync('.test-data/wizard-debug.log',
      `${new Date().toISOString()} IMPACT ANALYSIS TAB CONTENT:\n${tabContent}\n`);

    // Try to click any "Edit" buttons on impact analysis items to complete them
    const editLinks = page.locator('.tab-pane.active a[ng-click], .tab-pane.active a.btn, .tab-content > .active a[ng-click]')
      .filter({ hasText: /edit/i });
    const editCount = await editLinks.count().catch(() => 0);

    if (editCount > 0) {
      fs2.appendFileSync('.test-data/wizard-debug.log',
        `${new Date().toISOString()} Found ${editCount} edit links — clicking each\n`);

      for (let i = 0; i < editCount; i++) {
        const editLink = editLinks.nth(i);
        if (!(await editLink.isVisible().catch(() => false))) continue;

        await editLink.click().catch(() => {});

        // Check if a modal opened (poll up to 5s for the open transition).
        const modal = page.locator('.modal.in:visible, .modal.show:visible').first();
        await modal.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
        const modalOpen = await modal.isVisible().catch(() => false);

        if (modalOpen) {
          // Fill any textareas/inputs in the modal
          const textareas = modal.locator('textarea:visible:not([disabled])');
          for (let j = 0; j < await textareas.count(); j++) {
            const ta = textareas.nth(j);
            const val = await ta.inputValue().catch(() => '');
            if (!val.trim()) {
              await ta.fill(`E2E impact analysis justification ${Date.now()}`).catch(() => {});
            }
          }

          // Fill any native selects
          await page.evaluate(() => {
            const m = document.querySelector('.modal.in, .modal.show');
            if (!m) return;
            for (const sel of Array.from(m.querySelectorAll('select'))) {
              const s = sel as HTMLSelectElement;
              if (!s.offsetParent || s.disabled || (s.selectedIndex > 0)) continue;
              for (let k = 1; k < s.options.length; k++) {
                if (s.options[k].value) {
                  s.selectedIndex = k;
                  s.dispatchEvent(new Event('change', { bubbles: true }));
                  break;
                }
              }
            }
          });

          // Fill any radio button groups
          await page.evaluate(() => {
            const m = document.querySelector('.modal.in, .modal.show');
            if (!m) return;
            const groups = new Set<string>();
            for (const r of Array.from(m.querySelectorAll('input[type="radio"]')) as HTMLInputElement[]) {
              if (!r.offsetParent || r.disabled || groups.has(r.name)) continue;
              const radios = Array.from(m.querySelectorAll(`input[type="radio"][name="${r.name}"]`)) as HTMLInputElement[];
              if (radios.some(gr => gr.checked)) { groups.add(r.name); continue; }
              r.click();
              groups.add(r.name);
            }
          });

          // Screenshot the modal
          await page.screenshot({ path: `.test-data/impact-edit-modal-${i}.png`, fullPage: false }).catch(() => {});

          // Click Save/Submit/OK — modal.waitFor({hidden}) below is the real signal.
          for (const label of ['Save', 'Submit', 'OK', 'Confirm']) {
            const saveBtn = modal.locator(`button:has-text("${label}")`).first();
            if (await saveBtn.isVisible().catch(() => false)) {
              await saveBtn.click().catch(() => {});
              break;
            }
          }

          // Wait for modal to close
          await modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
        }
      }
    }

    // Go back to Document details tab — isActionAvailable's poll below covers
    // the tab-switch transition.
    const detailsTab = page.locator('a').filter({ hasText: /Document details/i }).first();
    if (await detailsTab.isVisible().catch(() => false)) {
      await detailsTab.click();
    }

    // Check if Issue/Submit buttons are now available
    const canIssue = await this.isActionAvailable('issue', 5_000);
    const canSubmit = await this.isActionAvailable('submit', 5_000);
    fs2.appendFileSync('.test-data/wizard-debug.log',
      `${new Date().toISOString()} After impact analysis: canIssue=${canIssue} canSubmit=${canSubmit}\n`);

    return canIssue || canSubmit;
  }
}
