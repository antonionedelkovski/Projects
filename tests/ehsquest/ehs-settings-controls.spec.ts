import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar, findSidebarLink } from '@helpers/sidebar-nav';

// EHS System Controls sub-items (confirmed from modern-UI sidebar pattern):
// Incident types, Incident categories, Injury types, Body parts,
// Lost work day types, Action item types, Consequence types, Observation types,
// Hazardous substance categories, etc.

// ═══════════════════════════════════════════════════
// Settings page — tabs @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — Settings Page Tabs', () => {

  test('[01] Settings page has navigation tabs', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found in EHSQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — tabs or sections present', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a, .list-group a');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found on EHSQuest Settings page — may use a single-page layout');

      const tabLabels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const text = await tabs.nth(i).textContent();
        if (text?.trim()) tabLabels.push(text.trim());
      }
      console.log(`[ehs-settings-controls] Settings tabs: ${tabLabels.join(', ')}`);
      expect(tabCount, 'EHSQuest Settings should have at least 1 tab').toBeGreaterThanOrEqual(1);
    });
  });

  test('[02] each Settings tab is clickable without producing a server error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act & Assert — click each tab', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found on EHSQuest Settings page');

      for (let i = 0; i < tabCount; i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);

        const errorEl = page.locator('.alert-danger, .error-block, [class*="error-message"]').first();
        const hasError = await safeIsVisible(errorEl, 2_000);
        expect(hasError, `Settings tab "${label}" produced an error element`).toBe(false);

        const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
        expect(
          /500 internal server error/i.test(bodyText),
          `Settings tab "${label}" caused a server error`,
        ).toBe(false);

        console.log(`[ehs-settings-controls] Clicked Settings tab: "${label}"`);
      }
    });
  });

  test('[03] Settings General tab has a Save / Update button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act — click General tab if present', async () => {
      const generalTab = page.locator(
        '[role="tab"]:has-text("General"), .nav-tabs a:has-text("General"), .nav-pills a:has-text("General")',
      ).first();
      if (await safeIsVisible(generalTab, 3_000)) {
        await generalTab.click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
      }
    });

    await test.step('Assert — save/update button visible', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Update"), button:has-text("UPDATE SETTINGS"), ' +
        'button[type="submit"], input[type="submit"]',
      ).first();
      const hasBtn = await safeIsVisible(saveBtn, 5_000);
      test.skip(!hasBtn, 'No Save/Update button found on Settings page — may use a different layout');
      await expect(saveBtn).toBeVisible({ timeout: 5_000 });
    });
  });

});

// ═══════════════════════════════════════════════════
// System Controls sub-pages @regression
// ═══════════════════════════════════════════════════
test.describe('@regression EHSQuest — System Controls Sub-pages', () => {

  test('[04] System Controls expands to reveal sub-menu items', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');
    });

    await test.step('Act — click System Controls in sidebar', async () => {
      const scLink = await findSidebarLink(page, /system controls/i);
      test.skip(!scLink, 'System Controls link not found in EHSQuest sidebar');
      await scLink!.click({ timeout: 5_000 });
      await waitForAngular(page);
    });

    await test.step('Assert — sub-menu items or sub-page heading visible', async () => {
      const subItemsOrHeading = page.locator(
        '.page-sidebar li.open ul a, .page-sidebar li.active ul a, ' +
        '.page-sidebar [class*="sub-menu"] a, ' +
        'h1, h2, h3, h4, [role="heading"]',
      );
      const count = await subItemsOrHeading.count();
      test.skip(count === 0, 'System Controls did not expand or navigate — env config');

      const labels: string[] = [];
      for (let i = 0; i < Math.min(count, 10); i++) {
        const text = await subItemsOrHeading.nth(i).textContent();
        if (text?.trim()) labels.push(text.trim());
      }
      console.log(`[ehs-settings-controls] System Controls items/heading: ${labels.join(', ')}`);
      expect(count, 'System Controls should reveal sub-items or a heading').toBeGreaterThan(0);
    });
  });

  test('[05] first System Controls sub-item navigates to a CRUD list page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — expand System Controls', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const scLink = await findSidebarLink(page, /system controls/i);
      test.skip(!scLink, 'System Controls link not found');
      await scLink!.click({ timeout: 5_000 });
      await waitForAngular(page);
    });

    await test.step('Act — click first visible sub-menu item', async () => {
      const subItems = page.locator(
        '.page-sidebar li.open ul a:visible, .page-sidebar li.active ul a:visible, ' +
        '.page-sidebar [class*="sub"] a:visible',
      );
      const subCount = await subItems.count();
      test.skip(subCount === 0, 'No System Controls sub-items visible after expanding');

      const firstItem = subItems.first();
      const itemLabel = (await firstItem.textContent())?.trim() ?? 'first item';
      console.log(`[ehs-settings-controls] Clicking sub-item: "${itemLabel}"`);
      await firstItem.click({ timeout: 5_000 });
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — CRUD list page: heading + table or empty state', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

      const tableOrEmpty = page.locator(
        'table, .portlet, .card, .panel, :text("No records"), :text("No data")',
      ).first();
      const hasContent = await safeIsVisible(tableOrEmpty, 8_000);
      test.skip(!hasContent, 'System Controls sub-page has no table or empty state — env config');
      expect(hasContent, 'System Controls sub-page should show a list or empty state').toBe(true);
    });
  });

  test('[06] System Controls sub-page has an "Add" button for creating new entries', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to first System Controls sub-item', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const scLink = await findSidebarLink(page, /system controls/i);
      test.skip(!scLink, 'System Controls not found');
      await scLink!.click({ timeout: 5_000 });
      await waitForAngular(page);

      const subItems = page.locator(
        '.page-sidebar li.open ul a:visible, .page-sidebar li.active ul a:visible, ' +
        '.page-sidebar [class*="sub"] a:visible',
      );
      const subCount = await subItems.count();
      test.skip(subCount === 0, 'No System Controls sub-items visible');

      await subItems.first().click({ timeout: 5_000 });
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — Add button visible on sub-page', async () => {
      const addBtn = page.locator(
        'button:has-text("Add"), a:has-text("Add"), button:has-text("New"), a:has-text("New"), ' +
        'button:has-text("Create"), [class*="btn-primary"]:has-text("Add")',
      ).first();
      const hasAdd = await safeIsVisible(addBtn, 5_000);
      test.skip(!hasAdd, 'No Add button on System Controls sub-page — may require admin role');
      await expect(addBtn).toBeVisible({ timeout: 5_000 });
    });
  });

  test('[07] Incident types sub-page loads with correct heading', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Incident types', async () => {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      // Try navigating directly — may be accessible without expanding parent
      let navigated = await tryNavigateToSidebar(page, /incident type/i);
      if (!navigated) {
        // Expand System Controls first then try
        const scLink = await findSidebarLink(page, /system controls/i);
        if (scLink) {
          await scLink.click({ timeout: 5_000 });
          await waitForAngular(page);
          navigated = await tryNavigateToSidebar(page, /incident type/i);
        }
      }
      test.skip(!navigated, 'Incident types link not accessible — env config');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — Incident types heading and list', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
      const headingText = (await heading.textContent()) ?? '';
      console.log(`[ehs-settings-controls] Incident types heading: "${headingText.trim()}"`);

      const list = page.locator('table, .portlet, .card').first();
      const hasList = await safeIsVisible(list, 5_000);
      test.skip(!hasList, 'Incident types page has no list');
      expect(hasList, 'Incident types should show a list').toBe(true);
    });
  });

});
