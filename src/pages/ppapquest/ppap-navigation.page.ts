import { type Page } from '@playwright/test';
import { PPAPSidebarComponent } from './ppap-sidebar.component';
import { ENV } from '@config/env';
import { waitForAngular } from '@helpers/waits';

/**
 * PPAPQuest navigation helper — maps sidebar links to PPAP modules.
 *
 * Sidebar items:
 *   Dashboard (direct), PPAP (expand → My PPAP, My facility, All PPAP, All PPAP requests, Draft requests),
 *   Color - Part number (direct), System Controls (expand → 16 items), Settings (direct).
 */
export class PPAPNavigationPage {
  readonly page: Page;
  readonly sidebar: PPAPSidebarComponent;

  constructor(page: Page) {
    this.page = page;
    this.sidebar = new PPAPSidebarComponent(page);
  }

  async navigateToDashboard() {
    await this.page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
    await this.sidebar.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  }

  async navigateToAllPpap() {
    await this.sidebar.navigateToSubMenu('PPAP', 'All PPAP');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToMyPpap() {
    await this.sidebar.navigateToSubMenu('PPAP', 'My PPAP');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToAllRequests() {
    await this.sidebar.navigateToSubMenu('PPAP', 'All PPAP requests');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToDraftRequests() {
    await this.sidebar.navigateToSubMenu('PPAP', 'Draft requests');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToColorPartNumber() {
    await this.sidebar.navigateTo('Color - Part number');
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
