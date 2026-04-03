import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';

export class NavigationPage {
  readonly page: Page;
  readonly breadcrumbs: Locator;

  constructor(page: Page) {
    this.page = page;
    this.breadcrumbs = page.locator(SEL.breadcrumbs);
  }

  async expectBreadcrumbVisible() {
    await expect(this.breadcrumbs).toBeVisible();
  }

  async clickBreadcrumb(text: string) {
    await this.breadcrumbs.getByRole('link', { name: new RegExp(text, 'i') }).click();
  }

  async getBreadcrumbItems(): Promise<string[]> {
    const items = this.breadcrumbs.locator('a, span, li');
    const count = await items.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await items.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  async navigateBack() {
    await this.page.goBack();
  }

  async navigateForward() {
    await this.page.goForward();
  }
}
