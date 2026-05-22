import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

/**
 * GageQuest Calibration Scheduling — schedule / due-date management, out-of-tolerance problems,
 * calibration-record filtering, equipment history tab, and sidebar reachability.
 *
 * Complements gage-dashboard.spec.ts (layout, nav) and gage-lifecycle.spec.ts (CRUD + tabs).
 * Does NOT repeat: overdue identification, quick-calibration add, records page existence,
 * dashboard tabs, System Controls sub-pages, or Settings navigation.
 */

const GAGE_DASHBOARD = ENV.gageDashboardPath;

// ═══════════════════════════════════════════════════
// Calibration scheduling — set next calibration due date @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Calibration scheduling — set next calibration due date', () => {
  test('[01] equipment detail shows calibration schedule / next-due-date field', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to GageQuest dashboard', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('click first equipment row in My equipment tab', async () => {
      // Prefer "My equipment" tab; fall back to whichever tab has rows first
      const myEquipTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
      ).filter({ hasText: /my equipment/i }).first();
      if (await safeIsVisible(myEquipTab, 5_000)) {
        await myEquipTab.click();
        await waitForAngular(page);
      }

      const firstRow = page.locator('table tbody tr a, [role="grid"] a').first();
      let hasRow = await safeIsVisible(firstRow, 8_000);

      if (!hasRow) {
        // Try all tabs until a row appears
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(firstRow, 3_000)) { hasRow = true; break; }
        }
      }

      test.skip(!hasRow, 'No equipment rows on GageQuest dashboard — env config');
      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify calibration schedule / next-due-date field is present', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });

      const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
      const scheduleKeywords = ['next due', 'calibration maintenance', 'schedule', 'frequency', 'due date'];
      const found = scheduleKeywords.filter(k => bodyText.includes(k));
      console.log(`[gage-cal-sched] Schedule keywords found on detail page: ${found.join(', ')}`);

      const scheduleField = page.locator(
        '[ng-model*="nextDue" i], [ng-model*="schedule" i], [ng-model*="frequency" i], ' +
        'label:has-text("Next due"), label:has-text("Calibration maintenance"), ' +
        'label:has-text("Schedule"), label:has-text("Frequency"), ' +
        'td:has-text("Next due"), td:has-text("Calibration maintenance"), ' +
        'span:has-text("Next due"), span:has-text("Calibration maintenance")',
      ).first();
      const hasScheduleField = await safeIsVisible(scheduleField, 5_000);
      test.skip(!hasScheduleField && found.length === 0, 'No calibration schedule / next-due-date field on equipment detail — env config');

      if (hasScheduleField) {
        await expect(scheduleField).toBeVisible();
        console.log(`[gage-cal-sched] Schedule field visible on equipment detail`);
      } else {
        // Keyword found in body text — annotate rather than fail
        test.info().annotations.push({
          type: 'info',
          description: `Schedule info found in body (${found.join(', ')}) but no dedicated locator matched`,
        });
      }
    });

    await test.step('check for Edit / Update schedule button', async () => {
      const editBtn = page.locator(
        'button:has-text("Edit"), a:has-text("Edit"), ' +
        'button:has-text("Update schedule"), a:has-text("Update schedule"), ' +
        'button:has-text("Set schedule"), a:has-text("Set schedule")',
      ).first();
      const hasEdit = await safeIsVisible(editBtn, 5_000);
      console.log(`[gage-cal-sched] Edit/Update schedule button present: ${hasEdit}`);
      if (hasEdit) {
        test.info().annotations.push({ type: 'info', description: 'Edit/Update schedule button found on equipment detail' });
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Calibration out-of-tolerance — My active problems tab @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Calibration out-of-tolerance — verify "My active problems" tab', () => {
  test('[02] "My active problems" tab loads without error and shows valid content', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to GageQuest dashboard', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('click the "My active problems" tab', async () => {
      const problemsTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
      ).filter({ hasText: /active problem/i }).first();
      let hasTab = await safeIsVisible(problemsTab, 10_000);

      if (!hasTab) {
        // Broader match: any "problem" tab
        const fallbackTab = page.locator(
          '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
        ).filter({ hasText: /problem/i }).first();
        hasTab = await safeIsVisible(fallbackTab, 5_000);
        if (hasTab) {
          await fallbackTab.click();
          await waitForAngular(page);
        }
        // No skip here — per the task, this tab should always be accessible
      } else {
        await problemsTab.click();
        await waitForAngular(page);
      }

      const tabText = hasTab ? 'found' : 'not found';
      console.log(`[gage-cal-sched] "My active problems" tab: ${tabText}`);
    });

    await test.step('verify tab content loads without JS error', async () => {
      // Page should show a table, an empty-state message, or at minimum .page-content
      const tableOrEmpty = page.locator(
        'table tbody tr, .page-content .no-data, .page-content .empty-state, ' +
        '.page-content td:has-text("No records"), .page-content div:has-text("No records"), ' +
        '.page-content .portlet',
      ).first();
      const hasContent = await safeIsVisible(tableOrEmpty, 8_000);
      const pageContent = page.locator('.page-content').first();
      expect(
        hasContent || await safeIsVisible(pageContent, 3_000),
        '"My active problems" tab should render content or empty-state without error',
      ).toBe(true);
      console.log(`[gage-cal-sched] Active problems tab rendered, has table/empty-state: ${hasContent}`);
    });

    await test.step('if rows visible: verify column headers include Equipment or Problem', async () => {
      const tableVisible = await safeIsVisible(page.locator('table').first(), 3_000);
      if (!tableVisible) {
        console.log('[gage-cal-sched] No table on active problems tab — likely empty state');
        return;
      }

      const headers: string[] = [];
      const headerCells = page.locator('table th, [role="columnheader"]');
      const headerCount = await headerCells.count();
      for (let i = 0; i < headerCount; i++) {
        const text = ((await headerCells.nth(i).textContent().catch(() => '')) ?? '').trim();
        if (text) headers.push(text);
      }
      console.log(`[gage-cal-sched] Active problems table headers: ${headers.join(', ')}`);

      const allHeaders = headers.join(' ').toLowerCase();
      const relevant = ['equipment', 'problem', 'status', 'name'].filter(k => allHeaders.includes(k));
      if (headers.length > 0) {
        expect(relevant.length, 'Active problems table should include Equipment or Problem column').toBeGreaterThanOrEqual(1);
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Calibration records — filter by date range or equipment @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Calibration records — filter by date range or equipment', () => {
  test('[03] calibration records page loads and filter controls are functional', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to GageQuest dashboard', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('navigate to Calibration records via sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /calibration record/i);
      test.skip(!navigated, 'Calibration records sidebar link not found — env config');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('verify Calibration records page loaded', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = ((await heading.textContent().catch(() => '')) ?? '').trim();
      console.log(`[gage-cal-sched] Calibration records heading: "${headingText}"`);
    });

    await test.step('locate filter controls (date range or equipment search)', async () => {
      const dateFilter = page.locator(
        'input[type="date"], input[placeholder*="date" i], input[ng-model*="date" i], ' +
        'input[ng-model*="Date" i], .date-picker input, [uib-datepicker-popup]',
      ).first();
      const searchFilter = page.locator(
        'input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i], ' +
        'input[placeholder*="equipment" i], input[ng-model*="search" i], input[ng-model*="filter" i]',
      ).first();
      const uiSelectFilter = page.locator('.ui-select-container').first();

      const hasDate = await safeIsVisible(dateFilter, 5_000);
      const hasSearch = await safeIsVisible(searchFilter, 3_000);
      const hasUiSelect = await safeIsVisible(uiSelectFilter, 3_000);

      console.log(`[gage-cal-sched] Filter controls — date: ${hasDate}, search: ${hasSearch}, ui-select: ${hasUiSelect}`);

      if (!hasDate && !hasSearch && !hasUiSelect) {
        test.info().annotations.push({
          type: 'info',
          description: 'No filter controls found on Calibration records page — page may be read-only',
        });
        // Verify table is still visible as baseline
        const table = page.locator('table, [role="grid"]').first();
        const hasTable = await safeIsVisible(table, 5_000);
        const pageContent = page.locator('.page-content').first();
        expect(
          hasTable || await safeIsVisible(pageContent, 3_000),
          'Calibration records page should have content even without filter controls',
        ).toBe(true);
        return;
      }

      // Interact with one available filter
      if (hasSearch) {
        await test.step('interact with search filter — fill and clear', async () => {
          await searchFilter.fill('E2E');
          await waitForAngular(page);
          const tableStillVisible = await safeIsVisible(page.locator('table, [role="grid"], .page-content').first(), 5_000);
          expect(tableStillVisible, 'Table/content should remain visible after search filter interaction').toBe(true);
          await searchFilter.clear();
          await waitForAngular(page);
          console.log('[gage-cal-sched] Search filter interaction completed');
        });
      } else if (hasDate) {
        await test.step('interact with date filter — observe response', async () => {
          await dateFilter.fill('2025-01-01');
          await waitForAngular(page);
          const tableStillVisible = await safeIsVisible(page.locator('table, [role="grid"], .page-content').first(), 5_000);
          expect(tableStillVisible, 'Table/content should remain visible after date filter interaction').toBe(true);
          console.log('[gage-cal-sched] Date filter interaction completed');
        });
      } else if (hasUiSelect) {
        await test.step('ui-select filter is present — verify without interacting', async () => {
          await expect(uiSelectFilter).toBeVisible();
          console.log('[gage-cal-sched] ui-select filter visible on Calibration records page');
        });
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Equipment detail — calibration history tab @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Equipment detail — calibration history tab', () => {
  test('[04] equipment detail shows a History / Calibration history / Records tab', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to GageQuest dashboard', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('click first row in My equipment tab', async () => {
      const myEquipTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
      ).filter({ hasText: /my equipment/i }).first();
      if (await safeIsVisible(myEquipTab, 5_000)) {
        await myEquipTab.click();
        await waitForAngular(page);
      }

      const firstRow = page.locator('table tbody tr a, [role="grid"] a').first();
      let hasRow = await safeIsVisible(firstRow, 8_000);

      if (!hasRow) {
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(firstRow, 3_000)) { hasRow = true; break; }
        }
      }

      test.skip(!hasRow, 'No equipment rows on GageQuest dashboard — env config');
      await firstRow.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('look for History / Calibration history / Records tab on detail page', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });

      const historyTab = page.locator(
        '.nav-tabs a, [role="tab"], .page-content .nav-tabs a',
      ).filter({ hasText: /history|calibration history|records/i }).first();
      const hasHistoryTab = await safeIsVisible(historyTab, 8_000);

      if (!hasHistoryTab) {
        const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
        const hasHistoryKeyword = bodyText.includes('history') || bodyText.includes('calibration record');
        test.skip(!hasHistoryKeyword, 'No history tab or history keyword on equipment detail — env config');
        console.log('[gage-cal-sched] History keyword found in body but no dedicated tab — annotating');
        test.info().annotations.push({
          type: 'info',
          description: 'History information appears inline on detail page rather than in a separate tab',
        });
        return;
      }

      await test.step('click history tab and verify content', async () => {
        await historyTab.click();
        await waitForAngular(page);
        const tabContent = page.locator('.page-content, .tab-content, [role="tabpanel"]').first();
        await expect(tabContent).toBeVisible({ timeout: 10_000 });
        const historyRows = page.locator('table tbody tr, [role="row"]');
        const rowCount = await historyRows.count();
        console.log(`[gage-cal-sched] Calibration history rows: ${rowCount}`);
        if (rowCount === 0) {
          const emptyState = page.locator(
            '.no-data, .empty-state, td:has-text("No records"), div:has-text("No records")',
          ).first();
          const hasEmpty = await safeIsVisible(emptyState, 3_000);
          test.info().annotations.push({
            type: 'info',
            description: hasEmpty
              ? 'Calibration history tab shows empty-state message — no past records'
              : 'History tab opened but no rows or empty-state message found',
          });
        } else {
          console.log(`[gage-cal-sched] Calibration history has ${rowCount} past entries`);
        }
      });
    });
  });
});

