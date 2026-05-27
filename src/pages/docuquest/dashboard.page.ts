import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { SidebarComponent } from '../components/sidebar.component';
import { HeaderComponent } from '../components/header.component';
import { UploadModalComponent } from '../components/upload-modal.component';
import { WorkflowTabsComponent } from '../components/workflow-tabs.component';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { waitForAngular } from '@helpers/waits';
import { BasePage } from '../base.page';

export class DashboardPage extends BasePage {
  readonly expectedUrlPattern = /dashboard/;
  readonly expectedHeading = /Dashboard/i;

  // ── Layout components ──
  readonly sidebar: SidebarComponent;
  readonly header: HeaderComponent;
  readonly uploadModal: UploadModalComponent;
  readonly workflowTabs: WorkflowTabsComponent;

  // ── Page heading & breadcrumbs ──
  readonly heading: Locator;
  readonly breadcrumbs: Locator;

  // ── Document tables (3 x table.ng-table) ──
  readonly approvalsTable: Locator;
  readonly draftDocumentsTable: Locator;
  readonly issuedDocumentsTable: Locator;

  // ── Action buttons ──
  readonly uploadButton: Locator;
  readonly quickApprovalButton: Locator;
  readonly quickRejectionButton: Locator;
  readonly myFacilityDocumentsLink: Locator;

  // ── Search (AngularJS ui-select) ──
  readonly searchTrigger: Locator;
  readonly searchInput: Locator;

  constructor(page: Page) {
    super(page);

    // Components
    this.sidebar = new SidebarComponent(page);
    this.header = new HeaderComponent(page);
    this.uploadModal = new UploadModalComponent(page);
    this.workflowTabs = new WorkflowTabsComponent(page);

    // Page heading & breadcrumbs
    this.heading = page.locator(SEL.pageTitle);
    this.breadcrumbs = page.locator(SEL.breadcrumbs);

    // Scope each table to its section heading instead of fragile nth() indexing
    this.approvalsTable = DashboardPage.sectionTable(page, 'Waiting for my response');
    this.draftDocumentsTable = DashboardPage.sectionTable(page, 'My Draft Documents');
    this.issuedDocumentsTable = DashboardPage.sectionTable(page, 'My Issued Documents');

    // Action buttons
    this.uploadButton = page.getByRole('link', { name: /Upload Document/i });
    this.quickApprovalButton = page.locator(SEL.workflowActionButton).filter({ hasText: /Quick Approval/i });
    this.quickRejectionButton = page.locator(SEL.workflowActionButton).filter({ hasText: /Quick Rejection/i });
    this.myFacilityDocumentsLink = page.locator(SEL.myFacilityDocumentsLink);

    // Search (AngularJS ui-select)
    // Click searchTrigger to open the dropdown, then type into searchInput
    this.searchTrigger = page.locator(SEL.searchPlaceholder);
    this.searchInput = page.locator(SEL.searchInput);
  }

  async goto() {
    await this.page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
  }

  /**
   * Opens the ui-select search dropdown and types a query.
   */
  async search(query: string) {
    await this.searchTrigger.click();
    await this.searchInput.waitFor({ state: 'visible', timeout: 10_000 });
    await this.searchInput.clear();
    // Use pressSequentially so each keystroke fires the input/keyup events
    // that AngularJS ui-select needs to trigger its filtering digest cycle.
    await this.searchInput.pressSequentially(query, { delay: 20 });
    await waitForAngular(this.page);
  }

  /**
   * Clicks the "Upload Document" button.
   *
   * The upload modal uses `[modal-dialog-dragable]` — the SAME attribute the
   * whatsNewDismisser handler targets. When the modal first opens, form inputs
   * haven't rendered yet, so the handler's `hasNot` filter doesn't exclude it
   * and the handler can dismiss the upload modal before its form loads.
   *
   * Fix strategy:
   *   1. Force-dismiss any existing What's New modal via DOM manipulation
   *      (avoids needing the original locator reference for removeLocatorHandler).
   *   2. Click the Upload button.
   *   3. Wait for the upload modal's form inputs to render — once inputs exist,
   *      the whatsNewDismisser's `hasNot` filter correctly excludes the modal.
   */
  async clickUploadDocument() {
    await waitForAngular(this.page);

    // Step 1: Force-dismiss any What's New modal via DOM manipulation.
    // This avoids relying on removeLocatorHandler (which needs the exact same
    // locator object reference that addLocatorHandler used — we don't have it).
    await this.page.evaluate(() => {
      document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => {
        // Only dismiss modals WITHOUT form inputs (= What's New, not CRUD forms)
        if (!el.querySelector('input[type="text"], input[type="number"], textarea')) {
          const closeBtn = el.querySelector(
            'button.close, [data-dismiss="modal"], button.btn-default',
          ) as HTMLElement | null;
          if (closeBtn) {
            closeBtn.click();
          } else {
            (el as HTMLElement).style.display = 'none';
          }
        }
      });
    });
    // Brief wait for Angular to process the dismiss
    await waitForAngular(this.page);
    // Clean up any orphaned backdrop (only if no other modal is open)
    await this.page.evaluate(() => {
      const anyModal = document.querySelector('.modal.in, .modal.show');
      if (!anyModal) {
        document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
        document.body.classList.remove('modal-open');
      }
    });
    // Brief wait to ensure the dismiss is fully processed before clicking Upload
    await waitForAngular(this.page);

