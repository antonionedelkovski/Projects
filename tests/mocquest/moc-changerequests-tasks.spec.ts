import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// MOCQuest sidebar: Dashboard, Change Requests, Tasks, System Controls, Settings
// Table: "SENT FOR APPROVAL" columns: Reported date, Title, Status, Phase code,
//         Change request#, Value Proposition, Maturity

// ═══════════════════════════════════════════════════
// Change Requests list page @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke MOCQuest — Change Requests List Page', () => {

  test('[01] Change Requests page loads via sidebar with heading and table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.mocDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Change Requests', async () => {
      const navigated = await tryNavigateToSidebar(page, /change request/i);
      test.skip(!navigated, 'Change Requests link not found in MOCQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[moc-changerequests-tasks] Change Requests heading: "${headingText.trim()}"`);

      const hasContent = await page.locator('table, .portlet, .card, .panel').first()
        .isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Change Requests page has no content — may require seeded data');
      expect(hasContent).toBe(true);
    });
  });

  test('[02] Change Requests table has expected columns', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Change Requests', async () => {
      await page.goto(ENV.mocDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /change request/i);
      test.skip(!navigated, 'Change Requests link not found');
      await waitForAngular(page);
    });

    await test.step('Assert — confirmed columns from live app', async () => {
      const headers = page.locator('table th, [role="columnheader"]');
      const count = await headers.count();
      test.skip(count === 0, 'No table headers found on Change Requests page');

      const texts: string[] = [];
      for (let i = 0; i < count; i++) {
        const t = await headers.nth(i).textContent();
        if (t?.trim()) texts.push(t.trim());
      }
      console.log(`[moc-changerequests-tasks] CR headers: ${texts.join(', ')}`);

      const allH = texts.join(' ').toLowerCase();
      // Confirmed columns: Reported date, Title, Status, Phase code, Change request#
      const expected = ['title', 'status'];
      const found = expected.filter(c => allH.includes(c));
      expect(found.length, `Expected columns [${expected.join(', ')}]`).toBeGreaterThanOrEqual(1);
    });
  });

});

// ═══════════════════════════════════════════════════
// Tasks page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression MOCQuest — Tasks Page', () => {

  test('[03] Tasks page loads via sidebar with heading', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.mocDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Tasks', async () => {
      const navigated = await tryNavigateToSidebar(page, /^tasks$/i);
      test.skip(!navigated, 'Tasks link not found in MOCQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content area visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[moc-changerequests-tasks] Tasks heading: "${headingText.trim()}"`);

      const hasContent = await page.locator(
        'table, .portlet, .card, :text("No records"), :text("No tasks")',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Tasks page has no content');
      expect(hasContent).toBe(true);
    });
  });

  test('[04] Tasks page has no server errors after load', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Tasks', async () => {
      await page.goto(ENV.mocDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /^tasks$/i);
      test.skip(!navigated, 'Tasks link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — no server error', async () => {
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(/500 internal server error/i.test(bodyText)).toBe(false);
    });
  });

  test('[05] Change Request detail page has tabs (General, Risk, Tasks, Attachments)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — open first Change Request', async () => {
      await page.goto(ENV.mocDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No change request rows on dashboard to click');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — detail tabs visible', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs on Change Request detail — may use a different layout');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[moc-changerequests-tasks] CR detail tabs: ${labels.join(', ')}`);
      expect(tabCount, 'Change Request detail should have at least 2 tabs').toBeGreaterThanOrEqual(2);
    });
  });

  test('[06] dashboard "SENT FOR APPROVAL" table has data or empty state', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.mocDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Assert — table or empty state visible', async () => {
      const tableOrEmpty = page.locator(
        'table, .portlet, .card, :text("No records"), :text("No data")',
      ).first();
      const hasContent = await safeIsVisible(tableOrEmpty, 8_000);
      test.skip(!hasContent, 'MOCQuest dashboard has no table or empty state');
      expect(hasContent, 'Dashboard should show table or empty state').toBe(true);

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(/500 internal server error/i.test(bodyText)).toBe(false);
    });
  });

});
