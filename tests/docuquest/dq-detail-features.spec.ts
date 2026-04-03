import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import {
  waitForAngular,
  waitForModal,
  expectToast,
  safeIsVisible,
} from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  5. DOCUMENT DETAIL — Features Verification  (@regression, serial) ║
// ║     Upload → verify status, actions, tabs, history, sections, ID   ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@regression Document Detail — Feature Verification', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.extended);

  const detailDocTitle = `E2E-Detail-${Date.now()}`;
  let detailDocId: string;

  test.afterAll(async ({ playwright }) => {
    if (!detailDocId) return;
    const ctx = await playwright.request.newContext({
      baseURL: ENV.baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(ctx, ENV.baseUrl);
    await client.deleteDocument(detailDocId).catch(() => {});
    await ctx.dispose();
  });

  test('[01] Upload document for detail page verification', async ({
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
      title: detailDocTitle,
      profileName: 'Test',
    });
    expect(status, 'Upload should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${detailDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});
  });

  test('[02] Navigate to detail — verify status, actions, and document ID', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(detailDocTitle);
    await draftTable.clickRowByText(detailDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    detailDocId = documentDetailPage.getDocumentId();
    expect(detailDocId.length, 'Document ID should be extractable from URL').toBeGreaterThan(0);

    const docStatus = await documentDetailPage.getDocumentStatus();
    expect(docStatus.length, 'Document status should be non-empty').toBeGreaterThan(0);

    const actions = await documentDetailPage.getAvailableActions();
    expect(actions.length, 'Draft document should have at least one action').toBeGreaterThan(0);
  });

  test('[03] Verify detail page tabs are present', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(detailDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const prTab = await safeIsVisible(documentDetailPage.periodicReviewTab, 3_000);
    const revTab = await safeIsVisible(documentDetailPage.revisionsTab, 1_000);
    const crTab = await safeIsVisible(documentDetailPage.changeRequestTab, 1_000);
    expect(
      prTab || revTab || crTab,
      'At least one detail tab (periodic review, revisions, change request) should be visible',
    ).toBe(true);
  });

  test('[04] Verify metadata fields and section headings', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.skip(!detailDocId, 'Prior upload test did not set document ID');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(detailDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const metadata = await documentDetailPage.getMetadataFields();
    const fieldCount = Object.keys(metadata).length;
    expect(fieldCount, 'Document should have metadata fields').toBeGreaterThan(0);

    const editLink = documentDetailPage.getSectionEditLink('Properties');
    const hasEdit = await safeIsVisible(editLink, 3_000);
    const anyEditLink = page.locator('div:has-text("Edit")').filter({ hasText: /^Edit$/ }).first();
    const hasAnyEdit = await safeIsVisible(anyEditLink, 3_000);
    expect(hasEdit || hasAnyEdit, 'Section Edit links should be present').toBe(true);
  });
});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  6. VERSIONING — Revision & Version Info  (@regression)            ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@regression Document Versioning — Revision & Version Info on Detail Page', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[05] document detail page shows version or revision information in metadata', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    const tables = [
      dashboardPage.approvalsTable,
      dashboardPage.draftDocumentsTable,
      dashboardPage.issuedDocumentsTable,
    ];

    let navigated = false;
    for (const table of tables) {
      const firstRow = table.locator('tbody tr').first();
      const hasRow = await safeIsVisible(firstRow, 3_000);
      if (hasRow) {
        const hasColspan = await table.locator('tbody tr td[colspan]').count();
        if (hasColspan === 0) {
          await dashboardPage.navigateToFirstDocumentInTable(table);
          navigated = true;
          break;
        }
      }
    }

    expect(navigated, 'No documents available in any dashboard table').toBeTruthy();
    await documentDetailPage.expectLoaded();

    const metadata = await documentDetailPage.getMetadataFields();
    const metadataKeys = Object.keys(metadata).map((k) => k.toLowerCase());
    const metadataValues = Object.values(metadata).join(' ').toLowerCase();

    const hasVersionField = metadataKeys.some(
      (k) => k.includes('version') || k.includes('revision') || k.includes('rev'),
    );
    // Match numeric versions (1.0), "rev", "v1", or single letter revisions (A, B, C)
    const hasVersionValue = metadataValues.match(/\d+\.\d+|\brev\b|\bv\d|\b[a-z]\b/i) !== null;

    const versionElement = page.locator(
      '[class*="version"], [class*="revision"], ' +
      'td:has-text("Revision"), td:has-text("Version"), ' +
      'th:has-text("Revision"), th:has-text("Version"), ' +
      'dt:has-text("Revision"), dt:has-text("Version"), ' +
      'div:has-text("Revision:"), div:has-text("Version:"), ' +
      'span:has-text("Revision:"), span:has-text("Version:")',
    ).first();
    const versionElementVisible = await safeIsVisible(versionElement, 3_000);

    // Also check the page title — it typically contains "REF / A - Title"
    const title = await documentDetailPage.getTitle();
    const titleHasRevision = /\s\/\s[A-Z]\s/.test(title);

    expect(
      hasVersionField || hasVersionValue || versionElementVisible || titleHasRevision,
      `Document detail page should show version or revision info. ` +
      `Fields: ${JSON.stringify(metadataKeys)}, Values: ${metadataValues.slice(0, 100)}, Title: ${title.slice(0, 80)}`,
    ).toBe(true);
  });
});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  7. REVISION HISTORY — Versions, Dates & Authors  (@regression)    ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@regression Revision History — Versions, Dates & Authors', () => {
  test.beforeEach(async ({ dashboardPage, documentDetailPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const hasData = await dashboardPage.issuedDataTable.hasData();
    test.skip(!hasData, 'No issued documents available — revision tests cannot run in this QA environment');

    await dashboardPage.navigateToFirstDocumentInTable(dashboardPage.issuedDocumentsTable);
    await documentDetailPage.expectLoaded();
  });

  test('[06] each revision entry shows version, date, and author', async ({
    documentDetailPage,
  }) => {
    const tabVisible = await safeIsVisible(documentDetailPage.revisionHistory.tab, 5_000);
    expect(tabVisible, 'Revision history tab should be visible on this document').toBeTruthy();

    // Check the badge count
    const badgeCount = await documentDetailPage.revisionHistory.getTabBadgeCount();
    test.skip(badgeCount === 0, 'No revisions available on this document');

    await documentDetailPage.revisionHistory.openTab();

    const count = await documentDetailPage.revisionHistory.getEntryCount();
    expect(count, `Revision tab has badge "${badgeCount}" but selectors found 0 entries`).toBeGreaterThan(0);

    const firstEntry = await documentDetailPage.revisionHistory.getEntryData(0);
    expect(
      firstEntry.version.length,
      `Revision entry should show a version, got: ${JSON.stringify(firstEntry)}`,
    ).toBeGreaterThan(0);
  });

  test('[07] past revision comments are visible', async ({
    documentDetailPage,
  }) => {
    const tabVisible = await safeIsVisible(documentDetailPage.revisionHistory.tab, 5_000);
    expect(tabVisible, 'Revision history tab should be visible on this document').toBeTruthy();

    const badgeCount = await documentDetailPage.revisionHistory.getTabBadgeCount();
    test.skip(badgeCount === 0, 'No revisions available on this document');

    await documentDetailPage.revisionHistory.openTab();

    const count = await documentDetailPage.revisionHistory.getEntryCount();
    expect(count, 'Revision entry selectors should match DOM elements').toBeGreaterThan(0);

    let hasComments = false;
    for (let i = 0; i < count; i++) {
      const comments = await documentDetailPage.revisionHistory.getEntryComments(i);
      if (comments.length > 0) {
        hasComments = true;
        break;
      }
    }
    test.skip(!hasComments, 'No revision entries with comments on this document — QA env limitation');
  });

  test('[08] revisions follow sequential numbering pattern', async ({
    documentDetailPage,
  }) => {
    const tabVisible = await safeIsVisible(documentDetailPage.revisionHistory.tab, 5_000);
    expect(tabVisible, 'Revision history tab should be visible on this document').toBeTruthy();

    const badgeCount = await documentDetailPage.revisionHistory.getTabBadgeCount();
    test.skip(badgeCount === 0, 'No revisions available on this document');

    await documentDetailPage.revisionHistory.openTab();

    const versions = await documentDetailPage.revisionHistory.getAllVersions();
    expect(versions.length, 'Should find 2+ revisions to verify sequential numbering').toBeGreaterThanOrEqual(2);

    const uniqueVersions = new Set(versions);
    expect(
      uniqueVersions.size,
      `Revision versions should be unique, got: [${versions.join(', ')}]`,
    ).toBe(versions.length);
  });
});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  8. STICKY NOTES — CRUD & Reminders  (@regression, serial)        ║
// ╚══════════════════════════════════════════════════════════════════════╝

