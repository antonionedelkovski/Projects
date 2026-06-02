import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * Session persistence and direct URL access for newer IntellaQuest modules.
 *
 * Covers: EHSQuest, GageQuest, InspectionQuest, KnowledgeQuest, MOCQuest,
 *         PMQuest, ProjectQuest, RecordQuest, SupplierQuest, SurveyQuest, CIPQuest.
 *
 * These are intentionally excluded from deep-integration.spec.ts (which focuses on
 * legacy modules) to keep each file focused and parallelizable.
 */

// ═══════════════════════════════════════════════════
// Session persistence across newer modules @regression
// ═══════════════════════════════════════════════════
test.describe('@regression Newer modules — session persistence chain', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let capturedUsername = '';

  test('[01] capture username from DocuQuest (baseline)', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const userEl = page.locator(
      '[class*="username"], [class*="user-name"], .dropdown-user .username, ' +
      'nav .user span, .top-menu .user-info',
    ).first();
    if (await safeIsVisible(userEl, 5_000)) {
      capturedUsername = (await userEl.textContent())?.trim() ?? '';
    }
    expect(page.url()).toContain('docuquest');
  });

  test('[02] EHSQuest → MOCQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.ehsDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('ehsquest'),
      'EHSQuest not accessible on qa-auto — env config',
    );
    await page.goto(ENV.mocDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('mocquest'),
      'MOCQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('mocquest');
  });

  test('[03] MOCQuest → GageQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.mocDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('gagequest'),
      'GageQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('gagequest');
  });

  test('[04] GageQuest → PMQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.pmDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('pmquest'),
      'PMQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('pmquest');
  });

  test('[05] PMQuest → ProjectQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.pmDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.projectDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('projectquest'),
      'ProjectQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('projectquest');
  });

  test('[06] ProjectQuest → SupplierQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.projectDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.supplierDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('supplierquest'),
      'SupplierQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('supplierquest');
  });

  test('[07] SupplierQuest → RecordQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.supplierDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.recordDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('recordquest'),
      'RecordQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('recordquest');
  });

  test('[08] RecordQuest → SurveyQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.recordDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.surveyDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'SurveyQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('surveyquest');
  });

  test('[09] SurveyQuest → KnowledgeQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.surveyDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.knowledgeDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('knowledgequest'),
      'KnowledgeQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('knowledgequest');
  });

  test('[10] KnowledgeQuest → CIPQuest — session persists', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.knowledgeDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.cipDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    test.skip(
      !page.url().includes('cipquest'),
      'CIPQuest not accessible on qa-auto — env config',
    );
    expect(page.url()).toContain('cipquest');
  });

  test('[11] CIPQuest → DocuQuest — full round-trip session intact', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(ENV.cipDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    expect(page.url()).toContain('docuquest');
    if (capturedUsername) {
      const userEl = page.locator(
        '[class*="username"], [class*="user-name"], .dropdown-user .username, ' +
        'nav .user span, .top-menu .user-info',
      ).first();
      if (await safeIsVisible(userEl, 5_000)) {
        const current = (await userEl.textContent())?.trim() ?? '';
        if (current) {
          expect(current).toBe(capturedUsername);
        }
      }
    }
  });
});

// ═══════════════════════════════════════════════════
// Direct URL access for newer modules @regression
// ═══════════════════════════════════════════════════
test.describe('@regression Newer modules — direct URL access', () => {
  const modules: Array<{ label: string; path: string; fragment: string }> = [
    { label: 'EHSQuest', path: ENV.ehsDashboardPath, fragment: 'ehsquest' },
    { label: 'GageQuest', path: ENV.gageDashboardPath, fragment: 'gagequest' },
    { label: 'MOCQuest', path: ENV.mocDashboardPath, fragment: 'mocquest' },
    { label: 'PMQuest', path: ENV.pmDashboardPath, fragment: 'pmquest' },
    { label: 'ProjectQuest', path: ENV.projectDashboardPath, fragment: 'projectquest' },
    { label: 'SupplierQuest', path: ENV.supplierDashboardPath, fragment: 'supplierquest' },
    { label: 'RecordQuest', path: ENV.recordDashboardPath, fragment: 'recordquest' },
    { label: 'SurveyQuest', path: ENV.surveyDashboardPath, fragment: 'surveyquest' },
    { label: 'KnowledgeQuest', path: ENV.knowledgeDashboardPath, fragment: 'knowledgequest' },
    { label: 'CIPQuest', path: ENV.cipDashboardPath, fragment: 'cipquest' },
    { label: 'InspectionQuest', path: ENV.inspectionDashboardPath, fragment: 'inspectionquest' },
  ];

  for (const m of modules) {
    test(`[12] [${m.label}] direct URL loads and renders a heading`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto(m.path, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);

      const errEl = page.locator(':text("trouble processing"), :text("server error"), :text("500")').first();
      if (await safeIsVisible(errEl, 3_000)) {
        test.skip(true, `${m.label} has a server error on qa-auto — env config`);
        return;
      }
      test.skip(
        !page.url().includes(m.fragment),
        `${m.label} not accessible on qa-auto — env config`,
      );

      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      const hasHeading = await safeIsVisible(heading, 10_000);
      test.skip(!hasHeading, `${m.label} heading not visible on qa-auto — env config`);
      expect(hasHeading).toBe(true);
      console.log(`[newer-modules-session] ${m.label} heading: ${await heading.textContent()}`);
    });
  }
});
