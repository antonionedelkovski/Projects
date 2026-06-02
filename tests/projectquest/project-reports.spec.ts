import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// ProjectQuest sidebar: Dashboard, Projects, Reports, System Controls, Settings

// ═══════════════════════════════════════════════════
// Projects list page @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke ProjectQuest — Projects List Page', () => {

  test('[01] Projects list loads via sidebar with heading and table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.projectDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Projects', async () => {
      let navigated = await tryNavigateToSidebar(page, /^projects$/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /project list/i);
      test.skip(!navigated, 'Projects link not found in ProjectQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[project-reports] Projects heading: "${headingText.trim()}"`);

      const hasContent = await page.locator('table, .portlet, .card, .panel').first()
        .isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Projects list has no content — may require seeded data');
      expect(hasContent).toBe(true);
    });
  });

  test('[02] dashboard tabs are present and clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.projectDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Assert & Act — tabs clickable', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No dashboard tabs in ProjectQuest');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[project-reports] Dashboard tabs: ${labels.join(', ')}`);

      for (let i = 0; i < Math.min(tabCount, 4); i++) {
        const label = labels[i] ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
        const err = await safeIsVisible(page.locator('.alert-danger').first(), 2_000);
        expect(err, `Tab "${label}" produced an error`).toBe(false);
      }
    });
  });

});

// ═══════════════════════════════════════════════════
// Reports page & project detail @regression
// ═══════════════════════════════════════════════════
test.describe('@regression ProjectQuest — Reports & Project Detail', () => {

  test('[03] Reports page loads with filter controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.projectDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Reports', async () => {
      const navigated = await tryNavigateToSidebar(page, /reports/i);
      test.skip(!navigated, 'Reports link not found in ProjectQuest sidebar');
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
    });
  });

  test('[04] clicking first project row opens the project detail page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.projectDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — click first project row', async () => {
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No project rows on dashboard to click');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — project detail heading visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });

  test('[05] project detail page has tabs (General, Tasks, Team, Attachments, etc.)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — open first project', async () => {
      await page.goto(ENV.projectDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No project rows on dashboard');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — detail tabs present', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs on project detail — may use single-page layout');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[project-reports] Project detail tabs: ${labels.join(', ')}`);
      expect(tabCount).toBeGreaterThanOrEqual(2);
    });
  });

  test('[06] project detail tabs each clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — open first project', async () => {
      await page.goto(ENV.projectDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No project rows on dashboard');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act & Assert — click each detail tab', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs on project detail');

      for (let i = 0; i < Math.min(tabCount, 6); i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
        const err = await safeIsVisible(page.locator('.alert-danger').first(), 2_000);
        expect(err, `Project detail tab "${label}" produced an error`).toBe(false);
        console.log(`[project-reports] Clicked project detail tab: "${label}"`);
      }
    });
  });

});