    // Step 2: Click the Upload button via page.evaluate() to bypass
    // Playwright's locator handler system entirely. This prevents the
    // whatsNewDismisser from firing during the click action.
    // Use querySelectorAll to find the right button among multiple a.btn.btn-success.btn-sm elements
    // (Upload Document vs My Facility Documents share the same CSS classes).
    await this.page.evaluate(() => {
      for (const btn of document.querySelectorAll('a.btn.btn-success.btn-sm')) {
        if (/Upload Document/i.test(btn.textContent ?? '')) {
          (btn as HTMLElement).click();
          return;
        }
      }
    });

    // Step 3: Wait for the upload modal's form inputs to render using
    // page.evaluate() polling — completely bypasses Playwright's locator
    // handler system so the whatsNewDismisser can't fire and dismiss
    // the upload modal before inputs are present.
    await this.page.evaluate(() => new Promise<void>((resolve) => {
      let elapsed = 0;
      const poll = () => {
        const modal = document.querySelector('.modal.in, .modal.show');
        if (modal && modal.querySelector('input[type="text"], input[name="title"], textarea, input[type="file"]')) {
          resolve();
          return;
        }
        elapsed += 200;
        if (elapsed >= 15_000) {
          resolve(); // Timeout — proceed anyway and let fillAndSubmit handle errors
          return;
        }
        setTimeout(poll, 200);
      };
      poll();
    }));

