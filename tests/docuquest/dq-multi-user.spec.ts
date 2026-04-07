import { test, expect } from '@fixtures/index';
import { DataTableComponent } from '@pages/components/data-table.component';
import { waitForModal, expectToast } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';

// ──────────────────────────────────────────────────────────────────────────────
// Section 1: Multi-User Approval -- Standard User Upload, Admin Approval
// Source: tests/docuquest/e2e/multi-user-approval.spec.ts
// ──────────────────────────────────────────────────────────────────────────────
test.describe('@e2e Multi-User Approval -- Standard User Upload, Admin Approval', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let uploadedDocTitle: string;
  let workflowPath: 'approval' | 'direct' | undefined;

  test('[01] Standard user uploads a document and it appears in Drafts', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    uploadedDocTitle = `E2E-MultiUser-Approval-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: uploadedDocTitle,
    });

    expect(status, 'Upload should succeed with HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${uploadedDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});

    // Verify document is in Drafts
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(
      uploadedDocTitle,
      `Document "${uploadedDocTitle}" should appear in Draft Documents`,
    );
  });

  test('[02] Standard user submits document for approval', async ({
    dashboardPage,
    documentDetailPage,
    page: _page,
  }) => {
    expect(uploadedDocTitle, 'No document from previous test').toBeTruthy();
    test.setTimeout(TIMEOUTS.workflow);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    // Navigate to the document
    const draftTable = dashboardPage.draftDataTable;
    const idx = await draftTable.findRowIndexByText(uploadedDocTitle);

    if (idx >= 0) {
      await draftTable.clickRowByText(uploadedDocTitle);
    } else {
      await dashboardPage.navigateToFirstDocumentInTable(dashboardPage.draftDocumentsTable);
    }

    await documentDetailPage.expectLoaded();

    const path = await documentDetailPage.submitOrIssue();
    workflowPath = path === 'submitted' ? 'approval' : 'direct';
    if (workflowPath === 'approval') {
      console.log(`[DQ] Submitted document for approval: "${uploadedDocTitle}"`);
    } else {
      console.log(`[DQ] Issued document: "${uploadedDocTitle}"`);
    }

    // Verify it moved out of Drafts
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTableAfter = dashboardPage.draftDataTable;
    await draftTableAfter.expectNoRowWithText(
      uploadedDocTitle,
      `Document "${uploadedDocTitle}" should no longer be in Drafts after submission`,
    );
  });

  test('[03] Admin user sees the document in Approvals and approves it (or verify already Issued)', async ({
    adminPage,
    adminDashboard,
    adminDetailPage,
    dashboardPage,
  }) => {
    expect(uploadedDocTitle, 'No document from previous test').toBeTruthy();

    if (workflowPath === 'direct') {
      // Document was issued directly -- verify it appears in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        uploadedDocTitle,
        `Document "${uploadedDocTitle}" should be in Issued (direct issue path)`,
      );
      console.log(`[DQ] Verified document in Issued (direct path): "${uploadedDocTitle}"`);
      return;
    }

    test.setTimeout(TIMEOUTS.workflow);

    await adminPage.goto(ENV.dashboardPath);
    await adminPage.waitForLoadState('networkidle');

    await adminDashboard.expectLoaded();

    // Check the document is in Approvals
    const approvalsTable = new DataTableComponent(adminPage, adminDashboard.approvalsTable);
    const hasData = await approvalsTable.hasData();
    expect(hasData, 'No documents in Approvals — prior serial step may have failed').toBeTruthy();

    // Navigate to the document detail
    const idx = await approvalsTable.findRowIndexByText(uploadedDocTitle);
    if (idx >= 0) {
      await approvalsTable.clickRowByText(uploadedDocTitle);
    } else {
      await adminDashboard.navigateToFirstDocumentInTable(adminDashboard.approvalsTable);
    }

    await adminDetailPage.expectLoaded();

    // Admin should see Approve button
    const canApprove = await adminDetailPage.isActionAvailable('approve');
    expect(canApprove, 'Approve button not available — approval workflow may not be configured').toBeTruthy();

    await adminDetailPage.clickApprove();
    console.log(`[DQ] Approved document: "${uploadedDocTitle}"`);

    // Verify success
    await expectToast(adminPage, /success/i);
  });

  test('[04] Approved document appears in Issued Documents for standard user', async ({
    dashboardPage,
    page: _page,
  }) => {
    expect(uploadedDocTitle, 'No document from previous test').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    // Verify document is in Issued
    const issuedTable = dashboardPage.issuedDataTable;
    await issuedTable.expectRowWithText(
      uploadedDocTitle,
      `Document "${uploadedDocTitle}" should appear in Issued Documents`,
    );

    // Only verify it's NOT in Approvals if approval workflow was used
    if (workflowPath === 'approval') {
      const approvalsTable = dashboardPage.approvalsDataTable;
      await approvalsTable.expectNoRowWithText(
        uploadedDocTitle,
        `Document "${uploadedDocTitle}" should no longer be in Approvals`,
      );
    }
  });

  test('[05] Admin user rejects a document and it moves to Change Requests (or verify direct issue)', async ({
    dashboardPage,
    documentDetailPage,
    adminPage,
    adminDashboard,
    adminDetailPage,
    page,
    testFiles,
  }) => {
    if (workflowPath === 'direct') {
      // No approval workflow available. Verify the previously issued document is in Issued.
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        uploadedDocTitle,
        `Document "${uploadedDocTitle}" should remain in Issued (direct path)`,
      );
      return;
    }
    test.setTimeout(TIMEOUTS.lifecycle);

    // Step 1: Standard user uploads and submits
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const rejectDocTitle = `E2E-MultiUser-Reject-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const uploadStatus = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: rejectDocTitle,
    });
    expect(uploadStatus).toBe(200);
    console.log(`[DQ] Created document: "${rejectDocTitle}"`);

    // Navigate to document and submit for approval
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    const draftIdx = await draftTable.findRowIndexByText(rejectDocTitle);
    if (draftIdx >= 0) {
      await draftTable.clickRowByText(rejectDocTitle);
    } else {
      await dashboardPage.navigateToFirstDocumentInTable(dashboardPage.draftDocumentsTable);
    }
    await documentDetailPage.expectLoaded();

    await documentDetailPage.submitOrIssue();
    console.log(`[DQ] Submitted document for approval: "${rejectDocTitle}"`);

    // Step 2: Admin rejects
    await adminPage.goto(ENV.dashboardPath);
    await adminPage.waitForLoadState('networkidle');
    await adminDashboard.expectLoaded();

    const adminApprovalsTable = new DataTableComponent(adminPage, adminDashboard.approvalsTable);
    const adminIdx = await adminApprovalsTable.findRowIndexByText(rejectDocTitle);
    if (adminIdx >= 0) {
      await adminApprovalsTable.clickRowByText(rejectDocTitle);
    } else {
      await adminDashboard.navigateToFirstDocumentInTable(adminDashboard.approvalsTable);
    }

    await adminDetailPage.expectLoaded();
    await adminDetailPage.clickReject('E2E multi-user rejection test');
    console.log(`[DQ] Rejected document: "${rejectDocTitle}"`);

    await expectToast(adminPage, /success/i);

    // Step 3: Verify document moved to Change Requests for standard user
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const found = await dashboardPage.isDocumentInWorkflowTab('Change requests', rejectDocTitle);
    expect(
      found,
      `Rejected document "${rejectDocTitle}" should appear in Change Requests`,
    ).toBe(true);
  });
});

