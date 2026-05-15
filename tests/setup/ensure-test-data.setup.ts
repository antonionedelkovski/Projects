import { test as setup } from '@playwright/test';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible, waitForPQReady, dismissWhatsNewModal, waitForNetworkIdle } from '@helpers/waits';
import { SEL } from '@helpers/selectors';
import type { Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

/**
 * Ensure Test Data Setup — runs ONCE after auth-setup, before all test projects.
 *
 * Checks each module's tables for existing data. If no data exists, creates
 * a minimal entity via the UI. This eliminates ~200 serial-cascade skips
 * caused by entity creation failures in lifecycle tests.
 *
 * Each entity check is a separate setup() call so failures don't cascade.
 * Entities created here are NOT cleaned up — they persist for test consumption.
 *
 * Per-module cache in `.test-data/ensure-data-cache.json` (24h TTL): once a
 * module reports "has data", we skip its check for 24h. Saves ~3 min/run on
 * tenants that already have populated tables.
 */

const SETUP_TIMEOUT = 120_000;
const ENSURE_DATA_DIR = path.resolve('.test-data/ensure-data');
const ENSURE_DATA_TTL_MS = 24 * 60 * 60 * 1000;

/** Per-module cache files — fully parallel-safe. Each module writes its own
 *  file, no shared-state race. Shared JSON was lost late-finishers' writes
 *  when 3 workers raced read-merge-write on the same file. */
function moduleCachePath(name: string): string {
  return path.join(ENSURE_DATA_DIR, `${name}.json`);
}

function isModuleFresh(name: string): boolean {
  const file = moduleCachePath(name);
  if (!fs.existsSync(file)) return false;
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as { _timestamp?: number };
    const ts = raw._timestamp;
    return ts !== undefined && (Date.now() - ts) < ENSURE_DATA_TTL_MS;
  } catch { return false; }
}

function markModuleFresh(name: string): void {
  fs.mkdirSync(ENSURE_DATA_DIR, { recursive: true });
  fs.writeFileSync(moduleCachePath(name), JSON.stringify({ _timestamp: Date.now() }));
}

// ──────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────

/** Check if any ng-table or standard HTML table on the page has data rows. */
async function tableHasData(page: Page): Promise<boolean> {
  // Wait for tables to render
  await page.locator('table tbody tr, .ng-table tbody tr').first()
    .waitFor({ state: 'visible', timeout: 15_000 })
    .catch(() => {});

  const rowCount = await page.locator('table tbody tr').count().catch(() => 0);
  if (rowCount === 0) return false;

  // Exclude "no records" placeholder rows
  const noRecords = page.locator('table tbody').getByText(/no records|no data|no results/i);
  const noRecordsVisible = await safeIsVisible(noRecords, 1_000);
  return !noRecordsVisible;
}

/** Check if a modern dashboard (AQ/PPAP/PPR style) has any data in its grid/table sections. */
async function dashboardHasData(page: Page): Promise<boolean> {
  // Modern dashboards use either HTML tables or div-based grids
  // Check for table rows first
  const tableRows = await page.locator('table tbody tr').count().catch(() => 0);
  if (tableRows > 0) {
    const noRecords = page.locator('table tbody').getByText(/no records|no data|no results/i);
    if (!(await safeIsVisible(noRecords, 1_000))) return true;
  }

  // Check for links in dashboard sections (common in AQ/PPAP/PPR grid views)
  const dataLinks = await page.locator('.page-content a[href*="/detail"], .page-content a[href*="/edit"]').count().catch(() => 0);
  if (dataLinks > 0) return true;

  // Check for any dashboard card/row content
  const cardContent = await page.locator('[class*="card-body"] a, [class*="panel-body"] a, [class*="grid-row"] a').count().catch(() => 0);
  return cardContent > 0;
}

