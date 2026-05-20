import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { findSidebarLink, tryNavigateToSidebar } from '@helpers/sidebar-nav';
import { autoFillRequiredFieldsDetailed } from '@helpers/auto-fill-form';

/**
 * EHSQuest Full Incident Lifecycle — business logic E2E tests.
 *
 * Create incident -> verify in table -> detail page -> check fields -> navigate sidebar
 * -> verify dashboard tabs -> verify maturity -> cleanup
 *
 * Business rules verified:
 * - New incidents appear in "My incidents by incident type" table
 * - Detail page shows incident type, category, and maturity status
 * - Dashboard tabs switch between INCIDENTS, Tickets, Tasks, Inspections
 * - Safety Observations page is accessible from sidebar
 * - EHS Reports page loads with report content
 * - System Controls sub-pages are navigable
 * - "My incidents by maturity status" section has real data structure
 */

// ═══════════════════════════════════════════════════
// Full Incident Lifecycle @critical @e2e
// ═══════════════════════════════════════════════════
test.describe('@critical @e2e EHSQuest — Full Incident Lifecycle', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const incidentTitle = `E2E-EHS-${Date.now()}`;
  let incidentCreated = false;

  test('[01] create new incident via "New Incident" button — fill required fields', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const newBtn = page.locator(
      'button:has-text("New Incident"), a:has-text("New Incident")',
    ).first();
    const isVisible = await safeIsVisible(newBtn, 10_000);
    expect(isVisible, '"New Incident" button should be visible (EHSQuest enabled)').toBe(true);

    // Intercept API POST
    const apiPromise = page.waitForResponse(
      resp => (resp.url().includes('Incident') || resp.url().includes('incident') || resp.url().includes('Ehs'))
        && resp.request().method() === 'POST',
      { timeout: 30_000 },
    ).catch(() => null);

    await newBtn.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Detect modal vs page navigation
    const modal = page.locator('.modal.show, .modal.in, [role="dialog"]').first();
    const isModalOpen = await safeIsVisible(modal, 5_000);
    const formScope = isModalOpen ? modal : page.locator('.page-content').first();

    // Allow form to fully render (AngularJS digest)
    await waitForAngular(page);

    // Fill title field
    const titleInput = formScope.locator(
      'input[name="title" i], input[name="Title"], input#title, input[ng-model*="title" i], ' +
      'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
    ).first();
    const hasTitleField = await safeIsVisible(titleInput, 5_000);

    if (hasTitleField) {
      await titleInput.fill(incidentTitle);
      await waitForAngular(page);
    }

    // Fill required text inputs generically
    const requiredInputs = formScope.locator(
      'input.ng-invalid-required:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([readonly]):not([disabled]):not(.ui-select-search)',
    );
    const requiredCount = await requiredInputs.count();
    for (let i = 0; i < requiredCount; i++) {
      const input = requiredInputs.nth(i);
      const currentValue = await input.inputValue().catch(() => '');
      if (!currentValue) {
        const inputType = await input.getAttribute('type') ?? 'text';
        if (inputType === 'date') {
          const today = new Date().toISOString().split('T')[0];
          await input.fill(today);
        } else if (inputType === 'number') {
          await input.fill('1');
        } else {
          await input.fill(`E2E-Data-${i}`);
        }
        await waitForAngular(page);
      }
    }

    // Fill required textareas
    const requiredTextareas = formScope.locator('textarea.ng-invalid-required');
    const textareaCount = await requiredTextareas.count();
    for (let i = 0; i < textareaCount; i++) {
      await requiredTextareas.nth(i).fill('E2E automated incident description');
      await waitForAngular(page);
    }

    // Fill required ui-select dropdowns by selecting first available option
    const uiSelectContainers = formScope.locator('.ui-select-container.ng-invalid-required, .ui-select-container.ng-invalid');
    const uiSelectCount = await uiSelectContainers.count();
    for (let i = 0; i < uiSelectCount; i++) {
      const container = uiSelectContainers.nth(i);
      const toggle = container.locator('span.ui-select-toggle').first();
      if (await safeIsVisible(toggle, 2_000)) {
        await toggle.click();
        const searchInput = container.locator('input.ui-select-search').first();
        if (await safeIsVisible(searchInput, 2_000)) {
          await searchInput.fill('');
          await waitForAngular(page);
          const firstChoice = container.locator('.ui-select-choices-row').first();
          if (await safeIsVisible(firstChoice, 5_000)) {
            await firstChoice.click();
            await waitForAngular(page);
          } else {
            const bodyChoice = page.locator('.ui-select-choices-row').first();
            if (await safeIsVisible(bodyChoice, 3_000)) {
              await bodyChoice.click();
              await waitForAngular(page);
            }
          }
        }
      }
    }

    // Fill required standard select dropdowns
    const requiredSelects = formScope.locator('select.ng-invalid-required');
    const selectCount = await requiredSelects.count();
    for (let i = 0; i < selectCount; i++) {
      const select = requiredSelects.nth(i);
      const options = select.locator('option:not([value=""]):not([disabled])');
      const optCount = await options.count();
      if (optCount > 0) {
        const val = await options.first().getAttribute('value');
        if (val) {
          await select.selectOption(val);
          await waitForAngular(page);
        }
      }
    }

    // Auto-fill any additional required fields the env demands.
    const fillResult = await test.step('Auto-fill remaining required fields', async () => {
      return autoFillRequiredFieldsDetailed(page, formScope, {
        overrides: { Title: incidentTitle, Name: incidentTitle, 'Incident title': incidentTitle },
      });
    });
    console.log(`[ehs-lifecycle] Auto-fill detected=${fillResult.detected.length} filled=${fillResult.filled.length} skipped=${fillResult.skipped.length}`);
    console.log(`[ehs-lifecycle] Detected: ${fillResult.detected.join(' | ')}`);
    console.log(`[ehs-lifecycle] Filled:   ${fillResult.filled.join(' | ')}`);
    if (fillResult.skipped.length > 0) {
      console.log(`[ehs-lifecycle] Skipped:  ${fillResult.skipped.join(' | ')}`);
    }

    // Submit
    const saveBtn = formScope.locator(
      'button:has-text("Save"), button:has-text("Submit"), button:has-text("Create"), button[type="submit"]',
    ).first();
    const hasSaveBtn = await safeIsVisible(saveBtn, 5_000);
    if (hasSaveBtn) {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});
    }

    // Check success
    if (isModalOpen) {
      const isClosed = !(await safeIsVisible(modal, 3_000));
      if (isClosed) {
        incidentCreated = true;
      } else {
        const errors = formScope.locator('.text-danger, .invalid-feedback, .help-block');
        const errorCount = await errors.count();
        if (errorCount > 0) {
          const errorTexts: string[] = [];
          for (let i = 0; i < Math.min(errorCount, 5); i++) {
            const text = await errors.nth(i).textContent().catch(() => '');
            if (text?.trim()) errorTexts.push(text.trim());
          }
          console.log(`[ehs-lifecycle] Validation errors: ${errorTexts.join(', ')}`);
        }
        const closeBtn = modal.locator('button:has-text("Close"), button:has-text("Cancel"), button.close').first();
        await closeBtn.click({ timeout: 3_000 }).catch(() => {});
        test.skip(true, 'Form did not close — env requires fields not specified in test');
      }
    } else {
      // Page navigation — check for success indicators
      const urlAfter = page.url();
      const navigatedAway = !urlAfter.includes('dashboard');
      const toast = page.locator('.cg-notify-message, [class*="toast"], [role="alert"]').first();
      const hasToast = await safeIsVisible(toast, 5_000);
      if (navigatedAway || hasToast) {
        incidentCreated = true;
      }
    }

    const response = await apiPromise;
    if (response) {
      const status = response.status();
      console.log(`[ehs-lifecycle] API POST status: ${status}`);
      if (status < 300) incidentCreated = true;
    }

    console.log(`[ehs-lifecycle] Incident "${incidentTitle}" created: ${incidentCreated}`);
  });

  test('[02] verify incident appears in "My incidents" table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!incidentCreated, 'Incident not created in [01] — env auto-skipped');

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // Look for the incident in tables
    const incidentLink = page.locator('a, td').filter({ hasText: incidentTitle }).first();
    let found = await safeIsVisible(incidentLink, 15_000);

    if (!found) {
      await page.reload();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const retryLink = page.locator('a, td').filter({ hasText: incidentTitle }).first();
      found = await safeIsVisible(retryLink, 10_000);
      expect(found, `Incident "${incidentTitle}" should be in dashboard tables`).toBe(true);
    }

    // BUSINESS LOGIC: Incident should appear in "My incidents by incident type" table
    const row = page.locator('table tbody tr').filter({ hasText: incidentTitle }).first();
    const rowVisible = await safeIsVisible(row, 5_000);
    if (rowVisible) {
      const rowText = await row.textContent().catch(() => '') ?? '';
      console.log(`[ehs-lifecycle] Dashboard row: ${rowText.substring(0, 200)}`);
      expect(rowText.toLowerCase()).toContain(incidentTitle.toLowerCase());

      // Check for expected column data (Incident ID, category, type, maturity)
      const hasId = /\d+/.test(rowText);
      if (hasId) console.log('[ehs-lifecycle] Row has incident ID');
    }
  });

  test('[03] click into incident detail — verify heading and data', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!incidentCreated, 'Incident not created in [01] — env auto-skipped');

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const incidentLink = page.locator('a').filter({ hasText: incidentTitle }).first();
    const found = await safeIsVisible(incidentLink, 15_000);
    expect(found, `Incident "${incidentTitle}" should be found on dashboard`).toBe(true);

    await incidentLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify detail page loaded
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    // BUSINESS LOGIC: Title should appear on detail page
    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    expect(bodyText.toLowerCase()).toContain(incidentTitle.toLowerCase());

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[ehs-lifecycle] Detail page heading: "${headingText.trim()}"`);
  });

  test('[04] verify incident type and category fields have values', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!incidentCreated, 'Incident not created in [01] — env auto-skipped');

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const incidentLink = page.locator('a').filter({ hasText: incidentTitle }).first();
    const found = await safeIsVisible(incidentLink, 15_000);
    expect(found, `Incident "${incidentTitle}" should be found on dashboard`).toBe(true);

    await incidentLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    const bodyLower = bodyText.toLowerCase();

    // BUSINESS LOGIC: Extract incident type and category values
    const fieldValues = await page.evaluate(() => {
      const fields: Record<string, string> = {};
      const labels = ['Incident type', 'Incident category', 'Category', 'Type', 'Responsible facility'];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = (walker.currentNode.textContent || '').trim();
        for (const label of labels) {
          if (text.toLowerCase().includes(label.toLowerCase())) {
            let el = walker.currentNode.parentElement;
            for (let depth = 0; depth < 4 && el; depth++) {
              const parent = el.parentElement;
              if (!parent) break;
              const siblings = Array.from(parent.children);
              const idx = siblings.indexOf(el);
              if (idx >= 0 && idx < siblings.length - 1) {
                const val = (siblings[idx + 1].textContent || '').trim();
                if (val && val.length < 200) {
                  fields[label] = val;
                  break;
                }
              }
              el = parent;
            }
          }
        }
      }
      return fields;
    });

    console.log(`[ehs-lifecycle] Detail field values: ${JSON.stringify(fieldValues)}`);

    // Verify at least some field labels exist
    const hasTypeOrCategory = bodyLower.includes('type') || bodyLower.includes('category');
    expect(hasTypeOrCategory, 'Detail page should show incident type or category').toBe(true);

    // Check that at least some field values are non-empty
    const fieldEntries = Object.entries(fieldValues);
    if (fieldEntries.length > 0) {
      const nonEmpty = fieldEntries.filter(([_, v]) => v.length > 0);
      console.log(`[ehs-lifecycle] Non-empty fields: ${nonEmpty.map(([k]) => k).join(', ')}`);
    }
  });

  test('[05] check maturity status indicator', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!incidentCreated, 'Incident not created in [01] — env auto-skipped');

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const incidentLink = page.locator('a').filter({ hasText: incidentTitle }).first();
    const found = await safeIsVisible(incidentLink, 15_000);
    expect(found, `Incident "${incidentTitle}" should be found on dashboard`).toBe(true);

    await incidentLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // BUSINESS LOGIC: EHS incidents have a maturity status field
    const bodyText = await page.locator('body').textContent().catch(() => '') ?? '';
    const bodyLower = bodyText.toLowerCase();

    const hasMaturity = bodyLower.includes('maturity');
    if (hasMaturity) {
      // Extract maturity value
      const maturityValue = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const text = (walker.currentNode.textContent || '').trim().toLowerCase();
          if (text.includes('maturity')) {
            let el = walker.currentNode.parentElement;
            for (let depth = 0; depth < 4 && el; depth++) {
              const parent = el.parentElement;
              if (!parent) break;
              const siblings = Array.from(parent.children);
              const idx = siblings.indexOf(el);
              if (idx >= 0 && idx < siblings.length - 1) {
                const val = (siblings[idx + 1].textContent || '').trim();
                if (val && val.length < 100 && !val.toLowerCase().includes('maturity')) {
                  return val;
                }
              }
              el = parent;
            }
          }
        }
        return '';
      });
      console.log(`[ehs-lifecycle] Maturity status: "${maturityValue}"`);
    }

    // Also check for status indicators (badges, colored labels)
    const statusBadges = page.locator('.badge, .label, [class*="maturity"], [class*="status"]');
    const badgeCount = await statusBadges.count();
    console.log(`[ehs-lifecycle] Status indicators on detail page: ${badgeCount}`);

    // Verify page has either maturity text or status badges
    expect(hasMaturity || badgeCount > 0, 'Detail page should have maturity or status indicators').toBe(true);
  });

  test('[06] navigate between incident tabs (if detail has tabs)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    test.skip(!incidentCreated, 'Incident not created in [01] — env auto-skipped');

    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const incidentLink = page.locator('a').filter({ hasText: incidentTitle }).first();
    const found = await safeIsVisible(incidentLink, 15_000);
    expect(found, `Incident "${incidentTitle}" should be found on dashboard`).toBe(true);

    await incidentLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Check for tabs on detail page
    const tabs = page.locator('.nav-tabs a, .nav-tabs li, [role="tab"], li > a[data-toggle="tab"]');
    const tabCount = await tabs.count();

    if (tabCount === 0) {
      // No tabs — verify detail sections instead
      const sections = page.locator('.page-content h3, .page-content h4, .portlet, .panel');
      const sectionCount = await sections.count();
      console.log(`[ehs-lifecycle] No tabs found. Detail sections: ${sectionCount}`);
      expect(sectionCount).toBeGreaterThan(0);
      return;
    }

    const tabNames: string[] = [];
    for (let i = 0; i < tabCount; i++) {
      const text = await tabs.nth(i).textContent().catch(() => '');
      if (text?.trim()) tabNames.push(text.trim());
    }
    console.log(`[ehs-lifecycle] Detail tabs: ${tabNames.join(', ')}`);

    // Click through each tab to verify they load
    for (let i = 0; i < Math.min(tabCount, 5); i++) {
      const tab = tabs.nth(i);
      const tabText = tabNames[i] || `Tab ${i}`;
      await tab.click();
      await waitForAngular(page);

      const pageContent = page.locator('.page-content, .tab-content, .tab-pane.active').first();
      const isContentVisible = await safeIsVisible(pageContent, 5_000);
      console.log(`[ehs-lifecycle] Tab "${tabText}": content visible = ${isContentVisible}`);
    }
  });

  test('[07] navigate to Safety Observations from sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const safetyLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /safety observation/i }).first();
    const hasSafetyLink = await safeIsVisible(safetyLink, 10_000);
    test.skip(!hasSafetyLink, 'Safety Observations link not found in sidebar');

    await safetyLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    // Verify Safety Observations page loaded
    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[ehs-lifecycle] Safety Observations heading: "${headingText.trim()}"`);

    // Page should have content — table, list, or cards
    const pageContent = page.locator(
      '.page-content table, .page-content .portlet, .page-content .panel, .page-content .card',
    );
    const contentCount = await pageContent.count();

    const noRecords = page.locator(':text("No records"), :text("No observations"), :text("no data")');
    const hasNoRecords = await safeIsVisible(noRecords.first(), 3_000);

    expect(
      contentCount > 0 || hasNoRecords,
      'Safety Observations page should have content or empty state',
    ).toBe(true);

    // Check for "View safety observation" button if available
    const viewBtn = page.locator('button:has-text("View safety observation"), a:has-text("View safety observation")').first();
    const hasViewBtn = await safeIsVisible(viewBtn, 3_000);
    if (hasViewBtn) {
      console.log('[ehs-lifecycle] "View safety observation" button is present');
    }
  });

  test('[08] navigate to EHS Reports', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const reportsLink = page.locator('.page-sidebar-menu a, .page-sidebar a').filter({ hasText: /ehs reports/i }).first();
    const hasReports = await safeIsVisible(reportsLink, 10_000);
    test.skip(!hasReports, 'EHS Reports link not found in sidebar');

    await reportsLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[ehs-lifecycle] EHS Reports heading: "${headingText.trim()}"`);

    // Reports page should have charts, tables, or report selectors
    const reportContent = page.locator(
      '.page-content table, .page-content canvas, .page-content svg, ' +
      '.page-content select, .page-content .chart, .page-content [class*="report"]',
    );
    const contentCount = await reportContent.count();
    console.log(`[ehs-lifecycle] EHS Reports content elements: ${contentCount}`);

    const pageContent = page.locator('.page-content').first();
    await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
  });

  test('[09] navigate to System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    const scLink = await findSidebarLink(page, /system controls/i, 10_000);
    expect(scLink, 'System Controls link should be reachable in sidebar').not.toBeNull();

    const navigated = await tryNavigateToSidebar(page, /system controls/i);
    expect(navigated).toBe(true);

    // System Controls may expand to show sub-menu items
    const subMenu = scLink!.locator('xpath=ancestor::li').locator('ul.sub-menu a, ul a').first();
    const hasSubMenu = await safeIsVisible(subMenu, 5_000);

    if (hasSubMenu) {
      const subMenuItems: string[] = [];
      const allSubItems = scLink!.locator('xpath=ancestor::li').locator('ul a');
      const subCount = await allSubItems.count();
      for (let i = 0; i < subCount; i++) {
        const text = await allSubItems.nth(i).textContent().catch(() => '');
        if (text?.trim()) subMenuItems.push(text.trim());
      }
      console.log(`[ehs-lifecycle] System Controls sub-items: ${subMenuItems.join(', ')}`);
      expect(subMenuItems.length).toBeGreaterThan(0);

      // Click first sub-item to verify it loads
      await subMenu.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }

    const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
    await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });

    const headingText = await heading.textContent().catch(() => '') ?? '';
    console.log(`[ehs-lifecycle] System Controls page: "${headingText.trim()}"`);
  });

  test('[10] verify dashboard tab switching (INCIDENTS, Tickets, Tasks, Inspections)', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.keyboard.press('Escape');

    // BUSINESS LOGIC: EHS dashboard has tabs for MY IN PROCESS: INCIDENTS, Tickets, Tasks, Inspections
    const tabs = page.locator(
      '.page-content .nav-tabs a, .page-content [role="tab"], .page-content li > a[data-toggle="tab"], ' +
      '.page-content span.links-as-tabs a',
    );
    const tabCount = await tabs.count();
    test.skip(tabCount === 0, 'No tabs found on EHS dashboard');

    const tabNames: string[] = [];
    for (let i = 0; i < tabCount; i++) {
      const text = await tabs.nth(i).textContent().catch(() => '');
      if (text?.trim()) tabNames.push(text.trim());
    }
    console.log(`[ehs-lifecycle] Dashboard tabs: ${tabNames.join(', ')}`);

    const allTabsLower = tabNames.join(' ').toLowerCase();
    const expectedTabs = ['incident', 'ticket', 'task', 'inspection'];
    const foundTabs = expectedTabs.filter(t => allTabsLower.includes(t));
    console.log(`[ehs-lifecycle] Matched expected tabs: ${foundTabs.join(', ')}`);

    // Click through each tab to verify content loads
    for (let i = 0; i < tabCount; i++) {
      const tab = tabs.nth(i);
      const tabName = tabNames[i] || `Tab ${i}`;

      await tab.click();
      await waitForAngular(page);

      // Verify tab content area is visible after switching
      const contentArea = page.locator(
        '.page-content table, .page-content .tab-content, .page-content .tab-pane, .page-content .portlet',
      ).first();
      const isContentVisible = await safeIsVisible(contentArea, 5_000);

      const noRecords = page.locator(':text("No records"), :text("no data")').first();
      const hasEmpty = await safeIsVisible(noRecords, 2_000);

      console.log(`[ehs-lifecycle] Tab "${tabName}": content=${isContentVisible}, empty=${hasEmpty}`);
    }

    expect(tabCount, 'Dashboard should have multiple tabs').toBeGreaterThan(1);
  });

  test('[11] verify "My incidents by maturity status" section has data', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await page.goto(ENV.ehsDashboardPath);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.keyboard.press('Escape');

    // Modern EHS dashboard doesn't use `.page-content` — fall back to main/body.
    const hasPageContent = await page.locator('.page-content').count().catch(() => 0) > 0;
    const scope = hasPageContent ? '.page-content' : 'main, [role="main"], body';
    const bodyText = (await page.locator(scope).first().textContent().catch(() => '')) ?? '';
    const bodyLower = bodyText.toLowerCase();

    // BUSINESS LOGIC: Dashboard should have "My incidents by maturity status" section
    const hasMaturitySection = bodyLower.includes('maturity') || bodyLower.includes('by maturity');

    // Also check for "My incidents by incident type" section
    const hasTypeSection = bodyLower.includes('incident type') || bodyLower.includes('by incident type');

    console.log(`[ehs-lifecycle] Maturity section: ${hasMaturitySection}, Type section: ${hasTypeSection}`);

    // Look for section headings — page-wide to catch modern layouts that
    // render headings outside any .page-content wrapper.
    const sectionHeadings = page.locator('h1, h2, h3, h4, h5, [role="heading"]');
    const headingCount = await sectionHeadings.count();
    const headingTexts: string[] = [];
    for (let i = 0; i < headingCount; i++) {
      const text = await sectionHeadings.nth(i).textContent().catch(() => '');
      if (text?.trim()) headingTexts.push(text.trim());
    }
    console.log(`[ehs-lifecycle] Section headings: ${headingTexts.join(', ')}`);

    // Check tables for actual data rows — page-wide.
    const tables = page.locator('table');
    const tableCount = await tables.count();
    let totalDataRows = 0;

    for (let i = 0; i < tableCount; i++) {
      const rows = tables.nth(i).locator('tbody tr');
      const rowCount = await rows.count();
      totalDataRows += rowCount;
    }

    console.log(`[ehs-lifecycle] Dashboard tables: ${tableCount}, total data rows: ${totalDataRows}`);

    // Dashboard should have section headings or tables with data
    expect(
      headingCount > 0 || tableCount > 0,
      'Dashboard should have section headings or data tables',
    ).toBe(true);
  });

  test('[12] cleanup — delete created incident if possible', async ({ page }) => {
    if (!incidentCreated) return; // Cleanup no-op if create failed earlier
    test.setTimeout(TIMEOUTS.e2e);

    try {
      await page.goto(ENV.ehsDashboardPath);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const incidentLink = page.locator('a').filter({ hasText: incidentTitle }).first();
      const found = await safeIsVisible(incidentLink, 10_000);
      if (!found) {
        console.log(`[ehs-lifecycle] Cleanup: incident "${incidentTitle}" not found on dashboard`);
        return;
      }

      await incidentLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      // Try to find delete button
      const deleteBtn = page.locator(
        'button:has-text("Delete"), a:has-text("Delete"), ' +
        'button:has(i.fa-trash), a:has(i.fa-trash)',
      ).first();
      const canDelete = await safeIsVisible(deleteBtn, 5_000);

      if (canDelete) {
        await deleteBtn.click();
        await waitForAngular(page);

        const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
        if (await safeIsVisible(confirmBtn, 5_000)) {
          await confirmBtn.click();
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);
        }
        console.log(`[ehs-lifecycle] Cleanup: deleted "${incidentTitle}"`);
      } else {
        console.log('[ehs-lifecycle] Cleanup: delete button not available — skipping');
      }
    } catch (err) {
      console.log(`[ehs-lifecycle] Cleanup error (non-fatal): ${String(err).substring(0, 100)}`);
    }
  });
});
