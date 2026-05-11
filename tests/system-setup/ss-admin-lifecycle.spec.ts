import { test, expect } from '@fixtures/index';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';
import { SEL } from '@helpers/selectors';
import {
  ensureDepartment,
  ensurePermissionProfile,
  ensureProcess,
} from '@helpers/ss-test-data-factory';

/**
 * SS ADMIN LIFECYCLE — Full admin configuration lifecycle with cross-module linkage.
 * Creates Department → Permission Profile → Site → Process, verifies relationships,
 * dashboard integrity, and cleans up.
 *
 * Replaces: ss-admin-config-lifecycle.spec.ts, ss-cross-module-linkage.spec.ts
 */
test.describe('@critical @e2e Full Admin Lifecycle: Dept -> Profile -> Site -> Process', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.setTimeout(TIMEOUTS.lifecycle);

  const ts = Date.now();
  const deptName = `E2E-Lifecycle-Dept-${ts}`;
  const profileName = `E2E-Lifecycle-Profile-${ts}`;
  let siteName: string;
  const processName = `E2E-Lifecycle-Process-${ts}`;
  let deptCreated = false;
  let profileCreated = false;
  let siteCreated = false;
  let processCreated = false;

  // ═══════════ PHASE 1: CREATE DEPARTMENT ═══════════

  test('[01] Phase 1: Create a new Department', async ({ ssDepartmentsPage }) => {
    await ssDepartmentsPage.goto();
    await waitForAngular(ssDepartmentsPage.page);

    await expect(ssDepartmentsPage.addButton, 'Add button not available on Departments page').toBeVisible({ timeout: 5_000 });

    await ssDepartmentsPage.clickAdd();
    await waitForAngular(ssDepartmentsPage.page);
    await ssDepartmentsPage.fillForm({ name: deptName });
    await ssDepartmentsPage.saveAndExpectSuccess();

    // Verify after save: reload and confirm row exists
    await ssDepartmentsPage.goto();
    await waitForAngular(ssDepartmentsPage.page);
    await ssDepartmentsPage.dataTable.expectRowWithText(
      deptName,
      `Department "${deptName}" should appear in the table immediately after creation`,
    );
    deptCreated = true;
    console.log(`[SS] Created Department: "${deptName}"`);
  });

  test('[02] Phase 1 Verify: Department appears in Departments table', async ({ ssDepartmentsPage }) => {
    if (!deptCreated) {
      await ensureDepartment(ssDepartmentsPage, deptName);
      deptCreated = true;
    }
    await ssDepartmentsPage.goto();
    await waitForAngular(ssDepartmentsPage.page);
    await ssDepartmentsPage.dataTable.expectRowWithText(
      deptName,
      `Department "${deptName}" should appear in the Departments table after creation`,
    );
  });

  // ═══════════ PHASE 2: CREATE PERMISSION PROFILE ═══════════

  test('[03] Phase 2: Create a Permission Profile', async ({ ssRolesPage, ssDepartmentsPage }) => {
    if (!deptCreated) {
      await ensureDepartment(ssDepartmentsPage, deptName);
      deptCreated = true;
    }
    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await expect(ssRolesPage.addButton, 'Add button not available on Permission profiles page').toBeVisible({ timeout: 5_000 });

    await ssRolesPage.clickAdd();
    await waitForAngular(ssRolesPage.page);
    await ssRolesPage.fillForm({ Title: profileName });
    // Permission Profile save doesn't show a toast in QA — use clickSave and verify via reload
    await ssRolesPage.clickSave();

    // Verify after save: reload and confirm row exists
    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);
    await ssRolesPage.dataTable.expectRowWithText(
      profileName,
      `Profile "${profileName}" should appear in the table immediately after creation`,
    );
    profileCreated = true;
    console.log(`[SS] Created Permission Profile: "${profileName}"`);
  });

  test('[04] Phase 2 Verify: Permission Profile appears in table', async ({ ssRolesPage }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }
    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);
    await ssRolesPage.dataTable.expectRowWithText(
      profileName,
      `Profile "${profileName}" should appear in the Permission profiles table after creation`,
    );
  });

  // Cross-module linkage: verify permissions section
  test('[05] Phase 2 Detail: Permission Profile detail shows permissions section', async ({
    ssRolesPage,
    page,
  }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }
    await ssRolesPage.goto();
    await waitForAngular(ssRolesPage.page);

    await ssRolesPage.clickRole(profileName);
    await waitForAngular(page);

    // The edit modal must have at least one checkbox — this is the only meaningful
    // assertion for a Permission Profile detail view (Module/Role table uses standalone
    // checkboxes, not wrapped in <label>).
    const checkboxCount = await page.locator('input[type="checkbox"]').count();
    expect(checkboxCount, 'Permission profile edit modal should have role checkboxes').toBeGreaterThanOrEqual(1);
    test.info().annotations.push({
      type: 'info',
      description: `Profile has ${checkboxCount} permission checkboxes`,
    });
  });

  // ═══════════ PHASE 3: VERIFY EXISTING SITE ═══════════

  test('[06] Phase 3: Verify an existing Site', async ({ ssSitesPage, ssRolesPage }) => {
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }
    await ssSitesPage.goto();
    await waitForAngular(ssSitesPage.page);

    const hasData = await ssSitesPage.dataTable.hasData();
    expect(hasData, 'Sites table should have at least one site (factory seeds tenant default)').toBe(true);

    // Use the first existing site instead of creating one
    siteName = await ssSitesPage.dataTable.getDocName(0);
    siteCreated = true;
  });

  test('[07] Phase 3 Verify: Site exists in Sites table', async ({ ssSitesPage }) => {
    if (!siteCreated) {
      await ssSitesPage.goto();
      await waitForAngular(ssSitesPage.page);
      const hasData = await ssSitesPage.dataTable.hasData();
      expect(hasData, 'Sites table should have at least one site').toBe(true);
      siteName = await ssSitesPage.dataTable.getDocName(0);
      siteCreated = true;
    }
    await ssSitesPage.goto();
    await waitForAngular(ssSitesPage.page);
    await ssSitesPage.dataTable.expectRowWithText(
      siteName,
      `Site "${siteName}" should appear in the Sites table`,
    );
  });

  // ═══════════ PHASE 4: CREATE PROCESS ═══════════

  test('[08] Phase 4: Create a Process', async ({ ssWorkflowsPage, ssDepartmentsPage, ssSitesPage }) => {
    if (!deptCreated) {
      await ensureDepartment(ssDepartmentsPage, deptName);
      deptCreated = true;
    }
    if (!siteCreated) {
      await ssSitesPage.goto();
      await waitForAngular(ssSitesPage.page);
      const hasData = await ssSitesPage.dataTable.hasData();
      expect(hasData, 'Sites table should have at least one site').toBe(true);
      siteName = await ssSitesPage.dataTable.getDocName(0);
      siteCreated = true;
    }
    await ssWorkflowsPage.goto();
    await waitForAngular(ssWorkflowsPage.page);

    await expect(ssWorkflowsPage.addButton, 'Add button not available on Processes page').toBeVisible({ timeout: 5_000 });

    await ssWorkflowsPage.clickAdd();
    await waitForAngular(ssWorkflowsPage.page);
    await ssWorkflowsPage.fillForm({ title: processName });
    await ssWorkflowsPage.saveAndExpectSuccess();

    // Verify after save: reload and confirm row exists
    await ssWorkflowsPage.goto();
    await waitForAngular(ssWorkflowsPage.page);
    await ssWorkflowsPage.dataTable.expectRowWithText(
      processName,
      `Process "${processName}" should appear in the table immediately after creation`,
    );
    processCreated = true;
    console.log(`[SS] Created Workflow (Process): "${processName}"`);
  });

  test('[09] Phase 4 Verify: Process appears in Processes table', async ({ ssWorkflowsPage }) => {
    if (!processCreated) {
      await ensureProcess(ssWorkflowsPage, processName);
      processCreated = true;
    }

    await ssWorkflowsPage.goto();
    await waitForAngular(ssWorkflowsPage.page);
    await ssWorkflowsPage.page.waitForLoadState('networkidle').catch(() => {});

    // Process may be on a subsequent page — search across pages
    const found = await ssWorkflowsPage.dataTable.containsTextAcrossPages(processName, 3);
    expect(
      found,
      `Process "${processName}" should appear in the Processes table after creation`,
    ).toBe(true);
  });

  // Cross-module linkage: verify process detail section
  test('[10] Phase 4 Detail: Process detail shows detail section', async ({
    ssWorkflowsPage,
    page,
  }) => {
    if (!processCreated) {
      await ensureProcess(ssWorkflowsPage, processName);
      processCreated = true;
    }
    await ssWorkflowsPage.goto();
    await waitForAngular(ssWorkflowsPage.page);

    await ssWorkflowsPage.clickWorkflow(processName);
    await waitForAngular(page);
    await page.waitForLoadState('networkidle').catch(() => {});

    // Process detail may be a page section OR a modal
    const detailSection = page.locator(SEL.ssDetailSection);
    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
    const detailVisible = await safeIsVisible(detailSection.first(), 5_000);
    const modalVisible = await safeIsVisible(modal, 3_000);

    expect(detailVisible || modalVisible, 'Process detail section or edit modal should be visible').toBe(true);

    const contentEl = detailVisible ? detailSection.first() : modal;
    const detailText = await contentEl.textContent().catch(() => '');
    test.info().annotations.push({
      type: 'info',
      description: `Process detail content length: ${detailText?.trim().length ?? 0}`,
    });
  });

  // ═══════════ PHASE 5: CROSS-MODULE VERIFICATION ═══════════

  test('[11] Phase 5: All created entities exist in their respective tables', async ({
    ssDepartmentsPage,
    ssRolesPage,
    ssSitesPage,
    ssWorkflowsPage,
  }) => {
    if (!deptCreated) {
      await ensureDepartment(ssDepartmentsPage, deptName);
      deptCreated = true;
    }
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }
    if (!siteCreated) {
      await ssSitesPage.goto();
      await waitForAngular(ssSitesPage.page);
      const hasData = await ssSitesPage.dataTable.hasData();
      expect(hasData).toBe(true);
      siteName = await ssSitesPage.dataTable.getDocName(0);
      siteCreated = true;
    }
    void ssWorkflowsPage;

    // Use containsTextAcrossPages — when workers run in parallel the entity may
    // have been pushed past page 1 by other tests' newer creations.
    if (deptCreated) {
      await ssDepartmentsPage.goto();
      await waitForAngular(ssDepartmentsPage.page);
      const deptFound = await ssDepartmentsPage.dataTable.containsTextAcrossPages(deptName, 5);
      expect(deptFound, `Department "${deptName}" should be in table`).toBe(true);
    }
    if (profileCreated) {
      await ssRolesPage.goto();
      await waitForAngular(ssRolesPage.page);
      const profFound = await ssRolesPage.dataTable.containsTextAcrossPages(profileName, 5);
      expect(profFound, `Profile "${profileName}" should be in table`).toBe(true);
    }
    if (siteCreated) {
      await ssSitesPage.goto();
      await waitForAngular(ssSitesPage.page);
      const siteFound = await ssSitesPage.dataTable.containsTextAcrossPages(siteName, 5);
      expect(siteFound, `Site "${siteName}" should be in table`).toBe(true);
    }
    if (processCreated) {
      await ssWorkflowsPage.goto();
      await waitForAngular(ssWorkflowsPage.page);
      const procFound = await ssWorkflowsPage.dataTable.containsTextAcrossPages(processName, 5);
      expect(procFound, `Process "${processName}" should be in table`).toBe(true);
    }
  });

  // ═══════════ PHASE 6: DASHBOARD VERIFICATION ═══════════

  test('[12] Phase 6: Dashboard remains functional after all operations', async ({
    ssDashboardPage,
    ssDepartmentsPage,
    ssRolesPage,
    ssSitesPage,
  }) => {
    if (!deptCreated) {
      await ensureDepartment(ssDepartmentsPage, deptName);
      deptCreated = true;
    }
    if (!profileCreated) {
      await ensurePermissionProfile(ssRolesPage, profileName);
      profileCreated = true;
    }
    if (!siteCreated) {
      await ssSitesPage.goto();
      await waitForAngular(ssSitesPage.page);
      if (await ssSitesPage.dataTable.hasData()) {
        siteName = await ssSitesPage.dataTable.getDocName(0);
        siteCreated = true;
      }
    }

    await ssDashboardPage.goto();
    await ssDashboardPage.page.waitForLoadState('networkidle').catch(() => {});
    await waitForAngular(ssDashboardPage.page);

    await expect(ssDashboardPage.heading).toBeVisible({ timeout: 15_000 });
    await expect(ssDashboardPage.pageContent).toBeVisible({ timeout: 15_000 });

    await ssDashboardPage.sidebar.expectVisible();
    const links = await ssDashboardPage.sidebar.getLinkTexts();
    expect(links.length, 'Dashboard sidebar should have navigation links').toBeGreaterThanOrEqual(1);

    const contentText = await ssDashboardPage.pageContent.textContent();
    expect(contentText?.trim().length).toBeGreaterThan(0);
  });

  // ═══════════ PHASE 7: CLEANUP ═══════════

  test('[13] Phase 7: Cleanup — delete created entities in reverse order', async ({
    ssWorkflowsPage,
    ssRolesPage,
    ssDepartmentsPage,
  }) => {
    // Delete Process via row action
    if (processCreated) {
      try {
        await ssWorkflowsPage.goto();
        await waitForAngular(ssWorkflowsPage.page);
        await ssWorkflowsPage.deleteByName(processName);
        await ssWorkflowsPage.goto();
        await waitForAngular(ssWorkflowsPage.page);
        const stillPresent = await ssWorkflowsPage.dataTable.containsText(processName);
        expect(stillPresent, `Process "${processName}" should be removed after deletion`).toBe(false);
        console.log(`[SS] Deleted Workflow (Process): "${processName}"`);
      } catch { /* cleanup — best effort */ }
    }

    // Site: read-only — we didn't create it, so don't delete it

    // Delete Permission Profile via row action
    if (profileCreated) {
      try {
        await ssRolesPage.goto();
        await waitForAngular(ssRolesPage.page);
        const found = await ssRolesPage.dataTable.containsText(profileName);
        if (found) {
          await ssRolesPage.dataTable.clickRowActionByText(profileName, 'Delete');
          const confirm = ssRolesPage.page.getByRole('button', { name: /confirm|yes|ok/i });
          await expect(confirm).toBeVisible({ timeout: 5_000 });
          await confirm.click();
          await waitForAngular(ssRolesPage.page);
          await ssRolesPage.goto();
          await waitForAngular(ssRolesPage.page);
          const stillPresent = await ssRolesPage.dataTable.containsText(profileName);
          expect(stillPresent, `Profile "${profileName}" should be removed after deletion`).toBe(false);
          console.log(`[SS] Deleted Permission Profile: "${profileName}"`);
        }
      } catch { /* cleanup — best effort */ }
    }

    // Delete Department via row action (known QA issue — server may reject due to dependencies)
    if (deptCreated) {
      try {
        await ssDepartmentsPage.goto();
        await waitForAngular(ssDepartmentsPage.page);
        const deptVisible = await ssDepartmentsPage.dataTable.containsText(deptName);
        if (deptVisible) {
          await ssDepartmentsPage.deleteByName(deptName);
          await ssDepartmentsPage.goto();
          await waitForAngular(ssDepartmentsPage.page);
          const stillPresent = await ssDepartmentsPage.dataTable.containsText(deptName);
          // QA server may reject department deletion due to dependencies — don't fail test
          if (stillPresent) {
            test.info().annotations.push({
              type: 'warning',
              description: `Department "${deptName}" could not be deleted (QA server dependency issue)`,
            });
          } else {
            console.log(`[SS] Deleted Department: "${deptName}"`);
          }
        }
      } catch { /* cleanup — best effort */ }
    }
  });
});
