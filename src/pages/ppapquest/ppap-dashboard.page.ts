import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { PPAPSidebarComponent } from './ppap-sidebar.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest Dashboard — main landing page.
 *
 * PPAPQuest uses the same modern UI framework as AuditQuest (NOT AngularJS).
 * - `role="heading" aria-level="1|2"` for headings
 * - `nav[aria-label="breadcrumb"]` for breadcrumbs
 * - Div-based data grids for dashboard sections
 *
 * Dashboard sections:
 *   My pending PPAP, My pending requests, My draft PPAP
 * Status tabs:
 *   MY PENDING PPAP / My in progress / My pending closure / My closed
 */
export class PPAPDashboardPage extends BasePage {
  readonly expectedUrlPattern = /ppapquest.*dashboard/;
  readonly expectedHeading = /Dashboard/i;

  readonly sidebar: PPAPSidebarComponent;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;
  readonly headerBar: Locator;

  readonly statusTabs: Locator;
  readonly sectionHeadings: Locator;
  readonly newPpapButton: Locator;
  readonly searchBox: Locator;
  readonly exportButton: Locator;

  readonly pendingTable: Locator;
  readonly requestsTable: Locator;
  readonly draftTable: Locator;

  constructor(page: Page) {
    super(page);

    this.sidebar = new PPAPSidebarComponent(page);

    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.breadcrumbs = page.locator(SEL.ppapBreadcrumbs);
    this.pageContent = page.getByRole('heading', { level: 1 }).first().locator('..');
    this.headerBar = page.locator(SEL.ppapHeader).first();

    this.statusTabs = page.locator(SEL.ppapStatusTabs).first();
    this.sectionHeadings = page.getByRole('heading', { level: 2 });
    this.newPpapButton = page.locator(SEL.ppapNewButton).first();
    this.searchBox = page.getByRole('combobox').first();
    this.exportButton = page.locator(SEL.ppapExportButton).first();

    // Only match tables with th elements (skip layout/metadata tables without headers)
    this.pendingTable = page.locator(SEL.ppapDashboardTable).first();
    this.requestsTable = page.locator(SEL.ppapDashboardTable).nth(1);
    this.draftTable = page.locator(SEL.ppapDashboardTable).nth(2);
  }

  override async goto() {
    await this.page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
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
    const tabs = this.page.locator(SEL.ppapDetailTabs);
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
      .locator(SEL.ppapDetailTabs)
      .filter({ hasText: new RegExp(tabText, 'i') })
      .first();
    await tab.click();
    await waitForAngular(this.page);
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Click a PPAP row in the pending table by ID text. */
  async clickPpapRow(ppapId: string) {
    const row = this.page.locator(SEL.ppapTableRowLink).filter({ hasText: ppapId }).first();
    await row.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Click the "+ New PPAP" button. */
  async clickNewPpap() {
    await this.newPpapButton.click();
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
