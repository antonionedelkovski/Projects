import { test as teardown } from '@playwright/test';
import { SSNavigationPage } from '@pages/system-setup/ss-navigation.page';
import { SSDepartmentsPage } from '@pages/system-setup/ss-departments.page';
import { SSRolesPage } from '@pages/system-setup/ss-roles.page';
import { SSWorkflowsPage } from '@pages/system-setup/ss-workflows.page';
import { waitForAngular, safeIsVisible, confirmDialog } from '@helpers/waits';
import { SEL } from '@helpers/selectors';
import { readSharedEntities } from '@helpers/ss-entity-registry';

/**
 * SS Cleanup Teardown — runs AFTER all SS tests complete.
 *
 * Two-phase approach:
 *   Phase A: Delete known shared entities from ss-seed registry
 *   Phase B: Sweep ALL leftover E2E-* entities from every SS page
 *
 * Deletion order (dependency-safe):
 *   1. System Controls inline entities (Models, Locations, Programs, Currencies, Contacts, Customers, Suppliers)
 *   2. Processes (Workflows)
 *   3. Permission Profiles (Roles)
 *   4. Sites
 *   5. Departments (deactivate first, then delete)
 */
teardown('cleanup all E2E SS entities', async ({ page }) => {
  teardown.setTimeout(300_000);
  const startTime = Date.now();
  const TIME_BUDGET_MS = 260_000; // bail 40s before 300s timeout

  /** Check if page is alive and we have time budget remaining. */
  function isAlive(): boolean {
    return !page.isClosed() && (Date.now() - startTime) < TIME_BUDGET_MS;
  }

  console.log('[ss-cleanup] Starting SS cleanup teardown...');
  const nav = new SSNavigationPage(page);

  // ── Phase A: Delete known shared entities ──
  try {
    const shared = readSharedEntities();
    if (shared) {
      console.log('[ss-cleanup] === Phase A: Deleting known shared entities ===');
      console.log(`[ss-cleanup] Registry contents: department="${shared.department ?? 'none'}", profile="${shared.profile ?? 'none'}", process="${shared.process ?? 'none'}"`);

      if (shared.process) {
        console.log(`[ss-cleanup] Deleting shared Process: "${shared.process}"...`);
        try {
          const workflowsPage = new SSWorkflowsPage(page);
          console.log('[ss-cleanup]   Navigating to Processes page...');
          await workflowsPage.goto();
          await waitForAngular(page);
          const found = await workflowsPage.dataTable.containsText(shared.process).catch(() => false);
          console.log(`[ss-cleanup]   Process "${shared.process}" found in table: ${found}`);
          if (found) {
            await workflowsPage.deleteByName(shared.process);
            console.log(`[SS] Deleted Workflow (Process): "${shared.process}"`);
            console.log(`[ss-cleanup]   ✓ Deleted shared Process: "${shared.process}"`);
          } else {
            console.log(`[ss-cleanup]   Process already gone — skipping`);
          }
        } catch (err) {
          console.warn(`[ss-cleanup]   ✗ Failed to delete shared Process: ${(err as Error).message}`);
        }
      } else {
        console.log('[ss-cleanup] No shared process in registry — skipping');
      }

      if (shared.profile) {
        console.log(`[ss-cleanup] Deleting shared Profile: "${shared.profile}"...`);
        try {
          const rolesPage = new SSRolesPage(page);
          console.log('[ss-cleanup]   Navigating to Permission Profiles page...');
          await rolesPage.goto();
          await waitForAngular(page);
          const found = await rolesPage.dataTable.containsText(shared.profile).catch(() => false);
          console.log(`[ss-cleanup]   Profile "${shared.profile}" found in table: ${found}`);
          if (found) {
            console.log('[ss-cleanup]   Clicking Delete row action...');
            await rolesPage.dataTable.clickRowActionByText(shared.profile, 'Delete');
            const confirm = page.getByRole('button', { name: /confirm|yes|ok/i });
            const hasConfirm = await safeIsVisible(confirm, 5_000);
            console.log(`[ss-cleanup]   Confirm dialog visible: ${hasConfirm}`);
            if (hasConfirm) await confirm.click();
            await waitForAngular(page);
            console.log(`[SS] Deleted Permission Profile: "${shared.profile}"`);
            console.log(`[ss-cleanup]   ✓ Deleted shared Profile: "${shared.profile}"`);
          } else {
            console.log(`[ss-cleanup]   Profile already gone — skipping`);
          }
        } catch (err) {
          console.warn(`[ss-cleanup]   ✗ Failed to delete shared Profile: ${(err as Error).message}`);
        }
      } else {
        console.log('[ss-cleanup] No shared profile in registry — skipping');
      }

      if (shared.department) {
        console.log(`[ss-cleanup] Deleting shared Department: "${shared.department}"...`);
        await deleteDepartmentByName(page, shared.department);
      } else {
        console.log('[ss-cleanup] No shared department in registry — skipping');
      }
    } else {
      console.log('[ss-cleanup] No shared entity registry found — skipping Phase A');
    }
  } catch (err) {
    console.warn(`[ss-cleanup] Phase A failed: ${(err as Error).message}`);
  }

  /**
   * Navigate to a System Controls child page efficiently.
   * Fast path: click child link in already-expanded sidebar sub-menu (no dashboard reload).
   * Fallback: navigate to dashboard + full sidebar expansion.
   */
  async function goToSCChild(childText: string) {
    const sidebarRoot = page.locator(SEL.sidebar);
    const expandedSubMenu = sidebarRoot.locator('ul.sub-menu.slide-in');
    if (await safeIsVisible(expandedSubMenu, 2_000)) {
      const childLink = expandedSubMenu
        .locator(':scope > li > a')
        .filter({ hasText: new RegExp(childText, 'i') })
        .first();
      if (await safeIsVisible(childLink, 2_000)) {
        await childLink.click();
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        return;
      }
    }
    // Fallback: full dashboard + sidebar navigation
    await nav.navigateToDashboard();
    await nav.navigateToSubItem('System Controls', childText);
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
  }

  // ── Phase B: Sweep ALL leftover E2E-* entities ──
  try {
    if (!isAlive()) {
      console.log('[ss-cleanup] Skipping Phase B — page closed or time budget exceeded');
      console.log('[ss-cleanup] === SS cleanup teardown complete ===');
      return;
    }

    console.log('[ss-cleanup] === Phase B: Sweeping ALL leftover E2E-* entities ===');

    // Navigate to SS dashboard once; subsequent navigations use sidebar fast path
    await nav.navigateToDashboard();
    await waitForAngular(page);

    // 1. System Controls inline entities (2-level sidebar)
    const scInlinePages = ['Models', 'Locations', 'Programs', 'Currencies', 'Contacts'];
    for (const pageName of scInlinePages) {
      if (!isAlive()) { console.log('[ss-cleanup] Stopping sweeps — page closed or time exceeded'); break; }
      try {
        console.log(`[ss-cleanup] Sweeping ${pageName} (System Controls > ${pageName})...`);
        await goToSCChild(pageName);
        console.log(`[ss-cleanup]   ${pageName} page loaded`);
        await deleteAllE2ERows(page, pageName);
      } catch (err) {
        console.warn(`[ss-cleanup]   ✗ Sweep ${pageName} failed: ${(err as Error).message}`);
      }
    }

    // 2. System Controls 3-level items (Customers, Suppliers)
    const threeLevel = [
      { name: 'Customers', mid: 'Customers', leaf: 'Customers' },
      { name: 'Suppliers', mid: 'Suppliers', leaf: 'Suppliers' },
    ];
    for (const sp of threeLevel) {
      if (!isAlive()) { console.log('[ss-cleanup] Stopping sweeps — page closed or time exceeded'); break; }
      try {
        console.log(`[ss-cleanup] Sweeping ${sp.name} (System Controls > ${sp.mid} > ${sp.leaf})...`);
        // 3-level items need clean sidebar state — navigate from dashboard
        await nav.navigateToDashboard();
        await nav.navigateToSubSubItem('System Controls', sp.mid, sp.leaf);
        await page.waitForLoadState('domcontentloaded');
        await waitForAngular(page);
        console.log(`[ss-cleanup]   ${sp.name} page loaded`);
        await deleteAllE2ERows(page, sp.name);
      } catch (err) {
        console.warn(`[ss-cleanup]   ✗ Sweep ${sp.name} failed: ${(err as Error).message}`);
      }
    }

    // 3. Processes
    if (isAlive()) {
      try {
        console.log('[ss-cleanup] Sweeping Processes...');
        await goToSCChild('Processes');
        console.log('[ss-cleanup]   Processes page loaded');
        await deleteAllE2ERows(page, 'Processes');
      } catch (err) {
        console.warn(`[ss-cleanup]   ✗ Sweep Processes failed: ${(err as Error).message}`);
      }
    }

    // 4. Permission Profiles
    if (isAlive()) {
      try {
        console.log('[ss-cleanup] Sweeping Permission Profiles...');
        await goToSCChild('Permission profiles');
        console.log('[ss-cleanup]   Permission Profiles page loaded');
        await deleteAllE2ERows(page, 'Permission Profiles');
      } catch (err) {
        console.warn(`[ss-cleanup]   ✗ Sweep Permission Profiles failed: ${(err as Error).message}`);
      }
    }

    // 5. Sites
    if (isAlive()) {
      try {
        console.log('[ss-cleanup] Sweeping Sites...');
        await goToSCChild('Sites');
        console.log('[ss-cleanup]   Sites page loaded');
        await deleteAllE2ERows(page, 'Sites');
      } catch (err) {
        console.warn(`[ss-cleanup]   ✗ Sweep Sites failed: ${(err as Error).message}`);
      }
    }

    // 6. Departments (deactivate + delete)
    if (isAlive()) {
      try {
        console.log('[ss-cleanup] Sweeping Departments (deactivate + delete)...');
        await goToSCChild('Departments');
        console.log('[ss-cleanup]   Departments page loaded');

        const table = page.locator(SEL.ssDataTable).first();
        const initialCount = await table.locator('tbody tr').filter({ hasText: /E2E-/ }).count();
        console.log(`[ss-cleanup]   Found ${initialCount} E2E-* rows in Departments`);

        let deleted = 0;
        for (let attempt = 0; attempt < 50 && isAlive(); attempt++) {
          const rows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
          const count = await rows.count();
          if (count === 0) break;

          const rowText = await rows.first().textContent().catch(() => '');
          const name = rowText?.match(/E2E-[^\s]+/)?.[0];
          if (!name) {
            console.warn('[ss-cleanup]   Could not extract E2E name from row — stopping');
            break;
          }

          console.log(`[ss-cleanup]   Deleting Department "${name}" (${count} remaining)...`);
          await deleteDepartmentByName(page, name);
          deleted++;
        }

        console.log(`[ss-cleanup]   Swept ${deleted}/${initialCount} E2E Departments`);
      } catch (err) {
        console.warn(`[ss-cleanup]   ✗ Sweep Departments failed: ${(err as Error).message}`);
      }
    }
  } catch (err) {
    console.warn(`[ss-cleanup] Phase B failed: ${(err as Error).message}`);
  }

  console.log('[ss-cleanup] === SS cleanup teardown complete ===');
  await page.close().catch(() => {});
});

