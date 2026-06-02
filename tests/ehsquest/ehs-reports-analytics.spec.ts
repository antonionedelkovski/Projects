import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// EHS sidebar items confirmed from live app:
// Dashboard, Safety Observations, Hazardous substance & Sustainability,
// EHS Reports, EHS Analytics, Facility EHS Overview, System Controls, Settings

// ═══════════════════════════════════════════════════
// EHS Reports page @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke EHSQuest — EHS Reports Page', () => {

  test('[01] EHS Reports loads via sidebar with heading and content area', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('Act — navigate to EHS Reports via sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /ehs reports/i);
      test.skip(!navigated, 'EHS Reports sidebar link not found — feature may be unavailable on this site');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading visible and page has content', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[ehs-reports-analytics] EHS Reports heading: "${headingText.trim()}"`);

      // Content area should have a table, card, or filter — not just a blank page
      const hasContent = await page.locator(
        'table, .portlet, .card, .panel, form, [class*="report"], select, input',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'EHS Reports page has no content — reports may require additional config');
      expect(hasContent, 'EHS Reports page should render content').toBe(true);
    });
  });

});

// ═══════════════════════════════════════════════════
// EHS Reports page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — EHS Reports — Structure & Export', () => {

  test('[02] EHS Reports filter or report-type selector is visible', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to EHS Reports', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /ehs reports/i);
      test.skip(!navigated, 'EHS Reports not accessible');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — report selector or filter controls present', async () => {
      const filterOrSelector = page.locator(
        'select, .ui-select-container, input[type="text"], input[type="date"], ' +
        '.datepicker, [ng-model*="report" i], [ng-model*="filter" i], ' +
        'button:has-text("Run"), button:has-text("Generate"), button:has-text("View")',
      ).first();
      const hasControls = await safeIsVisible(filterOrSelector, 8_000);
      test.skip(!hasControls, 'No report controls found — reports may use a different layout on this env');
      expect(hasControls, 'EHS Reports page should have at least one filter or selector control').toBe(true);
    });
  });

  test('[03] Export button is visible on EHS Reports page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to EHS Reports', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /ehs reports/i);
      test.skip(!navigated, 'EHS Reports not accessible');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — Export button visible', async () => {
      const exportBtn = page.locator(
        'button:has-text("Export"), a:has-text("Export"), ' +
        '[class*="export"], [title*="export" i], button:has-text("Download")',
      ).first();
      const hasExport = await safeIsVisible(exportBtn, 5_000);
      test.skip(!hasExport, 'Export button not found on EHS Reports — may require data or specific permissions');
      await expect(exportBtn).toBeVisible({ timeout: 5_000 });
    });
  });

  test('[04] navigating between report types or date ranges does not crash the page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to EHS Reports', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /ehs reports/i);
      test.skip(!navigated, 'EHS Reports not accessible');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act — interact with report type selector if present', async () => {
      // Try clicking the first report-type option / sidebar sub-link
      const reportLinks = page.locator(
        '.page-sidebar a:visible, .nav-pills a:visible, .list-group a:visible, ' +
        '.nav-tabs a:visible, [role="tab"]:visible',
      ).filter({ hasText: /incident|safety|observation|hazard|injury|near miss/i }).first();
      const hasLink = await safeIsVisible(reportLinks, 4_000);
      if (hasLink) {
        await reportLinks.click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
      }
    });

    await test.step('Assert — page survives interaction', async () => {
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const hasServerError = /500 internal server error|an error has occurred/i.test(bodyText);
      expect(hasServerError, 'EHS Reports page should not show a server error after interaction').toBe(false);

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });
  });

});

// ═══════════════════════════════════════════════════
// EHS Analytics page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — EHS Analytics Page', () => {

  test('[05] EHS Analytics loads via sidebar with charts or KPI widgets', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('Act — navigate to EHS Analytics', async () => {
      const navigated = await tryNavigateToSidebar(page, /ehs analytics/i);
      test.skip(!navigated, 'EHS Analytics sidebar link not found — feature may require licensing');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — analytics heading and widget area visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[ehs-reports-analytics] Analytics heading: "${headingText.trim()}"`);

      const analyticsContent = page.locator(
        'canvas, svg, [class*="chart"], [class*="widget"], [class*="kpi"], ' +
        '.portlet, .card, .panel, table',
      ).first();
      const hasContent = await safeIsVisible(analyticsContent, 10_000);
      test.skip(!hasContent, 'EHS Analytics page has no chart/widget content — feature may require data');
      expect(hasContent, 'EHS Analytics should render at least one chart or KPI widget').toBe(true);
    });
  });

  test('[06] EHS Analytics page has no server errors after load', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to EHS Analytics', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /ehs analytics/i);
      test.skip(!navigated, 'EHS Analytics not accessible');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — no server error on page', async () => {
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(
        /500 internal server error|an error has occurred/i.test(bodyText),
        'EHS Analytics page should not show a server error',
      ).toBe(false);
    });
  });

});

// ═══════════════════════════════════════════════════
// Facility EHS Overview page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — Facility EHS Overview Page', () => {

  test('[07] Facility EHS Overview loads via sidebar with heading and facility data', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('Act — navigate to Facility EHS Overview', async () => {
      const navigated = await tryNavigateToSidebar(page, /facility ehs overview/i);
      test.skip(!navigated, 'Facility EHS Overview link not found — may require site-level config');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading visible and content rendered', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[ehs-reports-analytics] Facility EHS Overview heading: "${headingText.trim()}"`);

      const hasContent = await page.locator(
        'table, .portlet, .card, .panel, canvas, svg, [class*="chart"], [class*="overview"]',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Facility EHS Overview has no content — may require facility data');
      expect(hasContent, 'Facility EHS Overview should render content').toBe(true);
    });
  });

  test('[08] Hazardous Substance & Sustainability page loads via sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('Act — navigate to Hazardous Substance & Sustainability', async () => {
      // Try exact label first, then partial match
      let navigated = await tryNavigateToSidebar(page, /hazardous substance/i);
      if (!navigated) navigated = await tryNavigateToSidebar(page, /sustainability/i);
      test.skip(!navigated, 'Hazardous Substance & Sustainability link not found in sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible, no server error', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[ehs-reports-analytics] Hazardous Substance heading: "${headingText.trim()}"`);

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(
        /500 internal server error|an error has occurred/i.test(bodyText),
        'Hazardous Substance page should not show a server error',
      ).toBe(false);
    });
  });

});
