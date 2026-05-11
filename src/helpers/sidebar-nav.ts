import { type Page, type Locator } from '@playwright/test';
import { safeIsVisible, waitForAngular } from '@helpers/waits';
import { SEL } from '@helpers/selectors';

/**
 * Sidebar navigation helpers — robust locators that survive modern-UI variants.
 *
 * Replaces brittle inline patterns like:
 *   page.locator('a').filter({ hasText: /system controls/i }).first()
 *
 * which fails when the sidebar uses <button>, <span>, nested elements, or
 * different containers in the modern UI.
 */

const SIDEBAR_CONTAINERS = [
  '.page-sidebar-wrapper .page-sidebar',
  '.page-sidebar',
  '[role="navigation"]',
  'nav.sidebar',
  'aside',
];

/**
 * Find a sidebar link by visible text. Tries multiple link-element types
 * (a, button, span with role) across multiple sidebar containers.
 * Returns the first visible match, or null if none found within timeout.
 */
export async function findSidebarLink(
  page: Page,
  linkText: string | RegExp,
  timeoutMs = 10_000,
): Promise<Locator | null> {
  await page.locator('.block-ui-container').waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
  const pattern = typeof linkText === 'string' ? new RegExp(linkText, 'i') : linkText;

  // First-class: scoped sidebar containers with a/button/role-link elements
  for (const container of SIDEBAR_CONTAINERS) {
    const link = page
      .locator(container)
      .locator('a, button, [role="link"], [role="menuitem"]')
      .filter({ hasText: pattern })
      .first();
    if (await safeIsVisible(link, 1_500)) return link;
  }

  // Fallback: any clickable element with the text in the upper-left/sidebar area
  const broad = page.locator('a, button, [role="link"], [role="menuitem"]')
    .filter({ hasText: pattern })
    .first();
  if (await safeIsVisible(broad, timeoutMs - 7_500)) return broad;

  return null;
}

/**
 * Try to navigate to a sidebar link by text. Returns true on success, false
 * if the link is not present (rather than throwing). Use the boolean to
 * make a runtime decision (e.g. expect().toBe(true) or branch on availability).
 */
export async function tryNavigateToSidebar(
  page: Page,
  linkText: string | RegExp,
  timeoutMs = 10_000,
): Promise<boolean> {
  const link = await findSidebarLink(page, linkText, timeoutMs);
  if (!link) return false;
  // Some Modern-UI pages overlay a header div that intercepts clicks even
  // though the link is visible. Normal click first, then force-click fallback.
  try {
    await link.click({ timeout: 5_000 });
  } catch {
    await link.click({ force: true });
  }
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await waitForAngular(page);
  return true;
}

void SEL;
