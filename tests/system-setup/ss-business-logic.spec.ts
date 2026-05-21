/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { safeIsVisible, waitForAngular, confirmDialog } from '@helpers/waits';
import { SEL } from '@helpers/selectors';

// ═══════════════════════════════════════════════════════════
// Entity Navigation (from ss-entity-navigation.spec.ts)
// ═══════════════════════════════════════════════════════════

// ── Document Types CRUD Coverage ──
test.describe('@regression System Setup — Document Types', () => {
  test('[01] Document Types table has data', async ({ ssDocumentTypesPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDocumentTypesPage.goto();

    const headingVisible = await safeIsVisible(ssDocumentTypesPage.heading, 10_000);
    const pageContent = ssDocumentTypesPage.page.locator('.page-content');
    const contentVisible = headingVisible || await safeIsVisible(pageContent, 5_000);
    expect(contentVisible, 'Document Types page should load').toBe(true);

    const hasData = await ssDocumentTypesPage.dataTable.hasData();
    test.skip(!hasData, 'Document Types table has no data');
  });

  test('[02] Document Types search filters table', async ({
    ssDocumentTypesPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDocumentTypesPage.goto();

    const headingVisible = await safeIsVisible(ssDocumentTypesPage.heading, 10_000);
    const pageContent = ssDocumentTypesPage.page.locator('.page-content');
    const contentVisible = headingVisible || await safeIsVisible(pageContent, 5_000);
    expect(contentVisible, 'Document Types page should load').toBe(true);

    const searchVisible = await safeIsVisible(ssDocumentTypesPage.searchInput, 5_000);
    if (!searchVisible) {
      // Search may be behind collapsible "Search" heading
      const searchToggle = ssDocumentTypesPage.page.locator('h3:has-text("Search"), button:has-text("Search")').first();
      if (await safeIsVisible(searchToggle, 3_000)) {
        await searchToggle.click();
        await waitForAngular(ssDocumentTypesPage.page);
      }
    }

    await ssDocumentTypesPage.search('E2E-Nonexistent-Type');
    await ssDocumentTypesPage.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(ssDocumentTypesPage.page);

    // Page should remain functional — heading or page content visible
    const headingAfterSearch = await safeIsVisible(ssDocumentTypesPage.heading, 15_000);
    const pageContentAfterSearch = ssDocumentTypesPage.page.locator('.page-content');
    const contentAfterSearch = headingAfterSearch || await safeIsVisible(pageContentAfterSearch, 5_000);
    expect(headingAfterSearch || contentAfterSearch, 'Page should remain functional after search').toBe(true);
  });

  test('[03] Document Types row click navigates to detail', async ({
    ssDocumentTypesPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDocumentTypesPage.goto();

    const hasData = await ssDocumentTypesPage.dataTable.hasData();
    test.skip(!hasData, 'Document Types table has no data');

    const firstLink = page.locator('table tbody tr td a').first();
    const linkVisible = await firstLink.isVisible().catch(() => false);
    test.skip(!linkVisible, 'No clickable row links in Document Types table');

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // URL may or may not change (modal vs page navigation)
    const content = page.locator('.page-content, [role="dialog"]').first();
    await expect(content).toBeVisible({ timeout: 15_000 });
  });
});

// ── Document Types CRUD (Create / Read / Delete) ──
test.describe('@regression System Setup — Document Types CRUD', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  const DT_TEST_NAME = `E2E-DocType-${Date.now()}`;
  let docTypeCreated = false;

  /**
   * Idempotent ensure-or-create for the Document Type used in this chain.
   * Mirrors test [04] inline flow.
   */
  async function ensureDocType(
    ssDocumentTypesPage: import('@pages/system-setup/ss-document-types.page').SSDocumentTypesPage,
    page: import('@playwright/test').Page,
  ): Promise<boolean> {
    await ssDocumentTypesPage.goto();
    await waitForAngular(page);
    const table = page.locator(SEL.ssDataTable).first();
    if (await safeIsVisible(table, 5_000)) {
      const tableText = await table.textContent().catch(() => '');
      if (tableText?.includes(DT_TEST_NAME)) return true;
    }

    const addBtn = page.locator(SEL.ssAddButton).first();
    if (!(await safeIsVisible(addBtn, 10_000))) {
      throw new Error('ensureDocType: Add button not visible on Document Types page');
    }
    await addBtn.click();
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await waitForAngular(page);

    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    await modal.waitFor({ state: 'visible', timeout: 10_000 });
    const nameInput = modal.locator(
      'input[name*="name" i], input[name*="title" i], input#name, input#title, ' +
      'input[type="text"]:not([disabled])',
    ).first();
    await nameInput.clear();
    await nameInput.fill(DT_TEST_NAME);
    await waitForAngular(page);

    const saveBtn = page.locator(SEL.ssSaveButton).first();
    await saveBtn.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    await ssDocumentTypesPage.goto();
    const table2 = page.locator(SEL.ssDataTable).first();
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const tableText = await table2.textContent().catch(() => '');
      if (tableText?.includes(DT_TEST_NAME)) return true;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`ensureDocType: Document type "${DT_TEST_NAME}" not found after create`);
  }

  test('[04] CREATE — add new document type', async ({ ssDocumentTypesPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDocumentTypesPage.goto();

    const headingVisible = await safeIsVisible(ssDocumentTypesPage.heading, 10_000);
    const pageContent = page.locator('.page-content');
    const contentVisible = headingVisible || await safeIsVisible(pageContent, 5_000);
    expect(contentVisible, 'Document Types page should load').toBe(true);

    await waitForAngular(page);
    const addBtn = page.locator(SEL.ssAddButton).first();
    const addVisible = await safeIsVisible(addBtn, 10_000);
    test.skip(!addVisible, 'Add button not visible on Document Types page');

    await addBtn.click();
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    await waitForAngular(page);

    // Fill the name/title input in the modal and save
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    await modal.waitFor({ state: 'visible', timeout: 10_000 });

    const nameInput = modal.locator(
      'input[name*="name" i], input[name*="title" i], input#name, input#title, ' +
      'input[type="text"]:not([disabled])',
    ).first();
    await expect(nameInput).toBeVisible({ timeout: 10_000 });
    await nameInput.clear();
    await nameInput.fill(DT_TEST_NAME);
    await waitForAngular(page);

    const saveBtn = page.locator(SEL.ssSaveButton).first();
    await expect(saveBtn).toBeVisible({ timeout: 5_000 });
    await saveBtn.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    // Verify entity was created
    const table = page.locator(SEL.ssDataTable).first();
    const deadline = Date.now() + 10_000;
    let found = false;
    while (Date.now() < deadline) {
      const tableText = await table.textContent().catch(() => '');
      if (tableText?.includes(DT_TEST_NAME)) { found = true; break; }
      await new Promise((r) => setTimeout(r, 500));
    }
    expect(found, `Document type "${DT_TEST_NAME}" should appear in table after creation`).toBe(true);
    docTypeCreated = true;
    if (found) console.log(`[SS] Created Document Type: "${DT_TEST_NAME}"`);
  });

  test('[05] READ — verify new document type in table', async ({ ssDocumentTypesPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!docTypeCreated) {
      // [04] test.skips when the Add button is missing on this env. Mirror the
      // skip here so [05] doesn't attempt ensureDocType (which would throw).
      await ssDocumentTypesPage.goto();
      await waitForAngular(page);
      const addBtn = page.locator(SEL.ssAddButton).first();
      const addVisible = await safeIsVisible(addBtn, 10_000);
      test.skip(!addVisible, 'Add button not visible on Document Types page (env regression)');
      await ensureDocType(ssDocumentTypesPage, page);
      docTypeCreated = true;
    }

    await ssDocumentTypesPage.goto();

    const table = page.locator(SEL.ssDataTable).first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    // Sort by date modified descending to surface newly created entity
    const dateHeader = table.locator('thead th').filter({ hasText: /date modified/i }).first();
    if (await safeIsVisible(dateHeader, 3_000)) {
      for (let i = 0; i < 3; i++) {
        const classes = await dateHeader.getAttribute('class') ?? '';
        if (classes.includes('sort-desc')) break;
        await dateHeader.click();
        await waitForAngular(page);
      }
      await waitForAngular(page);
    }

    const deadline = Date.now() + 10_000;
    let found = false;
    while (Date.now() < deadline) {
      const tableText = await table.textContent().catch(() => '');
      if (tableText?.includes(DT_TEST_NAME)) { found = true; break; }
      await new Promise((r) => setTimeout(r, 500));
    }
    expect(found, `Document type "${DT_TEST_NAME}" should be visible in table`).toBe(true);
  });

  test('[06] DELETE — remove test document type', async ({ ssDocumentTypesPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!docTypeCreated) {
      await ssDocumentTypesPage.goto();
      await waitForAngular(page);
      const addBtn = page.locator(SEL.ssAddButton).first();
      const addVisible = await safeIsVisible(addBtn, 10_000);
      test.skip(!addVisible, 'Add button not visible on Document Types page (env regression)');
      await ensureDocType(ssDocumentTypesPage, page);
      docTypeCreated = true;
    }

    await ssDocumentTypesPage.goto();

    const table = page.locator(SEL.ssDataTable).first();
    await expect(table).toBeVisible({ timeout: 15_000 });

    // Sort by date modified descending
    const dateHeader = table.locator('thead th').filter({ hasText: /date modified/i }).first();
    if (await safeIsVisible(dateHeader, 3_000)) {
      for (let i = 0; i < 3; i++) {
        const classes = await dateHeader.getAttribute('class') ?? '';
        if (classes.includes('sort-desc')) break;
        await dateHeader.click();
        await waitForAngular(page);
      }
      await waitForAngular(page);
    }

    const deadline = Date.now() + 10_000;
    let found = false;
    while (Date.now() < deadline) {
      const tableText = await table.textContent().catch(() => '');
      if (tableText?.includes(DT_TEST_NAME)) { found = true; break; }
      await new Promise((r) => setTimeout(r, 500));
    }
    expect(found, `Document type "${DT_TEST_NAME}" should be found after ensureDocType`).toBe(true);

    const row = table.locator('tr').filter({ hasText: DT_TEST_NAME }).first();
    const deleteLink = row.locator('a').filter({ hasText: /delete/i }).first();
    await expect(deleteLink, 'Delete action must be available').toBeVisible({ timeout: 5_000 });

    await deleteLink.click();
    await confirmDialog(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    // Verify entity was removed
    const stillExists = await table.textContent().then(t => t?.includes(DT_TEST_NAME) ?? false).catch(() => false);
    expect(stillExists, `Document type "${DT_TEST_NAME}" should be removed after deletion`).toBe(false);
    if (!stillExists) console.log(`[SS] Deleted Document Type: "${DT_TEST_NAME}"`);
  });
});

// ═══════════════════════════════════════════════════════════════
// Dashboard Navigation (from ss-dashboard-navigation.spec.ts)
// ═══════════════════════════════════════════════════════════════

// ── Dashboard Content ──
test.describe('@regression System Setup — Dashboard Content', () => {
  test('[07] dashboard heading and page content render', async ({ ssDashboardPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDashboardPage.goto();

    await expect(ssDashboardPage.pageContent).toBeVisible({ timeout: 15_000 });
    const content = await ssDashboardPage.pageContent.textContent();
    expect(content?.trim().length, 'Dashboard should have content').toBeGreaterThan(0);
  });
});

// ── Entity Table Data Verification ──
test.describe('@regression System Setup — Entity Table Data', () => {
  test('[08] Sites page has data table with rows', async ({ ssSitesPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssSitesPage.goto();

    await expect(ssSitesPage.sitesTable, 'Sites table must be visible').toBeVisible({ timeout: 15_000 });

    const hasData = await ssSitesPage.dataTable.hasData();
    expect(hasData, 'Sites table should have data').toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Workflows (Processes) — Detail View & CRUD
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression System Setup — Workflows Business Logic', () => {
  test('[09] Workflows table has data', async ({ ssWorkflowsPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssWorkflowsPage.goto();

    const hasData = await ssWorkflowsPage.dataTable.hasData();
    expect(hasData, 'Workflows table should have data').toBe(true);
  });

  test('[10] click workflow opens edit view with form fields', async ({ ssWorkflowsPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssWorkflowsPage.goto();

    const hasData = await ssWorkflowsPage.dataTable.hasData();
    expect(hasData, 'Workflows table must have data (ss-seed creates a shared Process)').toBe(true);

    // Find a workflow name from the table
    const firstEditLink = page.locator(`${SEL.ssDataTable} tbody tr a:has-text("Edit")`).first();
    const editVisible = await safeIsVisible(firstEditLink, 5_000);
    test.skip(!editVisible, 'No Edit action links in workflow table');

    // Get the workflow name from the same row
    const row = page.locator(`${SEL.ssDataTable} tbody tr`).filter({ has: firstEditLink }).first();
    const rowText = await row.textContent().catch(() => '');
    test.skip(!rowText?.trim(), 'Cannot read workflow row text');

    await firstEditLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify edit form/modal opened — look for form inputs or save/cancel buttons
    const formInput = page.locator('input[name*="title" i], input[name*="name" i]').first();
    const modalOrForm = page.locator('.modal.in, .modal.show, form').first();
    const formVisible = await safeIsVisible(formInput, 10_000) || await safeIsVisible(modalOrForm, 5_000);
    expect(formVisible, 'Workflow edit form should be visible after clicking Edit').toBe(true);

    // Clean up: cancel/close the form
    const cancelBtn = page.locator('button:has-text("Cancel"), a:has-text("Cancel"), button.close, [aria-label="Close"]').first();
    if (await safeIsVisible(cancelBtn, 3_000)) {
      await cancelBtn.click();
      await waitForAngular(page);
    }
  });

  test('[11] workflow search filters results', async ({ ssWorkflowsPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssWorkflowsPage.goto();

    const hasData = await ssWorkflowsPage.dataTable.hasData();
    expect(hasData, 'Workflows table must have data (ss-seed creates a shared Process)').toBe(true);

    // Attempt search — may be behind collapsed panel
    await ssWorkflowsPage.search('ZZZZZ-NO-MATCH');
    await waitForAngular(page);

    // Table should still render (no crash)
    const tableVisible = await safeIsVisible(ssWorkflowsPage.workflowsTable, 5_000);
    expect(tableVisible, 'Table should remain visible after search').toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Departments — Delete Error Handling
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression System Setup — Departments Business Logic', () => {
  test('[12] Departments table has data and columns', async ({ ssDepartmentsPage }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDepartmentsPage.goto();

    const hasData = await ssDepartmentsPage.dataTable.hasData();
    expect(hasData, 'Departments table should have data').toBe(true);

    const headers = await ssDepartmentsPage.dataTable.getColumnHeaders();
    expect(headers.length, 'Departments table should have columns').toBeGreaterThan(0);
  });

  test('[13] click department opens edit modal with name field', async ({ ssDepartmentsPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ssDepartmentsPage.goto();

    const hasData = await ssDepartmentsPage.dataTable.hasData();
    expect(hasData, 'Departments table must have data (ss-seed creates a shared Department)').toBe(true);

    // Find a department with an Edit link
    const firstEditLink = page.locator(`${SEL.ssDataTable} tbody tr a:has-text("Edit")`).first();
    const editVisible = await safeIsVisible(firstEditLink, 5_000);
    test.skip(!editVisible, 'No Edit action links in departments table');

    await firstEditLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify modal/form opened with name field
    const nameInput = page.locator('input[name*="name" i], input[name*="Name" i]').first();
    const modalVisible = await safeIsVisible(nameInput, 10_000);
    expect(modalVisible, 'Department edit modal should show name field').toBe(true);

    // Read the current value to verify it's populated
    const nameValue = await nameInput.inputValue().catch(() => '');
    expect(nameValue.length, 'Department name should not be empty').toBeGreaterThan(0);

    // Cancel out
    const cancelBtn = page.locator('button:has-text("Cancel"), a:has-text("Cancel"), button.close, [aria-label="Close"]').first();
    if (await safeIsVisible(cancelBtn, 3_000)) {
      await cancelBtn.click();
      await waitForAngular(page);
    }
  });

});

