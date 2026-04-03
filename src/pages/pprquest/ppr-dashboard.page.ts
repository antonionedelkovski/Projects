import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { PPRSidebarComponent } from './ppr-sidebar.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPRQuest Dashboard — main landing page.
 *
 * PRRQuest uses the same modern UI framework as AuditQuest/PPAPQuest (NOT AngularJS).
 * URL base: /prrquest/ (NOT /pprquest/)
 * - `<h3>` for page heading (Dashboard), `<h4>` for section headings
 * - Standard HTML tables for dashboard data grids
 *
 * Dashboard sections (H4 headings):
 *   Waiting for acceptance, Quick problems, My pending corrective actions, Problem maturity status
 */
export class PPRDashboardPage extends BasePage {
  readonly expectedUrlPattern = /prrquest.*dashboard/;
  readonly expectedHeading = /Dashboard/i;

  readonly sidebar: PPRSidebarComponent;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;
  readonly headerBar: Locator;

  readonly statusTabs: Locator;
  readonly sectionHeadings: Locator;
  readonly newProblemButton: Locator;
  readonly searchBox: Locator;
  readonly exportButton: Locator;

  readonly pendingTable: Locator;
  readonly assignedTable: Locator;
  readonly recentTable: Locator;

  constructor(page: Page) {
    super(page);

    this.sidebar = new PPRSidebarComponent(page);

    this.heading = page.locator(SEL.pprDashboardHeading).first();
    this.breadcrumbs = page.locator(SEL.pprBreadcrumbs);
    this.pageContent = this.heading.locator('..');
    this.headerBar = page.locator(SEL.pprHeader).first();

    this.statusTabs = page.locator(SEL.pprStatusTabs).first();
    this.sectionHeadings = page.locator(SEL.pprSectionHeadings);
    this.newProblemButton = page.locator(SEL.pprNewButton).first();
    this.searchBox = page.locator(SEL.pprDashboardSearchMatch).first();
    this.exportButton = page.locator(SEL.pprExportButton).first();

    this.pendingTable = page.locator(SEL.pprDashboardTable).first();
    this.assignedTable = page.locator(SEL.pprDashboardTable).nth(1);
    this.recentTable = page.locator(SEL.pprDashboardTable).nth(2);
  }

  override async goto() {
    await this.page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    await this.heading.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Get the text of all level-2 section headings on the dashboard. */
  async getSectionNames(): Promise<string[]> {
    await this.sectionHeadings.first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    const count = await this.sectionHeadings.count();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await this.sectionHeadings.nth(i).textContent();
      if (text?.trim()) names.push(text.trim());
    }
    return names;
  }

  /** Get count of dashboard table sections. */
  async getSectionCount(): Promise<number> {
    await this.sectionHeadings.first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    return this.sectionHeadings.count();
  }

  /** Get status tab texts with counts. */
  async getStatusTabTexts(): Promise<string[]> {
    const tabs = this.page.locator('[role="tab"], .nav-tabs a, .nav-tabs li, .status-tab');
    const count = await tabs.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await tabs.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  /** Click a status tab by text. */
  async clickStatusTab(tabText: string) {
    const tab = this.page
      .locator('[role="tab"], .nav-tabs a, .nav-tabs li')
      .filter({ hasText: new RegExp(tabText, 'i') })
      .first();
    await tab.click();
    await waitForAngular(this.page);
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Click a problem row in the pending table by ID text. */
  async clickProblemRow(problemId: string) {
    const row = this.page.locator('table tbody tr a, table tbody tr td a').filter({ hasText: problemId }).first();
    await row.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Click the "New Problem" button. */
  async clickNewProblem() {
    await this.newProblemButton.click();
    await waitForAngular(this.page);
  }

  /** Fill the search combobox. */
  async searchByTitleOrId(query: string) {
    await this.searchBox.click();
    await this.searchBox.fill(query);
    await waitForAngular(this.page);
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Get sidebar link texts. */
  async getSidebarLinks(): Promise<string[]> {
    return this.sidebar.getLinkTexts();
  }

  /** Check if a table section has data rows. */
  async sectionHasData(tableLocator: Locator): Promise<boolean> {
    const rows = tableLocator.locator('tbody tr');
    const count = await rows.count().catch(() => 0);
    return count > 0;
  }

  /** Get table column headers. */
  async getTableHeaders(tableLocator: Locator): Promise<string[]> {
    // Try thead th first, then fall back to any th (table may lack <thead> wrapper)
    let headers = tableLocator.locator('thead th');
    let count = await headers.count();
    if (count === 0) {
      headers = tableLocator.locator('th');
      count = await headers.count();
    }
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await headers.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  /** Check if export button is visible. */
  async hasExportButton(): Promise<boolean> {
    return safeIsVisible(this.exportButton, 5_000);
  }
}