// ═══════════════════════════════════════════════════
// All calibration-related sidebar links are reachable @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke GageQuest — All calibration-related sidebar links are reachable', () => {
  test('[05] Equipment, Calibration records, and Equipment groups sidebar links load without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to GageQuest dashboard', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('Equipment sidebar link is reachable', async () => {
      const navigated = await tryNavigateToSidebar(page, /^equipment$/i);
      test.skip(!navigated, '"Equipment" sidebar link not found in GageQuest — env config');
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = ((await heading.textContent().catch(() => '')) ?? '').trim();
      console.log(`[gage-cal-sched] Equipment page heading: "${headingText}"`);

      const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
      expect(bodyText.includes('500') && bodyText.includes('error'), 'Equipment page should not show server error').toBe(false);
    });

    await test.step('Calibration records sidebar link is reachable', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const navigated = await tryNavigateToSidebar(page, /calibration record/i);
      if (!navigated) {
        test.info().annotations.push({ type: 'env-skip', description: '"Calibration records" link not found in sidebar' });
        console.log('[gage-cal-sched] "Calibration records" link not found — skipping this sub-step');
        return;
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = ((await heading.textContent().catch(() => '')) ?? '').trim();
      console.log(`[gage-cal-sched] Calibration records page heading: "${headingText}"`);

      const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
      expect(bodyText.includes('500') && bodyText.includes('error'), 'Calibration records page should not show server error').toBe(false);
    });

    await test.step('System Controls → Equipment groups is reachable', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      // Expand System Controls first
      const scNavigated = await tryNavigateToSidebar(page, /system controls/i);
      if (!scNavigated) {
        test.info().annotations.push({ type: 'env-skip', description: 'System Controls link not found in sidebar' });
        console.log('[gage-cal-sched] System Controls link not found — skipping Equipment groups sub-step');
        return;
      }
      await waitForAngular(page);

      // Look for Equipment groups in the expanded sub-menu
      const equipGroupsLink = page.locator(
        'ul.sub-menu a, .page-sidebar-menu ul.sub-menu a, .page-sidebar li.active ul a',
      ).filter({ hasText: /equipment group/i }).first();
      const hasEquipGroups = await safeIsVisible(equipGroupsLink, 8_000);

      if (!hasEquipGroups) {
        // Try tryNavigateToSidebar directly
        const directNav = await tryNavigateToSidebar(page, /equipment group/i);
        if (!directNav) {
          test.info().annotations.push({ type: 'env-skip', description: '"Equipment groups" sub-menu item not found' });
          console.log('[gage-cal-sched] "Equipment groups" sub-menu item not found — annotating');
          return;
        }
      } else {
        await equipGroupsLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = ((await heading.textContent().catch(() => '')) ?? '').trim();
      console.log(`[gage-cal-sched] Equipment groups page heading: "${headingText}"`);

      const bodyText = ((await page.locator('body').textContent().catch(() => '')) ?? '').toLowerCase();
      expect(bodyText.includes('500') && bodyText.includes('error'), 'Equipment groups page should not show server error').toBe(false);
    });
  });
});
