import { type Page, expect } from '@playwright/test';
import { isOidcLoginRedirect, reauthenticate } from '@helpers/session-guard';

export abstract class BasePage {
  constructor(public readonly page: Page) {}

  abstract readonly expectedUrlPattern: RegExp;
  abstract readonly expectedHeading: RegExp;

  async goto(path?: string) {
    if (path) await this.page.goto(path, { waitUntil: 'domcontentloaded' });
  }

  async expectLoaded() {
    // Safety net: if a client-side redirect or non-goto navigation
    // ended up on the OIDC login page, re-authenticate and re-navigate.
    // Only recover if the context still has cookies (skip for intentionally
    // unauthenticated tests like logout verification and cookie-clearing tests).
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
    const heading = this.page.locator('h3.page-title');
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(this.expectedHeading);
  }
}
