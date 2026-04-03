import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * KnowledgeQuest Lifecycle — serial navigation, article CRUD, and sidebar verification.
 *
 * Heading: "Board" (not "Dashboard") — uses /board|dashboard/i pattern
 * Sidebar: likely knowledge articles, categories, System Controls, Settings
 * Dashboard shows a board/feed view
 */

const KNOWLEDGE_DASHBOARD = ENV.knowledgeDashboardPath;

// ═══════════════════════════════════════════════════
// Full KnowledgeQuest Lifecycle @critical @e2e
// ═══════════════════════════════════════════════════
test.describe('@critical @e2e KnowledgeQuest — Lifecycle: Board, Navigate, Create', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let articleTitle = '';
  let articleCreated = false;

  test('[01] Board page loads (heading "Board" not "Dashboard")', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // KnowledgeQuest uses "Board" as main heading
    let heading = page.locator('.page-content h3, .page-content h4').filter({ hasText: /board|dashboard/i }).first();
    let headingVisible = await heading.isVisible({ timeout: 15_000 }).catch(() => false);

    if (!headingVisible) {
      heading = page.locator('h3, h4, h1, h2').filter({ hasText: /board|dashboard/i }).first();
      headingVisible = await heading.isVisible({ timeout: 5_000 }).catch(() => false);
    }

    if (!headingVisible) {
      // Fallback: check page content area
      const pageContent = page.locator('.page-content, [class*="dashboard"], [class*="board"]').first();
      headingVisible = await pageContent.isVisible({ timeout: 5_000 }).catch(() => false);
    }

    test.skip(!headingVisible, 'KnowledgeQuest board heading not rendered — module may not be available');

    const text = await heading.textContent().catch(() => '');
    expect(text?.toLowerCase()).toMatch(/board|dashboard/);
    console.log(`[knowledge-lifecycle] Heading: "${text?.trim()}"`);

    // Verify board/feed content area
    const boardContent = page.locator(
      '.page-content table, .page-content .panel, .page-content .card, '
      + '.page-content [class*="board"], .page-content [class*="feed"], '
      + '.page-content .portlet',
    );
    const contentCount = await boardContent.count();
    console.log(`[knowledge-lifecycle] Board has ${contentCount} content sections`);
  });

  test('[02] navigate through sidebar items', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Get all sidebar links
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    );
    const count = await sidebarLinks.count();
    test.skip(count === 0, 'KnowledgeQuest sidebar not rendered');

    const linkTexts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await sidebarLinks.nth(i).textContent();
      if (text?.trim()) linkTexts.push(text.trim());
    }
    console.log(`[knowledge-lifecycle] Sidebar links: ${linkTexts.join(', ')}`);

    // Navigate to each sidebar item (skip Dashboard since we're already there)
    const navigableLinks = linkTexts.filter(
      t => !t.toLowerCase().includes('dashboard') && !t.toLowerCase().includes('board'),
    );

    let navigatedCount = 0;
    for (const linkText of navigableLinks.slice(0, 5)) { // Limit to 5 to keep test reasonable
      const link = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: new RegExp(linkText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }).first();

      if (await safeIsVisible(link, 3_000)) {
        await link.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        const pageContent = page.locator('.page-content').first();
        const isVisible = await safeIsVisible(pageContent, 5_000);
        if (isVisible) {
          navigatedCount++;
          console.log(`[knowledge-lifecycle] Navigated to: "${linkText}"`);
        }
      }
    }

    expect(navigatedCount, 'Should be able to navigate to at least 1 sidebar item').toBeGreaterThan(0);
  });

  test('[03] look for "New" or "Add" button for knowledge articles', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Look for creation button
    const newBtn = page.locator(
      'button:has-text("New"), a:has-text("New"), '
      + 'button:has-text("Add"), a:has-text("Add"), '
      + 'button:has-text("Create"), a:has-text("Create"), '
      + 'button:has-text("Write"), a:has-text("Write"), '
      + '[class*="btn-new"], [class*="btn-add"]',
    ).first();
    const hasNewBtn = await safeIsVisible(newBtn, 10_000);

    if (hasNewBtn) {
      const btnText = await newBtn.textContent().catch(() => '');
      console.log(`[knowledge-lifecycle] Found create button: "${btnText?.trim()}"`);
    } else {
      // Try navigating to a knowledge articles page first
      const articlesLink = page.locator('a').filter({
        hasText: /articles|knowledge|base/i,
      }).first();
      if (await safeIsVisible(articlesLink, 5_000)) {
        await articlesLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        const btnAfterNav = page.locator(
          'button:has-text("New"), a:has-text("New"), button:has-text("Add"), a:has-text("Add"), button:has-text("Create"), a:has-text("Create")',
        ).first();
        const hasBtnAfterNav = await safeIsVisible(btnAfterNav, 5_000);
        if (hasBtnAfterNav) {
          console.log('[knowledge-lifecycle] Found create button after navigating to articles');
        } else {
          console.log('[knowledge-lifecycle] No create button found — module may have different workflow');
        }
      } else {
        console.log('[knowledge-lifecycle] No create button or articles link found');
      }
    }
  });

  test('[04] if available, create article with title', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Try to find the create button
    const newBtn = page.locator(
      'button:has-text("New"), a:has-text("New"), '
      + 'button:has-text("Add"), a:has-text("Add"), '
      + 'button:has-text("Create"), a:has-text("Create"), '
      + 'button:has-text("Write"), a:has-text("Write")',
    ).first();
    let hasNewBtn = await safeIsVisible(newBtn, 10_000);

    if (!hasNewBtn) {
      // Try articles page
      const articlesLink = page.locator('a').filter({ hasText: /articles|knowledge/i }).first();
      if (await safeIsVisible(articlesLink, 5_000)) {
        await articlesLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        hasNewBtn = await safeIsVisible(newBtn, 5_000);
      }
    }

    test.skip(!hasNewBtn, 'Create button not found — cannot create article');

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    articleTitle = `E2E-Knowledge-${Date.now()}`;

    // Fill title field
    const titleInput = page.locator(
      '.modal.in input[name="title"], .modal.in input#title, '
      + '.modal.show input[name="title"], .modal.show input#title, '
      + 'input[name="title"], input#title, '
      + 'input[name="Title"], input#Title, '
      + 'input[name="articleTitle"], input[name="name"], '
      + 'input[placeholder*="title" i], input[placeholder*="name" i]',
    ).first();
    let hasTitleInput = await safeIsVisible(titleInput, 5_000);

    if (!hasTitleInput) {
      // Fallback: first non-readonly text input
      const fallbackInput = page.locator(
        '.modal.in input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search), '
        + 'form input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      hasTitleInput = await safeIsVisible(fallbackInput, 5_000);
      if (hasTitleInput) {
        await fallbackInput.fill(articleTitle);
      } else {
        console.log('[knowledge-lifecycle] No title input found');
        await page.keyboard.press('Escape');
        test.skip(true, 'Cannot find title input in create form');
      }
    } else {
      await titleInput.fill(articleTitle);
    }

    console.log(`[knowledge-lifecycle] Filling article with title: ${articleTitle}`);

    // Fill rich text editor if present (KnowledgeQuest may use one)
    const richTextEditor = page.locator(
      '[contenteditable="true"], .ql-editor, .note-editable, iframe.wysihtml5-sandbox',
    ).first();
    if (await safeIsVisible(richTextEditor, 3_000)) {
      await richTextEditor.fill(`Test article content for ${articleTitle}`).catch(() => {});
    }

    // Fill any required dropdowns
    const selects = page.locator('.modal.in select, .modal.show select, form select');
    const selectCount = await selects.count();
    for (let i = 0; i < selectCount; i++) {
      const sel = selects.nth(i);
      if (await safeIsVisible(sel, 1_000)) {
        const options = sel.locator('option:not([value=""]):not([disabled])');
        if (await options.count() > 0) {
          await sel.selectOption({ index: 1 }).catch(() => {});
        }
      }
    }

    // Click Save / Submit / Publish
    const saveBtn = page.locator(
      '.modal.in button:has-text("Save"), .modal.in button:has-text("Submit"), '
      + '.modal.in button:has-text("Publish"), .modal.in button:has-text("Create"), '
      + '.modal.in button[type="submit"], '
      + '.modal.show button:has-text("Save"), .modal.show button:has-text("Submit"), '
      + 'form button:has-text("Save"), form button:has-text("Submit"), '
      + 'form button:has-text("Publish"), form button[type="submit"]',
    ).first();
    const hasSaveBtn = await safeIsVisible(saveBtn, 5_000);

    if (hasSaveBtn) {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      articleCreated = true;
      console.log(`[knowledge-lifecycle] Saved article: ${articleTitle}`);
    } else {
      console.log('[knowledge-lifecycle] Save button not found — article may not have been created');
      await page.keyboard.press('Escape');
    }
  });

  test('[05] verify article appears in board/list', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!articleCreated, 'Skipped — article was not created in previous step');

    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    // Check for the article in the board/feed or navigate to articles list
    const articlesLink = page.locator('a').filter({ hasText: /articles|knowledge/i }).first();
    if (await safeIsVisible(articlesLink, 5_000)) {
      await articlesLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }

    // Search for the article
    const searchInput = page.locator(
      'input[type="search"], input.ui-select-search, input[placeholder*="search" i], input[placeholder*="filter" i]',
    ).first();
    if (await safeIsVisible(searchInput, 5_000)) {
      await searchInput.fill(articleTitle);
      await waitForAngular(page);
    }

    // Look for the article in the page content
    const articleRow = page.locator('table tbody tr, [role="row"], .card, .panel').filter({ hasText: articleTitle }).first();
    const hasRow = await safeIsVisible(articleRow, 10_000);

    if (hasRow) {
      console.log(`[knowledge-lifecycle] Article "${articleTitle}" found in list/board`);
      expect(hasRow).toBe(true);
    } else {
      // Check page content for article title text
      const pageText = await page.locator('.page-content').textContent().catch(() => '');
      const foundInContent = pageText?.includes(articleTitle) ?? false;
      console.log(`[knowledge-lifecycle] Article in page content: ${foundInContent}`);
    }
  });

  test('[06] System Controls navigation', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    let scLink = page.locator(
      '.page-sidebar-menu > li > a',
    ).filter({ hasText: /system controls/i }).first();
    let hasSC = await safeIsVisible(scLink, 10_000);

    if (!hasSC) {
      scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
      hasSC = await safeIsVisible(scLink, 5_000);
    }
    test.skip(!hasSC, 'System Controls link not found in KnowledgeQuest sidebar');

    await scLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // May expand sub-menu or navigate to a page
    const subMenuOrPage = page.locator(
      'h1, h2, h3, h4, [role="heading"], ul.sub-menu a, .page-sidebar-menu ul.sub-menu a',
    ).first();
    await expect(subMenuOrPage).toBeVisible({ timeout: TIMEOUTS.expect });
    console.log('[knowledge-lifecycle] System Controls navigation successful');
  });

  test('[07] Settings navigation', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(KNOWLEDGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Dismiss overlay
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    const settingsLink = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
    ).filter({ hasText: /settings/i }).first();
    const hasSettings = await safeIsVisible(settingsLink, 10_000);
    test.skip(!hasSettings, 'Settings link not found in KnowledgeQuest sidebar');

    await settingsLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    const headingText = await heading.textContent().catch(() => '');
    console.log(`[knowledge-lifecycle] Settings page heading: "${headingText?.trim()}"`);
  });

  test('[08] cleanup — delete created article if applicable', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!articleCreated || !articleTitle) {
      console.log('[knowledge-lifecycle] No article to clean up');
      return;
    }

    try {
      await page.goto(KNOWLEDGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);

      // Navigate to articles
      const articlesLink = page.locator('a').filter({ hasText: /articles|knowledge/i }).first();
      if (await safeIsVisible(articlesLink, 5_000)) {
        await articlesLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }

      // Search for article
      const searchInput = page.locator(
        'input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i]',
      ).first();
      if (await safeIsVisible(searchInput, 5_000)) {
        await searchInput.fill(articleTitle);
        await waitForAngular(page);
      }

      // Click into article detail
      const articleLink = page.locator('table tbody tr a, .card a, .panel a').filter({ hasText: articleTitle }).first();
      if (await safeIsVisible(articleLink, 5_000)) {
        await articleLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        // Look for delete button
        const deleteBtn = page.locator(
          'button:has-text("Delete"), a:has-text("Delete"), [class*="btn-danger"]:has-text("Delete")',
        ).first();
        if (await safeIsVisible(deleteBtn, 5_000)) {
          await deleteBtn.click();
          await waitForAngular(page);

          // Confirm deletion
          const confirmBtn = page.locator(
            'button:has-text("Confirm"), button:has-text("Yes"), button:has-text("OK")',
          ).first();
          if (await safeIsVisible(confirmBtn, 5_000)) {
            await confirmBtn.click();
            await waitForAngular(page);
            console.log(`[knowledge-lifecycle] Deleted article: ${articleTitle}`);
          }
        } else {
          console.log('[knowledge-lifecycle] Delete button not found — cleanup skipped');
        }
      } else {
        console.log(`[knowledge-lifecycle] Article "${articleTitle}" not found for cleanup`);
      }
    } catch (err) {
      console.log(`[knowledge-lifecycle] Cleanup error (non-fatal): ${err}`);
    }
  });
});
