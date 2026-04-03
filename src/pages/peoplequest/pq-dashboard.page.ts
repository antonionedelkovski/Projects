import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { SidebarComponent } from '../components/sidebar.component';
import { HeaderComponent } from '../components/header.component';
import { DataTableComponent } from '../components/data-table.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForPQReady } from '@helpers/waits';

/**
 * PeopleQuest Training Dashboard — main landing page.
 * Shows training status overview, compliance metrics, and summary tables.
 */
export class PQDashboardPage extends BasePage {
  readonly expectedUrlPattern = /peoplequest.*dashboard/;
  readonly expectedHeading = /Dashboard|Training/i;

  readonly sidebar: SidebarComponent;
  readonly header: HeaderComponent;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;

  // Dashboard widgets/portlets
  readonly widgets: Locator;
  readonly trainingSummary: Locator;

  // Primary data table(s)
  readonly primaryTable: Locator;

  constructor(page: Page) {
    super(page);

    this.sidebar = new SidebarComponent(page);
    this.header = new HeaderComponent(page);

    this.heading = page.locator(SEL.pqPageTitle);
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
    this.pageContent = page.locator(SEL.pqPageContent);

    this.widgets = page.locator(SEL.pqDashboardWidgets);
    this.trainingSummary = page.locator(SEL.pqTrainingSummary);

    this.primaryTable = page.locator(SEL.pqDataTable).first();
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForPQReady(this.page);
  }

  /** Get the first DataTableComponent on the dashboard. */
  get dataTable(): DataTableComponent {
    return new DataTableComponent(this.page, this.primaryTable);
  }

  /** Get a DataTableComponent scoped by a section heading. */
  sectionTable(heading: string): DataTableComponent {
    const table = this.page.locator(SEL.pqPageContent)
      .getByText(heading, { exact: false }).first()
      .locator('xpath=ancestor::div[.//table[contains(@class, "ng-table")]][1]')
      .locator(SEL.pqDataTable)
      .first();
    return new DataTableComponent(this.page, table);
  }

  /** Get count of widget/portlet sections visible. */
  async getWidgetCount(): Promise<number> {
    return this.widgets.count();
  }

  /** Check if training summary section is present. */
  async hasTrainingSummary(): Promise<boolean> {
    return (await this.trainingSummary.count()) > 0;
  }
}
