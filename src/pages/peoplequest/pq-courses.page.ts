import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { waitForPQReady, waitForAngular, safeIsVisible, waitForNetworkIdle, dismissModalIfPresent, dismissWhatsNewModal } from '@helpers/waits';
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
 * PeopleQuest Courses page — course catalog management.
 */
export class PQCoursesPage extends CrudBasePage {
  readonly expectedUrlPattern = /peoplequest.*course/i;
  readonly expectedHeading = /Courses/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = PQ_SELECTORS;
  protected override readonly expectToastOnSave = false;
  readonly coursesTable: Locator;

  constructor(page: Page) {
    super(page, PQ_SELECTORS);
    this.tableLocator = page.locator(SEL.pqDataTable).first();
    this.coursesTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    await sidebar.navigateTo('Courses');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  /** Override clickAdd: PQ Courses opens an inline form row, not a modal.
   *  Wait for `input#title` to appear after clicking "New Course". */
  override async clickAdd() {
    await dismissModalIfPresent(this.page);
    await this.addButton.click();
    await this.page.locator('input#title').waitFor({ state: 'visible', timeout: 10_000 });
    await waitForAngular(this.page);
  }

  /** PQ search: expand filter panel → fill title filter → submit. */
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

  /**
   * Override fillForm: strategy 0 targets the inline form's input#title specifically,
   * before broader selectors that would match the search panel's Title input first (DOM order).
   */
  override async fillForm(fields: Record<string, string>) {
    for (const [label, value] of Object.entries(fields)) {
      // Strategy 0: exact ID match — targets inline form inputs (e.g. input#title when
      // "New Course" row is open) before broader selectors that may match search panel first.
      const exactId = this.page.locator(`input#${label}`);
      if (await safeIsVisible(exactId, 1_000)) {
        if (!await exactId.isDisabled().catch(() => false)) {
          await exactId.fill(value);
          await waitForAngular(this.page);
          continue;
        }
      }

      // Fall back to base fillForm for other fields
      await super.fillForm({ [label]: value });
    }
  }

  /** Click a course row by name to navigate to detail. Searches first to handle pagination. */
  async clickCourse(name: string) {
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

  /** Get linked jobs table on course detail page. */
  getLinkedJobsTable(): DataTableComponent {
    const table = this.page.locator(SEL.pqDetailSection)
      .locator(SEL.pqDataTable).first();
    return new DataTableComponent(this.page, table);
  }

  /** Get a sub-table within a named section on the detail page. */
  getSubTableByHeading(heading: string): DataTableComponent {
    const section = this.page.locator(`xpath=//h3[contains(., "${heading}")] | //h4[contains(., "${heading}")] | //*[contains(@class,"portlet-title")]//*[contains(., "${heading}")]`)
      .first()
      .locator('xpath=ancestor::*[contains(@class,"portlet") or contains(@class,"panel") or contains(@class,"section")][1]');
    const table = section.locator(SEL.pqDataTable).first();
    return new DataTableComponent(this.page, table);
  }
}
