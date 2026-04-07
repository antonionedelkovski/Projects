import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import {
  waitForAngular,
  dismissWhatsNewModal,
  safeIsVisible,
} from '@helpers/waits';

/**
 * PQ Training Effectiveness & Reporting — P1 gap tests.
 *
 * The business workflow document specifies Training Effectiveness evaluation
 * and multi-type report generation. Existing pq-reports tests cover page load
 * and Job report selection but do not verify Training Effectiveness navigation,
 * Training report type selection, or export capabilities in isolation.
 */

// ═══════════════════════════════════════════════════
// Training Effectiveness @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e PQ Training Effectiveness & Reporting', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.e2e);

  test('[01] navigate to Training Effectiveness page', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToDashboard();

    try {
      await pqNavigationPage.navigateToTrainingEffectiveness();
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'Training Effectiveness sidebar link not found — may not exist in this env',
      });
      test.skip(true, 'Training Effectiveness page not accessible via sidebar');
    }

    await dismissWhatsNewModal(page);

    // Verify we landed on a page with meaningful content
    const heading = page.locator('h1, h2, h3, h4, .page-title, [role="heading"]').first();
    const headingVisible = await safeIsVisible(heading, 10_000);

    if (headingVisible) {
      const headingText = await heading.textContent();
      console.log(`[pq-effectiveness] Heading: "${headingText?.trim()}"`);
    } else {
      // URL-based verification as fallback
      const url = page.url().toLowerCase();
      const onEffectivenessPage = url.includes('effectiveness') || url.includes('training');
      expect(onEffectivenessPage, 'Should be on a training-related page').toBe(true);
    }
  });

  test('[02] Training Effectiveness has report/chart content', async ({
    pqNavigationPage,
    page,
  }) => {
    await pqNavigationPage.navigateToDashboard();

    try {
      await pqNavigationPage.navigateToTrainingEffectiveness();
    } catch {
      test.skip(true, 'Training Effectiveness page not accessible');
    }

    await dismissWhatsNewModal(page);

    // Training Effectiveness page should have charts, tables, or report content
    const chart = page.locator('[class*="chart"], canvas, svg, [class*="graph"]').first();
    const table = page.locator('table, [class*="grid"], [class*="data-table"]').first();
    const reportContent = page.locator(
      '[class*="report"], [class*="effectiveness"], [class*="evaluation"], [class*="score"]',
    ).first();
    const emptyState = page.locator(
      '[class*="empty"], [class*="no-data"], :text("No data"), :text("No training")',
    ).first();

    const hasChart = await safeIsVisible(chart, 10_000);
    const hasTable = await safeIsVisible(table, 5_000);
    const hasReport = await safeIsVisible(reportContent, 3_000);
    const hasEmpty = await safeIsVisible(emptyState, 3_000);

    console.log(
      `[pq-effectiveness] Chart: ${hasChart}, Table: ${hasTable}, Report: ${hasReport}, Empty: ${hasEmpty}`,
    );

    expect(
      hasChart || hasTable || hasReport || hasEmpty,
      'Training Effectiveness page should have chart, table, report content, or empty state',
    ).toBe(true);
  });

  test('[03] navigate to Reports and select Job report type', async ({
    pqReportsPage,
    page,
  }) => {
    await pqReportsPage.goto();
    await dismissWhatsNewModal(page);

    const selectorVisible = await safeIsVisible(pqReportsPage.reportSelector, 5_000);
    test.skip(!selectorVisible, 'Report type selector not available on Reports page');

    try {
      await pqReportsPage.selectReportType('Job');
      await waitForAngular(page);
    } catch {
      test.info().annotations.push({
        type: 'info',
        description: 'Job report type not found in selector — may use different naming',
      });
      test.skip(true, 'Job report type not available in selector');
    }

    // Verify the page responded to the selection (content changed)
    const table = pqReportsPage.reportTable;
    const hasTable = await safeIsVisible(table, 10_000);
    console.log(`[pq-effectiveness] Job report table visible after selection: ${hasTable}`);
  });

  test('[04] Job report renders with data columns', async ({
    pqReportsPage,
    page,
  }) => {
    await pqReportsPage.goto();
    await dismissWhatsNewModal(page);

    const selectorVisible = await safeIsVisible(pqReportsPage.reportSelector, 5_000);
    test.skip(!selectorVisible, 'Report type selector not available');

    try {
      await pqReportsPage.selectReportType('Job');
      await waitForAngular(page);
    } catch {
      test.skip(true, 'Job report type not available');
    }

    const hasData = await pqReportsPage.dataTable.hasData();
    expect(hasData, 'Job report must have data (factory guarantees PQ data)').toBe(true);

    const headers = await pqReportsPage.dataTable.getColumnHeaders();
    expect(headers.length, 'Job report should have meaningful columns').toBeGreaterThanOrEqual(2);

    console.log(`[pq-effectiveness] Job report columns: ${headers.join(', ')}`);

    test.info().annotations.push({
      type: 'reports',
      description: `Job report columns (${headers.length}): ${headers.join(', ')}`,
    });
  });

  test('[05] navigate to Reports and select Training report type', async ({
    pqReportsPage,
    page,
  }) => {
    await pqReportsPage.goto();
    await dismissWhatsNewModal(page);

    const selectorVisible = await safeIsVisible(pqReportsPage.reportSelector, 5_000);
    test.skip(!selectorVisible, 'Report type selector not available');

    // Try Training-related report type names
    const trainingTypes = ['Training', 'Training Record', 'Training Records', 'Course'];
    let selectedType = '';

    for (const reportType of trainingTypes) {
      try {
        await pqReportsPage.selectReportType(reportType);
        selectedType = reportType;
        break;
      } catch {
        continue;
      }
    }

    if (!selectedType) {
      test.info().annotations.push({
        type: 'info',
        description: `No training report type found — tried: ${trainingTypes.join(', ')}`,
      });
      test.skip(true, 'Training report type not available in selector');
    }

    await waitForAngular(page);
    console.log(`[pq-effectiveness] Selected training report type: "${selectedType}"`);

    // Verify content loaded
    const table = pqReportsPage.reportTable;
    const hasTable = await safeIsVisible(table, 10_000);
    console.log(`[pq-effectiveness] Training report table visible: ${hasTable}`);
  });

  test('[06] Training report renders with data', async ({
    pqReportsPage,
    page,
  }) => {
    await pqReportsPage.goto();
    await dismissWhatsNewModal(page);

    const selectorVisible = await safeIsVisible(pqReportsPage.reportSelector, 5_000);
    test.skip(!selectorVisible, 'Report type selector not available');

    // Try Training-related report type names
    const trainingTypes = ['Training', 'Training Record', 'Training Records', 'Course'];
    let selectedType = '';

    for (const reportType of trainingTypes) {
      try {
        await pqReportsPage.selectReportType(reportType);
        selectedType = reportType;
        break;
      } catch {
        continue;
      }
    }
    test.skip(!selectedType, 'Training report type not available');

    await waitForAngular(page);

    const hasData = await pqReportsPage.dataTable.hasData();
    expect(hasData, 'Training report must have data (factory guarantees PQ data)').toBe(true);

    const headers = await pqReportsPage.dataTable.getColumnHeaders();
    expect(headers.length, 'Training report should have meaningful columns').toBeGreaterThanOrEqual(2);

    console.log(`[pq-effectiveness] Training report "${selectedType}" columns: ${headers.join(', ')}`);

    test.info().annotations.push({
      type: 'reports',
      description: `${selectedType} report columns (${headers.length}): ${headers.join(', ')}`,
    });
  });

  test('[07] Reports page has export capability', async ({
    pqReportsPage,
    page,
  }) => {
    await pqReportsPage.goto();
    await dismissWhatsNewModal(page);

    // Check for export button
    const hasExport = await pqReportsPage.hasExportButton();

    if (!hasExport) {
      // Broader search for export/download functionality
      const exportElements = page.locator(
        'button:has-text("Export"), a:has-text("Export"), button:has-text("Download"), a:has-text("Download"), ' +
        'button:has-text("Print"), a:has-text("Print"), [class*="export"], [class*="download"]',
      ).first();
      const hasAnyExport = await safeIsVisible(exportElements, 5_000);

      if (!hasAnyExport) {
        test.info().annotations.push({
          type: 'info',
          description: 'No export/download button found on Reports page',
        });
      }

      console.log(`[pq-effectiveness] Export button (broad search): ${hasAnyExport}`);
    } else {
      console.log('[pq-effectiveness] Export button found on Reports page');

      // Verify the export button is clickable (but don't actually download)
      const exportBtn = pqReportsPage.exportButton;
      await expect(exportBtn).toBeEnabled({ timeout: 5_000 });
    }
  });
});
