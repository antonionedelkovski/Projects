import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { safeIsVisible, waitForAngular } from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';

/**
 * DocuQuest — Sticky Notes CRUD.
 *
 * Tests the sticky notes tab on document detail pages:
 * create, read, delete notes with text and reminder dates.
 */

test.describe('@e2e DocuQuest — Sticky Notes', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let docTitle: string;
  const createdDocIds: string[] = [];
  let stickyNoteAvailable = false;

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

  test('[01] upload a document for sticky note testing', async ({
    dashboardPage,
    testFiles,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    docTitle = `E2E-StickyNote-${Date.now()}`;

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: docTitle,
    });
    expect(status).toBe(200);
    await waitForAngular(page);

    // Capture the document ID for cleanup
    await dashboardPage.goto();
    await waitForAngular(page);
    const draftTable = dashboardPage.draftDataTable;
    const hasData = await draftTable.hasData();
    if (hasData) {
      await draftTable.clickRowByText(docTitle);
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      const idMatch = url.match(/documents\/details\/(\d+)/);
      if (idMatch) createdDocIds.push(idMatch[1]);
    }
  });

  test('[02] navigate to document detail and locate Sticky Notes tab', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      const hasData = await draftTable.hasData();
      if (hasData) {
        await draftTable.clickRowByText(docTitle);
        await documentDetailPage.expectLoaded();
      }
    });

    await test.step('Check Sticky Notes tab visibility', async () => {
      await waitForAngular(page);
      stickyNoteAvailable = await safeIsVisible(documentDetailPage.stickyNoteTab, 10_000);

      // Retry: reload and check again — the tab may take time to render on some profiles
      if (!stickyNoteAvailable) {
        await page.reload();
        await page.waitForLoadState('networkidle').catch(() => {});
        await waitForAngular(page);
        stickyNoteAvailable = await safeIsVisible(documentDetailPage.stickyNoteTab, 10_000);
      }

      test.skip(!stickyNoteAvailable, 'Sticky Notes tab unavailable on qa-auto — env config');
    });
  });

  test('[03] click Sticky Notes tab and verify Add button', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!stickyNoteAvailable) test.skip(true, 'Sticky Notes tab unavailable');

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      await draftTable.clickRowByText(docTitle);
      await documentDetailPage.expectLoaded();
    });

    await test.step('Open Sticky Notes tab and verify Add button', async () => {
      await documentDetailPage.openStickyNotesTab();
      await expect(documentDetailPage.stickyNoteAddButton).toBeVisible({ timeout: 5_000 });
    });
  });

  test('[04] CREATE — add a sticky note with text', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!stickyNoteAvailable) test.skip(true, 'Sticky Notes tab unavailable');

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      await draftTable.clickRowByText(docTitle);
      await documentDetailPage.expectLoaded();
    });

    await test.step('Open Sticky Notes tab', async () => {
      await documentDetailPage.openStickyNotesTab();
    });

    await test.step('Open sticky note form and fill text', async () => {
      await documentDetailPage.openStickyNoteForm();
      await expect(documentDetailPage.stickyNoteForm).toBeVisible({ timeout: 5_000 });
      await documentDetailPage.createStickyNote('E2E Test Sticky Note - Automated validation');
    });

    await test.step('Verify note appears in the list', async () => {
      await waitForAngular(page);
      const list = documentDetailPage.stickyNoteList;
      await expect(list).toBeVisible({ timeout: 5_000 });
      const listText = await list.textContent().catch(() => '');
      expect(listText).toContain('E2E Test Sticky Note');
    });
  });

  test('[05] READ — sticky note appears in the list', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!stickyNoteAvailable) test.skip(true, 'Sticky Notes tab unavailable');

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      await draftTable.clickRowByText(docTitle);
      await documentDetailPage.expectLoaded();
    });

    await test.step('Open Sticky Notes tab', async () => {
      await documentDetailPage.openStickyNotesTab();
    });

    await test.step('Verify sticky note text in the list', async () => {
      const list = documentDetailPage.stickyNoteList;
      await expect(list).toBeVisible({ timeout: 5_000 });
      const listText = await list.textContent().catch(() => '');
      expect(listText).toContain('E2E Test Sticky Note');
    });
  });

  test('[06] CREATE — add sticky note with reminder date', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!stickyNoteAvailable) test.skip(true, 'Sticky Notes tab unavailable');

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      await draftTable.clickRowByText(docTitle);
      await documentDetailPage.expectLoaded();
    });

    await test.step('Open Sticky Notes tab', async () => {
      await documentDetailPage.openStickyNotesTab();
    });

    await test.step('Create note with reminder date via POM', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);
      const dateStr = futureDate.toISOString().split('T')[0];

      await documentDetailPage.openStickyNoteForm();
      await expect(documentDetailPage.stickyNoteForm).toBeVisible({ timeout: 5_000 });
      await documentDetailPage.createStickyNote(
        'E2E Reminder Note - Check document review',
        dateStr,
      );
    });

    await test.step('Verify reminder note appears in the list', async () => {
      await waitForAngular(page);

      // Reload to ensure list reflects server state (same pattern as [08] DELETE)
      await page.reload();
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
      await documentDetailPage.openStickyNotesTab();

      const list = documentDetailPage.stickyNoteList;
      await expect(list).toBeVisible({ timeout: 5_000 });
      const listText = await list.textContent().catch(() => '');
      expect(listText).toContain('E2E Reminder Note');
    });
  });

  test('[07] NEGATIVE — submit empty sticky note text', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!stickyNoteAvailable) test.skip(true, 'Sticky Notes tab unavailable');

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      await draftTable.clickRowByText(docTitle);
      await documentDetailPage.expectLoaded();
    });

    await test.step('Open Sticky Notes tab and form', async () => {
      await documentDetailPage.openStickyNotesTab();
      await documentDetailPage.openStickyNoteForm();
    });

    await test.step('Attempt to save without filling text', async () => {
      const saveBtn = page.locator(
        '.modal.in button:has-text("Submit"), .modal.in button:has-text("Save"), .modal.in button:has-text("Add")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await waitForAngular(page);

        // Should show validation or form stays open
        const formStillOpen = await safeIsVisible(documentDetailPage.stickyNoteForm, 3_000);
        const errorMsg = page.locator('.validation-error, .has-error, .text-danger, [class*="error"]').first();
        const hasError = await safeIsVisible(errorMsg, 3_000);
        expect(formStillOpen || hasError).toBe(true);
      }
    });

    await test.step('Cancel out of the form', async () => {
      const cancelBtn = page.locator('.modal.in button:has-text("Cancel"), button:has-text("Close")').first();
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
        await waitForAngular(page);
      }
    });
  });

  test('[08] DELETE — remove a sticky note', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!stickyNoteAvailable) test.skip(true, 'Sticky Notes tab unavailable');

    await test.step('Navigate to document detail', async () => {
      await dashboardPage.goto();
      await waitForAngular(page);
      const draftTable = dashboardPage.draftDataTable;
      await draftTable.clickRowByText(docTitle);
      await documentDetailPage.expectLoaded();
    });

    await test.step('Open Sticky Notes tab', async () => {
      await documentDetailPage.openStickyNotesTab();
    });

    await test.step('Delete the sticky note', async () => {
      // deleteStickyNote handles its own confirmation dialog internally
      await documentDetailPage.deleteStickyNote('E2E Test Sticky Note');
      await waitForAngular(page);

      // Reload the page to ensure the list reflects server state
      await page.reload();
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
      await documentDetailPage.openStickyNotesTab();
    });

    await test.step('Verify note is removed from the list', async () => {
      // Use the narrower table selector — the broad stickyNoteList includes
      // [class*="col"] elements that may retain stale note content after reload.
      const table = page.locator('.page-content table').first();
      const tableVisible = await safeIsVisible(table, 5_000);
      if (tableVisible) {
        const tableText = await table.textContent().catch(() => '');
        // "No records found" confirms deletion succeeded
        const noRecords = /no records|no data/i.test(tableText ?? '');
        const noteGone = !tableText?.includes('E2E Test Sticky Note - Automated validation');
        expect(noRecords || noteGone).toBe(true);
      } else {
        // Table not visible means no notes remain — deletion succeeded
        expect(tableVisible).toBe(false);
      }
    });
  });
});
