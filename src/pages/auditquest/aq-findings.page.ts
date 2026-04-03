import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { AQSidebarComponent } from './aq-sidebar.component';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { ENV } from '@config/env';

const AQ_SELECTORS: CrudSelectors = {
  pageTitle: SEL.aqPageTitle,
  dataTable: 'table',
  searchInput: SEL.aqSearchInput,
  addButton: SEL.aqAddButton,
  saveButton: SEL.aqSaveButton,
  cancelButton: SEL.aqCancelButton,
  deleteButton: SEL.aqDeleteButton,
  breadcrumbs: SEL.aqBreadcrumbs,
};

/**
 * AuditQuest Findings page — findings/improvements list and detail.
 * Reached via sidebar: "Improvements (Findings)" → sub-item.
 */
export class AQFindingsPage extends CrudBasePage {
  readonly expectedUrlPattern = /auditquest.*(?:finding|improvement)/i;
  readonly expectedHeading = /Finding|Improvement/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = AQ_SELECTORS;
  readonly findingsTable: Locator;
  readonly categoryFilter: Locator;

  constructor(page: Page) {
    super(page, AQ_SELECTORS);
    this.tableLocator = page.locator('table').first();
    this.findingsTable = this.tableLocator;
    this.categoryFilter = page.locator(
      'select[name*="category" i], select[ng-model*="category" i], [role="combobox"]:near(:text("Category"))',
    ).first();
  }

  async goto() {
    await this.page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    const sidebar = new AQSidebarComponent(this.page);
    // Navigate to "All Improvements (Findings)" under "Improvements (Findings)"
    await sidebar.navigateToSubMenu('Improvements (Findings)', 'All Improvements');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  override async search(query: string): Promise<boolean> {
    const combobox = this.page.getByRole('combobox').first();
    if (await safeIsVisible(combobox, 3_000)) {
      await combobox.fill(query);
      await waitForAngular(this.page);
      return true;
    }
    const searchInput = this.page.locator(SEL.aqSearchInput).first();
    if (await safeIsVisible(searchInput, 3_000)) {
      await searchInput.fill(query);
      await waitForAngular(this.page);
      return true;
    }
    return false;
  }

  async clickFinding(name: string) {
    await this.page.getByRole('link', { name }).first().click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async filterByCategory(category: string) {
    if (await safeIsVisible(this.categoryFilter, 3_000)) {
      await this.categoryFilter.selectOption({ label: category });
      await waitForAngular(this.page);
    }
  }

  async hasCategoryIndicators(): Promise<boolean> {
    const indicators = this.page.locator(
      '.badge, .label, [class*="category"], [class*="finding-type"], [class*="status"]',
    );
    return (await indicators.count()) > 0;
  }
}
