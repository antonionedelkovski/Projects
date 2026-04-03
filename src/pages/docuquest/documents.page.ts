import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';

/**
 * Documents Page Object.
 *
 * IMPORTANT: There is NO separate "/documents" page URL. The dashboard IS the
 * documents view. The sidebar "Documents" item expands a sub-menu. This POM
 * navigates to the dashboard and interacts with the document tables there.
 */
export class DocumentsPage extends BasePage {
  readonly expectedUrlPattern = /dashboard/;
  readonly expectedHeading = /Dashboard/i;
  readonly uploadButton: Locator;
  readonly documentTable: Locator;
  readonly searchTrigger: Locator;
  readonly searchInput: Locator;
  readonly documentRows: Locator;
  readonly paginationControls: Locator;
  readonly documentDetail: Locator;

  constructor(page: Page) {
    super(page);
    this.uploadButton = page.locator(SEL.uploadDocumentButton).filter({ hasText: /Upload Document/i });
    this.documentTable = page.locator(SEL.documentTable);
    this.searchTrigger = page.locator(SEL.searchPlaceholder);
    this.searchInput = page.locator(SEL.searchInput);
    this.documentRows = page.locator(SEL.documentRow);
    this.paginationControls = page.locator(SEL.pagination);
    this.documentDetail = page.locator(SEL.modal);
  }

  /** Navigate to the dashboard (which contains the documents tables). */
  async goto() {
    await this.page.goto(ENV.dashboardPath);
  }

  /**
   * Search documents using the AngularJS ui-select component.
   * Click the trigger to open it, then type in the search input.
   */
  async searchDocument(query: string) {
    await this.searchTrigger.click();
    await this.searchInput.waitFor({ state: 'visible', timeout: 10_000 });
    await this.searchInput.clear();
    // Use pressSequentially so each keystroke fires the input/keyup events
    // that AngularJS ui-select needs to trigger its filtering digest cycle.
    await this.searchInput.pressSequentially(query, { delay: 20 });
  }

  /** Click the "Upload Document" link/button. It may open a dialog or new page. */
  async clickUpload() {
    await this.uploadButton.click();
  }

  async getDocumentCount(): Promise<number> {
    return this.documentRows.count();
  }

  async clickDocumentByName(name: string) {
    await this.documentRows.filter({ hasText: name }).first().click();
  }

  async expectDocumentVisible(name: string) {
    await expect(this.documentRows.filter({ hasText: name }).first()).toBeVisible();
  }

  async clickNextPage() {
    const nextButton = this.paginationControls.locator('a, button').filter({ hasText: /next|>/i });
    if (await safeIsVisible(nextButton)) {
      await nextButton.click();
    }
  }
}
