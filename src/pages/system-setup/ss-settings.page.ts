import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { SidebarComponent } from '../components/sidebar.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForAngular, expectToast, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';

/**
 * System Setup Settings page — general system configuration.
 */
export class SSSettingsPage extends BasePage {
  readonly expectedUrlPattern = /settings.*global-settings/i;
  readonly expectedHeading = /Global settings/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;
  readonly formSection: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  private readonly sidebar: SidebarComponent;

  constructor(page: Page) {
    super(page);
    this.sidebar = new SidebarComponent(page);
    this.heading = page.locator(SEL.ssSettingsHeading).first();
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
    this.pageContent = page.locator(SEL.ssPageContent);
    this.formSection = page.locator(SEL.ssFormSection).first();
    this.saveButton = page.locator(SEL.ssSaveButton).first();
    this.cancelButton = page.locator(SEL.ssCancelButton).first();
  }

  async goto() {
    await this.page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
    await dismissWhatsNewModal(this.page);
    await waitForAngular(this.page);
    await this.sidebar.navigateToSubMenu('Settings', 'Global settings');
    await dismissWhatsNewModal(this.page);
    await waitForAngular(this.page);
  }

  /** Fill settings form fields by label matching. Skips disabled inputs. */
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

      const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
      const forAttr = await labelEl.getAttribute('for').catch(() => null);
      if (forAttr) {
        const target = this.page.locator(`#${forAttr}`);
        if (await target.isDisabled().catch(() => false)) continue;
        await target.fill(value);
        continue;
      }

      const byLabel = this.page.getByLabel(new RegExp(label, 'i')).first();
      const byLabelVisible = await safeIsVisible(byLabel, 3_000);
      if (byLabelVisible) {
        if (await byLabel.isDisabled().catch(() => false)) continue;
        await byLabel.fill(value);
        continue;
      }

      const siblingInput = labelEl.locator('..').locator('input:not([disabled]), select:not([disabled]), textarea:not([disabled])').first();
      const siblingVisible = await safeIsVisible(siblingInput, 3_000);
      if (siblingVisible) {
        const tagName = await siblingInput.evaluate(el => el.tagName.toLowerCase()).catch(() => 'input');
        if (tagName === 'select') {
          await siblingInput.selectOption({ label: value });
        } else {
          await siblingInput.fill(value);
        }
      }
    }
    await waitForAngular(this.page);
  }

  async clickSave() {
    await this.saveButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page).catch(() => {});
  }

  async saveAndExpectSuccess(pattern: RegExp = /success|saved|updated/i) {
    await this.clickSave();
    await expectToast(this.page, pattern);
  }

  async clickCancel() {
    await this.cancelButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async getFieldValue(label: string): Promise<string> {
    // Strategy 1: direct attribute match (name, placeholder, ng-model)
    const input = this.page.locator([
      `input[name*="${label}" i]`,
      `input[placeholder*="${label}" i]`,
      `input[ng-model*="${label}" i]`,
    ].join(', ')).first();
    const isVisible = await safeIsVisible(input, 3_000);
    if (isVisible) return await input.inputValue();

    // Strategy 2: label for="id" → find associated input
    const labelEl = this.page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
    const forAttr = await labelEl.getAttribute('for').catch(() => null);
    if (forAttr) {
      const target = this.page.locator(`#${forAttr}`);
      const targetVisible = await safeIsVisible(target, 3_000);
      if (targetVisible) return await target.inputValue();
    }

    // Strategy 3: getByLabel
    const byLabel = this.page.getByLabel(new RegExp(label, 'i')).first();
    const byLabelVisible = await safeIsVisible(byLabel, 3_000);
    if (byLabelVisible) return await byLabel.inputValue();

    // Strategy 4: sibling input of label
    const siblingInput = labelEl.locator('..').locator('input, select, textarea').first();
    const siblingVisible = await safeIsVisible(siblingInput, 3_000);
    if (siblingVisible) return await siblingInput.inputValue();

    return '';
  }

  /** Get all visible form field labels, excluding labels for disabled inputs. */
  async getFormFieldLabels(): Promise<string[]> {
    const labels = this.page.locator('.page-content label');
    const count = await labels.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const label = labels.nth(i);
      const text = (await label.textContent())?.trim() ?? '';
      if (!text) continue;
      const forAttr = await label.getAttribute('for').catch(() => null);
      if (forAttr) {
        const input = this.page.locator(`#${forAttr}`);
        const disabled = await input.isDisabled().catch(() => false);
        if (disabled) continue;
      }
      texts.push(text);
    }
    return texts;
  }
}
