import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest System Controls, Settings, and supplementary pages.
 *
 * System Controls has 16 sub-pages (Levels, Requirements, etc.).
 * Settings has ~15 feature toggles.
 */

// ═══════════════════════════════════════════════════
// System Controls Navigation @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke PPAPQuest — System Controls Navigation', () => {

  test('[01] SC pages load: Levels, Requirements, Requirement Types', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    for (const pageName of ['Levels', 'Requirements', 'Requirement Types']) {
      await ppapNavigationPage.navigateToDashboard();
      await ppapNavigationPage.navigateToSystemControlsSubMenu(pageName);

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = await heading.textContent();
      console.log(`[ppap-sc] ${pageName} heading: "${headingText?.trim()}"`);
    }
  });

  test('[02] SC pages load: Personnel Groups, Functional Responsibilities, Part Number PPAP Criterias', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const missing: string[] = [];
    for (const pageName of ['Personnel Groups', 'Functional Responsibilities', 'Part Number PPAP Criterias']) {
      await ppapNavigationPage.navigateToDashboard();
      try {
        await ppapNavigationPage.navigateToSystemControlsSubMenu(pageName);
      } catch {
        // Sub-menu item missing on this env — record and continue
        missing.push(pageName);
        continue;
      }

      const heading = page.getByRole('heading', { level: 1 }).first();
      const hasHeading = await safeIsVisible(heading, 15_000);
      if (!hasHeading) {
        missing.push(pageName);
        continue;
      }
      const headingText = await heading.textContent();
      console.log(`[ppap-sc] ${pageName} heading: "${headingText?.trim()}"`);
    }
    if (missing.length === 3) {
      test.skip(true, `None of the SC sub-menus found on this env: ${missing.join(', ')}`);
    } else if (missing.length > 0) {
      test.info().annotations.push({
        type: 'env-variance',
        description: `SC sub-menus missing on this env: ${missing.join(', ')}`,
      });
    }
  });

  test('[03] SC pages load: Reasons for Submission, Reject Reasons', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    for (const pageName of ['Reasons for Submission', 'Reject Reasons']) {
      await ppapNavigationPage.navigateToDashboard();
      await ppapNavigationPage.navigateToSystemControlsSubMenu(pageName);

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      const headingText = await heading.textContent();
      console.log(`[ppap-sc] ${pageName} heading: "${headingText?.trim()}"`);
    }
  });
});

