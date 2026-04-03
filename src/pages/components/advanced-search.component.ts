import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';
import { getTextContents } from '@helpers/locator-utils';

/**
 * Advanced Search panel component.
 *
 * Provides metadata-based search with multiple criteria fields
 * (name, type, part number, etc.). Accessible from frontpage or dashboard.
 */
export class AdvancedSearchComponent {
  readonly toggle: Locator;
  readonly panel: Locator;
  readonly nameField: Locator;
  readonly typeField: Locator;
  readonly partNumberField: Locator;
  readonly clearButton: Locator;
  readonly submitButton: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.toggle = page.locator(SEL.advancedSearchToggle).first();
    this.panel = page.locator(SEL.advancedSearchPanel).first();
    this.nameField = page.locator(SEL.advancedSearchNameField).first();
    this.typeField = page.locator(SEL.advancedSearchTypeField).first();
    this.partNumberField = page.locator(SEL.advancedSearchPartNumberField).first();
    this.clearButton = page.locator(SEL.advancedSearchClearButton).first();
    this.submitButton = page.locator(SEL.advancedSearchSubmitButton).first();
  }

  /** Open the advanced search panel. */
  async open() {
    const panelVisible = await safeIsVisible(this.panel, 2_000);
    if (!panelVisible) {
      await this.toggle.click();
      await expect(this.panel).toBeVisible({ timeout: 10_000 });
    }
  }

  /** Check if the panel is currently visible. */
  async isOpen(): Promise<boolean> {
    return safeIsVisible(this.panel, 2_000);
  }

  /** Fill the name search field. */
  async fillName(name: string) {
    await this.nameField.waitFor({ state: 'visible', timeout: 5_000 });
    await this.nameField.clear();
    await this.nameField.fill(name);
  }

  /** Select or fill the document type field. */
  async fillType(type: string) {
    const isSelect = await this.typeField.evaluate(
      (el) => el.tagName.toLowerCase() === 'select',
    ).catch(() => false);

    if (isSelect) {
      await this.typeField.selectOption({ label: type });
    } else {
      await this.typeField.click();
      const option = this.page.locator('.ui-select-choices-row')
        .filter({ hasText: new RegExp(type, 'i') }).first();
      await expect(option).toBeVisible({ timeout: 5_000 });
      await option.click();
    }
  }

  /** Fill the part number field. */
  async fillPartNumber(partNumber: string) {
    await this.partNumberField.waitFor({ state: 'visible', timeout: 5_000 });
    await this.partNumberField.clear();
    await this.partNumberField.fill(partNumber);
  }

  /** Click the search / submit button. */
  async submit() {
    await this.submitButton.click();
    await this.page.waitForLoadState('networkidle');
  }

  /** Click the clear / reset button. */
  async clear() {
    await this.clearButton.click();
  }

  /** Get all visible criteria field labels. */
  async getVisibleFieldLabels(): Promise<string[]> {
    return getTextContents(this.page.locator(`${SEL.advancedSearchPanel} label`));
  }
}
