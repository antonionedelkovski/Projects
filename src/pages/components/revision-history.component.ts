import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';

/**
 * Revision History list component.
 *
 * Displays the revision list on the document detail page under the "Revisions" tab.
 *
 * DOM structure (after clicking the Revisions tab):
 *   table.table.table-striped
 *     thead > tr > th (Revision Number, Revised from, ..., Document Status, Date Created, Issued/Archived Date, Created by)
 *     tbody[ng-if="DocumentRevisions.length > 0"]
 *       tr[ng-repeat="revision in DocumentRevisions"]
 *         td (revision link) | td (revised from) | td (icons) | td (status) | td (date created) | td (issued date) | td (author)
 */
export class RevisionHistoryComponent {
  readonly tab: Locator;
  readonly list: Locator;
  readonly entries: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.tab = page.locator(SEL.revisionsTab).first();
    this.list = page.locator(SEL.revisionsList).first();
    this.entries = page.locator(SEL.revisionEntry);
  }

  /** Click the Revisions tab to open the revision list. */
  async openTab() {
    await this.tab.click();
    await this.page.waitForLoadState('networkidle');
    // Wait for the revision table to render after AngularJS fetches data
    await this.list.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
  }

  /** Check if the tab is visible. */
  async isTabVisible(): Promise<boolean> {
    return safeIsVisible(this.tab, 5_000);
  }

  /** Check if the revision list is visible. */
  async isListVisible(): Promise<boolean> {
    return safeIsVisible(this.list, 5_000);
  }

  /** Get the number of revision entries. */
  async getEntryCount(): Promise<number> {
    return this.entries.count();
  }

  /** Get revision data for a specific entry by index. */
  async getEntryData(index: number): Promise<{ version: string; date: string; author: string }> {
    const entry = this.entries.nth(index);
    const cells = entry.locator('td');
    const cellCount = await cells.count();

    // Columns: Revision Number (0), Revised from (1), icons (2), Document Status (3),
    //          Date Created (4), Issued/Archived Date (5), Created by (6)
    const version = cellCount > 0 ? (await cells.nth(0).textContent())?.trim() ?? '' : '';
    const date = cellCount > 4 ? (await cells.nth(4).textContent())?.trim() ?? '' : '';
    const author = cellCount > 6 ? (await cells.nth(6).textContent())?.trim() ?? '' : '';

    return { version, date, author };
  }

  /** Get all entry versions as an array. */
  async getAllVersions(): Promise<string[]> {
    const count = await this.getEntryCount();
    const versions: string[] = [];
    for (let i = 0; i < count; i++) {
      const data = await this.getEntryData(i);
      if (data.version) versions.push(data.version);
    }
    return versions;
  }

  /** Check if a specific entry is marked as active/current. */
  async isEntryActive(index: number): Promise<boolean> {
    const count = await this.entries.count();
    if (count <= index) return false;
    const entry = this.entries.nth(index);
    const classes = await entry.getAttribute('class') ?? '';
    return /active|current/i.test(classes);
  }

  /** Get comments for a specific revision entry. */
  async getEntryComments(index: number): Promise<string> {
    const count = await this.entries.count();
    if (count <= index) return '';
    const entry = this.entries.nth(index);
    const commentCell = entry.locator('[class*="comment"], td:last-child').first();
    const visible = await safeIsVisible(commentCell, 2_000);
    return visible ? (await commentCell.textContent())?.trim() ?? '' : '';
  }

  /** Get the badge count from the Revisions tab (e.g. "1" shown next to tab name). */
  async getTabBadgeCount(): Promise<number> {
    const tabText = (await this.tab.textContent()) ?? '';
    const match = tabText.match(/"?(\d+)"?/);
    return match ? parseInt(match[1], 10) : 0;
  }
}
