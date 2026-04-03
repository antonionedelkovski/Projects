import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForAngular, expectToast, safeIsVisible, confirmDialog } from '@helpers/waits';

/**
 * System Setup Document Types page — document type/classification configuration.
 */
export class SSDocumentTypesPage extends BasePage {
  readonly expectedUrlPattern = /isoquest.*document.type/i;
  readonly expectedHeading = /Document Types/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly documentTypesTable: Locator;
  readonly searchInput: Locator;
  readonly addButton: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly deleteButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.locator(SEL.ssPageTitle);
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
    this.documentTypesTable = page.locator(SEL.ssDataTable).first();
    this.searchInput = page.locator(SEL.ssSearchInput).first();
    this.addButton = page.locator(SEL.ssAddButton).first();
    this.saveButton = page.locator(SEL.ssSaveButton).first();
    this.cancelButton = page.locator(SEL.ssCancelButton).first();
    this.deleteButton = page.locator(SEL.ssDeleteButton).first();
  }

  async goto() {
    await this.page.goto(`${ENV.ssSitePath}/document-types`, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
  }

  get dataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.documentTypesTable);
  }

  async clickType(name: string) {
    await this.dataTable.clickRowByText(name);
    await this.page.waitForLoadState('domcontentloaded');
  }

  async search(query: string) {
    const visible = await safeIsVisible(this.searchInput, 3_000);
    if (!visible) return;
    await this.searchInput.fill(query);
    await waitForAngular(this.page);
  }

  async clickAdd() {
    await this.addButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async fillForm(fields: Record<string, string>) {
    for (const [label, value] of Object.entries(fields)) {
      const input = this.page.locator([
        `input[name*="${label}" i]`,
        `input[placeholder*="${label}" i]`,
        `input[ng-model*="${label}" i]`,
        `select[name*="${label}" i]`,
        `select[ng-model*="${label}" i]`,
        `textarea[name*="${label}" i]`,
      ].join(', ')).first();

      const isVisible = await safeIsVisible(input, 5_000);
      if (!isVisible) {
        const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
        const forAttr = await labelEl.getAttribute('for').catch(() => null);
        if (forAttr) {
          await this.page.locator(`#${forAttr}`).fill(value);
          continue;
        }
        const siblingInput = labelEl.locator('..').locator('input, select, textarea').first();
        const tagName = await siblingInput.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await siblingInput.selectOption({ label: value });
        } else {
          await siblingInput.fill(value);
        }
        continue;
      }
      const tagName = await input.evaluate(el => el.tagName.toLowerCase());
      if (tagName === 'select') {
        await input.selectOption({ label: value });
      } else {
        await input.fill(value);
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

  async getFieldValue(label: string): Promise<string> {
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
