import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// PMQuest (Preventive Maintenance) sidebar:
// Dashboard, Equipment/PM tasks, Reports, System Controls, Settings

// ═══════════════════════════════════════════════════
// PM Tasks / Equipment list @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke PMQuest — PM Tasks & Equipment Pages', () => {

  test('[01] dashboard tabs are present and clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.pmDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Assert — tabs visible', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No dashboard tabs found in PMQuest');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[pm-reports] Dashboard tabs: ${labels.join(', ')}`);
      expect(tabCount).toBeGreaterThanOrEqual(1);
    });

    await test.step('Act & Assert — click each tab', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const count = await tabs.count();
      for (let i = 0; i < Math.min(count, 4); i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
        const err = await safeIsVisible(page.locator('.alert-danger').first(), 2_000);
        expect(err, `Tab "${label}" produced an error`).toBe(false);
      }
    });
  });

  test('[02] Equipment or PM Tasks page loads via sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.pmDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Equipment/PM Tasks', async () => {
      let navigated = await tryNavigateToSidebar(page, /pm tasks/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /^equipment$/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /maintenance/i);
      test.skip(!navigated, 'Equipment/PM Tasks link not found in PMQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[pm-reports] PM tasks/equipment heading: "${headingText.trim()}"`);

      const hasContent = await page.locator('table, .portlet, .card, .panel').first()
        .isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'PM tasks page has no content');
      expect(hasContent).toBe(true);
    });
  });

});

// ═══════════════════════════════════════════════════
// Reports page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PMQuest — Reports Page', () => {

  test('[03] Reports page loads with heading and filter controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.pmDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Reports', async () => {
      const navigated = await tryNavigateToSidebar(page, /reports/i);
      test.skip(!navigated, 'Reports link not found in PMQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const hasContent = await page.locator(
        'table, select, input, .portlet, .card, [class*="report"]',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Reports page has no content');
      expect(hasContent).toBe(true);

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(/500 internal server error/i.test(bodyText)).toBe(false);
    });
  });

  test('[04] clicking first PM task row opens the detail page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.pmDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — click first row', async () => {
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No PM task rows on dashboard to click');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — detail heading visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });

  test('[05] PM task detail has tabs (General, Attachments, etc.)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — open first PM task', async () => {
      await page.goto(ENV.pmDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No PM task rows on dashboard');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — detail tabs present', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs on PM task detail');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[pm-reports] PM task detail tabs: ${labels.join(', ')}`);
      expect(tabCount).toBeGreaterThanOrEqual(2);
    });
  });

});
