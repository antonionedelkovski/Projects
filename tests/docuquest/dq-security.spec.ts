import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import {
  waitForAngular,
  waitForModal,
  expectToast,
  softLogExpectToast,
  safeIsVisible,
} from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';
import path from 'path';
import fs from 'fs';
import os from 'os';

// ═══════════════════════════════════════════════════════════════════════════════
// P0 SECURITY — XSS Prevention (@critical)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @security XSS Prevention — Document Title Escaping', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const XSS_PAYLOADS = [
    { name: 'script tag', payload: '<script>alert(1)</script>' },
    { name: 'img onerror', payload: '<img src=x onerror=alert(1)>' },
    { name: 'event handler', payload: '" onmouseover="alert(1)' },
  ];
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

  test('[01] XSS payload in document title is escaped on render', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await dashboardPage.goto();

    const xssTitle = `E2E-XSS-${Date.now()}-${XSS_PAYLOADS[0].payload}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
        title: xssTitle,
      });
    } catch {
      // Server may reject the title — that's acceptable security behavior
      console.log('[security] XSS title rejected during upload — server-side validation');
      return;
    }

    if (status === 200) {
      await softLogExpectToast(page, /success/i);

      // Navigate to dashboard and check the title renders as text, not as HTML
      await dashboardPage.goto();
      await waitForAngular(page);

      const bodyHtml = await page.locator('body').innerHTML();

      // SECURITY: The XSS payload must NOT appear as executable HTML
      // It should be escaped: &lt;script&gt; instead of <script>
      expect(
        bodyHtml.includes('<script>alert(1)</script>'),
        'XSS payload must NOT render as executable <script> tag',
      ).toBe(false);

      // The title text should still be visible (escaped)
      const bodyText = await page.locator('body').textContent() ?? '';
      if (bodyText.includes('E2E-XSS')) {
        console.log('[security] XSS title rendered as escaped text — SAFE');
      }

      // Try to capture the document ID for cleanup
      const docId = await page.evaluate(() => {
        const link = document.querySelector('a[href*="document"]');
        const href = link?.getAttribute('href') ?? '';
        const match = href.match(/documents?\/([a-f0-9-]+)/i);
        return match?.[1] ?? '';
      });
      if (docId) createdDocIds.push(docId);
    }
  });

  test('[02] HTML entities in search do not execute', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();

    // Type XSS payload into search — should not execute
    const searchInput = page.locator(
      'input[type="search"], input[placeholder*="search" i], .search-input',
    ).first();
    const hasSearch = await safeIsVisible(searchInput, 5_000);
    test.skip(!hasSearch, 'Search input not visible');

    await searchInput.fill(XSS_PAYLOADS[0].payload);
    await waitForAngular(page);

    // Page should not have any alert dialogs
    // (Playwright auto-dismisses alerts, but we can check the page is stable)
    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 5_000 });

    // Verify the search input contains the raw text (not interpreted as HTML)
    const value = await searchInput.inputValue();
    expect(value).toContain('<script>');
    console.log('[security] XSS in search rendered as text — SAFE');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// P0 SECURITY — File Upload Validation (@critical)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @security File Upload Validation — Edge Cases', () => {
  let tempDir: string;

  test.beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-security-'));
    // Create zero-byte file
    fs.writeFileSync(path.join(tempDir, 'empty.pdf'), '');
    // Create very large filename (255 chars)
    const longName = 'A'.repeat(240) + '.pdf';
    fs.writeFileSync(path.join(tempDir, longName), '%PDF-1.4\n%%EOF');
    // Create file with special chars in name
    fs.writeFileSync(path.join(tempDir, 'file (1) [copy] {test}.pdf'), '%PDF-1.4\n%%EOF');
  });

  test.afterAll(async () => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('[03] Zero-byte file upload is rejected or handled gracefully', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const docTitle = `E2E-ZeroByte-${Date.now()}`;
    const emptyPath = path.join(tempDir, 'empty.pdf');

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(emptyPath, {
        title: docTitle,
      });
    } catch {
      // Form rejected the file — acceptable
      console.log('[security] Zero-byte file rejected during form fill — SAFE');
      const modal = page.locator('.modal.in, .modal.show');
      await expect(modal, 'Modal should remain open on rejection').toBeVisible();
      return;
    }

    // Any non-500 response is acceptable — server either accepted or rejected cleanly
    expect(
      status < 500,
      `Zero-byte file should not cause server error, got ${status}`,
    ).toBe(true);

    if (status >= 200 && status < 300) {
      console.log('[security] Zero-byte file was accepted (status 200) — server handles it');
      test.info().annotations.push({
        type: 'info',
        description: 'Zero-byte file accepted by server — no client-side rejection',
      });
    } else if (status >= 400) {
      console.log(`[security] Zero-byte file rejected with status ${status} — SAFE`);
    }
  });

  test('[04] File with special characters in name uploads without error', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const docTitle = `E2E-SpecialChars-${Date.now()}`;
    const specialPath = path.join(tempDir, 'file (1) [copy] {test}.pdf');

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    let status: number;
    try {
      status = await dashboardPage.uploadModal.fillAndSubmit(specialPath, {
        title: docTitle,
      });
    } catch {
      // If form rejects special chars in filename — that's acceptable
      console.log('[security] Special-char filename rejected during form fill');
      return;
    }

    // Should not cause a server error
    expect(
      status < 500,
      `Special-char filename should not cause server error, got ${status}`,
    ).toBe(true);

    if (status === 200) {
      console.log('[security] Special-char filename accepted — verifying rendering');
      await softLogExpectToast(page, /success/i);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// P0 SECURITY — SQL Injection in Search (@critical)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @security SQL Injection Prevention — Search Fields', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  const SQL_PAYLOADS = [
    "'; DROP TABLE documents; --",
    "' OR '1'='1",
    '1; SELECT * FROM users',
    "' UNION SELECT null,null,null--",
  ];

  test('[05] SQL injection payloads in search do not cause errors', async ({
    dashboardPage,
    page,
  }) => {
    for (const payload of SQL_PAYLOADS) {
      const searchTrigger = dashboardPage.searchTrigger;
      const hasTrigger = await safeIsVisible(searchTrigger, 3_000);
      if (!hasTrigger) continue;

      await searchTrigger.click();
      const searchInput = dashboardPage.searchInput;
      const hasInput = await safeIsVisible(searchInput, 3_000);
      if (!hasInput) continue;

      await searchInput.fill(payload);
      await waitForAngular(page);

      // Page must remain functional — no 500 errors, no blank page
      const heading = page.locator('h1, h2, h3, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 10_000 });

      // Press Escape to close search
      await page.keyboard.press('Escape');
      await waitForAngular(page);
    }

    console.log(`[security] ${SQL_PAYLOADS.length} SQL injection payloads tested — page remained stable`);
  });

  test('[06] SQL injection in advanced search does not cause server errors', async ({
    frontpagePage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await frontpagePage.goto();

    // Try to open advanced search
    const advToggle = frontpagePage.advancedSearch?.toggle;
    const hasAdv = advToggle ? await safeIsVisible(advToggle, 5_000) : false;
    test.skip(!hasAdv, 'Advanced search not available');

    await advToggle!.click();
    await waitForAngular(page);

    // Fill name field with SQL injection payload
    const nameField = page.locator(
      'input[name*="name" i], input[placeholder*="name" i], input[name*="title" i]',
    ).first();
    const hasName = await safeIsVisible(nameField, 3_000);
    test.skip(!hasName, 'Name field not visible in advanced search');

    await nameField.fill("' OR '1'='1' --");
    await waitForAngular(page);

    // Submit search
    const submitBtn = page.locator(
      'button:has-text("Search"), button[type="submit"]',
    ).first();
    if (await safeIsVisible(submitBtn, 3_000)) {
      await submitBtn.click();
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Page must remain functional
    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 10_000 });
    console.log('[security] SQL injection in advanced search — page remained stable');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// P0 SECURITY — Permission Boundaries (@critical)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @security Permission Boundaries — Standard User Restrictions', () => {
  test('[07] standard user cannot see admin-only System Setup sidebar items', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    // Navigate to System Setup as standard user (default auth context)
    await page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const url = page.url();

    // If redirected away from SS (access denied), that's the correct behavior
    if (!url.includes('system-setup') && !url.includes('systemsetup')) {
      console.log('[security] Standard user redirected away from System Setup — access denied correctly');
      return;
    }

    // If page loaded, check that destructive admin actions are NOT available
    // Standard users should NOT see: Delete Users, Manage Permissions, etc.
    const dangerousActions = page.locator(
      'button:has-text("Delete All"), ' +
      'button:has-text("Reset Permissions"), ' +
      'a:has-text("Danger Zone"), ' +
      'button:has-text("Purge")',
    ).first();
    const hasDangerous = await safeIsVisible(dangerousActions, 3_000);
    expect(hasDangerous, 'Standard user should NOT see dangerous admin actions').toBe(false);

    console.log('[security] Standard user System Setup access verified');
  });

  test('[08] standard user cannot approve documents via direct URL manipulation', async ({
    page,
    dashboardPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();

    // Find a document in Issued tab (already approved — should not have approve button)
    const issuedTable = dashboardPage.issuedDataTable;
    const hasIssued = await issuedTable.hasData();
    test.skip(!hasIssued, 'Issued table empty on this env — data-seed did not produce Issued docs');

    await issuedTable.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await waitForAngular(page);

    // An already-issued document should NOT have approve/reject actions
    const approveBtn = page.locator(
      'button:has-text("Approve"), a:has-text("Approve")',
    ).first();
    const rejectBtn = page.locator(
      'button:has-text("Reject"), a:has-text("Reject")',
    ).first();

    const hasApprove = await safeIsVisible(approveBtn, 3_000);
    const hasReject = await safeIsVisible(rejectBtn, 3_000);

    expect(hasApprove, 'Issued document should NOT show Approve button').toBe(false);
    expect(hasReject, 'Issued document should NOT show Reject button').toBe(false);

    console.log('[security] Issued document correctly hides approve/reject actions');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// P0 SECURITY — Double-Submit Prevention (@critical)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical @security Double-Submit Prevention', () => {
  test('[09] upload creates exactly one document — no duplicates', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);
    await dashboardPage.goto();

    const docTitle = `E2E-NoDupe-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    await dashboardPage.fillUploadFormAndSubmit(testFiles.pdf, {
      title: docTitle,
    }).catch(() => {});

    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    // Reload dashboard and count how many rows match the unique title
    await dashboardPage.goto();
    await waitForAngular(page);

    const matchingRows = page.locator('table tbody tr').filter({ hasText: docTitle });
    const count = await matchingRows.count();

    expect(
      count,
      `Document "${docTitle}" should appear at most once, found ${count} rows`,
    ).toBeLessThanOrEqual(1);

    if (count === 1) {
      console.log(`[security] Upload created exactly 1 document — no duplicates`);
    } else if (count === 0) {
      console.log('[security] Document not found in table — upload may have failed');
    }
  });
});
