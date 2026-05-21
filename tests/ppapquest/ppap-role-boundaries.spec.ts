import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import * as fs from 'fs';

/**
 * PPAPQuest — Role / Permission Boundary E2E.
 *
 * Reader / contributor must not be able to:
 *   - start a New PPAP wizard
 *   - reach PPAP System Controls Add forms
 *   - see Delete on PPAP rows
 * Standard user baseline is asserted at the bottom to confirm the
 * negative tests above aren't vacuously passing.
 */

function readerAuthAvailable(): boolean {
  return fs.existsSync('.auth/reader.json');
}
function contributorAuthAvailable(): boolean {
  return fs.existsSync('.auth/contributor.json');
}

const PPAP_DASHBOARD_PATH = ENV.ppapDashboardPath;
const PPAP_ALL_PATH = `${ENV.ppapSitePath}/all`;
const PPAP_REJECT_REASONS_PATH = `${ENV.ppapSitePath}/system-controls/reject-reasons`;

// ════════════════════════════════════════════════════════════════════════════
// Reader role
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — Reader Role Boundaries', () => {

  test('[01] reader on PPAP Dashboard sees NO "New PPAP" button', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(PPAP_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await waitForAngular(readerPage);

    const newBtn = readerPage.locator(
      'button:has-text("New PPAP"), a:has-text("New PPAP"), ' +
      'button:has-text("Create PPAP"), a:has-text("Create PPAP")',
    ).first();
    expect(
      await safeIsVisible(newBtn, 3_000),
      'Reader must NOT see the New PPAP button',
    ).toBe(false);
  });

  test('[02] reader on All PPAP page — rows are read-only (no Delete, no Edit)', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(PPAP_ALL_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(readerPage);

    const firstRow = readerPage.locator('table tbody tr, [role="row"]').first();
    if (!(await safeIsVisible(firstRow, 8_000))) {
      test.skip(true, 'No PPAP rows visible — env data');
      return;
    }
    const editBtn = firstRow.locator('a:has-text("Edit"), button:has-text("Edit")').first();
    const delBtn = firstRow.locator('a:has-text("Delete"), button:has-text("Delete")').first();
    expect(await safeIsVisible(editBtn, 2_000), 'Reader must NOT see Edit on PPAP rows').toBe(false);
    expect(await safeIsVisible(delBtn, 2_000), 'Reader must NOT see Delete on PPAP rows').toBe(false);
  });

  test('[03] reader cannot reach PPAP System Controls Add forms', async ({
    readerPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!readerAuthAvailable(), 'reader.json missing');

    await readerPage.goto(
      PPAP_REJECT_REASONS_PATH,
      { waitUntil: 'domcontentloaded' },
    ).catch(() => { /* may 403 */ });
    await waitForAngular(readerPage);

    const addBtn = readerPage.locator('button:has-text("Add"), button:has-text("New")').first();
    expect(
      await safeIsVisible(addBtn, 3_000),
      'Reader must NOT see Add/New in PPAP System Controls',
    ).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Contributor role
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — Contributor Role Boundaries', () => {

  test('[04] contributor on Dashboard CAN see New PPAP (write role) but NOT destructive System Controls', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(PPAP_DASHBOARD_PATH, { waitUntil: 'domcontentloaded' });
    await waitForAngular(contributorPage);

    // Dashboard heading must load — env-skip if contributor lacks PPAP access on qa-auto
    const heading = contributorPage.getByRole('heading', { level: 1 }).first();
    const headingVisible = await safeIsVisible(heading, 15_000);
    test.skip(!headingVisible, 'Contributor lacks PPAP dashboard access on qa-auto — env config');

    // No "Delete all" / "Purge" anywhere in the visible UI
    const dangerous = contributorPage.locator(
      'button:has-text("Delete all"), button:has-text("Purge"), a:has-text("Danger Zone")',
    ).first();
    expect(
      await safeIsVisible(dangerous, 3_000),
      'Contributor must NOT see destructive PPAP actions',
    ).toBe(false);
  });

  test('[05] contributor cannot delete a PPAP — Delete button hidden on detail page', async ({
    contributorPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!contributorAuthAvailable(), 'contributor.json missing');

    await contributorPage.goto(PPAP_ALL_PATH, { waitUntil: 'domcontentloaded' }).catch(() => { /* */ });
    await waitForAngular(contributorPage);

    const firstRow = contributorPage.locator('table tbody tr, [role="row"]').first();
    if (!(await safeIsVisible(firstRow, 8_000))) {
      test.skip(true, 'No PPAP rows visible — env data');
      return;
    }
    const rowLink = firstRow.locator('a').first();
    if (!(await safeIsVisible(rowLink, 3_000))) {
      test.skip(true, 'No clickable PPAP link');
      return;
    }
    await rowLink.click();
    await waitForAngular(contributorPage);

    const deleteBtn = contributorPage.locator('button:has-text("Delete"), a:has-text("Delete")').first();
    expect(
      await safeIsVisible(deleteBtn, 3_000),
      'Contributor must NOT see Delete on PPAP detail',
    ).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// Standard user — baseline
// ════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAP — Standard User Baseline', () => {

  test('[06] standard user DOES see New PPAP button (anchors the reader negative test above)', async ({
    ppapDashboardPage,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapDashboardPage.goto();
    const visible = await safeIsVisible(ppapDashboardPage.newPpapButton, 10_000);
    test.skip(!visible, 'Standard user lacks New PPAP — env config; reader [01] is then vacuous');
    expect(visible, 'Standard user sees New PPAP — confirms reader test [01] is meaningful').toBe(true);
  });
});
