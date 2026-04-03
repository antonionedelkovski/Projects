import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { SidebarComponent } from '../components/sidebar.component';
import { HeaderComponent } from '../components/header.component';
import { ENV } from '@config/env';
import { BasePage } from '../base.page';


/**
 * System Setup Dashboard — main landing page for the admin configuration module.
 * URL: /isoquest/sites/{site}/dashboard
 */
export class SSDashboardPage extends BasePage {
  readonly expectedUrlPattern = /isoquest.*dashboard/;
  readonly expectedHeading = /Dashboard/i;

  readonly sidebar: SidebarComponent;
  readonly header: HeaderComponent;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly pageContent: Locator;

  constructor(page: Page) {
    super(page);

    this.sidebar = new SidebarComponent(page);
    this.header = new HeaderComponent(page);

    this.heading = page.locator(SEL.ssDashboardHeading).first();
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
    this.pageContent = page.locator(SEL.ssPageContent);
  }

  async goto() {
    await this.page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
  }

  /** Get all visible sidebar link texts for module discovery. */
  async getSidebarLinks(): Promise<string[]> {
    return this.sidebar.getLinkTexts();
  }
}
