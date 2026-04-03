import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';

/**
 * Base class for modal dialog components.
 * Provides standardized dismiss, visibility assertions, title, confirm/cancel.
 */
export abstract class BaseModalComponent {
  abstract readonly root: Locator;
  protected readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectVisible() {
    await expect(this.root).toBeVisible({ timeout: 10_000 });
  }

  async expectHidden() {
    await expect(this.root).not.toBeVisible();
  }

  async getTitle(): Promise<string> {
    const heading = this.root.locator(SEL.modalHeading).first();
    return (await heading.textContent()) ?? '';
  }

  async confirm() {
    await this.root.getByRole('button', { name: /confirm|yes|ok|save|submit/i }).click();
  }

  async cancel() {
    await this.root.getByRole('button', { name: /^cancel$/i }).click();
  }

  /** Dismiss via close button, then Escape fallback. */
  async dismiss() {
    const closeBtn = this.root.locator(SEL.modalCloseButton).first();
    const visible = await safeIsVisible(closeBtn, 3_000);
    if (visible) {
      await closeBtn.click();
    } else {
      await this.page.keyboard.press('Escape');
    }
  }
}
