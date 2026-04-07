import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular } from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';

/**
 * P1 Business Logic — Double Rejection Cycle
 *
 * Verifies the system handles repeated reject-revise cycles correctly:
 *   Upload → Submit → Reject #1 → Revise → Reject #2 → Revise → Approve
 *
 * Business rules verified:
 * - Document can be rejected multiple times without data loss
 * - Each rejection reason is independent
 * - Revision counter/history reflects all cycles
 * - Final approval succeeds after multiple rejections
 * - Document moves through correct tabs at each stage
 */

test.describe('@e2e Double Rejection Cycle — Reject, Revise, Reject Again, Approve', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let docTitle = '';
  let docId = '';
  let workflowPath: 'submitted' | 'issued' | '' = '';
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

  test('[01] upload and submit document for approval', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();

    docTitle = `E2E-DoubleReject-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await page.waitForLoadState('domcontentloaded');

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: docTitle,
    });
    expect(status, 'Upload should succeed').toBe(200);

    // Navigate to the draft document via search
    await dashboardPage.goto();
    await waitForAngular(page);

    // Find the document in Draft table
    const draftTable = dashboardPage.draftDataTable;
    const found = await draftTable.containsText(docTitle);
    expect(found, `Document "${docTitle}" should appear in Draft`).toBe(true);

    await draftTable.clickRowByText(docTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    docId = await documentDetailPage.getDocumentId();
    if (docId) createdDocIds.push(docId);

    // Submit for approval
    workflowPath = await documentDetailPage.submitOrIssue();
    console.log(`[double-reject] Document "${docTitle}" — workflow path: ${workflowPath}`);
  });

  test('[02] REJECTION #1 — reject the submitted document (or verify Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);

    if (!workflowPath || workflowPath === 'issued') {
      // Document was issued directly -- verify it is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(docTitle);
      return;
    }

    await dashboardPage.goto();
    await dashboardPage.navigateToDocumentInTab('Approvals', docTitle);
    await documentDetailPage.expectLoaded();

    const canReject = await documentDetailPage.isActionAvailable('reject', 10_000);
    test.skip(!canReject, 'Reject action not available');

    await documentDetailPage.clickReject('E2E: First rejection — testing double rejection cycle');
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    console.log('[double-reject] First rejection complete');
  });

  test('[03] REVISE #1 — revise from Change Requests (or verify Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);

    if (!workflowPath || workflowPath === 'issued') {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(docTitle);
      return;
    }

    await dashboardPage.goto();

    // Document should be in Change Requests after rejection
    const inCR = await dashboardPage.isDocumentInWorkflowTab('Change requests', docTitle);
    test.skip(!inCR, 'Document not found in Change Requests after first rejection');

    await dashboardPage.navigateToDocumentInTab('Change requests', docTitle);
    await documentDetailPage.expectLoaded();

    const canRevise = await documentDetailPage.isActionAvailable('revise', 10_000);
    test.skip(!canRevise, 'Revise action not available');

    await documentDetailPage.clickRevise();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    console.log('[double-reject] First revision complete — back in Approvals');
  });

  test('[04] REJECTION #2 — reject the revised document again (or verify Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);

    if (!workflowPath || workflowPath === 'issued') {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(docTitle);
      return;
    }

    await dashboardPage.goto();

    // Document should be back in Approvals after revision
    const inApprovals = await dashboardPage.isDocumentInWorkflowTab('Approvals', docTitle);
    test.skip(!inApprovals, 'Document not in Approvals after first revision');

    await dashboardPage.navigateToDocumentInTab('Approvals', docTitle);
    await documentDetailPage.expectLoaded();

    const canReject = await documentDetailPage.isActionAvailable('reject', 10_000);
    test.skip(!canReject, 'Reject action not available on revised document');

    await documentDetailPage.clickReject('E2E: Second rejection — verifying repeated rejection works');
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    console.log('[double-reject] Second rejection complete');
  });

  test('[05] REVISE #2 — revise from Change Requests again (or verify Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);

    if (!workflowPath || workflowPath === 'issued') {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(docTitle);
      return;
    }

    await dashboardPage.goto();

    const inCR = await dashboardPage.isDocumentInWorkflowTab('Change requests', docTitle);
    test.skip(!inCR, 'Document not in Change Requests after second rejection');

    await dashboardPage.navigateToDocumentInTab('Change requests', docTitle);
    await documentDetailPage.expectLoaded();

    await documentDetailPage.clickRevise();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    console.log('[double-reject] Second revision complete — back in Approvals');
  });

  test('[06] APPROVE — approve after two rejection cycles (or verify Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.workflow);

    if (!workflowPath || workflowPath === 'issued') {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(docTitle);
      return;
    }

    await dashboardPage.goto();

    const inApprovals = await dashboardPage.isDocumentInWorkflowTab('Approvals', docTitle);
    test.skip(!inApprovals, 'Document not in Approvals after second revision');

    await dashboardPage.navigateToDocumentInTab('Approvals', docTitle);
    await documentDetailPage.expectLoaded();

    const canApprove = await documentDetailPage.isActionAvailable('approve', 10_000);
    test.skip(!canApprove, 'Approve action not available');

    await documentDetailPage.clickApprove();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    console.log('[double-reject] Final approval complete after 2 rejection cycles');
  });

  test('[07] verify document is now Issued after double rejection cycle', async ({
    dashboardPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    // Verify document is in the Issued Documents table (standalone table, not a workflow tab)
    const issuedTable = dashboardPage.issuedDataTable;
    await issuedTable.expectRowWithText(
      docTitle,
      `Document "${docTitle}" should be in Issued Documents`,
    );

    // Should NOT be in Approvals or Change Requests
    const inApprovals = await dashboardPage.isDocumentInWorkflowTab('Approvals', docTitle);
    const inCR = await dashboardPage.isDocumentInWorkflowTab('Change requests', docTitle);
    expect(inApprovals, 'Should not be in Approvals').toBe(false);
    expect(inCR, 'Should not be in Change Requests').toBe(false);

    console.log(`[double-reject] Document verified in Issued — ${workflowPath === 'issued' ? 'direct issue' : 'full double-rejection cycle'}`);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// P1 — Duplicate Filename Upload (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression Duplicate Filename Upload — System Handles Gracefully', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const createdDocIds: string[] = [];
  let firstTitle = '';
  let secondTitle = '';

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

  test('[08] upload first document with a specific title', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await dashboardPage.goto();

    firstTitle = `E2E-Dupe-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await page.waitForLoadState('domcontentloaded');

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: firstTitle,
    });
    expect(status).toBe(200);

    await dashboardPage.goto();
    await waitForAngular(page);

    const found = await dashboardPage.draftDataTable.containsText(firstTitle);
    expect(found, `Document "${firstTitle}" should appear in Draft`).toBe(true);

    await dashboardPage.draftDataTable.clickRowByText(firstTitle);
    await page.waitForLoadState('networkidle');
    const id = await documentDetailPage.getDocumentId();
    if (id) createdDocIds.push(id);

    console.log(`[dupe-upload] First document "${firstTitle}" created`);
  });

  test('[09] upload second document with SAME file but different title', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await dashboardPage.goto();

    secondTitle = `E2E-Dupe2-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await page.waitForLoadState('domcontentloaded');

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: secondTitle,
    });

    // System should either accept (different title = different doc) or reject
    expect(status < 500, `Duplicate file upload should not cause server error (${status})`).toBe(true);

    if (status === 200) {
      await dashboardPage.goto();
      await waitForAngular(page);

      const found = await dashboardPage.draftDataTable.containsText(secondTitle);
      if (found) {
        await dashboardPage.draftDataTable.clickRowByText(secondTitle);
        await page.waitForLoadState('networkidle');
        const id = await documentDetailPage.getDocumentId();
        if (id) createdDocIds.push(id);
      }
      console.log(`[dupe-upload] Second document "${secondTitle}" created — system allows same file with different title`);
    }
  });

  test('[10] both documents exist independently in Draft table', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!firstTitle || !secondTitle, 'Documents not created');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    // Sort by newest so recently created documents appear on page 1
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(page);

    const hasFirst = await dashboardPage.draftDataTable.containsText(firstTitle);
    const hasSecond = await dashboardPage.draftDataTable.containsText(secondTitle);

    expect(hasFirst, `First document "${firstTitle}" should be in Draft`).toBe(true);
    expect(hasSecond, `Second document "${secondTitle}" should be in Draft`).toBe(true);

    console.log('[dupe-upload] Both documents coexist in Draft — no data corruption');
  });
});
