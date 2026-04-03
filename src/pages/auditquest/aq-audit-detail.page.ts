import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * AuditQuest Audit Detail page — individual audit with plan, execute, report tabs.
 * Reached by clicking an audit row from the audits list or dashboard.
 *
 * URL pattern: /auditquest/sites/lawrence-qa/audit/details/{guid}
 */
export class AQAuditDetailPage extends BasePage {
  readonly expectedUrlPattern = /auditquest.*audit/i;
  readonly expectedHeading = /Audit/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;
  readonly statusBadge: Locator;

  // Tabs — AQ tabs may be <a>, <button>, or <li> elements
  readonly planTab: Locator;
  readonly executeTab: Locator;
  readonly reportTab: Locator;
  readonly findingsTab: Locator;
  readonly historyTab: Locator;

  // Action buttons
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly deleteButton: Locator;

  constructor(page: Page) {
    super(page);

    // AQ headings use role="heading" + aria-level, not actual <h1> tags
    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.breadcrumbs = page.locator(SEL.aqBreadcrumbs);
    this.pageContent = page.getByRole('heading', { level: 1 }).first().locator('..');
    this.statusBadge = page.locator(SEL.aqStatusBadge).first();

    // Tabs — try multiple selector patterns
    this.planTab = page
      .locator('a, button, li, [role="tab"]')
      .filter({ hasText: /^Plan$/i })
      .first();
    this.executeTab = page
      .locator('a, button, li, [role="tab"]')
      .filter({ hasText: /^Execute$/i })
      .first();
    this.reportTab = page
      .locator('a, button, li, [role="tab"]')
      .filter({ hasText: /^Report$/i })
      .first();
    this.findingsTab = page
      .locator('a, button, li, [role="tab"]')
      .filter({ hasText: /^Findings$/i })
      .first();
    this.historyTab = page
      .locator('a, button, li, [role="tab"]')
      .filter({ hasText: /^History$/i })
      .first();

    this.saveButton = page.locator(SEL.aqSaveButton).first();
    this.cancelButton = page.locator(SEL.aqCancelButton).first();
    this.deleteButton = page.locator(SEL.aqDeleteButton).first();
  }

  async clickTab(tabName: string) {
    const tab = this.page
      .locator('a, button, li, [role="tab"]')
      .filter({ hasText: new RegExp(`^${tabName}$`, 'i') })
      .first();
    await tab.click();
    await waitForAngular(this.page);
  }

  async getTitle(): Promise<string> {
    const text = await this.heading.textContent();
    return text?.trim() ?? '';
  }

  async getStatus(): Promise<string> {
    if (await safeIsVisible(this.statusBadge, 5_000)) {
      const text = await this.statusBadge.textContent();
      return text?.trim() ?? '';
    }
    return '';
  }

  async clickSave() {
    await this.saveButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  async clickDelete() {
    await this.deleteButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  async isActionAvailable(actionText: string): Promise<boolean> {
    const btn = this.page
      .locator('a, button')
      .filter({ hasText: new RegExp(actionText, 'i') })
      .first();
    return safeIsVisible(btn, 5_000);
  }
}