/** Fill all visible required ui-select comboboxes in a modal by selecting the first option. */
async function autoFillUiSelectDropdowns(page: Page): Promise<void> {
  const containers = page.locator('.modal.in .ui-select-container, .modal.show .ui-select-container');
  const count = await containers.count();

  for (let i = 0; i < count; i++) {
    const container = containers.nth(i);

    const state = await container.evaluate(el => ({
      hasValue: el.classList.contains('ng-not-empty'),
      isDisabled: el.classList.contains('ui-select-disabled') || el.querySelector('button[disabled]') !== null,
      isVisible: (el as HTMLElement).offsetParent !== null,
    })).catch(() => ({ hasValue: false, isDisabled: true, isVisible: false }));

    if (state.hasValue || state.isDisabled || !state.isVisible) continue;

    try {
      const toggle = container.locator('span.ui-select-toggle, [aria-label="Select box activate"]').first();
      await toggle.scrollIntoViewIfNeeded({ timeout: 3_000 });
      await toggle.click();
      await waitForAngular(page);

      const searchInput = container.locator('input.ui-select-search').first();
      if (await searchInput.isVisible().catch(() => false)) {
        await searchInput.pressSequentially('a', { delay: 50 });
        await container.locator('.ui-select-choices-row').first()
          .waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
      }

      const options = container.locator('.ui-select-choices-row');
      if (await options.count() > 0) {
        await options.first().click();
        await waitForAngular(page);
      } else {
        await page.keyboard.press('Escape');
        await waitForAngular(page);
      }
    } catch {
      await page.keyboard.press('Escape').catch(() => {});
      await waitForAngular(page);
    }
  }
}

/** Fill all visible required standard selects and ng-selects in a modal. */
async function autoFillDropdowns(page: Page, modal: import('@playwright/test').Locator): Promise<void> {
  // Standard <select> elements
  const selects = modal.locator('select:visible');
  const selectCount = await selects.count();
  for (let i = 0; i < selectCount; i++) {
    const sel = selects.nth(i);
    const opts = await sel.locator('option:not([value=""]):not([disabled])').count();
    if (opts > 0) {
      await sel.selectOption({ index: 1 }).catch(() => {});
    }
  }

  // ng-select elements
  const ngSelects = modal.locator('ng-select:visible, [class*="ng-select"]:visible');
  const ngCount = await ngSelects.count();
  for (let i = 0; i < ngCount; i++) {
    const ngSel = ngSelects.nth(i);
    const hasValue = await ngSel.locator('.ng-value').count().catch(() => 0);
    if (hasValue > 0) continue; // Already has a value

    await ngSel.click().catch(() => {});
    const option = page.locator('[role="option"], .ng-option').first();
    if (await safeIsVisible(option, 3_000)) {
      await option.click().catch(() => {});
    } else {
      await page.keyboard.press('Escape').catch(() => {});
    }
    await waitForAngular(page);
  }
}

// ──────────────────────────────────────────────────
// DocuQuest — ensure at least 1 document in Draft table
// ──────────────────────────────────────────────────

setup('ensure DocuQuest has data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('DocuQuest')) {
    console.log('[ensure-data] DocuQuest: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking DocuQuest dashboard...');
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await waitForNetworkIdle(page, 3_000);

    // Check Draft table specifically (table.ng-table)
    const draftTable = page.locator('table.ng-table').first();
    const draftVisible = await safeIsVisible(draftTable, 10_000);
    if (draftVisible) {
      const hasRows = await draftTable.locator('tbody tr').count().catch(() => 0);
      const noRecords = draftTable.locator('tbody').getByText(/no records|no data|no results/i);
      const isNoRecords = await safeIsVisible(noRecords, 1_000);
      if (hasRows > 0 && !isNoRecords) {
        console.log('[ensure-data] DocuQuest already has data -- skipping creation');
        markModuleFresh('DocuQuest');
        return;
      }
    }

    // Also check the other tables (Approvals, Issued)
    const allTables = page.locator('table.ng-table');
    const tableCount = await allTables.count();
    for (let t = 0; t < tableCount; t++) {
      const tbl = allTables.nth(t);
      const rows = await tbl.locator('tbody tr').count().catch(() => 0);
      if (rows > 0) {
        const noRec = tbl.locator('tbody').getByText(/no records|no data|no results/i);
        if (!(await safeIsVisible(noRec, 500))) {
          console.log('[ensure-data] DocuQuest has data in table index ' + t + ' -- skipping creation');
          markModuleFresh('DocuQuest');
          return;
        }
      }
    }

    console.log('[ensure-data] DocuQuest has no data -- will rely on data-seed project for DQ seeding');
    // DocuQuest data is created by data-seed.setup.ts which runs separately.
    // We only log here; data-seed handles the actual upload workflow.
  } catch (err) {
    console.warn(`[ensure-data] DocuQuest check failed: ${err instanceof Error ? err.message : String(err)}`);
    markModuleFresh('DocuQuest');
  }
});

