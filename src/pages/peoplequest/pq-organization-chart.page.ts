import { type Page, type Locator } from '@playwright/test';
import { BasePage } from '../base.page';
import { ENV } from '@config/env';
import { waitForPQReady, waitForAngular, safeIsVisible, waitForNetworkIdle, dismissWhatsNewModal } from '@helpers/waits';
import { SidebarComponent } from '../components/sidebar.component';

/**
 * PeopleQuest Organization Chart page — read-only org chart visualization.
 */
export class PQOrganizationChartPage extends BasePage {
  readonly expectedUrlPattern = /peoplequest.*(org|chart)/i;
  readonly expectedHeading = /Organization|Org.*Chart/i;

  readonly heading: Locator;
  readonly chartContainer: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.locator('.theme-page-heading, .page-title, h1, h2, h3').first();
    this.chartContainer = page.locator(
      '.org-chart, [class*="orgchart"], [class*="org-chart"], ' +
      '.chart-container, [class*="chart"], .page-content',
    ).first();
  }

  async goto() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(this.page, 5_000);
    await dismissWhatsNewModal(this.page);
    const sidebar = new SidebarComponent(this.page);
    // Try multiple sidebar paths — text may vary across environments
    const variants = ['Organization Chart', 'Org Chart', 'Organization'];
    for (const text of variants) {
      try {
        if (await sidebar.hasLink(text)) {
          await sidebar.navigateTo(text);
          await this.page.waitForLoadState('domcontentloaded');
          await waitForPQReady(this.page);
          return;
        }
      } catch { continue; }
    }
    // Fallback: try sub-menu under Personnel Profiles
    await sidebar.navigateToSubMenu('Personnel Profiles', 'Organization Chart').catch(() => {});
    await this.page.waitForLoadState('domcontentloaded');
    await waitForPQReady(this.page);
  }

  /** Check if the chart content area has visible content. */
  async hasChartContent(): Promise<boolean> {
    const visible = await safeIsVisible(this.chartContainer, 10_000);
    if (!visible) return false;
    const text = await this.chartContainer.textContent().catch(() => '');
    return (text?.trim().length ?? 0) > 0;
  }

  /** Get the page heading text. */
  async getHeadingText(): Promise<string> {
    await waitForAngular(this.page);
    return (await this.heading.textContent().catch(() => ''))?.trim() ?? '';
  }
}
