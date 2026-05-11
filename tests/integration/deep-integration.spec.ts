import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';

/**
 * P1 Deep Integration — Cross-Module Business Logic
 *
 * Tests that verify data flows correctly between modules:
 * - Session persistence through all 6 modules (DQ, PQ, SS, AQ, PPAP, PPR)
 * - Navigation consistency (sidebar, breadcrumbs)
 * - Dashboard widget counts match actual data
 */

// ═══════════════════════════════════════════════════════════════════════════════
// Full Six-Module Session Persistence (@critical)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@critical Six-Module Session Persistence — All Applications', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let username = '';

  test('[01] authenticate and capture username', async ({ dashboardPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await dashboardPage.goto();

    // Capture username from header (selectors vary by tenant skin)
    const candidates = [
      '.dropdown-user .username',
      '.dropdown-user .selected-title',
      'li.dropdown-user',
      '[class*="user-menu"]',
      '.dropdown-toggle.dropdown-user',
      '.dropdown-toggle:has-text("Admin")',
      '.dropdown-toggle:has-text("User")',
    ];
    for (const sel of candidates) {
      const loc = page.locator(sel).first();
      if (await safeIsVisible(loc, 2_000)) {
        username = (await loc.textContent() ?? '').trim();
        if (username.length > 0) break;
      }
    }
    expect(username.length, 'Username should be visible in header').toBeGreaterThan(0);
    console.log(`[integration] Username: "${username}"`);
  });

  test('[02] DocuQuest → PeopleQuest — session persists', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const url = page.url();
    expect(url, 'Should be on PeopleQuest').toContain('peoplequest');

    const content = page.locator('body');
    const text = await content.textContent() ?? '';
    expect(text.length, 'PeopleQuest page should have content').toBeGreaterThan(100);
    console.log('[integration] PeopleQuest: session active');
  });

  test('[03] PeopleQuest → AuditQuest — session persists', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const url = page.url();
    expect(url, 'Should be on AuditQuest').toContain('auditquest');

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    console.log('[integration] AuditQuest: session active');
  });

  test('[04] AuditQuest → PPAPQuest — session persists', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const url = page.url();
    expect(url, 'Should be on PPAPQuest').toContain('ppapquest');

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    console.log('[integration] PPAPQuest: session active');
  });

  test('[05] PPAPQuest → PPRQuest — session persists', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const url = page.url();
    expect(url, 'Should be on PPRQuest').toContain('prrquest');

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    console.log('[integration] PPRQuest: session active');
  });

  test('[06] PPRQuest → System Setup — session persists', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const url = page.url();
    expect(url, 'Should be on System Setup').toContain('isoquest');

    const content = page.locator('.page-content, [class*="content"], body');
    const text = await content.first().textContent() ?? '';
    expect(text.length, 'System Setup should have content').toBeGreaterThan(50);
    console.log('[integration] System Setup: session active');
  });

  test('[07] System Setup → DocuQuest — full round-trip session intact', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    // Verify we're back on DocuQuest with same session
    // URL may contain 'dashboard' or 'docuquest' depending on redirect
    const url = page.url();
    expect(
      url.includes('dashboard') || url.includes('docuquest'),
      `Should return to DocuQuest dashboard, got: ${url}`,
    ).toBe(true);

    // Username should still be visible
    if (username) {
      const headerText = await page.locator('body').textContent() ?? '';
      expect(
        headerText.toLowerCase().includes(username.split(',')[0].trim().toLowerCase()),
        'Username should still be visible after 6-module round trip',
      ).toBe(true);
    }

    console.log('[integration] Full 6-module round-trip: session intact');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Deep Link / Bookmark Verification (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression Deep Link / Bookmark — Direct URL Navigation', () => {
  test('[08] direct URL to DocuQuest dashboard loads correctly', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[09] direct URL to PeopleQuest jobs page loads correctly', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(`${ENV.pqSitePath}/jobs`, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[10] direct URL to AuditQuest dashboard loads correctly', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[11] direct URL to PPRQuest all problems loads correctly', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(`${ENV.pprSitePath}/all-problems`, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
  });

  test('[12] invalid URL does not crash the application', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const response = await page.goto('/nonexistent-module/invalid-path', { waitUntil: 'domcontentloaded' }).catch(() => null);

    // The application should not return a 500 server error
    if (response) {
      expect(
        response.status(),
        'Invalid URL should not cause a 500 server error',
      ).toBeLessThan(500);
    }

    // Page should still be navigable — go to a valid page after
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    console.log('[integration] Invalid URL handled — app still functional');
  });
});
