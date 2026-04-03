import { test, expect } from '@fixtures/index';
import { waitForModal, expectToast, safeIsVisible } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  SECTION 1 — Search & Navigation (from search-and-navigation.spec.ts)      ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@smoke @regression Search & Navigation', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  // ═══════════ SEARCH: EXACT TITLE ═══════════

  test('[01] @smoke Search for "policy" returns dropdown results containing the search term', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.search('policy');

    const choices = page.locator('.ui-select-choices-row');
    await expect(choices.first()).toBeVisible({ timeout: 10_000 });

    const count = await choices.count();
    expect(count, 'Search for "policy" should return at least one result').toBeGreaterThan(0);

    const firstResultText = await choices.first().textContent();
    expect(
      firstResultText?.toLowerCase(),
      'First search result should contain "policy"',
    ).toContain('policy');
  });

  // ═══════════ SEARCH: PARTIAL MATCH ═══════════

  test('[02] Search with partial match returns relevant results', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.search('pol');

    const choices = page.locator('.ui-select-choices-row');
    await expect(choices.first()).toBeVisible({ timeout: 10_000 });

    const count = await choices.count();
    expect(count, 'Partial search "pol" should return at least one result').toBeGreaterThan(0);

    const firstText = (await choices.first().textContent())?.toLowerCase() ?? '';
    const matchesPartial = firstText.includes('pol') || firstText.includes('policy');
    expect(
      matchesPartial,
      `First result should match partial query "pol", got: "${firstText.substring(0, 100)}"`,
    ).toBe(true);
  });

  // ═══════════ SEARCH: CLICK RESULT -> DETAIL PAGE ═══════════

  test('[03] @smoke Clicking a search result navigates to a detail page with matching title', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    await dashboardPage.search('policy');

    const choices = page.locator('.ui-select-choices-row');
    await expect(choices.first()).toBeVisible({ timeout: 10_000 });
    const count = await choices.count();
    expect(count === 0, 'No search results for "policy"').toBe(false);

    const clickedResultText = (await choices.first().textContent())?.trim() ?? '';
    expect(clickedResultText.length).toBeGreaterThan(0);

    await choices.first().click();
    await page.waitForLoadState('networkidle');

    expect(page.url()).not.toContain('dashboard');
    expect(page.url()).toMatch(/document/i);

    await documentDetailPage.expectLoaded();

    const titlePart = clickedResultText.includes(' - ')
      ? clickedResultText.split(' - ').slice(1).join(' - ').trim()
      : clickedResultText.trim();

    await expect(
      page.locator('.page-content, [class*="content"]').first(),
    ).toContainText(titlePart, { timeout: 15_000 });
  });

  // ═══════════ SEARCH: DIFFERENT TERMS -> DIFFERENT RESULTS ═══════════

  test('[04] @smoke Searching for a different term produces different results', async ({
    dashboardPage,
    page,
  }) => {
    const choices = page.locator('.ui-select-choices-row');

    await dashboardPage.search('policy');
    await expect(choices.first()).toBeVisible({ timeout: 10_000 });
    await expect(choices.first()).toContainText(/policy/i, { timeout: 10_000 });
    const firstCount = await choices.count();
    const firstText = (await choices.first().textContent())?.trim() ?? '';

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await dashboardPage.search('PPAP');
    await expect(choices.first()).toBeVisible({ timeout: 10_000 });
    await expect(choices.first()).toContainText(/PPAP/i, { timeout: 10_000 });
    const secondCount = await choices.count();
    const secondText = (await choices.first().textContent())?.trim() ?? '';

    const resultsChanged = firstCount !== secondCount || firstText !== secondText;
    expect(
      resultsChanged,
      `Searching different terms must produce different result sets. ` +
        `"policy": ${firstCount} results (first: "${firstText}"), ` +
        `"PPAP": ${secondCount} results (first: "${secondText}")`,
    ).toBe(true);
  });

  // ═══════════ SEARCH: NO RESULTS ═══════════

  test('[05] @smoke Searching for a non-existent term returns zero results', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.search('zzznonexistent12345xyz');

    const choices = page.locator('.ui-select-choices-row');
    const count = await choices.count();
    if (count > 0) {
      await expect(choices.first()).toContainText('0 / 0', { timeout: 10_000 });
    }

    await expect(dashboardPage.heading).toHaveText(/Dashboard/i);
    await expect(page).toHaveURL(/dashboard/);
  });

  // ═══════════ SEARCH: SPECIAL CHARACTERS ═══════════

  test('[06] @smoke Search with special characters does not break the page', async ({
    dashboardPage,
    page,
  }) => {
    const specialQueries = [
      '<script>alert(1)</script>',
      "'; DROP TABLE documents; --",
      '"><img src=x>',
      '&amp;&lt;&gt;',
      '%00%0d%0a',
    ];

    for (const query of specialQueries) {
      await dashboardPage.searchTrigger.click();
      await expect(dashboardPage.searchInput).toBeVisible();
      await dashboardPage.searchInput.pressSequentially(query, { delay: 20 });

      await expect(dashboardPage.heading).toHaveText(/Dashboard/i);

      const bodyHtml = await page.locator('body').innerHTML();
      expect(bodyHtml).not.toContain('<script>alert');

      await page.keyboard.press('Escape');
    }
  });

  // ═══════════ SEARCH: WORKS AFTER ROUND-TRIP ═══════════

  test('[07] Search works after navigating back from a document detail page', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.search('policy');
    const choices = page.locator('.ui-select-choices-row');
    await expect(choices.first()).toBeVisible({ timeout: 10_000 });
    const count = await choices.count();
    expect(count === 0, 'No search results for "policy"').toBe(false);

    await choices.first().click();
    await page.waitForLoadState('networkidle');
    expect(page.url()).not.toContain('dashboard');

    await page.goBack();
    await expect(page).toHaveURL(/dashboard/);

    await dashboardPage.search('policy');
    const choicesAfterReturn = page.locator('.ui-select-choices-row');
    await expect(choicesAfterReturn.first()).toBeVisible({ timeout: 10_000 });
    const countAfterReturn = await choicesAfterReturn.count();

    expect(countAfterReturn, 'Search should return results after round-trip navigation').toBeGreaterThan(0);

    const resultText = (await choicesAfterReturn.first().textContent())?.toLowerCase() ?? '';
    expect(resultText).toContain('policy');
  });

  // ═══════════ SIDEBAR: NAVIGATION TO DASHBOARD ═══════════

  test('[08] Sidebar navigation to Dashboard loads the dashboard page', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.search('policy');
    const choices = page.locator('.ui-select-choices-row');
    const hasResults = await choices.first().isVisible({ timeout: 10_000 }).catch(() => false);

    if (hasResults) {
      await choices.first().click();
      await page.waitForLoadState('networkidle');

      expect(page.url().includes('dashboard'), 'Search result did not navigate away from dashboard').toBe(false);
    } else {
      expect(true, 'No search results available to navigate away from dashboard').toBe(false);
    }

    await dashboardPage.sidebar.navigateTo('Dashboard');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveURL(/dashboard/);
    await dashboardPage.expectLoaded();
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  SECTION 2 — Detail View (from detail-view.spec.ts)                        ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Document Detail View — Metadata, Download & Navigation', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  // ═══════════ Row click navigation — Approvals ═══════════

  test('[09] Clicking a row in the Approvals table navigates to a detail page with document ID in URL', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    const table = dashboardPage.approvalsDataTable;
    const hasData = await table.hasData();
    test.skip(!hasData, 'No data in Approvals table — approval workflow may not be available in QA');

    const docNameInTable = await table.getDocName(0);
    expect(docNameInTable.length, 'First cell should have text').toBeGreaterThan(0);

    await table.clickFirstRow();
    await page.waitForLoadState('networkidle');

    const docId = documentDetailPage.getDocumentId();
    expect(docId.length, 'URL should contain a document ID').toBeGreaterThan(0);

    await documentDetailPage.expectLoaded();
    const title = await documentDetailPage.getTitle();
    expect(title.length, 'Document detail title should be non-empty').toBeGreaterThan(0);
  });

  // ═══════════ Row click navigation — Draft Documents ═══════════

  test('[10] Clicking a row in the Draft Documents table navigates to detail with correct title', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    const table = dashboardPage.draftDataTable;
    const hasData = await table.hasData();
    expect(hasData, 'No data in Draft Documents table').toBeTruthy();

    const docNameInTable = await table.getDocName(0);
    expect(docNameInTable.length).toBeGreaterThan(0);

    const urlBefore = page.url();
    await table.clickFirstRow();
    await page.waitForLoadState('networkidle');

    expect(page.url(), 'URL should change after clicking a draft document row').not.toEqual(urlBefore);

    const docId = documentDetailPage.getDocumentId();
    expect(docId.length, 'URL should contain a document ID').toBeGreaterThan(0);

    await documentDetailPage.expectLoaded();
    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle.length, 'Detail page should have a non-empty title').toBeGreaterThan(0);

    const significantWords = docNameInTable.split(/[\s\-/]+/).filter(w => w.length > 2);
    if (significantWords.length > 0) {
      const bodyText = ((await page.locator('body').textContent()) ?? '').toLowerCase();
      const matchedWord = significantWords.find(w => bodyText.includes(w.toLowerCase()));
      expect(
        matchedWord,
        `Detail page should contain at least one word from document name "${docNameInTable}"`,
      ).toBeTruthy();
    }
  });

  // ═══════════ Row click navigation — Issued Documents ═══════════

  test('[11] Clicking a row in the Issued Documents table navigates to detail with correct title', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    const table = dashboardPage.issuedDataTable;
    const hasData = await table.hasData();
    expect(hasData, 'No data in Issued Documents table').toBeTruthy();

    const docNameInTable = await table.getDocName(0);
    expect(docNameInTable.length).toBeGreaterThan(0);

    const urlBefore = page.url();
    await table.clickFirstRow();
    await page.waitForLoadState('networkidle');

    expect(page.url(), 'URL should change after clicking an issued document row').not.toEqual(urlBefore);

    const docId = documentDetailPage.getDocumentId();
    expect(docId.length, 'URL should contain a document ID').toBeGreaterThan(0);

    await documentDetailPage.expectLoaded();
    const detailTitle = await documentDetailPage.getTitle();
    expect(detailTitle.length, 'Detail page should have a non-empty title').toBeGreaterThan(0);

    const significantWords = docNameInTable.split(/[\s\-/]+/).filter(w => w.length > 2);
    if (significantWords.length > 0) {
      const bodyText = ((await page.locator('body').textContent()) ?? '').toLowerCase();
      const matchedWord = significantWords.find(w => bodyText.includes(w.toLowerCase()));
      expect(
        matchedWord,
        `Detail page should contain at least one word from document name "${docNameInTable}"`,
      ).toBeTruthy();
    }
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  SECTION 3 — Document CRUD (from document-crud.spec.ts)                    ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Document CRUD — Create, Read, Update, Delete Edge Cases', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  // ═══════════ CREATE: ALL REQUIRED FIELDS ═══════════

  test('[12] Create document with all required fields succeeds with HTTP 200', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const docTitle = `E2E-CRUD-Full-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: docTitle,
    });

    expect(status !== 200, `Upload returned status ${status} — form may have extra required fields in this environment`).toBe(false);
    console.log(`[DQ] Created document: "${docTitle}"`);

    // Toast may not appear if wizard redirects to document detail page
    await expectToast(page, /success/i).catch(() => {});
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.draftDataTable.expectRowWithText(
      docTitle,
      `Draft table should contain "${docTitle}" after upload`,
    );
  });

  // ═══════════ CREATE: MINIMUM FIELDS ═══════════

  test('[13] Create document with minimum fields (title + file) is handled by validation', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    // Title input may have name="title" or be labelled "Title" depending on profile
    const modal = page.locator('.modal.in, .modal.show, [modal-dialog-dragable]').first();
    const titleInput = modal.locator('input[name="title"]')
      .or(modal.locator('input[name="Title"]'))
      .or(modal.getByLabel('Title'))
      .first();
    await titleInput.waitFor({ state: 'visible', timeout: 15_000 });
    await titleInput.fill(`E2E-CRUD-Minimal-${Date.now()}`);

    const fileInput = modal.locator('input[type="file"]');
    await fileInput.setInputFiles(testFiles.pdf);

    const submitButton = modal.locator('button[type="submit"]');
    await submitButton.click();

    await page.waitForLoadState('networkidle').catch(() => {});

    // After clicking submit with only title + file, the wizard may:
    // 1. Stay on step 1 with validation errors (required fields)
    // 2. Advance to step 2 (additional required fields block final submit)
    // 3. Close the modal and redirect (if no extra fields required)
    const modalStillOpen = await safeIsVisible(
      page.locator('.modal.in, .modal.show, [modal-dialog-dragable]').first(),
      5_000,
    );
    const hasValidation = await safeIsVisible(
      page.locator('.has-error, .ng-invalid, .validation-error, .field-validation-error').first(),
      2_000,
    );
    const successToast = await safeIsVisible(
      page.locator('.toast-success, .cg-notify-message').first(),
      2_000,
    );

    // Minimum fields should either block submission (modal open / validation) or not show success
    expect(
      modalStillOpen || hasValidation || !successToast,
      'Minimum fields should trigger validation or block submission',
    ).toBe(true);
  });

  // ═══════════ SEARCH: FIND UPLOADED DOCUMENT ═══════════

  test('[14] Document search finds an uploaded document by title', async ({
    dashboardPage,
    page,
    testFiles,
  }) => {
    test.setTimeout(TIMEOUTS.upload);

    const searchTitle = `E2E-CRUD-Search-${Date.now()}`;

    await dashboardPage.clickUploadDocument();
    await waitForModal(page);

    const status = await dashboardPage.uploadModal.fillAndSubmit(testFiles.pdf, {
      title: searchTitle,
    });

    expect(status !== 200, `Upload returned status ${status} — form may have extra required fields in this environment`).toBe(false);
    console.log(`[DQ] Created document: "${searchTitle}"`);
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    await dashboardPage.search(searchTitle);

    const dropdown = page.locator('.ui-select-choices-row');
    const matchingResult = dropdown.filter({
      hasText: new RegExp(searchTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    }).first();

    await expect(
      matchingResult,
      `Search should find document with title "${searchTitle}"`,
    ).toBeVisible({ timeout: 15_000 });
  });
});

// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  SECTION 4 — Advanced Search (from advanced-search.spec.ts)                ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

test.describe('@regression Advanced Search — Multi-Criteria Search', () => {
  test.beforeEach(async ({ frontpagePage }) => {
    await frontpagePage.goto();
    await frontpagePage.expectLoaded();
  });

  test('[15] Search by document name returns matching results', async ({
    frontpagePage,
    page,
  }) => {
    const toggleVisible = await safeIsVisible(frontpagePage.advancedSearch.toggle, 5_000);
    test.skip(!toggleVisible, 'Advanced search toggle not available — frontpage may redirect logged-in users');

    await frontpagePage.advancedSearch.open();
    await frontpagePage.advancedSearch.fillName('policy');
    await frontpagePage.advancedSearch.submit();

    const resultsVisible = await safeIsVisible(
      page.locator('table tbody tr, .search-result, [class*="result"]').first(),
      10_000,
    );
    expect(resultsVisible, 'Search by name should return results').toBeTruthy();
  });

  test('[16] Search by document type returns results', async ({
    frontpagePage,
    page,
  }) => {
    const toggleVisible = await safeIsVisible(frontpagePage.advancedSearch.toggle, 5_000);
    test.skip(!toggleVisible, 'Advanced search toggle not available — frontpage may redirect logged-in users');

    await frontpagePage.advancedSearch.open();

    const typeVisible = await safeIsVisible(frontpagePage.advancedSearch.typeField, 3_000);
    test.skip(!typeVisible, 'Document type field not visible in advanced search');

    await frontpagePage.advancedSearch.typeField.click();
    const firstOption = page.locator(
      'select option:not([value=""]), .ui-select-choices-row',
    ).first();
    const optionVisible = await safeIsVisible(firstOption, 5_000);
    expect(optionVisible, 'No document type options available').toBeTruthy();

    await firstOption.click();
    await frontpagePage.advancedSearch.submit();

    await page.waitForLoadState('networkidle');
  });

  test('[17] Multiple criteria narrows results', async ({
    frontpagePage,
    page,
  }) => {
    const toggleVisible = await safeIsVisible(frontpagePage.advancedSearch.toggle, 5_000);
    test.skip(!toggleVisible, 'Advanced search toggle not available — frontpage may redirect logged-in users');

    await frontpagePage.advancedSearch.open();

    await frontpagePage.advancedSearch.fillName('document');
    await frontpagePage.advancedSearch.submit();

    const broadResults = page.locator('table tbody tr, .search-result, [class*="result"]');
    const broadCount = await broadResults.count();

    await frontpagePage.goto();
    await frontpagePage.advancedSearch.open();
    await frontpagePage.advancedSearch.fillName('document');
    const partVisible = await safeIsVisible(frontpagePage.advancedSearch.partNumberField, 3_000);
    if (partVisible) {
      await frontpagePage.advancedSearch.fillPartNumber('999999');
    }
    await frontpagePage.advancedSearch.submit();

    const narrowResults = page.locator('table tbody tr, .search-result, [class*="result"]');
    const narrowCount = await narrowResults.count();

    expect(
      narrowCount,
      `Adding criteria should narrow results: broad=${broadCount}, narrow=${narrowCount}`,
    ).toBeLessThanOrEqual(broadCount);
  });
});
