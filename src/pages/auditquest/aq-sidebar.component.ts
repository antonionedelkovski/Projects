import { type Page, type Locator, expect } from '@playwright/test';
import { safeIsVisible } from '@helpers/waits';

/** Escape special regex characters in a string. */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * AuditQuest sidebar component.
 *
 * AQ uses a modern UI (NOT the AngularJS shell from DocuQuest/PQ).
 * The sidebar is a `<ul>` next to the site-module-logo link.
 * Expandable parents use `javascript:void(0)` and have caret icons.
 * Direct links (Dashboard, Settings) have real URLs.
 *
 * Link text may contain icon unicode characters (e.g. 􏁎) before the label.
 */
export class AQSidebarComponent {
  private readonly page: Page;
  readonly root: Locator;

  constructor(page: Page) {
    this.page = page;
    // AQ sidebar: the <ul> that contains a <li> > <a> "Dashboard" link.
    // This uniquely identifies the sidebar because:
    // - The mega-menu links aren't in <ul> > <li> > <a> structure
    // - The breadcrumb uses <li> > <div>, not <li> > <a>, for "Dashboard"
    // - The header nav <ul> has no "Dashboard" text link
    this.root = page
      .locator('ul')
      .filter({
        has: page.locator(':scope > li > a').filter({ hasText: /Dashboard/ }),
      })
      .first();
  }

  async expectVisible() {
    await expect(this.root).toBeVisible({ timeout: 15_000 });
  }

  /**
   * Click a top-level sidebar link by text.
   * For expandable parents, this expands the sub-menu.
   * For direct links (Dashboard, Settings), this navigates to the page.
   *
   * Handles icon characters in link text by using `includes()` matching.
   */
  async navigateTo(linkText: string) {
    await this.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    // Wait for any full-screen loading spinner to disappear before clicking
    await this.page
      .locator('iq-loading-spinner .backdrop, .backdrop.full-screen')
      .waitFor({ state: 'hidden', timeout: 15_000 })
      .catch(() => {});
    const links = this.root.locator(':scope > li > a');
    const count = await links.count();
    const needle = linkText.toLowerCase().trim();

    // Match by checking if normalized link text contains the needle
    for (let i = 0; i < count; i++) {
      const raw = (await links.nth(i).textContent()) ?? '';
      const text = raw.replace(/\s+/g, ' ').trim().toLowerCase();
      if (text === needle || text.includes(needle)) {
        await links.nth(i).waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
        await links.nth(i).click();
        return;
      }
    }

    // Fallback: use filter with escaped regex
    const escaped = escapeRegex(linkText);
    await links
      .filter({ hasText: new RegExp(escaped, 'i') })
      .first()
      .click();
  }

  /**
   * Expand a parent menu item, then click the child sub-menu link.
   * Waits for the sub-menu `<ul>` to appear inside the parent `<li>`.
   */
  async navigateToSubMenu(parentText: string, childText: string) {
    // Find and click the parent link to expand
    await this.navigateTo(parentText);
    // Wait for any loading spinner that may appear after expanding the parent
    await this.page
      .locator('iq-loading-spinner .backdrop, .backdrop.full-screen')
      .waitFor({ state: 'hidden', timeout: 15_000 })
      .catch(() => {});

    // Find the parent <li> that contains the parent link
    const escapedParent = escapeRegex(parentText);
    const parentLi = this.root.locator(':scope > li').filter({
      has: this.page
        .locator('a')
        .filter({ hasText: new RegExp(escapedParent, 'i') }),
    }).first();

    // Wait for sub-menu to appear (nested <ul> inside the parent <li>)
    const subMenu = parentLi.locator('ul');
    const hasSubMenu = await safeIsVisible(subMenu.first(), 5_000);

    if (hasSubMenu) {
      const escapedChild = escapeRegex(childText);
      await subMenu
        .locator('a')
        .filter({ hasText: new RegExp(escapedChild, 'i') })
        .first()
        .click();
    } else {
      // Fallback: look for the link anywhere in the sidebar
      const escapedChild = escapeRegex(childText);
      await this.root
        .locator('a')
        .filter({ hasText: new RegExp(escapedChild, 'i') })
        .first()
        .click();
    }
  }

  /** Get all top-level sidebar link texts (normalized, icons stripped). */
  async getLinkTexts(): Promise<string[]> {
    // Wait for sidebar to be visible before reading links
    await this.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    const links = this.root.locator(':scope > li > a');
    const count = await links.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await links.nth(i).textContent();
      if (text?.trim()) {
        // Strip non-ASCII icon characters and normalize whitespace
        const clean = text
          .replace(/[^\x20-\x7E]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (clean) texts.push(clean);
      }
    }
    return texts;
  }

  /** Check if a sidebar link matching the given text exists. */
  async hasLink(linkText: string): Promise<boolean> {
    const escaped = escapeRegex(linkText);
    const link = this.root
      .locator(':scope > li > a')
      .filter({ hasText: new RegExp(escaped, 'i') });
    return (await link.count()) > 0;
  }
}
