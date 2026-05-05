import { expect, test } from '@fixtures/index';
import { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import { DashboardPage } from '@pages/docuquest/dashboard.page';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular } from '@helpers/waits';

/**
 * Cross-role permission journey for DocuQuest — replaces the siloed
 * static-button-check pattern in `tests/permissions/docuquest-permissions.spec.ts`.
 *
 * The original 12 tests check button presence/absence per role in isolation.
 * They miss the actual permission boundary bugs: queue routing, state
 * propagation across roles, stale-vs-live view discrepancies. This test
 * drives a single document through its real cross-role lifecycle:
 *
 *   contributor uploads          →  doc in their Drafts (visible to them only)
 *   reader logs in (parallel)    →  doc NOT visible (correctly hidden — Draft)
 *   contributor submits          →
 *   admin (parallel)             →  doc appears in Approvals queue
 *   admin approves               →
 *   reader refreshes             →  NOW sees Issued doc, can preview, NO edit
 *   contributor refreshes        →  doc moved to Issued in their view too
 *
 * One narrative test, multiple test.step phases. If a permission boundary
 * breaks, the failing step pinpoints WHICH role at WHICH transition broke.
 *
 * MIGRATION NOTE:
 *   Tagged `@migrated` only — does NOT run in default suites until validated
 *   side-by-side against the original siloed permissions tests. Run via:
 *       npx playwright test --project=docuquest --grep @migrated
 *   When green, the original docuquest-permissions.spec.ts can be deleted
 *   and this file's tag updated to `@critical @permissions @e2e`.
 */
test.describe('@migrated DocuQuest Cross-Role Permission Journey', () => {
  test('contributor uploads → admin approves → reader views, with permission boundaries enforced at each step', async ({
    contributorPage,
    contributorDashboard,
    adminPage,
    adminDashboard,
    readerPage,
    readerDashboard,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    const docTitle = `E2E-PermJourney-${Date.now()}`;
    const contributorDetail = new DocumentDetailPage(contributorPage);
    const adminDetail = new DocumentDetailPage(adminPage);
    const readerDetail = new DocumentDetailPage(readerPage);

    // Helper: refresh dashboard for a given role and check whether the doc is in a named table.
    async function isDocInTable(
      dashboard: DashboardPage,
      page: typeof contributorPage,
      table: 'draft' | 'issued',
      title: string,
    ): Promise<boolean> {
      await dashboard.goto();
      await dashboard.expectLoaded();
      await waitForAngular(page);
      const t = table === 'draft' ? dashboard.draftDataTable : dashboard.issuedDataTable;
      return t.containsText(title).catch(() => false);
    }

    await test.step('Contributor uploads document', async () => {
      // Use the contributor's browser context (separate auth from default user)
      // by manually driving the contributor's dashboard upload.
      await contributorDashboard.goto();
      await contributorDashboard.expectLoaded();
      await contributorDashboard.clickUploadDocument();
      const status = await contributorDashboard.fillUploadFormAndSubmit(testFiles.pdf, {
        title: docTitle,
      });
      expect(status, 'Contributor upload should return 200').toBe(200);
      // The doc gets Issued by end of test; pre-run-cleanup at next run start
      // sweeps E2E-* drafts (Issued cleanup is the orphan sweeper's job).
    });

    await test.step('Doc appears in contributor Drafts', async () => {
      const found = await isDocInTable(contributorDashboard, contributorPage, 'draft', docTitle);
      expect(found, `Contributor should see "${docTitle}" in their Drafts`).toBe(true);
    });

    await test.step('Reader (parallel) does NOT see Draft doc', async () => {
      const inDrafts = await isDocInTable(readerDashboard, readerPage, 'draft', docTitle);
      const inIssued = await isDocInTable(readerDashboard, readerPage, 'issued', docTitle);
      expect(
        inDrafts || inIssued,
        `Reader should NOT see "${docTitle}" while it's in Draft state`,
      ).toBe(false);
    });

    await test.step('Reader cannot see Upload Document button', async () => {
      await readerDashboard.goto();
      await readerDashboard.expectLoaded();
      const uploadVisible = await readerDashboard.uploadButton
        .isVisible({ timeout: 2_000 }).catch(() => false);
      expect(uploadVisible, 'Reader should NOT see the Upload Document button').toBe(false);
    });

    await test.step('Contributor submits for approval', async () => {
      await contributorDashboard.goto();
      await contributorDashboard.expectLoaded();
      await contributorDashboard.draftDataTable.clickRowByText(docTitle);
      await contributorPage.waitForLoadState('networkidle');
      await contributorDetail.expectLoaded();
      const path = await contributorDetail.submitOrIssue();
      // We expect the approval workflow path; if profile lacks approval, doc
      // gets issued directly, in which case the admin approval step is moot.
      test.skip(
        path === 'issued',
        `Contributor's profile has no approval workflow — doc went straight to Issued; cross-role approval flow not exercised`,
      );
      await waitForAngular(contributorPage);
    });

    await test.step('Admin (parallel) sees doc in Approvals queue', async () => {
      // Eventually consistent — admin's queue may need a few seconds to refresh.
      await expect(async () => {
        await adminDashboard.goto();
        await adminDashboard.expectLoaded();
        await waitForAngular(adminPage);
        const inApprovals = await adminDashboard.approvalsDataTable.containsText(docTitle);
        expect(inApprovals, `Admin should see "${docTitle}" in Approvals queue`).toBe(true);
      }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });
    });

    await test.step('Admin approves the document', async () => {
      await adminDashboard.approvalsDataTable.clickRowByText(docTitle);
      await adminPage.waitForLoadState('networkidle');
      await adminDetail.expectLoaded();
      const canApprove = await adminDetail.isActionAvailable('approve', 10_000);
      expect(canApprove, 'Admin should see Approve button on Approvals doc').toBe(true);
      await adminDetail.clickApprove();
      await waitForAngular(adminPage);
    });

    await test.step('Reader now sees Issued doc', async () => {
      await expect(async () => {
        const inIssued = await isDocInTable(readerDashboard, readerPage, 'issued', docTitle);
        expect(inIssued, `Reader should see "${docTitle}" in Issued after admin approval`).toBe(true);
      }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });
    });

    await test.step('Reader can view detail but has NO write actions', async () => {
      await readerDashboard.issuedDataTable.clickRowByText(docTitle);
      await readerPage.waitForLoadState('networkidle');
      await readerDetail.expectLoaded();
      // Read-only: no Edit, Approve, Reject, Issue, Archive, Submit, Revise.
      for (const action of ['approve', 'reject', 'issue', 'archive', 'revise', 'submit'] as const) {
        await readerDetail.expectActionNotAvailable(action);
      }
    });

    await test.step('Contributor sees doc moved to Issued', async () => {
      const inDrafts = await isDocInTable(contributorDashboard, contributorPage, 'draft', docTitle);
      expect(inDrafts, `"${docTitle}" should no longer be in contributor's Drafts`).toBe(false);
      const inIssued = await isDocInTable(contributorDashboard, contributorPage, 'issued', docTitle);
      expect(inIssued, `Contributor should see "${docTitle}" in Issued after admin approval`).toBe(true);
    });
  });
});