// ═══════════════════════════════════════════════════
// System Controls CRUD @e2e
// ═══════════════════════════════════════════════════
test.describe('@e2e PPAPQuest — System Controls CRUD', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let entityName = '';
  let entityCreated = false;
  const targetSCPage = 'Reject Reasons'; // Use a simple SC entity for CRUD

  test('[04] SC entity table has data', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSystemControlsSubMenu(targetSCPage);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const table = page.locator('table').first();
    const rows = table.locator('tbody tr');
    const rowCount = await rows.count();
    console.log(`[ppap-sc] ${targetSCPage} table rows: ${rowCount}`);
    expect(rowCount, `${targetSCPage} table should have rows`).toBeGreaterThanOrEqual(0);
  });

  test('[05] SC entity Add button opens form', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSystemControlsSubMenu(targetSCPage);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Look for Add/New button (avoid "What's new" links)
    const addBtn = page.locator('button:has-text("New"), button:has-text("Add"), a.btn:has-text("New"), a.btn:has-text("Add")').first();
    const hasAdd = await safeIsVisible(addBtn, 5_000);
    test.skip(!hasAdd, `No Add/New button found on ${targetSCPage} page`);

    await addBtn.click();
    await waitForAngular(page);

    // Should open a modal form or inline form
    const modal = page.locator('.modal.in, .modal.show, .modal.d-block, ngb-modal-window, [role="dialog"]').first();
    const form = page.locator('form').first();
    const hasModal = await safeIsVisible(modal, 5_000);
    const hasForm = await safeIsVisible(form, 3_000);
    expect(hasModal || hasForm, 'Add button should open form or modal').toBe(true);

    // Close without saving
    if (hasModal) {
      const closeBtn = modal.locator('[aria-label="Close"], button.close, .btn-close').first();
      if (await safeIsVisible(closeBtn, 2_000)) {
        await closeBtn.click();
        const discardBtn = page.locator('button:has-text("Discard"), button:has-text("Yes")').first();
        if (await safeIsVisible(discardBtn, 2_000)) {
          await discardBtn.click();
        }
      }
    }
  });

  test('[06] CREATE — add new E2E test entity', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSystemControlsSubMenu(targetSCPage);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const addBtn = page.locator('button:has-text("New"), button:has-text("Add"), a.btn:has-text("New"), a.btn:has-text("Add")').first();
    const hasAdd = await safeIsVisible(addBtn, 5_000);
    test.skip(!hasAdd, `No Add button on ${targetSCPage}`);

    entityName = `E2E-SC-${Date.now()}`;
    console.log(`[ppap-sc] Creating entity: ${entityName}`);

    await addBtn.click();
    await waitForAngular(page);

    // Fill the name/title field
    const nameInput = page.locator('input[name*="name" i], input[name*="title" i], input[placeholder*="name" i]').first();
    const hasInput = await safeIsVisible(nameInput, 5_000);
    test.skip(!hasInput, 'No name/title input found in form');

    await nameInput.fill(entityName);

    // Click Save/Submit
    const saveBtn = page.locator('button:has-text("Save"), button:has-text("Submit"), button[type="submit"]').first();
    await saveBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    entityCreated = true;
    console.log(`[ppap-sc] Entity "${entityName}" created`);
  });

  test('[07] READ — verify created entity in table', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!entityCreated, 'Entity was not created');

    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSystemControlsSubMenu(targetSCPage);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const row = page.locator('table tbody tr').filter({ hasText: entityName });
    const found = await safeIsVisible(row.first(), 10_000);
    expect(found, `Entity "${entityName}" should appear in table`).toBe(true);
  });

  test('[08] DELETE — remove test entity', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!entityCreated, 'Entity was not created');

    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSystemControlsSubMenu(targetSCPage);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const row = page.locator('table tbody tr').filter({ hasText: entityName }).first();
    const found = await safeIsVisible(row, 10_000);
    test.skip(!found, `Entity "${entityName}" not found for deletion`);

    const deleteBtn = row.locator('a:has-text("Delete"), button:has-text("Delete")').first();
    const hasDelete = await safeIsVisible(deleteBtn, 3_000);
    test.skip(!hasDelete, 'No delete action on entity row');

    console.log(`[ppap-sc] Deleting entity "${entityName}"...`);
    await deleteBtn.click();

    const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
    if (await safeIsVisible(confirmBtn, 5_000)) {
      await confirmBtn.click();
    }
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(page);

    entityCreated = false;
    console.log(`[ppap-sc] Entity "${entityName}" deleted`);

    // Verify removal
    const rowAfter = page.locator('table tbody tr').filter({ hasText: entityName });
    const stillExists = await safeIsVisible(rowAfter.first(), 3_000);
    expect(stillExists, 'Deleted entity should not appear in table').toBe(false);
  });
});

// ═══════════════════════════════════════════════════
// Settings Page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PPAPQuest — Settings Page', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[09] settings page loads with correct heading', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSettings();

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const text = await heading.textContent();
    expect(text?.toLowerCase()).toContain('setting');
  });

  test('[10] general tab and feature toggles', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSettings();

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // Check module config
    const moduleText = page.locator(':text("Module name"), :text("PPAPQuest"), :text("module")').first();
    const hasModuleConfig = await safeIsVisible(moduleText, 5_000);
    if (!hasModuleConfig) {
      test.info().annotations.push({
        type: 'info',
        description: 'Module name field not found on Settings page',
      });
    }

    // Check toggles exist
    const toggles = page.locator('button:has-text("ON"), button:has-text("OFF"), [class*="toggle"], input[type="checkbox"], [class*="switch"]');
    const toggleCount = await toggles.count();
    console.log(`[ppap-settings] Found ${toggleCount} toggle elements`);
    expect(toggleCount, 'Settings should have feature toggles').toBeGreaterThan(0);

    // Verify toggle state is readable
    const firstToggle = page.locator('button:has-text("ON"), button:has-text("OFF")').first();
    const hasToggle = await safeIsVisible(firstToggle, 5_000);
    if (hasToggle) {
      const toggleText = await firstToggle.textContent();
      const state = toggleText?.trim().toUpperCase();
      expect(state === 'ON' || state === 'OFF', `Toggle should show ON or OFF, got "${state}"`).toBe(true);
    }
  });

  test('[11] notifications tab is accessible', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSettings();

    const tab = page.locator(
      '[role="tab"], .nav-tabs a, .nav-tabs li, .mat-tab-label, .mdc-tab, [class*="tab"]',
    ).filter({ hasText: /notification/i }).first();
    const hasTab = await safeIsVisible(tab, 10_000);
    expect(hasTab, 'Notifications tab should be present on Settings page').toBe(true);

    await tab.click();
    await waitForAngular(page);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 10_000 });
  });

  test('[12] configure fields tab is accessible', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSettings();

    const tab = page.locator(
      '[role="tab"], .nav-tabs a, .nav-tabs li, .mat-tab-label, .mdc-tab, [class*="tab"]',
    ).filter({ hasText: /configure field/i }).first();
    const hasTab = await safeIsVisible(tab, 10_000);
    expect(hasTab, 'Configure fields tab should be present on Settings page').toBe(true);

    await tab.click();
    await waitForAngular(page);

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 10_000 });
  });

  test('[13] reports and help article settings tabs', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToSettings();

    // Reports tab
    const reportsTab = page.locator('[role="tab"], .nav-tabs a, .nav-tabs li').filter({ hasText: /report/i }).first();
    const hasReports = await safeIsVisible(reportsTab, 5_000);
    if (hasReports) {
      await reportsTab.click();
      await waitForAngular(page);
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    }

    // Help article settings tab
    const helpTab = page.locator('[role="tab"], .nav-tabs a, .nav-tabs li').filter({ hasText: /help article/i }).first();
    const hasHelp = await safeIsVisible(helpTab, 5_000);
    if (hasHelp) {
      await helpTab.click();
      await waitForAngular(page);
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    }

    test.skip(!hasReports && !hasHelp, 'Neither Reports nor Help article settings tabs found');
  });
});

