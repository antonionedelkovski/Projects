import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { getTextContents } from '@helpers/locator-utils';
import { waitForAngular } from '@helpers/waits';

export class SidebarComponent {
  readonly root: Locator;
  readonly toggleButton: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator(SEL.sidebar);
    this.toggleButton = page.locator(SEL.sidebarToggle);
  }

  async expectVisible() {
    await expect(this.root).toBeVisible();
  }

  /**
   * Navigate to a sidebar menu item by its visible text.
   * Uses `:scope > li > a` to match only top-level sidebar links (not sub-menu children).
   * Iterates links and compares normalized textContent for exact match first,
   * then falls back to loose substring match.
   */
  async navigateTo(linkText: string) {
    // Wait for any block-ui overlay to disappear before clicking sidebar links
    await this.page.locator('.block-ui-container').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});

    const links = this.root.locator(':scope > li > a');
    const count = await links.count();
    const needle = linkText.toLowerCase().trim();

    // First pass: exact match on normalized textContent. Per-link timeout
    // capped so a stale/detached link can't soak the global 30s action budget.
    for (let i = 0; i < count; i++) {
      const raw = (await links.nth(i).textContent({ timeout: 3_000 }).catch(() => '')) ?? '';
      const text = raw.replace(/\s+/g, ' ').trim().toLowerCase();
      if (text === needle) {
        await links.nth(i).click();
        return;
      }
    }

    // Fallback: loose substring match
    await links
      .filter({ hasText: new RegExp(linkText, 'i') })
      .first()
      .click();
  }

  /**
   * Expand a parent menu item (e.g. "Documents") to reveal its sub-menu,
   * then click the sub-menu link matching `childText`.
   */
  async navigateToSubMenu(parentText: string, childText: string) {
    // Click the parent item (top-level only) to expand its sub-menu
    await this.navigateTo(parentText);
    // Wait for AngularJS to apply the .open/.slide-in class that drives the
    // sub-menu reveal — the subsequent isVisible() probes have no timeout.
    await waitForAngular(this.page);

    // Wait for the sub-menu to become visible.
    // The expanded class may be "slide-in", "open", or "active" depending on app version.
    const subMenuSelectors = [
      'ul.sub-menu.slide-in',
      'li.open > ul.sub-menu',
      'li.active > ul.sub-menu',
    ];
    let visibleSubMenu: Locator | null = null;
    for (const sel of subMenuSelectors) {
      const candidate = this.root.locator(sel).first();
      if (await candidate.isVisible().catch(() => false)) {
        visibleSubMenu = candidate;
        break;
      }
    }

    if (!visibleSubMenu) {
      // Fallback: find any sub-menu that became visible after clicking parent
      const allSubMenus = this.root.locator('ul.sub-menu');
      const count = await allSubMenus.count();
      for (let i = 0; i < count; i++) {
        if (await allSubMenus.nth(i).isVisible().catch(() => false)) {
          visibleSubMenu = allSubMenus.nth(i);
          break;
        }
      }
    }

    if (!visibleSubMenu) {
      // Last resort: click parent again (toggle) and retry
      await this.navigateTo(parentText);
      await waitForAngular(this.page);
      const retrySubMenu = this.root.locator('ul.sub-menu');
      const count = await retrySubMenu.count();
      for (let i = 0; i < count; i++) {
        if (await retrySubMenu.nth(i).isVisible().catch(() => false)) {
          visibleSubMenu = retrySubMenu.nth(i);
          break;
        }
      }
    }

    expect(visibleSubMenu, `Sub-menu should be visible after expanding "${parentText}"`).not.toBeNull();

    // Click the child link inside the now-visible sub-menu
    await visibleSubMenu!
      .locator('a')
      .filter({ hasText: new RegExp(childText, 'i') })
      .first()
      .click();
  }

  /**
   * Navigate through a three-level sidebar: expand parent, expand mid-level,
   * then click the leaf link. Used for SS items like Customers, Suppliers,
   * Work Orders that are expandable sub-parents under System Controls.
   */
  async navigateToSubSubMenu(parentText: string, midText: string, leafText: string) {
    // Use navigateToSubMenu logic to expand the top-level parent and find the sub-menu
    await this.navigateTo(parentText);

    // Find any visible sub-menu (same fallback chain as navigateToSubMenu)
    let expandedSubMenu: Locator | null = null;
    for (const sel of ['ul.sub-menu.slide-in', 'li.open > ul.sub-menu', 'li.active > ul.sub-menu']) {
      const candidate = this.root.locator(sel).first();
      if (await candidate.isVisible().catch(() => false)) {
        expandedSubMenu = candidate;
        break;
      }
    }
    if (!expandedSubMenu) {
      const allSubMenus = this.root.locator('ul.sub-menu');
      const count = await allSubMenus.count();
      for (let i = 0; i < count; i++) {
        if (await allSubMenus.nth(i).isVisible().catch(() => false)) {
          expandedSubMenu = allSubMenus.nth(i);
          break;
        }
      }
    }
    expect(expandedSubMenu, `Sub-menu should be visible after expanding "${parentText}"`).not.toBeNull();

    // Click the mid-level expander inside the sub-menu
    await expandedSubMenu!
      .locator(':scope > li > a')
      .filter({ hasText: new RegExp(midText, 'i') })
      .first()
      .click();

    // Wait for the nested sub-sub-menu and click the leaf link
    // Use iterative textContent matching (not strict regex) because sidebar
    // <a> elements may contain icon/arrow child nodes that add extra content.
    const leafLinks = expandedSubMenu!.locator('ul.sub-menu a');
    const leafNeedle = leafText.toLowerCase().trim();
    let clicked = false;
    const leafCount = await leafLinks.count();
    for (let i = 0; i < leafCount; i++) {
      const raw = (await leafLinks.nth(i).textContent()) ?? '';
      const text = raw.replace(/\s+/g, ' ').trim().toLowerCase();
      if (text === leafNeedle || text.includes(leafNeedle)) {
        await leafLinks.nth(i).click();
        clicked = true;
        break;
      }
    }
    if (!clicked) {
      // Fallback: loose hasText match
      const fallback = leafLinks.filter({ hasText: new RegExp(leafText, 'i') }).first();
      await expect(fallback).toBeVisible({ timeout: 5_000 });
      await fallback.click();
    }
  }

  async collapse() {
    const wrapper = this.page.locator(SEL.sidebarWrapper);
    // Only collapse if the sidebar is currently expanded
    const isExpanded = await wrapper.evaluate(
      (el) => !el.closest('body')?.classList.contains('page-sidebar-closed'),
    );
    if (isExpanded) {
      await this.toggleButton.click();
    }
  }

  async expand() {
    const wrapper = this.page.locator(SEL.sidebarWrapper);
    // Only expand if the sidebar is currently collapsed
    const isCollapsed = await wrapper.evaluate(
      (el) => !!el.closest('body')?.classList.contains('page-sidebar-closed'),
    );
    if (isCollapsed) {
      await this.toggleButton.click();
    }
  }

  /**
   * Returns the `li.active` element inside the sidebar menu.
   */
  async getActiveLink(): Promise<Locator> {
    return this.page.locator(SEL.sidebarActiveItem);
  }

  /** Check if a sidebar link matching the given text exists. */
  async hasLink(linkText: string): Promise<boolean> {
    const link = this.root
      .locator(':scope > li > a')
      .filter({ hasText: new RegExp(linkText, 'i') });
    return (await link.count()) > 0;
  }

  async getLinkTexts(): Promise<string[]> {
    return getTextContents(this.root.locator(':scope > li > a'));
  }
}