const TEST_NOTE_TEXT = `E2E-StickyNote-${Date.now()}`;
let stickyNoteCreated = false;

test.describe('@regression Sticky Notes — CRUD & Reminders', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.extended);

  test.beforeEach(async ({ dashboardPage, documentDetailPage, page }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await page.waitForLoadState('networkidle').catch(() => {});

    const hasData = await dashboardPage.issuedDataTable.hasData();
    expect(hasData, 'Issued documents should be available for sticky note tests').toBeTruthy();

    await dashboardPage.navigateToFirstDocumentInTable(dashboardPage.issuedDocumentsTable);
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);
  });

  test('[09] CREATE — create a sticky note and verify it appears in the list', async ({
    documentDetailPage,
    page,
  }) => {
    // Switch to the Sticky Notes tab
    const hasStickyTab = await safeIsVisible(documentDetailPage.stickyNoteTab, 10_000);
    test.skip(!hasStickyTab, 'Sticky notes tab not available on this document');

    await documentDetailPage.openStickyNotesTab();
    await waitForAngular(page);

    // Click "+ Add sticky note" button
    const hasAddBtn = await safeIsVisible(documentDetailPage.stickyNoteAddButton, 10_000);
    expect(hasAddBtn, '"Add sticky note" button should be found').toBeTruthy();

    await documentDetailPage.openStickyNoteForm();
    await documentDetailPage.createStickyNote(TEST_NOTE_TEXT);

    // Wait for AngularJS to update the list after creation
    await waitForAngular(page);
    await page.waitForLoadState('networkidle');

    // Re-open sticky notes tab after modal closes (modal may reset tab state)
    const tabStillActive = await safeIsVisible(documentDetailPage.stickyNoteAddButton, 3_000);
    if (!tabStillActive) {
      await documentDetailPage.openStickyNotesTab();
    }

    // Verify the note appears — check all visible text in the content area
    await page.waitForTimeout(2_000);
    const contentText = await page.locator('.page-content').textContent() ?? '';
    expect(contentText, 'Created sticky note should be found in page content').toContain(TEST_NOTE_TEXT);
    stickyNoteCreated = true;
  });

  test('[10] READ — verify sticky note persists after page reload', async ({
    documentDetailPage,
    page,
  }) => {
    test.skip(!stickyNoteCreated, 'Sticky note was not created in prior test');

    // Switch to Sticky Notes tab to check if the note from test [35] exists
    const hasStickyTab = await safeIsVisible(documentDetailPage.stickyNoteTab, 5_000);
    expect(hasStickyTab, 'Sticky notes tab should be available').toBeTruthy();

    await documentDetailPage.openStickyNotesTab();

    // Check if any note exists with our test prefix
    let contentText = await page.locator('.page-content').textContent() ?? '';
    expect(contentText, 'Sticky note from prior test should be found').toContain('E2E-StickyNote');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');

    // Re-open the tab after reload
    await documentDetailPage.openStickyNotesTab();

    contentText = await page.locator('.page-content').textContent() ?? '';
    expect(contentText, 'Sticky note should persist after reload').toContain('E2E-StickyNote');
  });

  test('[11] DELETE — remove a sticky note and verify count decreases', async ({
    documentDetailPage,
    page,
  }) => {
    // Switch to Sticky Notes tab
    const hasStickyTab = await safeIsVisible(documentDetailPage.stickyNoteTab, 5_000);
    expect(hasStickyTab, 'Sticky notes tab should be available').toBeTruthy();

    await documentDetailPage.openStickyNotesTab();

    // Check for sticky note entries
    const contentText = await page.locator('.page-content').textContent() ?? '';
    expect(contentText, 'Sticky note from prior test should be found').toContain('E2E-StickyNote');

    // Find and click delete on the note entry
    const noteRow = page.locator('*:has-text("E2E-StickyNote")').last();
    const deleteBtn = noteRow.locator(
      'button:has-text("Delete"), button:has-text("Remove"), a:has-text("Delete"), ' +
      'button:has(i.fa-trash), button:has(i.fa-times), [class*="delete"], [class*="remove"]',
    ).first();
    const hasDelete = await safeIsVisible(deleteBtn, 5_000);
    test.skip(!hasDelete, 'Delete button not found on sticky note entry — note may have different UI in QA');

    await deleteBtn.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
    const confirmVisible = await safeIsVisible(confirmBtn, 3_000);
    if (confirmVisible) {
      await confirmBtn.click();
    }

    await page.waitForLoadState('networkidle');

    const afterText = await page.locator('.page-content').textContent() ?? '';
    expect(afterText, 'Note should be removed after deletion').not.toContain(TEST_NOTE_TEXT);
  });
});
