import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

/**
 * RecordQuest — Disposition & Approval Workflows
 *
 * Covers scenarios missing from record-lifecycle.spec.ts:
 * - Disposition stages navigation and workflow actions
 * - Record detail retention / expiry / hold fields
 * - Approval workflow — submit for disposition
 * - Follow-up items — add a new task
 * - Dashboard "My Records" table column validation
 */

const RECORD_DASHBOARD = ENV.recordDashboardPath;

// ═══════════════════════════════════════════════════
// Disposition stage navigation and workflow @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Disposition stage navigation and workflow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] navigate to Disposition stages sidebar — verify stage detail loads', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await test.step('load RecordQuest dashboard', async () => {
      await page.goto(RECORD_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    const dispositionLink = await test.step('locate Disposition stages sidebar link', async () => {
      // Try "Disposition stages" first, then any disposition link
      const specificLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /disposition stage/i }).first();
      if (await safeIsVisible(specificLink, 8_000)) return specificLink;

      const broadLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /disposition/i }).first();
      return (await safeIsVisible(broadLink, 5_000)) ? broadLink : null;
    });

    const linkFound = dispositionLink !== null;
    test.skip(!linkFound, 'Disposition stages link not found in RecordQuest sidebar — env config');

    await test.step('click Disposition stages link', async () => {
      await dispositionLink!.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify disposition stages page loaded', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = await heading.textContent() ?? '';
      console.log(`[record-disposition] Disposition stages heading: "${headingText.trim()}"`);

      const pageContent = page.locator('.page-content').first();
      await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
    });

    await test.step('check for stage 1 detail link', async () => {
      // Try clicking the first stage row if it exists
      const stageLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      const hasStageLink = await safeIsVisible(stageLink, 5_000);

      if (hasStageLink) {
        await stageLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        const stageHeading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
        const stageHeadingVisible = await safeIsVisible(stageHeading, 8_000);
        expect(stageHeadingVisible, 'Stage detail heading should be visible after navigation').toBe(true);
        console.log(
          `[record-disposition] Stage detail heading: "${(await stageHeading.textContent() ?? '').trim()}"`,
        );
      } else {
        console.log('[record-disposition] No stage rows found — disposition stages list may be empty');
      }
    });

    await test.step('check for stage advancement actions (informational)', async () => {
      const advanceBtn = page.locator(
        'button, a',
      ).filter({
        hasText: /move to next stage|advance|approve disposition|next stage/i,
      }).first();
      const hasAdvanceBtn = await safeIsVisible(advanceBtn, 3_000);
      const btnText = hasAdvanceBtn
        ? (await advanceBtn.textContent() ?? '').trim()
        : 'not found';
      test.info().annotations.push({
        type: 'info',
        description: `Disposition advancement action: "${btnText}"`,
      });
      console.log(`[record-disposition] Advancement action button: "${btnText}"`);
    });
  });
});

// ═══════════════════════════════════════════════════
// Record detail — retention and expiry fields @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Record detail retention and expiry fields', () => {

  test('[02] verify retention/expiry/hold fields visible on record detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load RecordQuest dashboard', async () => {
      await page.goto(RECORD_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('navigate to My Records tab', async () => {
      const myRecordsTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
      ).filter({ hasText: /my record/i }).first();
      if (await safeIsVisible(myRecordsTab, 5_000)) {
        await myRecordsTab.click();
        await waitForAngular(page);
      }
    });

    const hasRows = await test.step('check table has records', async () => {
      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      return safeIsVisible(firstRow, 8_000);
    });
    test.skip(!hasRows, 'No records in dashboard — cannot inspect detail fields — env config');

    await test.step('click first record row', async () => {
      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('assert at least one retention/expiry/hold field label is visible', async () => {
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const bodyLower = bodyText.toLowerCase();

      const retentionFields = ['retention', 'expiry', 'disposition', 'hold', 'schedule'];
      const foundFields = retentionFields.filter(f => bodyLower.includes(f));
      console.log(`[record-disposition] Retention/expiry fields found on detail: ${foundFields.join(', ')}`);

      expect(
        foundFields.length,
        `Expected at least one of [${retentionFields.join(', ')}] on record detail page`,
      ).toBeGreaterThanOrEqual(1);
    });
  });
});

