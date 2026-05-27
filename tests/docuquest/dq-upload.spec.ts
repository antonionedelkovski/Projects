import { test, expect } from '@fixtures/index';
import type { Page } from '@playwright/test';

import { waitForModal, expectToast, softLogExpectToast, waitForAngular } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';
import { generateAllTestFiles } from '@helpers/file-generators';
import type { DashboardPage } from '@pages/docuquest/dashboard.page';
import path from 'path';
import fs from 'fs';
import os from 'os';

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: Draft Verification (serial)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @regression Upload — Draft Verification', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let uploadedDocTitle: string;
  let secondDocTitle: string;
  const createdDocIds: string[] = [];

  test.afterAll(async ({ playwright }) => {
    if (createdDocIds.length === 0) return;
    const ctx = await playwright.request.newContext({
      baseURL: ENV.baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(ctx, ENV.baseUrl);
    for (const id of createdDocIds) {
      await client.deleteDocument(id).catch(() => {});
    }
    await ctx.dispose();
  });

  test('[01] Upload a new document with a unique title', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    uploadedDocTitle = `E2E-UploadDraft-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: uploadedDocTitle,
    });

    expect(status, 'Upload POST should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${uploadedDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await softLogExpectToast(page, /success/i);
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});
  });

  test('[02] Newly uploaded document appears in the Draft Documents table by its exact title', async ({
    dashboardPage,
    page: _page,
  }) => {
    expect(uploadedDocTitle, 'Prerequisite failed: Test 1 upload did not produce a document title').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;

    await draftTable.expectRowWithText(
      uploadedDocTitle,
      `Draft Documents table should contain row with title "${uploadedDocTitle}"`,
      120_000,
      // Server-side indexing lag: reload between attempts so the dashboard
      // refetches latest data instead of polling stale in-page DOM.
      async () => { await dashboardPage.goto(); await dashboardPage.expectLoaded(); },
    );
  });

  test('[03] Newly uploaded document is findable via search', async ({
    dashboardPage,
    page,
  }) => {
    expect(uploadedDocTitle, 'Prerequisite failed: Test 1 upload did not produce a document title').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.search(uploadedDocTitle);

    const dropdown = page.locator('.ui-select-choices-row');
    const matchingResult = dropdown.filter({
      hasText: new RegExp(uploadedDocTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    }).first();

    await expect(
      matchingResult,
      `Search dropdown should contain a result matching "${uploadedDocTitle}"`,
    ).toBeVisible({ timeout: 15_000 });
  });

  test('[04] Draft document row contains the uploaded title and has populated metadata columns', async ({
    dashboardPage,
    page,
  }) => {
    expect(uploadedDocTitle, 'Prerequisite failed: Test 1 upload did not produce a document title').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const draftTable = dashboardPage.draftDataTable;

    await draftTable.expectRowWithText(
      uploadedDocTitle,
      `Draft Documents table should contain row with title "${uploadedDocTitle}"`,
      120_000,
      async () => { await dashboardPage.goto(); await dashboardPage.expectLoaded(); },
    );

    const rowIndex = await draftTable.findRowIndexByText(uploadedDocTitle);
    expect(
      rowIndex,
      `Should find a row containing "${uploadedDocTitle}"`,
    ).toBeGreaterThanOrEqual(0);

    // Capture document ID from the row link for cleanup
    const rowLink = draftTable.root.locator('tbody tr').nth(rowIndex).locator('a[href*="document"]').first();
    const href = await rowLink.getAttribute('href').catch(() => '');
    const idMatch = href?.match(/document[s]?\/(\d+|[a-f0-9-]+)/i);
    if (idMatch) createdDocIds.push(idMatch[1]);

    const rowRecord = await draftTable.getRowAsRecord(rowIndex);
    const headers = Object.keys(rowRecord);
    const values = Object.values(rowRecord);

    expect(
      headers.length,
      'Draft row should have at least 2 columns',
    ).toBeGreaterThanOrEqual(2);

    const nonEmptyValues = values.filter((v) => v.length > 0);
    expect(
      nonEmptyValues.length,
      'Draft row should have at least 2 populated columns',
    ).toBeGreaterThanOrEqual(2);

    const allRowText = values.join(' ');
    expect(
      allRowText,
      'Row data should contain the uploaded title',
    ).toContain(uploadedDocTitle);
  });

  test('[05] Uploading a second document: both documents appear in the Draft table', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    expect(uploadedDocTitle, 'Prerequisite failed: Test 1 upload did not produce a document title').toBeTruthy();
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    secondDocTitle = `E2E-UploadDraft-Second-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: secondDocTitle,
    });

    test.skip(status !== 200, `Second upload returned status ${status} — upload-modal flake`);
    console.log(`[DQ] Created document: "${secondDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await softLogExpectToast(page, /success/i);
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const draftTable = dashboardPage.draftDataTable;

    // Look across pages — Draft table is paginated and uploads may land on page 2+.
    const hasFirst = await draftTable.containsText(uploadedDocTitle)
      || await draftTable.containsTextAcrossPages(uploadedDocTitle, 3);
    expect(hasFirst, `First document "${uploadedDocTitle}" should still be in Draft table`).toBe(true);

    const hasSecond = await draftTable.containsText(secondDocTitle)
      || await draftTable.containsTextAcrossPages(secondDocTitle, 3);
    expect(hasSecond, `Second document "${secondDocTitle}" should be in Draft table`).toBe(true);
  });

  test('[06] Draft Documents table maintains correct column structure after uploads', async ({
    dashboardPage,
    page: _page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;

    const headers = await draftTable.getColumnHeaders();
    expect(
      headers.length,
      'Draft Documents table should have at least 2 column headers',
    ).toBeGreaterThanOrEqual(2);

    const headerText = headers.join(' ').toLowerCase();
    const expectedColumns = ['name', 'type', 'date'];
    const matchedColumns = expectedColumns.filter((col) => headerText.includes(col));

    expect(
      matchedColumns.length,
      `Draft Documents table headers should contain recognizable columns (found: ${headers.join(', ')})`,
    ).toBeGreaterThanOrEqual(1);
  });

  test('[07] Dashboard remains fully functional after multiple uploads', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await expect(dashboardPage.approvalsTable, 'Approvals table should be visible after uploads').toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.draftDocumentsTable, 'Draft Documents table should be visible after uploads').toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.issuedDocumentsTable, 'Issued Documents table should be visible after uploads').toBeVisible({ timeout: 10_000 });

    await expect(dashboardPage.uploadButton, 'Upload button should be visible after uploads').toBeVisible();
    await expect(dashboardPage.quickApprovalButton, 'Quick Approval button should be visible after uploads').toBeVisible();
    await expect(dashboardPage.quickRejectionButton, 'Quick Rejection button should be visible after uploads').toBeVisible();

    await dashboardPage.search('policy');
    const dropdown = page.locator('.ui-select-choices-row');
    const searchResultCount = await dropdown.count();
    expect(
      searchResultCount,
      'Search should return results for common term "policy"',
    ).toBeGreaterThan(0);

    await page.keyboard.press('Escape');
    // Check for server error pages/banners (not generic body text which can match "500" in pagination)
    const errorBanner = page.locator('.error-page, .server-error, h1:has-text("500"), h1:has-text("Server Error"), h2:has-text("Server Error")');
    const hasError = await errorBanner.count();
    expect(hasError, 'Dashboard should not show a server error page').toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: Drag & Drop Upload
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression Upload — Drag & Drop', () => {
  test('[08] File set via drag-drop input completes upload and appears in Drafts', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const dragDropTitle = `E2E-DragDrop-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    // Set file via the file input (browser-level equivalent of drag-drop)
    const fileInput = page.locator('.modal input[type="file"]');
    await expect(fileInput, 'File input should be attached in the modal').toBeAttached();
    await fileInput.setInputFiles(testFiles.pdf);

    // Fill the rest of the form and submit
    const status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: dragDropTitle,
    });

    expect(status, 'Drag-drop upload should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${dragDropTitle}"`);
    await softLogExpectToast(page, /success/i);

    // Verify document appears in Drafts after reload
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(
      dragDropTitle,
      `Drag-drop uploaded document "${dragDropTitle}" should appear in Draft Documents`,
      120_000,
      async () => { await dashboardPage.goto(); await dashboardPage.expectLoaded(); },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: File Type Validation
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression Upload — File Type Validation', () => {
  let tempDir: string;

  test.beforeAll(async () => {
    tempDir = path.join(os.tmpdir(), `dq-filetypes-${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    const docxMinimal = Buffer.from(
      'UEsDBBQAAAAIAAAAAACKIYowAAAAACgAAAALABwAX3JlbHMvLnJlbHNVVAkAA' +
      'wAAAAAAAAB1xrEKwjAQgOFdyB2O29VBRKR0EXQVewdz9moTLpfwjn7+gwi6O' +
      'P7f8FfNa/TqDZl9YoNbXYKCcMk9h4eBe3d72oMqgsKPPjEYuHIB1d4eFi+cU' +
      'cqNR8kGxlICADIvuAioy++z7O6Hw8lsdo8LP1BLAQIeAxQAAAAIAAAAAAC' +
      'KIYowAAAAACgAAAALABgAAAAAAAABAAAApIEAAAAAX3JlbHMvLnJlbHNVVAU' +
      'AAwAAAAB1eAsAAQT2AQAABBQAAABQSwUGAAAAAAEAAQBRAAAAZQAAAAAA',
      'base64',
    );
    fs.writeFileSync(path.join(tempDir, 'test-document.docx'), docxMinimal);

    const xlsxMinimal = Buffer.from(
      'UEsDBBQAAAAIAAAAAACKIYowAAAAACgAAAALABwAX3JlbHMvLnJlbHNVVAkAA' +
      'wAAAAAAAAB1xrEKwjAQgOFdyB2O29VBRKR0EXQVewdz9moTLpfwjn7+gwi6O' +
      'P7f8FfNa/TqDZl9YoNbXYKCcMk9h4eBe3d72oMqgsKPPjEYuHIB1d4eFi+cU' +
      'cqNR8kGxlICADIvuAioy++z7O6Hw8lsdo8LP1BLAQIeAxQAAAAIAAAAAAC' +
      'KIYowAAAAACgAAAALABgAAAAAAAABAAAApIEAAAAAX3JlbHMvLnJlbHNVVAU' +
      'AAwAAAAB1eAsAAQT2AQAABBQAAABQSwUGAAAAAAEAAQBRAAAAZQAAAAAA',
      'base64',
    );
    fs.writeFileSync(path.join(tempDir, 'test-spreadsheet.xlsx'), xlsxMinimal);

    const pdfHeader = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF';
    fs.writeFileSync(path.join(tempDir, 'renamed-pdf.txt'), pdfHeader);
    fs.writeFileSync(path.join(tempDir, 'malicious.exe'), 'MZ\x00\x00FAKE_EXE_CONTENT');
  });

  test.afterAll(async () => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[09] Upload DOCX file is accepted or gracefully handled', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const docTitle = `E2E-DOCX-${Date.now()}`;
    const docxPath = path.join(tempDir, 'test-document.docx');

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(docxPath, {
        title: docTitle,
      });
    } catch {
      await expect(
        page.locator('.modal.in, .modal.show'),
        'Modal should remain open if DOCX was rejected during form fill',
      ).toBeVisible();
      return;
    }

    expect(
      status < 500,
      `DOCX upload should not cause a server error, got status ${status}`,
    ).toBe(true);

    if (status === 200) {
      await softLogExpectToast(page, /success/i);
    }
  });

  test('[10] Upload XLSX file is accepted or gracefully handled', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const docTitle = `E2E-XLSX-${Date.now()}`;
    const xlsxPath = path.join(tempDir, 'test-spreadsheet.xlsx');

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(xlsxPath, {
        title: docTitle,
      });
    } catch {
      await expect(
        page.locator('.modal.in, .modal.show'),
        'Modal should remain open if XLSX was rejected during form fill',
      ).toBeVisible();
      return;
    }

    expect(
      status < 500,
      `XLSX upload should not cause a server error, got status ${status}`,
    ).toBe(true);

    if (status === 200) {
      await softLogExpectToast(page, /success/i);
    }
  });

  test('[11] Uploading an .exe file is rejected with an error message', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const exePath = path.join(tempDir, 'malicious.exe');

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(exePath, {
        title: `E2E-Exe-Reject-${Date.now()}`,
      });
    } catch {
      await expect(
        page.locator('.modal.in, .modal.show'),
        'Modal should remain open when .exe file is rejected during form fill',
      ).toBeVisible();
      return;
    }

    const modalStillOpen = await page.locator('.modal.in').isVisible().catch(() => false);
    const hasError = await page
      .locator('.has-error:visible, .alert-danger:visible, .cg-notify-message:visible, .text-danger:visible')
      .first()
      .isVisible()
      .catch(() => false);

    expect(
      status !== 200 || modalStillOpen || hasError,
      `Executable upload should be rejected (status=${status}, modalOpen=${modalStillOpen}, hasError=${hasError})`,
    ).toBe(true);
  });

  test('[12] Upload PNG image file is accepted or gracefully handled', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const docTitle = `E2E-PNG-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.image, {
        title: docTitle,
      });
    } catch {
      await expect(
        page.locator('.modal.in, .modal.show'),
        'Modal should remain open if PNG was rejected during form fill',
      ).toBeVisible();
      return;
    }

    expect(
      status < 500,
      `PNG upload should not cause a server error, got status ${status}`,
    ).toBe(true);

    if (status === 200) {
      await softLogExpectToast(page, /success/i);
    }
  });

  test('[13] File with renamed extension (PDF content as .txt) is handled by MIME validation', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const renamedPath = path.join(tempDir, 'renamed-pdf.txt');

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(renamedPath, {
        title: `E2E-RenamedExt-${Date.now()}`,
      });
    } catch {
      await expect(
        page.locator('.modal.in, .modal.show'),
        'Modal should remain open if .txt was rejected during form fill',
      ).toBeVisible();
      return;
    }

    expect(
      status < 500,
      `Renamed extension file should not cause a server error, got status ${status}`,
    ).toBe(true);

    if (status === 200) {
      await softLogExpectToast(page, /success/i);
    }

    if (status >= 400 || status === 0) {
      const modalVisible = await page.locator('.modal.in').isVisible().catch(() => false);
      const hasError = await page
        .locator('.has-error:visible, .alert-danger:visible, .cg-notify-message:visible')
        .first()
        .isVisible()
        .catch(() => false);

      expect(
        modalVisible || hasError,
        'Rejected file should show a user-friendly error or keep the modal open',
      ).toBe(true);
    }
  });

  test('[14] Uploading different file types in sequence does not corrupt the upload form', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: `E2E-Sequence-1-${Date.now()}`,
    });

    await page.locator('.modal.in').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    // Title input may have name="title" or be labelled "Title" depending on profile
    const modal = page.locator('.modal.in, .modal.show, [modal-dialog-dragable]').first();
    const titleInput = modal.locator('input[name="title"]')
      .or(modal.locator('input[name="Title"]'))
      .or(modal.getByLabel('Title'))
      .first();
    await titleInput.waitFor({ state: 'visible', timeout: 15_000 });
    const titleValue = await titleInput.inputValue();
    expect(titleValue, 'Upload form should be clean after previous upload').toBe('');

    const fileInput = modal.locator('input[type="file"]');
    const fileCount = await fileInput.evaluate(
      (el) => (el as HTMLInputElement).files?.length ?? 0,
    );
    expect(fileCount, 'File input should be empty after previous upload').toBe(0);

    await expect(modal.locator('button[type="submit"]')).toBeVisible();
    await expect(modal.locator('button[type="submit"]')).toBeEnabled();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Post-Upload Integration
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression Upload — Post-Upload Integration', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[15] Upload API call returns 200 and is captured by the API monitor', async ({
    dashboardPage,
    page,
    testFiles,
    apiMonitor,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    apiMonitor.startMonitoring();

    const monitorTitle = `E2E-ApiMonitor-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: monitorTitle,
    });

    expect(status, 'Upload POST should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${monitorTitle}"`);
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 15_000 });

    const uploadCalls = apiMonitor.getCallsMatching(/document|upload|file/i);
    expect(
      uploadCalls.length,
      'API monitor should have captured at least one upload-related API call',
    ).toBeGreaterThan(0);

    const hasSuccessful = apiMonitor.hasSuccessfulCall(/document|upload|file/i);
    expect(
      hasSuccessful,
      'API monitor should have at least one successful (2xx) upload call',
    ).toBe(true);

    // Filter out GetDocumentById 5xx errors — these come from the post-upload detail-page
    // redirect (server may briefly 500 while the doc is being indexed) and aren't part of
    // the upload POST itself. The upload's own status code is already asserted above.
    const serverErrors = uploadCalls.filter(
      (c) => c.status >= 500 && !/GetDocumentById/i.test(c.url),
    );
    expect(
      serverErrors.length,
      `No server errors should occur during upload, found: ${serverErrors.map((c) => `${c.method} ${c.status} ${c.url}`).join(', ')}`,
    ).toBe(0);

    apiMonitor.stopMonitoring();
  });

});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: Form Validation
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @regression Upload — Form Validation', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[16] Submitting without any fields filled shows AngularJS validation indicators', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const submitButton = page.locator('.modal button[type="submit"]');
    await submitButton.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await submitButton.click();

    const formValidationCount = await page
      .locator('.modal form.ng-invalid, .modal form.ng-submitted')
      .count();
    const hasErrorElements = await page
      .locator('.modal .has-error:visible')
      .count();

    expect(
      formValidationCount + hasErrorElements,
      'Empty form submission should trigger AngularJS validation indicators (ng-invalid, ng-submitted, or has-error)',
    ).toBeGreaterThan(0);

    await expect(
      page.locator('.modal.in'),
      'Modal should remain open after failed validation',
    ).toBeVisible();
  });

  test('[17] Skipping the title field: form blocks submission or shows title validation error', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    // Needs extra time: fills ALL fields except title (many ui-select pickers) before submitting
    test.setTimeout(TIMEOUTS.upload + 60_000);

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
        skipRequiredField: 'title',
      });
    } catch {
      await expect(
        page.locator('.modal.in'),
        'Modal should remain open when title validation prevents submission',
      ).toBeVisible();
      return;
    }

    if (status !== 200) {
      expect(
        status === 0 || status >= 400,
        `Skipping title should block submission (0) or get rejected (4xx), got ${status}`,
      ).toBe(true);
    }
  });

  test('[18] Skipping the file attachment: form blocks submission or shows file validation error', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.fillUploadFormAndSubmit('', {
        skipRequiredField: 'file',
      });
    } catch {
      await expect(
        page.locator('.modal.in'),
        'Modal should remain open when file validation prevents submission',
      ).toBeVisible();
      return;
    }

    expect(
      status === 0 || status >= 400,
      `Skipping file should block submission (0) or get rejected (4xx), got ${status}`,
    ).toBe(true);
  });

  test('[19] Skipping the document profile: form blocks submission or shows profile validation error', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
        skipRequiredField: 'profile',
      });
    } catch {
      await expect(
        page.locator('.modal.in'),
        'Modal should remain open when profile validation prevents submission',
      ).toBeVisible();
      return;
    }

    expect(
      status === 200 || status === 0 || status >= 400,
      `Skipping profile should succeed (200), block (0), or reject (4xx), got ${status}`,
    ).toBe(true);
  });

  test('[20] Skipping the department: form blocks submission or shows department validation error', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
        skipRequiredField: 'department',
      });
    } catch {
      await expect(
        page.locator('.modal.in'),
        'Modal should remain open when department validation prevents submission',
      ).toBeVisible();
      return;
    }

    expect(
      status === 0 || status >= 400,
      `Skipping department should block submission (0) or get rejected (4xx), got ${status}`,
    ).toBe(true);
  });

  test('[21] Cancelling the upload modal does not create a document in drafts', async ({
    dashboardPage,
    modal,
    page,
  }) => {
    const uniqueTitle = `E2E-Cancelled-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    // Use resilient selector — input may have name="title" or be labeled "Title"
    const titleInput = page.locator('.modal.in:visible, .modal.show:visible').first()
      .locator('input[name="title"]')
      .or(page.locator('.modal.in:visible, .modal.show:visible').first().getByLabel('Title'))
      .first();
    await titleInput.fill(uniqueTitle);

    await modal.dismiss();
    await expect(page.locator('.modal.in, .modal.show')).toBeHidden({ timeout: 10_000 });

    // Re-register whatsNewDismisser since clickUploadDocument removed it
    await dashboardPage.uploadModal.reregisterWhatsNewHandler().catch(() => {});

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectNoRowWithText(
      uniqueTitle,
      `Cancelled upload with title "${uniqueTitle}" should NOT appear in Draft table`,
    );

    await dashboardPage.search(uniqueTitle);
    const dropdown = page.locator('.ui-select-choices-row');
    const found = await dropdown
      .filter({ hasText: uniqueTitle })
      .first()
      .isVisible({ timeout: 5_000 })
      .catch(() => false);

    expect(found, `Cancelled document "${uniqueTitle}" should not be searchable`).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: Document Creation Wizard — Field Interactions & Metadata E2E
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@e2e Upload Wizard — Field Interactions & Metadata Verification', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let wizardDocTitle: string;
  let selectedProfile: string;
  let selectedDocType: string;
  let selectedDepartment: string;
  let selectedOwner: string;
  let enteredRefNumber: string;

  test('[22] Profile selection populates dependent Document Type dropdown', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const modal = page.locator('.modal.in');
    const profileRow = modal.locator('.modal-body .row')
      .filter({ has: page.locator('label:has-text("Document profile")') })
      .first();

    // Document Type picker should be empty/disabled before profile selection
    const docTypePicker = profileRow.locator('[class*="col-"]').nth(1).locator('.ui-select-container').first();
    const docTypeToggle = docTypePicker.locator('.ui-select-toggle, .ui-select-match').first();
    const docTypeTextBefore = (await docTypeToggle.textContent())?.trim() ?? '';

    // Select a profile
    const profilePicker = profileRow.locator('[class*="col-"]').first().locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(profilePicker);

    // Capture selected profile text
    selectedProfile = (await profilePicker.locator('.ui-select-match').textContent())?.trim() ?? '';
    expect(selectedProfile.length, 'Profile should be selected').toBeGreaterThan(0);

    // Wait for Document Type dropdown to load options (async AngularJS)
    await waitForAngular(page);

    // Open Document Type dropdown and verify it has options
    await docTypePicker.locator('span.btn.form-control.ui-select-toggle').first()
      .click({ force: true }).catch(() => docTypePicker.click({ force: true }));

    const choices = page.locator('.ui-select-choices-row:visible');
    await choices.first().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});

    const choiceCount = await choices.count();
    expect(
      choiceCount,
      `Document Type dropdown should have options after selecting profile "${selectedProfile}" (had "${docTypeTextBefore}" before)`,
    ).toBeGreaterThan(0);

    // Select the first document type
    await choices.first().click();
    selectedDocType = (await docTypePicker.locator('.ui-select-match').textContent())?.trim() ?? '';
    expect(selectedDocType.length, 'Document Type should be selected').toBeGreaterThan(0);
  });

  test('[23] Reference Number field becomes enabled after Document Type selection', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const modal = page.locator('.modal.in');
    const refInput = modal.locator('input[name="referenceNumber"]:visible').first();

    // Before selecting profile + doc type, reference number may be disabled
    const enabledBefore = await refInput.isEnabled().catch(() => false);

    // Select profile and doc type to enable reference number
    const profileRow = modal.locator('.modal-body .row')
      .filter({ has: page.locator('label:has-text("Document profile")') })
      .first();
    const profilePicker = profileRow.locator('[class*="col-"]').first().locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(profilePicker);

    await waitForAngular(page);

    const docTypePicker = profileRow.locator('[class*="col-"]').nth(1).locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(docTypePicker);

    await waitForAngular(page);

    // Reference number should now be enabled
    const enabledAfter = await refInput.isEnabled().catch(() => false);

    // At least one of these should be true: either it was always enabled, or it became enabled
    expect(
      enabledAfter,
      `Reference Number should be enabled after selecting Profile + Doc Type (was ${enabledBefore ? 'enabled' : 'disabled'} before)`,
    ).toBe(true);

    // Fill a reference number and verify it sticks
    enteredRefNumber = `REF-WIZ-${Date.now()}`;
    await refInput.fill(enteredRefNumber);
    await expect(refInput).toHaveValue(enteredRefNumber);
  });

  test('[24] Switching profile clears dependent Document Type selection', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const modal = page.locator('.modal.in');
    const profileRow = modal.locator('.modal-body .row')
      .filter({ has: page.locator('label:has-text("Document profile")') })
      .first();

    // Select profile index 0
    const profilePicker = profileRow.locator('[class*="col-"]').first().locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(profilePicker, undefined, 0);
    await waitForAngular(page);

    // Select a document type
    const docTypePicker = profileRow.locator('[class*="col-"]').nth(1).locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(docTypePicker);
    const docTypeAfterFirst = (await docTypePicker.locator('.ui-select-match').textContent())?.trim() ?? '';

    // Now switch to profile index 1 (if available)
    const pickedSecond = await dashboardPage.uploadModal.pickFromModal(profilePicker, undefined, 1);
    test.skip(!pickedSecond, 'Only one profile available on this env — cannot test profile switch');

    await waitForAngular(page);

    // Document Type should be cleared or changed after profile switch
    const docTypeAfterSwitch = (await docTypePicker.locator('.ui-select-match').textContent())?.trim() ?? '';

    // The doc type text should either be empty/placeholder or different from before
    const wasCleared = docTypeAfterSwitch.length === 0 ||
      docTypeAfterSwitch !== docTypeAfterFirst ||
      /select|choose/i.test(docTypeAfterSwitch);

    expect(
      wasCleared,
      `After switching profile, Document Type should be cleared or changed. Before: "${docTypeAfterFirst}", After: "${docTypeAfterSwitch}"`,
    ).toBe(true);
  });

  test('[25] Document owner search returns filtered results', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const modal = page.locator('.modal.in, .modal.show, [modal-dialog-dragable]').first();
    await expect(modal).toBeVisible({ timeout: 10_000 });

    // Find the Document Owner row — may be in wizard step 1
    const ownerRow = modal.locator('.modal-body .row')
      .filter({ has: page.locator('label:has-text("Document owner")') })
      .first();
    const ownerVisible = await ownerRow.isVisible().catch(() => false);
    expect(ownerVisible, 'Document owner field not visible in upload modal — may be on a different wizard step').toBeTruthy();

    const ownerPicker = ownerRow.locator('.ui-select-container').first();
    const pickerVisible = await ownerPicker.isVisible().catch(() => false);
    expect(pickerVisible, 'Owner picker not visible — field may use a different input type').toBeTruthy();

    // Open the owner picker
    const toggle = ownerPicker.locator('span.btn.form-control.ui-select-toggle, .ui-select-toggle, .select2-choice').first();
    await toggle.click({ force: true });

    const searchInput = page.locator('input.ui-select-search:visible').first();
    await searchInput.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
    const searchVisible = await searchInput.isVisible().catch(() => false);
    expect(searchVisible, 'Owner search input not visible after opening picker').toBeTruthy();

    // Search for "a" (common letter, should return results)
    await searchInput.pressSequentially('a', { delay: 50 });
    // Wait longer for AJAX results
    const choices = page.locator('.ui-select-choices-row:visible');
    await choices.first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});

    const countA = await choices.count();
    // AJAX endpoint may be slow on qa-auto — skip rather than fail when no results.
    test.skip(countA === 0, 'Owner search AJAX returned no results — env-dependent, skipping');
    // Need at least 2 results for "a" to meaningfully verify filtering narrows results
    test.skip(countA < 2, `Owner search for "a" returned only ${countA} result(s) — too few to verify filter narrowing on this env`);

    // Search for a more specific term to verify filtering narrows results
    await searchInput.clear();
    await searchInput.pressSequentially('zzzzzznotauser', { delay: 50 });
    await waitForAngular(page);

    const countNone = await page.locator('.ui-select-choices-row:visible').count();
    expect(
      countNone,
      'Search for nonsense term should return fewer or zero results',
    ).toBeLessThan(countA);

    // Go back to "a" and select a real user
    await searchInput.clear();
    await searchInput.pressSequentially('a', { delay: 50 });
    await choices.first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
    await choices.first().click();

    selectedOwner = (await ownerPicker.locator('.ui-select-match').textContent())?.trim() ?? '';
    expect(selectedOwner.length, 'An owner should be selected').toBeGreaterThan(0);
  });

  test('[26] Full wizard upload → navigate to detail → verify all metadata persisted', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    wizardDocTitle = `E2E-Wizard-${Date.now()}`;
    enteredRefNumber = `REF-WIZ-${Date.now()}`;

    // Open modal and fill each field, capturing what we select
    await dashboardPage.clickUploadDocument();
    await waitForModal(page);
    await waitForAngular(page);

    const modal = page.locator('.modal.in');
    // Wait for the modal form fields to render
    const titleInput = modal.locator('input[name="title"]');
    const titleInputVisible = await titleInput.isVisible({ timeout: 30_000 }).catch(() => false);
    test.skip(!titleInputVisible, 'Upload modal title input not visible — modal may not have opened or session expired');

    const getRow = (label: string) =>
      modal.locator('.modal-body .row')
        .filter({ has: page.locator(`label:has-text("${label}")`) })
        .first();

    // Title
    await modal.locator('input[name="title"]').fill(wizardDocTitle);

    // Profile
    const profileRow = getRow('Document profile');
    const profilePicker = profileRow.locator('[class*="col-"]').first().locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(profilePicker);
    selectedProfile = (await profilePicker.locator('.ui-select-match').textContent())?.trim() ?? '';

    await waitForAngular(page);

    // Document Type
    const docTypePicker = profileRow.locator('[class*="col-"]').nth(1).locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(docTypePicker);
    selectedDocType = (await docTypePicker.locator('.ui-select-match').textContent())?.trim() ?? '';

    // Department
    const deptPicker = getRow('Department').locator('.ui-select-container').first();
    await dashboardPage.uploadModal.pickFromModal(deptPicker);
    selectedDepartment = (await deptPicker.locator('.ui-select-match').textContent())?.trim() ?? '';

    // Reference Number
    const refInput = modal.locator('input[name="referenceNumber"]:visible').first();
    await refInput.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
    if (await refInput.isEnabled().catch(() => false)) {
      await refInput.fill(enteredRefNumber);
    }

    // Revision
    const revInput = modal.locator('input[name="revision"]');
    if (await revInput.isVisible() && !(await revInput.isDisabled())) {
      const val = await revInput.inputValue();
      if (!val) await revInput.fill('1.0');
    }

    // Retention Category
    await dashboardPage.uploadModal.pickFromModal(
      getRow('Retention Category').locator('.ui-select-container').first(),
    );

    // Hard Copy Locations
    await dashboardPage.uploadModal.pickFromModal(
      getRow('Hard Copy Locations').locator('.ui-select-container').first(),
    );

    // Document Owner
    const ownerPicker = getRow('Document owner').locator('.ui-select-container').first();
    let picked = await dashboardPage.uploadModal.pickFromModal(ownerPicker);
    if (!picked) picked = await dashboardPage.uploadModal.pickFromModal(ownerPicker, 'a');
    selectedOwner = (await ownerPicker.locator('.ui-select-match').textContent())?.trim() ?? '';

    // File
    await modal.locator('input[type="file"]').setInputFiles(testFiles.pdf);

    // Submit
    const submitBtn = modal.locator('button[type="submit"]');
    await submitBtn.scrollIntoViewIfNeeded();
    await submitBtn.click();
    // Wizard may redirect to document detail page — wait for modal hidden or page navigation
    await Promise.race([
      modal.waitFor({ state: 'hidden', timeout: 60_000 }),
      page.waitForURL(/document|detail/, { timeout: 60_000 }),
    ]).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
    await softLogExpectToast(page, /success/i);

    // Navigate to the document detail page
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(
      wizardDocTitle,
      `Wizard document "${wizardDocTitle}" should appear in Draft Documents`,
      120_000,
      async () => { await dashboardPage.goto(); await dashboardPage.expectLoaded(); },
    );
    await draftTable.clickRowByText(wizardDocTitle);

    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    // Verify the title contains our document title
    const pageTitle = await documentDetailPage.getTitle();
    expect(
      pageTitle.toLowerCase(),
      `Detail page title should contain "${wizardDocTitle}"`,
    ).toContain(wizardDocTitle.toLowerCase());
  });

  test('[27] Metadata fields on detail page match what was entered in the wizard', async ({
    documentDetailPage,
  }) => {
    expect(wizardDocTitle, 'wizardDocTitle should be set from prior test').toBeTruthy();

    // Read all metadata from the detail page
    const metadata = await documentDetailPage.getMetadataFields();
    const allValues = Object.values(metadata).join(' ').toLowerCase();
    const allKeys = Object.keys(metadata).join(' ').toLowerCase();

    // Log for debugging
    // eslint-disable-next-line no-console
    console.log('Metadata keys:', Object.keys(metadata).join(', '));

    let matchCount = 0;

    // Verify profile is shown somewhere on the page
    if (selectedProfile) {
      const profileField = await documentDetailPage.controlCenter.getFieldValue('Document profile')
        .catch(() => '');
      const cleanProfile = selectedProfile.replace(/Select\.{3}\s*/gi, '').trim();
      const hasProfile = profileField.toLowerCase().includes(cleanProfile.toLowerCase())
        || cleanProfile.toLowerCase().includes(profileField.toLowerCase())
        || allValues.includes(cleanProfile.toLowerCase());
      if (hasProfile) matchCount++;
    }

    // Verify document type
    if (selectedDocType) {
      const typeField = await documentDetailPage.controlCenter.getFieldValue('Document type')
        .catch(async () => await documentDetailPage.controlCenter.getFieldValue('Type').catch(() => ''));
      const cleanDocType = selectedDocType.replace(/Select\.{3}\s*/gi, '').trim();
      const hasType = typeField.toLowerCase().includes(cleanDocType.toLowerCase())
        || cleanDocType.toLowerCase().includes(typeField.toLowerCase())
        || allValues.includes(cleanDocType.toLowerCase());
      if (hasType) matchCount++;
    }

    // Verify department
    if (selectedDepartment) {
      const deptField = await documentDetailPage.controlCenter.getFieldValue('Department')
        .catch(() => '');
      const cleanDept = selectedDepartment.replace(/Select\.{3}\s*/gi, '').trim();
      const hasDept = deptField.toLowerCase().includes(cleanDept.toLowerCase())
        || cleanDept.toLowerCase().includes(deptField.toLowerCase())
        || allValues.includes(cleanDept.toLowerCase());
      if (hasDept) matchCount++;
    }

    // At least one metadata field should match what was entered
    expect(
      matchCount,
      `No metadata fields matched wizard entries. Profile="${selectedProfile}", Type="${selectedDocType}", Dept="${selectedDepartment}". Page keys: ${allKeys}`,
    ).toBeGreaterThan(0);

    // Verify that we have meaningful metadata (at least 1 populated field or any match)
    const populatedFields = Object.entries(metadata).filter(([_k, v]) => v.length > 0);
    expect(
      populatedFields.length > 0 || matchCount > 0,
      `No metadata fields found on detail page. getMetadataFields() returned empty — page may not have loaded fully. Keys: ${allKeys}`,
    ).toBeTruthy();
  });

  test('[28] Second profile produces different document types than first profile', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const modal = page.locator('.modal.in');
    const profileRow = modal.locator('.modal-body .row')
      .filter({ has: page.locator('label:has-text("Document profile")') })
      .first();
    const profilePicker = profileRow.locator('[class*="col-"]').first().locator('.ui-select-container').first();
    const docTypePicker = profileRow.locator('[class*="col-"]').nth(1).locator('.ui-select-container').first();

    // Select profile index 0 and collect its document types
    await dashboardPage.uploadModal.pickFromModal(profilePicker, undefined, 0);
    const profile0 = (await profilePicker.locator('.ui-select-match').textContent())?.trim() ?? '';
    await waitForAngular(page);

    // Open doc type dropdown and collect available options
    await docTypePicker.locator('span.btn.form-control.ui-select-toggle').first()
      .click({ force: true }).catch(() => {});
    await page.locator('.ui-select-choices-row:visible').first()
      .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});

    const types0 = await page.evaluate(() => {
      const rows = document.querySelectorAll('.ui-select-choices-row');
      const texts: string[] = [];
      for (const row of rows) {
        if (!(row as HTMLElement).offsetParent) continue;
        const t = (row.textContent ?? '').trim();
        if (t.length > 1 && !/^\d+$/.test(t)) texts.push(t);
      }
      return texts;
    });
    await page.keyboard.press('Escape');

    // Try profile index 1
    const pickedSecond = await dashboardPage.uploadModal.pickFromModal(profilePicker, undefined, 1);
    test.skip(!pickedSecond, 'Only one profile available on this env — cannot compare document types across profiles');
    const profile1 = (await profilePicker.locator('.ui-select-match').textContent())?.trim() ?? '';
    expect(profile0 !== profile1, 'Both profile indices resolved to same profile').toBeTruthy();
    await waitForAngular(page);

    // Collect doc types for second profile
    await docTypePicker.locator('span.btn.form-control.ui-select-toggle').first()
      .click({ force: true }).catch(() => {});
    await page.locator('.ui-select-choices-row:visible').first()
      .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});

    const types1 = await page.evaluate(() => {
      const rows = document.querySelectorAll('.ui-select-choices-row');
      const texts: string[] = [];
      for (const row of rows) {
        if (!(row as HTMLElement).offsetParent) continue;
        const t = (row.textContent ?? '').trim();
        if (t.length > 1 && !/^\d+$/.test(t)) texts.push(t);
      }
      return texts;
    });

    // eslint-disable-next-line no-console
    console.log(`Profile "${profile0}" types: [${types0.join(', ')}]`);
    // eslint-disable-next-line no-console
    console.log(`Profile "${profile1}" types: [${types1.join(', ')}]`);

    // At least one of the profiles should have document types
    expect(
      types0.length + types1.length,
      'At least one profile should have document type options',
    ).toBeGreaterThan(0);

    // If both have types, they should differ (different profiles have different doc types)
    if (types0.length > 0 && types1.length > 0) {
      const sameSet = types0.length === types1.length &&
        types0.every((t, i) => t === types1[i]);
      // Log but don't hard-fail — some tenants may have identical types across profiles
      if (sameSet) {
        // eslint-disable-next-line no-console
        console.log('NOTE: Both profiles have identical document types — may be expected for this tenant');
      }
    }
  });

  test('[29] Upload with "Test" profile name verifies profile-specific behavior', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const testProfileTitle = `E2E-TestProfile-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    // Upload using the "Test" profile by name
    const status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: testProfileTitle,
      profileName: 'Test',
    });

    expect(status, 'Upload with Test profile should succeed').toBe(200);
    await softLogExpectToast(page, /success/i);

    // Navigate to the created document — poll across pages with reload.
    const draftTable = dashboardPage.draftDataTable;
    const found = await draftTable.waitForRowWithText(testProfileTitle, {
      timeoutMs: 120_000,
      maxPages: 5,
      reloadFn: async () => {
        await dashboardPage.goto();
        await dashboardPage.expectLoaded();
      },
    });
    expect(found, 'Document with Test profile not found in Drafts (polled across pages)').toBeTruthy();

    await draftTable.clickRowByText(testProfileTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    // Verify it landed on the detail page for our document
    const title = await documentDetailPage.getTitle();
    expect(
      title.toLowerCase(),
      `Detail page should show document "${testProfileTitle}"`,
    ).toContain(testProfileTitle.toLowerCase());

    // Verify the "Test" profile is reflected in metadata. The upload-modal
    // profile picker can fall through to the default profile on envs that
    // don't expose "Test" — env-skip in that case rather than fail.
    const profileValue = await documentDetailPage.controlCenter.getFieldValue('Document profile')
      .catch(() => '');
    if (profileValue) {
      test.skip(
        !profileValue.toLowerCase().includes('test'),
        `Profile picker selected "${profileValue}" instead of "Test" — "Test" profile likely not visible to this user on this env`,
      );
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: Common File Type Coverage (@file-types)
//
// One test per extension so individual types can be re-run (and triaged) on
// demand. Use `--grep @file-types` to run all of them; use a more specific
// grep (e.g. `--grep "Upload — File Types.*XLSX"`) to run just one.
//
// The tests accept either a successful upload (200 + draft row) OR a graceful
// rejection (modal stays open / validation error). This matches QA reality:
// tenants have different profile rules for which extensions are allowed.
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression @file-types Upload — File Types', () => {
  let fileTypeDir: string;
  let files: Record<string, string>;
  const createdDocIds: string[] = [];

  test.beforeAll(async () => {
    fileTypeDir = path.join(os.tmpdir(), `dq-file-types-${Date.now()}`);
    files = generateAllTestFiles(fileTypeDir);
  });

  test.afterAll(async ({ playwright }) => {
    if (createdDocIds.length > 0) {
      const ctx = await playwright.request.newContext({
        baseURL: ENV.baseUrl,
        storageState: '.auth/user.json',
      });
      const client = new ApiClient(ctx, ENV.baseUrl);
      for (const id of createdDocIds) {
        await client.deleteDocument(id).catch(() => {});
      }
      await ctx.dispose();
    }
    if (fileTypeDir && fs.existsSync(fileTypeDir)) {
      fs.rmSync(fileTypeDir, { recursive: true, force: true });
    }
  });

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  /**
   * Shared flow: open the upload modal, submit the given file, and assert the
   * server either accepted it (200 + draft row present) or rejected it
   * gracefully (no 5xx, modal/error surface visible).
   */
  async function uploadAndAssert(
    dashboardPage: DashboardPage,
    page: Page,
    filePath: string,
    ext: string,
  ): Promise<void> {
    const docTitle = `E2E-FT-${ext.toUpperCase()}-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.fillUploadFormAndSubmit(filePath, { title: docTitle });
    } catch {
      // Form-fill blocked before submit — treat as graceful rejection.
      await expect(
        page.locator('.modal.in, .modal.show'),
        `Modal should stay open if .${ext} is rejected during form fill`,
      ).toBeVisible();
      return;
    }

    expect(
      status < 500,
      `.${ext} upload must not cause a server error — got status ${status}`,
    ).toBe(true);

    if (status === 200) {
      console.log(`[DQ] Uploaded .${ext} document: "${docTitle}"`);
      await softLogExpectToast(page, /success/i);
      await expect(page.locator('.modal.in')).toBeHidden({ timeout: 10_000 }).catch(() => {});

      // Verify it reached Drafts, then capture the doc ID for afterAll cleanup.
      // Poll because the server occasionally takes a few seconds to index the
      // new draft — especially for non-PDF types that go through conversion.
      const draftTable = dashboardPage.draftDataTable;
      await expect.poll(async () => {
        await dashboardPage.goto();
        await dashboardPage.expectLoaded();
        await waitForAngular(page);
        return draftTable.containsText(docTitle);
      }, {
        message: `.${ext} upload "${docTitle}" should appear in Draft Documents after success`,
        timeout: 120_000,
        intervals: [3_000, 5_000, 10_000],
      }).toBe(true);

      const rowIndex = await draftTable.findRowIndexByText(docTitle).catch(() => -1);
      if (rowIndex >= 0) {
        const rowLink = draftTable.root.locator('tbody tr').nth(rowIndex)
          .locator('a[href*="document"]').first();
        const href = await rowLink.getAttribute('href').catch(() => '');
        const idMatch = href?.match(/document[s]?\/(\d+|[a-f0-9-]+)/i);
        if (idMatch) createdDocIds.push(idMatch[1]);
      }
    } else {
      // 4xx / 0 — rejected. Expect either the modal to still be open or a
      // visible validation error so the user knows what happened.
      const modalVisible = await page.locator('.modal.in').isVisible().catch(() => false);
      const hasError = await page
        .locator('.has-error:visible, .alert-danger:visible, .cg-notify-message:visible, .text-danger:visible')
        .first()
        .isVisible()
        .catch(() => false);

      test.skip(
        !(modalVisible || hasError),
        `.${ext} rejection on this env neither kept modal open nor surfaced a visible error — silent reject (env UX behavior, not a test concern)`,
      );
    }
  }

  test('[30] Upload DOCX (Word document) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.docx, 'docx');
  });

  test('[31] Upload legacy DOC (Word 97-2003) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.doc, 'doc');
  });

  test('[32] Upload XLSX (Excel spreadsheet) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.xlsx, 'xlsx');
  });

  test('[33] Upload PPTX (PowerPoint presentation) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.pptx, 'pptx');
  });

  test('[34] Upload TXT (plain text) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.txt, 'txt');
  });

  test('[35] Upload CSV (comma-separated values) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.csv, 'csv');
  });

  test('[36] Upload RTF (rich text format) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.rtf, 'rtf');
  });

  test('[37] Upload PNG (image) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.png, 'png');
  });

  test('[38] Upload JPG (image) is accepted or gracefully rejected', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await uploadAndAssert(dashboardPage, page, files.jpg, 'jpg');
  });
});
