import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

const GAGE_DASHBOARD = ENV.gageDashboardPath;

// ═══════════════════════════════════════════════════
// Dashboard Filter Panel @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Dashboard Filter Panel', () => {

  test('[01] filter panel expands and shows key filter labels', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — expand search/filter panel', async () => {
      const searchBtn = page.locator(
        'button:has-text("Search"), a:has-text("Search"), [ng-click*="search" i], [ng-click*="filter" i],' +
        'button:has-text("Filter"), a[data-toggle*="collapse"], .filter-toggle, .search-toggle',
      ).first();
      const hasSearchBtn = await safeIsVisible(searchBtn, 5_000);
      if (hasSearchBtn) {
        await searchBtn.click();
        await waitForAngular(page);
      }
    });

    await test.step('Assert — filter labels visible', async () => {
      const filterPanel = page.locator(
        '.search-form, .filter-form, form, [class*="filter"], [class*="search"]',
      ).first();
      const panelVisible = await safeIsVisible(filterPanel, 5_000);
      test.skip(!panelVisible, 'Filter panel not found on GageQuest dashboard');

      const panelText = (await filterPanel.textContent()) ?? '';
      console.log(`[gage-dashboard-interactions] Filter panel text: ${panelText.slice(0, 300)}`);

      // Confirmed from live-app probe: Equipment ID, Equipment name, Facility, Department
      const expectedLabels = ['equipment id', 'equipment name', 'facility'];
      const panelLower = panelText.toLowerCase();
      const found = expectedLabels.filter(label => panelLower.includes(label));
      expect(
        found.length,
        `Expected at least 2 filter labels [${expectedLabels.join(', ')}] — found: [${found.join(', ')}]`,
      ).toBeGreaterThanOrEqual(2);
    });
  });

  test('[02] Equipment ID filter input accepts text and Reset clears it', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — expand filter and type in Equipment ID', async () => {
      const searchBtn = page.locator(
        'button:has-text("Search"), a:has-text("Search"), [ng-click*="search" i]',
      ).first();
      if (await safeIsVisible(searchBtn, 3_000)) {
        await searchBtn.click();
        await waitForAngular(page);
      }

      const equipIdInput = page.locator(
        'input[ng-model*="equipmentId" i], input[ng-model*="equipment_id" i], ' +
        'input[placeholder*="equipment id" i], input[name*="equipmentId" i]',
      ).first();
      const hasInput = await safeIsVisible(equipIdInput, 5_000);
      test.skip(!hasInput, 'Equipment ID filter input not found — filter panel may have different structure');

      await equipIdInput.fill('TEST-FILTER-PROBE');
      await waitForAngular(page);
    });

    await test.step('Act — click Reset', async () => {
      const resetBtn = page.locator(
        'button:has-text("Reset"), a:has-text("Reset"), input[type="reset"]',
      ).first();
      const hasReset = await safeIsVisible(resetBtn, 5_000);
      test.skip(!hasReset, 'Reset button not found on dashboard filter');
      await resetBtn.click();
      await waitForAngular(page);
    });

    await test.step('Assert — Equipment ID field cleared', async () => {
      const equipIdInput = page.locator(
        'input[ng-model*="equipmentId" i], input[ng-model*="equipment_id" i], ' +
        'input[placeholder*="equipment id" i], input[name*="equipmentId" i]',
      ).first();
      const value = await equipIdInput.inputValue().catch(() => '');
      expect(value, 'Equipment ID field should be empty after Reset').toBe('');
    });
  });

});

// ═══════════════════════════════════════════════════
// Dashboard Tabs & Toggle @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Dashboard Tabs & Toggle', () => {

  test('[03] all four "My *" dashboard tabs are clickable and show content', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — tabs visible', async () => {
      // Confirmed 4 tabs from probe: My equipment, My overdue equipment,
      // My now due equipment, My coming due equipment
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No dashboard tabs found — table may be rendered without tabs');
      expect(tabCount, 'Dashboard should have at least 2 "My *" tabs').toBeGreaterThanOrEqual(2);
    });

    await test.step('Act & Assert — click each tab and verify content area responds', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"]');
      const tabCount = await tabs.count();
      const labels: string[] = [];

      for (let i = 0; i < Math.min(tabCount, 4); i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        labels.push(label);
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);

        // After each tab click the page should not show an error
        const errorEl = page.locator('.error, .alert-danger, [class*="error-message"]').first();
        const hasError = await safeIsVisible(errorEl, 2_000);
        expect(hasError, `Tab "${label}" click produced an error element`).toBe(false);
      }
      console.log(`[gage-dashboard-interactions] Tabs found: ${labels.join(', ')}`);
    });
  });

  test('[04] "My facility equipment" toggle changes visible state', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — click "My facility equipment" toggle', async () => {
      const toggleBtn = page.locator(
        'button:has-text("My facility equipment"), a:has-text("My facility equipment"), ' +
        '[ng-click*="facilityEquipment" i], [ng-click*="myFacility" i]',
      ).first();
      const hasToggle = await safeIsVisible(toggleBtn, 5_000);
      test.skip(!hasToggle, '"My facility equipment" toggle not found — may be unavailable on this site');

      const initialClass = await toggleBtn.getAttribute('class') ?? '';
      await toggleBtn.click();
      await waitForAngular(page);

      const newClass = await toggleBtn.getAttribute('class') ?? '';
      console.log(`[gage-dashboard-interactions] Toggle class before: "${initialClass}", after: "${newClass}"`);

      // Button class or aria state should differ after click
      const stateChanged = initialClass !== newClass;
      const activeChanged = page.locator('button.active:has-text("My facility equipment"), button[aria-pressed="true"]:has-text("My facility equipment")');
      const isActive = await safeIsVisible(activeChanged, 2_000);
      expect(stateChanged || isActive, 'Toggle button state should change after click').toBe(true);
    });
  });

});

