import { type Page, type Locator, expect } from '@playwright/test';
import { safeIsVisible, waitForAngular } from '@helpers/waits';
import { getTextContents } from '@helpers/locator-utils';

/**
 * DataTableComponent -- wraps one of the ng-table instances on the dashboard.
 *
 * NOTE: The dashboard has NO widgets. It has 3 data tables (table.ng-table):
 *   1. "Waiting for my response" approvals
 *   2. "My Draft Documents"
 *   3. "My Issued Documents"
 */
export class DataTableComponent {
  readonly root: Locator;
  private readonly page: Page;

  constructor(page: Page, root: Locator) {
    this.page = page;
    this.root = root;
  }

  /** Get column headers from the thead. */
  async getColumnHeaders(): Promise<string[]> {
    return getTextContents(this.root.locator('thead th'));
  }

  /** Get the number of data rows (tbody tr). */
  async getRowCount(): Promise<number> {
    return this.root.locator('tbody tr').count();
  }

  /** Check whether the table has any data rows. */
  async hasData(): Promise<boolean> {
    // Wait briefly for the table root to be present
    const tableVisible = await safeIsVisible(this.root, 5_000);
    if (!tableVisible) return false;
    const rowCount = await this.getRowCount();
    if (rowCount === 0) return false;
    const noRecords = this.root.locator('tbody').getByText(/no records|no data|no results/i);
    const noRecordsVisible = await safeIsVisible(noRecords, 1_000);
    return !noRecordsVisible;
  }

  /** Click the first data row, preferring an <a> link for navigation. */
  async clickFirstRow() {
    const firstRow = this.root.locator('tbody tr').first();
    const link = firstRow.locator('td a').first();
    if ((await link.count()) > 0 && await link.isVisible().catch(() => false)) {
      await link.click();
    } else {
      await firstRow.click();
    }
  }

  /** Get text content of a specific cell by row and column index (0-based). */
  async getCellText(rowIndex: number, colIndex: number): Promise<string> {
    const cell = this.root.locator('tbody tr').nth(rowIndex).locator('td').nth(colIndex);
    return (await cell.textContent())?.trim() ?? '';
  }

  /**
   * Get the index of the first column containing alphabetic text.
   * Skips checkbox columns and empty/numeric-only columns.
   */
  async getFirstDataColumnIndex(): Promise<number> {
    const rows = this.root.locator('tbody tr');
    const rowCount = await rows.count();
    if (rowCount === 0) return 0;
    const cells = rows.first().locator('td');
    const cellCount = await cells.count();
    for (let col = 0; col < cellCount; col++) {
      const hasCheckbox = await cells.nth(col).locator('input[type="checkbox"]').count();
      if (hasCheckbox > 0) continue;
      const text = (await cells.nth(col).textContent())?.trim() ?? '';
      if (text.length > 0 && /[a-zA-Z]/.test(text)) return col;
    }
    // Fallback: first non-checkbox column
    for (let col = 0; col < cellCount; col++) {
      const hasCheckbox = await cells.nth(col).locator('input[type="checkbox"]').count();
      if (hasCheckbox === 0) return col;
    }
    return 0;
  }

