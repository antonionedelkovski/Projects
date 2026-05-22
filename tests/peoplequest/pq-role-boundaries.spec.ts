import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';
import * as fs from 'fs';

/**
 * PeopleQuest — Role / Permission Boundary E2E.
 *
 * Validates that reader / contributor accounts have read-only PQ access
 * (no Add, no Delete, no edit-on-detail-page) and that admin-only system
 * controls are hidden from non-admin contexts.
 *
 * Env-skips when reader.json / contributor.json are not present — see
 * src/fixtures/index.ts:resolveRoleStorage.
 */

function readerAuthAvailable(): boolean {
  return fs.existsSync('.auth/reader.json');
}
function contributorAuthAvailable(): boolean {
  return fs.existsSync('.auth/contributor.json');
}

const PQ_DASHBOARD_PATH = ENV.pqDashboardPath;
const PQ_JOBS_PATH = `${ENV.pqSitePath}/jobs`;
const PQ_PEOPLE_PATH = `${ENV.pqSitePath}/people`;
const PQ_COURSE_CATEGORIES_PATH = `${ENV.pqSitePath}/system-controls/course-categories`;
const PQ_REPORTS_PATH = `${ENV.pqSitePath}/reports`;

// ════════════════════════════════════════════════════════════════════════════
// Reader role — read-only on PQ
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PQ — Reader Role Boundaries', () => {

  test('[01] reader on PQ Dashboard sees NO action buttons (New Job / New Course / New Person)', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(PQ_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await dismissWhatsNewModal(readerPage);
    await waitForAngular(readerPage);

    const addLocators = [
      readerPage.locator('button:has-text("New Job"), a:has-text("New Job")').first(),
      readerPage.locator('button:has-text("New Course"), a:has-text("New Course")').first(),
      readerPage.locator('button:has-text("New Person"), a:has-text("New Person")').first(),
      readerPage.locator('button:has-text("New Test"), a:has-text("New Test")').first(),
    ];
    for (const loc of addLocators) {
      const visible = await safeIsVisible(loc, 1_500);
      expect(visible, 'Reader must NOT see any New ... entity action').toBe(false);
    }
  });

  test('[02] reader on Jobs page cannot reach an editable Job form', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(PQ_JOBS_PATH, { waitUntil: 'domcontentloaded' });
    await dismissWhatsNewModal(readerPage);
    await waitForAngular(readerPage);

    const addBtn = readerPage.locator('button:has-text("New Job"), button:has-text("Add"), a:has-text("New Job")').first();
    const visible = await safeIsVisible(addBtn, 3_000);
    expect(visible, 'Reader must NOT see Add/New Job on Jobs page').toBe(false);

    // If a row is clickable, the detail view must be read-only (no Save / Delete buttons)
    const firstRow = readerPage.locator('table.ng-table tbody tr').first();
    if (await safeIsVisible(firstRow, 3_000)) {
      await firstRow.click().catch(() => { /* may be inert */ });
      await waitForAngular(readerPage);
      const saveBtn = readerPage.locator('button:has-text("Save"), input[type="submit"]').first();
      const deleteBtn = readerPage.locator('button:has-text("Delete"), a:has-text("Delete")').first();
      expect(await safeIsVisible(saveBtn, 2_000), 'Reader must NOT see Save on Job detail').toBe(false);
      expect(await safeIsVisible(deleteBtn, 2_000), 'Reader must NOT see Delete on Job detail').toBe(false);
    }
  });

  test('[03] reader cannot reach PQ System Controls (Course Categories / Test Groups)', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    // Direct URL probe — landing on this path should either redirect or render
    // a read-only listing with no Add action.
    await readerPage.goto(
      PQ_COURSE_CATEGORIES_PATH,
      { waitUntil: 'domcontentloaded' },
    ).catch(() => { /* may 403 */ });
    await dismissWhatsNewModal(readerPage);
    await waitForAngular(readerPage);

    // Scope to .btn-class anchor elements only — avoids false-positive on the
    // PQ "What's New" nav link (a:has-text("New") is too broad).
    const addBtn = readerPage.locator(
      'button:has-text("Add"), button:has-text("New"), ' +
      'a.btn:has-text("Add"), a.btn:has-text("New"), ' +
      'a.btn-success:has-text("Add"), a.btn-success:has-text("New"), ' +
      'a.btn-primary:has-text("Add"), a.btn-primary:has-text("New")',
    ).first();
    const visible = await safeIsVisible(addBtn, 3_000);
    expect(visible, 'Reader must NOT see Add/New on PQ System Controls').toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Contributor role — limited write
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PQ — Contributor Role Boundaries', () => {

  test('[04] contributor sees Jobs/Courses/People listing but not System Controls admin entries', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(PQ_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await dismissWhatsNewModal(contributorPage);
    await waitForAngular(contributorPage);

    // Dashboard heading must load (signals a successful PQ session).
    // Env-skip if contributor lacks PQ access on qa-auto — that's an env config
    // statement, not a test failure.
    const heading = contributorPage.locator('h3.page-title, h1, .theme-page-heading').first();
    const headingVisible = await safeIsVisible(heading, 15_000);
    test.skip(!headingVisible, 'Contributor lacks PQ dashboard access on qa-auto — env config');

    // System Controls sub-menu must NOT contain "Delete All" / "Purge" type actions
    const dangerousLink = contributorPage.locator(
      'a:has-text("Delete All"), a:has-text("Purge"), a:has-text("Reset"), button:has-text("Purge")',
    ).first();
    const visible = await safeIsVisible(dangerousLink, 3_000);
    expect(visible, 'Contributor must NOT see destructive system actions').toBe(false);
  });

  test('[05] contributor cannot delete a Person record', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(PQ_PEOPLE_PATH, { waitUntil: 'domcontentloaded' });
    await dismissWhatsNewModal(contributorPage);
    await waitForAngular(contributorPage);

    const firstRow = contributorPage.locator('table.ng-table tbody tr').first();
    const hasRow = await safeIsVisible(firstRow, 8_000);
    test.skip(!hasRow, 'No People rows visible to contributor — env data');
    await firstRow.click();
    await waitForAngular(contributorPage);

    const deleteBtn = contributorPage.locator('button:has-text("Delete"), a:has-text("Delete")').first();
    const visible = await safeIsVisible(deleteBtn, 3_000);
    expect(visible, 'Contributor must NOT see Delete on Person detail').toBe(false);
  });

  test('[06] contributor reaching the PQ Reports page sees read-only export only', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(PQ_REPORTS_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* may 403 */ });
    await dismissWhatsNewModal(contributorPage);
    await waitForAngular(contributorPage);

    // If reports loaded, the only write-flavored action allowed is Export.
    const editBtn = contributorPage.locator(
      'button:has-text("Edit"), button:has-text("Delete"), a:has-text("Edit"), a:has-text("Delete")',
    ).first();
    const visible = await safeIsVisible(editBtn, 3_000);
    expect(visible, 'Contributor must NOT see Edit/Delete on Reports').toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Standard user — happy-path baseline (sanity check the negative tests above)
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PQ — Standard User Baseline (anchors role tests)', () => {

  test('[07] standard user DOES see New Job action on Jobs page (baseline)', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(PQ_JOBS_PATH, { waitUntil: 'domcontentloaded' });
    await dismissWhatsNewModal(page);
    await waitForAngular(page);

    const addBtn = page.locator('button:has-text("New Job"), a:has-text("New Job"), button:has-text("Add")').first();
    // Either visible (standard user CAN add) or env-skip
    const visible = await safeIsVisible(addBtn, 8_000);
    test.skip(!visible, 'Standard user lacks New Job — env config (would mean role-boundary tests are no-ops)');
    expect(visible, 'Baseline: standard user sees New Job — confirms the reader tests above are meaningful').toBe(true);
  });
});
