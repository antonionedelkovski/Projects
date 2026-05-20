import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest "All PPAP" list page.
 *
 * URL pattern: /ppapquest/sites/lawrence-qa/all-ppap (or similar)
 * Features: paginated table (208 entries), collapsible Search panel,
 * row checkboxes, "With selected" dropdown, Export.
 */
export class PPAPAllPage extends BasePage {
  readonly expectedUrlPattern = /ppapquest.*(?:all-ppap|ppap)/i;
  readonly expectedHeading = /All PPAP|PPAP/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly table: Locator;
  readonly tableRows: Locator;
  readonly searchPanel: Locator;
  readonly newPpapButton: Locator;
  readonly withSelectedDropdown: Locator;
  readonly exportButton: Locator;
  readonly pagination: Locator;
  readonly checkboxAll: Locator;

  constructor(page: Page) {
    super(page);

    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.breadcrumbs = page.locator(SEL.ppapBreadcrumbs);
    this.table = page.locator('table').first();
    this.tableRows = this.table.locator('tbody tr');
    this.searchPanel = page.locator('.search-panel, [class*="search"], .collapse').first();
    this.newPpapButton = page.locator(SEL.ppapNewButton).first();
    this.withSelectedDropdown = page.locator(SEL.ppapAllWithSelected).first();
    this.exportButton = page.locator(SEL.ppapExportButton).first();
    this.pagination = page.locator(SEL.ppapAllPagination).first();
    this.checkboxAll = this.table.locator('thead input[type="checkbox"]').first();
  }

  /** Get table column header texts. */
  async getTableHeaders(): Promise<string[]> {
    const headers = this.table.locator('thead th');
    const count = await headers.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await headers.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  /** Get count of visible table rows. */
  async getRowCount(): Promise<number> {
    return this.tableRows.count();
  }

  /** Click a PPAP row by its ID text. */
  async clickPpapById(ppapId: string) {
    const link = this.table.locator('tbody tr a').filter({ hasText: ppapId }).first();
    await link.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Expand the collapsible Search panel. */
  async expandSearch() {
    const searchHeading = this.page.locator('h3:has-text("Search"), h4:has-text("Search"), a:has-text("Search"), button:has-text("Search")').first();
    if (await safeIsVisible(searchHeading, 3_000)) {
      await searchHeading.click();
      // Expand triggers AngularJS digest; wait for it.
      await waitForAngular(this.page);
    }
  }

  /** Fill a search field by label. */
  async searchByField(fieldName: string, value: string) {
    await this.expandSearch();
    const input = this.page.locator(`input[name*="${fieldName}" i], input[placeholder*="${fieldName}" i]`).first();
    if (await safeIsVisible(input, 3_000)) {
      await input.fill(value);
      await waitForAngular(this.page);
    }
  }

  /** Select specific row checkboxes by index. */
  async selectRows(indices: number[]) {
    for (const idx of indices) {
      const checkbox = this.tableRows.nth(idx).locator('input[type="checkbox"]').first();
      await checkbox.check();
    }
  }

  /** Open "With selected" dropdown and click an action. */
  async clickWithSelected(action: string) {
    await this.withSelectedDropdown.click();
    await this.page
      .locator('.dropdown-menu a, .dropdown-menu button, [role="menuitem"]')
      .filter({ hasText: new RegExp(action, 'i') })
      .first()
      .click();
    await waitForAngular(this.page);
  }

  /** Extract pagination info text. */
  async getPaginationInfo(): Promise<string> {
    const info = this.page.locator('[class*="pagination-info"], .dataTables_info, [class*="showing"]').first();
    if (await safeIsVisible(info, 3_000)) {
      return (await info.textContent())?.trim() ?? '';
    }
    return '';
  }

  /** Search the PPAP table for a specific title. */
  async searchByTitle(title: string) {
    const combobox = this.page.getByRole('combobox').first();
    if (await safeIsVisible(combobox, 3_000)) {
      await combobox.click();
      await combobox.fill(title);
      await waitForAngular(this.page);
      await this.page.waitForLoadState('networkidle').catch(() => {});
      return;
    }
    await this.expandSearch();
    const searchInput = this.page.locator(SEL.ppapSearchInput).first();
    if (await safeIsVisible(searchInput, 3_000)) {
      await searchInput.fill(title);
      await waitForAngular(this.page);
    }
  }

  /** Check if a row with the given text exists in the table. */
  async hasRowWithText(text: string): Promise<boolean> {
    const row = this.tableRows.filter({ hasText: text });
    return (await row.count()) > 0;
  }
}
