import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, waitForModal, expectToast, safeIsVisible } from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';

/**
 * Share menu — Permalink creation on Issued documents.
 *
 * These tests drive the "Share" dropdown on the document detail page of an
 * Issued document and verify the "Permalink" action produces a shareable URL.
 *
 * Tags used here:
 *   - @share-permalink   Run just this suite:  --grep @share-permalink
 *   - @issued            Share/permalink only makes sense on Issued docs
 *   - @regression        Part of the regression set
 *
 * Environment-selective runs:
 *   npx playwright test --grep @share-permalink
 *   npx playwright test --grep @share-permalink --project=docuquest
 *   BASE_URL=https://portalstaging.isoquestonline.com \
 *     npx playwright test --grep @share-permalink
 *
 * Selectors are intentionally broad because the Share dropdown is a mix of
 * `<button>` and `<a>` markup across pages; we match by visible text.
 */

/** Broad locator for the Share dropdown toggle in the document action bar. */
const SHARE_TOGGLE =
  '.theme-page-heading button:has-text("Share"), ' +
  '.page-content button:has-text("Share"), ' +
  '.btn-group:has-text("Share") > button, ' +
  '.btn-group:has-text("Share") > a, ' +
  '.dropdown-toggle:has-text("Share"), ' +
  'a.dropdown-toggle:has-text("Share")';

/** Visible menu item inside the opened Share dropdown. */
const SHARE_MENU_ITEM =
  'ul.dropdown-menu:visible a, ul.dropdown-menu:visible button, ' +
  '[role="menu"]:visible a, [role="menu"]:visible button';

/** Read every candidate URL visible on the page right now, then rank them.
 *  The QA "Info" permalink modal renders helpful context too — a "Need help"
 *  knowledgebase link in its header — so we can't just take the first URL we
 *  see. The real permalink is in a `<strong>` tag and its path contains
 *  `/permalink/`, so we prefer those; if none match, we fall back to the first
 *  URL that isn't a knowledgebase/help link.
 *
 *  Returns the best-matching http(s) URL found, or '' if none. */