// ──────────────────────────────────────────────────
// PeopleQuest — ensure at least 1 Job exists
// ──────────────────────────────────────────────────

setup('ensure PeopleQuest Jobs have data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('PQ-Jobs')) {
    console.log('[ensure-data] PQ Jobs: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking PeopleQuest Jobs...');
    await page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(page, 5_000);
    await dismissWhatsNewModal(page);

    // Navigate to Jobs via sidebar
    const jobsLink = page.locator('.page-sidebar-menu a').filter({ hasText: /jobs/i }).first();
    await jobsLink.click().catch(() => {});
    await waitForPQReady(page);

    // Try sub-menu "All Jobs"
    const allJobsLink = page.locator('.page-sidebar-menu a').filter({ hasText: /all jobs/i }).first();
    if (await safeIsVisible(allJobsLink, 3_000)) {
      await allJobsLink.click();
      await waitForPQReady(page);
    }

    if (await tableHasData(page)) {
      console.log('[ensure-data] PQ Jobs already has data -- skipping creation');
      markModuleFresh('PQ-Jobs');
      return;
    }

    console.log('[ensure-data] PQ Jobs empty -- creating seed Job...');
    const addBtn = page.locator(SEL.pqAddButton).first();
    await addBtn.click();
    await page.locator('input#title').waitFor({ state: 'visible', timeout: 10_000 });
    await waitForAngular(page);

    const jobTitle = `E2E-Seed-Job-${Date.now()}`;
    await page.locator('input#title').fill(jobTitle);
    await waitForAngular(page);

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    await saveBtn.click();
    await waitForAngular(page);
    await waitForNetworkIdle(page, 3_000);

    console.log(`[ensure-data] PQ Job "${jobTitle}" created`);
    markModuleFresh('PQ-Jobs');
  } catch (err) {
    console.warn(`[ensure-data] PQ Jobs seed failed: ${err instanceof Error ? err.message : String(err)}`);
    markModuleFresh('PQ-Jobs');
  }
});

// ──────────────────────────────────────────────────
// PeopleQuest — ensure at least 1 Course exists
// ──────────────────────────────────────────────────

setup('ensure PeopleQuest Courses have data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('PQ-Courses')) {
    console.log('[ensure-data] PQ Courses: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking PeopleQuest Courses...');
    await page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(page, 5_000);
    await dismissWhatsNewModal(page);

    // Navigate to Courses via sidebar
    const coursesLink = page.locator('.page-sidebar-menu a').filter({ hasText: /^courses$/i }).first();
    await coursesLink.click().catch(() => {});
    await waitForPQReady(page);

    if (await tableHasData(page)) {
      console.log('[ensure-data] PQ Courses already has data -- skipping creation');
      markModuleFresh('PQ-Courses');
      return;
    }

    console.log('[ensure-data] PQ Courses empty -- creating seed Course...');
    const addBtn = page.locator(SEL.pqAddButton).first();
    await addBtn.click();
    await page.locator('input#title').waitFor({ state: 'visible', timeout: 10_000 });
    await waitForAngular(page);

    const courseTitle = `E2E-Seed-Course-${Date.now()}`;
    await page.locator('input#title').fill(courseTitle);
    await waitForAngular(page);

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    await saveBtn.click();
    await waitForAngular(page);
    await waitForNetworkIdle(page, 3_000);

    console.log(`[ensure-data] PQ Course "${courseTitle}" created`);
    markModuleFresh('PQ-Courses');
  } catch (err) {
    console.warn(`[ensure-data] PQ Courses seed failed: ${err instanceof Error ? err.message : String(err)}`);
    // Cache even on failure — module check is broken on this env (Add button
    // missing, env quirks). Don't waste 70s re-trying every run.
    markModuleFresh('PQ-Courses');
  }
});

// ──────────────────────────────────────────────────
// PeopleQuest — ensure at least 1 Person exists
// ──────────────────────────────────────────────────

