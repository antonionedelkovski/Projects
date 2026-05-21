import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular } from '@helpers/waits';

/**
 * Basic DocuQuest lifecycle: a SINGLE document tracked through its real
 * everyday flow — Upload → Draft → Issue → Issued.
 *
 *     Upload via wizard → lands in Draft Documents
 *     Open detail → click Issue (no approval, default profile)
 *     Verify it leaves Drafts and lands in Issued
 *
 * Phases are visible as `test.step()` blocks so a failure points at the
 * exact phase in the HTML report. The test runs in isolation -- no shared
 * state, no `afterAll` cleanup boilerplate (the documentFactory fixture
 * handles deletion).
 *
 * Replaces the 10-test serial chain in `dq-lifecycle.spec.ts` (Steps 1-10).
 *
 * MIGRATION NOTE:
 *   Tagged `@migrated` only -- does NOT run in the default `@critical
 *   @regression` suite while the original block is still in place.
 *   Validate side-by-side:
 *       npx playwright test --project=docuquest --grep @migrated
 *   When green, delete the original "Full Document Lifecycle -- Upload to
 *   Archive" describe block in dq-lifecycle.spec.ts and retag this file.
 *
 * Why no approval flow:
 *   The original suite tested approval (Submit → Approve → Issue), but the
 *   *basic* lifecycle is just upload-and-issue. Approval is a separate
 *   concern with its own dedicated tests in dq-workflow.spec.ts. Using
 *   the default profile (which has no approval workflow configured)
 *   exercises the simpler, common path.
 */
test.describe('@migrated Basic Document Lifecycle', () => {
  test('[01] upload → draft → issue → issued', async ({
    dashboardPage,
    documentDetailPage,
    documentFactory,
    testFiles,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    const docTitle = `E2E-Lifecycle-${Date.now()}`;

    await test.step('Upload document into Draft', async () => {
      const created = await documentFactory.draft({
        filePath: testFiles.pdf,
        title: docTitle,
        // No profileName — use default profile (index 0); no approval required.
      });
      expect(created.title).toBe(docTitle);
    });

    await test.step('Document appears in Draft Documents table', async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const draft = dashboardPage.draftDataTable;
      await draft.expectRowWithText(docTitle);

      const rowIndex = await draft.findRowIndexByText(docTitle);
      const populated = (await draft.getRowData(rowIndex)).filter((c) => c.length > 0);
      expect(populated.length, 'Draft row should have multiple populated cells').toBeGreaterThan(1);
    });

    await test.step('Open detail page and verify Draft state', async () => {
      await dashboardPage.draftDataTable.clickRowByText(docTitle);
      await page.waitForLoadState('networkidle');
      await documentDetailPage.expectLoaded();
      await waitForAngular(page);

      expect(await documentDetailPage.getTitle()).toContain(docTitle);
      expect(Object.keys(await documentDetailPage.getMetadataFields()).length).toBeGreaterThan(0);
    });

    await test.step('Issue the document', async () => {
      // submitOrIssue returns 'issued' when the profile has no approval workflow.
      // For the default profile we expect direct-issue.
      const path = await documentDetailPage.submitOrIssue();
      expect(path, 'Default profile should issue directly (no approval)').toBe('issued');
      await waitForAngular(page);

      await expect(page.locator('body')).not.toContainText('Internal Server Error');
      await expect(page.locator('body')).not.toContainText('500 Internal');
    });

    await test.step('Document leaves Draft and lands in Issued', async () => {
      await expect(async () => {
        await dashboardPage.goto();
        await dashboardPage.expectLoaded();
        await waitForAngular(page);
        const stillInDrafts = await dashboardPage.draftDataTable.containsText(docTitle);
        expect(stillInDrafts, `"${docTitle}" should no longer be in Drafts`).toBe(false);
      }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });

      const issued = dashboardPage.issuedDataTable;
      await issued.expectRowWithText(docTitle);
      const rowIndex = await issued.findRowIndexByText(docTitle);
      const populated = (await issued.getRowData(rowIndex)).filter((c) => c.length > 0);
      expect(populated.length, 'Issued row should have multiple populated cells').toBeGreaterThan(1);
    });

    await test.step('Dashboard remains structurally intact', async () => {
      await expect(dashboardPage.heading).toHaveText(/Dashboard/i);
      await expect(dashboardPage.draftDocumentsTable).toBeVisible({ timeout: 10_000 });
      await expect(dashboardPage.issuedDocumentsTable).toBeVisible({ timeout: 10_000 });
      await expect(dashboardPage.uploadButton).toBeEnabled();
    });
  });
});
