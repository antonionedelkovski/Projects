import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForPQReady, safeIsVisible, waitForAngular, waitForNetworkIdle, dismissWhatsNewModal } from '@helpers/waits';
import { SidebarComponent } from '../components/sidebar.component';

/**
 * PeopleQuest Reports page — covers Job, Personnel, Test, Course reports.
 */
export class PQReportsPage extends BasePage {
  readonly expectedUrlPattern = /peoplequest.*report/i;
  readonly expectedHeading = /Reports/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly reportTable: Locator;
  readonly reportSelector: Locator;
  readonly exportButton: Locator;

  constructor(page: Page) {
    super(page);
    // PQ Reports page may use h3, h2 or .page-title depending on the view
    this.heading = page.locator('h3.page-title, h2.page-title, h4.page-title, .page-title, h3, h2').first();
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
    this.reportTable = page.locator(SEL.pqReportTable).first();
    this.reportSelector = page.locator(SEL.pqReportSelector).first();
    this.exportButton = page.locator(SEL.pqExportButton).first();
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    await sidebar.navigateTo('Reports');
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  get dataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.reportTable);
  }

  /** Select a report type from the dropdown. Throws if selector not available or type not found. */
  async selectReportType(type: string) {
    const visible = await safeIsVisible(this.reportSelector, 5_000);
    if (!visible) throw new Error(`Report selector not visible — cannot select "${type}"`);
    await this.reportSelector.selectOption({ label: type });
    await waitForAngular(this.page);
  }

  /** Check if export button is available. */
  async hasExportButton(): Promise<boolean> {
    return safeIsVisible(this.exportButton, 3_000);
  }

  /** Navigate to report by sidebar sub-menu (e.g. Reports → By Job). */
  async navigateToReportByType(reportType: string) {
    const link = this.page.locator(SEL.pqPageContent)
      .getByRole('link', { name: new RegExp(reportType, 'i') }).first();
    const isVisible = await safeIsVisible(link, 3_000);
    if (isVisible) {
      await link.click();
      await this.page.waitForLoadState('domcontentloaded');
    }
  }
}
