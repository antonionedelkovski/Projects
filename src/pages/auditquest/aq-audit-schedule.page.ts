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
 * AuditQuest Master Schedule Plans page — schedule/program list and detail.
 * Reached via sidebar: "Master schedule plans" → sub-item.
 */
export class AQAuditSchedulePage extends CrudBasePage {
  readonly expectedUrlPattern = /auditquest.*schedule/i;
  readonly expectedHeading = /Schedule|Master schedule|Audit Program/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = AQ_SELECTORS;
  readonly schedulesTable: Locator;

  constructor(page: Page) {
    super(page, AQ_SELECTORS);
    // AQ may use div-based grids or tables; try table first, fall back to content area
    this.tableLocator = page.locator('table').first();
    this.schedulesTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    const sidebar = new AQSidebarComponent(this.page);
    // Navigate to "All audit plans" under "Master schedule plans"
    await sidebar.navigateToSubMenu('Master schedule plans', 'All audit plans');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  override async search(query: string): Promise<boolean> {
    // Try combobox search first (AQ modern UI pattern)
    const combobox = this.page.getByRole('combobox').first();
    if (await safeIsVisible(combobox, 3_000)) {
      await combobox.fill(query);
      await waitForAngular(this.page);
      return true;
    }
    // Fallback to standard search input
    const searchInput = this.page.locator(SEL.aqSearchInput).first();
    if (await safeIsVisible(searchInput, 3_000)) {
      await searchInput.fill(query);
      await waitForAngular(this.page);
      return true;
    }
    return false;
  }

  async clickSchedule(name: string) {
    await this.page.getByRole('link', { name }).first().click();
    await this.page.waitForLoadState('domcontentloaded');
  }
}