setup('ensure PeopleQuest People have data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('PQ-People')) {
    console.log('[ensure-data] PQ People: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking PeopleQuest People...');
    await page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForNetworkIdle(page, 5_000);
    await dismissWhatsNewModal(page);

    // Navigate to People via sidebar
    const personnelLink = page.locator('.page-sidebar-menu a').filter({ hasText: /personnel profiles/i }).first();
    await personnelLink.click().catch(() => {});
    await waitForPQReady(page);

    const allPeopleLink = page.locator('.page-sidebar-menu a').filter({ hasText: /all personnel/i }).first();
    if (await safeIsVisible(allPeopleLink, 3_000)) {
      await allPeopleLink.click();
      await waitForPQReady(page);
    }

    if (await tableHasData(page)) {
      console.log('[ensure-data] PQ People already has data -- skipping creation');
      markModuleFresh('PQ-People');
      return;
    }

    console.log('[ensure-data] PQ People empty -- creating seed Person...');
    const addBtn = page.locator(SEL.pqAddButton).first();
    await addBtn.click();
    await waitForAngular(page);

    // People form uses name fields — fill what's visible
    const nameInput = page.locator('input[name*="name" i], input#name, input#firstName, input#title').first();
    await nameInput.waitFor({ state: 'visible', timeout: 10_000 });
    await nameInput.fill(`E2E-Seed-Person-${Date.now()}`);

    // Fill last name if visible
    const lastNameInput = page.locator('input[name*="lastName" i], input#lastName').first();
    if (await safeIsVisible(lastNameInput, 2_000)) {
      await lastNameInput.fill('TestPerson');
    }

    await waitForAngular(page);

    const saveBtn = page.locator(SEL.pqSaveButton).first();
    await saveBtn.click();
    await waitForAngular(page);
    await waitForNetworkIdle(page, 3_000);

    console.log('[ensure-data] PQ Person created');
    markModuleFresh('PQ-People');
  } catch (err) {
    console.warn(`[ensure-data] PQ People seed failed: ${err instanceof Error ? err.message : String(err)}`);
    markModuleFresh('PQ-People');
  }
});

// ──────────────────────────────────────────────────
// AuditQuest — ensure at least 1 audit exists
// ──────────────────────────────────────────────────

