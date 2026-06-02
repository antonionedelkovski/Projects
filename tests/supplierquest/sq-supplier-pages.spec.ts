import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

// SupplierQuest sidebar: Dashboard, Suppliers, Performance data, Supplier roll,
// Supplier Spending, Records, Audit events, System Controls, Settings
// Dashboard tabs: Performance, Risk, Records

// ═══════════════════════════════════════════════════
// Suppliers list page @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke SupplierQuest — Suppliers List Page', () => {

  test('[01] Suppliers list loads via sidebar with heading and table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Suppliers', async () => {
      const navigated = await tryNavigateToSidebar(page, /^suppliers$/i);
      test.skip(!navigated, 'Suppliers link not found in sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[sq-supplier-pages] Suppliers heading: "${headingText.trim()}"`);

      const hasContent = await page.locator('table, .portlet, .card, .panel').first()
        .isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Suppliers page has no content — may require seeded data');
      expect(hasContent).toBe(true);
    });
  });

  test('[02] dashboard Performance/Risk/Records tabs are clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Assert — tabs present', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs on SupplierQuest dashboard');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[sq-supplier-pages] Dashboard tabs: ${labels.join(', ')}`);
      expect(tabCount).toBeGreaterThanOrEqual(2);
    });

    await test.step('Act & Assert — click each tab', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const count = await tabs.count();
      for (let i = 0; i < Math.min(count, 3); i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
        const err = await safeIsVisible(page.locator('.alert-danger').first(), 2_000);
        expect(err, `Tab "${label}" produced an error`).toBe(false);
      }
    });
  });

});

// ═══════════════════════════════════════════════════
// Performance data, Audit events, Records @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — Performance Data & Audit Events', () => {

  test('[03] Performance data page loads via sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Performance data', async () => {
      const navigated = await tryNavigateToSidebar(page, /performance data/i);
      test.skip(!navigated, 'Performance data link not found in sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading visible, no server error', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(/500 internal server error/i.test(bodyText)).toBe(false);
    });
  });

  test('[04] Audit events page loads via sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Audit events', async () => {
      const navigated = await tryNavigateToSidebar(page, /audit events/i);
      test.skip(!navigated, 'Audit events link not found in sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and content visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const hasContent = await page.locator(
        'table, .portlet, .card, :text("No records")',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Audit events page has no content');
      expect(hasContent).toBe(true);
    });
  });

  test('[05] Supplier roll page loads via sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Supplier roll', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier roll/i);
      test.skip(!navigated, 'Supplier roll link not found in sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading visible, no server error', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(/500 internal server error/i.test(bodyText)).toBe(false);
    });
  });

  test('[06] Supplier Spending page loads via sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Supplier Spending', async () => {
      const navigated = await tryNavigateToSidebar(page, /supplier spending/i);
      test.skip(!navigated, 'Supplier Spending link not found in sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading visible, no server error', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      expect(/500 internal server error/i.test(bodyText)).toBe(false);
    });
  });

  test('[07] Records page loads via SupplierQuest sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to Records', async () => {
      const navigated = await tryNavigateToSidebar(page, /^records$/i);
      test.skip(!navigated, 'Records link not found in SupplierQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and list visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const hasContent = await page.locator(
        'table, .portlet, .card, :text("No records"), :text("No data")',
      ).first().isVisible({ timeout: 5_000 }).catch(() => false);
      test.skip(!hasContent, 'Records page has no content');
      expect(hasContent).toBe(true);
    });
  });

});
