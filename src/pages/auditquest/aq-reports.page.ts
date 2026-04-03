import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * AuditQuest Reports & Analytics page — trend reports, metrics.
 * May be under System Controls or a separate sidebar item.
 *
 * AQ uses a modern UI:
 * - `<h1>` page title (not h3.page-title)
 * - `<nav aria-label="breadcrumb">` (not ul.page-breadcrumb)
 * - `<table>` data grids (not table.ng-table)
 * - `[role="combobox"]` for search (not button.theme-search-arrow)
 */
export class AQReportsPage extends BasePage {
  readonly expectedUrlPattern = /auditquest.*report/i;
  readonly expectedHeading = /Report/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;
  readonly exportButton: Locator;
  readonly reportSelector: Locator;
  readonly reportTable: Locator;

  constructor(page: Page) {
    super(page);

    // AQ headings use role="heading" + aria-level, not actual <h1> tags
    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.breadcrumbs = page.locator(SEL.aqBreadcrumbs);
    this.pageContent = page.getByRole('heading', { level: 1 }).first().locator('..');
    this.exportButton = page
      .locator('button:has-text("Export"), a:has-text("Export")')
      .first();
    this.reportSelector = page
      .locator('select, [role="listbox"], [role="combobox"]')
      .first();
    this.reportTable = page.locator('table').first();
  }

  /** DataTableComponent wrapping the report table for row interaction. */
  get dataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.reportTable);
  }

  async goto() {
    // Reports page does not exist in AQ sidebar.
    // Navigate to dashboard so tests can skip gracefully.
    await this.page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  async hasExportButton(): Promise<boolean> {
    return safeIsVisible(this.exportButton, 5_000);
  }

  /** Get available report type options from the selector. */
  async getAvailableReportTypes(): Promise<string[]> {
    const tagName = await this.reportSelector
      .evaluate((el) => el.tagName.toLowerCase())
      .catch(() => 'unknown');
    if (tagName === 'select') {
      const options = this.reportSelector.locator('option');
      const count = await options.count();
      const types: string[] = [];
      for (let i = 0; i < count; i++) {
        const text = await options.nth(i).textContent();
        if (text?.trim()) types.push(text.trim());
      }
      return types;
    }
    // For combobox/listbox, return option texts
    const items = this.page.locator('[role="option"]');
    const count = await items.count();
    const types: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await items.nth(i).textContent();
      if (text?.trim()) types.push(text.trim());
    }
    return types;
  }

  /** Select a report type by visible label text. */
  async selectReportType(label: string) {
    const tagName = await this.reportSelector
      .evaluate((el) => el.tagName.toLowerCase())
      .catch(() => 'unknown');
    if (tagName === 'select') {
      await this.reportSelector.selectOption({ label });
    } else {
      await this.reportSelector.click();
      await this.page.locator('[role="option"]').filter({ hasText: label }).first().click();
    }
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }
}
