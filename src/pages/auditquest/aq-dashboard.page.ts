import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { AQSidebarComponent } from './aq-sidebar.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * AuditQuest Dashboard — main landing page.
 *
 * AQ uses a modern UI with ARIA role-based headings (NOT actual <h1>/<h2> tags):
 * - `role="heading" aria-level="1"` for page title
 * - `role="heading" aria-level="2"` for section headings
 * - `<nav aria-label="breadcrumb">` for breadcrumbs
 * - `<header>` for top bar
 * - Div-based data grids (not table.ng-table)
 * - "My pending:" summary bar with approval counts
 *
 * Dashboard sections:
 *   Finding Approvals, My pending improvements, My Pending Audits, My Facility Open Audits
 */
export class AQDashboardPage extends BasePage {
  readonly expectedUrlPattern = /auditquest.*dashboard/;
  readonly expectedHeading = /Dashboard|Audit/i;

  readonly sidebar: AQSidebarComponent;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;
  readonly headerBar: Locator;

  readonly pendingSummary: Locator;
  readonly sectionHeadings: Locator;
  readonly newAuditButton: Locator;
  readonly searchBox: Locator;

  constructor(page: Page) {
    super(page);

    this.sidebar = new AQSidebarComponent(page);

    // AQ headings use role="heading" + aria-level, not actual <h1>/<h2> tags
    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.breadcrumbs = page.locator(SEL.aqBreadcrumbs);
    this.pageContent = page.getByRole('heading', { level: 1 }).first().locator('..');
    this.headerBar = page.locator(SEL.aqHeader).first();

    this.pendingSummary = page.getByText('My pending:');
    this.sectionHeadings = page.getByRole('heading', { level: 2 });
    this.newAuditButton = page.getByRole('button', { name: /New audit/i });
    this.searchBox = page.getByRole('combobox');
  }

  async goto() {
    await this.page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(this.page);
    // Dismiss "All Apps" overlay if it accidentally opened (blue blur backdrop)
    await this.dismissAllAppsOverlay();
    // Wait for heading to appear (ensures page content is rendered)
    await this.heading.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    // Wait for dashboard AJAX content to finish loading
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Close the "All Apps" overlay if it is open (prevents blue blur blocking tests). */
  private async dismissAllAppsOverlay() {
    // The All Apps overlay uses a backdrop that blurs the page content
    const overlay = this.page.locator('.app-selector-overlay, .all-apps-overlay, [class*="app-selector"]').first();
    if (await overlay.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await this.page.keyboard.press('Escape');
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
    }
  }

  /** Get the text of all level-2 section headings on the dashboard. */
  async getSectionNames(): Promise<string[]> {
    // Wait for at least one section heading to render (AJAX-loaded content)
    await this.sectionHeadings.first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    const count = await this.sectionHeadings.count();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await this.sectionHeadings.nth(i).textContent();
      if (text?.trim()) names.push(text.trim());
    }
    return names;
  }

  /** Get count of dashboard table sections (identified by level-2 headings). */
  async getSectionCount(): Promise<number> {
    // Wait for at least one section heading to render (AJAX-loaded content)
    await this.sectionHeadings.first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    return this.sectionHeadings.count();
  }

  /** Check if the "My pending:" summary bar is visible. */
  async hasPendingSummary(): Promise<boolean> {
    return safeIsVisible(this.pendingSummary, 10_000);
  }

  /** Get sidebar link texts. */
  async getSidebarLinks(): Promise<string[]> {
    return this.sidebar.getLinkTexts();
  }
}