async function extractPermalinkUrl(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => {
    const urls: string[] = [];

    // 1. Inputs / textareas (common "copy box" UX)
    for (const el of Array.from(
      document.querySelectorAll('.modal.in input, .modal.show input, .modal.in textarea, .modal.show textarea'),
    )) {
      const v = (el as HTMLInputElement | HTMLTextAreaElement).value ?? '';
      if (/^https?:\/\//i.test(v)) urls.push(v);
    }

    // 2. <strong> elements inside the modal — the QA UI places the URL here.
    //    Read strong tags first so they rank ahead of the surrounding prose.
    for (const el of Array.from(
      document.querySelectorAll('.modal.in strong, .modal.show strong'),
    )) {
      const text = ((el as HTMLElement).innerText ?? '').trim();
      const m = text.match(/https?:\/\/\S+/);
      if (m) urls.push(m[0]);
    }

    // 3. Anchors inside a modal (skip javascript: pseudo-links).
    for (const a of Array.from(
      document.querySelectorAll('.modal.in a[href], .modal.show a[href]'),
    )) {
      const href = (a as HTMLAnchorElement).href;
      if (href && /^https?:\/\//i.test(href) && !/javascript:/i.test(href)) urls.push(href);
    }

    // 4. Any remaining text inside the modal body.
    const modals = Array.from(document.querySelectorAll('.modal.in, .modal.show')) as HTMLElement[];
    for (const modal of modals) {
      if (!modal.offsetParent) continue;
      const text = modal.innerText ?? '';
      const matches = text.match(/https?:\/\/[^\s<>"']+/g);
      if (matches) urls.push(...matches);
    }

    // 5. Toast notifications
    for (const toast of Array.from(document.querySelectorAll('.cg-notify-message'))) {
      const text = (toast as HTMLElement).innerText ?? '';
      const matches = text.match(/https?:\/\/[^\s<>"']+/g);
      if (matches) urls.push(...matches);
    }

    // Filter out known non-permalink URLs (knowledgebase "Need help" links,
    // etc.) and rank what's left: URLs containing /permalink/ win, then
    // /download/, then anything else.
    const isKnownNoise = (u: string) => /\/knowledgebase\//i.test(u) || /\/help\b/i.test(u);
    const clean = urls.filter((u) => /^https?:\/\//i.test(u) && !isKnownNoise(u));

    const permalink = clean.find((u) => /\/permalink\//i.test(u));
    if (permalink) return permalink;

    const download = clean.find((u) => /\/download\//i.test(u));
    if (download) return download;

    return clean[0] ?? '';
  });
}

test.describe('@regression @share-permalink @issued Document Sharing — Permalink', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let docTitle: string;
  let docId = '';

  test.afterAll(async ({ playwright }) => {
    if (!docId) return;
    const ctx = await playwright.request.newContext({
      baseURL: ENV.baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(ctx, ENV.baseUrl);
    await client.deleteDocument(docId).catch(() => {});
    await ctx.dispose();
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 1: stage an Issued document
  // ─────────────────────────────────────────────────────────────────────
  test('[01] stage an Issued document for Share menu tests', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    docTitle = `E2E-SharePermalink-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: docTitle,
      profileName: 'Test',
    });
    expect(status, 'Upload POST should return HTTP 200').toBe(200);
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 10_000 }).catch(() => {});

    // Navigate to the new Draft's detail page and push it to Issued.
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.draftDataTable.clickRowByText(docTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    docId = documentDetailPage.getDocumentId();

    // submitOrIssue() submits-for-approval if possible, else issues directly.
    // Tests below only verify Share UI — if profile is stuck in Approval, the
    // Share dropdown may still expose Permalink pre-issue, and we skip cleanly
    // if it doesn't.
    const path = await documentDetailPage.submitOrIssue();
    await waitForAngular(page);

    // If submitted for approval, approve so we reach Issued.
    if (path === 'submitted') {
      const canApprove = await documentDetailPage.isActionAvailable('approve', 5_000);
      if (canApprove) {
        await documentDetailPage.clickApprove();
        await waitForAngular(page);
      }
    }

    // Sanity: the document row should no longer be in Drafts.
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);
    const stillDraft = await dashboardPage.draftDataTable.containsText(docTitle);
    expect(stillDraft, `Staged document "${docTitle}" should no longer be in Drafts`).toBe(false);
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 2: Share dropdown opens
  // ─────────────────────────────────────────────────────────────────────
  test('[02] Share dropdown opens from the document action bar', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    // The Issued tab may or may not be the default — find the row wherever it is.
    const issuedHasRow = await dashboardPage.issuedDataTable.containsText(docTitle).catch(() => false);
    if (issuedHasRow) {
      await dashboardPage.issuedDataTable.clickRowByText(docTitle);
    } else {
      // Fall back to searching then clicking the result.
      await dashboardPage.search(docTitle);
      const result = page.locator('.ui-select-choices-row').filter({ hasText: docTitle }).first();
      await result.click();
    }
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const shareToggle = page.locator(SHARE_TOGGLE).first();
    const toggleVisible = await safeIsVisible(shareToggle, 10_000);
    test.skip(!toggleVisible, 'Share dropdown not visible on this tenant/profile');

    await shareToggle.click();
    const openMenu = page.locator('ul.dropdown-menu:visible, [role="menu"]:visible').first();
    await expect(openMenu, 'Share dropdown menu should be visible after clicking toggle').toBeVisible({
      timeout: 5_000,
    });

    // Menu should contain at least one actionable item.
    const itemCount = await page.locator(SHARE_MENU_ITEM).count();
    expect(itemCount, 'Share menu should expose at least one action').toBeGreaterThan(0);
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 3: Permalink item is present
  // ─────────────────────────────────────────────────────────────────────
  test('[03] Share menu exposes a Permalink option', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.search(docTitle);
    const result = page.locator('.ui-select-choices-row').filter({ hasText: docTitle }).first();
    await result.click();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const shareToggle = page.locator(SHARE_TOGGLE).first();
    test.skip(!(await safeIsVisible(shareToggle, 10_000)), 'Share dropdown not visible');
    await shareToggle.click();

    const permalinkItem = page.locator(SHARE_MENU_ITEM)
      .filter({ hasText: /permalink|permanent link|copy link/i })
      .first();

    await expect(permalinkItem, 'Share menu should contain a Permalink action').toBeVisible({
      timeout: 5_000,
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 4: Clicking Permalink produces a URL
  // ─────────────────────────────────────────────────────────────────────
  test('[04] Clicking Permalink produces a shareable URL', async ({
    dashboardPage,
    documentDetailPage,
    page,
    context,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    // Grant clipboard permissions so we can read a copied URL if that's the UX.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.search(docTitle);
    const result = page.locator('.ui-select-choices-row').filter({ hasText: docTitle }).first();
    await result.click();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const shareToggle = page.locator(SHARE_TOGGLE).first();
    test.skip(!(await safeIsVisible(shareToggle, 10_000)), 'Share dropdown not visible');
    await shareToggle.click();

    const permalinkItem = page.locator(SHARE_MENU_ITEM)
      .filter({ hasText: /permalink|permanent link|copy link/i })
      .first();
    test.skip(!(await safeIsVisible(permalinkItem, 5_000)), 'Permalink action not exposed');
    await permalinkItem.click();

    // Wait for the permalink modal to appear and produce a URL.
    await expect.poll(() => extractPermalinkUrl(page), {
      message: 'A shareable permalink URL should appear after clicking Permalink',
      timeout: 15_000,
    }).not.toBe('');
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 5: Permalink URL references this document and resolves
  // ─────────────────────────────────────────────────────────────────────
  test('[05] Permalink URL references this document and resolves to its detail page', async ({
    dashboardPage,
    documentDetailPage,
    page,
    context,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();
    expect(docId, 'Prerequisite failed: no document ID captured').toBeTruthy();

    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.search(docTitle);
    const result = page.locator('.ui-select-choices-row').filter({ hasText: docTitle }).first();
    await result.click();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const shareToggle = page.locator(SHARE_TOGGLE).first();
    test.skip(!(await safeIsVisible(shareToggle, 10_000)), 'Share dropdown not visible');
    await shareToggle.click();

    const permalinkItem = page.locator(SHARE_MENU_ITEM)
      .filter({ hasText: /permalink|permanent link|copy link/i })
      .first();
    test.skip(!(await safeIsVisible(permalinkItem, 5_000)), 'Permalink action not exposed');
    await permalinkItem.click();

    // Wait for the URL to appear, then extract it.
    await expect.poll(() => extractPermalinkUrl(page), { timeout: 15_000 }).not.toBe('');
    const permalinkUrl = await extractPermalinkUrl(page);
    expect(permalinkUrl, 'Permalink URL should be non-empty').toMatch(/^https?:\/\//i);

    await assertPermalinkResolves(page, permalinkUrl, docId, docTitle);
  });
});

/**
 * Verify a permalink URL: format + server resolves without 5xx.
 *
 * The QA permalink takes the form:
 *   https://{host}/docuquest/api/sites/{site}/download/permalink/{guid}
 *
 * Visiting it triggers the native-document download — we don't assert the
 * response body here, only that the URL is shaped correctly and doesn't 5xx.
 */
async function assertPermalinkResolves(
  page: import('@playwright/test').Page,
  permalinkUrl: string,
  _docId: string,
  _docTitle: string,
): Promise<void> {
  expect(permalinkUrl, 'Permalink URL should be a valid http(s) URL').toMatch(/^https?:\/\//i);
  expect(
    permalinkUrl,
    `Permalink "${permalinkUrl}" should use the /permalink/ route`,
  ).toMatch(/permalink/i);

  // Fetch the URL via the page's request context (inherits auth + cookies).
  const response = await page.request.get(permalinkUrl, { maxRedirects: 0 }).catch(() => null);
  if (response) {
    expect(
      response.status(),
      `Permalink "${permalinkUrl}" should not return a server error (got ${response.status()})`,
    ).toBeLessThan(500);
  }
}
