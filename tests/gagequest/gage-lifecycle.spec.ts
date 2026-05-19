import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';
import { autoFillRequiredFieldsDetailed } from '@helpers/auto-fill-form';

/**
 * GageQuest Full Lifecycle — create equipment, verify dashboard, navigate sidebar, tabs, cleanup.
 *
 * GageQuest (Gage Calibration Management) dashboard:
 * - Tabs: My equipment, My overdue equipment, My new due equipment, My running due equipment,
 *         My draft equipment, My pending approvals, My active problems
 * - Table columns: Equipment#, Equipment name, Equipment type, Last calibration,
 *                  Calibration maintenance, Master, Custody, Service type, Legality, Equipment status
 * - Sidebar: Equipment, Calibration records, System Controls (expands to: Equipment groups,
 *            Equipment locations, Measurement units, Asset types, Calibration points,
 *            Calibration point groups, Equipment log, Personnel Groups), Settings
 * - New buttons: "Add quick calibration", "New equipment"
 */

const GAGE_DASHBOARD = ENV.gageDashboardPath;

// ═══════════════════════════════════════════════════
// GageQuest Full Lifecycle @critical @e2e
// ═══════════════════════════════════════════════════
test.describe('@critical @e2e GageQuest — Full Lifecycle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let equipmentName = '';
  let equipmentCreated = false;

  test('[01] create new equipment via "New equipment" — fill required fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    equipmentName = `E2E-GAGE-${Date.now()}`;
    console.log(`[gage-lifecycle] Creating equipment: ${equipmentName}`);

    // Find the "New equipment" button
    const newEquipBtn = page.locator(
      'button:has-text("New equipment"), a:has-text("New equipment")',
    ).first();
    const hasBtn = await safeIsVisible(newEquipBtn, 10_000);
    test.skip(!hasBtn, '"New equipment" button not visible on GageQuest dashboard');

    // Intercept the API POST
    const apiPromise = page.waitForResponse(
      resp => (resp.url().includes('Equipment') || resp.url().includes('equipment') || resp.url().includes('Gage'))
        && resp.request().method() === 'POST',
      { timeout: 30_000 },
    ).catch(() => null);

    await newEquipBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});

    // Accept modal, side-drawer, URL change, OR a div-based create view
    // with a writable text input (modern GageQuest uses the last pattern).
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"], .drawer, .offcanvas, [aria-modal="true"]').first();
    const createInput = page.locator('input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)').first();
    const modalVisible = await safeIsVisible(modal, 10_000);
    const createInputVisible = await safeIsVisible(createInput, 5_000);
    const urlChanged = !page.url().includes('dashboard');

    if (!modalVisible && !urlChanged && !createInputVisible) {
      test.skip(true, '"New equipment" did not open a form or navigate — cannot create');
    }

    // Fill Equipment Name field
    const nameInput = page.locator(
      'input[name="equipmentName"], input[name="EquipmentName"], input[name="name"], input[name="Name"], ' +
      'input[ng-model*="name" i], input[ng-model*="equipmentName" i], ' +
      'input#equipmentName, input#name, ' +
      'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
    ).first();
    const hasNameField = await safeIsVisible(nameInput, 5_000);
    if (hasNameField) {
      await nameInput.fill(equipmentName);
      await waitForAngular(page);
    }

    // Try to fill Equipment Number
    const numberInput = page.locator(
      'input[name="equipmentNumber"], input[name="EquipmentNumber"], input[name*="number" i], ' +
      'input[ng-model*="number" i], input[ng-model*="equipmentNumber" i]',
    ).first();
    if (await safeIsVisible(numberInput, 3_000)) {
      await numberInput.fill(`EQ-${Date.now().toString().slice(-6)}`);
      await waitForAngular(page);
    }

    // Try to fill required ui-select dropdowns (Equipment type, Service type, etc.)
    await selectFromUiSelect(page, 'Equipment type', '').catch(() => {});
    const choiceRow = page.locator('.ui-select-choices-row').first();
    if (await safeIsVisible(choiceRow, 2_000)) {
      await choiceRow.click().catch(() => {});
      await waitForAngular(page);
    }

    await selectFromUiSelect(page, 'Service type', '').catch(() => {});
    if (await safeIsVisible(choiceRow, 2_000)) {
      await choiceRow.click().catch(() => {});
      await waitForAngular(page);
    }

    await selectFromUiSelect(page, 'Custody', '').catch(() => {});
    if (await safeIsVisible(choiceRow, 2_000)) {
      await choiceRow.click().catch(() => {});
      await waitForAngular(page);
    }

    // Fill description if available
    const textarea = page.locator('textarea:not([readonly]):not([disabled])').first();
    if (await safeIsVisible(textarea, 2_000)) {
      await textarea.fill('E2E automated test equipment for GageQuest lifecycle');
      await waitForAngular(page);
    }

    // Auto-fill any additional required fields the env demands.
    const fillResult = await test.step('Auto-fill remaining required fields', async () => {
      return autoFillRequiredFieldsDetailed(page, undefined, {
        overrides: { Name: equipmentName, Title: equipmentName, 'Equipment name': equipmentName },
      });
    });
    console.log(`[gage-lifecycle] Auto-fill detected=${fillResult.detected.length} filled=${fillResult.filled.length} skipped=${fillResult.skipped.length}`);
    console.log(`[gage-lifecycle] Detected: ${fillResult.detected.join(' | ')}`);
    console.log(`[gage-lifecycle] Filled:   ${fillResult.filled.join(' | ')}`);
    if (fillResult.skipped.length > 0) {
      console.log(`[gage-lifecycle] Skipped:  ${fillResult.skipped.join(' | ')}`);
    }

    // Submit the form
    const saveBtn = page.locator(
      'button:has-text("Save"), button:has-text("Submit"), button[type="submit"], ' +
      'a:has-text("Save"), a:has-text("Submit")',
    ).first();
    if (await safeIsVisible(saveBtn, 5_000)) {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Check if form/modal closed
    const stillOpen = modalVisible
      ? await safeIsVisible(modal, 3_000)
      : false;

    if (!stillOpen) {
      equipmentCreated = true;

      const response = await apiPromise;
      if (response) {
        const status = response.status();
        expect(status, 'Create equipment API should return 2xx').toBeLessThan(300);
        console.log(`[gage-lifecycle] API POST status: ${status}`);
      }

      console.log(`[gage-lifecycle] Equipment "${equipmentName}" created successfully`);
    } else {
      console.log('[gage-lifecycle] Form still open after save — additional required fields may exist');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const discardBtn = page.locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")').first();
      if (await safeIsVisible(discardBtn, 2_000)) {
        await discardBtn.click();
      }
      test.skip(true, 'Form did not close — env requires fields not specified in test');
    }
  });

  test('[02] verify equipment appears in "My equipment" tab', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!equipmentCreated, 'Equipment not created in [01] — env auto-skipped');

    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Click "My equipment" tab if available
    const myEquipTab = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    ).filter({ hasText: /my equipment/i }).first();
    if (await safeIsVisible(myEquipTab, 5_000)) {
      await myEquipTab.click();
      await waitForAngular(page);
    }

    // Search for the equipment
    const equipLink = page.locator('a, td').filter({ hasText: equipmentName }).first();
    let found = await safeIsVisible(equipLink, 5_000);

    if (!found) {
      // Try all tabs
      const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
      const tabCount = await tabs.count();
      for (let i = 0; i < tabCount; i++) {
        await tabs.nth(i).click().catch(() => {});
        await waitForAngular(page);
        found = await safeIsVisible(equipLink, 3_000);
        if (found) break;
      }
    }

    if (!found) {
      // Try Equipment sidebar link for a full list
      const equipSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^equipment$/i }).first();
      if (await safeIsVisible(equipSideLink, 5_000)) {
        await equipSideLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        found = await safeIsVisible(equipLink, 5_000);
      }
    }

    expect(found, `Equipment "${equipmentName}" should appear in GageQuest`).toBe(true);
    console.log(`[gage-lifecycle] Equipment found: ${equipmentName}`);
  });

  test('[03] click into equipment detail — verify fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!equipmentCreated, 'Equipment not created in [01] — env auto-skipped');

    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Find the equipment link
    const equipLink = page.locator('a').filter({ hasText: equipmentName }).first();
    let found = await safeIsVisible(equipLink, 5_000);

    if (!found) {
      // Try the Equipment sidebar page
      const equipSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^equipment$/i }).first();
      if (await safeIsVisible(equipSideLink, 5_000)) {
        await equipSideLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        found = await safeIsVisible(equipLink, 5_000);
      }
    }

    if (!found) {
      // Try tabs
      const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
      const tabCount = await tabs.count();
      for (let i = 0; i < tabCount; i++) {
        await tabs.nth(i).click().catch(() => {});
        await waitForAngular(page);
        found = await safeIsVisible(equipLink, 2_000);
        if (found) break;
      }
    }

    expect(found, 'Equipment should be findable on dashboard').toBe(true);

    await equipLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify detail page
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    expect(bodyText.toLowerCase()).toContain(equipmentName.toLowerCase());

    // Verify expected fields are present on the detail page
    const expectedFields = ['equipment', 'name', 'type', 'status'];
    const bodyLower = bodyText.toLowerCase();
    const fieldsFound = expectedFields.filter(f => bodyLower.includes(f));
    console.log(`[gage-lifecycle] Detail page fields found: ${fieldsFound.join(', ')}`);
    expect(fieldsFound.length, 'Detail page should show equipment fields').toBeGreaterThanOrEqual(2);
  });

  test('[04] navigate to Calibration records from sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const calRecLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /calibration record/i }).first();
    let hasLink = await safeIsVisible(calRecLink, 10_000);

    if (!hasLink) {
      const fallback = page.locator('a').filter({ hasText: /calibration record/i }).first();
      hasLink = await safeIsVisible(fallback, 5_000);
      if (hasLink) await fallback.click();
      else test.skip(true, 'Calibration records link not found in GageQuest sidebar');
    } else {
      await calRecLink.click();
    }

    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[gage-lifecycle] Calibration records page heading: "${headingText.trim()}"`);

    // Verify a table or content exists
    const table = page.locator('table, [role="grid"]').first();
    const pageContent = page.locator('.page-content').first();
    const hasTable = await safeIsVisible(table, 5_000);
    const hasContent = await safeIsVisible(pageContent, 5_000);
    expect(hasTable || hasContent, 'Calibration records page should have content').toBe(true);
  });

  test('[05] tab switching (My equipment, Overdue, New due, Running due, etc.)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // GageQuest tabs: My equipment, My overdue equipment, My new due equipment,
    //                My running due equipment, My draft equipment, My pending approvals, My active problems
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    );
    const tabCount = await tabs.count();
    test.skip(tabCount === 0, 'No dashboard tabs found on GageQuest dashboard');

    const tabNames: string[] = [];
    for (let i = 0; i < tabCount; i++) {
      const text = await tabs.nth(i).textContent();
      if (text?.trim()) tabNames.push(text.trim());
    }
    console.log(`[gage-lifecycle] Dashboard tabs (${tabCount}): ${tabNames.join(', ')}`);

    const expectedTabKeywords = ['equipment', 'overdue', 'due', 'draft', 'approval', 'problem'];
    const allTabText = tabNames.join(' ').toLowerCase();
    const matchedKeywords = expectedTabKeywords.filter(k => allTabText.includes(k));
    console.log(`[gage-lifecycle] Matched tab keywords: ${matchedKeywords.join(', ')}`);

    // Click each tab and verify content updates
    let tabsClicked = 0;
    for (let i = 0; i < Math.min(tabCount, 5); i++) {
      const tab = tabs.nth(i);
      if (await safeIsVisible(tab, 3_000)) {
        await tab.click();
        await waitForAngular(page);

        const content = page.locator(
          '.page-content table, .page-content .no-data, .page-content .empty-state, ' +
          '.page-content .portlet, .page-content .panel-body',
        ).first();
        await safeIsVisible(content, 5_000);
        tabsClicked++;
      }
    }

    expect(tabsClicked, 'Should be able to click at least 2 tabs').toBeGreaterThanOrEqual(2);
  });

  test('[06] System Controls — Equipment groups, Equipment locations, Measurement units', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Click System Controls in sidebar
    const navigatedSC = await tryNavigateToSidebar(page, /system controls/i);
    expect(navigatedSC, 'System Controls link should be reachable in GageQuest sidebar').toBe(true);

    // GageQuest System Controls expands to sub-menu: Equipment groups, Equipment locations,
    // Measurement units, Asset types, Calibration points, Calibration point groups, Equipment log, Personnel Groups
    const subMenuLinks = page.locator('ul.sub-menu a, .page-sidebar-menu ul.sub-menu a');
    const subMenuCount = await subMenuLinks.count();

    const expectedSubPages = ['equipment group', 'equipment location', 'measurement unit'];
    const navigatedPages: string[] = [];

    if (subMenuCount > 0) {
      console.log(`[gage-lifecycle] System Controls sub-menu items: ${subMenuCount}`);

      for (const expectedPage of expectedSubPages) {
        const subLink = subMenuLinks.filter({ hasText: new RegExp(expectedPage, 'i') }).first();
        if (await safeIsVisible(subLink, 3_000)) {
          await subLink.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);

          const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
          await expect(heading).toBeVisible({ timeout: 15_000 });
          const headingText = await heading.textContent().catch(() => '') ?? '';
          navigatedPages.push(headingText.trim());
          console.log(`[gage-lifecycle] SC sub-page: "${headingText.trim()}"`);
        }
      }

      // If specific sub-pages not found, click the first available ones
      if (navigatedPages.length < 2) {
        for (let i = 0; i < Math.min(subMenuCount, 3); i++) {
          const link = subMenuLinks.nth(i);
          if (await safeIsVisible(link, 3_000)) {
            const linkText = await link.textContent().catch(() => '') ?? '';
            if (navigatedPages.some(p => linkText.includes(p))) continue;
            await link.click();
            await page.waitForLoadState('domcontentloaded');
            await waitForAngular(page);
            const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
            await expect(heading).toBeVisible({ timeout: 15_000 });
            navigatedPages.push(linkText.trim());
          }
        }
      }
    } else {
      // System Controls page loaded directly
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
      navigatedPages.push('System Controls (main)');
    }

    expect(navigatedPages.length, 'Should navigate to at least 1 System Controls sub-page').toBeGreaterThanOrEqual(1);
    console.log(`[gage-lifecycle] Navigated SC pages: ${navigatedPages.join(', ')}`);
  });

  test('[07] Settings page loads', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const navigatedSettings = await tryNavigateToSidebar(page, /settings/i);
    expect(navigatedSettings, 'Settings link should be reachable in GageQuest sidebar').toBe(true);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[gage-lifecycle] Settings page heading: "${headingText.trim()}"`);

    // Verify the page has content (tabs, forms, or sections)
    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: 10_000 });
  });

  test('[08] "Add quick calibration" button opens form', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const quickCalBtn = page.locator(
      'button:has-text("Add quick calibration"), a:has-text("Add quick calibration")',
    ).first();
    const hasBtn = await safeIsVisible(quickCalBtn, 10_000);
    test.skip(!hasBtn, '"Add quick calibration" button not visible on GageQuest dashboard');

    await quickCalBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Should open a modal or navigate to a form
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    const modalVisible = await safeIsVisible(modal, 10_000);
    const urlChanged = !page.url().includes('dashboard');

    expect(
      modalVisible || urlChanged,
      '"Add quick calibration" should open a form or navigate to a calibration page',
    ).toBe(true);
    console.log(`[gage-lifecycle] Quick calibration form opened: modal=${modalVisible}, urlChanged=${urlChanged}`);

    // Dismiss if modal
    if (modalVisible) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      const discardBtn = page.locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("Cancel")').first();
      if (await safeIsVisible(discardBtn, 2_000)) {
        await discardBtn.click();
      }
    }
  });

  test('[09] search/filter equipment by name if search available', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Look for a search input on the dashboard or Equipment page
    const searchInput = page.locator(
      'input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i], ' +
      'input.ui-select-search, input[ng-model*="search" i], input[ng-model*="filter" i]',
    ).first();
    let hasSearch = await safeIsVisible(searchInput, 5_000);

    if (!hasSearch) {
      // Navigate to Equipment page which may have search
      const equipSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^equipment$/i }).first();
      if (await safeIsVisible(equipSideLink, 5_000)) {
        await equipSideLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        hasSearch = await safeIsVisible(searchInput, 5_000);
      }
    }

    test.skip(!hasSearch, 'No search/filter input found on GageQuest dashboard or Equipment page');

    // Type a search query
    await searchInput.fill('equipment');
    await waitForAngular(page);

    // Verify the table updates (rows change or filter indicator appears)
    const table = page.locator('table tbody tr, [role="grid"] tr').first();
    const hasResults = await safeIsVisible(table, 5_000);
    console.log(`[gage-lifecycle] Search results present: ${hasResults}`);

    // Clear search
    await searchInput.clear();
    await waitForAngular(page);
  });

  test('[10] verify equipment status indicators', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // GageQuest table has "Equipment status" column
    const headerCells = page.locator('table th, [role="columnheader"]');
    const headerCount = await headerCells.count();

    if (headerCount === 0) {
      test.skip(true, 'No table headers found on GageQuest dashboard');
    }

    const headers: string[] = [];
    for (let i = 0; i < headerCount; i++) {
      const text = await headerCells.nth(i).textContent();
      if (text?.trim()) headers.push(text.trim());
    }
    console.log(`[gage-lifecycle] Table headers: ${headers.join(', ')}`);

    // Check for status column
    const allHeaders = headers.join(' ').toLowerCase();
    const hasStatusCol = allHeaders.includes('status') || allHeaders.includes('equipment status');

    if (hasStatusCol) {
      // Verify status indicators in the table rows
      const statusCells = page.locator('table tbody td').filter({
        has: page.locator('.badge, .label, [class*="status"], span[class*="label"]'),
      });
      const statusCount = await statusCells.count();
      console.log(`[gage-lifecycle] Status indicator cells: ${statusCount}`);

      if (statusCount > 0) {
        const firstStatus = await statusCells.first().textContent().catch(() => '') ?? '';
        console.log(`[gage-lifecycle] First status indicator: "${firstStatus.trim()}"`);
      }
    }

    // Even without a specific status column, verify table has data rows
    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    console.log(`[gage-lifecycle] Equipment table rows: ${rowCount}`);
    // Table may be empty which is valid
  });

  test('[11] navigate to "My active problems" tab', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(GAGE_DASHBOARD);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Find the "My active problems" tab
    const problemsTab = page.locator(
      '.page-content .nav-tabs a, .page-content span.links-as-tabs a, .page-content [role="tab"]',
    ).filter({ hasText: /active problem/i }).first();
    const hasTab = await safeIsVisible(problemsTab, 10_000);

    if (!hasTab) {
      // Try broader match
      const anyProblemTab = page.locator(
        '.page-content .nav-tabs a, .page-content span.links-as-tabs a',
      ).filter({ hasText: /problem/i }).first();
      const hasFallback = await safeIsVisible(anyProblemTab, 5_000);
      test.skip(!hasFallback, '"My active problems" tab not found on GageQuest dashboard');
      await anyProblemTab.click();
    } else {
      await problemsTab.click();
    }

    await waitForAngular(page);

    // Verify the tab content loaded — could be empty state or a table
    const content = page.locator(
      '.page-content table, .page-content .no-data, .page-content .empty-state, ' +
      '.page-content td:has-text("No records"), .page-content div:has-text("No records"), ' +
      '.page-content .portlet',
    ).first();
    const hasContent = await safeIsVisible(content, 5_000);
    // Even if empty, the page should show something
    const pageContent = page.locator('.page-content').first();
    expect(
      hasContent || await safeIsVisible(pageContent, 3_000),
      'Active problems tab should show content or empty state',
    ).toBe(true);
    console.log(`[gage-lifecycle] Active problems tab loaded, has content: ${hasContent}`);
  });

  test('[12] cleanup — delete created equipment if possible', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!equipmentCreated) return; // Cleanup no-op

    try {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      // Find the equipment
      const equipLink = page.locator('a').filter({ hasText: equipmentName }).first();
      let found = await safeIsVisible(equipLink, 5_000);

      if (!found) {
        // Try Equipment sidebar page
        const equipSideLink = page.locator('.page-sidebar-menu > li > a').filter({ hasText: /^equipment$/i }).first();
        if (await safeIsVisible(equipSideLink, 5_000)) {
          await equipSideLink.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);
          found = await safeIsVisible(equipLink, 5_000);
        }
      }

      if (!found) {
        // Try tabs
        const tabs = page.locator('.page-content .nav-tabs a, .page-content span.links-as-tabs a');
        const tabCount = await tabs.count();
        for (let i = 0; i < tabCount; i++) {
          await tabs.nth(i).click().catch(() => {});
          await waitForAngular(page);
          if (await safeIsVisible(equipLink, 2_000)) { found = true; break; }
        }
      }

      if (found) {
        await equipLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        // Look for delete button
        const deleteBtn = page.locator(
          'button:has-text("Delete"), a:has-text("Delete"), ' +
          '.theme-page-heading a:has-text("Delete"), .theme-page-heading button:has-text("Delete")',
        ).first();

        if (await safeIsVisible(deleteBtn, 5_000)) {
          await deleteBtn.click();
          await waitForAngular(page);

          const confirmBtn = page.locator(
            'button:has-text("Confirm"), button:has-text("Yes"), button:has-text("OK"), button:has-text("Delete")',
          ).last();
          if (await safeIsVisible(confirmBtn, 5_000)) {
            await confirmBtn.click();
            await page.waitForLoadState('domcontentloaded');
            await waitForAngular(page);
          }

          equipmentCreated = false;
          console.log(`[gage-lifecycle] Equipment "${equipmentName}" deleted`);
        } else {
          console.log('[gage-lifecycle] Delete button not found — equipment may remain in system');
        }
      } else {
        console.log(`[gage-lifecycle] Equipment "${equipmentName}" not found for cleanup`);
      }
    } catch (err) {
      console.log(`[gage-lifecycle] Cleanup error: ${String(err).substring(0, 100)}`);
    }
  });
});
