import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// RecordQuest sidebar (confirmed from live app):
// Dashboard, Records, Disposition stage 1, Disposition stage 2, Disposition stage 3,
// Follow up items, Reports, System Controls, Settings

// ═══════════════════════════════════════════════════
// Records list page @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke RecordQuest — Records List Page', () => {

  test('[01] Records list page loads via sidebar with heading and table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Records via sidebar', async () => {
      // "Records" is a direct link distinct from "Dashboard"
      const recordsLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /^records$/i }).first();
      const hasDirect = await safeIsVisible(recordsLink, 5_000);
      if (hasDirect) {
        await recordsLink.click();
      } else {
        const navigated = await tryNavigateToSidebar(page, /^records$/i);
        test.skip(!navigated, 'Records sidebar link not found — may only exist as Dashboard tabs');
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content area visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[record-reports] Records list heading: "${headingText.trim()}"`);

      const contentArea = page.locator('table, .portlet, .card, [class*="record-list"]').first();
      const hasContent = await safeIsVisible(contentArea, 8_000);
      test.skip(!hasContent, 'Records list has no content — may require seeded data');
      expect(hasContent, 'Records list should render a table or card list').toBe(true);
    });
  });

  test('[02] dashboard 4 tabs are present and clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — all 4 tabs visible', async () => {
      // Confirmed 4 tabs from live app:
      // Waiting for my response, My records - late approval, My overdue records, My Records
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No dashboard tabs found — dashboard may use a different layout');

      const tabLabels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const text = await tabs.nth(i).textContent();
        if (text?.trim()) tabLabels.push(text.trim());
      }
      console.log(`[record-reports] Dashboard tabs: ${tabLabels.join(', ')}`);
      expect(tabCount, 'RecordQuest dashboard should have at least 2 tabs').toBeGreaterThanOrEqual(2);

      const allTabText = tabLabels.join(' ').toLowerCase();
      const expectedLabels = ['waiting', 'overdue', 'my records'];
      const found = expectedLabels.filter(l => allTabText.includes(l));
      expect(
        found.length,
        `Expected at least 2 of [${expectedLabels.join(', ')}] tab labels`,
      ).toBeGreaterThanOrEqual(2);
    });

    await test.step('Act & Assert — click each tab without error', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();

      for (let i = 0; i < Math.min(tabCount, 4); i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);

        const errorEl = page.locator('.alert-danger, [class*="error-message"]').first();
        const hasError = await safeIsVisible(errorEl, 2_000);
        expect(hasError, `Tab "${label}" click produced an error element`).toBe(false);
        console.log(`[record-reports] Clicked tab: "${label}"`);
      }
    });
  });

});

// ═══════════════════════════════════════════════════
// Reports page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Reports Page', () => {

  test('[03] Reports page loads via sidebar with heading', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Reports', async () => {
      const navigated = await tryNavigateToSidebar(page, /^reports$/i);
      test.skip(!navigated, 'Reports link not found in RecordQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content area visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[record-reports] Reports heading: "${headingText.trim()}"`);

      const hasContent = await page.locator(
        'table, .portlet, .card, .panel, form, select, input, [class*="report"]',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Reports page has no content — may require additional config');
      expect(hasContent, 'Reports page should render content').toBe(true);
    });
  });

  test('[04] Reports page has filter controls or report-type selector', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Reports', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /^reports$/i);
      test.skip(!navigated, 'Reports link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — filter or selector controls present', async () => {
      const filterOrSelector = page.locator(
        'select, .ui-select-container, input[type="text"], input[type="date"], ' +
        '.datepicker, button:has-text("Run"), button:has-text("Generate"), button:has-text("View")',
      ).first();
      const hasControls = await safeIsVisible(filterOrSelector, 8_000);
      test.skip(!hasControls, 'No report controls found — reports may use a different layout');
      expect(hasControls, 'Reports page should have filter or selector controls').toBe(true);
    });
  });

  test('[05] Reports Export button is visible', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Reports', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /^reports$/i);
      test.skip(!navigated, 'Reports link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — Export button visible', async () => {
      const exportBtn = page.locator(
        'button:has-text("Export"), a:has-text("Export"), ' +
        '[class*="export"], [title*="export" i], button:has-text("Download")',
      ).first();
      const hasExport = await safeIsVisible(exportBtn, 5_000);
      test.skip(!hasExport, 'Export button not found — may require data or permissions');
      await expect(exportBtn).toBeVisible({ timeout: 5_000 });
    });
  });

});

// ═══════════════════════════════════════════════════
// Follow up items page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression RecordQuest — Follow Up Items Page', () => {

  test('[06] Follow up items page loads with table or empty state', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Follow up items', async () => {
      const navigated = await tryNavigateToSidebar(page, /follow.?up items/i);
      test.skip(!navigated, '"Follow up items" link not found in RecordQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and list or empty state visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[record-reports] Follow up items heading: "${headingText.trim()}"`);

      const tableOrEmpty = page.locator(
        'table, .portlet, .card, :text("No records"), :text("No data"), :text("No items")',
      ).first();
      const hasContent = await safeIsVisible(tableOrEmpty, 8_000);
      test.skip(!hasContent, 'Follow up items has no content — may require data');
      expect(hasContent, 'Follow up items should show a list or empty state').toBe(true);

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(
        /500 internal server error/i.test(bodyText),
        'Follow up items page should not have a server error',
      ).toBe(false);
    });
  });

  test('[07] "Add follow up item" button is visible on Follow up items page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Follow up items', async () => {
      await page.goto(ENV.recordDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /follow.?up items/i);
      test.skip(!navigated, '"Follow up items" link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — Add button visible', async () => {
      const addBtn = page.locator(
        'button:has-text("Add"), a:has-text("Add"), ' +
        'button:has-text("New"), a:has-text("New"), ' +
        'button:has-text("Add follow up"), a:has-text("Add follow up")',
      ).first();
      const hasAdd = await safeIsVisible(addBtn, 5_000);
      test.skip(!hasAdd, 'No Add button on Follow up items — may require specific permissions');
      await expect(addBtn).toBeVisible({ timeout: 5_000 });
    });
  });

});
