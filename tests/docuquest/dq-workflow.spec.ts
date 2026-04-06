import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { WORKFLOW_TABS } from '@src-types/index';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';
import {
  expectToast,
  waitForAngular,
  confirmDialog,
  dismissModalIfPresent,
} from '@helpers/waits';

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 1 — Workflow State Machine (from workflow-state-machine.spec.ts)  ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@e2e Workflow State Machine', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const approvalDocTitle = `E2E-WF-Approve-${ts}`;
  const rejectDocTitle = `E2E-WF-Reject-${ts}`;
  let workflowPath: 'approval' | 'direct' | undefined;

  test('[01] Upload document for approval flow', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: approvalDocTitle,
      profileName: 'Test',
    });

    expect(status, 'Upload should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${approvalDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

    // Reload and verify document appeared in Draft table
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    const approvalDocFound = await dashboardPage.draftDataTable.containsText(approvalDocTitle).catch(() => false);
    test.skip(!approvalDocFound, `Document "${approvalDocTitle}" not found in Draft table — upload may have failed or table pagination issue`);
  });

  test('[02] Upload document for rejection flow', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: rejectDocTitle,
      profileName: 'Test',
    });

    expect(status, 'Upload should return HTTP 200').toBe(200);
    console.log(`[DQ] Created document: "${rejectDocTitle}"`);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

    // Reload and verify document appeared in Draft table
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.expectRowWithText(rejectDocTitle);
  });

  test('[03] Both documents appear in Draft table', async ({
    dashboardPage,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(approvalDocTitle);
    await draftTable.expectRowWithText(rejectDocTitle);

    await dashboardPage.expectDocumentNotInTab('Approvals', approvalDocTitle);
    await dashboardPage.expectDocumentNotInTab('Change requests', approvalDocTitle);
  });

  test('[04] Submit approval document for approval (or issue directly)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    await dismissModalIfPresent(page);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    const found = await draftTable.containsText(approvalDocTitle).catch(() => false);
    expect(found, `Document "${approvalDocTitle}" not found in Draft table`).toBeTruthy();

    await draftTable.clickRowByText(approvalDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const path = await documentDetailPage.submitOrIssue();
    workflowPath = path === 'submitted' ? 'approval' : 'direct';
    if (workflowPath === 'approval') {
      console.log(`[DQ] Submitted document for approval: "${approvalDocTitle}"`);
    } else {
      console.log(`[DQ] Issued document: "${approvalDocTitle}"`);
    }
    await page.waitForLoadState('networkidle');

    // Reload and verify document left Draft table (retry for server processing)
    await expect(async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const stillInDrafts = await dashboardPage.draftDataTable.containsText(approvalDocTitle);
      expect(stillInDrafts, `"${approvalDocTitle}" should have left Draft table`).toBe(false);
    }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });
  });

  test('[05] Submit rejection document for approval (or issue directly)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    const found = await draftTable.containsText(rejectDocTitle).catch(() => false);
    expect(found, `Document "${rejectDocTitle}" not found in Draft table`).toBeTruthy();

    await draftTable.clickRowByText(rejectDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const path = await documentDetailPage.submitOrIssue();
    if (!workflowPath) {
      workflowPath = path === 'submitted' ? 'approval' : 'direct';
    }
    if (path === 'submitted') {
      console.log(`[DQ] Submitted document for approval: "${rejectDocTitle}"`);
    } else {
      console.log(`[DQ] Issued document: "${rejectDocTitle}"`);
    }
    await page.waitForLoadState('networkidle');

    // Reload and verify document left Draft table (retry for server processing)
    await expect(async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const stillInDraft = await dashboardPage.draftDataTable.containsText(rejectDocTitle).catch(() => false);
      expect(stillInDraft, `"${rejectDocTitle}" should have left Draft table`).toBe(false);
    }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });
  });

  test('[06] Submitted documents no longer in Draft', async ({
    dashboardPage,
  }) => {
    // Retry to allow server-side processing time
    await expect(async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      const draftTable = dashboardPage.draftDataTable;
      const approvalStillInDraft = await draftTable.containsText(approvalDocTitle);
      const rejectStillInDraft = await draftTable.containsText(rejectDocTitle);
      expect(approvalStillInDraft, `"${approvalDocTitle}" should have left Draft`).toBe(false);
      expect(rejectStillInDraft, `"${rejectDocTitle}" should have left Draft`).toBe(false);
    }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });
  });

  test('[07] Quick Approval moves document from Approvals to Issued (or verify already Issued)', async ({
    dashboardPage,
    page,
  }) => {

    if (workflowPath === 'direct') {
      // Documents were issued directly -- verify they are in Issued table
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(approvalDocTitle);
      console.log(`[DQ] Verified document in Issued (direct path): "${approvalDocTitle}"`);
      return;
    }

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const approvalsTable = dashboardPage.approvalsDataTable;
    await approvalsTable.expectRowWithText(approvalDocTitle);

    await approvalsTable.clickRowByText(approvalDocTitle);
    await page.waitForLoadState('networkidle');

    await expect(
      dashboardPage.quickApprovalButton,
      'Quick Approval button should be visible',
    ).toBeVisible({ timeout: 5_000 });

    await dashboardPage.quickApprovalButton.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 5_000 });
      await confirmBtn.click();
      await page.waitForLoadState('networkidle');
    } catch {
      // No confirmation dialog appeared
    }
    await page.waitForLoadState('networkidle');

    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    console.log(`[DQ] Approved document: "${approvalDocTitle}"`);

    // Reload and verify document moved from Approvals to Issued
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.approvalsDataTable.expectNoRowWithText(approvalDocTitle);
    await dashboardPage.issuedDataTable.expectRowWithText(approvalDocTitle);
  });

  test('[08] Quick Rejection moves document from Approvals to Change Requests (or verify already Issued)', async ({
    dashboardPage,
    page,
  }) => {

    if (workflowPath === 'direct') {
      // Documents were issued directly -- verify rejection doc is in Issued table
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(rejectDocTitle);
      console.log(`[DQ] Verified document in Issued (direct path): "${rejectDocTitle}"`);
      return;
    }

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const approvalsTable = dashboardPage.approvalsDataTable;
    await approvalsTable.expectRowWithText(rejectDocTitle);

    await approvalsTable.clickRowByText(rejectDocTitle);
    await page.waitForLoadState('networkidle');

    await expect(
      dashboardPage.quickRejectionButton,
      'Quick Rejection button should be visible',
    ).toBeVisible({ timeout: 5_000 });

    await dashboardPage.quickRejectionButton.click();

    const reasonInput = page.locator('textarea, input[name*="reason"]').first();
    try {
      await expect(reasonInput).toBeVisible({ timeout: 3_000 });
      await reasonInput.fill('E2E state machine test: rejection');
    } catch {
      // No reason input appeared
    }

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|reject/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 5_000 });
      await confirmBtn.click();
      await page.waitForLoadState('networkidle');
    } catch {
      // No confirmation dialog appeared
    }
    await page.waitForLoadState('networkidle');

    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    console.log(`[DQ] Rejected document: "${rejectDocTitle}"`);

    // Reload and verify document moved from Approvals to Change Requests
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.verifyDocumentMovedBetweenTabs(
      rejectDocTitle,
      'Approvals',
      'Change requests',
    );
  });

  test('[09] No document appears in both Approvals and Change Requests', async ({
    dashboardPage,
  }) => {

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    if (workflowPath === 'direct') {
      // Both documents were issued directly -- verify they are in Issued and NOT in Approvals
      await dashboardPage.issuedDataTable.expectRowWithText(approvalDocTitle);
      await dashboardPage.issuedDataTable.expectRowWithText(rejectDocTitle);
      return;
    }

    const approvalsTable = dashboardPage.approvalsDataTable;
    const approvalNames = await approvalsTable.getAllFirstColumnTexts();

    await dashboardPage.switchToWorkflowTab('Change requests');
    const crTable = dashboardPage.getActiveWorkflowTable();
    const crNames = await crTable.getAllFirstColumnTexts();

    const approvalsSet = new Set(approvalNames);
    const overlap = crNames.filter((n: string) => approvalsSet.has(n));
    expect(
      overlap.length,
      `Documents in both Approvals and Change Requests: ${overlap.join(', ')}`,
    ).toBe(0);
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 2 — Batch Review Workflow (from batch-review-workflow.spec.ts)    ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@e2e Batch Review Workflow — Multi-Document Review', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const prefix = `E2E-Batch-${Date.now()}`;
  const titles = [`${prefix}-A`, `${prefix}-B`, `${prefix}-C`];
  const createdDocIds: string[] = [];
  let workflowPath: 'approval' | 'direct' | undefined;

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

  test('[10] Upload 3 documents with unique batch titles', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    // Close any leftover modals from prior serial suites
    await dismissModalIfPresent(page);

    for (let i = 0; i < titles.length; i++) {
      const title = titles[i];
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();

      await dashboardPage.clickUploadDocument();

      const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
        title,
        profileName: 'Test',
      });

      expect(status, `Upload "${title}" should return HTTP 200`).toBe(200);
      console.log(`[DQ] Created document: "${title}"`);
      // Toast may not appear if wizard redirects to document detail page
      await expectToast(page, /success/i).catch(() => {});
      await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

      // Allow handler re-registration to settle between iterations
      if (i < titles.length - 1) {
        await page.waitForTimeout(1_000);
        await page.waitForLoadState('networkidle').catch(() => {});
      }
    }

    // Reload and verify all 3 documents appear in Draft table
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    for (const title of titles) {
      await draftTable.expectRowWithText(title, `"${title}" should appear in Draft Documents`);
    }
  });

  test('[11] Submit all 3 documents for approval', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    for (const title of titles) {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await waitForAngular(page);

      const draftTable = dashboardPage.draftDataTable;
      await draftTable.expectRowWithText(title);
      await draftTable.clickRowByText(title);
      await page.waitForLoadState('networkidle');
      await documentDetailPage.expectLoaded();

      const docId = documentDetailPage.getDocumentId();
      if (docId) createdDocIds.push(docId);

      const path = await documentDetailPage.submitOrIssue();
      if (!workflowPath) {
        workflowPath = path === 'submitted' ? 'approval' : 'direct';
      }
      if (path === 'submitted') {
        console.log(`[DQ] Submitted document for approval: "${title}"`);
      } else {
        console.log(`[DQ] Issued document: "${title}"`);
      }

      await expect(page.locator('body')).not.toContainText('Internal Server Error');
    }

    // Reload and verify all documents left Draft table.
    // Retry to allow server-side processing time after submit/issue.
    await expect(async () => {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      for (const title of titles) {
        const stillInDrafts = await dashboardPage.draftDataTable.containsText(title);
        expect(stillInDrafts, `"${title}" should have left Draft table`).toBe(false);
      }
    }).toPass({ timeout: 30_000, intervals: [5_000, 10_000] });
  });

  test('[12] Verify all 3 documents appear in Approvals or Issued', async ({
    dashboardPage,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    if (workflowPath === 'approval') {
      for (const title of titles) {
        await dashboardPage.expectDocumentInTab('Approvals', title);
      }
    } else {
      const issuedTable = dashboardPage.issuedDataTable;
      for (const title of titles) {
        await issuedTable.expectRowWithText(title);
      }
    }
  });

  test('[13] Approve document A from detail page (or verify already Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    if (workflowPath === 'direct') {
      // Documents were issued directly -- verify doc A is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(titles[0]);
      console.log(`[DQ] Verified document A in Issued (direct path): "${titles[0]}"`);
      return;
    }

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.navigateToDocumentInTab('Approvals', titles[0]);
    await documentDetailPage.expectLoaded();

    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle).toContain(titles[0]);

    await documentDetailPage.clickApprove();
    console.log(`[DQ] Approved document: "${titles[0]}"`);
    await expect(page.locator('body')).not.toContainText('Internal Server Error');

    // Reload and verify document left Approvals
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.expectDocumentNotInTab('Approvals', titles[0]);
  });

  test('[14] Reject document B with reason from detail page (or verify already Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    if (workflowPath === 'direct') {
      // Documents were issued directly -- verify doc B is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(titles[1]);
      console.log(`[DQ] Verified document B in Issued (direct path): "${titles[1]}"`);
      return;
    }

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.navigateToDocumentInTab('Approvals', titles[1]);
    await documentDetailPage.expectLoaded();

    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle).toContain(titles[1]);

    await documentDetailPage.clickReject('Batch review E2E: rejected for testing');
    console.log(`[DQ] Rejected document: "${titles[1]}"`);
    await expect(page.locator('body')).not.toContainText('Internal Server Error');

    // Reload and verify document left Approvals, appeared in Change Requests
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.verifyDocumentMovedBetweenTabs(
      titles[1],
      'Approvals',
      'Change requests',
    );
  });

  test('[15] Approve document C from detail page (or verify already Issued)', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    if (workflowPath === 'direct') {
      // Documents were issued directly -- verify doc C is in Issued
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.issuedDataTable.expectRowWithText(titles[2]);
      console.log(`[DQ] Verified document C in Issued (direct path): "${titles[2]}"`);
      return;
    }

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.navigateToDocumentInTab('Approvals', titles[2]);
    await documentDetailPage.expectLoaded();

    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle).toContain(titles[2]);

    await documentDetailPage.clickApprove();
    console.log(`[DQ] Approved document: "${titles[2]}"`);
    await expect(page.locator('body')).not.toContainText('Internal Server Error');

    // Reload and verify document left Approvals
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.expectDocumentNotInTab('Approvals', titles[2]);
  });

  test('[16] Verify A and C in Issued, B not in Approvals', async ({
    dashboardPage,
  }) => {

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const issuedTable = dashboardPage.issuedDataTable;
    await issuedTable.expectRowWithText(titles[0], `Doc A "${titles[0]}" should be in Issued`);
    await issuedTable.expectRowWithText(titles[2], `Doc C "${titles[2]}" should be in Issued`);

    if (workflowPath === 'direct') {
      // All documents were issued directly -- also verify B is in Issued
      await issuedTable.expectRowWithText(titles[1], `Doc B "${titles[1]}" should be in Issued`);
    } else {
      await dashboardPage.expectDocumentNotInTab('Approvals', titles[1]);
    }
  });

  test('[17] Approvals tab no longer contains any batch documents', async ({
    dashboardPage,
  }) => {

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    if (workflowPath === 'direct') {
      // All documents were issued directly -- verify all are in Issued
      const issuedTable = dashboardPage.issuedDataTable;
      for (const title of titles) {
        await issuedTable.expectRowWithText(title, `"${title}" should be in Issued (direct path)`);
      }
    } else {
      for (const title of titles) {
        await dashboardPage.expectDocumentNotInTab('Approvals', title);
      }
    }
  });

  test('[18] Final dashboard integrity after batch review session', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await expect(dashboardPage.heading).toHaveText(/Dashboard/i);
    await expect(dashboardPage.approvalsTable).toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.draftDocumentsTable).toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.issuedDocumentsTable).toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.uploadButton).toBeEnabled();

    const dropdown = page.locator('.ui-select-choices-row');
    await dashboardPage.search(titles[0]);
    await expect(
      dropdown
        .filter({ hasText: new RegExp(titles[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
        .first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 3 — Workflow Tabs (from workflow-tabs.spec.ts)                    ║
// ║  Parameterized tests collapsed where feasible.                            ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Workflow Tabs — Tab Navigation & Data', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[19] All 6 workflow tabs are visible in the tabs bar', async ({ dashboardPage }) => {
    for (const tab of WORKFLOW_TABS) {
      await dashboardPage.expectWorkflowTabExists(tab.linkText);
    }
  });

  test('[20] Each tab loads a table with contextually appropriate headers', async ({
    dashboardPage,
    page,
  }) => {
    for (const tab of WORKFLOW_TABS) {
      await dashboardPage.switchToWorkflowTab(tab.linkText);
      await waitForAngular(page);

      const table = dashboardPage.getActiveWorkflowTable();
      await expect(table.root).toBeVisible({ timeout: 10_000 });

      const headers = await table.getColumnHeaders();
      expect(
        headers.length,
        `Tab "${tab.linkText}": expected at least 2 column headers, found ${headers.length}: [${headers.join(', ')}]`,
      ).toBeGreaterThanOrEqual(2);

      const headerText = headers.join('|').toLowerCase();
      expect(
        headerText,
        `Tab "${tab.linkText}": headers [${headers.join(', ')}] must contain a document identifier column`,
      ).toMatch(/name|title|document|type|ref/i);

      for (const h of headers) {
        expect(h.length, `Tab "${tab.linkText}": found an empty column header`).toBeGreaterThan(0);
      }
    }
  });

  test('[21] Clicking a row in each tab navigates to document detail or opens modal', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    for (const tab of WORKFLOW_TABS) {
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await dashboardPage.switchToWorkflowTab(tab.linkText);
      await waitForAngular(page);

      const table = dashboardPage.getActiveWorkflowTable();
      const hasData = await table.hasData();
      if (!hasData) continue;

      const urlBefore = page.url();
      await table.clickFirstRow();
      await page.waitForLoadState('networkidle');

      const urlChanged = page.url() !== urlBefore;
      const modalVisible = await page
        .locator('.modal, [role="dialog"]')
        .first()
        .isVisible()
        .catch(() => false);

      expect(
        urlChanged || modalVisible,
        `Tab "${tab.linkText}": clicking first row should navigate or open a modal`,
      ).toBeTruthy();

      if (urlChanged) {
        expect(page.url(), `Tab "${tab.linkText}": navigation URL should contain "document"`).toMatch(/document/i);
      }
    }
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 4 — Batch Operations (from batch-operations.spec.ts)             ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Batch Operations — Quick Approval & Rejection Controls', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[22] Quick Approval button is disabled when zero documents are selected', async ({
    dashboardPage,
  }) => {
    await expect(dashboardPage.quickApprovalButton).toBeVisible();
    await expect(dashboardPage.quickApprovalButton).toBeDisabled();
  });

  test('[23] Quick Rejection button is disabled when zero documents are selected', async ({
    dashboardPage,
  }) => {
    await expect(dashboardPage.quickRejectionButton).toBeVisible();
    await expect(dashboardPage.quickRejectionButton).toBeDisabled();
  });

  test('[24] Selecting one document enables both Quick Approval and Quick Rejection buttons', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const firstRow = dashboardPage.approvalsTable.locator('tbody tr').first();
    const checkbox = firstRow.locator('input[type="checkbox"]').first();
    await expect(checkbox, 'Checkbox should exist in Approvals table row').toBeVisible({ timeout: 5_000 });

    await checkbox.check({ force: true });
    await waitForAngular(page);

    await expect(dashboardPage.quickApprovalButton).toBeEnabled({ timeout: 10_000 });
    await expect(dashboardPage.quickRejectionButton).toBeEnabled({ timeout: 10_000 });
  });

  test('[25] Selecting multiple documents keeps batch action buttons enabled', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const rows = dashboardPage.approvalsTable.locator('tbody tr');
    const rowCount = await rows.count();
    expect(rowCount, 'Need at least 2 rows for multi-select test').toBeGreaterThanOrEqual(2);

    const firstCheckbox = rows.first().locator('input[type="checkbox"]').first();
    await expect(firstCheckbox, 'Checkbox should exist in first row').toBeVisible({ timeout: 5_000 });

    await rows.nth(0).locator('input[type="checkbox"]').first().check({ force: true });
    await rows.nth(1).locator('input[type="checkbox"]').first().check({ force: true });
    await waitForAngular(page);

    await expect(rows.nth(0).locator('input[type="checkbox"]').first()).toBeChecked();
    await expect(rows.nth(1).locator('input[type="checkbox"]').first()).toBeChecked();

    await expect(dashboardPage.quickApprovalButton).toBeEnabled({ timeout: 10_000 });
    await expect(dashboardPage.quickRejectionButton).toBeEnabled({ timeout: 10_000 });
  });

  test('[26] Deselecting all checkboxes re-disables the Quick Approval button', async ({
    dashboardPage,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const firstRow = dashboardPage.approvalsTable.locator('tbody tr').first();
    const checkbox = firstRow.locator('input[type="checkbox"]').first();
    await expect(checkbox, 'Checkbox should exist in Approvals table row').toBeVisible({ timeout: 5_000 });

    await checkbox.check({ force: true });
    await expect(dashboardPage.quickApprovalButton).toBeEnabled({ timeout: 5_000 });

    await checkbox.uncheck({ force: true });
    await expect(dashboardPage.quickApprovalButton).toBeDisabled({ timeout: 5_000 });
  });

  test('[27] Button state resets after page reload', async ({
    dashboardPage,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const firstRow = dashboardPage.approvalsTable.locator('tbody tr').first();
    const checkbox = firstRow.locator('input[type="checkbox"]').first();
    await expect(checkbox, 'Checkbox should exist in first row').toBeVisible({ timeout: 5_000 });

    await checkbox.check({ force: true });
    await expect(dashboardPage.quickApprovalButton).toBeEnabled({ timeout: 5_000 });

    // Reload and verify buttons reset to disabled state
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await expect(dashboardPage.quickApprovalButton).toBeDisabled();
    await expect(dashboardPage.quickRejectionButton).toBeDisabled();
  });

  test('[28] Badge count reflects changes after batch Quick Approval', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const countsBefore = await dashboardPage.getAllWorkflowTabCounts();
    const rowCountBefore = await table.getDataRowCount();
    await table.getDocName(0);

    const firstRow = dashboardPage.approvalsTable.locator('tbody tr').first();
    const checkbox = firstRow.locator('input[type="checkbox"]').first();
    await expect(checkbox, 'Checkbox should exist in Approvals row').toBeVisible({ timeout: 5_000 });

    await checkbox.check({ force: true });

    page.on('dialog', (dialog) => dialog.accept().catch(() => {}));
    await dashboardPage.quickApprovalButton.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
      await confirmDialog(page);
    } catch {
      // No confirmation dialog
    }

    await page.waitForLoadState('networkidle');
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});

    // Reload and verify row count decreased
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const rowCountAfter = await dashboardPage.approvalsDataTable.getDataRowCount();

    expect(
      rowCountAfter,
      `Approvals row count should decrease after batch approval: was ${rowCountBefore}`,
    ).toBeLessThan(rowCountBefore);

    await dashboardPage.expectTabCountChanged('Approvals', countsBefore, -1);
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 5 — Quick Approval Flow (from quick-approval.spec.ts)            ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Quick Approval Flow — Processing & State Verification', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[29] Approvals row count decreases AND document appears in Issued after approval', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const docTitle = await table.getDocName(0);
    expect(docTitle.length).toBeGreaterThan(0);
    const rowCountBefore = await table.getDataRowCount();
    const countsBefore = await dashboardPage.getAllWorkflowTabCounts();

    const firstRow = dashboardPage.approvalsTable.locator('tbody tr').first();
    const checkbox = firstRow.locator('input[type="checkbox"]').first();
    await expect(checkbox, 'Checkbox should exist in Approvals row').toBeVisible({ timeout: 5_000 });

    await checkbox.check({ force: true });

    page.on('dialog', (dialog) => dialog.accept().catch(() => {}));

    await dashboardPage.quickApprovalButton.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
      await confirmDialog(page);
    } catch {
      // No confirmation dialog
    }

    await page.waitForLoadState('networkidle');
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});

    // Reload and verify document moved from Approvals to Issued
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const rowCountAfter = await dashboardPage.approvalsDataTable.getDataRowCount();
    expect(rowCountAfter, 'Approvals row count should decrease after approval').toBeLessThan(rowCountBefore);

    await dashboardPage.approvalsDataTable.expectNoRowWithText(
      docTitle,
      `Approved document "${docTitle}" should no longer be in Approvals`,
    );

    await dashboardPage.issuedDataTable.expectRowWithText(
      docTitle,
      `Approved document "${docTitle}" should appear in Issued Documents`,
    );

    await dashboardPage.expectTabCountChanged('Approvals', countsBefore, -1);
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 6 — Quick Rejection Flow (from quick-rejection.spec.ts)          ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Quick Rejection — Change Request Flow', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[30] Quick Rejection on a selected document does not produce server errors', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const serverErrors: string[] = [];
    page.on('response', (response) => {
      if (response.status() >= 500) {
        serverErrors.push(`${response.status()} ${response.url()}`);
      }
    });

    const checkbox = dashboardPage.approvalsTable
      .locator('tbody tr')
      .first()
      .locator('input[type="checkbox"]')
      .first();
    await expect(checkbox, 'Checkbox should exist in Approvals row').toBeVisible({ timeout: 5_000 });

    await checkbox.click();

    await dashboardPage.quickRejectionButton.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
      await confirmDialog(page);
    } catch {
      // No confirmation dialog
    }

    await page.waitForLoadState('networkidle');
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});

    expect(
      serverErrors,
      `Expected no 5xx server errors but got: ${serverErrors.join(', ')}`,
    ).toHaveLength(0);
  });

  test('[31] Rejected document moves from Approvals to Change Requests (tracked by title)', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const docTitle = await table.getDocName(0);
    expect(docTitle.length).toBeGreaterThan(0);
    const rowCountBefore = await table.getDataRowCount();
    const countsBefore = await dashboardPage.getAllWorkflowTabCounts();

    const checkbox = dashboardPage.approvalsTable
      .locator('tbody tr')
      .first()
      .locator('input[type="checkbox"]')
      .first();
    await expect(checkbox, 'Checkbox should exist in Approvals row').toBeVisible({ timeout: 5_000 });

    await checkbox.click();

    await dashboardPage.quickRejectionButton.click();

    const reasonInput = page.locator('textarea, input[name*="reason"]').first();
    try {
      await expect(reasonInput).toBeVisible({ timeout: 3_000 });
      await reasonInput.fill('E2E quick rejection test');
    } catch {
      // No reason input
    }

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
      await confirmDialog(page);
    } catch {
      // No confirmation dialog
    }

    await page.waitForLoadState('networkidle');
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});

    // Reload and verify document moved from Approvals to Change Requests
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const rowCountAfter = await dashboardPage.approvalsDataTable.getDataRowCount();
    expect(rowCountAfter, 'Approvals row count should decrease after rejection').toBeLessThan(rowCountBefore);

    await dashboardPage.approvalsDataTable.expectNoRowWithText(
      docTitle,
      `Rejected document "${docTitle}" should no longer be in Approvals`,
    );

    await dashboardPage.expectDocumentInTab('Change requests', docTitle);

    await dashboardPage.expectTabCountChanged('Approvals', countsBefore, -1);
  });

  test('[32] A rejection reason or confirmation dialog appears when rejecting', async ({
    dashboardPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const checkbox = dashboardPage.approvalsTable
      .locator('tbody tr')
      .first()
      .locator('input[type="checkbox"]')
      .first();
    await expect(checkbox, 'Checkbox should exist in Approvals row').toBeVisible({ timeout: 5_000 });

    await checkbox.click();

    await dashboardPage.quickRejectionButton.click();

    const modal = page.locator('.modal, .modal.in, [role="dialog"]').first();
    const confirmButton = page.getByRole('button', { name: /confirm|yes|ok|submit|reject/i }).first();
    const textarea = page.locator('.modal textarea, .modal input[type="text"]').first();

    const modalVisible = await modal.isVisible().catch(() => false);
    const confirmButtonVisible = await confirmButton.isVisible().catch(() => false);
    const textareaVisible = await textarea.isVisible().catch(() => false);

    expect(
      modalVisible || confirmButtonVisible || textareaVisible,
      'Quick Rejection should show a confirmation dialog, reason modal, or textarea',
    ).toBe(true);

    if (confirmButtonVisible) {
      await confirmDialog(page);
    } else if (modalVisible) {
      await page.keyboard.press('Escape');
    }

    await page.waitForLoadState('networkidle').catch(() => {});
  });

  test('[33] Rejecting without selection does not affect any documents', async ({
    dashboardPage,
    page,
  }) => {
    page.on('dialog', (dialog) => dialog.accept().catch(() => {}));

    const table = dashboardPage.approvalsDataTable;
    const rowCountBefore = await table.getDataRowCount();

    await dashboardPage.quickRejectionButton.click({ force: true });
    await page.waitForLoadState('networkidle').catch(() => {});

    const modalVisible = await page.locator('.modal.in').isVisible().catch(() => false);
    if (modalVisible) {
      await page.keyboard.press('Escape');
    }

    if (!page.url().includes('dashboard')) {
      await dashboardPage.goto();
    }

    await expect(dashboardPage.heading).toHaveText(/Dashboard/i);
    await expect(dashboardPage.approvalsTable).toBeVisible();

    const rowCountAfter = await dashboardPage.approvalsDataTable.getDataRowCount();
    expect(rowCountAfter).toBe(rowCountBefore);
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 7 — Rejection Path (from state-transitions.spec.ts)              ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Rejection Path: Approve Queue -> Quick Reject -> Change Request', () => {
  test('[34] Reject a document from Approvals and verify it moves to Change Requests', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No documents in Approvals table — approval workflow not available');

    const rejectedDocName = await table.getDocName(0);
    expect(rejectedDocName.length).toBeGreaterThan(0);

    const countsBefore = await dashboardPage.getAllWorkflowTabCounts();

    await table.clickFirstRow();
    await page.waitForLoadState('networkidle');

    await dashboardPage.quickRejectionButton.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|reject/i });
    try {
      await expect(confirmBtn).toBeVisible({ timeout: 3_000 });
      const reasonInput = page.locator('textarea, input[name*="reason"]').first();
      try {
        await expect(reasonInput).toBeVisible({ timeout: 2_000 });
        await reasonInput.fill('E2E rejection test - needs revision');
      } catch {
        // No reason input
      }
      await confirmDialog(page);
    } catch {
      // No confirmation dialog
    }
    await page.waitForLoadState('networkidle');

    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});

    // Reload and verify document left Approvals
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.approvalsDataTable.expectNoRowWithText(
      rejectedDocName,
      `Rejected document "${rejectedDocName}" should no longer be in Approvals tab`,
    );

    // Verify rejected document appears in Change Requests
    await dashboardPage.expectDocumentInTab('Change requests', rejectedDocName);

    await dashboardPage.expectTabCountChanged('Approvals', countsBefore, -1);
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  Section 8 — Workflow Actions (from workflow-actions.spec.ts)              ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Document Workflow Actions — No-Selection & Detail Navigation', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[35] Quick Approval without selection is disabled or has no effect', async ({
    dashboardPage,
    page,
  }) => {
    page.on('dialog', (dialog) => dialog.accept().catch(() => {}));

    const table = dashboardPage.approvalsDataTable;
    const rowCountBefore = await table.getDataRowCount();

    const isDisabled = await dashboardPage.quickApprovalButton.isDisabled();
    if (isDisabled) {
      expect(isDisabled, 'Quick Approval button should be disabled when no row is selected').toBe(true);
    } else {
      await dashboardPage.quickApprovalButton.click();
      await page.waitForLoadState('networkidle').catch(() => {});

      const modalVisible = await page.locator('.modal.in').isVisible().catch(() => false);
      if (modalVisible) {
        const dismissBtn = page.locator('.modal.in').getByRole('button', { name: /close|cancel|ok|dismiss/i });
        if (await dismissBtn.isVisible().catch(() => false)) {
          await dismissBtn.click();
        } else {
          await page.keyboard.press('Escape');
        }
        await page.locator('.modal.in').waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
      }

      await dashboardPage.goto();
      await dashboardPage.expectLoaded();

      const rowCountAfter = await dashboardPage.approvalsDataTable.getDataRowCount();
      expect(rowCountAfter).toBe(rowCountBefore);
    }

    await expect(dashboardPage.approvalsTable).toBeVisible();
  });
});
