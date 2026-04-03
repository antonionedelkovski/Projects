import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { SidebarComponent } from '../components/sidebar.component';
import { ENV } from '@config/env';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { waitForAngular, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';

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
 * System Setup Roles page — role/permission management.
 */
export class SSRolesPage extends CrudBasePage {
  readonly expectedUrlPattern = /system-controls.*permission-profiles/i;
  readonly expectedHeading = /Permission profiles/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = SS_SELECTORS;
  readonly rolesTable: Locator;
  readonly permissionCheckboxes: Locator;
  private readonly sidebar: SidebarComponent;

  constructor(page: Page) {
    super(page, SS_SELECTORS);
    this.sidebar = new SidebarComponent(page);
    this.tableLocator = page.locator(SEL.ssDataTable).first();
    this.rolesTable = this.tableLocator;
    this.permissionCheckboxes = page.locator(SEL.ssPermissionCheckbox);
  }

  async goto() {
    await this.page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
    await this.sidebar.navigateToSubMenu('System Controls', 'Permission profiles');
    await waitForAngular(this.page);
    await dismissWhatsNewModal(this.page);
    await this.dataTable.sortByDateModifiedDesc();
    await waitForAngular(this.page);
  }

  /**
   * Click the Edit action for a role row to open the detail/edit view.
   * SS pages use inline CRUD — clickRowByText() clicks "Modified by" username link.
   */
  async clickRole(name: string) {
    await this.dataTable.clickRowActionByText(name, 'Edit');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Check if permission checkboxes are visible (on role detail). */
  async hasPermissionCheckboxes(): Promise<boolean> {
    return (await this.permissionCheckboxes.count()) > 0;
  }

  /** Toggle a permission checkbox by its label text. */
  async togglePermission(permissionLabel: string) {
    const checkbox = this.page.locator('label')
      .filter({ hasText: new RegExp(permissionLabel, 'i') })
      .locator('input[type="checkbox"]').first();
    const isVisible = await safeIsVisible(checkbox, 3_000);
    if (!isVisible) {
      const label = this.page.locator('label').filter({ hasText: new RegExp(permissionLabel, 'i') }).first();
      await label.click();
    } else {
      await checkbox.click();
    }
    await waitForAngular(this.page);
  }

  /** Get list of all permission label texts. */
  async getPermissionLabels(): Promise<string[]> {
    const labels = this.page.locator('label:has(input[type="checkbox"])');
    const count = await labels.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = (await labels.nth(i).textContent())?.trim() ?? '';
      if (text) texts.push(text);
    }
    return texts;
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
