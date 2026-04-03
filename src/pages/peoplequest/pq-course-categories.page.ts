import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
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
 * PeopleQuest Course Categories page — categorization of training courses.
 * Likely under System Controls or Courses sub-menu.
 */
export class PQCourseCategoriesPage extends CrudBasePage {
  readonly expectedUrlPattern = /peoplequest.*(category|course.*categor)/i;
  readonly expectedHeading = /Course.*Categor|Categor/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = PQ_SELECTORS;
  protected override readonly expectToastOnSave = false;
  readonly categoriesTable: Locator;

  constructor(page: Page) {
    super(page, PQ_SELECTORS);
    this.tableLocator = page.locator(SEL.pqDataTable).first();
    this.categoriesTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    // Try System Controls sub-menu first (most likely location)
    const paths = [
      { parent: 'System Controls', child: 'Course Categories' },
      { parent: 'System Controls', child: 'Course Category' },
      { parent: 'Courses', child: 'Course Categories' },
      { parent: 'Courses', child: 'Categories' },
    ];
    for (const { parent, child } of paths) {
      try {
        await sidebar.navigateToSubMenu(parent, child);
        await this.page.waitForLoadState('domcontentloaded');
        await waitForPQReady(this.page);
        return;
      } catch { continue; }
    }
    // Fallback: direct link
    await sidebar.navigateTo('Course Categories').catch(() => {});
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  /** PQ search: expand filter panel → fill filter → submit. */
  override async search(query: string): Promise<boolean> {
    const filterInput = this.page.locator(
      '.page-content input.form-control[type="text"]:not(.ui-select-search):not(.ui-select-focusser)',
    ).first();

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

    const searchSubmit = this.page.locator('.page-content button:has-text("Search")').first();
    if (await safeIsVisible(searchSubmit, 3_000)) {
      await searchSubmit.click();
      await waitForAngular(this.page);
    }
    return true;
  }
}