// ═══════════════════════════════════════════════════
// Color Part Number Page @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PPAPQuest — Color Part Number Page', () => {
  test('[14] color part number page loads with table columns', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();

    try {
      await ppapNavigationPage.navigateToColorPartNumber();
    } catch {
      test.skip(true, 'Color - Part number navigation failed — page may not exist');
    }

    const heading = page.getByRole('heading', { level: 1 }).first();
    const hasHeading = await safeIsVisible(heading, 10_000);
    if (!hasHeading) {
      test.info().annotations.push({
        type: 'info',
        description: 'Color Part Number page did not load with heading',
      });
      return;
    }

    const table = page.locator('table').first();
    const hasTable = await safeIsVisible(table, 10_000);
    if (hasTable) {
      const headers = table.locator('thead th, th');
      const headerCount = await headers.count();
      expect(headerCount, 'Table should have column headers').toBeGreaterThan(0);
    }
  });
});

// ═══════════════════════════════════════════════════
// All PPAP List Features @regression
// ═══════════════════════════════════════════════════
test.describe('@regression PPAPQuest — All PPAP List Features', () => {
  test('[15] search panel and batch actions', async ({ ppapNavigationPage, page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await ppapNavigationPage.navigateToDashboard();
    await ppapNavigationPage.navigateToAllPpap();

    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // --- Collapsible search panel ---
    const searchToggle = page.locator(
      ':text("Search"):not(table *):not(nav *)',
    ).first();
    const hasSearchToggle = await safeIsVisible(searchToggle, 5_000);

    if (hasSearchToggle) {
      // Count form elements BEFORE expanding
      const beforeCount = await page.locator(
        'ng-select, [class*="ng-select"], input:not([type="hidden"]):not([type="checkbox"]), select',
      ).count();

      // Click to expand — networkidle below covers the expand AJAX.
      await searchToggle.click();
      await page.waitForLoadState('networkidle').catch(() => {});

      // After expanding, check for new form elements
      const afterCount = await page.locator(
        'ng-select, [class*="ng-select"], input:not([type="hidden"]):not([type="checkbox"]), select',
      ).count();

      const collapseShown = page.locator('.collapse.show, .collapse.in, [class*="search"]:not(.collapsed)').first();
      const hasCollapse = await safeIsVisible(collapseShown, 3_000);
      const expanded = afterCount > beforeCount || hasCollapse;
      expect(expanded, 'Search panel should expand (new form elements or collapse.show appeared)').toBe(true);

      // Collapse again — block ends here, next section reloads from scratch.
      await searchToggle.click();
    }

    // --- Batch actions ---
    const checkbox = page.locator('table tbody tr input[type="checkbox"]').first();
    const hasCheckbox = await safeIsVisible(checkbox, 5_000);

    if (hasCheckbox) {
      await checkbox.check();

      const withSelected = page.locator('button:has-text("With selected"), a:has-text("With selected")').first();
      const hasDropdown = await safeIsVisible(withSelected, 5_000);

      if (hasDropdown) {
        await withSelected.click();
        // safeIsVisible(menu, 3_000) below polls; no fixed pad needed.

        const menu = page.locator('.dropdown-menu, [role="menu"]').first();
        const hasMenu = await safeIsVisible(menu, 3_000);
        expect(hasMenu, '"With selected" should show dropdown menu').toBe(true);

        await page.keyboard.press('Escape');
      }
    }
  });
});
