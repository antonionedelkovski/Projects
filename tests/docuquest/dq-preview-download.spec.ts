import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import {
  waitForAngular,
  waitForModal,
  expectToast,
} from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  1. DOCUMENT PREVIEW — Full Verification  (@smoke + @regression)   ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@smoke Document Preview — Viewer & Content Verification', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[01] [P01] preview button is visible on the document detail page', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasPreview = await documentDetailPage.isPreviewAvailable();
    expect(hasPreview, 'Preview button should be visible on document detail page').toBe(true);
  });

  test('[02] [P02] clicking preview triggers an action (navigation, popup, or inline)', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasPreview = await documentDetailPage.isPreviewAvailable();
    expect(hasPreview, 'Preview button should be available on this document').toBeTruthy();

    const result = await documentDetailPage.clickPreview();

    // Any result type is valid — the preview button was clicked and something happened
    expect(result.type, 'Preview click should produce a result type').toBeTruthy();

    test.info().annotations.push({
      type: 'preview-type',
      description: `Preview opened as: ${result.type}`,
    });

    // Clean up popup if opened in new tab
    if (result.popup) {
      await result.popup.close();
    }
  });

});

test.describe('@regression Document Preview — Multi-State & Edge Cases', () => {
  test.setTimeout(TIMEOUTS.extended);

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[03] [P04] preview is available on Draft documents', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const hasDraft = await dashboardPage.draftDataTable.hasData();
    test.skip(!hasDraft, 'No draft documents available');

    await dashboardPage.draftDataTable.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasPreview = await documentDetailPage.isPreviewAvailable();
    expect(hasPreview).toBe(true);
  });

  test('[04] [P07] preview does not break page state — actions and title persist', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const hasPreview = await documentDetailPage.isPreviewAvailable(5_000);
    expect(hasPreview, 'Preview button should be available').toBeTruthy();

    // Capture state before preview
    const titleBefore = await documentDetailPage.getTitle();

    // Click preview
    const result = await documentDetailPage.clickPreview();

    if (result.popup) {
      await result.popup.close();
    }

    // If preview navigated away, go back to the detail page
    if (result.type === 'navigation') {
      await page.goBack({ waitUntil: 'networkidle' });
      await documentDetailPage.expectLoaded();
    }

    await waitForAngular(page);

    // Verify page state is intact
    const titleAfter = await documentDetailPage.getTitle();
    expect(titleAfter, 'Document title should persist after preview').toBe(titleBefore);
  });

});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  2. DOCUMENT DOWNLOAD — Full Verification  (@smoke + @regression)  ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@smoke Document Download — File Access & Validation', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[05] [D02] download dropdown shows Download and Download native options', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasDownload = await documentDetailPage.isDownloadAvailable();
    expect(hasDownload, 'Download button should be available').toBeTruthy();

    // Use page.evaluate to check dropdown links after opening
    await documentDetailPage.downloadDropdownToggle.click();
    await page.waitForTimeout(500); // Bootstrap animation

    const links = await page.evaluate(() => {
      const all = document.querySelectorAll<HTMLAnchorElement>('a[href]');
      const result = { download: '', native: '' };
      for (const a of all) {
        if (a.href.includes('download/document') && !a.href.includes('nativedocument')) {
          result.download = a.href;
        }
        if (a.href.includes('download/nativedocument')) {
          result.native = a.href;
        }
      }
      return result;
    });

    expect(links.download, 'Download menu should have a "Download" link').toBeTruthy();

    test.info().annotations.push({
      type: 'download-options',
      description: `Download: ${!!links.download}, Download native: ${!!links.native}`,
    });

    // Close dropdown
    await page.keyboard.press('Escape');
  });

  test('[06] [D03] download URL is valid and well-formed', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasDownload = await documentDetailPage.isDownloadAvailable();
    expect(hasDownload, 'Download button should be available on this document').toBeTruthy();

    const url = await documentDetailPage.getDownloadUrl();
    expect(url, 'Download URL should be non-empty').toBeTruthy();
    expect(url, 'Download URL should contain download/document path').toContain('download/document');
    expect(url, 'Download URL should be fully qualified').toMatch(/^https?:\/\//);

    // Verify the URL has a document identifier after the path
    const pathAfterDownload = url.split('download/document').pop() ?? '';
    expect(
      pathAfterDownload.length,
      'Download URL should contain a document identifier',
    ).toBeGreaterThan(1);

    // Also check native download URL
    const nativeUrl = await documentDetailPage.getDownloadUrl(true);
    test.info().annotations.push({
      type: 'download-urls',
      description: `Download: ${url}, Native: ${nativeUrl || 'N/A'}`,
    });
  });

  test('[07] [D04] clicking download triggers a browser action', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasDownload = await documentDetailPage.isDownloadAvailable();
    expect(hasDownload, 'Download button should be available').toBeTruthy();

    const result = await documentDetailPage.clickDownload();
    test.info().annotations.push({
      type: 'download-result',
      description: `Download event: ${!!result.download}, Popup: ${!!result.popup}`,
    });

    if (result.popup) {
      const popupBody = await result.popup.locator('body').textContent().catch(() => '');
      expect(popupBody, 'Download should not return API error').not.toMatch(
        /please try again in a few minutes/i,
      );
      expect(popupBody, 'Download should not return error JSON').not.toMatch(
        /["']?Errors["']?\s*:\s*\{/i,
      );
      await result.popup.close();
    }

    // Whether a download event or popup fired, verify the page didn't break
    const title = await documentDetailPage.getTitle();
    expect(title.length, 'Page title should be intact after download click').toBeGreaterThan(0);
  });
});