  /** Get the document name text from a specific row (auto-detects the name column). */
  async getDocName(rowIndex: number): Promise<string> {
    const col = await this.getFirstDataColumnIndex();
    return this.getCellText(rowIndex, col);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Deep verification methods
  // ═══════════════════════════════════════════════════════════════════════════

  /** Get all cell values for a specific row as a string array. */
  async getRowData(rowIndex: number): Promise<string[]> {
    const cells = this.root.locator('tbody tr').nth(rowIndex).locator('td');
    const count = await cells.count();
    const values: string[] = [];
    for (let i = 0; i < count; i++) {
      values.push((await cells.nth(i).textContent())?.trim() ?? '');
    }
    return values;
  }

  /** Get the first meaningful column text from every data row (auto-detects name column). */
  async getAllFirstColumnTexts(): Promise<string[]> {
    if (!(await this.hasData())) return [];
    const startCol = await this.getFirstDataColumnIndex();
    const rows = this.root.locator('tbody tr');
    const count = await rows.count();

    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await rows.nth(i).locator('td').nth(startCol).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  /** Find the row index containing the given text (case-insensitive). Returns -1 if not found. */
  async findRowIndexByText(searchText: string): Promise<number> {
    if (!(await this.hasData())) return -1;
    const rows = this.root.locator('tbody tr');
    const count = await rows.count();
    const needle = searchText.toLowerCase();
    for (let i = 0; i < count; i++) {
      // Cap per-row textContent so a single stale/detached row doesn't burn
      // the global 30s action timeout — that produced ghost "deleted from list"
      // failures on qa-auto where ng-table re-renders during the scan.
      const rowText = (await rows.nth(i).textContent({ timeout: 5_000 }).catch(() => '')) ?? '';
      if (rowText.toLowerCase().includes(needle)) return i;
    }
    return -1;
  }

  /** Check if any row contains the given text (current page only). */
  async containsText(searchText: string): Promise<boolean> {
    return (await this.findRowIndexByText(searchText)) >= 0;
  }

  /** Check if any row contains the given text, searching across paginated pages. */
  async containsTextAcrossPages(searchText: string, maxPages = 5): Promise<boolean> {
    return (await this.findRowAcrossPages(searchText, maxPages)) >= 0;
  }

  /**
   * Wait for a row matching `searchText` to NO LONGER be in the table —
   * the counterpart of waitForRowWithText. Use after archive/delete actions
   * where qa-auto's UI may lag behind the server-side state change.
   */
  async waitForRowRemoved(
    searchText: string,
    opts: { timeoutMs?: number; maxPages?: number; reloadFn?: () => Promise<void> } = {},
  ): Promise<boolean> {
    const timeoutMs = opts.timeoutMs ?? 30_000;
    const maxPages = opts.maxPages ?? 5;
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const stillThere = await this.containsTextAcrossPages(searchText, maxPages).catch(() => false);
      if (!stillThere) return true;
      if (opts.reloadFn) {
        await opts.reloadFn().catch(() => {});
      } else {
        await this.page.waitForTimeout(2_000);
      }
    }
    return false;
  }

  /**
   * Wait for a row matching `searchText` to appear in the table, retrying
   * across paginated pages and tolerating server-side indexing lag.
   *
   * Use this for post-upload "doc should be in Draft/Issued" assertions where
   * the upload returned 200 but the table view hasn't refreshed yet, or where
   * data-seed entities push the new row off page 1.
   *
   * Returns true when found within `timeoutMs`. Returns false otherwise (no
   * throw — callers can branch).
   */
  async waitForRowWithText(
    searchText: string,
    opts: { timeoutMs?: number; maxPages?: number; reloadFn?: () => Promise<void> } = {},
  ): Promise<boolean> {
    const timeoutMs = opts.timeoutMs ?? 30_000;
    const maxPages = opts.maxPages ?? 5;
    const start = Date.now();
    let attempt = 0;
    while (Date.now() - start < timeoutMs) {
      attempt++;
      const found = await this.containsTextAcrossPages(searchText, maxPages).catch(() => false);
      if (found) return true;
      // If caller provided a reload function (e.g. dashboardPage.goto), use it
      // to refresh the table view between attempts. Otherwise just wait.
      if (opts.reloadFn) {
        await opts.reloadFn().catch(() => {});
      } else {
        // ng-table sometimes needs an interaction to re-fetch; wait then retry.
        await this.page.waitForTimeout(2_000);
      }
    }
    return false;
  }

  /** Click the row containing the given text, preferring an <a> link.
   *  Automatically tries pagination (up to 3 pages) if not found on current page.
   *  Throws if not found on any page. */
  async clickRowByText(searchText: string) {
    let idx = await this.findRowIndexByText(searchText);
    if (idx < 0) {
      // Try pagination before throwing
      idx = await this.findRowAcrossPages(searchText, 3);
      if (idx < 0) throw new Error(`No row found containing "${searchText}"`);
    }
    const row = this.root.locator('tbody tr').nth(idx);
    const link = row.locator('td a').first();
    if ((await link.count()) > 0 && await link.isVisible().catch(() => false)) {
      await link.click();
    } else {
      await row.click();
    }
  }

  /**
   * Click a specific action button (e.g. "Edit", "Delete") within the row
   * containing the given text. Used for inline CRUD pages with per-row actions.
   */
  async clickRowActionByText(searchText: string, actionText: string) {
    let idx = await this.findRowIndexByText(searchText);
    if (idx < 0) {
      idx = await this.findRowAcrossPages(searchText, 3);
      if (idx < 0) throw new Error(`No row found containing "${searchText}"`);
    }
    const row = this.root.locator('tbody tr').nth(idx);
    const action = row.locator(`a:has-text("${actionText}"), button:has-text("${actionText}")`).first();
    await action.click();
  }

  /**
   * Assert that a row containing the given text exists in this table.
   * Polls current page first, then tries pagination (up to 3 pages).
   *
   * Default timeout is 30s to tolerate qa-auto server-side indexing lag.
   * Tests that need a tighter assertion can pass an explicit timeoutMs.
   *
   * @param reloadFn   optional callback invoked between polling attempts when
   *                   the row hasn't appeared. Use this for upload→Draft flows
   *                   where the dashboard's data fetch happened BEFORE the
   *                   server finished indexing the new row — repeated in-page
   *                   polling won't help, but a fresh `dashboardPage.goto()`
   *                   refetches and surfaces the row.
   */
  async expectRowWithText(
    text: string,
    message?: string,
    timeoutMs = 30_000,
    reloadFn?: () => Promise<void>,
  ) {
    let firstAttempt = true;
    await expect(async () => {
      if (!firstAttempt && reloadFn) {
        await reloadFn().catch(() => {});
      }
      firstAttempt = false;
      let found = await this.containsText(text);
      if (!found) {
        // Try pagination before failing
        const idx = await this.findRowAcrossPages(text, 3);
        found = idx >= 0;
      }
      expect(found, message ?? `Expected table to contain row with "${text}"`).toBe(true);
    }).toPass({ timeout: timeoutMs, intervals: [500, 1_000, 2_000, 5_000] });
  }

  /**
   * Assert that NO row containing the given text exists in this table.
   * Polls for up to `timeoutMs` to allow AngularJS table refresh after mutations.
   */
  async expectNoRowWithText(text: string, message?: string, timeoutMs = 10_000) {
    await expect(async () => {
      const found = await this.containsText(text);
      expect(found, message ?? `Expected table NOT to contain row with "${text}"`).toBe(false);
    }).toPass({ timeout: timeoutMs, intervals: [500, 1_000, 2_000] });
  }

  /**
   * Sort the table by clicking a column header until descending order is achieved.
   * ng-table cycles: unsorted → asc → desc → unsorted.
   * Checks the actual sort indicator class after each click (max 3 clicks).
   */
  async sortByColumnHeader(headerText: string, direction: 'asc' | 'desc' = 'desc') {
    const header = this.root.locator('thead th').filter({ hasText: new RegExp(headerText, 'i') }).first();
    const isVisible = await safeIsVisible(header, 5_000);
    if (!isVisible) return;

    const targetClass = direction === 'desc' ? 'sort-desc' : 'sort-asc';

    for (let i = 0; i < 3; i++) {
      const classes = await header.getAttribute('class') ?? '';
      if (classes.includes(targetClass)) return;
      await header.click();
      // Sort triggers an AngularJS digest; wait for it before re-checking the class.
      await waitForAngular(this.page);
    }
  }

  /** Sort table by "Date modified" descending so newest entities appear on page 1. */
  async sortByDateModifiedDesc() {
    await this.sortByColumnHeader('Date modified', 'desc');
  }

  /** Get data row count excluding "no records" placeholder rows. */
  async getDataRowCount(): Promise<number> {
    if (!(await this.hasData())) return 0;
    return this.getRowCount();
  }

  /** Assert the table has exactly N data rows. */
  async expectRowCount(expected: number, message?: string) {
    const actual = await this.getDataRowCount();
    expect(actual, message ?? `Expected ${expected} rows but found ${actual}`).toBe(expected);
  }

  /** Assert the table has at least N data rows. */
  async expectMinRows(min: number, message?: string) {
    const actual = await this.getDataRowCount();
    expect(
      actual,
      message ?? `Expected at least ${min} rows but found ${actual}`,
    ).toBeGreaterThanOrEqual(min);
  }

  /**
   * Search for a row across multiple table pages via pagination.
   * Returns the row index on the page where it was found, or -1 if not found.
   */
  async findRowAcrossPages(searchText: string, maxPages = 5): Promise<number> {
    // Check current page first
    const idx = await this.findRowIndexByText(searchText);
    if (idx >= 0) return idx;

    // Look for pagination controls
    const pagination = this.page.locator('.pagination');
    const hasPagination = await pagination.isVisible().catch(() => false);
    if (!hasPagination) return -1;

    for (let p = 1; p < maxPages; p++) {
      // Locate the <li> that wraps the "next" control directly, so we can check
      // its `disabled` class without an XPath ancestor walk (AP-12).
      const nextLi = pagination.locator('li').filter({
        has: this.page.locator('a, button').filter({ hasText: /next|›|»/i }),
      }).first();
      const nextBtn = nextLi.locator('a, button').first();
      const nextVisible = await nextBtn.isVisible().catch(() => false);
      if (!nextVisible) break;

      // Check if "next" is disabled (last page)
      const parentClasses = await nextLi.getAttribute('class').catch(() => '');
      if (parentClasses?.includes('disabled')) break;

      // Use force:true to bypass actionability checks — modal backdrops or
      // overlays can block the pagination button even after modal dismiss.
      await nextBtn.click({ force: true, timeout: 5_000 }).catch(async () => {
        // Fallback: remove any stale modal backdrops and retry
        await this.page.evaluate(() => {
          document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
          document.body.classList.remove('modal-open');
        }).catch(() => {});
        await nextBtn.click({ force: true, timeout: 5_000 });
      });
      // Pagination click triggers an AngularJS digest + table re-render.
      await waitForAngular(this.page);

      const foundIdx = await this.findRowIndexByText(searchText);
      if (foundIdx >= 0) return foundIdx;
    }

    return -1;
  }

  /**
   * Click a row by text, searching across paginated pages if needed.
   * Throws if not found on any page.
   */
  async clickRowByTextAcrossPages(searchText: string) {
    const idx = await this.findRowAcrossPages(searchText);
    if (idx < 0) throw new Error(`No row found containing "${searchText}" (checked multiple pages)`);
    const row = this.root.locator('tbody tr').nth(idx);
    const link = row.locator('td a').first();
    if ((await link.count()) > 0 && await link.isVisible().catch(() => false)) {
      await link.click();
    } else {
      await row.click();
    }
  }

  /** Get a map of column header → cell value for a given row. */
  async getRowAsRecord(rowIndex: number): Promise<Record<string, string>> {
    const headers = await this.getColumnHeaders();
    const values = await this.getRowData(rowIndex);
    const record: Record<string, string> = {};
    for (let i = 0; i < headers.length && i < values.length; i++) {
      record[headers[i]] = values[i];
    }
    return record;
  }
}