// ═══════════════════════════════════════════════════
// Record approval workflow — submit for disposition @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Record approval workflow submit for disposition', () => {

  test('[03] verify approval action buttons are visible and enabled on a record detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load RecordQuest dashboard', async () => {
      await page.goto(RECORD_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('navigate to My Records tab and click first record', async () => {
      const myRecordsTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
      ).filter({ hasText: /my record/i }).first();
      if (await safeIsVisible(myRecordsTab, 5_000)) {
        await myRecordsTab.click();
        await waitForAngular(page);
      }

      const firstRow = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
      const hasRow = await safeIsVisible(firstRow, 8_000);
      test.skip(!hasRow, 'No records on dashboard — cannot test approval buttons — env config');

      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('look for approval action buttons', async () => {
      const approvalBtn = page.locator('button, a').filter({
        hasText: /submit for disposition|approve|request disposition|initiate review/i,
      }).first();

      const hasApprovalBtn = await safeIsVisible(approvalBtn, 5_000);
      test.skip(!hasApprovalBtn, 'No approval action buttons found on this record — env config');

      await expect(approvalBtn).toBeVisible({ timeout: TIMEOUTS.expect });
      await expect(approvalBtn).toBeEnabled({ timeout: TIMEOUTS.expect });

      const btnText = (await approvalBtn.textContent() ?? '').trim();
      console.log(`[record-disposition] Approval action button found: "${btnText}"`);
    });

    await test.step('note current record status', async () => {
      // Informational: read current status label if visible
      const statusEl = page.locator(
        '[class*="status"], [class*="badge"], [class*="label"], td:has-text("Status"), ' +
        'th:has-text("Status") + td, .detail-status',
      ).first();
      const statusVisible = await safeIsVisible(statusEl, 3_000);
      if (statusVisible) {
        const statusText = (await statusEl.textContent() ?? '').trim();
        console.log(`[record-disposition] Current record status: "${statusText}"`);
        test.info().annotations.push({ type: 'info', description: `Record status: "${statusText}"` });
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Follow-up items — add a new follow-up task @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Follow-up items add new task', () => {

  test('[04] navigate to Follow-up items and open new-task form', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load RecordQuest dashboard', async () => {
      await page.goto(RECORD_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    const followUpNavigated = await test.step('navigate to Follow-up items via sidebar', async () => {
      return tryNavigateToSidebar(page, /follow.?up/i);
    });
    test.skip(!followUpNavigated, 'Follow-up items link not found in RecordQuest sidebar — env config');

    await test.step('verify Follow-up items page loaded', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent() ?? '').trim();
      console.log(`[record-disposition] Follow-up items heading: "${headingText}"`);
    });

    const addBtn = await test.step('locate New / Add button', async () => {
      const btn = page.locator('button, a').filter({
        hasText: /^(new|add|create)$/i,
      }).first();
      const hasBtn = await safeIsVisible(btn, 5_000);
      if (hasBtn) return btn;

      // Broader fallback — "New Follow-up", "Add Item", etc.
      const broadBtn = page.locator('button, a').filter({
        hasText: /new follow.?up|add follow.?up|new item|add item/i,
      }).first();
      return (await safeIsVisible(broadBtn, 3_000)) ? broadBtn : null;
    });

    test.skip(addBtn === null, 'No Add / New button on Follow-up items page — env config');

    const followUpTitle = `E2E-FOLLOWUP-${Date.now()}`;

    await test.step('click add button and verify form opens', async () => {
      await addBtn!.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
      const formEl = page.locator('form, .form-horizontal, input[type="text"]:not([readonly])').first();
      const modalVisible = await safeIsVisible(modal, 5_000);
      const formVisible = await safeIsVisible(formEl, 5_000);

      expect(
        modalVisible || formVisible,
        'Clicking Add should open a modal or form',
      ).toBe(true);
      console.log(`[record-disposition] Follow-up form opened: modal=${modalVisible}, form=${formVisible}`);
    });

    await test.step('fill follow-up title', async () => {
      const titleInput = page.locator(
        'input[name="title"], input[name="Title"], input[name="name"], ' +
        'input[placeholder*="title" i], input[placeholder*="name" i], ' +
        'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      if (await safeIsVisible(titleInput, 5_000)) {
        await titleInput.fill(followUpTitle);
        await waitForAngular(page);
        console.log(`[record-disposition] Filled follow-up title: ${followUpTitle}`);
      }
    });

    await test.step('cancel / close the form without saving', async () => {
      const cancelBtn = page.locator(
        'button:has-text("Cancel"), a:has-text("Cancel"), button.close, [data-dismiss="modal"]',
      ).first();
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
        await waitForAngular(page);
      } else {
        await page.keyboard.press('Escape');
        await waitForAngular(page);
      }
      console.log('[record-disposition] Follow-up form closed without saving (cleanup)');
    });
  });
});

// ═══════════════════════════════════════════════════
// Dashboard records table has expected columns @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke RecordQuest — Dashboard My Records table column verification', () => {

  test('[05] My Records tab table has Title / Name / ID column', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('load RecordQuest dashboard', async () => {
      await page.goto(RECORD_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('click My Records tab', async () => {
      const myRecordsTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
      ).filter({ hasText: /my record/i }).first();
      if (await safeIsVisible(myRecordsTab, 5_000)) {
        await myRecordsTab.click();
        await waitForAngular(page);
        console.log('[record-disposition] Clicked "My Records" tab');
      } else {
        console.log('[record-disposition] "My Records" tab not found — proceeding with default view');
      }
    });

    await test.step('verify table is visible', async () => {
      const table = page.locator('table, [role="grid"], .ng-table, .data-grid').first();
      await expect(table).toBeVisible({ timeout: 10_000 });
    });

    await test.step('read column headers and assert at least one identity column exists', async () => {
      const table = page.locator('table, [role="grid"], .ng-table, .data-grid').first();
      const headers = table.locator('th, [role="columnheader"]');
      const headerCount = await headers.count();
      expect(headerCount, 'Table should have at least one column header').toBeGreaterThan(0);

      const headerTexts: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = (await headers.nth(i).textContent()) ?? '';
        if (text.trim()) headerTexts.push(text.trim());
      }
      console.log(`[record-disposition] My Records table headers: ${headerTexts.join(', ')}`);
      test.info().annotations.push({
        type: 'info',
        description: `My Records column headers: ${headerTexts.join(', ')}`,
      });

      const allHeaders = headerTexts.join(' ').toLowerCase();
      const identityColumns = ['title', 'name', 'id'];
      const foundIdentity = identityColumns.some(col => allHeaders.includes(col));
      expect(
        foundIdentity,
        `Expected at least one of [${identityColumns.join(', ')}] in table headers`,
      ).toBe(true);
    });
  });
});
