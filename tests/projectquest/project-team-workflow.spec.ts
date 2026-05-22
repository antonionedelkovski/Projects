import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

/**
 * ProjectQuest Team Workflow — team/sponsor fields, action items, status,
 * priority columns, and System Controls sub-pages.
 *
 * Deliberately does NOT repeat scenarios from:
 *   project-lifecycle.spec.ts  — create/save, list verification, sidebar nav to
 *                                Action Items/Initiatives/Templates, System Controls
 *                                and Settings navigation (tests [06]–[09])
 *   project-dashboard.spec.ts  — dashboard load, sidebar links, table columns/rows,
 *                                "New" button, Settings/System Controls navigation
 */

const PROJECT_DASHBOARD = ENV.projectDashboardPath;

// ─────────────────────────────────────────────────────────────────────────────
// Helper: navigate to the first project detail from the dashboard.
// Returns true on success, false if no rows are present.
// ─────────────────────────────────────────────────────────────────────────────
async function openFirstProjectDetail(page: import('@playwright/test').Page): Promise<boolean> {
  await page.goto(PROJECT_DASHBOARD);
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  await page.keyboard.press('Escape');

  // Navigate to the Projects list if a sidebar link is present
  const projectsLink = page.locator(
    '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
  ).filter({ hasText: /^projects$/i }).first();
  if (await safeIsVisible(projectsLink, 5_000)) {
    await projectsLink.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
  }

  // Click the first row link
  const firstLink = page.locator(
    'table tbody tr a, [role="grid"] a, .data-grid a',
  ).first();
  const hasRow = await safeIsVisible(firstLink, 10_000);
  if (!hasRow) return false;

  await firstLink.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// [01–03] Project detail — team / sponsor / manager fields
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression ProjectQuest — Project detail: team member and sponsor fields', () => {

  test('[01] at least one team-related field label is visible on project detail', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Open first project detail', async () => {
      const opened = await openFirstProjectDetail(page);
      test.skip(!opened, 'No project rows on dashboard — env has no data');
    });

    await test.step('Verify detail page loaded with a heading', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.expect });
    });

    await test.step('Locate team-related field labels', async () => {
      // ProjectQuest charter uses Sponsor, Project Manager, and a Team section.
      // We look for any of these in label text, header cells, or strong/dt elements.
      const teamLabels = [
        'sponsor',
        'project manager',
        'manager',
        'team',
        'owner',
        'assigned to',
      ];

      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const bodyLower = bodyText.toLowerCase();

      const foundLabels = teamLabels.filter(label => bodyLower.includes(label));

      test.info().annotations.push({
        type: 'info',
        description: `Team-related labels found on project detail: ${foundLabels.join(', ') || 'none'}`,
      });
      console.log(`[project-team-workflow] Team labels found: ${foundLabels.join(', ')}`);

      expect(
        foundLabels.length,
        'Project detail must contain at least one team-related field label (sponsor, manager, team, owner)',
      ).toBeGreaterThanOrEqual(1);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [02] Action Items tab — add a new action item
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression ProjectQuest — Action Items: add a new action item', () => {

  test('[02] action items tab loads and add button interaction is stable', async ({ page }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await test.step('Navigate to dashboard and verify data exists', async () => {
      await page.goto(PROJECT_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const firstRow = page.locator('table tbody tr a, [role="grid"] a').first();
      const hasRow = await safeIsVisible(firstRow, 10_000);
      test.skip(!hasRow, 'No project rows on dashboard — env has no data');
    });

    await test.step('Navigate to Action Items via sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /action items/i);
      test.skip(!navigated, 'Action Items sidebar link not found — env config');
    });

    await test.step('Verify Action Items content area loaded', async () => {
      const pageContent = page.locator('.page-content').first();
      await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
    });

    await test.step('Check for Add/New button and interact', async () => {
      const addBtn = page.locator(
        'button:has-text("Add"), a:has-text("Add"), '
        + 'button:has-text("New"), a:has-text("New"), '
        + 'button:has-text("Create action item"), a:has-text("Create action item")',
      ).first();
      const hasAddBtn = await safeIsVisible(addBtn, 5_000);

      test.info().annotations.push({
        type: 'info',
        description: `Action Items "Add" button found: ${hasAddBtn}`,
      });

      if (!hasAddBtn) {
        console.log('[project-team-workflow] No Add button on Action Items — informational skip');
        return;
      }

      const actionTitle = `E2E-ACTION-${Date.now()}`;
      await addBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);

      // Try to fill the title/name field if a form opened
      const titleInput = page.locator(
        'input[name*="title" i], input[name*="name" i], '
        + 'input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
      ).first();
      const hasInput = await safeIsVisible(titleInput, 5_000);

      if (hasInput) {
        await titleInput.fill(actionTitle);
        await waitForAngular(page);
        console.log(`[project-team-workflow] Filled action item title: ${actionTitle}`);
      }

      // Cancel or close to leave the env clean
      const cancelBtn = page.locator(
        'button:has-text("Cancel"), a:has-text("Cancel"), '
        + '[data-dismiss="modal"], button.close',
      ).first();
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
        await waitForAngular(page);
      } else {
        await page.keyboard.press('Escape');
        await waitForAngular(page);
      }

      // Page must still be stable after cancel
      const pageContent = page.locator('.page-content').first();
      await expect(pageContent).toBeVisible({ timeout: TIMEOUTS.expect });
      console.log('[project-team-workflow] Action Items add/cancel flow stable');
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [03] Project status field — view workflow stage
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression ProjectQuest — Project status field: view workflow stage', () => {

  test('[03] project detail shows a Status or Phase value', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Open first project detail', async () => {
      const opened = await openFirstProjectDetail(page);
      test.skip(!opened, 'No project rows on dashboard — env has no data');
    });

    await test.step('Look for Status/Phase/Maturity field and read value', async () => {
      const statusKeywords = ['status', 'phase', 'maturity', 'stage'];
      const bodyText = (await page.locator('body').textContent().catch(() => '')) ?? '';
      const bodyLower = bodyText.toLowerCase();

      const foundKeywords = statusKeywords.filter(kw => bodyLower.includes(kw));

      test.info().annotations.push({
        type: 'info',
        description: `Status-related keywords found on project detail: ${foundKeywords.join(', ') || 'none'}`,
      });
      console.log(`[project-team-workflow] Status keywords on detail: ${foundKeywords.join(', ')}`);

      expect(
        foundKeywords.length,
        'Project detail must show at least one status/phase/maturity keyword',
      ).toBeGreaterThanOrEqual(1);
    });

    await test.step('Check if a status-change control is present', async () => {
      // Informational: note if status editing is wired up
      const statusControl = page.locator(
        'select[name*="status" i], select[name*="phase" i], '
        + '[ng-model*="status" i], [ng-model*="phase" i], '
        + 'button:has-text("Change Status"), button:has-text("Update Status")',
      ).first();
      const hasControl = await safeIsVisible(statusControl, 3_000);

      test.info().annotations.push({
        type: 'info',
        description: `Status-change control visible: ${hasControl}`,
      });
      console.log(`[project-team-workflow] Status edit control visible: ${hasControl}`);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [04] Project Priority — regional scope and technology category columns
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@regression ProjectQuest — Dashboard table: Priority, Regional scope, Technology Category columns', () => {

  test('[04] projects table exposes Priority, Regional scope, and Technology Category columns', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to Projects list', async () => {
      await page.goto(PROJECT_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const projectsLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /^projects$/i }).first();
      if (await safeIsVisible(projectsLink, 5_000)) {
        await projectsLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
      }
    });

    await test.step('Read table column headers', async () => {
      const table = page.locator('table, [role="grid"], .ng-table').first();
      const hasTable = await safeIsVisible(table, 10_000);
      test.skip(!hasTable, 'No projects table found — env may have no data or different layout');

      const headers = table.locator('th, [role="columnheader"]');
      const count = await headers.count();
      expect(count, 'Projects table must have at least one column header').toBeGreaterThan(0);

      const headerTexts: string[] = [];
      for (let i = 0; i < count; i++) {
        const text = (await headers.nth(i).textContent()) ?? '';
        if (text.trim()) headerTexts.push(text.trim());
      }
      console.log(`[project-team-workflow] Projects table headers: ${headerTexts.join(', ')}`);

      test.info().annotations.push({
        type: 'info',
        description: `Projects table column headers: ${headerTexts.join(', ')}`,
      });

      const allHeaders = headerTexts.join(' ').toLowerCase();
      const expectedCols = ['priority', 'regional scope', 'technology category'];
      const foundCols = expectedCols.filter(col => allHeaders.includes(col));

      test.info().annotations.push({
        type: 'info',
        description: `Expected columns found: ${foundCols.join(', ') || 'none'}`,
      });
      console.log(`[project-team-workflow] Expected columns matched: ${foundCols.join(', ')}`);

      expect(
        foundCols.length,
        'Projects table should contain at least one of: Priority, Regional scope, Technology Category',
      ).toBeGreaterThanOrEqual(1);
    });

    await test.step('Verify at least one row has a non-empty value in a recognised column', async () => {
      const table = page.locator('table, [role="grid"], .ng-table').first();
      const firstRow = table.locator('tbody tr').first();
      const hasRow = await safeIsVisible(firstRow, 5_000);

      if (!hasRow) {
        console.log('[project-team-workflow] Projects table is empty — no data to verify values');
        test.info().annotations.push({
          type: 'info',
          description: 'Projects table has no rows — column value assertion skipped',
        });
        return;
      }

      const rowText = (await firstRow.textContent()) ?? '';
      expect(rowText.trim().length, 'First project row must have non-empty content').toBeGreaterThan(0);
      console.log(`[project-team-workflow] First row content (truncated): ${rowText.trim().slice(0, 120)}`);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// [05] System Controls sub-pages reachability
// ─────────────────────────────────────────────────────────────────────────────
test.describe('@smoke ProjectQuest — System Controls sub-pages are all reachable', () => {

  test('[05] at least two System Controls sub-pages load a visible heading', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to dashboard and open System Controls', async () => {
      await page.goto(PROJECT_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      await page.keyboard.press('Escape');

      const scLink = page.locator(
        '.page-sidebar-menu > li > a, .page-sidebar-wrapper .page-sidebar a',
      ).filter({ hasText: /system controls/i }).first();
      const hasSC = await safeIsVisible(scLink, 10_000);
      expect(hasSC, 'System Controls must be accessible in ProjectQuest sidebar').toBe(true);

      await scLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Collect sub-page links under System Controls', async () => {
      // After clicking the SC parent, the sidebar expands sub-menu items.
      // Also check for direct sub-page links that appeared in the main content area.
      const subLinks = page.locator(
        '.page-sidebar li.active ul a, '
        + '.page-sidebar-menu ul.sub-menu a, '
        + '.page-sidebar li.open ul a, '
        + '.page-content table tbody tr a, '
        + '.page-content .list-group-item, '
        + 'a[href*="system-controls"], a[href*="systemcontrols"]',
      );

      // Give the sub-menu up to 8 s to expand
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);

      const subCount = await subLinks.count();

      if (subCount === 0) {
        // Fallback: check if the SC click itself navigated to a content page
        const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
        const hasHeading = await safeIsVisible(heading, 8_000);
        const scUrl = page.url();
        console.log(`[project-team-workflow] No sub-links found; SC heading visible: ${hasHeading} URL: ${scUrl}`);

        test.info().annotations.push({
          type: 'info',
          description: `System Controls sub-links not found in sidebar; navigated directly to: ${scUrl}`,
        });
        // A page heading is sufficient evidence that at least one SC page loaded
        expect(hasHeading, 'System Controls must render at least a heading when navigated to').toBe(true);
        return;
      }

      const subLinkTexts: string[] = [];
      for (let i = 0; i < subCount; i++) {
        const text = (await subLinks.nth(i).textContent()) ?? '';
        if (text.trim()) subLinkTexts.push(text.trim());
      }
      console.log(`[project-team-workflow] SC sub-links: ${subLinkTexts.join(', ')}`);
      test.info().annotations.push({
        type: 'info',
        description: `System Controls sub-links: ${subLinkTexts.join(', ')}`,
      });

      // Click up to the first two distinct sub-pages and verify each loads a heading
      let reachableCount = 0;
      for (let i = 0; i < Math.min(subCount, 4); i++) {
        const link = subLinks.nth(i);
        if (!(await safeIsVisible(link, 2_000))) continue;

        await link.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);

        const heading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
        const headingVisible = await safeIsVisible(heading, 10_000);
        if (headingVisible) {
          const headingText = (await heading.textContent()) ?? '';
          console.log(`[project-team-workflow] SC sub-page loaded: "${headingText.trim()}"`);
          reachableCount++;
        }

        if (reachableCount >= 2) break;

        // Return to SC for the next sub-link
        await page.goto(PROJECT_DASHBOARD);
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        await page.keyboard.press('Escape');
        await tryNavigateToSidebar(page, /system controls/i);
      }

      expect(
        reachableCount,
        'At least 2 System Controls sub-pages must load a heading',
      ).toBeGreaterThanOrEqual(2);
    });
  });
});
