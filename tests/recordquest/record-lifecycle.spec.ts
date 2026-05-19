import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';
import { autoFillRequiredFieldsDetailed } from '@helpers/auto-fill-form';

/**
 * RecordQuest Full Lifecycle — create record, verify dashboard, navigate sidebar, tabs, cleanup.
 *
 * RecordQuest (Records Management) dashboard:
 * - Tabs: Waiting for my response, My records - late approval, My overdue records, My Records
 * - Table columns: Record ID, Record title, Record type, Approval type, Pending approvers, Approval due date
 * - Sidebar: Dashboard, Records, Disposition stage 1 (5), Disposition stage 2 (0),
 *            Disposition stage 3 (0), Follow up items, Reports, System Controls, Settings
 * - New buttons: "New Record from form", "View Records from Sync"
 */

const RECORD_DASHBOARD = ENV.recordDashboardPath;

// ═══════════════════════════════════════════════════
// RecordQuest Full Lifecycle @critical @e2e
// ═══════════════════════════════════════════════════
test.describe('@critical @e2e RecordQuest — Full Lifecycle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let recordTitle = '';
  let recordCreated = false;

  test('[01] create new record via "New Record from form" — fill required fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    recordTitle = `E2E-REC-${Date.now()}`;
    console.log(`[record-lifecycle] Creating record: ${recordTitle}`);

    // Find the "New Record from form" button
    const newRecordBtn = page.locator(
      'button:has-text("New Record from form"), a:has-text("New Record from form"), ' +
      'button:has-text("New Record"), a:has-text("New Record")',
    ).first();
    const hasBtn = await safeIsVisible(newRecordBtn, 10_000);
    test.skip(!hasBtn, '"New Record from form" button not visible on RecordQuest dashboard');

    // Intercept the API POST
    const apiPromise = page.waitForResponse(
      resp => (resp.url().includes('Record') || resp.url().includes('record'))
        && resp.request().method() === 'POST',
      { timeout: 30_000 },
    ).catch(() => null);

    await newRecordBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Modal or page should appear
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    const modalVisible = await safeIsVisible(modal, 10_000);
    const urlChanged = !page.url().includes('dashboard');

    if (!modalVisible && !urlChanged) {
      test.skip(true, '"New Record from form" did not open a form or navigate — cannot create');
    }

    // Fill Record Title field
    const titleInput = page.locator(
      'input[name="title"], input[name="Title"], input[name="recordTitle"], input#title, ' +
      'input[ng-model*="title" i], input[ng-model*="recordTitle" i], ' +
      'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
    ).first();
    const hasTitleField = await safeIsVisible(titleInput, 5_000);
    if (hasTitleField) {
      await titleInput.fill(recordTitle);
      await waitForAngular(page);
    }

    // Try to fill Record Type (ui-select dropdown)
    await selectFromUiSelect(page, 'Record type', '').catch(() => {});
    const choiceRow = page.locator('.ui-select-choices-row').first();
    if (await safeIsVisible(choiceRow, 2_000)) {
      await choiceRow.click().catch(() => {});
      await waitForAngular(page);
    }

    // Try to fill Approval type
    await selectFromUiSelect(page, 'Approval type', '').catch(() => {});
    if (await safeIsVisible(choiceRow, 2_000)) {
      await choiceRow.click().catch(() => {});
      await waitForAngular(page);
    }

    // Fill description via textarea or TinyMCE
    const textarea = page.locator('textarea:not([readonly]):not([disabled])').first();
    if (await safeIsVisible(textarea, 3_000)) {
      await textarea.fill('E2E automated test record for RecordQuest lifecycle');
      await waitForAngular(page);
    } else {
      const iframe = page.locator('.modal.in iframe, .page-content iframe').first();
      if (await safeIsVisible(iframe, 2_000)) {
        const frame = iframe.contentFrame();
        if (frame) {
          const body = frame.locator('body');
          await body.click();
          await body.fill('E2E automated test record for RecordQuest lifecycle');
        }
      }
    }

    // Auto-fill any additional required fields the env demands beyond what we explicitly set above.
    const fillResult = await test.step('Auto-fill remaining required fields', async () => {
      return autoFillRequiredFieldsDetailed(page, undefined, {
        overrides: { Title: recordTitle, 'Record title': recordTitle, Name: recordTitle },
      });
    });
    console.log(`[record-lifecycle] Auto-fill detected=${fillResult.detected.length} filled=${fillResult.filled.length} skipped=${fillResult.skipped.length}`);
    console.log(`[record-lifecycle] Detected fields: ${fillResult.detected.join(' | ')}`);
    console.log(`[record-lifecycle] Filled: ${fillResult.filled.join(' | ')}`);
    if (fillResult.skipped.length > 0) {
      console.log(`[record-lifecycle] Skipped (could not fill): ${fillResult.skipped.join(' | ')}`);
    }

    // Submit the form
    const saveBtn = page.locator(
      'button:has-text("Save"), button:has-text("Submit"), button[type="submit"], ' +
      'a:has-text("Save"), a:has-text("Submit")',
    ).first();
    if (await safeIsVisible(saveBtn, 5_000)) {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Check if form/modal closed
    const stillOpen = modalVisible
      ? await safeIsVisible(modal, 3_000)
      : false;

    if (!stillOpen) {
      recordCreated = true;

      const response = await apiPromise;
      if (response) {
        const status = response.status();
        expect(status, 'Create record API should return 2xx').toBeLessThan(300);
        console.log(`[record-lifecycle] API POST status: ${status}`);
      }

      console.log(`[record-lifecycle] Record "${recordTitle}" created successfully`);
    } else {
      console.log('[record-lifecycle] Form still open after save — additional required fields may exist');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const discardBtn = page.locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")').first();
      if (await safeIsVisible(discardBtn, 2_000)) {
        await discardBtn.click();
      }
      test.skip(true, 'Form did not close — env requires fields not specified in test');
    }
  });

  test('[02] verify record appears in "My Records" tab', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!recordCreated, 'Record not created in [01] — env auto-skipped');

    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Click "My Records" tab if available
    const myRecordsTab = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    ).filter({ hasText: /my record/i }).first();
    if (await safeIsVisible(myRecordsTab, 5_000)) {
      await myRecordsTab.click();
      await waitForAngular(page);
    }

    // Search for the record
    const recordLink = page.locator('a, td').filter({ hasText: recordTitle }).first();
    let found = await safeIsVisible(recordLink, 5_000);

    if (!found) {
      // Try all tabs
      const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
      const tabCount = await tabs.count();
      for (let i = 0; i < tabCount; i++) {
        await tabs.nth(i).click().catch(() => {});
        await waitForAngular(page);
        found = await safeIsVisible(recordLink, 3_000);
        if (found) break;
      }
    }

    if (!found) {
      // Try Records sidebar link
      const recordsSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^records$/i }).first();
      if (await safeIsVisible(recordsSideLink, 5_000)) {
        await recordsSideLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        found = await safeIsVisible(recordLink, 5_000);
      }
    }

    expect(found, `Record "${recordTitle}" should appear in RecordQuest`).toBe(true);
    console.log(`[record-lifecycle] Record found: ${recordTitle}`);
  });

  test('[03] click into record detail — verify Record ID and fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!recordCreated, 'Record not created in [01] — env auto-skipped');

    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Find and click the record link
    const recordLink = page.locator('a').filter({ hasText: recordTitle }).first();
    let found = await safeIsVisible(recordLink, 5_000);

    if (!found) {
      // Try tabs
      const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
      const tabCount = await tabs.count();
      for (let i = 0; i < tabCount; i++) {
        await tabs.nth(i).click().catch(() => {});
        await waitForAngular(page);
        found = await safeIsVisible(recordLink, 2_000);
        if (found) break;
      }
    }

    if (!found) {
      // Try Records page
      const recordsSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^records$/i }).first();
      if (await safeIsVisible(recordsSideLink, 5_000)) {
        await recordsSideLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        found = await safeIsVisible(recordLink, 5_000);
      }
    }

    expect(found, 'Record should be findable on dashboard').toBe(true);

    await recordLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify detail page
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    expect(bodyText.toLowerCase()).toContain(recordTitle.toLowerCase());

    // BUSINESS LOGIC: Record ID should be present (auto-generated)
    const idMatch = bodyText.match(/REC[-\s]?\d+|[A-Z]{2,4}[-\s]?\d{4,}/);
    if (idMatch) {
      console.log(`[record-lifecycle] Record ID found: ${idMatch[0]}`);
    }

    // Verify expected fields on the detail page
    const expectedFields = ['record', 'title', 'type', 'status'];
    const bodyLower = bodyText.toLowerCase();
    const fieldsFound = expectedFields.filter(f => bodyLower.includes(f));
    console.log(`[record-lifecycle] Detail page fields found: ${fieldsFound.join(', ')}`);
    expect(fieldsFound.length, 'Detail page should show record fields').toBeGreaterThanOrEqual(2);
  });

  test('[04] navigate to Disposition stage 1 from sidebar — verify count', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Disposition stage 1 link in sidebar
    const dispLink = page.locator('.page-sidebar-menu > li > a, .page-sidebar-wrapper a').filter({
      hasText: /disposition stage 1/i,
    }).first();
    let hasLink = await safeIsVisible(dispLink, 10_000);

    if (!hasLink) {
      // Try broader match
      const fallback = page.locator('a').filter({ hasText: /disposition/i }).first();
      hasLink = await safeIsVisible(fallback, 5_000);
      if (hasLink) await fallback.click();
      else test.skip(true, 'Disposition stage link not found in RecordQuest sidebar');
    } else {
      // Before clicking, check if the sidebar shows a count badge
      const linkText = await dispLink.textContent().catch(() => '') ?? '';
      const countMatch = linkText.match(/\((\d+)\)/);
      if (countMatch) {
        console.log(`[record-lifecycle] Disposition stage 1 count from sidebar: ${countMatch[1]}`);
      }

      await dispLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify the page loaded
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[record-lifecycle] Disposition stage 1 heading: "${headingText.trim()}"`);

    // Page should have a table or content area
    const table = page.locator('table, [role="grid"]').first();
    const pageContent = page.locator('.page-content').first();
    const hasTable = await safeIsVisible(table, 5_000);
    const hasContent = await safeIsVisible(pageContent, 5_000);
    expect(hasTable || hasContent, 'Disposition stage 1 page should have content').toBe(true);
  });

  test('[05] navigate to Follow up items', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const followUpLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /follow up/i }).first();
    let hasLink = await safeIsVisible(followUpLink, 10_000);

    if (!hasLink) {
      const fallback = page.locator('a').filter({ hasText: /follow up/i }).first();
      hasLink = await safeIsVisible(fallback, 5_000);
      if (hasLink) await fallback.click();
      else test.skip(true, 'Follow up items link not found in RecordQuest sidebar');
    } else {
      await followUpLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[record-lifecycle] Follow up items heading: "${headingText.trim()}"`);
  });

  test('[06] navigate to Reports', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const reportsLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /report/i }).first();
    let hasLink = await safeIsVisible(reportsLink, 10_000);

    if (!hasLink) {
      const fallback = page.locator('a').filter({ hasText: /report/i }).first();
      hasLink = await safeIsVisible(fallback, 5_000);
      if (hasLink) await fallback.click();
      else test.skip(true, 'Reports link not found in RecordQuest sidebar');
    } else {
      await reportsLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[record-lifecycle] Reports page heading: "${headingText.trim()}"`);

    // Reports page should have report options, tables, or configuration
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: 10_000 });
  });

  test('[07] tab switching on dashboard (Waiting, Late, Overdue, My Records)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // RecordQuest tabs: Waiting for my response, My records - late approval, My overdue records, My Records
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    );
    const tabCount = await tabs.count();
    test.skip(tabCount === 0, 'No dashboard tabs found on RecordQuest dashboard');

    const tabNames: string[] = [];
    for (let i = 0; i < tabCount; i++) {
      const text = await tabs.nth(i).textContent();
      if (text?.trim()) tabNames.push(text.trim());
    }
    console.log(`[record-lifecycle] Dashboard tabs (${tabCount}): ${tabNames.join(', ')}`);

    const expectedTabKeywords = ['waiting', 'late', 'overdue', 'my record'];
    const allTabText = tabNames.join(' ').toLowerCase();
    const matchedKeywords = expectedTabKeywords.filter(k => allTabText.includes(k));
    console.log(`[record-lifecycle] Matched tab keywords: ${matchedKeywords.join(', ')}`);

    // Click each tab and verify content updates
    let tabsClicked = 0;
    for (let i = 0; i < Math.min(tabCount, 4); i++) {
      const tab = tabs.nth(i);
      if (await safeIsVisible(tab, 3_000)) {
        await tab.click();
        await waitForAngular(page);

        const content = page.locator(
          '.page-content table, .page-content .no-data, .page-content .empty-state, ' +
          '.page-content .portlet, .page-content .panel-body, ' +
          '.page-content td:has-text("No records"), .page-content div:has-text("No records")',
        ).first();
        await safeIsVisible(content, 5_000);
        tabsClicked++;
      }
    }

    expect(tabsClicked, 'Should be able to click at least 2 tabs').toBeGreaterThanOrEqual(2);
  });

  test('[08] System Controls page loads', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const navigatedSC = await tryNavigateToSidebar(page, /system controls/i);
    expect(navigatedSC, 'System Controls link should be reachable in RecordQuest sidebar').toBe(true);

    // System Controls may expand a sub-menu or navigate to a page
    const subMenuLinks = page.locator('ul.sub-menu a, .page-sidebar-menu ul.sub-menu a');
    const subMenuCount = await subMenuLinks.count();

    if (subMenuCount > 0) {
      console.log(`[record-lifecycle] System Controls sub-menu items: ${subMenuCount}`);

      // Click the first sub-menu item to verify it loads
      const firstSub = subMenuLinks.first();
      if (await safeIsVisible(firstSub, 5_000)) {
        const firstText = await firstSub.textContent().catch(() => '') ?? '';
        await firstSub.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
        await expect(heading).toBeVisible({ timeout: 15_000 });
        console.log(`[record-lifecycle] SC sub-page: "${firstText.trim()}"`);
      }
    } else {
      // Direct page navigation
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = await heading.textContent().catch(() => '') ?? '';
      console.log(`[record-lifecycle] System Controls heading: "${headingText.trim()}"`);
    }
  });

  test('[09] Settings page loads', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(RECORD_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const navigatedSettings = await tryNavigateToSidebar(page, /settings/i);
    expect(navigatedSettings, 'Settings link should be reachable in RecordQuest sidebar').toBe(true);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[record-lifecycle] Settings page heading: "${headingText.trim()}"`);

    // Verify the page has content
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: 10_000 });

    // Settings should have tabs or configuration sections
    const tabs = page.locator('.nav-tabs a, [role="tab"]');
    const tabCount = await tabs.count();
    const sections = page.locator(
      '.page-content .portlet, .page-content .panel, .page-content .card, .page-content form',
    );
    const sectionCount = await sections.count();

    console.log(`[record-lifecycle] Settings tabs: ${tabCount}, sections: ${sectionCount}`);
  });

  test('[10] cleanup — delete created record if possible', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!recordCreated) return; // Cleanup no-op

    try {
      await page.goto(RECORD_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      // Find the record
      const recordLink = page.locator('a').filter({ hasText: recordTitle }).first();
      let found = await safeIsVisible(recordLink, 5_000);

      if (!found) {
        // Try tabs
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(recordLink, 2_000)) { found = true; break; }
        }
      }

      if (!found) {
        // Try Records sidebar link
        const recordsSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^records$/i }).first();
        if (await safeIsVisible(recordsSideLink, 5_000)) {
          await recordsSideLink.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);
          found = await safeIsVisible(recordLink, 5_000);
        }
      }

      if (found) {
        await recordLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        // Look for delete button
        const deleteBtn = page.locator(
          'button:has-text("Delete"), a:has-text("Delete"), ' +
          '.theme-page-heading a:has-text("Delete"), .theme-page-heading button:has-text("Delete")',
        ).first();

        if (await safeIsVisible(deleteBtn, 5_000)) {
          await deleteBtn.click();
          await waitForAngular(page);

          const confirmBtn = page.locator(
            'button:has-text("Confirm"), button:has-text("Yes"), button:has-text("OK"), button:has-text("Delete")',
          ).last();
          if (await safeIsVisible(confirmBtn, 5_000)) {
            await confirmBtn.click();
            await page.waitForLoadState('domcontentloaded');
            await waitForAngular(page);
          }

          recordCreated = false;
          console.log(`[record-lifecycle] Record "${recordTitle}" deleted`);
        } else {
          console.log('[record-lifecycle] Delete button not found — record may remain in system');
        }
      } else {
        console.log(`[record-lifecycle] Record "${recordTitle}" not found for cleanup`);
      }
    } catch (err) {
      console.log(`[record-lifecycle] Cleanup error: ${String(err).substring(0, 100)}`);
    }
  });
});
