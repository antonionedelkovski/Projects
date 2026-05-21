import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular } from '@helpers/waits';

/**
 * Replaces "Upload — Draft Verification" (7-test serial chain at the top of
 * dq-upload.spec.ts).
 *
 * The original suite uploaded one document, then ran 6 read-only assertions
 * (table presence, search, row metadata, second upload, column structure,
 * dashboard intact) chained via shared `let uploadedDocTitle` / `let
 * secondDocTitle` vars and a top-of-file `createdDocIds[]` + `afterAll`
 * cleanup. Run any test mid-chain in isolation and it failed because the
 * upload step never executed.
 *
 * Now: one self-contained test with phases, factory-managed cleanup, no
 * cross-test state. Failure points to the exact step in the HTML report.
 *
 * MIGRATION NOTE:
 *   Tagged `@migrated` only -- does NOT run in default `@critical
 *   @regression` runs while the original Section 1 is still in
 *   dq-upload.spec.ts. Validate side-by-side:
 *       npx playwright test --project=docuquest --grep @migrated
 *   When green, delete dq-upload.spec.ts lines 14-248 (Section 1 + its
 *   describe block + the createdDocIds/afterAll plumbing) and re-tag this
 *   file `@critical @regression`.
 */
test.describe('@migrated Upload — Draft Verification', () => {
  test('[01] upload, verify in Drafts, search, second upload, dashboard remains intact', async ({
    dashboardPage,
    documentFactory,
    testFiles,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const firstTitle = `E2E-UploadDraft-${Date.now()}`;
    const secondTitle = `E2E-UploadDraft-Second-${Date.now()}`;
    const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    await test.step('Upload first document', async () => {
      const created = await documentFactory.draft({
        filePath: testFiles.pdf,
        title: firstTitle,
        // No profileName — default profile (index 0); avoids the Approvers
        // picker required by approval-workflow profiles.
      });
      expect(created.title).toBe(firstTitle);
    });

    await test.step('First doc appears in Draft Documents table', async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.draftDataTable.expectRowWithText(
        firstTitle,
        `Draft Documents table should contain "${firstTitle}"`,
      );
    });

    await test.step('First doc is findable via search', async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.search(firstTitle);

      const dropdown = page.locator('.ui-select-choices-row');
      await expect(
        dropdown.filter({ hasText: new RegExp(escapeRegex(firstTitle)) }).first(),
        `Search dropdown should include "${firstTitle}"`,
      ).toBeVisible({ timeout: 15_000 });
      await page.keyboard.press('Escape');
    });

    await test.step('First doc row has populated columns and the title', async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await waitForAngular(page);

      const draft = dashboardPage.draftDataTable;
      const rowIndex = await draft.findRowIndexByText(firstTitle);
      expect(rowIndex, `Should find row containing "${firstTitle}"`).toBeGreaterThanOrEqual(0);

      const rowRecord = await draft.getRowAsRecord(rowIndex);
      const headers = Object.keys(rowRecord);
      const values = Object.values(rowRecord);

      expect(headers.length, 'Draft row should have at least 2 columns').toBeGreaterThanOrEqual(2);
      expect(
        values.filter((v) => v.length > 0).length,
        'Draft row should have at least 2 populated columns',
      ).toBeGreaterThanOrEqual(2);
      expect(values.join(' '), 'Row data should contain the uploaded title').toContain(firstTitle);
    });

    await test.step('Upload second document; both visible in Drafts', async () => {
      await documentFactory.draft({
        filePath: testFiles.pdf,
        title: secondTitle,
      });

      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await waitForAngular(page);

      const draft = dashboardPage.draftDataTable;
      expect(
        await draft.containsText(firstTitle),
        `First doc "${firstTitle}" should still be in Drafts`,
      ).toBe(true);
      expect(
        await draft.containsText(secondTitle),
        `Second doc "${secondTitle}" should be in Drafts`,
      ).toBe(true);
    });

    await test.step('Drafts table column structure remains correct', async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();

      const headers = await dashboardPage.draftDataTable.getColumnHeaders();
      expect(headers.length, 'Drafts should have at least 2 column headers').toBeGreaterThanOrEqual(2);

      const headerText = headers.join(' ').toLowerCase();
      const recognised = ['name', 'type', 'date'].filter((c) => headerText.includes(c));
      expect(
        recognised.length,
        `Drafts headers should contain recognizable columns (found: ${headers.join(', ')})`,
      ).toBeGreaterThanOrEqual(1);
    });

    await test.step('Dashboard fully functional after multiple uploads', async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();

      await expect(dashboardPage.approvalsTable).toBeVisible({ timeout: 10_000 });
      await expect(dashboardPage.draftDocumentsTable).toBeVisible({ timeout: 10_000 });
      await expect(dashboardPage.issuedDocumentsTable).toBeVisible({ timeout: 10_000 });
      await expect(dashboardPage.uploadButton).toBeVisible();
      await expect(dashboardPage.quickApprovalButton).toBeVisible();
      await expect(dashboardPage.quickRejectionButton).toBeVisible();

      await dashboardPage.search('policy');
      const dropdownCount = await page.locator('.ui-select-choices-row').count();
      expect(dropdownCount, 'Search should return results for common term').toBeGreaterThan(0);
      await page.keyboard.press('Escape');

      // Server error banner — narrow selector, NOT bare body-text "500" (pagination matches that).
      const errorBanner = page.locator(
        '.error-page, .server-error, h1:has-text("500"), h1:has-text("Server Error"), h2:has-text("Server Error")',
      );
      expect(await errorBanner.count(), 'Dashboard should not show a server-error page').toBe(0);
    });
  });
});
