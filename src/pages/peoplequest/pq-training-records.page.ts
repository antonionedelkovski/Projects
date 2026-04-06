import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForPQReady, waitForAngular, expectToast, safeIsVisible, confirmDialog, waitForNetworkIdle, dismissWhatsNewModal } from '@helpers/waits';
import { SidebarComponent } from '../components/sidebar.component';

/**
 * PeopleQuest Training Records page — individual training completion records.
 */
export class PQTrainingRecordsPage extends BasePage {
  readonly expectedUrlPattern = /peoplequest.*training/i;
  readonly expectedHeading = /Training/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly trainingTable: Locator;
  readonly searchInput: Locator;
  readonly statusFilter: Locator;
  readonly statusBadges: Locator;
  readonly addButton: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly deleteButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.locator(SEL.pqPageTitle);
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
    this.trainingTable = page.locator(SEL.pqDataTable).first();
    this.searchInput = page.locator(SEL.pqSearchInput).first();
    this.statusFilter = page.locator(SEL.pqStatusFilter).first();
    this.statusBadges = page.locator(SEL.pqStatusBadge);
    this.addButton = page.locator(SEL.pqAddButton).first();
    this.saveButton = page.locator(SEL.pqSaveButton).first();
    this.cancelButton = page.locator(SEL.pqCancelButton).first();
    this.deleteButton = page.locator(SEL.pqDeleteButton).first();
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    await sidebar.navigateToSubMenu('Training Records', 'All Training Records');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  get dataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.trainingTable);
  }

  /** Filter training records by status (e.g. completed, overdue, in-progress). */
  async filterByStatus(status: string) {
    await this.statusFilter.selectOption({ label: status });
    await waitForAngular(this.page);
  }

  /** PQ search: expand filter panel → fill filter → click Search. */
  async search(query: string) {
    const filterInput = this.page.locator(
      '.page-content input.form-control[type="text"]:not(.ui-select-search):not(.ui-select-focusser)',
    ).first();

    // If the filter panel is collapsed, expand it by clicking the "Search" section heading.
    // NOTE: Do NOT use .theme-search-arrow — that is the global "My Apps" portal toggle, not a
    // table filter toggle. Clicking it opens the app-selector overlay, breaking the page state.
    if (!await filterInput.isVisible().catch(() => false)) {
      const searchHeading = this.page.locator(
        '.page-content h3:has-text("Search"), .page-content h4:has-text("Search")',
      ).first();
      if (await safeIsVisible(searchHeading, 3_000)) {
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
  }

  /** Click a record row to navigate to detail. */
  async clickRecord(text: string) {
    await this.dataTable.clickRowByText(text);
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Check if status badges (completed/overdue/due) are visible. */
  async hasStatusBadges(): Promise<boolean> {
    return (await this.statusBadges.count()) > 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CRUD helpers
  // ═══════════════════════════════════════════════════════════════════════════

  async clickAdd() {
    await this.addButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async fillForm(fields: Record<string, string>) {
    for (const [label, value] of Object.entries(fields)) {
      // Strategy 1: attribute-based matching
      const input = this.page.locator([
        `input[name*="${label}" i]`,
        `input[placeholder*="${label}" i]`,
        `input[ng-model*="${label}" i]`,
        `select[name*="${label}" i]`,
        `select[ng-model*="${label}" i]`,
        `textarea[name*="${label}" i]`,
      ].join(', ')).first();

      const isVisible = await safeIsVisible(input, 5_000);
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

      // Strategy 2: label[for] → #id
      const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
      const forAttr = await labelEl.getAttribute('for').catch(() => null);
      if (forAttr) {
        const target = this.page.locator(`#${forAttr}`);
        if (await safeIsVisible(target, 3_000)) {
          if (await target.isDisabled().catch(() => false)) continue;
          await target.fill(value);
          continue;
        }
      }

      // Strategy 3: Playwright's built-in getByLabel
      const byLabel = this.page.getByLabel(new RegExp(label, 'i')).first();
      if (await safeIsVisible(byLabel, 3_000)) {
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
      if (await safeIsVisible(siblingInput, 3_000)) {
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
      if (await safeIsVisible(gpInput, 2_000)) {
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

  async clickSave() {
    await this.saveButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  async saveAndExpectSuccess(pattern: RegExp = /success|saved|created|updated/i) {
    await this.clickSave();
    await expectToast(this.page, pattern);
  }

  async clickDelete() {
    await this.deleteButton.click();
    await confirmDialog(this.page);
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  async deleteAndExpectSuccess(pattern: RegExp = /success|deleted|removed/i) {
    await this.clickDelete();
    await expectToast(this.page, pattern);
  }

  async clickCancel() {
    await this.cancelButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Get all form field labels visible on the current page. */
  async getFormFieldLabels(): Promise<string[]> {
    const labels = this.page.locator(`${SEL.pqFormSection} label, form label, .form-horizontal label, .form-group label`);
    const count = await labels.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await labels.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  async getFieldValue(label: string): Promise<string> {
    const input = this.page.locator([
      `input[name*="${label}" i]`,
      `input[placeholder*="${label}" i]`,
      `input[ng-model*="${label}" i]`,
      `textarea[name*="${label}" i]`,
    ].join(', ')).first();
    const isVisible = await safeIsVisible(input, 3_000);
    if (isVisible) {
      return await input.inputValue();
    }
    const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
    const forAttr = await labelEl.getAttribute('for').catch(() => null);
    if (forAttr) {
      return await this.page.locator(`#${forAttr}`).inputValue();
    }
    return '';
  }
}