// ═══════════ Helper Functions ═══════════

/**
 * Find and delete ALL rows matching E2E- prefix in current page's table.
 */
async function deleteAllE2ERows(
  page: import('@playwright/test').Page,
  pageName: string,
) {
  const table = page.locator(SEL.ssDataTable).first();

  // Quick check before sorting — if no E2E rows visible, skip sort entirely
  const quickCheck = await table.locator('tbody tr').filter({ hasText: /E2E-/ }).count();
  if (quickCheck === 0) {
    console.log(`[ss-cleanup]   Found 0 E2E-* rows in ${pageName}`);
    console.log(`[ss-cleanup]   ${pageName}: no E2E entities to delete`);
    return;
  }

  // Sort by date modified descending so E2E entities are on page 1
  const dateHeader = table.locator('thead th').filter({ hasText: /date modified/i }).first();
  if (await safeIsVisible(dateHeader, 3_000)) {
    console.log(`[ss-cleanup]   Sorting ${pageName} by Date Modified desc...`);
    for (let i = 0; i < 3; i++) {
      const classes = await dateHeader.getAttribute('class') ?? '';
      if (classes.includes('sort-desc')) break;
      await dateHeader.click();
      await page.waitForTimeout(500);
    }
    await waitForAngular(page);
  }

  const initialCount = await table.locator('tbody tr').filter({ hasText: /E2E-/ }).count();
  console.log(`[ss-cleanup]   Found ${initialCount} E2E-* rows in ${pageName}`);

  if (initialCount === 0) {
    console.log(`[ss-cleanup]   ${pageName}: no E2E entities to delete`);
    return;
  }

  let deleted = 0;
  for (let attempt = 0; attempt < 50; attempt++) {
    const rows = table.locator('tbody tr').filter({ hasText: /E2E-/ });
    const count = await rows.count();
    if (count === 0) break;

    const row = rows.first();
    const rowText = (await row.textContent().catch(() => ''))?.trim() ?? '';
    const entityName = rowText.match(/E2E-[^\s]+/)?.[0] ?? rowText.substring(0, 60);
    console.log(`[ss-cleanup]   Deleting "${entityName}" from ${pageName} (${count} remaining)...`);

    const deleteLink = row.locator('a').filter({ hasText: /delete/i }).first();
    const hasDeleteLink = await safeIsVisible(deleteLink, 3_000);
    console.log(`[ss-cleanup]     Delete link visible: ${hasDeleteLink}`);

    if (hasDeleteLink) {
      try {
        await deleteLink.click();
        console.log('[ss-cleanup]     Delete link clicked — confirming dialog...');
        await confirmDialog(page);
        await page.waitForLoadState('networkidle').catch(() => {});
        await waitForAngular(page);
        deleted++;
        console.log(`[SS] Deleted ${pageName} entity: "${entityName}"`);
        console.log(`[ss-cleanup]     ✓ Deleted "${entityName}" (${deleted} total)`);
      } catch {
        console.warn(`[ss-cleanup]     Failed to delete row: ${entityName}`);
        break; // Stop this page's sweep but don't fail the whole teardown
      }
    } else {
      console.warn(`[ss-cleanup]     ✗ No delete action for row "${entityName}" on ${pageName} — stopping sweep`);
      break;
    }
  }

  console.log(`[ss-cleanup]   Swept ${deleted}/${initialCount} E2E entities from ${pageName}`);

  try {
    const leftover = await table.locator('tbody tr').filter({ hasText: /E2E-/ }).count();
    if (leftover > 0) {
      console.warn(`[ss-cleanup]   ⚠ ${leftover} E2E row(s) remain in ${pageName}`);
    } else {
      console.log(`[ss-cleanup]   ✓ ${pageName} clean — 0 E2E rows remain`);
    }
  } catch {
    console.warn(`[ss-cleanup]   Could not verify leftover rows in ${pageName}`);
  }
}