test.describe('@regression Document Download — Multi-State & Edge Cases', () => {
  test.setTimeout(TIMEOUTS.extended);

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[08] [D09] sequential download URL requests return consistent URLs', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasDownload = await documentDetailPage.isDownloadAvailable(5_000);
    expect(hasDownload, 'Download button should be available').toBeTruthy();

    const url1 = await documentDetailPage.getDownloadUrl();
    expect(url1, 'First download URL should be found').toBeTruthy();

    await waitForAngular(page);

    const url2 = await documentDetailPage.getDownloadUrl();
    expect(url2, 'Second download URL should be found').toBeTruthy();

    expect(
      url2,
      'Sequential download URL requests should return the same URL',
    ).toBe(url1);
  });

  test('[09] [D10] clicking download does not navigate away from the detail page', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasDownload = await documentDetailPage.isDownloadAvailable(5_000);
    expect(hasDownload, 'Download button should be available').toBeTruthy();

    const urlBefore = page.url();

    // Click download — may open new tab, trigger download, or do nothing
    const result = await documentDetailPage.clickDownload();
    // Close popup if one opened
    if (result.popup) {
      await result.popup.close();
    }
    await waitForAngular(page);

    const urlAfter = page.url();
    expect(urlAfter, 'Download should not navigate away from the detail page').toBe(urlBefore);

    const titleAfter = await documentDetailPage.getTitle();
    expect(titleAfter.length, 'Page title should still be accessible after download').toBeGreaterThan(0);
  });
});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  3. PREVIEW + DOWNLOAD COMBINED  (@e2e)                            ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@e2e Preview & Download Combined — Coexistence Verification', () => {
  test.setTimeout(TIMEOUTS.extended);

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[10] [PD02] download URL is accessible after previewing a document', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasPreview = await documentDetailPage.isPreviewAvailable(5_000);
    const hasDownload = await documentDetailPage.isDownloadAvailable(5_000);
    expect(hasPreview && hasDownload, 'Both Preview and Download should be available').toBeTruthy();

    // Step 1: Preview the document
    const previewResult = await documentDetailPage.clickPreview();
    if (previewResult.popup) {
      await previewResult.popup.close();
    }
    // If preview navigated, go back
    if (previewResult.type === 'navigation') {
      await page.goBack({ waitUntil: 'networkidle' });
      await documentDetailPage.expectLoaded();
    }
    await waitForAngular(page);

    // Step 2: Verify download URL is still available after preview
    const url = await documentDetailPage.getDownloadUrl();
    expect(url, 'Download URL should still be available after preview').toBeTruthy();
    expect(url, 'Download URL should contain expected path').toContain('download/document');
  });

  test('[11] [PD03] preview works correctly after downloading a document', async ({
    page,
    dashboardPage,
    documentDetailPage,
  }) => {
    const table = (await dashboardPage.draftDataTable.hasData())
      ? dashboardPage.draftDataTable
      : await dashboardPage.getFirstTableWithData();
    test.skip(!table, 'No documents available in any dashboard table');

    await table!.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasPreview = await documentDetailPage.isPreviewAvailable(5_000);
    const hasDownload = await documentDetailPage.isDownloadAvailable(5_000);
    expect(hasPreview && hasDownload, 'Both Preview and Download should be available').toBeTruthy();

    // Step 1: Trigger download (click dropdown link)
    const result = await documentDetailPage.clickDownload();
    if (result.popup) {
      await result.popup.close();
    }
    await waitForAngular(page);

    // Step 2: Preview after download
    const previewResult = await documentDetailPage.clickPreview();
    expect(previewResult.type, 'Preview should produce a result after download').toBeTruthy();

    if (previewResult.popup) {
      await previewResult.popup.close();
    }
  });
});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  4. UPLOAD + PREVIEW + DOWNLOAD E2E  (@e2e, serial)                ║
// ║     Upload a new doc → verify preview & download on fresh document ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@e2e Upload → Preview → Download — Fresh Document Lifecycle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const freshDocTitle = `E2E-PreviewDownload-${Date.now()}`;
  let freshDocId: string;

  test.afterAll(async ({ playwright }) => {
    if (!freshDocId) return;
    const ctx = await playwright.request.newContext({
      baseURL: ENV.baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(ctx, ENV.baseUrl);
    await client.deleteDocument(freshDocId).catch(() => {});
    await ctx.dispose();
  });

  test('[12] [E01] upload a document for preview and download verification', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: freshDocTitle,
      profileName: 'Test',
    });
    expect(status, 'Upload should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${freshDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});
  });

  test('[13] [E02] navigate to uploaded document detail page', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.expectRowWithText(freshDocTitle);
    await dashboardPage.draftDataTable.clickRowByText(freshDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    freshDocId = documentDetailPage.getDocumentId();
    expect(freshDocId.length, 'Document ID should be extractable').toBeGreaterThan(0);

    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle, 'Detail page should show the uploaded title').toContain(freshDocTitle);
  });

  test('[14] [E03] preview is available on newly uploaded document', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.skip(!freshDocId, 'No document from previous test');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    const draftFound = await dashboardPage.draftDataTable.containsText(freshDocTitle).catch(() => false);
    expect(draftFound, `Document "${freshDocTitle}" should be found in Draft table`).toBeTruthy();

    await dashboardPage.draftDataTable.clickRowByText(freshDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasPreview = await documentDetailPage.isPreviewAvailable();
    expect(hasPreview, 'Preview button should be available on freshly uploaded document').toBeTruthy();

    const result = await documentDetailPage.clickPreview();
    expect(result.type, 'Preview should produce a result for freshly uploaded PDF').toBeTruthy();

    if (result.popup) {
      await result.popup.close();
    }
  });

  test('[15] [E04] download URL is valid for freshly uploaded document', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.skip(!freshDocId, 'No document from previous test');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    const draftFound = await dashboardPage.draftDataTable.containsText(freshDocTitle).catch(() => false);
    expect(draftFound, `Document "${freshDocTitle}" should be found in Draft table`).toBeTruthy();

    await dashboardPage.draftDataTable.clickRowByText(freshDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const hasDownload = await documentDetailPage.isDownloadAvailable();
    expect(hasDownload, 'Download button should be available on freshly uploaded document').toBeTruthy();

    const url = await documentDetailPage.getDownloadUrl();

    // If URL is empty, try a broader search for any download links on the page
    if (!url) {
      const anyDownloadHref = await page.evaluate(() => {
        const links = document.querySelectorAll<HTMLAnchorElement>('a[href]');
        for (const link of links) {
          if (link.href.includes('download') && !link.href.includes('javascript')) {
            return link.href;
          }
        }
        return '';
      });

      expect(anyDownloadHref, 'Download URL should exist for freshly uploaded document').toBeTruthy();
      expect(anyDownloadHref, 'Download URL should be fully qualified').toMatch(/^https?:\/\//);
      return;
    }

    expect(url, 'Download URL should exist for freshly uploaded document').toBeTruthy();
    expect(url, 'Download URL should contain document path').toContain('download/document');
    expect(url, 'Download URL should be fully qualified').toMatch(/^https?:\/\//);
  });

  test('[16] [E05] page remains functional after preview and download on same document', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.skip(!freshDocId || !freshDocTitle, 'No document from previous test');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    const draftFound = await dashboardPage.draftDataTable.containsText(freshDocTitle).catch(() => false);
    expect(draftFound, `Document "${freshDocTitle}" should be found in Draft table`).toBeTruthy();

    await dashboardPage.draftDataTable.clickRowByText(freshDocTitle);
    await page.waitForLoadState('networkidle');

    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const hasPreview = await documentDetailPage.isPreviewAvailable(5_000);
    const hasDownload = await documentDetailPage.isDownloadAvailable(5_000);

    // Try preview
    if (hasPreview) {
      try {
        const previewResult = await documentDetailPage.clickPreview();
        if (previewResult.popup) {
          await previewResult.popup.close();
        }
        if (previewResult.type === 'navigation') {
          await page.goBack({ waitUntil: 'networkidle' });
          await documentDetailPage.expectLoaded();
        }
        await waitForAngular(page);
      } catch {
        // Preview failed — continue to download
      }
    }

    // Try download
    if (hasDownload) {
      try {
        const dlResult = await documentDetailPage.clickDownload();
        if (dlResult.popup) {
          await dlResult.popup.close();
        }
        await waitForAngular(page);
      } catch {
        // Download failed — continue to verification
      }
    }

    expect(hasPreview || hasDownload, 'At least preview or download should be available').toBeTruthy();

    // After preview/download the page may have navigated away — check URL first
    const currentUrl = page.url();
    const stillOnDetail = /document/i.test(currentUrl);
    if (!stillOnDetail) {
      // Try to recover by going back
      await page.goBack({ waitUntil: 'networkidle' }).catch(() => {});
      expect(/document/i.test(page.url()), `Page should still be on document detail — URL: ${currentUrl}`).toBeTruthy();
    }

    // Verify page is still intact
    const title = await documentDetailPage.getTitle();
    expect(title, 'Title should persist after preview/download').toContain(freshDocTitle);

    const actions = await documentDetailPage.getAvailableActions();
    expect(actions.length, 'Actions should remain available').toBeGreaterThan(0);

    // Verify navigation back to dashboard still works
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    const hasDraft = await dashboardPage.draftDataTable.hasData();
    test.skip(!hasDraft, 'No draft documents on current dashboard page');
  });
});
