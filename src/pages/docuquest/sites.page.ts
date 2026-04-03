import { type Page, type Locator, expect } from '@playwright/test';

export class SitesPage {
  readonly page: Page;
  readonly siteSwitcher: Locator;
  readonly siteList: Locator;

  constructor(page: Page) {
    this.page = page;
    this.siteSwitcher = page.locator(
      '[data-testid="site-switcher"], .site-selector, .site-dropdown',
    );
    this.siteList = page.locator(
      '[data-testid="site-list"], .site-list, [role="listbox"]',
    );
  }

  async openSiteSwitcher() {
    await this.siteSwitcher.click();
    await expect(this.siteList).toBeVisible();
  }

  async switchToSite(siteName: string) {
    await this.openSiteSwitcher();
    await this.siteList.getByText(siteName, { exact: false }).click();
    await this.page.waitForLoadState('networkidle');
  }

  async expectCurrentSite(siteName: string) {
    await expect(this.siteSwitcher).toContainText(siteName);
  }
}
