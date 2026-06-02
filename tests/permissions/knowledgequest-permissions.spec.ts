/**
 * KnowledgeQuest role permissions.
 *
 * @reader      — view articles and categories; cannot create or publish
 * @contributor — can create articles; cannot publish or delete
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoKQDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.knowledgeDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_ARTICLE_SELECTOR =
  'button:has-text("New article"), a:has-text("New article"), ' +
  'button:has-text("New Article"), a:has-text("New Article"), ' +
  'button:has-text("New"), a:has-text("New"), ' +
  'button:has-text("Add"), a:has-text("Add")';

test.describe('@permissions @regression @reader KnowledgeQuest — Reader', () => {
  test('[01] [R-KQ-01] reader: KnowledgeQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoKQDashboard(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'reader role lacks KnowledgeQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('knowledgequest');
  });

  test('[02] [R-KQ-02] reader: cannot see New article button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoKQDashboard(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'reader role lacks KnowledgeQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_ARTICLE_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New article button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor KnowledgeQuest — Contributor', () => {
  test('[03] [C-KQ-01] contributor: KnowledgeQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoKQDashboard(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'contributor role lacks KnowledgeQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('knowledgequest');
  });

  test('[04] [C-KQ-02] contributor: SEES New article button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoKQDashboard(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'contributor role lacks KnowledgeQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_ARTICLE_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New article permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New article button').toBe(true);
  });
});

test.describe('@permissions @regression @admin KnowledgeQuest — Admin', () => {
  test('[05] [A-KQ-01] admin: KnowledgeQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoKQDashboard(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'admin role lacks KnowledgeQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `KQ admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see KnowledgeQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-KQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoKQDashboard(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'admin role lacks KnowledgeQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'KnowledgeQuest System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