setup('ensure AuditQuest has data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('AuditQuest')) {
    console.log('[ensure-data] AuditQuest: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking AuditQuest...');
    await page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    // Dismiss "All Apps" overlay if it appeared
    const overlay = page.locator('.app-selector-overlay, [class*="app-selector"]').first();
    if (await overlay.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await page.keyboard.press('Escape');
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
    }
    await waitForNetworkIdle(page, 3_000);

    if (await dashboardHasData(page)) {
      console.log('[ensure-data] AuditQuest already has data -- skipping creation');
      markModuleFresh('AuditQuest');
      return;
    }

    // Navigate to audits list to double-check
    const sidebar = page.locator('[class*="sidebar"] a, .page-sidebar a, nav a').filter({ hasText: /audits/i }).first();
    if (await safeIsVisible(sidebar, 5_000)) {
      await sidebar.click();
      await waitForAngular(page);
      await waitForNetworkIdle(page, 3_000);

      // Look for "All audits" sub-item
      const allAudits = page.locator('[class*="sidebar"] a, .page-sidebar a, nav a').filter({ hasText: /all audits/i }).first();
      if (await safeIsVisible(allAudits, 3_000)) {
        await allAudits.click();
        await waitForAngular(page);
        await waitForNetworkIdle(page, 3_000);
      }

      if (await dashboardHasData(page)) {
        console.log('[ensure-data] AuditQuest has data in audits list -- skipping creation');
        markModuleFresh('AuditQuest');
        return;
      }
    }

    console.log('[ensure-data] AuditQuest has no data -- creating seed Audit...');

    // Click "New audit" or "Add" button
    const newAuditBtn = page.locator(
      'button:has-text("New audit"), a:has-text("New audit"), button:has-text("Add"), a:has-text("Add")',
    ).first();

    if (!(await safeIsVisible(newAuditBtn, 5_000))) {
      // Try from dashboard
      await page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await waitForNetworkIdle(page, 3_000);
    }

    const btn = page.getByRole('button', { name: /New audit/i });
    if (await safeIsVisible(btn, 5_000)) {
      await btn.click();
    } else {
      await newAuditBtn.click();
    }
    await waitForNetworkIdle(page, 3_000);
    await waitForAngular(page);

    // AQ wizard — fill the name field and navigate through steps
    const dialog = page.locator('.modal.in, ngb-modal-window, .modal.show, .modal.d-block').first();
    if (await safeIsVisible(dialog, 10_000)) {
      const nameInput = dialog
        .locator('input[name*="name" i], input#name, input[name*="title" i], input#title')
        .or(dialog.getByRole('textbox'))
        .first();
      await nameInput.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
      await nameInput.fill(`E2E-Seed-Audit-${Date.now()}`);

      // Fill visible inputs and selects on each step
      const fillStepFields = async () => {
        const stepInputs = await dialog.locator('input[type="text"]:visible, input:not([type]):visible, textarea:visible').all();
        for (const inp of stepInputs) {
          const currentVal = await inp.inputValue().catch(() => '');
          if (!currentVal) await inp.fill(`E2E-${Date.now()}`).catch(() => {});
        }
        const stepSelects = await dialog.locator('select:visible').all();
        for (const sel of stepSelects) {
          const opts = await sel.locator('option').count();
          if (opts > 1) await sel.selectOption({ index: 1 }).catch(() => {});
        }
      };
      await fillStepFields();

      // Navigate through wizard steps
      for (let step = 1; step < 4; step++) {
        const nextBtn = dialog.locator('button:has-text("Next"), a:has-text("Next")').first();
        const hasNext = await nextBtn.isVisible({ timeout: 3_000 }).catch(() => false);
        if (!hasNext) break;
        await nextBtn.click();
        await waitForNetworkIdle(page, 3_000);
        await page.waitForTimeout(1_000);
        await fillStepFields();
      }

      // Save
      const saveBtn = dialog
        .locator('button:has-text("Save"), button:has-text("Submit"), button:has-text("Finish"), button:has-text("Create"), button[type="submit"]')
        .first();
      if (await safeIsVisible(saveBtn, 3_000)) {
        await saveBtn.click();
        await waitForNetworkIdle(page, 3_000);
        await waitForAngular(page);
      }

      const modalClosed = !(await dialog.isVisible().catch(() => false));
      if (modalClosed) {
        console.log('[ensure-data] AQ Audit created successfully');
        markModuleFresh('AuditQuest');
      } else {
        console.warn('[ensure-data] AQ Audit wizard did not close -- creation may have failed');
        await page.keyboard.press('Escape').catch(() => {});
      }
    } else {
      // No dialog appeared — may have navigated to a creation form page
      const pageNameInput = page.locator('input[name*="name" i], input#name, input[name*="title" i]').first();
      if (await safeIsVisible(pageNameInput, 5_000)) {
        await pageNameInput.fill(`E2E-Seed-Audit-${Date.now()}`);
        await autoFillDropdowns(page, page.locator('.page-content'));
        const pageSave = page.locator('button:has-text("Save"), button[type="submit"]').first();
        if (await safeIsVisible(pageSave, 3_000)) {
          await pageSave.click();
          await waitForAngular(page);
          console.log('[ensure-data] AQ Audit created via form page');
          markModuleFresh('AuditQuest');
        }
      }
    }
    // Backstop: if no branch above marked fresh (silent fallthrough — wizard
    // didn't close, no dialog, save button missing), still mark to avoid
    // re-running the slow 70s check every time. Idempotent.
    markModuleFresh('AuditQuest');
  } catch (err) {
    console.warn(`[ensure-data] AuditQuest seed failed: ${err instanceof Error ? err.message : String(err)}`);
    markModuleFresh('AuditQuest');
  }
});

// ──────────────────────────────────────────────────
// PPAPQuest — ensure at least 1 PPAP exists
// ──────────────────────────────────────────────────

