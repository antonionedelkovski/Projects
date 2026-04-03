import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { SidebarComponent } from '../components/sidebar.component';
import { ENV } from '@config/env';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { safeIsVisible, waitForAngular, confirmDialog, dismissWhatsNewModal } from '@helpers/waits';

const SS_SELECTORS: CrudSelectors = {
  pageTitle: SEL.ssPageTitle,
  dataTable: SEL.ssDataTable,
  searchInput: SEL.ssSearchInput,
  addButton: SEL.ssAddButton,
  saveButton: SEL.ssSaveButton,
  cancelButton: SEL.ssCancelButton,
  deleteButton: SEL.ssDeleteButton,
};

/**
 * System Setup Departments page — organizational structure management.
 */
export class SSDepartmentsPage extends CrudBasePage {
  readonly expectedUrlPattern = /system-controls.*department/i;
  readonly expectedHeading = /Department/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = SS_SELECTORS;
  readonly departmentsTable: Locator;
  private readonly sidebar: SidebarComponent;

  constructor(page: Page) {
    super(page, SS_SELECTORS);
    this.sidebar = new SidebarComponent(page);
    this.tableLocator = page.locator(SEL.ssDataTable).first();
    this.departmentsTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
    await this.sidebar.navigateToSubMenu('System Controls', 'Departments');
    await waitForAngular(this.page);
    await dismissWhatsNewModal(this.page);
    await this.dataTable.sortByDateModifiedDesc();
    await waitForAngular(this.page);
  }

  /**
   * Click the Edit action link for a department row to open the edit modal.
   * SS pages use inline CRUD — clickRowByText() would click the "Modified by"
   * username link instead. Use clickRowActionByText('Edit') for correct behavior.
   */
  async clickDepartment(name: string) {
    await this.dataTable.clickRowActionByText(name, 'Edit');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /**
   * Delete a department directly from the table row via the per-row Delete link.
   * Handles the confirm dialog automatically. Resilient — no-op if row not found.
   */
  async deleteByName(name: string) {
    const found = await this.dataTable.containsText(name);
    if (!found) return;
    await this.dataTable.clickRowActionByText(name, 'Delete');
    await confirmDialog(this.page);
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Minimal getFieldValue — attribute lookup only, no label fallback. */
  override async getFieldValue(label: string): Promise<string> {
    const input = this.page.locator([
      `input[name*="${label}" i]`,
      `input[placeholder*="${label}" i]`,
      `input[ng-model*="${label}" i]`,
    ].join(', ')).first();
    const isVisible = await safeIsVisible(input, 3_000);
    if (isVisible) return await input.inputValue();
    return '';
  }
}
