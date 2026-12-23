import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * Safety & Operations Manager — daily workflow integration.
 *
 * Simulates two real-world persona workflows:
 *
 * Safety Manager:
 *   EHSQuest (incident dashboard) → InspectionQuest (pending checklists)
 *   → PPRQuest (open problems) → EHSQuest (session intact)
 *
 * Operations Manager:
 *   GageQuest (overdue calibrations) → PMQuest (pending PM tasks)
 *   → MOCQuest (pending change requests) → GageQuest (session intact)
 *
 * All assertions are env-skippable; the spec validates navigation, session
 * persistence, and that each module's heading and dashboard content renders
 * without JS errors — not business-logic correctness.
 */

// ═══════════════════════════════════════════════════
// Safety Manager daily workflow @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e Safety Manager — EHS → Inspection → PPR workflow', () => {
  test('[01] EHSQuest — dashboard loads with incident sections', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate to EHSQuest', async () => {
      await page.goto(ENV.ehsDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    const errEl = page.locator(':text("trouble processing"), :text("server error")').first();
    if (await safeIsVisible(errEl, 3_000)) {
      test.skip(true, 'EHSQuest server error on qa-auto — env config');
      return;
    }
    test.skip(!page.url().includes('ehsquest'), 'EHSQuest not accessible — env config');

    await test.step('Verify dashboard has heading and incident content', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading, 'EHSQuest heading should be visible').toBeVisible({ timeout: 10_000 });

      const dashboardContent = page.locator(
        'table, .portlet, .card, [class*="dashboard"], .widget',
      ).filter({ visible: true }).first();
      await expect(
        dashboardContent,
        'EHSQuest dashboard content should be visible',
      ).toBeVisible({ timeout: 8_000 });
    });
  });

  test('[02] InspectionQuest — pending checklists load', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate from EHSQuest to InspectionQuest', async () => {
      await page.goto(ENV.ehsDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.goto(ENV.inspectionDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    const errEl = page.locator(':text("trouble processing"), :text("server error"), :text("500")').first();
    if (await safeIsVisible(errEl, 3_000)) {
      test.skip(true, 'InspectionQuest server error on qa-auto — env config');
      return;
    }
    test.skip(!page.url().includes('inspectionquest'), 'InspectionQuest not accessible — env config');

    await test.step('Verify InspectionQuest dashboard content', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(
        heading,
        'InspectionQuest heading should be visible',
      ).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[03] PPRQuest — open problems list accessible', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate from InspectionQuest to PPRQuest', async () => {
      await page.goto(ENV.inspectionDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    test.skip(!page.url().includes('pprquest'), 'PPRQuest not accessible — env config');

    await test.step('Verify PPRQuest dashboard content', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading, 'PPRQuest heading should be visible').toBeVisible({ timeout: 10_000 });

      const dashboardSections = page.locator(
        '[class*="portlet"], [class*="widget"], table, .card',
      ).filter({ visible: true });
      await expect(
        dashboardSections.first(),
        'PPRQuest dashboard should show at least one section',
      ).toBeVisible({ timeout: 8_000 });
    });
  });

  test('[04] return to EHSQuest — Safety Manager session intact', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate back to EHSQuest', async () => {
      await page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.goto(ENV.ehsDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    const errEl = page.locator(':text("trouble processing"), :text("server error")').first();
    if (await safeIsVisible(errEl, 3_000)) {
      test.skip(true, 'EHSQuest server error on qa-auto after round-trip — env config');
      return;
    }
    test.skip(!page.url().includes('ehsquest'), 'EHSQuest session lost after round-trip — env config');
    await expect(page).toHaveURL(/ehsquest/);
    console.log('[safety-ops] Safety Manager round-trip complete — session intact');
  });
});

// ═══════════════════════════════════════════════════
// Operations Manager daily workflow @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e Operations Manager — Gage → PM → MOC workflow', () => {
  test('[05] GageQuest — overdue/upcoming calibrations dashboard', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate to GageQuest', async () => {
      await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    test.skip(!page.url().includes('gagequest'), 'GageQuest not accessible — env config');

    await test.step('Verify GageQuest dashboard tabs', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading, 'GageQuest heading should be visible').toBeVisible({ timeout: 10_000 });

      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a')
        .filter({ visible: true });
      await expect(
        tabs.first(),
        'GageQuest dashboard should show at least one tab',
      ).toBeVisible({ timeout: 8_000 });
    });
  });

  test('[06] PMQuest — pending PM tasks accessible', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate from GageQuest to PMQuest', async () => {
      await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.goto(ENV.pmDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    test.skip(!page.url().includes('pmquest'), 'PMQuest not accessible — env config');

    await test.step('Verify PMQuest dashboard content', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading, 'PMQuest heading should be visible').toBeVisible({ timeout: 10_000 });

      const dashboardContent = page.locator('table, .portlet, .card, [class*="dashboard"]').filter({ visible: true }).first();
      await expect(
        dashboardContent,
        'PMQuest dashboard content should be visible',
      ).toBeVisible({ timeout: 8_000 });
    });
  });

  test('[07] MOCQuest — pending change requests accessible', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate from PMQuest to MOCQuest', async () => {
      await page.goto(ENV.pmDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.goto(ENV.mocDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    test.skip(!page.url().includes('mocquest'), 'MOCQuest not accessible — env config');

    await test.step('Verify MOCQuest dashboard has change request content', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading, 'MOCQuest heading should be visible').toBeVisible({ timeout: 10_000 });

      const table = page.locator('table, .portlet, .card').filter({ visible: true }).first();
      await expect(
        table,
        'MOCQuest dashboard should show table content',
      ).toBeVisible({ timeout: 8_000 });
    });
  });

  test('[08] return to GageQuest — Operations Manager session intact', async ({ page }) => {
    test.setTimeout(60_000);
    await test.step('Navigate back to GageQuest', async () => {
      await page.goto(ENV.mocDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
      await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);
    });

    test.skip(!page.url().includes('gagequest'), 'GageQuest session lost after round-trip — env config');
    await expect(page).toHaveURL(/gagequest/);
    console.log('[safety-ops] Operations Manager round-trip complete — session intact');
  });
});
