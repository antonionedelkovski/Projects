import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { SidebarComponent } from '../components/sidebar.component';
import { ENV } from '@config/env';
import { CrudBasePage, type CrudSelectors } from '../crud-base.page';
import { waitForPQReady, waitForAngular, safeIsVisible, waitForNetworkIdle, dismissModalIfPresent, dismissWhatsNewModal } from '@helpers/waits';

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
 * PeopleQuest Jobs page — job definitions with linked training requirements.
 */
export class PQJobsPage extends CrudBasePage {
  readonly expectedUrlPattern = /peoplequest.*job/i;
  readonly expectedHeading = /Jobs/i;

  protected readonly tableLocator: Locator;
  protected readonly selectors = PQ_SELECTORS;
  protected override readonly expectToastOnSave = false;
  readonly jobsTable: Locator;

  constructor(page: Page) {
    super(page, PQ_SELECTORS);
    this.tableLocator = page.locator(SEL.pqDataTable).first();
    this.jobsTable = this.tableLocator;
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    await sidebar.navigateToSubMenu('Jobs', 'All Jobs');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  /** Override clickAdd: PQ Jobs opens a modal form with input#title.
   *  Wait for `input#title` to appear after clicking "New Job". */
  override async clickAdd() {
    await dismissModalIfPresent(this.page);
    await this.addButton.click();
    // Modal form has input#title — wait for it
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

  /** Click a job row by name to navigate to detail. Searches first to handle pagination. */
  async clickJob(name: string) {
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

  /** Get training requirements section on a job detail page. */
  getTrainingRequirementsTable(): DataTableComponent {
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

  /** Get the Add button within a named sub-section on the detail page. */
  getSubSectionAddButton(heading: string) {
    const section = this.page.locator(`xpath=//h3[contains(., "${heading}")] | //h4[contains(., "${heading}")] | //*[contains(@class,"portlet-title")]//*[contains(., "${heading}")]`)
      .first()
      .locator('xpath=ancestor::*[contains(@class,"portlet") or contains(@class,"panel") or contains(@class,"section")][1]');
    return section.locator('button:has-text("Add"), a:has-text("Add"), button:has-text("New"), a:has-text("+")').first();
  }

  /**
   * Override fillForm to handle container-element targets (label `for` pointing
   * at a div/span instead of an input). Uses 5-strategy fallback with
   * safeIsVisible checks at each step to avoid timeouts.
   */
  override async fillForm(fields: Record<string, string>) {
    for (const [label, value] of Object.entries(fields)) {
      // Strategy 0: exact ID match — targets inline form inputs (e.g. input#title when
      // "New Job" row is open) before broader selectors that may match the search panel first.
      const exactId = this.page.locator(`input#${label}`);
      if (await safeIsVisible(exactId, 3_000)) {
        if (!await exactId.isDisabled().catch(() => false)) {
          await exactId.fill(value);
          await waitForAngular(this.page);
          continue;
        }
      }

      // Strategy 1: attribute-based matching
      const input = this.page.locator([
        `input[name*="${label}" i]`,
        `input[placeholder*="${label}" i]`,
        `input[ng-model*="${label}" i]`,
        `select[name*="${label}" i]`,
        `select[ng-model*="${label}" i]`,
        `textarea[name*="${label}" i]`,
      ].join(', ')).first();

      const isVisible = await safeIsVisible(input, 3_000);
      if (isVisible) {
        if (await input.isDisabled().catch(() => false)) continue;
        const tagName = await input.evaluate(el => el.tagName.toLowerCase());
        if (tagName === 'select') {
          await input.selectOption({ label: value });
        } else {
          await input.fill(value);
        }
        continue;
      }

      // Strategy 2: label[for] → #id (with container-element handling)
      const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
      const forAttr = await labelEl.getAttribute('for').catch(() => null);
      if (forAttr) {
        const target = this.page.locator(`#${forAttr}`);
        if (await safeIsVisible(target, 2_000)) {
          const isFillable = await target.evaluate(el =>
            ['INPUT', 'TEXTAREA'].includes(el.tagName),
          ).catch(() => false);
          if (isFillable) {
            await target.fill(value);
            continue;
          }
          // Container element — look for input/textarea inside it
          const innerInput = target.locator('input, textarea').first();
          if (await safeIsVisible(innerInput, 2_000)) {
            await innerInput.fill(value);
            continue;
          }
        }
      }

      // Strategy 3: Playwright's built-in getByLabel
      const byLabel = this.page.getByLabel(new RegExp(label, 'i')).first();
      if (await safeIsVisible(byLabel, 2_000)) {
        if (await byLabel.isDisabled().catch(() => false)) continue;
        const tagName = await byLabel.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await byLabel.selectOption({ label: value });
        } else {
          await byLabel.fill(value);
        }
        continue;
      }

      // Strategy 4: label parent → sibling input
      const siblingInput = labelEl.locator('..').locator('input:not([disabled]), select:not([disabled]), textarea:not([disabled])').first();
      if (await safeIsVisible(siblingInput, 2_000)) {
        const tagName = await siblingInput.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await siblingInput.selectOption({ label: value });
        } else {
          await siblingInput.fill(value);
        }
        continue;
      }

      // Strategy 5: grandparent search
      const gpInput = labelEl.locator('../..').locator('input:not([disabled]), select:not([disabled]), textarea:not([disabled])').first();
      if (await safeIsVisible(gpInput, 1_500)) {
        const tagName = await gpInput.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await gpInput.selectOption({ label: value });
        } else {
          await gpInput.fill(value);
        }
      }
    }
    await waitForAngular(this.page);
  }
}