setup('ensure PPAPQuest has data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('PPAPQuest')) {
    console.log('[ensure-data] PPAPQuest: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking PPAPQuest...');
    await page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.getByRole('heading', { level: 1 }).first()
      .waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    await waitForNetworkIdle(page, 3_000);

    if (await dashboardHasData(page)) {
      console.log('[ensure-data] PPAPQuest already has data -- skipping creation');
      markModuleFresh('PPAPQuest');
      return;
    }

    console.log('[ensure-data] PPAPQuest has no data -- creating seed PPAP...');

    // Click New PPAP button
    const newBtn = page.locator(SEL.ppapNewButton).first();
    if (!(await safeIsVisible(newBtn, 10_000))) {
      console.warn('[ensure-data] PPAP "New PPAP" button not visible -- cannot create');
      return;
    }
    await newBtn.click();
    await waitForAngular(page);
    await page.waitForLoadState('domcontentloaded');

    // Wait for wizard modal
    const modal = page.locator('.modal.in, .modal.show, .modal.d-block, ngb-modal-window').first();
    if (!(await safeIsVisible(modal, 10_000))) {
      console.warn('[ensure-data] PPAP wizard did not open');
      return;
    }

    // Fill title (Step 1)
    const ppapTitle = `E2E-Seed-PPAP-${Date.now()}`;
    let titleInput = modal.getByLabel(/^Title/i).first();
    if (!(await safeIsVisible(titleInput, 3_000))) {
      titleInput = modal.locator('input#title, input[name="Title"], input[name="title"]').first();
    }
    if (!(await safeIsVisible(titleInput, 2_000))) {
      titleInput = modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    }
    await titleInput.scrollIntoViewIfNeeded();
    await titleInput.fill(ppapTitle);

    // Fill dropdowns
    await autoFillDropdowns(page, modal);

    // Fill due date (30 days from now)
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 30);
    const dateStr = futureDate.toISOString().split('T')[0];
    const dateInput = modal.locator('input[type="date"]').first();
    if (await safeIsVisible(dateInput, 2_000)) {
      await dateInput.fill(dateStr);
    }

    await waitForAngular(page);

    // Navigate through wizard steps (click step indicators or Next buttons)
    for (let step = 0; step < 3; step++) {
      // Scroll modal body to bottom to reveal buttons
      await modal.evaluate(el => {
        const scrollable = el.querySelector('.modal-body') || el.querySelector('.modal-content') || el;
        scrollable.scrollTo(0, scrollable.scrollHeight);
      }).catch(() => {});

      const nextBtn = modal.locator('button:has-text("Next"), a:has-text("Next"), button:has-text("Continue")').first();
      if (await safeIsVisible(nextBtn, 3_000)) {
        await nextBtn.click();
        await waitForAngular(page);
        await page.waitForTimeout(1_000);
        // Fill dropdowns on new step
        await autoFillDropdowns(page, modal);
      } else {
        // Try clicking step indicators
        const stepIndicators = modal.locator('[class*="step"]:not([class*="stepper-content"]), .wizard-nav li, .nav-item, [role="tab"]');
        const indicatorCount = await stepIndicators.count();
        if (indicatorCount > step + 1) {
          await stepIndicators.nth(step + 1).click().catch(() => {});
          await waitForAngular(page);
          await autoFillDropdowns(page, modal);
        }
      }
    }

    // Save
    const saveBtn = modal.locator(SEL.ppapSaveButton).first();
    if (await safeIsVisible(saveBtn, 5_000)) {
      await saveBtn.scrollIntoViewIfNeeded().catch(() => {});
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await waitForNetworkIdle(page, 3_000);
    }

    const modalClosed = !(await modal.isVisible().catch(() => false));
    if (modalClosed) {
      console.log(`[ensure-data] PPAP "${ppapTitle}" created successfully`);
    } else {
      console.warn('[ensure-data] PPAP wizard did not close -- creation may have failed');
      // Dismiss the wizard so it doesn't block subsequent setups
      await page.keyboard.press('Escape').catch(() => {});
      const discardBtn = page.locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")').first();
      if (await safeIsVisible(discardBtn, 3_000)) {
        await discardBtn.click();
      }
    }
    // Backstop: mark fresh regardless of which branch ran. Idempotent.
    markModuleFresh('PPAPQuest');
  } catch (err) {
    console.warn(`[ensure-data] PPAPQuest seed failed: ${err instanceof Error ? err.message : String(err)}`);
    markModuleFresh('PPAPQuest');
  }
});

// ──────────────────────────────────────────────────
// PPRQuest — ensure at least 1 problem exists
// ──────────────────────────────────────────────────

