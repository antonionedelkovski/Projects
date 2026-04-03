import { type Page } from '@playwright/test';
import { PPRSidebarComponent } from './ppr-sidebar.component';
import { ENV } from '@config/env';
import { waitForAngular } from '@helpers/waits';

/**
 * PPRQuest navigation helper — maps sidebar links to PPR modules.
 *
 * Sidebar items (PRRQuest — URL base is /prrquest/):
 *   Dashboard, Reports, Daily Quality Report, Safety Observations,
 *   Problems (expand → My/All/Overdue/Quick/Deleted/etc.),
 *   Tasks, Corrective Action Tasks, Quality Alerts, Dispositions, Costs, RMA,
 *   Decision Trees, System Controls (expand → 30+ sub-items), Settings.
 */
export class PPRNavigationPage {
  readonly page: Page;
  readonly sidebar: PPRSidebarComponent;

  constructor(page: Page) {
    this.page = page;
    this.sidebar = new PPRSidebarComponent(page);
  }

  async navigateToDashboard() {
    await this.page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
    await this.sidebar.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  }

  async navigateToAllProblems() {
    await this.sidebar.navigateToSubMenu('Problems', 'All problems');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToMyProblems() {
    await this.sidebar.navigateToSubMenu('Problems', 'My problems');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToMyFacility() {
    await this.sidebar.navigateToSubMenu('Problems', 'My facility problems');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToSystemControls() {
    await this.sidebar.navigateTo('System Controls');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToSystemControlsSubMenu(childText: string) {
    await this.sidebar.navigateToSubMenu('System Controls', childText);
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToSettings() {
    await this.sidebar.navigateTo('Settings');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToSubItem(parentText: string, childText: string) {
    await this.sidebar.navigateToSubMenu(parentText, childText);
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async getSidebarLinks(): Promise<string[]> {
    return this.sidebar.getLinkTexts();
  }
}
