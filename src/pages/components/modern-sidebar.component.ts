import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';

/** Escape special regex characters in a string. */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Base class for the modern-UI sidebar used by AuditQuest, PPAPQuest, and
 * PPRQuest (the three IntellaQuest modules that share the non-AngularJS
 * sidebar layout: a `<ul>` next to the site-module-logo with expandable
 * parents and direct links).
 *
 * All three modules previously had near-identical 130-line components.
 * This class collapses them — each module-specific component is now a
 * thin subclass that picks the root locator (and inherits everything else).
 *
 * Root-locator strategy: SEL.pprPpapSidebarRoot identifies the `<ul>` by
 * "contains a Dashboard link", which is unique enough across all three
 * modules. Subclasses can override the root by passing one into the
 * constructor if their DOM diverges later.
 */
export class ModernSidebarComponent {
  protected readonly page: Page;
  readonly root: Locator;
  protected readonly loadingSpinner: Locator;

  constructor(page: Page, rootLocator?: Locator) {
    this.page = page;
    this.root = rootLocator ?? page.locator(SEL.pprPpapSidebarRoot).first();
    this.loadingSpinner = page.locator(SEL.pprPpapLoadingSpinner);
  }

  async expectVisible() {
    await expect(this.root).toBeVisible({ timeout: 15_000 });
  }

  /**
   * Click a top-level sidebar link by text.
   * For expandable parents, this expands the sub-menu.
   * For direct links (Dashboard, Settings), this navigates to the page.
   *
   * Handles icon unicode characters in link text via `includes()` matching
   * (links often have an icon glyph prefixed to the label).
   */
  async navigateTo(linkText: string) {
    await this.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    await this.loadingSpinner.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});

    const links = this.root.locator(':scope > li > a');
    const count = await links.count();
    const needle = linkText.toLowerCase().trim();

    for (let i = 0; i < count; i++) {
      const raw = (await links.nth(i).textContent()) ?? '';
      const text = raw.replace(/\s+/g, ' ').trim().toLowerCase();
      if (text === needle || text.includes(needle)) {
        await links.nth(i).waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
        await links.nth(i).click();
        return;
      }
    }

    // Fallback: filter with escaped regex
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
    await this.navigateTo(parentText);
    await this.loadingSpinner.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});

    const escapedParent = escapeRegex(parentText);
    const parentLi = this.root.locator(':scope > li').filter({
      has: this.page.locator('a').filter({ hasText: new RegExp(escapedParent, 'i') }),
    }).first();

    const subMenu = parentLi.locator('ul');
    const hasSubMenu = await safeIsVisible(subMenu.first(), 5_000);

    const escapedChild = escapeRegex(childText);
    const target = hasSubMenu ? subMenu.locator('a') : this.root.locator('a');
    await target.filter({ hasText: new RegExp(escapedChild, 'i') }).first().click();
  }

  /** Get all top-level sidebar link texts (normalized, icons stripped). */
  async getLinkTexts(): Promise<string[]> {
    await this.root.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    const links = this.root.locator(':scope > li > a');
    const count = await links.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await links.nth(i).textContent();
      if (text?.trim()) {
        // Strip non-ASCII icon characters and normalize whitespace
        const clean = text
          // eslint-disable-next-line no-control-regex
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
