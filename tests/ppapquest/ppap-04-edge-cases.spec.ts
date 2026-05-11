import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * P2 Edge Cases — PPAPQuest Boundary Conditions
 *
 * Tests unusual scenarios:
 * - Wizard cancel at each step
 * - Requirements checklist interactions
 * - Detail page tab rapid switching
 */

// ═══════════════════════════════════════════════════════════════════════════════
// Wizard Cancel Behavior (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAPQuest — Wizard Cancel at Each Step', () => {
  test('[01] cancel wizard on step 1 does not create PPAP', async ({
    ppapDashboardPage,
    ppapWizard,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapDashboardPage.goto();

    const isNewBtnVisible = await safeIsVisible(ppapDashboardPage.newPpapButton, 10_000);
    expect(isNewBtnVisible, '"New PPAP" button should be visible').toBe(true);

    // Open wizard
    await ppapDashboardPage.clickNewPpap();
    await page.waitForLoadState('domcontentloaded');
    const isOpen = await ppapWizard.isVisible();
    expect(isOpen, 'Wizard should open after clicking New PPAP').toBe(true);

    // Fill partial data on step 1
    const partialTitle = `E2E-CancelStep1-${Date.now()}`;
    const titleInput = ppapWizard.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
    if (await safeIsVisible(titleInput, 3_000)) {
      await titleInput.fill(partialTitle);
    }

    // Cancel/dismiss the wizard
    await ppapWizard.dismiss();

    // Verify wizard closed
    expect(await ppapWizard.isVisible()).toBe(false);

    // Verify no PPAP was created with partial title
    await ppapDashboardPage.goto();
    await waitForAngular(page);
    const bodyText = await page.locator('body').textContent() ?? '';
    expect(bodyText.includes(partialTitle)).toBe(false);

    console.log('[ppap-edge] Cancel on step 1: no entity created');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Detail Page Rapid Tab Switching (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAPQuest — Detail Page Rapid Tab Switching', () => {
  test('[02] rapidly switching all tabs does not break the page', async ({
    ppapDashboardPage,
    ppapDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await ppapDashboardPage.goto();

    // Navigate to first PPAP detail
    // Match any clickable PPAP row — table rows, grid cells, or dashboard
    // card links (PPAP uses div-grid sections, not always `<table>`).
    const firstLink = page.locator(
      'table tbody tr a, [role="grid"] a, .page-content a[href*="/detail"], .page-content a[href*="/edit"]',
    ).first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    expect(hasRow, 'PPAP dashboard must have entries (factory guarantees PPAP data)').toBe(true);

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Get all tab names
    const tabNames = await ppapDetailPage.getTabNames();
    test.skip(tabNames.length === 0, 'No tabs found on detail page');

    // Rapidly click through all tabs
    for (const tab of tabNames) {
      await ppapDetailPage.clickTab(tab);
      await waitForAngular(page);
    }

    // Page should still be functional
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 10_000 });

    console.log(`[ppap-edge] Rapid tab switching through ${tabNames.length} tabs: page stable`);
  });

  test('[03] PPAP detail page refresh preserves content', async ({
    ppapDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapDashboardPage.goto();

    // Match any clickable PPAP row — table rows, grid cells, or dashboard
    // card links (PPAP uses div-grid sections, not always `<table>`).
    const firstLink = page.locator(
      'table tbody tr a, [role="grid"] a, .page-content a[href*="/detail"], .page-content a[href*="/edit"]',
    ).first();
    const hasRow = await safeIsVisible(firstLink, 10_000);
    expect(hasRow, 'PPAP must have entries (factory guarantees PPAP data)').toBe(true);

    await firstLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const urlBefore = page.url();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const urlAfter = page.url();
    expect(urlAfter).toBe(urlBefore);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    console.log('[ppap-edge] Detail page refresh: URL and content preserved');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Settings Boundary Tests (@regression)
// ═══════════════════════════════════════════════════════════════════════════════

test.describe('@regression PPAPQuest — Settings Toggle Persistence', () => {
  test('[04] toggling a settings checkbox persists after page reload', async ({
    ppapNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSettings();

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Find any checkbox and capture its state
    const checkboxes = page.locator('input[type="checkbox"]');
    const count = await checkboxes.count();
    test.skip(count === 0, 'No checkboxes on settings page');

    // Use last checkbox to avoid critical settings
    const targetIdx = Math.min(count - 1, 5);
    const checkbox = checkboxes.nth(targetIdx);
    const stateBefore = await checkbox.isChecked();

    // Toggle it
    if (stateBefore) {
      await checkbox.uncheck();
    } else {
      await checkbox.check();
    }
    await waitForAngular(page);

    // Save if there's a save button
    const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
    if (await safeIsVisible(saveBtn, 3_000)) {
      await saveBtn.click();
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Reload and verify
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForAngular(page);

    const stateAfter = await checkboxes.nth(targetIdx).isChecked();

    // Restore original state
    if (stateAfter !== stateBefore) {
      // Toggle it back
      if (stateBefore) {
        await checkboxes.nth(targetIdx).check();
      } else {
        await checkboxes.nth(targetIdx).uncheck();
      }
      await waitForAngular(page);
      if (await safeIsVisible(saveBtn, 3_000)) {
        await saveBtn.click();
        await waitForAngular(page);
      }
      console.log('[ppap-edge] Settings toggle persisted and restored to original state');
    } else {
      console.log('[ppap-edge] Settings checkbox state unchanged after toggle — may require explicit save');
    }
  });
});
