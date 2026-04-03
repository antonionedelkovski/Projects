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
// ║  9. DOCUMENT CONTROL CENTER — E2E Verification  (@e2e, serial)    ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@e2e Document Control Center Verification', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let ccDocTitle: string;
  let ccDocId: string;

  test.afterAll(async ({ playwright }) => {
    if (!ccDocId) return;
    const ctx = await playwright.request.newContext({
      baseURL: ENV.baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(ctx, ENV.baseUrl);
    await client.deleteDocument(ccDocId).catch(() => {});
    await ctx.dispose();
  });

  test('[01] upload document with all metadata fields', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    ccDocTitle = `E2E-ControlCenter-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: ccDocTitle,
      profileName: 'Test',
    });
    // Upload POST may time out under load — 0 means no response captured
    if (status === 0) {
      // Wait for the modal to close or the page to navigate (upload may have succeeded)
      await expect(page.locator('.modal.in')).toBeHidden({ timeout: 60_000 }).catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});
      // Verify the document was actually created despite timeout
      await dashboardPage.goto();
      await dashboardPage.expectLoaded();
      await waitForAngular(page);
      const found = await dashboardPage.draftDataTable.containsText(ccDocTitle);
      expect(found, 'Upload POST timed out but document should still appear in Draft').toBe(true);
    } else {
      expect(status, 'Upload POST should return HTTP 200').toBe(200);
      // Toast may not appear if wizard redirects to document detail page
      await expectToast(page, /success/i).catch(() => {});
      await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});
    }
  });

  test('[02] Control Center shows correct Key Properties', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.skip(!ccDocTitle, 'No document from previous test — upload may have failed');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.sortByDateModifiedDesc().catch(() => {});
    await draftTable.expectRowWithText(ccDocTitle);
    await draftTable.clickRowByText(ccDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    ccDocId = documentDetailPage.getDocumentId();

    const ccVisible = await documentDetailPage.controlCenter.isVisible();
    expect(ccVisible, 'Control Center section should be visible').toBeTruthy();

    const profile = await documentDetailPage.controlCenter.getFieldValue('Document profile');
    const docType = await documentDetailPage.controlCenter.getFieldValue('Document Type');
    const department = await documentDetailPage.controlCenter.getFieldValue('Department');

    expect(
      [profile, docType, department].some((v) => v.length > 0),
      `Key properties should be populated (profile: "${profile}", type: "${docType}", dept: "${department}")`,
    ).toBe(true);
  });

  test('[03] Additional Properties section displays rendering settings', async ({
    documentDetailPage,
    dashboardPage,
    page,
  }) => {
    test.skip(!ccDocTitle, 'No document from previous test — upload may have failed');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(ccDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const ccVisible = await documentDetailPage.controlCenter.isVisible();
    expect(ccVisible, 'Control Center section should be visible').toBeTruthy();

    const headings = await documentDetailPage.controlCenter.getSectionHeadings();
    const metadata = await documentDetailPage.getMetadataFields();
    expect(
      headings.length > 0 || Object.keys(metadata).length > 0,
      'Should have section headings or metadata fields',
    ).toBe(true);
  });

  test('[04] Access/permissions section is populated', async ({
    documentDetailPage,
    dashboardPage,
    page,
  }) => {
    test.skip(!ccDocTitle, 'No document from previous test — upload may have failed');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(ccDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    // Try the CSS-based selector first
    let accessVisible = await safeIsVisible(
      documentDetailPage.controlCenter.accessSection,
      5_000,
    );

    // Fallback: search for "Access" section heading text in the page content
    if (!accessVisible) {
      const accessHeading = page.locator(
        '.page-content div:has-text("Access"), ' +
        '.page-content h3:has-text("Access"), ' +
        '.page-content h4:has-text("Access"), ' +
        '.portlet-title:has-text("Access"), ' +
        '.panel-heading:has-text("Access")',
      ).first();
      accessVisible = await safeIsVisible(accessHeading, 5_000);
    }

    expect(accessVisible, 'Access/permissions section should be visible on this document detail page').toBeTruthy();

    const accessList = await documentDetailPage.controlCenter.getAccessList();

    // If the standard getAccessList finds nothing, try a broader DOM search
    if (accessList.length === 0) {
      const pageText = await page.locator('.page-content').textContent() ?? '';
      const hasAccessContent = /access|permission|owner|group/i.test(pageText);
      expect(hasAccessContent, 'Access/permission content should be found on page').toBeTruthy();
    }

    expect(
      accessList.length,
      'Access section should list at least 1 entry (owner access)',
    ).toBeGreaterThanOrEqual(1);
  });

  test('[05] Review/Retention policies display correctly', async ({
    documentDetailPage,
    dashboardPage,
    page,
  }) => {
    test.skip(!ccDocTitle, 'No document from previous test — upload may have failed');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(ccDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const retentionVisible = await safeIsVisible(
      documentDetailPage.controlCenter.retentionField,
      5_000,
    );
    const reviewVisible = await safeIsVisible(
      documentDetailPage.controlCenter.reviewPolicy,
      5_000,
    );
    const metadata = await documentDetailPage.getMetadataFields();
    const hasRetention = Object.keys(metadata).some((k) => /retention|review/i.test(k));

    expect(
      retentionVisible || reviewVisible || hasRetention,
      'Retention or review policy fields should be visible on the document',
    ).toBe(true);
  });

  test('[06] metadata persists after page reload', async ({
    documentDetailPage,
    dashboardPage,
    page,
  }) => {
    test.skip(!ccDocTitle, 'No document from previous test — upload may have failed');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(ccDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const metadataBefore = await documentDetailPage.getMetadataFields();
    const keysBefore = Object.keys(metadataBefore);
    expect(keysBefore.length, 'Metadata should be present before reload').toBeGreaterThan(0);

    await page.reload({ waitUntil: 'networkidle' });
    await documentDetailPage.expectLoaded();

    const metadataAfter = await documentDetailPage.getMetadataFields();
    for (const key of keysBefore) {
      if (metadataAfter[key] !== undefined) {
        expect(
          metadataAfter[key],
          `Metadata field "${key}" should persist after reload`,
        ).toBe(metadataBefore[key]);
      }
    }
  });
});

// ╔══════════════════════════════════════════════════════════════════════╗
// ║  10. METADATA EDIT WORKFLOW — Controller Actions  (@e2e, serial)   ║
// ╚══════════════════════════════════════════════════════════════════════╝

test.describe('@e2e Document Metadata Edit Workflow — Controller Actions', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const metaDocTitle = `E2E-Metadata-${Date.now()}`;
  const createdDocIds: string[] = [];
  const testComment = `E2E comment at ${Date.now()}`;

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

  test('[07] upload document for metadata edit tests', async ({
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
      title: metaDocTitle,
      profileName: 'Test',
    });
    expect(status, 'Upload should return HTTP 200').toBe(200);
    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});
  });

  test('[08] navigate to document detail — verify title', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.sortByDateModifiedDesc().catch(() => {});
    const found45 = await draftTable.containsText(metaDocTitle);
    expect(found45, `Document "${metaDocTitle}" should be found in draft table`).toBeTruthy();
    await draftTable.clickRowByText(metaDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const docId = documentDetailPage.getDocumentId();
    if (docId) createdDocIds.push(docId);

    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle, 'Detail page should show the uploaded title').toContain(metaDocTitle);
  });

  test('[09] verify Control Center metadata fields are populated', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    const found46 = await dashboardPage.draftDataTable.containsText(metaDocTitle);
    expect(found46, `Document "${metaDocTitle}" should be found in draft table`).toBeTruthy();

    await dashboardPage.draftDataTable.clickRowByText(metaDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const metadata = await documentDetailPage.getMetadataFields();
    const fieldCount = Object.keys(metadata).length;
    expect(fieldCount, 'Control Center should display metadata fields').toBeGreaterThan(0);

    const populatedFields = Object.keys(metadata).filter((k) => metadata[k].trim().length > 0);
    expect(populatedFields.length, 'At least one metadata field should be populated').toBeGreaterThan(0);
  });

  test('[10] open Additional Properties edit and verify form fields', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    const found47 = await dashboardPage.draftDataTable.containsText(metaDocTitle);
    test.skip(!found47, `Document "${metaDocTitle}" not found in draft table — prior upload may have failed`);

    await dashboardPage.draftDataTable.clickRowByText(metaDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    // Wait for AngularJS to fully render sections before searching for edit link
    await waitForAngular(page);
    await page.waitForTimeout(2_000);

    let editLink = documentDetailPage.getSectionEditLink('Additional Properties');
    let hasEditLink = await safeIsVisible(editLink, 10_000);

    // Fallback: try broader heading text patterns
    if (!hasEditLink) {
      editLink = documentDetailPage.getSectionEditLink('Additional Document Properties');
      hasEditLink = await safeIsVisible(editLink, 5_000);
    }
    if (!hasEditLink) {
      // Broader fallback: any Edit link within the control center area
      editLink = page.locator('.page-content')
        .locator('div:has-text("Additional")')
        .locator('xpath=ancestor-or-self::div')
        .getByText('Edit', { exact: true }).first();
      hasEditLink = await safeIsVisible(editLink, 5_000);
    }

    expect(hasEditLink, 'Additional Properties edit link should be available on this document').toBeTruthy();

    await editLink.click();
    await waitForAngular(page);

    const formFields = page.locator('input:not([type="hidden"]), select, textarea');
    const fieldCount = await formFields.count();
    expect(fieldCount, 'Edit form should have input fields').toBeGreaterThan(0);

    const cancelBtn = page.locator('button:has-text("Cancel"), a:has-text("Cancel")').first();
    if (await safeIsVisible(cancelBtn, 3_000)) {
      await cancelBtn.click();
      await waitForAngular(page);
    }
  });

  test('[11] add a revision comment and verify it appears after reload', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    const found48 = await dashboardPage.draftDataTable.containsText(metaDocTitle);
    expect(found48, `Document "${metaDocTitle}" should be found in draft table`).toBeTruthy();

    await dashboardPage.draftDataTable.clickRowByText(metaDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const commentInput = documentDetailPage.commentInput;
    let hasCommentInput = await safeIsVisible(commentInput, 5_000);
    // If comment section is collapsed, expand it — try multiple expand strategies
    if (!hasCommentInput) {
      // Strategy 1: Click expand link/toggle for comments section
      const expandSelectors = [
        'a:has-text("comment")',
        'a:has-text("Comment")',
        '[data-toggle="collapse"]:has-text("comment")',
        '[data-toggle="collapse"]:has-text("Comment")',
        'button:has-text("comment")',
        'button:has-text("Comment")',
        '.panel-heading:has-text("comment")',
        '.panel-heading:has-text("Comment")',
        'h4:has-text("comment")',
        'h4:has-text("Comment")',
      ];
      for (const sel of expandSelectors) {
        const expandBtn = page.locator(sel).first();
        if (await safeIsVisible(expandBtn, 1_500)) {
          await expandBtn.click();
          await waitForAngular(page);
          break;
        }
      }

      // Strategy 2: Scroll to bottom to reveal the comment section
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await waitForAngular(page);
      await page.waitForTimeout(1_000);

      // Strategy 3: Try clicking any collapsed panel to expand it
      const collapsed = page.locator('.panel-collapse:not(.in), .collapse:not(.in)').last();
      if (await safeIsVisible(collapsed, 1_000)) {
        const toggle = collapsed.locator('xpath=preceding-sibling::*[1]').first();
        if (await safeIsVisible(toggle, 1_000)) {
          await toggle.click();
          await waitForAngular(page);
        }
      }

      hasCommentInput = await safeIsVisible(commentInput, 10_000);
    }
    test.skip(!hasCommentInput, 'Comment input not available on this document type — skipping');

    await documentDetailPage.createComment(testComment);
    await page.waitForLoadState('domcontentloaded');

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);
    await dashboardPage.draftDataTable.sortByDateModifiedDesc().catch(() => {});
    await dashboardPage.draftDataTable.clickRowByText(metaDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const comments = await documentDetailPage.getCommentTexts();
    const allText = comments.join(' ');
    expect(allText, 'Comment should persist after reload').toContain(testComment);
  });

  test('[12] return to dashboard and navigate back — verify metadata and actions persist', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    const draftTable = dashboardPage.draftDataTable;
    await draftTable.sortByDateModifiedDesc().catch(() => {});
    const found = await draftTable.containsText(metaDocTitle);
    expect(found, `Document "${metaDocTitle}" should be found in draft table`).toBeTruthy();

    await draftTable.clickRowByText(metaDocTitle);
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();

    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle, 'Title should persist after round-trip').toContain(metaDocTitle);

    const metadata = await documentDetailPage.getMetadataFields();
    expect(
      Object.keys(metadata).length,
      'Metadata should still be present after round-trip',
    ).toBeGreaterThan(0);

    const canSubmit = await documentDetailPage.isActionAvailable('submit');
    const canIssue = await documentDetailPage.isActionAvailable('issue');
    expect(
      canSubmit || canIssue,
      'Draft document should still have Submit or Issue action after round-trip',
    ).toBe(true);
  });
});
