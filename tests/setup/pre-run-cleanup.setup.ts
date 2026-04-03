import { test as setup } from '@playwright/test';
import { ENV } from '@config/env';
import { SEL } from '@helpers/selectors';
import { waitForAngular, safeIsVisible, confirmDialog, dismissWhatsNewModal, waitForNetworkIdle, waitForPQReady } from '@helpers/waits';
import { SidebarComponent } from '@pages/components/sidebar.component';
import { DataTableComponent } from '@pages/components/data-table.component';

/**
 * Pre-run cleanup — runs ONCE after auth-setup, before any data-seed or test project.
 *
 * Cleans leftover E2E-* entities from previous interrupted runs (Ctrl+C / crash)
 * where globalTeardown / ss-cleanup didn't fire.
 *
 * Each section is wrapped in try/catch so one failure doesn't block others.
 * Uses browser-based approach (navigate to pages, find E2E-* rows, delete them).
 */
setup('clean leftover E2E entities from previous runs', async ({ page }) => {
  setup.setTimeout(120_000);
  const startTime = Date.now();
  const TIME_BUDGET_MS = 100_000; // bail 20s before 120s timeout

  function hasTimeBudget(): boolean {
    return !page.isClosed() && (Date.now() - startTime) < TIME_BUDGET_MS;
  }

  console.log('[pre-cleanup] Starting pre-run cleanup for leftover E2E-* entities...');

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. DQ Dashboard — delete leftover E2E-* draft documents
  // ═══════════════════════════════════════════════════════════════════════════
  if (hasTimeBudget()) {
    try {
      console.log('[pre-cleanup] === DQ Dashboard: checking for leftover E2E-* drafts ===');
      await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);

      // Scan the "My Draft Documents" table for E2E-* rows
      const draftSection = page.locator('div.page-content').getByText('My Draft Documents', { exact: false }).first()
        .locator('xpath=ancestor::div[.//table[contains(@class, "ng-table")]][1]')
        .locator(SEL.documentTable)
        .first();

      const draftTable = new DataTableComponent(page, draftSection);
      const hasDraftData = await draftTable.hasData().catch(() => false);

      if (hasDraftData) {
        const rows = draftSection.locator('tbody tr');
        const rowCount = await rows.count();
        let e2eCount = 0;

        for (let i = 0; i < rowCount; i++) {
          const text = await rows.nth(i).textContent().catch(() => '');
          if (text && /E2E-/i.test(text)) e2eCount++;
        }

        console.log(`[pre-cleanup] Found ${e2eCount} E2E-* draft documents`);

        if (e2eCount > 0) {
          // Delete E2E drafts by clicking row -> navigating to detail -> archive/delete
          // This is complex and may not always work. For now, just log the count.
          // The ss-cleanup teardown and global-teardown handle full cleanup after tests.
          // Here we do a lightweight sweep: click Delete action links if available.
          let deleted = 0;
          for (let attempt = 0; attempt < Math.min(e2eCount, 10) && hasTimeBudget(); attempt++) {
            const e2eRows = draftSection.locator('tbody tr').filter({ hasText: /E2E-/ });
            const count = await e2eRows.count();
            if (count === 0) break;

            const firstRow = e2eRows.first();
            const rowText = await firstRow.textContent().catch(() => '');
            const entityName = rowText?.match(/E2E-\S+/)?.[0] ?? 'unknown';

            // Try to find delete/archive action in the row
            const deleteAction = firstRow.locator('a:has-text("Delete"), a:has-text("Archive"), button:has-text("Delete")').first();
            if (await safeIsVisible(deleteAction, 2_000)) {
              console.log(`[pre-cleanup] Deleting DQ draft "${entityName}"...`);
              await deleteAction.click();
              const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
              if (await safeIsVisible(confirmBtn, 3_000)) {
                await confirmBtn.click();
              }
              await waitForAngular(page);
              deleted++;
            } else {
              // DQ dashboard rows typically don't have inline delete — break
              console.log('[pre-cleanup] No inline delete action on DQ draft rows — skipping DQ cleanup');
              break;
            }
          }
          if (deleted > 0) {
            console.log(`[pre-cleanup] Deleted ${deleted} DQ draft documents`);
          }
        }
      } else {
        console.log('[pre-cleanup] No draft documents found — DQ dashboard clean');
      }
    } catch (err) {
      console.warn(`[pre-cleanup] DQ Dashboard cleanup failed (non-fatal): ${(err as Error).message}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. PQ — delete leftover E2E-* Jobs, Courses, People
  // ═══════════════════════════════════════════════════════════════════════════
  const pqPages = [
    { name: 'Jobs', parent: 'Jobs', child: 'All Jobs' },
    { name: 'Courses', parent: null, child: 'Courses' },
    { name: 'People', parent: 'Personnel Profiles', child: 'All Personnel Profiles' },
  ];

  for (const pqPage of pqPages) {
    if (!hasTimeBudget()) break;
    try {
      console.log(`[pre-cleanup] === PQ ${pqPage.name}: checking for leftover E2E-* entities ===`);

      // Navigate to PQ dashboard first, then use sidebar
      await page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForNetworkIdle(page, 5_000);
      await dismissWhatsNewModal(page);

      const sidebar = new SidebarComponent(page);
      if (pqPage.parent) {
        await sidebar.navigateToSubMenu(pqPage.parent, pqPage.child);
      } else {
        await sidebar.navigateTo(pqPage.child);
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForPQReady(page);

      const table = page.locator(SEL.pqDataTable).first();
      const dataTable = new DataTableComponent(page, table);
      const hasData = await dataTable.hasData().catch(() => false);

      if (!hasData) {
        console.log(`[pre-cleanup] PQ ${pqPage.name}: no data — clean`);
        continue;
      }

      // Count E2E-* rows
      const e2eRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
      const e2eCount = await e2eRows.count();
      console.log(`[pre-cleanup] PQ ${pqPage.name}: found ${e2eCount} E2E-* rows`);

      if (e2eCount === 0) continue;

      // Delete E2E rows — PQ tables may have inline Delete action
      let deleted = 0;
      for (let attempt = 0; attempt < Math.min(e2eCount, 15) && hasTimeBudget(); attempt++) {
        const currentRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
        const count = await currentRows.count();
        if (count === 0) break;

        const row = currentRows.first();
        const rowText = await row.textContent().catch(() => '');
        const entityName = rowText?.match(/E2E-\S+/)?.[0] ?? 'unknown';

        const deleteLink = row.locator('a:has-text("Delete"), button:has-text("Delete")').first();
        if (await safeIsVisible(deleteLink, 2_000)) {
          console.log(`[pre-cleanup] Deleting PQ ${pqPage.name} entity "${entityName}"...`);
          await deleteLink.click();
          const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok/i });
          if (await safeIsVisible(confirmBtn, 3_000)) {
            await confirmBtn.click();
          }
          await page.waitForLoadState('networkidle').catch(() => {});
          await waitForAngular(page);
          deleted++;
        } else {
          console.log(`[pre-cleanup] No inline delete action on PQ ${pqPage.name} rows — skipping`);
          break;
        }
      }
      if (deleted > 0) {
        console.log(`[pre-cleanup] Deleted ${deleted} E2E-* entities from PQ ${pqPage.name}`);
      }
    } catch (err) {
      console.warn(`[pre-cleanup] PQ ${pqPage.name} cleanup failed (non-fatal): ${(err as Error).message}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. SS — sweep E2E-* entities from System Setup pages
  //    (lightweight version of ss-cleanup.teardown.ts Phase B)
  // ═══════════════════════════════════════════════════════════════════════════
  if (hasTimeBudget()) {
    try {
      console.log('[pre-cleanup] === SS: sweeping leftover E2E-* entities ===');

      await page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
      await waitForAngular(page);

      // Sweep key SS pages in dependency-safe order (children first)
      const ssPages = ['Processes', 'Permission profiles', 'Departments'];
      for (const ssPageName of ssPages) {
        if (!hasTimeBudget()) break;
        try {
          console.log(`[pre-cleanup] SS ${ssPageName}: checking for E2E-* entities...`);

          // Navigate via sidebar sub-menu under System Controls
          await page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
          await waitForAngular(page);

          // Try navigating to the page via System Controls sidebar
          try {
            const freshSidebar = new SidebarComponent(page);
            await freshSidebar.navigateToSubMenu('System Controls', ssPageName);
          } catch {
            // Fallback: try navigating directly via the sidebar
            const freshSidebar = new SidebarComponent(page);
            await freshSidebar.navigateTo(ssPageName);
          }
          await page.waitForLoadState('domcontentloaded');
          await waitForAngular(page);

          const table = page.locator(SEL.ssDataTable).first();
          const e2eRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
          const e2eCount = await e2eRows.count();
          console.log(`[pre-cleanup] SS ${ssPageName}: found ${e2eCount} E2E-* rows`);

          if (e2eCount === 0) continue;

          // Sort by date modified desc so recent E2E entities are on page 1
          const dateHeader = table.locator('thead th').filter({ hasText: /date modified/i }).first();
          if (await safeIsVisible(dateHeader, 3_000)) {
            for (let i = 0; i < 3; i++) {
              const classes = await dateHeader.getAttribute('class') ?? '';
              if (classes.includes('sort-desc')) break;
              await dateHeader.click();
              await page.waitForTimeout(500);
            }
            await waitForAngular(page);
          }

          let deleted = 0;
          for (let attempt = 0; attempt < Math.min(e2eCount, 20) && hasTimeBudget(); attempt++) {
            const currentRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
            const count = await currentRows.count();
            if (count === 0) break;

            const row = currentRows.first();
            const rowText = await row.textContent().catch(() => '');
            const entityName = rowText?.match(/E2E-[^\s]+/)?.[0] ?? 'unknown';

            const deleteLink = row.locator('a').filter({ hasText: /delete/i }).first();
            if (await safeIsVisible(deleteLink, 3_000)) {
              console.log(`[pre-cleanup] Deleting SS "${entityName}" from ${ssPageName} (${count} remaining)...`);
              await deleteLink.click();
              await confirmDialog(page);
              await page.waitForLoadState('networkidle').catch(() => {});
              await waitForAngular(page);
              deleted++;
            } else {
              console.log(`[pre-cleanup] No delete action for "${entityName}" on ${ssPageName} — stopping`);
              break;
            }
          }
          if (deleted > 0) {
            console.log(`[pre-cleanup] Deleted ${deleted} E2E-* entities from SS ${ssPageName}`);
          }
        } catch (err) {
          console.warn(`[pre-cleanup] SS ${ssPageName} cleanup failed (non-fatal): ${(err as Error).message}`);
        }
      }
    } catch (err) {
      console.warn(`[pre-cleanup] SS cleanup failed (non-fatal): ${(err as Error).message}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. AQ — check All Audits for E2E-* entries
  // ═══════════════════════════════════════════════════════════════════════════
  if (hasTimeBudget()) {
    try {
      console.log('[pre-cleanup] === AQ: checking for leftover E2E-* audits ===');

      await page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => {});

      // Navigate to All Audits via sidebar
      // AQ sidebar uses different component — navigate by link text
      const allAuditsLink = page.locator('nav a, aside a, [role="navigation"] a').filter({ hasText: /All audits/i }).first();
      if (await safeIsVisible(allAuditsLink, 5_000)) {
        await allAuditsLink.click();
        await page.waitForLoadState('domcontentloaded');
        await page.waitForLoadState('networkidle').catch(() => {});

        // AQ uses regular <table> elements (not ng-table)
        const table = page.locator('table').first();
        const e2eRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
        const e2eCount = await e2eRows.count();
        console.log(`[pre-cleanup] AQ All Audits: found ${e2eCount} E2E-* rows`);

        if (e2eCount > 0) {
          let deleted = 0;
          for (let attempt = 0; attempt < Math.min(e2eCount, 10) && hasTimeBudget(); attempt++) {
            const currentRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
            const count = await currentRows.count();
            if (count === 0) break;

            const row = currentRows.first();
            const rowText = await row.textContent().catch(() => '');
            const entityName = rowText?.match(/E2E-\S+/)?.[0] ?? 'unknown';

            const deleteLink = row.locator('a:has-text("Delete"), button:has-text("Delete")').first();
            if (await safeIsVisible(deleteLink, 2_000)) {
              console.log(`[pre-cleanup] Deleting AQ audit "${entityName}"...`);
              await deleteLink.click();
              const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
              if (await safeIsVisible(confirmBtn, 3_000)) {
                await confirmBtn.click();
              }
              await page.waitForLoadState('networkidle').catch(() => {});
              deleted++;
            } else {
              console.log('[pre-cleanup] No inline delete action on AQ audit rows — skipping');
              break;
            }
          }
          if (deleted > 0) {
            console.log(`[pre-cleanup] Deleted ${deleted} E2E-* audits from AQ`);
          }
        }
      } else {
        console.log('[pre-cleanup] Could not find "All audits" link in AQ sidebar — skipping AQ cleanup');
      }
    } catch (err) {
      console.warn(`[pre-cleanup] AQ cleanup failed (non-fatal): ${(err as Error).message}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. PPAP — check All PPAP for E2E-* entries
  // ═══════════════════════════════════════════════════════════════════════════
  if (hasTimeBudget()) {
    try {
      console.log('[pre-cleanup] === PPAP: checking for leftover E2E-* PPAPs ===');

      await page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => {});

      // Try to search for E2E-* entries via the combobox
      const ppapSearch = page.locator('[role="combobox"], input[placeholder*="search" i]').first();
      if (await safeIsVisible(ppapSearch, 5_000)) {
        await ppapSearch.fill('E2E-');
        await page.waitForLoadState('networkidle').catch(() => {});

        const table = page.locator('table').first();
        const e2eRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
        const e2eCount = await e2eRows.count();
        console.log(`[pre-cleanup] PPAP Dashboard: found ${e2eCount} E2E-* rows`);

        if (e2eCount > 0) {
          let deleted = 0;
          for (let attempt = 0; attempt < Math.min(e2eCount, 10) && hasTimeBudget(); attempt++) {
            const currentRows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
            const count = await currentRows.count();
            if (count === 0) break;

            // Click row to navigate to detail page, then delete
            const rowLink = currentRows.first().locator('a').first();
            if (await safeIsVisible(rowLink, 2_000)) {
              const rowText = await currentRows.first().textContent().catch(() => '');
              const entityName = rowText?.match(/E2E-\S+/)?.[0] ?? 'unknown';
              console.log(`[pre-cleanup] Attempting to delete PPAP "${entityName}"...`);

              await rowLink.click();
              await page.waitForLoadState('domcontentloaded');
              await page.waitForLoadState('networkidle').catch(() => {});

              const deleteBtn = page.locator('button:has-text("Delete"), a:has-text("Delete")').first();
              if (await safeIsVisible(deleteBtn, 3_000)) {
                await deleteBtn.click();
                const confirmBtn = page.getByRole('button', { name: /confirm|yes|ok|delete/i });
                if (await safeIsVisible(confirmBtn, 3_000)) {
                  await confirmBtn.click();
                }
                await page.waitForLoadState('networkidle').catch(() => {});
                deleted++;
              }

              // Navigate back to search
              await page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
              await page.waitForLoadState('networkidle').catch(() => {});
              if (await safeIsVisible(ppapSearch, 3_000)) {
                await ppapSearch.fill('E2E-');
                await page.waitForLoadState('networkidle').catch(() => {});
              }
            } else {
              break;
            }
          }
          if (deleted > 0) {
            console.log(`[pre-cleanup] Deleted ${deleted} E2E-* PPAPs`);
          }
        }
      } else {
        console.log('[pre-cleanup] PPAP search combobox not found — skipping PPAP cleanup');
      }
    } catch (err) {
      console.warn(`[pre-cleanup] PPAP cleanup failed (non-fatal): ${(err as Error).message}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Done
  // ═══════════════════════════════════════════════════════════════════════════
  const elapsed = Math.round((Date.now() - startTime) / 1000);
  console.log(`[pre-cleanup] Pre-run cleanup complete (${elapsed}s elapsed)`);
  await page.close().catch(() => {});
});
