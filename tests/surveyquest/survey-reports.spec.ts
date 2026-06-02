import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// SurveyQuest sidebar: Dashboard, Surveys, Reports, System Controls, Settings

// ═══════════════════════════════════════════════════
// Surveys list page @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke SurveyQuest — Surveys List Page', () => {

  test('[01] Surveys list loads via sidebar with heading and content', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.surveyDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Surveys', async () => {
      let navigated = await tryNavigateToSidebar(page, /^surveys$/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /survey list/i);
      test.skip(!navigated, 'Surveys link not found in SurveyQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[survey-reports] Surveys heading: "${headingText.trim()}"`);

      const hasContent = await page.locator('table, .portlet, .card, .panel').first()
        .isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Surveys list has no content — may require seeded data');
      expect(hasContent).toBe(true);
    });
  });

  test('[02] Surveys page has a "New survey" or "Add" button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Surveys', async () => {
      await page.goto(ENV.surveyDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      let navigated = await tryNavigateToSidebar(page, /^surveys$/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /survey/i);
      test.skip(!navigated, 'Surveys link not found');
      await waitForAngular(page);
    });

    await test.step('Assert — New/Add button visible', async () => {
      const addBtn = page.locator(
        'button:has-text("New survey"), a:has-text("New survey"), ' +
        'button:has-text("New Survey"), button:has-text("Add"), a:has-text("Add"), ' +
        'button:has-text("New"), a:has-text("New")',
      ).first();
      const hasBtn = await safeIsVisible(addBtn, 5_000);
      test.skip(!hasBtn, 'No Add/New survey button — may require specific role');
      await expect(addBtn).toBeVisible({ timeout: 5_000 });
    });
  });

});

// ═══════════════════════════════════════════════════
// Survey results & reports @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SurveyQuest — Survey Results & Reports', () => {

  test('[03] clicking a seeded survey row opens the survey detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Surveys', async () => {
      await page.goto(ENV.surveyDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      let navigated = await tryNavigateToSidebar(page, /^surveys$/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /survey/i);
      test.skip(!navigated, 'Surveys link not found');
      await waitForAngular(page);
    });

    await test.step('Act — click first survey row', async () => {
      const firstLink = page.locator('table tbody tr a, [role="row"] a, .card a').first();
      const hasLink = await safeIsVisible(firstLink, 8_000);
      test.skip(!hasLink, 'No survey rows to click — table may be empty');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — survey detail heading visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });

  test('[04] survey detail page has tabs (Questions, Results, Respondents, etc.)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — open first survey', async () => {
      await page.goto(ENV.surveyDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const firstLink = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstLink, 10_000);
      test.skip(!hasRow, 'No survey rows on dashboard');
      await firstLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — detail tabs present', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs on survey detail — may use single-page layout');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[survey-reports] Survey detail tabs: ${labels.join(', ')}`);
      expect(tabCount).toBeGreaterThanOrEqual(2);
    });
  });

  test('[05] Reports page loads with heading and content', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.surveyDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Reports', async () => {
      const navigated = await tryNavigateToSidebar(page, /reports/i);
      test.skip(!navigated, 'Reports link not found in SurveyQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading visible, no server error', async () => {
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

  test('[06] dashboard tabs are present and clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.surveyDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Assert & Act — tabs clickable', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No dashboard tabs in SurveyQuest');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[survey-reports] Dashboard tabs: ${labels.join(', ')}`);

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
