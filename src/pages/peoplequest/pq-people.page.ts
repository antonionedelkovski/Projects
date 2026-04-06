import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { waitForPQReady, waitForAngular, safeIsVisible, waitForNetworkIdle, dismissWhatsNewModal } from '@helpers/waits';
import { SidebarComponent } from '../components/sidebar.component';

const PQ_SELECTORS: CrudSelectors = {
  pageTitle: SEL.pqPageTitle,
  dataTable: SEL.pqDataTable,
  searchInput: SEL.pqSearchInput,
  addButton: SEL.pqAddButton,
  saveButton: SEL.pqSaveButton,
  cancelButton: SEL.pqCancelButton,
  deleteButton: SEL.pqDeleteButton,
};

/**
 * PeopleQuest People/Personnel page — employee records with training status.
 */
export class PQPeoplePage extends CrudBasePage {
  readonly expectedUrlPattern = /peoplequest.*(people|personnel)/i;
  readonly expectedHeading = /People|Personnel/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = PQ_SELECTORS;
  protected override readonly expectToastOnSave = false;
  readonly peopleTable: Locator;
  readonly complianceIndicators: Locator;

  constructor(page: Page) {
    super(page, PQ_SELECTORS);
    this.tableLocator = page.locator(SEL.pqDataTable).first();
    this.peopleTable = this.tableLocator;
    this.complianceIndicators = page.locator(SEL.pqComplianceIndicator);
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    await sidebar.navigateToSubMenu('Personnel Profiles', 'All Personnel Profiles');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  /** PQ search: expand filter panel → fill name filter → click Search. */
  override async search(query: string): Promise<boolean> {
    const filterInput = this.page.locator(
      '.page-content input.form-control[type="text"]:not(.ui-select-search):not(.ui-select-focusser)',
    ).first();

    // If the filter panel is collapsed, expand it by clicking the "Search" section heading.
    // NOTE: Do NOT use .theme-search-arrow — that is the global "My Apps" portal toggle, not a
    // table filter toggle. Clicking it opens the app-selector overlay, breaking the page state.
    if (!await filterInput.isVisible().catch(() => false)) {
      const searchHeading = this.page.locator(
        '.page-content h3:has-text("Search"), .page-content h4:has-text("Search"), .page-content h5:has-text("Search")',
      ).first();
      if (await safeIsVisible(searchHeading, 5_000)) {
        await searchHeading.click();
        await filterInput.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
      }
    }

    if (await filterInput.isVisible().catch(() => false)) {
      await filterInput.clear();
      await filterInput.fill(query);
      await filterInput.press('Enter');
      await waitForAngular(this.page);
    }

    // Also click the Search button if visible (some pages require explicit form submit)
    const searchSubmit = this.page.locator('.page-content button:has-text("Search")').first();
    if (await safeIsVisible(searchSubmit, 3_000)) {
      await searchSubmit.click();
      await waitForAngular(this.page);
    }
    // Wait for server-filtered results to arrive before callers check table content
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
    return true;
  }

  /** Click a person row by name to navigate to their detail page. Searches first to handle pagination. */
  async clickPerson(name: string) {
    const idx = await this.dataTable.findRowIndexByText(name);
    if (idx < 0) {
      await this.search(name);
      // Wait for server to return filtered results before looking for the row
      await this.page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(this.page);
    }
    await this.dataTable.clickRowByText(name);
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Get training status table on a person's detail page. */
  getPersonTrainingTable(): DataTableComponent {
    const table = this.page.locator(SEL.pqDetailSection)
      .locator(SEL.pqDataTable).first();
    return new DataTableComponent(this.page, table);
  }

  /** Check if compliance indicators are visible. */
  async hasComplianceIndicators(): Promise<boolean> {
    return (await this.complianceIndicators.count()) > 0;
  }

  /** Get a sub-table within a named section on the person detail page. */
  getSubTableByHeading(heading: string): DataTableComponent {
    const section = this.page.locator(`xpath=//h3[contains(., "${heading}")] | //h4[contains(., "${heading}")] | //*[contains(@class,"portlet-title")]//*[contains(., "${heading}")]`)
      .first()
      .locator('xpath=ancestor::*[contains(@class,"portlet") or contains(@class,"panel") or contains(@class,"section")][1]');
    const table = section.locator(SEL.pqDataTable).first();
    return new DataTableComponent(this.page, table);
  }

  /** Get the Add button within a named sub-section on the detail page. */
  getSubSectionAddButton(heading: string) {
    const section = this.page.locator(`xpath=//h3[contains(., "${heading}")] | //h4[contains(., "${heading}")] | //*[contains(@class,"portlet-title")]//*[contains(., "${heading}")]`)
      .first()
      .locator('xpath=ancestor::*[contains(@class,"portlet") or contains(@class,"panel") or contains(@class,"section")][1]');
    return section.locator('button:has-text("Add"), a:has-text("Add"), button:has-text("New"), a:has-text("+")').first();
  }
}