// ──────────────────────────────────────────────────────────────────────────────
// Section 2: Multi-User Rejection -- Submit, Reject, Revise, Approve Cycle
// Source: tests/docuquest/e2e/multi-user-rejection.spec.ts
// ──────────────────────────────────────────────────────────────────────────────
test.describe('@e2e Multi-User Rejection -- Submit, Reject, Revise, Approve Cycle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let docTitle: string;
  let workflowPath: 'approval' | 'direct' | undefined;

  test('[06] Standard user uploads and submits a document for approval', async ({
    dashboardPage,
    documentDetailPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    docTitle = `E2E-RejectCycle-${Date.now()}`;

    // Upload
    await dashboardPage.clickUploadDocument();
    await waitForModal(page, 30_000);
    const status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: docTitle,
    });
    expect(status).toBe(200);
    console.log(`[DQ] Created document: "${docTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    // Wait for upload wizard to fully close — QA upload can be slow
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 60_000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});

    // Navigate to the document and submit for approval
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    const idx = await draftTable.findRowIndexByText(docTitle);
    if (idx >= 0) {
      await draftTable.clickRowByText(docTitle);
    } else {
      await dashboardPage.navigateToFirstDocumentInTable(dashboardPage.draftDocumentsTable);
    }
    await documentDetailPage.expectLoaded();

    const path = await documentDetailPage.submitOrIssue();
    workflowPath = path === 'submitted' ? 'approval' : 'direct';
    if (workflowPath === 'approval') {
      console.log(`[DQ] Submitted document for approval: "${docTitle}"`);
    } else {
      console.log(`[DQ] Issued document: "${docTitle}"`);
    }

    // Verify it left Drafts
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    const draftTableAfter = dashboardPage.draftDataTable;
    await draftTableAfter.expectNoRowWithText(docTitle);
  });

  test('[07] Admin user rejects the submitted document with a reason (or verify already Issued)', async ({
    adminPage,
    adminDashboard,
    adminDetailPage,
    dashboardPage,
  }) => {
    expect(docTitle, 'No document from previous test').toBeTruthy();

    if (workflowPath === 'direct') {
      // Document was issued directly -- verify it is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        docTitle,
        `Document "${docTitle}" should be in Issued (direct issue path)`,
      );
      return;
    }

    test.setTimeout(TIMEOUTS.workflow);

    await adminPage.goto(ENV.dashboardPath);
    await adminPage.waitForLoadState('networkidle');
    await adminDashboard.expectLoaded();

    const approvalsTable = new DataTableComponent(adminPage, adminDashboard.approvalsTable);
    const hasData = await approvalsTable.hasData();
    expect(hasData, 'No documents in Approvals — prior serial step may have failed').toBeTruthy();

    const idx = await approvalsTable.findRowIndexByText(docTitle);
    if (idx >= 0) {
      await approvalsTable.clickRowByText(docTitle);
    } else {
      await adminDashboard.navigateToFirstDocumentInTable(adminDashboard.approvalsTable);
    }

    await adminDetailPage.expectLoaded();

    // Verify Reject action is available
    const canReject = await adminDetailPage.isActionAvailable('reject');
    expect(canReject, 'Reject button not available — workflow may not support rejection').toBeTruthy();

    await adminDetailPage.clickReject('E2E rejection cycle test: needs revision');
    console.log(`[DQ] Rejected document: "${docTitle}"`);
    await expectToast(adminPage, /success/i);
  });

  test('[08] Standard user sees the rejected document in Change Requests (or verify Issued)', async ({
    dashboardPage,
    page: _page,
  }) => {
    expect(docTitle, 'No document from previous test').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    if (workflowPath === 'direct') {
      // Document was issued directly -- verify it is in Issued
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        docTitle,
        `Document "${docTitle}" should be in Issued (direct issue path)`,
      );
      return;
    }

    const inChangeRequests = await dashboardPage.isDocumentInWorkflowTab(
      'Change requests',
      docTitle,
    );

    expect(
      inChangeRequests,
      `Rejected document "${docTitle}" should appear in Change Requests`,
    ).toBe(true);
  });

  test('[09] Standard user revises the rejected document (or verify Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    expect(docTitle, 'No document from previous test').toBeTruthy();

    if (workflowPath === 'direct') {
      // Document was issued directly -- verify it is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        docTitle,
        `Document "${docTitle}" should be in Issued (direct issue path)`,
      );
      return;
    }

    test.setTimeout(TIMEOUTS.workflow);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    // Navigate to the document in Change Requests
    await dashboardPage.navigateToDocumentInTab('Change requests', docTitle);
    await documentDetailPage.expectLoaded();

    // Check if Revise action is available
    const canRevise = await documentDetailPage.isActionAvailable('revise');

    if (canRevise) {
      await documentDetailPage.clickRevise();
      console.log(`[DQ] Updated document: "${docTitle}" (revised)`);
    } else {
      // Some workflows may use "Resubmit" or "Submit for Approval" after rejection
      const canSubmit = await documentDetailPage.isActionAvailable('submit');
      if (canSubmit) {
        await documentDetailPage.clickSubmitForApproval();
        console.log(`[DQ] Submitted document for approval: "${docTitle}" (resubmitted)`);
      } else {
        expect(true, 'Neither Revise nor Submit action is available on rejected document').toBe(false);
      }
    }

    await page.waitForLoadState('networkidle');
  });

  test('[10] Admin user approves the revised document (or verify already Issued)', async ({
    adminPage,
    adminDashboard,
    adminDetailPage,
    dashboardPage,
  }) => {
    expect(docTitle, 'No document from previous test').toBeTruthy();

    if (workflowPath === 'direct') {
      // Document was issued directly -- verify it is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        docTitle,
        `Document "${docTitle}" should be in Issued (direct issue path)`,
      );
      return;
    }

    test.setTimeout(TIMEOUTS.workflow);

    await adminPage.goto(ENV.dashboardPath);
    await adminPage.waitForLoadState('networkidle');
    await adminDashboard.expectLoaded();

    // The revised document should be back in Approvals (or similar pending state)
    const approvalsTable = new DataTableComponent(adminPage, adminDashboard.approvalsTable);

    // Wait for the document to appear (may take a moment after revision)
    await adminPage.reload({ waitUntil: 'networkidle' });
    await adminDashboard.expectLoaded();

    const hasData = await approvalsTable.hasData();
    expect(hasData, 'No documents in Approvals after revision — prior serial step may have failed').toBeTruthy();

    const idx = await approvalsTable.findRowIndexByText(docTitle);
    if (idx >= 0) {
      await approvalsTable.clickRowByText(docTitle);
    } else {
      await adminDashboard.navigateToFirstDocumentInTable(adminDashboard.approvalsTable);
    }

    await adminDetailPage.expectLoaded();

    const canApprove = await adminDetailPage.isActionAvailable('approve');
    expect(canApprove, 'Approve button not available on revised document').toBeTruthy();

    await adminDetailPage.clickApprove();
    console.log(`[DQ] Approved document: "${docTitle}"`);
    await expectToast(adminPage, /success/i);
  });

  test('[11] Approved revised document appears in Issued Documents', async ({
    dashboardPage,
    page: _page,
  }) => {
    expect(docTitle, 'No document from previous test').toBeTruthy();

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const issuedTable = dashboardPage.issuedDataTable;
    await issuedTable.expectRowWithText(
      docTitle,
      `Document "${docTitle}" should appear in Issued Documents`,
    );
  });
});
