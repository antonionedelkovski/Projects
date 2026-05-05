import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, waitForModal, expectToast, safeIsVisible } from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';

/**
 * Download + Download Native — Issued documents.
 *
 * Companion to @share-permalink. Stages a single Issued document and then
 * exercises both "Download" (rendered PDF) and "Download native" (original
 * uploaded file) affordances end-to-end. Suitable for load/smoke runs that
 * only need to touch the download path, not the full upload lifecycle.
 *
 * Tags used here:
 *   - @download     Run just this suite: --grep @download
 *   - @issued       Only meaningful on Issued docs
 *   - @regression   Part of the regression set
 *
 * Environment-selective runs:
 *   npx playwright test --grep @download
 *   npx playwright test --grep @download --project=docuquest
 *   BASE_URL=https://portalstaging.isoquestonline.com \
 *     SKIP_CLEANUP=1 npx playwright test --grep @download
 *
 * The helpers on DocumentDetailPage do the heavy lifting:
 *   - isDownloadAvailable()     — visibility probe
 *   - getDownloadUrl(native?)   — reads href from the dropdown menu
 *   - verifyDownloadUrl(url)    — in-browser fetch (keeps auth/CSRF cookies)
 *   - clickDownload(native?)    — races download + popup events
 */
test.describe('@regression @download @issued Document Download — Issued', () => {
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
  test('[01] stage an Issued document for Download tests', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    docTitle = `E2E-DownloadIssued-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: docTitle,
      profileName: 'Test',
    });
    expect(status, 'Upload POST should return HTTP 200').toBe(200);
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 10_000 }).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.draftDataTable.clickRowByText(docTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    docId = documentDetailPage.getDocumentId();

    const path = await documentDetailPage.submitOrIssue();
    await waitForAngular(page);

    if (path === 'submitted') {
      const canApprove = await documentDetailPage.isActionAvailable('approve', 5_000);
      if (canApprove) {
        await documentDetailPage.clickApprove();
        await waitForAngular(page);
      }
    }

    // Verify the document left Drafts (meaning it reached Approvals or Issued).
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);
    const stillDraft = await dashboardPage.draftDataTable.containsText(docTitle);
    expect(stillDraft, `Staged document "${docTitle}" should no longer be in Drafts`).toBe(false);
  });

  // ─────────────────────────────────────────────────────────────────────
  // Helper: navigate to the staged document's detail page.
  // ─────────────────────────────────────────────────────────────────────
  async function gotoStagedDetail(
    dashboardPage: import('@pages/docuquest/dashboard.page').DashboardPage,
    documentDetailPage: import('@pages/docuquest/document-detail.page').DocumentDetailPage,
    page: import('@playwright/test').Page,
  ): Promise<void> {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const issuedHasRow = await dashboardPage.issuedDataTable.containsText(docTitle).catch(() => false);
    if (issuedHasRow) {
      await dashboardPage.issuedDataTable.clickRowByText(docTitle);
    } else {
      await dashboardPage.search(docTitle);
      const result = page.locator('.ui-select-choices-row').filter({ hasText: docTitle }).first();
      await result.click();
    }
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    // The AngularJS block-ui overlay (`div.block-ui-container`) stays in the
    // DOM permanently on freshly issued documents with pointer-events: auto,
    // which blocks Playwright's actionability checks on the toolbar buttons.
    // Remove it so the Download/Share buttons become clickable.
    await page.evaluate(() => {
      document.querySelectorAll('div.block-ui-container').forEach((el) => el.remove());
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // Step 2: Download dropdown exposes both options
  // ─────────────────────────────────────────────────────────────────────
  test('[02] Download dropdown exposes both Download and Download native', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await gotoStagedDetail(dashboardPage, documentDetailPage, page);

    const hasDownload = await documentDetailPage.isDownloadAvailable(10_000);
    expect(hasDownload, 'Download dropdown should be visible on an Issued document').toBe(true);

    // Use getDownloadUrl() which handles the block-ui overlay via page.evaluate()
    // internally — the dropdown toggle click is done in the page context, not via
    // Playwright's actionability checks which choke on the permanent overlay.
    const downloadUrl = await documentDetailPage.getDownloadUrl(false);
    const nativeUrl = await documentDetailPage.getDownloadUrl(true);

    expect(downloadUrl, 'Dropdown should expose the "Download" link').toBeTruthy();
    expect(downloadUrl, '"Download" link should point to /download/document/').toContain('download/document');
    expect(nativeUrl, 'Dropdown should expose the "Download native" link').toBeTruthy();
    expect(nativeUrl, '"Download native" link should point to /download/nativedocument/').toContain('download/nativedocument');
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 3: Download URL is valid and responds with a file
  // ─────────────────────────────────────────────────────────────────────
  test('[03] Download URL returns a file (rendered PDF)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await gotoStagedDetail(dashboardPage, documentDetailPage, page);

    const url = await documentDetailPage.getDownloadUrl(false);
    expect(url, 'Download URL should be non-empty').toBeTruthy();
    expect(url, 'Download URL should be absolute').toMatch(/^https?:\/\//);
    expect(url, 'Download URL should target /download/document/').toContain('download/document');

    // verifyDownloadUrl uses in-browser fetch (preserves auth cookies).
    // The .NET backend often uses chunked transfer encoding and omits the
    // Content-Length header, so we also read the body as an ArrayBuffer to
    // get the actual byte count.
    const result = await page.evaluate(async (downloadUrl: string) => {
      try {
        const resp = await fetch(downloadUrl, {
          method: 'GET',
          credentials: 'include',
        });
        const buffer = await resp.arrayBuffer();
        return {
          ok: resp.ok,
          status: resp.status,
          contentType: resp.headers.get('content-type') ?? '',
          bodySize: buffer.byteLength,
        };
      } catch {
        return { ok: false, status: 0, contentType: '', bodySize: 0 };
      }
    }, url);

    expect(
      result.status,
      `Download URL should not return a server error (status=${result.status})`,
    ).toBeLessThan(500);
    expect(
      result.ok,
      `Download URL fetch should succeed (status=${result.status}, ct="${result.contentType}")`,
    ).toBe(true);
    expect(
      result.bodySize,
      'Downloaded file should have non-zero size',
    ).toBeGreaterThan(0);
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 4: Download native URL returns the original file
  // ─────────────────────────────────────────────────────────────────────
  test('[04] Download native URL returns a file (original upload)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await gotoStagedDetail(dashboardPage, documentDetailPage, page);

    const url = await documentDetailPage.getDownloadUrl(true);
    expect(url, 'Native download URL should be non-empty').toBeTruthy();
    expect(url, 'Native download URL should be absolute').toMatch(/^https?:\/\//);
    expect(url, 'Native URL should target /download/nativedocument/').toContain('download/nativedocument');

    const result = await page.evaluate(async (downloadUrl: string) => {
      try {
        const resp = await fetch(downloadUrl, {
          method: 'GET',
          credentials: 'include',
        });
        const buffer = await resp.arrayBuffer();
        return {
          ok: resp.ok,
          status: resp.status,
          contentType: resp.headers.get('content-type') ?? '',
          bodySize: buffer.byteLength,
        };
      } catch {
        return { ok: false, status: 0, contentType: '', bodySize: 0 };
      }
    }, url);

    expect(
      result.status,
      `Native download URL should not return a server error (status=${result.status})`,
    ).toBeLessThan(500);
    expect(
      result.ok,
      `Native download URL fetch should succeed (status=${result.status}, ct="${result.contentType}")`,
    ).toBe(true);
    expect(
      result.bodySize,
      'Native downloaded file should have non-zero size',
    ).toBeGreaterThan(0);
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 5: Clicking Download triggers a download/popup event
  // ─────────────────────────────────────────────────────────────────────
  test('[05] Clicking Download triggers a browser download event', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await gotoStagedDetail(dashboardPage, documentDetailPage, page);

    const result = await documentDetailPage.clickDownload(false, 15_000);
    expect(
      !!result.download || !!result.popup,
      'Clicking Download should fire a download event OR open a popup',
    ).toBe(true);

    if (result.popup) {
      const body = await result.popup.locator('body').textContent().catch(() => '');
      expect(body, 'Download popup should not surface a retry-later error')
        .not.toMatch(/please try again in a few minutes/i);
      expect(body, 'Download popup should not surface an error JSON payload')
        .not.toMatch(/["']?Errors["']?\s*:\s*\{/i);
      await result.popup.close().catch(() => {});
    }

    if (result.download) {
      const filename = result.download.suggestedFilename();
      expect(filename.length, 'Download should supply a filename').toBeGreaterThan(0);
    }

    // Detail page should still be intact after the click.
    const hasToggleAfter = await safeIsVisible(documentDetailPage.downloadDropdownToggle, 5_000);
    expect(hasToggleAfter, 'Download dropdown should still be visible after click').toBe(true);
  });

  // ─────────────────────────────────────────────────────────────────────
  // Step 6: Clicking Download native triggers a download/popup event
  // ─────────────────────────────────────────────────────────────────────
  test('[06] Clicking Download native triggers a browser download event', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);
    expect(docTitle, 'Prerequisite failed: no staged document').toBeTruthy();

    await gotoStagedDetail(dashboardPage, documentDetailPage, page);

    const result = await documentDetailPage.clickDownload(true, 15_000);
    expect(
      !!result.download || !!result.popup,
      'Clicking Download native should fire a download event OR open a popup',
    ).toBe(true);

    if (result.popup) {
      const body = await result.popup.locator('body').textContent().catch(() => '');
      expect(body, 'Native download popup should not surface a retry-later error')
        .not.toMatch(/please try again in a few minutes/i);
      expect(body, 'Native download popup should not surface an error JSON payload')
        .not.toMatch(/["']?Errors["']?\s*:\s*\{/i);
      await result.popup.close().catch(() => {});
    }

    if (result.download) {
      const filename = result.download.suggestedFilename();
      expect(filename.length, 'Native download should supply a filename').toBeGreaterThan(0);
    }

    const hasToggleAfter = await safeIsVisible(documentDetailPage.downloadDropdownToggle, 5_000);
    expect(hasToggleAfter, 'Download dropdown should still be visible after click').toBe(true);
  });
});
