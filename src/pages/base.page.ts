import { type Page, type Locator, expect } from '@playwright/test';
import { isOidcLoginRedirect, reauthenticate } from '@helpers/session-guard';

export abstract class BasePage {
  constructor(public readonly page: Page) {}

  abstract readonly expectedUrlPattern: RegExp;
  abstract readonly expectedHeading: RegExp;

  /**
   * Override in subclasses whose page does not render the standard `h3.page-title`
   * element (AQ modern UI, PPAP/PPR detail pages). Default matches the legacy
   * AngularJS shell.
   */
  protected getHeadingLocator(): Locator {
    return this.page.locator('h3.page-title');
  }

  async goto(path?: string) {
    if (path) await this.page.goto(path, { waitUntil: 'domcontentloaded' });
  }

  async expectLoaded() {
    if (isOidcLoginRedirect(this.page)) {
      const cookies = await this.page.context().cookies();
      if (cookies.length > 0) {
        await reauthenticate(this.page);
        if (!this.expectedUrlPattern.test(this.page.url())) {
          await this.goto();
        }
      }
    }

    await expect(this.page).toHaveURL(this.expectedUrlPattern);
    const heading = this.getHeadingLocator();
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(this.expectedHeading);
  }
}
