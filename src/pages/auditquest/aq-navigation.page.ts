import { type Page } from '@playwright/test';
import { AQSidebarComponent } from './aq-sidebar.component';
import { ENV } from '@config/env';
import { waitForAngular } from '@helpers/waits';

/**
 * AuditQuest navigation helper — maps sidebar links to AQ modules.
 *
 * Actual AQ sidebar items:
 *   Dashboard (direct), Audits (expand), Improvements (Findings) (expand),
 *   Master schedule plans (expand), Calendar (expand), Certifications (expand),
 *   System Controls (expand), Settings (direct).
 */
export class AQNavigationPage {
  readonly page: Page;
  readonly sidebar: AQSidebarComponent;

  constructor(page: Page) {
    this.page = page;
    this.sidebar = new AQSidebarComponent(page);
  }

  async navigateToDashboard() {
    await this.page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
    // Dismiss "All Apps" overlay if it accidentally opened (blue blur backdrop)
    await this.dismissAllAppsOverlay();
    // Ensure sidebar is fully loaded before attempting navigation
    await this.sidebar.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
  }

  /** Close the "All Apps" overlay if it is open (prevents blue blur blocking tests). */
  private async dismissAllAppsOverlay() {
    const overlay = this.page.locator('.app-selector-overlay, .all-apps-overlay, [class*="app-selector"]').first();
    if (await overlay.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await this.page.keyboard.press('Escape');
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
    }
  }

  async navigateToAudits() {
    // "Audits" is expandable — clicking it only toggles the sub-menu.
    // Navigate to "All audits" sub-page for the full audit list.
    await this.sidebar.navigateToSubMenu('Audits', 'All audits');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToAuditsSubMenu(childText: string) {
    await this.sidebar.navigateToSubMenu('Audits', childText);
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToFindings() {
    await this.sidebar.navigateTo('Improvements (Findings)');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToFindingsSubMenu(childText: string) {
    await this.sidebar.navigateToSubMenu('Improvements (Findings)', childText);
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToMasterSchedule() {
    await this.sidebar.navigateTo('Master schedule plans');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToMasterScheduleSubMenu(childText: string) {
    await this.sidebar.navigateToSubMenu('Master schedule plans', childText);
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToCalendar() {
    await this.sidebar.navigateTo('Calendar');
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(this.page);
  }

  async navigateToCertifications() {
    await this.sidebar.navigateTo('Certifications');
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

  async navigateToFollowUp(): Promise<boolean> {
    // Follow-up does not exist as a sidebar item or sub-menu in AQ.
    // Return false so callers can skip.
    return false;
  }

  async navigateToAuditHistory(): Promise<boolean> {
    // Audit History does not exist as a sidebar item or sub-menu in AQ.
    // Return false so callers can skip.
    return false;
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
