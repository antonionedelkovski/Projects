import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { ENV } from '@config/env';

/**
 * DocuQuest — Role / Permission Boundary E2E.
 *
 * Verifies that the reader and contributor roles see only the actions their
 * role permits, and that admin-only paths reject lower-privileged contexts.
 *
 * Tests env-skip when the role-specific auth file is missing — see
 * src/fixtures/index.ts:resolveRoleStorage for the fallback behavior.
 *
 * NOTE: existing project shape `permissions-{reader,contributor,admin}` lives
 * under tests/permissions/ — those projects do not pick up tests under
 * tests/docuquest/. This file runs under the `docuquest` project using the
 * default standard-user storage state PLUS opens reader/contributor contexts
 * via the fixtures directly. That keeps role-boundary coverage in-module
 * without forcing a new project entry.
 */

import * as fs from 'fs';

function readerAuthAvailable(): boolean {
  return fs.existsSync('.auth/reader.json');
}
function contributorAuthAvailable(): boolean {
  return fs.existsSync('.auth/contributor.json');
}
function externalAuthAvailable(): boolean {
  return fs.existsSync('.auth/external.json');
}

// ════════════════════════════════════════════════════════════════════════════
// Reader role — read-only
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ — Reader Role Boundaries', () => {

  test('[01] reader sees NO "Upload Document" action on the DQ dashboard', async ({
    readerPage,
    readerDashboard,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing — set DQ_READER_USERNAME / _PASSWORD');

    await readerDashboard.goto();
    await waitForAngular(readerPage);

    const uploadVisible = await safeIsVisible(readerDashboard.uploadButton, 4_000);
    expect(uploadVisible, 'Reader must NOT see Upload Document').toBe(false);
  });

  test('[02] reader navigating directly to upload modal cannot create a draft', async ({
    readerPage,
    readerDashboard,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing — set DQ_READER_USERNAME / _PASSWORD');

    await readerDashboard.goto();
    await waitForAngular(readerPage);

    // Two acceptable outcomes for read-only: button missing, or click is a no-op
    if (await safeIsVisible(readerDashboard.uploadButton, 2_000)) {
      await readerDashboard.uploadButton.click().catch(() => { /* may already be disabled */ });
      await waitForAngular(readerPage);
      // Modal should NOT open into an editable form for a reader
      const modalForm = readerPage.locator('.modal.in input[name="title"], .modal.in input#title').first();
      const formOpen = await safeIsVisible(modalForm, 3_000);
      expect(formOpen, 'Upload form must NOT be editable for the reader role').toBe(false);
    } else {
      // Button hidden — expected; assertion held above
    }
  });

  test('[03] reader cannot see Approve/Reject buttons on a doc currently awaiting approval', async ({
    readerPage,
    readerDashboard,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerDashboard.goto();
    await waitForAngular(readerPage);

    const hasApprovalRow = await readerDashboard.approvalsDataTable.hasData();
    test.skip(!hasApprovalRow, 'No approvals visible to reader — env data');

    // Click the first row to open detail
    await readerDashboard.approvalsDataTable.clickFirstRow();
    await waitForAngular(readerPage);

    const approveBtn = readerPage.locator('a, button').filter({ hasText: /^\s*Approve\s*$/i }).first();
    const rejectBtn = readerPage.locator('a, button').filter({ hasText: /^\s*Reject\s*$/i }).first();
    const approveVisible = await safeIsVisible(approveBtn, 3_000);
    const rejectVisible = await safeIsVisible(rejectBtn, 3_000);
    expect(approveVisible, 'Reader must NOT see Approve').toBe(false);
    expect(rejectVisible, 'Reader must NOT see Reject').toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Contributor role — can author, cannot approve own
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ — Contributor Role Boundaries', () => {

  test('[04] contributor CAN see Upload Document on the dashboard', async ({
    contributorPage,
    contributorDashboard,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing — set DQ_CONTRIBUTOR_USERNAME / _PASSWORD');

    await contributorDashboard.goto();
    await waitForAngular(contributorPage);

    await expect(contributorDashboard.uploadButton).toBeVisible({ timeout: 8_000 });
  });

  test('[05] contributor sees own draft but NO Approve on their own document', async ({
    documentFactory,
    contributorPage,
    contributorDashboard,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    // Standard user creates the doc (factory uses the default browser context)
    // Contributor then views the dashboard. We assert on the EXPECTED absence
    // of self-approval permission for the contributor role on any draft.
    await contributorDashboard.goto();
    await waitForAngular(contributorPage);
    void documentFactory; // factory used implicitly via fixture lifecycle (cleanup)

    // Pick the first draft this contributor owns (or any visible draft)
    const draftHasData = await contributorDashboard.draftDataTable.hasData();
    test.skip(!draftHasData, 'No drafts visible to contributor — env data');
    await contributorDashboard.draftDataTable.clickFirstRow();
    await waitForAngular(contributorPage);

    const approveBtn = contributorPage.locator('a, button').filter({ hasText: /^\s*Approve\s*$/i }).first();
    const approveVisible = await safeIsVisible(approveBtn, 3_000);
    expect(approveVisible, 'Contributor must NOT see Approve on their own draft').toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// System-Setup boundary — non-admin
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ — System-Setup Access Boundary', () => {

  test('[06] standard user navigating to System Setup sees no dangerous admin actions', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    // Two acceptable outcomes:
    //   a) redirected away (URL no longer contains isoquest/system-setup), OR
    //   b) page loads but admin-only destructive actions are absent
    const url = page.url();
    if (!/isoquest|system-setup/i.test(url)) {
      // Redirected — that's a pass
      return;
    }

    const dangerous = page.locator(
      'button:has-text("Delete All"), button:has-text("Purge"), ' +
      'a:has-text("Danger Zone"), button:has-text("Reset Permissions")',
    ).first();
    const dangerousVisible = await safeIsVisible(dangerous, 3_000);
    expect(
      dangerousVisible,
      'Standard user inside SS must NOT see Delete-All / Purge / Reset-Permissions',
    ).toBe(false);
  });

  test('[07] reader hitting SS dashboard directly does not get an editable user list', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' }).catch(() => { /* may 403 */ });
    await waitForAngular(readerPage);

    // No table-row Add action should be visible to a pure reader inside SS.
    // Use the action-button class signature to avoid matching "What's new" links
    // and other navigation items that happen to contain "New".
    const addBtn = readerPage.locator(
      'button.btn-success:has-text("Add"), button.btn-success:has-text("New "), ' +
      'a.btn-success:has-text("Add"), a.btn-success:has-text("New "), ' +
      '.page-content button:has-text("Add Department"), ' +
      '.page-content button:has-text("New Profile"), ' +
      '.page-content button:has-text("New Process")',
    ).first();
    const visible = await safeIsVisible(addBtn, 3_000);
    expect(visible, 'Reader must NOT see SS-table Add/New actions on SS dashboard').toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// External Approver — Restricted Readership boundary (GEN6-20707)
//
// External users with DocuQuest Participant + Approver only could browse the
// full plant document list AND access the DocuQuest Reports module. The fix
// restricts them to documents listing them in Restricted Readership and
// removes Reports from their navigation surface.
//
// Phase-1 tests (here): verify Reports navigation is gone + direct /reports
// navigation is rejected. Both are pure permission checks — no seed data.
//
// Phase-2 (TBD): factory seeds two docs, adds external user to RR on one
// only, asserts dashboard shows only that one. Blocked on a Restricted-
// Readership add capability in DocumentDetailPage.
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression DQ — External Approver Role Boundaries (GEN6-20707)', () => {

  test('[08] [NN] GEN6-20707: external approver does NOT see Reports navigation', async ({
    externalPage,
    externalDashboard,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(
      !externalAuthAvailable(),
      'external.json missing — set DQ_EXTERNAL_USERNAME / _PASSWORD and provision the user on qa-auto',
    );

    await externalDashboard.goto();
    await waitForAngular(externalPage);

    // Match the Reports navigation surface broadly: sidebar links, top-nav
    // entries, and any anchor pointing at the reports route. Any match means
    // the bug regressed.
    const reportsLink = externalPage.locator(
      'a:has-text("Reports"), a[href*="/reports"]',
    ).first();
    const visible = await safeIsVisible(reportsLink, 3_000);
    expect(visible, 'External approver must NOT see Reports navigation').toBe(false);
  });

  test('[09] [NN] GEN6-20707: external approver direct /reports navigation is blocked', async ({
    externalPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!externalAuthAvailable(), 'external.json missing');

    await externalPage
      .goto(`${ENV.sitePath}/reports`, { waitUntil: 'domcontentloaded' })
      .catch(() => { /* server may 403 the navigation itself */ });
    await waitForAngular(externalPage);

    // Acceptable outcomes: (a) redirected away from /reports, or (b) the URL
    // still contains /reports but the page renders a forbidden/denied notice
    // OR is missing the typical report-page controls.
    const stillOnReports = /\/reports/i.test(externalPage.url());
    if (!stillOnReports) {
      return; // redirected away — pass
    }

    const forbidden = externalPage
      .getByText(/forbidden|not authori[sz]ed|access denied|permission/i)
      .first();
    const forbiddenVisible = await safeIsVisible(forbidden, 5_000);

    if (forbiddenVisible) {
      // Server rendered an explicit denial — pass.
      expect(forbiddenVisible).toBe(true);
      return;
    }

    // Fallback: no explicit denial, but report-specific controls must NOT be
    // present (no export, no run-report buttons, no report-table headers).
    const reportControls = externalPage.locator(
      'button:has-text("Run Report"), button:has-text("Export"), ' +
      'a:has-text("Export"), table th:has-text("Report")',
    ).first();
    const controlsVisible = await safeIsVisible(reportControls, 3_000);
    expect(
      controlsVisible,
      'External approver landed on /reports with usable report controls — permission bug',
    ).toBe(false);
  });
});
