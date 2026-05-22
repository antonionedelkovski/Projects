import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';

export class HeaderComponent {
  readonly root: Locator;
  readonly userMenu: Locator;
  readonly username: Locator;
  readonly notificationBell: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator(SEL.header);
    this.userMenu = page.locator(SEL.userMenu);
    this.username = page.locator(SEL.userMenuName);
    this.notificationBell = page.locator(SEL.notificationBell);
  }

  async expectVisible() {
    await expect(this.root).toBeVisible();
  }

  /**
   * Click the user dropdown (li.dropdown.dropdown-user) to open it.
   * Waits for the dropdown menu to become visible.
   */
  async openUserMenu() {
    // The user menu uses Bootstrap Hover Dropdown (data-hover="dropdown"),
    // so hovering the toggle opens the dropdown — not clicking.
    await this.userMenu.locator('a.dropdown-toggle').hover();
    await expect(
      this.userMenu.locator('ul.dropdown-menu'),
    ).toBeVisible({ timeout: 10_000 });
  }

  /**
   * Returns the currently displayed username text.
   */
  async getUsername(): Promise<string> {
    const text = await this.username.textContent();
    return text?.trim() ?? '';
  }

  /**
   * Opens the user dropdown and clicks the "Log Out" / "Sign Out" link.
   */
  async logout() {
    await this.openUserMenu();
    await this.userMenu
      .locator('a, button, [role="menuitem"]')
      .filter({ hasText: /log\s?out|sign\s?out/i })
      .first()
      .click();
  }

  /**
   * Clicks the notification bell icon (div.notification-icon > i.fa.fa-bell).
   */
  async openNotifications() {
    await this.notificationBell.click();
  }

  get notificationBadge(): Locator {
    return this.page.locator(SEL.notificationBellBadge);
  }

  get notificationPanel(): Locator {
    return this.page.locator(SEL.notificationPanel).first();
  }

  get notificationItems(): Locator {
    return this.page.locator(SEL.notificationItem);
  }

  /**
   * Parse the badge text into a number. Returns 0 when no badge or non-numeric.
   * AngularJS sometimes renders an empty badge node — treat as 0.
   */
  async getNotificationCount(): Promise<number> {
    const badge = this.notificationBadge.first();
    const count = await badge.count();
    if (count === 0) return 0;
    const text = (await badge.textContent())?.trim() ?? '';
    if (!text) return 0;
    const n = Number(text.replace(/\D/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  /**
   * Open the notification panel and return the count of rendered items.
   * Returns null when the panel never opens (env doesn't render one).
   */
  async getOpenNotificationItemCount(timeoutMs = 5_000): Promise<number | null> {
    const alreadyOpen = await this.notificationPanel.isVisible();
    if (!alreadyOpen) await this.notificationBell.click();
    const opened = await this.notificationPanel
      .waitFor({ state: 'visible', timeout: timeoutMs })
      .then(() => true)
      .catch(() => false);
    if (!opened) return null;
    return this.notificationItems.count();
  }

  /** Language dropdown locator. */
  get languageDropdown(): Locator {
    return this.page.locator(
      '.language-selector, [class*="language"], select[ng-model*="language" i], .dropdown-language',
    );
  }

  /** Switch the UI language by selecting from the language dropdown. */
  async switchLanguage(language: string) {
    const dropdown = this.languageDropdown;
    await expect(dropdown.first()).toBeVisible({ timeout: 10_000 });

    // Try <select> first, then dropdown-menu pattern
    const isSelect = await dropdown.first().evaluate(
      (el) => el.tagName.toLowerCase() === 'select',
    ).catch(() => false);

    if (isSelect) {
      await dropdown.first().selectOption({ label: language });
    } else {
      await dropdown.first().click();
      const option = this.page.locator(
        `.language-option, [class*="language"] li, [class*="language"] a`,
      ).filter({ hasText: new RegExp(`^${language}$`, 'i') }).first();
      await expect(option).toBeVisible({ timeout: 5_000 });
      await option.click();
    }
    await this.page.waitForLoadState('networkidle');
  }

  /** Get the currently selected language text. */
  async getCurrentLanguage(): Promise<string> {
    const dropdown = this.languageDropdown.first();
    const isSelect = await dropdown.evaluate(
      (el) => el.tagName.toLowerCase() === 'select',
    ).catch(() => false);

    if (isSelect) {
      return dropdown.locator('option:checked').textContent().then((t) => t?.trim() ?? '');
    }
    // Dropdown-style: read the toggle text
    const toggle = dropdown.locator(
      '.selected, .dropdown-toggle, [class*="selected"], span',
    ).first();
    return (await toggle.textContent())?.trim() ?? '';
  }

  /** Get all available language options. */
  async getAvailableLanguages(): Promise<string[]> {
    const dropdown = this.languageDropdown.first();
    const isSelect = await dropdown.evaluate(
      (el) => el.tagName.toLowerCase() === 'select',
    ).catch(() => false);

    if (isSelect) {
      const options = dropdown.locator('option');
      const count = await options.count();
      const languages: string[] = [];
      for (let i = 0; i < count; i++) {
        const text = (await options.nth(i).textContent())?.trim() ?? '';
        if (text) languages.push(text);
      }
      return languages;
    }

    // Expand the dropdown to list options
    await dropdown.click();
    const options = this.page.locator(
      '.language-option, [class*="language"] li, [class*="language"] a',
    );
    const count = await options.count();
    const languages: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = (await options.nth(i).textContent())?.trim() ?? '';
      if (text) languages.push(text);
    }
    await this.page.keyboard.press('Escape');
    return languages;
  }
}
