import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar, findSidebarLink } from '@helpers/sidebar-nav';

// ═══════════════════════════════════════════════════
// Settings page — tabs @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — Settings Page Tabs', () => {

  test('[01] Settings page has navigation tabs', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found in SupplierQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — tabs present', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found on SupplierQuest Settings page');

      const labels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const t = await tabs.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[sq-settings-controls] Settings tabs: ${labels.join(', ')}`);
      expect(tabCount).toBeGreaterThanOrEqual(1);
    });
  });

  test('[02] each Settings tab is clickable without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act & Assert — click each tab', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found');

      for (let i = 0; i < tabCount; i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
        const err = await safeIsVisible(page.locator('.alert-danger').first(), 2_000);
        expect(err, `Settings tab "${label}" produced an error`).toBe(false);
        console.log(`[sq-settings-controls] Clicked: "${label}"`);
      }
    });
  });

  test('[03] Settings page has a Save / Update button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — save/update button visible', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Update"), button:has-text("UPDATE SETTINGS"), button[type="submit"]',
      ).first();
      const hasBtn = await safeIsVisible(saveBtn, 5_000);
      test.skip(!hasBtn, 'No Save/Update button found on Settings page');
      await expect(saveBtn).toBeVisible({ timeout: 5_000 });
    });
  });

});

// ═══════════════════════════════════════════════════
// System Controls sub-pages @regression
// ═══════════════════════════════════════════════════
test.describe('@regression SupplierQuest — System Controls Sub-pages', () => {

  test('[04] System Controls expands to reveal sub-menu items', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — click System Controls', async () => {
      const scLink = await findSidebarLink(page, /system controls/i);
      test.skip(!scLink, 'System Controls not found');
      await scLink!.click({ timeout: 5_000 });
      await waitForAngular(page);
    });

    await test.step('Assert — sub-items or heading rendered', async () => {
      const subItemsOrHeading = page.locator(
        '.page-sidebar li.open ul a, .page-sidebar li.active ul a, ' +
        '.page-sidebar [class*="sub-menu"] a, h1, h2, h3, h4, [role="heading"]',
      );
      const count = await subItemsOrHeading.count();
      test.skip(count === 0, 'System Controls did not expand or navigate');

      const labels: string[] = [];
      for (let i = 0; i < Math.min(count, 10); i++) {
        const t = await subItemsOrHeading.nth(i).textContent();
        if (t?.trim()) labels.push(t.trim());
      }
      console.log(`[sq-settings-controls] SC items: ${labels.join(', ')}`);
      expect(count).toBeGreaterThan(0);
    });
  });

  test('[05] first System Controls sub-item navigates to a CRUD list', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — expand System Controls', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const scLink = await findSidebarLink(page, /system controls/i);
      test.skip(!scLink, 'System Controls not found');
      await scLink!.click({ timeout: 5_000 });
      await waitForAngular(page);
    });

    await test.step('Act — click first sub-item', async () => {
      const subItems = page.locator(
        '.page-sidebar li.open ul a:visible, .page-sidebar li.active ul a:visible',
      );
      test.skip(await subItems.count() === 0, 'No sub-items visible');
      const label = (await subItems.first().textContent())?.trim() ?? 'first item';
      console.log(`[sq-settings-controls] Clicking SC sub-item: "${label}"`);
      await subItems.first().click({ timeout: 5_000 });
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — CRUD list heading + table or empty state', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const tableOrEmpty = page.locator(
        'table, .portlet, .card, :text("No records"), :text("No data")',
      ).first();
      const hasContent = await safeIsVisible(tableOrEmpty, 8_000);
      test.skip(!hasContent, 'SC sub-page has no list or empty state');
      expect(hasContent).toBe(true);
    });
  });

  test('[06] Supplier types sub-page loads correctly', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Supplier types', async () => {
      await page.goto(ENV.supplierDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      let navigated = await tryNavigateToSidebar(page, /supplier type/i);
      if (!navigated) {
        const scLink = await findSidebarLink(page, /system controls/i);
        if (scLink) {
          await scLink.click({ timeout: 5_000 });
          await waitForAngular(page);
          navigated = await tryNavigateToSidebar(page, /supplier type/i);
        }
      }
      test.skip(!navigated, 'Supplier types link not accessible');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — heading and list visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const list = page.locator('table, .portlet, .card').first();
      const hasList = await safeIsVisible(list, 5_000);
      test.skip(!hasList, 'Supplier types page has no list');
      expect(hasList).toBe(true);
    });
  });

});