    // Step 4: Final cleanup — dismiss any What's New modal that appeared during
    // modal loading. Once upload modal form inputs are present, the whatsNewDismisser
    // handler's hasNot filter correctly excludes the upload modal.
    await this.page.evaluate(() => {
      document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => {
        if (!el.querySelector('input[type="text"], input[type="number"], textarea')) {
          el.remove();
        }
      });
      // Clean up orphaned backdrops
      const visibleModals = document.querySelectorAll('.modal.in, .modal.show');
      if (visibleModals.length === 0) {
        document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
        document.body.classList.remove('modal-open');
      }
    });
  }

  /**
   * Returns the number of actual data rows in the given table.
   * Excludes "No records found" placeholder rows (which use colspan).
   */
  async getTableRowCount(table: Locator): Promise<number> {
    const totalRows = await table.locator('tbody tr').count();
    if (totalRows === 0) return 0;
    // Check if the single row is a "No records" placeholder
    const hasColspan = await table.locator('tbody tr td[colspan]').count();
    return hasColspan > 0 ? 0 : totalRows;
  }

  /**
   * Click the first document row in a table to navigate to its detail page.
   * Returns the document ID extracted from the URL, or empty string if extraction fails.
   */
  async navigateToFirstDocumentInTable(table: Locator): Promise<string> {
    const firstRow = table.locator('tbody tr').first();
    const link = firstRow.locator('td a').first();
    const hasLink = (await link.count()) > 0;

    if (hasLink) {
      await link.click();
    } else {
      await firstRow.click();
    }

    // Wait for navigation to complete before extracting the URL
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);

    const match = this.page.url().match(/documents?\/(?:details\/)?(\d+|[a-f0-9-]+)/i);
    return match ? match[1] : '';
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // DataTable convenience getters (avoid manual new DataTableComponent() in tests)
  // ═══════════════════════════════════════════════════════════════════════════

  get approvalsDataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.approvalsTable);
  }

  get draftDataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.draftDocumentsTable);
  }

  get issuedDataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.issuedDocumentsTable);
  }

  /** Scan all 3 dashboard tables and return the first one with data, or null. */
  async getFirstTableWithData(): Promise<DataTableComponent | null> {
    const tables = [this.approvalsDataTable, this.draftDataTable, this.issuedDataTable];
    for (const table of tables) {
      if (await table.hasData()) return table;
    }
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Backward-compatible delegates to workflowTabs component
  // ═══════════════════════════════════════════════════════════════════════════

  async clickWorkflowLink(linkText: string) {
    await this.workflowTabs.clickLink(linkText);
  }

  async getActiveWorkflowTab(): Promise<string> {
    return this.workflowTabs.getActiveTab();
  }

  async switchToWorkflowTab(tabText: string) {
    await this.workflowTabs.switchTo(tabText);
  }

  async expectWorkflowTabExists(tabText: string) {
    await this.workflowTabs.expectTabExists(tabText);
  }

  async getWorkflowTabCount(tabText: string): Promise<number | null> {
    return this.workflowTabs.getTabCount(tabText);
  }

  /**
   * @deprecated Use `uploadModal.fillAndSubmit()` instead.
   * Kept temporarily for backward compatibility during migration.
   *
   * Retries up to 3 times on status 0 (modal-stuck) — common with the
   * Approvers-picker commit issue where wizard stalls on Part 3. Mirrors
   * data-seed's retry loop so legacy tests don't have to repeat the dance.
   * Negative-validation tests (skipRequiredField) intentionally produce 0
   * and must NOT retry.
   */
  async fillUploadFormAndSubmit(
    filePath: string,
    overrides?: { title?: string; skipRequiredField?: string; profileIndex?: number; profileName?: string; submitTimeout?: number },
  ): Promise<number> {
    const maxAttempts = overrides?.skipRequiredField ? 1 : 3;
    let status = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        status = await this.uploadModal.fillAndSubmit(filePath, overrides);
      } catch {
        status = 0;
      }
      if (status === 200) return status;
      if (attempt === maxAttempts) break;
      // Modal still open or failed — dismiss and prepare for next attempt.
      // Wrap everything in try/catch: if the upload-modal interaction closed
      // the page (qa-auto can crash the tab on slow uploads), return status=0
      // cleanly rather than throwing past callers' status-check + skip logic.
      try {
        await this.page.keyboard.press('Escape').catch(() => {});
        // Give the modal up to 1.5s to actually close before the visibility
        // probe below (which has no timeout).
        await this.page.locator('.modal.in, .modal.show').first()
          .waitFor({ state: 'hidden', timeout: 1_500 }).catch(() => {});
        const stillOpen = await this.page.locator('.modal.in, .modal.show').first()
          .isVisible().catch(() => false);
        if (stillOpen) {
          await this.page.evaluate(() => {
            document.querySelectorAll('.modal.in, .modal.show, .modal-backdrop').forEach((el) =>
              (el as HTMLElement).remove(),
            );
            document.body.classList.remove('modal-open');
          }).catch(() => {});
        }
        await this.goto();
        await this.expectLoaded();
        await this.clickUploadDocument();
      } catch {
        // Page/context/browser closed mid-retry — give up cleanly.
        return 0;
      }
    }
    return status;
  }

  getActiveWorkflowTable(): DataTableComponent {
    return this.workflowTabs.getActiveTable();
  }

  async isDocumentInWorkflowTab(tabText: string, docTitle: string): Promise<boolean> {
    return this.workflowTabs.isDocumentInTab(tabText, docTitle);
  }

  async expectDocumentInTab(tabText: string, docTitle: string) {
    await this.workflowTabs.expectDocumentInTab(tabText, docTitle);
  }

  async expectDocumentNotInTab(tabText: string, docTitle: string) {
    await this.workflowTabs.expectDocumentNotInTab(tabText, docTitle);
  }

  async verifyDocumentMovedBetweenTabs(docTitle: string, fromTab: string, toTab: string) {
    await this.workflowTabs.verifyDocumentMovedBetweenTabs(docTitle, fromTab, toTab);
  }

  async navigateToDocumentInTab(tabText: string, docTitle: string): Promise<string> {
    return this.workflowTabs.navigateToDocumentInTab(tabText, docTitle);
  }

  async getAllWorkflowTabCounts(): Promise<Record<string, number | null>> {
    return this.workflowTabs.getAllTabCounts();
  }

  async expectTabCountChanged(
    tabText: string,
    previousCounts: Record<string, number | null>,
    expectedDelta: number,
  ) {
    await this.workflowTabs.expectTabCountChanged(tabText, previousCounts, expectedDelta);
  }

  /**
   * Find the ng-table within the dashboard section identified by heading text.
   *
   * Scoped to `div.portlet` (each section lives in its own Bootstrap portlet
   * widget) rather than the broad `div.page-content` ancestor, which caused
   * `.first()` to always return the Approvals table after qa-auto reordered
   * dashboard sections to put Approvals at the top.
   */
  private static sectionTable(page: Page, heading: string): Locator {
    return page.locator('div.portlet')
      .filter({ has: page.getByText(heading, { exact: false }) })
      .locator(SEL.documentTable)
      .first();
  }
}