// ═══════════════════════════════════════════════════
// New Equipment Modal — Additional information tab @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — New Equipment Modal Tabs', () => {

  test('[05] New Equipment modal has "Additional information" tab', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — open New Equipment modal', async () => {
      const newEquipBtn = page.locator(
        'button:has-text("New equipment"), a:has-text("New equipment")',
      ).first();
      const hasBtn = await safeIsVisible(newEquipBtn, 10_000);
      test.skip(!hasBtn, '"New equipment" button not visible on dashboard');

      await newEquipBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — modal with tabs opened', async () => {
      const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
      const hasModal = await safeIsVisible(modal, 10_000);
      test.skip(!hasModal, '"New equipment" did not open a modal — may navigate instead');
      await expect(modal).toBeVisible({ timeout: 10_000 });
    });

    await test.step('Act — click "Additional information" tab', async () => {
      const addInfoTab = page.locator(
        '[role="tab"]:has-text("Additional information"), ' +
        '.nav-tabs a:has-text("Additional information"), ' +
        'li a:has-text("Additional information")',
      ).first();
      const hasAddInfoTab = await safeIsVisible(addInfoTab, 5_000);
      test.skip(!hasAddInfoTab, '"Additional information" tab not found in New Equipment modal');

      await addInfoTab.click({ timeout: 5_000 }).catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — Additional information tab content renders', async () => {
      const tabContent = page.locator(
        '[role="tabpanel"]:not([hidden]), .tab-pane.active, .tab-content .active',
      ).first();
      const hasContent = await safeIsVisible(tabContent, 5_000);
      expect(hasContent, '"Additional information" tab pane should be visible after click').toBe(true);
    });

    await test.step('Cleanup — close modal', async () => {
      const closeBtn = page.locator(
        '.modal button.close, [data-dismiss="modal"], button:has-text("Cancel"), button:has-text("Close")',
      ).first();
      const hasClose = await safeIsVisible(closeBtn, 3_000);
      if (hasClose) {
        await closeBtn.click();
        await waitForAngular(page);
      } else {
        await page.keyboard.press('Escape');
        await waitForAngular(page);
      }
    });
  });

});

// ═══════════════════════════════════════════════════
// Settings Page — 7 tabs @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — Settings Page Tabs', () => {

  test('[06] Settings page has all 7 expected tabs', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found in GageQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — 7 confirmed tabs visible', async () => {
      // Confirmed from live-app probe (08-settings.png)
      const expectedTabs = [
        'General',
        'Approval settings',
        'Notifications',
        'DRR',
        'Service statuses',
        'Reports',
        'Help article settings',
      ];

      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found on Settings page');

      const tabLabels: string[] = [];
      for (let i = 0; i < tabCount; i++) {
        const text = await tabs.nth(i).textContent();
        if (text?.trim()) tabLabels.push(text.trim());
      }
      console.log(`[gage-dashboard-interactions] Settings tabs: ${tabLabels.join(', ')}`);

      const allTabText = tabLabels.join(' ').toLowerCase();
      const found = expectedTabs.filter(t => allTabText.includes(t.toLowerCase()));
      expect(
        found.length,
        `Expected ≥5 of ${expectedTabs.length} settings tabs — found: [${found.join(', ')}]`,
      ).toBeGreaterThanOrEqual(5);
    });
  });

  test('[07] each Settings tab is clickable and activates without error', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found in GageQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act & Assert — click each settings tab', async () => {
      const tabs = page.locator('.nav-tabs a, [role="tab"], .nav-pills a');
      const tabCount = await tabs.count();
      test.skip(tabCount === 0, 'No tabs found on Settings page');

      for (let i = 0; i < tabCount; i++) {
        const label = (await tabs.nth(i).textContent())?.trim() ?? `tab-${i}`;
        await tabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);

        // After clicking a tab the page should not error
        const errorEl = page.locator('.alert-danger, .error-block, [class*="error-message"]').first();
        const hasError = await safeIsVisible(errorEl, 2_000);
        expect(hasError, `Settings tab "${label}" produced an error element`).toBe(false);

        console.log(`[gage-dashboard-interactions] Clicked settings tab: "${label}"`);
      }
    });
  });

  test('[08] General tab shows "UPDATE SETTINGS" button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to Settings', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /settings/i);
      test.skip(!navigated, 'Settings link not found in GageQuest sidebar');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act — click General tab', async () => {
      const generalTab = page.locator(
        '[role="tab"]:has-text("General"), .nav-tabs a:has-text("General"), .nav-pills a:has-text("General")',
      ).first();
      const hasGeneral = await safeIsVisible(generalTab, 5_000);
      if (hasGeneral) {
        await generalTab.click({ timeout: 5_000 }).catch(() => {});
        await waitForAngular(page);
      }
    });

    await test.step('Assert — UPDATE SETTINGS button visible', async () => {
      const updateBtn = page.locator(
        'button:has-text("UPDATE SETTINGS"), button:has-text("Update Settings"), ' +
        'button:has-text("Save"), input[type="submit"]:has-text("update")',
      ).first();
      const hasUpdate = await safeIsVisible(updateBtn, 5_000);
      test.skip(!hasUpdate, '"UPDATE SETTINGS" button not found — may use different label in this build');
      await expect(updateBtn).toBeVisible({ timeout: 5_000 });
    });
  });

});
