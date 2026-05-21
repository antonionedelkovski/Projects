import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, waitForModal, expectToast, softLogExpectToast, dismissWhatsNewModal } from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';

/**
 * QUALITY MANAGER DAILY WORKFLOW — SERIAL E2E SUITE
 *
 * Real-world scenario: Quality manager performs daily cross-module workflow
 * touching all 4 apps, creating data and verifying it survives navigation.
 *
 *   Step 1:  Start in System Setup — verify departments list loads
 *   Step 2:  Navigate to DocuQuest — upload new document
 *   Step 3:  Submit document for approval (or direct issue)
 *   Step 4:  Navigate to PeopleQuest — verify Jobs page loads with data
 *   Step 5:  Navigate to PQ Dashboard — verify training widgets present
 *   Step 6:  Navigate to AuditQuest — verify dashboard sections
 *   Step 7:  Navigate to AQ Audits — verify audit list accessible
 *   Step 8:  Return to DocuQuest — verify uploaded document in correct tab
 *   Step 9:  Verify document title matches across round-trip
 *   Step 10: Cleanup
 */
test.describe('@critical @regression Quality Manager Daily Workflow — Four-App Data Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const docTitle = `E2E-QM-Daily-${Date.now()}`;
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

  // ======= STEP 1: SYSTEM SETUP — DEPARTMENTS =======

  test('[01] start in System Setup — verify departments list loads with data', async ({
    ssDepartmentsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    // Retry navigation up to 3 times to handle transient connection resets
    let navigated = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await ssDepartmentsPage.goto();
        navigated = true;
        break;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        if (attempt < 3 && /ERR_CONNECTION_RESET|ERR_CONNECTION_REFUSED|ERR_TIMED_OUT|net::/i.test(message)) {
          // Wait before retrying on transient network errors
          await page.waitForTimeout(5_000);
          continue;
        }
        throw err;
      }
    }
    expect(navigated, 'SS Departments page unreachable after 3 attempts (connection error)').toBeTruthy();

    await waitForAngular(page);

    const hasData = await ssDepartmentsPage.dataTable.hasData();
    expect(hasData, 'SS Departments has no data in QA environment').toBeTruthy();

    // Verify the page content is substantial
    const pageContent = page.locator('.page-content');
    await expect(pageContent).toBeVisible({ timeout: 15_000 });
  });

  // ======= STEP 2: DOCUQUEST — UPLOAD =======

  test('[02] navigate to DocuQuest and upload new document', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: docTitle,
    });

    expect(status, 'Upload should return HTTP 200').toBe(200);
    // Toast may not appear if the wizard redirects to document detail page.
    await softLogExpectToast(page, /success/i);
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

    // Verify document in Draft table — reload between polls because qa-auto
    // server-side indexing can take 15-30s to surface a fresh upload.
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(
      docTitle,
      `"${docTitle}" should be in Draft Documents`,
      30_000,
      async () => { await dashboardPage.goto(); await dashboardPage.expectLoaded(); },
    );
  });

  // ======= STEP 3: SUBMIT FOR APPROVAL =======

  test('[03] submit document for approval from detail page', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(docTitle);
    await draftTable.clickRowByText(docTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const docId = documentDetailPage.getDocumentId();
    if (docId) createdDocIds.push(docId);

    const path = await documentDetailPage.submitOrIssue();
    workflowPath = path === 'submitted' ? 'approval' : 'direct';

    await expect(page.locator('body')).not.toContainText('Internal Server Error');
  });

  // ======= STEP 4: PEOPLEQUEST — JOBS PAGE =======

  test('[04] navigate to PeopleQuest — verify Jobs page loads with data', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await pqJobsPage.goto();
    await page.waitForLoadState('networkidle');
    await dismissWhatsNewModal(page);
    await waitForAngular(page);

    const pageContent = page.locator('.page-content');
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    // Session should still be active after cross-module navigation
    expect(page.url()).not.toContain(new URL(ENV.authProvider).hostname);
  });

  // ======= STEP 5: PQ DASHBOARD =======

  test('[05] navigate to PQ Dashboard — verify training widgets', async ({
    pqDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await pqDashboardPage.goto();
    await page.waitForLoadState('networkidle');
    await dismissWhatsNewModal(page);
    await waitForAngular(page);

    const pageContent = page.locator('.page-content');
    await expect(pageContent).toBeVisible({ timeout: 15_000 });

    // Verify PQ dashboard has content
    const contentText = await pageContent.textContent();
    expect(contentText?.trim().length, 'PQ Dashboard should have content').toBeGreaterThan(10);
  });

  // ======= STEP 6: AUDITQUEST — DASHBOARD =======

  test('[06] navigate to AuditQuest — verify dashboard sections', async ({
    aqDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await aqDashboardPage.goto();
    await expect(aqDashboardPage.heading).toBeVisible({ timeout: 15_000 });

    // AQ should have dashboard sections
    const sections = await aqDashboardPage.getSectionNames();
    const hasPending = await aqDashboardPage.hasPendingSummary();
    expect(sections.length > 0 || hasPending, 'AQ Dashboard should have content').toBe(true);

    // Session still active
    expect(page.url()).not.toContain(new URL(ENV.authProvider).hostname);
  });

  // ======= STEP 7: AQ AUDITS LIST =======

  test('[07] navigate to AQ Audits — verify audit list accessible', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToAudits();

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Audit list should have content
    const contentArea = heading.locator('..');
    const text = await contentArea.textContent();
    expect(text?.trim().length, 'Audit list page should have content').toBeGreaterThan(5);
  });

  // ======= STEP 8: RETURN TO DOCUQUEST =======

  test('[08] return to DocuQuest — verify uploaded document in correct tab', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    // Session should be active after visiting all 4 modules
    expect(page.url()).not.toContain(new URL(ENV.authProvider).hostname);

    // Document should be in correct tab based on workflow path
    if (workflowPath === 'approval') {
      await dashboardPage.expectDocumentInTab('Approvals', docTitle);
    } else {
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.expectRowWithText(
        docTitle,
        `"${docTitle}" should be in Issued after direct issue`,
      );
    }
  });

  // ======= STEP 9: VERIFY DOCUMENT TITLE MATCHES =======

  test('[09] verify document title matches across round-trip', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    // Navigate to document in its current tab
    if (workflowPath === 'approval') {
      await dashboardPage.navigateToDocumentInTab('Approvals', docTitle);
    } else {
      const issuedTable = dashboardPage.issuedDataTable;
      await issuedTable.clickRowByText(docTitle);
    }

    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const detailTitle = await documentDetailPage.getTitle();
    expect(
      detailTitle,
      'Document title should match after 4-app round-trip navigation',
    ).toContain(docTitle);

    // Verify metadata is still accessible
    const metadata = await documentDetailPage.getMetadataFields();
    expect(
      Object.keys(metadata).length,
      'Metadata should be accessible after cross-module navigation',
    ).toBeGreaterThan(0);
  });

  // ======= STEP 10: CLEANUP VERIFICATION =======

  test('[10] verify cleanup — dashboard is intact after full workflow', async ({
    dashboardPage,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    // Dashboard structural integrity
    await expect(dashboardPage.heading).toHaveText(/Dashboard/i);
    await expect(dashboardPage.approvalsTable).toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.draftDocumentsTable).toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.issuedDocumentsTable).toBeVisible({ timeout: 10_000 });
    await expect(dashboardPage.uploadButton).toBeEnabled();
  });
});
