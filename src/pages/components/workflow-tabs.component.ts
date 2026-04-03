import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from './data-table.component';

/**
 * WorkflowTabsComponent — encapsulates the workflow status tab links
 * and the active workflow table on the dashboard.
 *
 * Extracted from DashboardPage to keep it focused on layout orchestration.
 */
export class WorkflowTabsComponent {
  private readonly page: Page;
  readonly root: Locator;

  // ── Workflow status links ──
  readonly approvalsLink: Locator;
  readonly archiveApprovalsLink: Locator;
  readonly feedbackRequestsLink: Locator;
  readonly changeRequestsLink: Locator;
  readonly periodicReviewLink: Locator;
  readonly pendingRevisionLink: Locator;

  constructor(page: Page) {
    this.page = page;

    this.root = page.locator('div.page-content span.links-as-tabs').first();

    const contentLinks = page.locator('div.page-content a');
    this.approvalsLink = contentLinks.filter({ hasText: /^Approvals$/i });
    this.archiveApprovalsLink = contentLinks.filter({ hasText: /Archive approvals/i });
    this.feedbackRequestsLink = contentLinks.filter({ hasText: /Feedback requests/i });
    this.changeRequestsLink = contentLinks.filter({ hasText: /Change requests/i });
    this.periodicReviewLink = contentLinks.filter({ hasText: /Periodic review/i });
    this.pendingRevisionLink = contentLinks.filter({ hasText: /Pending revision/i });
  }

  /**
   * Clicks a workflow status link by its visible text (e.g. "Approvals").
   */
  async clickLink(linkText: string) {
    await this.page
      .locator('div.page-content span.links-as-tabs a')
      .filter({ hasText: new RegExp(linkText, 'i') })
      .first()
      .click();
  }

  /**
   * Returns the currently active workflow tab link text.
   */
  async getActiveTab(): Promise<string> {
    const activeLink = this.page.locator(SEL.workflowTabActive).first();
    const isVisible = await activeLink.isVisible().catch(() => false);
    if (!isVisible) return '';
    return (await activeLink.textContent())?.trim() ?? '';
  }

  /**
   * Switches to a workflow tab and waits for content to load.
   */
  async switchTo(tabText: string) {
    await this.clickLink(tabText);
  }

  /**
   * Asserts that a workflow tab link with the given text is visible.
   */
  async expectTabExists(tabText: string) {
    const tabLink = this.page
      .locator('div.page-content span.links-as-tabs a')
      .filter({ hasText: new RegExp(tabText, 'i') })
      .first();
    await expect(tabLink).toBeVisible({ timeout: 10_000 });
  }

  /**
   * Extracts the count badge number from a workflow tab, if present.
   */
  async getTabCount(tabText: string): Promise<number | null> {
    const tabLink = this.page
      .locator('div.page-content span.links-as-tabs a')
      .filter({ hasText: new RegExp(tabText, 'i') })
      .first();
    const text = (await tabLink.textContent()) ?? '';
    const match = text.match(/\((\d+)\)/);
    return match ? parseInt(match[1], 10) : null;
  }

  /**
   * Get all workflow tab counts as a record { tabName: count }.
   */
  async getAllTabCounts(): Promise<Record<string, number | null>> {
    const counts: Record<string, number | null> = {};
    const tabs = ['Approvals', 'Change requests', 'Pending revision',
      'Archive approvals', 'Feedback requests', 'Periodic review'];
    for (const tab of tabs) {
      counts[tab] = await this.getTabCount(tab);
    }
    return counts;
  }

  /**
   * Get the workflow table currently displayed (after switching to a tab).
   */
  getActiveTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.page.locator('table.ng-table').first());
  }

  /**
   * Check if a document with the given title exists in a specific workflow tab.
   */
  async isDocumentInTab(tabText: string, docTitle: string): Promise<boolean> {
    await this.switchTo(tabText);
    const table = this.getActiveTable();
    if (!(await table.hasData())) return false;
    return table.containsText(docTitle);
  }

  /**
   * Assert that a document IS present in a workflow tab.
   */
  async expectDocumentInTab(tabText: string, docTitle: string) {
    const found = await this.isDocumentInTab(tabText, docTitle);
    expect(
      found,
      `Expected document "${docTitle}" to be in "${tabText}" tab`,
    ).toBe(true);
  }

  /**
   * Assert that a document is NOT present in a workflow tab.
   */
  async expectDocumentNotInTab(tabText: string, docTitle: string) {
    const found = await this.isDocumentInTab(tabText, docTitle);
    expect(
      found,
      `Expected document "${docTitle}" to NOT be in "${tabText}" tab`,
    ).toBe(false);
  }

  /**
   * Verify a document moved from one workflow tab to another.
   */
  async verifyDocumentMovedBetweenTabs(
    docTitle: string,
    fromTab: string,
    toTab: string,
  ) {
    await this.expectDocumentInTab(toTab, docTitle);
    await this.expectDocumentNotInTab(fromTab, docTitle);
  }

  /**
   * Navigate to a document in a specific workflow tab by its title.
   */
  async navigateToDocumentInTab(tabText: string, docTitle: string): Promise<string> {
    await this.switchTo(tabText);
    const table = this.getActiveTable();
    await table.clickRowByText(docTitle);
    const match = this.page.url().match(/document[s]?\/(\d+|[a-f0-9-]+)/i);
    return match ? match[1] : '';
  }

  /**
   * Assert that a workflow tab's badge count changed by the expected delta.
   */
  async expectTabCountChanged(
    tabText: string,
    previousCounts: Record<string, number | null>,
    expectedDelta: number,
  ) {
    const currentCount = await this.getTabCount(tabText);
    const previousCount = previousCounts[tabText];
    if (previousCount !== null && currentCount !== null) {
      expect(
        currentCount,
        `Expected "${tabText}" count to change by ${expectedDelta} (was ${previousCount})`,
      ).toBe(previousCount + expectedDelta);
    }
  }
}
