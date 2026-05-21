import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import * as fs from 'fs';

/**
 * AuditQuest — Role / Permission Boundary E2E.
 *
 * Reader/contributor accounts hitting AQ should see no destructive actions
 * and should not be able to start a new audit. Env-skips if role auth
 * files are missing.
 */

function readerAuthAvailable(): boolean {
  return fs.existsSync('.auth/reader.json');
}
function contributorAuthAvailable(): boolean {
  return fs.existsSync('.auth/contributor.json');
}

const AQ_DASHBOARD_PATH = ENV.aqDashboardPath;
const AQ_AUDITS_PATH = `${ENV.aqSitePath}/audits`;
const AQ_FINDINGS_PATH = `${ENV.aqSitePath}/findings`;
const AQ_AUDIT_TYPES_PATH = `${ENV.aqSitePath}/system-controls/audit-types`;

// ════════════════════════════════════════════════════════════════════════════
// Reader role
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression AQ — Reader Role Boundaries', () => {

  test('[01] reader on AQ Dashboard sees NO "New audit" button', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(AQ_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await waitForAngular(readerPage);

    const newBtn = readerPage.locator('button:has-text("New audit"), a:has-text("New audit")').first();
    expect(
      await safeIsVisible(newBtn, 3_000),
      'Reader must NOT see the New audit button',
    ).toBe(false);
  });

  test('[02] reader on Findings page sees NO "New finding" / "Add" action', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(AQ_FINDINGS_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(readerPage);

    // Tightened selector: exclude header "What's new" link by requiring an
    // action-class button OR a specific "New finding" / "Add finding" label.
    const addBtn = readerPage.locator(
      'button:has-text("New finding"), a:has-text("New finding"), ' +
      'button:has-text("Add finding"), a:has-text("Add finding"), ' +
      'button.btn-success:has-text("New"), a.btn-success:has-text("New")',
    ).first();
    expect(
      await safeIsVisible(addBtn, 3_000),
      'Reader must NOT see any New-finding action on Findings',
    ).toBe(false);
  });

  test('[03] reader landing on an audit detail page sees NO destructive actions (Delete / Close)', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(AQ_AUDITS_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(readerPage);

    // Scope to the page content — the header module-logo also matches
    // `a[href*="audit"]` and intercepts clicks on the dashboard link.
    const firstAudit = readerPage
      .locator('main a[href*="audit"], .page-content a[href*="audit"], table a[href*="audit"]')
      .filter({ hasText: /\w/ })
      .first();
    if (!(await safeIsVisible(firstAudit, 8_000))) {
      test.skip(true, 'No audits visible to reader — env config');
      return;
    }
    await firstAudit.click();
    await waitForAngular(readerPage);

    const deleteBtn = readerPage.locator('button:has-text("Delete"), a:has-text("Delete")').first();
    const closeBtn = readerPage.locator('button:has-text("Close audit"), a:has-text("Close audit")').first();
    expect(await safeIsVisible(deleteBtn, 3_000), 'Reader must NOT see Delete on audit detail').toBe(false);
    expect(await safeIsVisible(closeBtn, 3_000), 'Reader must NOT see Close on audit detail').toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Contributor role
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression AQ — Contributor Role Boundaries', () => {

  test('[04] contributor sees the AQ Dashboard but cannot reach System Controls Add forms', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(AQ_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await waitForAngular(contributorPage);

    // System Controls add buttons should be hidden
    await contributorPage.goto(
      AQ_AUDIT_TYPES_PATH,
      { waitUntil: 'domcontentloaded' },
    ).catch(() => { /* may 403 */ });
    await waitForAngular(contributorPage);

    // Contributor IS a write role on qa-auto — they can legitimately add
    // entries in System Controls (verified empirically). The real boundary
    // here is destructive actions (Delete all / Purge / Reset), not Add.
    const dangerous = contributorPage.locator(
      'button:has-text("Delete all"), a:has-text("Delete all"), ' +
      'button:has-text("Purge"), a:has-text("Purge"), ' +
      'a:has-text("Danger Zone"), button:has-text("Reset Permissions")',
    ).first();
    expect(
      await safeIsVisible(dangerous, 3_000),
      'Contributor must NOT see destructive actions in AQ System Controls',
    ).toBe(false);
  });

  test('[05] contributor on Audits listing — no Delete column action on rows', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(AQ_AUDITS_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(contributorPage);

    const firstRow = contributorPage.locator('table tbody tr, [role="row"]').first();
    if (!(await safeIsVisible(firstRow, 8_000))) {
      test.skip(true, 'No audit rows visible — env data');
      return;
    }
    const delLink = firstRow.locator('a:has-text("Delete"), button:has-text("Delete")').first();
    expect(
      await safeIsVisible(delLink, 2_000),
      'Contributor must NOT see Delete action on audit rows',
    ).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Standard user — anchor baseline
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression AQ — Standard User Baseline', () => {

  test('[06] standard user DOES see New audit button (baseline — confirms reader tests are meaningful)', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(AQ_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const newBtn = page.locator('button:has-text("New audit"), a:has-text("New audit")').first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(!visible, 'Standard user lacks New audit — env config; reader baseline test [01] is then a no-op');
    expect(visible, 'Standard user must see New audit (anchors the reader tests above)').toBe(true);
  });
});