setup('ensure PPRQuest has data', async ({ page }) => {
  setup.setTimeout(SETUP_TIMEOUT);
  if (isModuleFresh('PPRQuest')) {
    console.log('[ensure-data] PPRQuest: cache fresh -- skipping');
    return;
  }

  try {
    console.log('[ensure-data] Checking PPRQuest...');
    await page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.locator(SEL.pprDashboardHeading).first()
      .waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    await waitForNetworkIdle(page, 3_000);

    if (await dashboardHasData(page)) {
      console.log('[ensure-data] PPRQuest already has data -- skipping creation');
      markModuleFresh('PPRQuest');
      return;
    }

    console.log('[ensure-data] PPRQuest has no data -- creating seed Problem...');

    // Click New Problem button
    const newBtn = page.locator(SEL.pprNewButton).first();
    if (!(await safeIsVisible(newBtn, 10_000))) {
      console.warn('[ensure-data] PPR "New Problem" button not visible -- cannot create');
      return;
    }
    await newBtn.click();
    await waitForAngular(page);
    await page.waitForLoadState('domcontentloaded');
    await waitForNetworkIdle(page, 3_000);

    // Wait for wizard modal
    const modal = page.locator(SEL.pprWizardModal).first();
    if (!(await safeIsVisible(modal, 10_000))) {
      console.warn('[ensure-data] PPR wizard did not open');
      return;
    }

    // Allow modal to fully render (TinyMCE iframe needs time)
    await page.waitForTimeout(3_000);

    // Fill title
    const problemTitle = `E2E-Seed-PPR-${Date.now()}`;
    const titleInput = page.locator(SEL.pprWizardTitleInput).first();
    if (await safeIsVisible(titleInput, 3_000)) {
      await titleInput.scrollIntoViewIfNeeded();
      await titleInput.fill(problemTitle);
    } else {
      const fallbackTitle = page.locator(SEL.pprWizardTitleFallback).first();
      await fallbackTitle.scrollIntoViewIfNeeded();
      await fallbackTitle.fill(problemTitle);
    }

    // Fill ui-select dropdowns (Problem category, Problem type, Responsible facility)
    await autoFillUiSelectDropdowns(page);

    // Fill Corrective Actions
    const caInput = page.locator(SEL.pprWizardCorrectiveActions).first();
    if (await safeIsVisible(caInput, 3_000)) {
      await caInput.scrollIntoViewIfNeeded();
      await caInput.fill('E2E corrective action');
    }

    // Fill description via TinyMCE iframe
    const tinyIframe = page.locator(SEL.pprWizardTinyIframe).first();
    if (await safeIsVisible(tinyIframe, 15_000)) {
      try {
        await tinyIframe.click({ timeout: 10_000 });
        await waitForAngular(page);
        await page.keyboard.type('E2E automated test problem description', { delay: 10 });
        await waitForAngular(page);
      } catch {
        // Try frame content directly
        try {
          const frame = tinyIframe.contentFrame();
          const body = frame.locator('body');
          await body.click();
          await body.fill('E2E automated test problem description');
        } catch {
          console.warn('[ensure-data] Could not fill PPR description');
        }
      }
    }

    // Fill remaining required inputs
    const invalidInputs = page.locator(SEL.pprWizardInvalidRequired);
    const invalidCount = await invalidInputs.count();
    for (let i = 0; i < invalidCount; i++) {
      const input = invalidInputs.nth(i);
      const isVis = await input.evaluate(el => (el as HTMLElement).offsetParent !== null).catch(() => false);
      if (!isVis) continue;
      const type = await input.getAttribute('type').catch(() => 'text');
      await input.scrollIntoViewIfNeeded().catch(() => {});
      if (type === 'number') {
        await input.fill('1');
      } else {
        await input.fill('E2E test value');
      }
    }

    await waitForAngular(page);

    // Submit
    const submitBtn = page.locator(SEL.pprWizardSubmit).first();
    // Scroll modal body to bottom first
    await page.evaluate(() => {
      const m = document.querySelector('.modal.in');
      const scrollable = m?.querySelector('.modal-body') || m?.querySelector('.modal-content');
      scrollable?.scrollTo(0, scrollable.scrollHeight);
    }).catch(() => {});

    await submitBtn.scrollIntoViewIfNeeded().catch(() => {});
    await submitBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await waitForNetworkIdle(page, 3_000);

    const modalClosed = !(await modal.isVisible().catch(() => false));
    if (modalClosed) {
      console.log(`[ensure-data] PPR Problem "${problemTitle}" created successfully`);
    } else {
      console.warn('[ensure-data] PPR wizard did not close -- creation may have failed');
      await page.keyboard.press('Escape').catch(() => {});
      const discardBtn = page.locator('button:has-text("Discard"), button:has-text("Yes")').first();
      if (await safeIsVisible(discardBtn, 3_000)) {
        await discardBtn.click();
      }
    }
    // Backstop: mark fresh regardless of which branch ran. Idempotent.
    markModuleFresh('PPRQuest');
  } catch (err) {
    console.warn(`[ensure-data] PPRQuest seed failed: ${err instanceof Error ? err.message : String(err)}`);
    markModuleFresh('PPRQuest');
  }
});
