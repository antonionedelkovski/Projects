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
 * AuditQuest Checklists page — checklist template management.
 * May be under System Controls, Certifications, or a separate sidebar item.
 */
export class AQChecklistsPage extends CrudBasePage {
  readonly expectedUrlPattern = /auditquest.*checklist/i;
  readonly expectedHeading = /Checklist/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = AQ_SELECTORS;
  readonly checklistsTable: Locator;

  constructor(page: Page) {
    super(page, AQ_SELECTORS);
    this.tableLocator = page.locator('table').first();
    this.checklistsTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    const sidebar = new AQSidebarComponent(this.page);

    // AQ has "Checklist groups" under System Controls (not "Checklists")
    await sidebar.navigateToSubMenu('System Controls', 'Checklist groups');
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

  async clickChecklist(name: string) {
    await this.page.getByRole('link', { name }).first().click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async hasChecklistItems(): Promise<boolean> {
    const items = this.page.locator(
      '[class*="checklist-item"], .checklist-row, input[type="checkbox"]',
    );
    return (await items.count()) > 0;
  }
}
