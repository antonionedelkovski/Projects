import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { ENV } from '@config/env';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { waitForAngular, dismissWhatsNewModal } from '@helpers/waits';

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
 * System Setup Users page — user management and profile administration.
 */
export class SSUsersPage extends CrudBasePage {
  readonly expectedUrlPattern = /isoquest.*personel/i;
  readonly expectedHeading = /Personnel|Users/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = SS_SELECTORS;
  readonly usersTable: Locator;

  constructor(page: Page) {
    super(page, SS_SELECTORS);
    this.tableLocator = page.locator(SEL.ssDataTable).first();
    this.usersTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(`${ENV.ssSitePath}/system-controls/personel`, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    await dismissWhatsNewModal(this.page);
    await this.dataTable.sortByDateModifiedDesc();
    await waitForAngular(this.page);
  }

  override async clickAdd() {
    await super.clickAdd();
    await dismissWhatsNewModal(this.page);
  }

  /** Click a user row by name to navigate to detail. */
  async clickUser(name: string) {
    await this.dataTable.clickRowByText(name);
    await this.page.waitForLoadState('domcontentloaded');
    await dismissWhatsNewModal(this.page);
  }
}