/**
 * Delete a single Department by name — deactivate first, then delete.
 * Department delete may fail if still active (known QA issue).
 */
async function deleteDepartmentByName(
  page: import('@playwright/test').Page,
  name: string,
) {
  try {
    const deptPage = new SSDepartmentsPage(page);
    console.log(`[ss-cleanup]     Navigating to Departments to delete "${name}"...`);
    await deptPage.goto();
    await waitForAngular(page);

    const found = await deptPage.dataTable.containsText(name).catch(() => false);
    console.log(`[ss-cleanup]     Department "${name}" found in table: ${found}`);
    if (!found) {
      console.log(`[ss-cleanup]     Department "${name}" already gone — skipping`);
      return;
    }

    // Deactivate first: open edit modal, uncheck Active checkbox, save
    console.log(`[ss-cleanup]     Deactivating Department "${name}" before deletion...`);
    try {
      await deptPage.clickDepartment(name);
      await waitForAngular(page);
      console.log('[ss-cleanup]     Edit modal opened');

      const activeCheckbox = page.locator(
        'input[type="checkbox"][name*="ctive" i], input[type="checkbox"][ng-model*="ctive" i]',
      ).first();
      const checkboxVisible = await safeIsVisible(activeCheckbox, 5_000);
      console.log(`[ss-cleanup]     Active checkbox visible: ${checkboxVisible}`);

      if (checkboxVisible) {
        const isChecked = await activeCheckbox.isChecked();
        console.log(`[ss-cleanup]     Active checkbox checked: ${isChecked}`);
        if (isChecked) {
          await activeCheckbox.uncheck();
          console.log('[ss-cleanup]     Unchecked Active — saving...');
          await deptPage.clickSave();
          await waitForAngular(page);
          console.log('[ss-cleanup]     Deactivation saved');
        } else {
          console.log('[ss-cleanup]     Already inactive — closing modal');
          const cancelBtn = page.locator('.modal.in button:has-text("Cancel"), [role="dialog"] button.close').first();
          if (await safeIsVisible(cancelBtn, 3_000)) await cancelBtn.click();
        }
      } else {
        console.log('[ss-cleanup]     No Active checkbox found — closing modal');
        const cancelBtn = page.locator('.modal.in button:has-text("Cancel"), [role="dialog"] button.close').first();
        if (await safeIsVisible(cancelBtn, 3_000)) await cancelBtn.click();
      }
    } catch (err) {
      console.warn(`[ss-cleanup]     Deactivation failed: ${(err as Error).message} — trying delete anyway`);
    }

    // Now delete
    console.log(`[ss-cleanup]     Deleting Department "${name}"...`);
    await deptPage.goto();
    await waitForAngular(page);
    await deptPage.deleteByName(name);
    console.log(`[SS] Deleted Department: "${name}"`);
    console.log(`[ss-cleanup]     ✓ Deleted Department: "${name}"`);
  } catch (err) {
    console.warn(`[ss-cleanup]     ✗ Failed to delete Department "${name}": ${(err as Error).message}`);
  }
}
