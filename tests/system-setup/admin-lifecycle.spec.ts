import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { SEL } from '@helpers/selectors';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * Basic System Setup admin lifecycle: Department -> Permission Profile ->
 * Site -> Process, plus dashboard sanity. Each create step is a `test.step()`
 * phase so a failure points at the exact phase in the HTML report. The test
 * runs in isolation -- no shared `let xCreated` flags, no manual reverse-order
 * `afterAll` cleanup; the `ssFactory` fixture handles deletion (deactivating
 * the Department before delete, per KNOWN-BUG-ACTIVE-DEPT-DELETE).
 *
 * Replaces the 13-test serial chain in `ss-admin-lifecycle.spec.ts`
 * ([01]-[13] Phases 1-7).
 *
 * MIGRATION NOTE:
 *   Tagged `@migrated` only -- does NOT run in the default `@critical
 *   @regression` suite while the original block is still in place.
 *   Validate side-by-side:
 *       npx playwright test --project=system-setup --grep @migrated
 *   When green, delete the original "Full Admin Lifecycle" describe block in
 *   ss-admin-lifecycle.spec.ts and retag this file.
 *
 * Why no Site create:
 *   Sites are tenant-level read-only fixtures in QA -- the original suite
 *   already verified an existing Site rather than creating one. The factory
 *   exposes no `site()` method for the same reason.
 */
test.describe('@migrated SS Admin Lifecycle', () => {
  test('[01] department -> profile -> site -> process', async ({
    ssDashboardPage,
    ssDepartmentsPage,
    ssRolesPage,
    ssSitesPage,
    ssWorkflowsPage,
    ssFactory,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    const ts = Date.now();
    const deptName = `E2E-Lifecycle-Dept-${ts}`;
    const profileName = `E2E-Lifecycle-Profile-${ts}`;
    const processName = `E2E-Lifecycle-Process-${ts}`;
    let siteName = '';

    await test.step('Phase 1: Create a Department', async () => {
      const dept = await ssFactory.department({ name: deptName });
      expect(dept.name).toBe(deptName);

      await ssDepartmentsPage.goto();
      await waitForAngular(page);
      await ssDepartmentsPage.dataTable.expectRowWithText(
        deptName,
        `Department "${deptName}" should appear in the Departments table after creation`,
      );
    });

    await test.step('Phase 2: Create a Permission Profile', async () => {
      const profile = await ssFactory.profile({ name: profileName });
      expect(profile.name).toBe(profileName);

      await ssRolesPage.goto();
      await waitForAngular(page);
      await ssRolesPage.dataTable.expectRowWithText(
        profileName,
        `Profile "${profileName}" should appear in the Permission profiles table after creation`,
      );
    });

    await test.step('Phase 2 Detail: Permission Profile detail shows permissions section', async () => {
      await ssRolesPage.goto();
      await waitForAngular(page);

      await ssRolesPage.clickRole(profileName);
      await waitForAngular(page);

      // The edit modal must have at least one checkbox -- this is the only
      // meaningful assertion for a Permission Profile detail view (Module/Role
      // table uses standalone checkboxes, not wrapped in <label>).
      const checkboxCount = await page.locator('input[type="checkbox"]').count();
      expect(
        checkboxCount,
        'Permission profile edit modal should have role checkboxes',
      ).toBeGreaterThanOrEqual(1);
    });

    await test.step('Phase 3: Verify an existing Site (read-only fixture)', async () => {
      await ssSitesPage.goto();
      await waitForAngular(page);

      const hasData = await ssSitesPage.dataTable.hasData();
      expect(
        hasData,
        'Sites table should have at least one site (factory seeds tenant default)',
      ).toBe(true);

      siteName = await ssSitesPage.dataTable.getDocName(0);
      expect(siteName.length, 'Site name should be non-empty').toBeGreaterThan(0);

      await ssSitesPage.dataTable.expectRowWithText(
        siteName,
        `Site "${siteName}" should appear in the Sites table`,
      );
    });

    await test.step('Phase 4: Create a Process', async () => {
      const proc = await ssFactory.process({ name: processName });
      expect(proc.name).toBe(processName);

      await ssWorkflowsPage.goto();
      await waitForAngular(page);
      await ssWorkflowsPage.page.waitForLoadState('networkidle').catch(() => {});

      // Process may be on a subsequent page -- search across pages
      const found = await ssWorkflowsPage.dataTable.containsTextAcrossPages(processName, 3);
      expect(
        found,
        `Process "${processName}" should appear in the Processes table after creation`,
      ).toBe(true);
    });

    await test.step('Phase 4 Detail: Process detail shows detail section', async () => {
      await ssWorkflowsPage.goto();
      await waitForAngular(page);

      await ssWorkflowsPage.clickWorkflow(processName);
      await waitForAngular(page);
      await page.waitForLoadState('networkidle').catch(() => {});

      // Process detail may be a page section OR a modal
      const detailSection = page.locator(SEL.ssDetailSection);
      const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
      const detailVisible = await safeIsVisible(detailSection.first(), 5_000);
      const modalVisible = await safeIsVisible(modal, 3_000);

      expect(
        detailVisible || modalVisible,
        'Process detail section or edit modal should be visible',
      ).toBe(true);
    });

    await test.step('Phase 5: All created entities exist in their tables', async () => {
      // Use containsTextAcrossPages — concurrent workers can push newly-created
      // entities past page 1 even with date-modified-desc sort.
      await ssDepartmentsPage.goto();
      await waitForAngular(page);
      expect(
        await ssDepartmentsPage.dataTable.containsTextAcrossPages(deptName, 5),
        `Department "${deptName}" should be in table`,
      ).toBe(true);

      await ssRolesPage.goto();
      await waitForAngular(page);
      expect(
        await ssRolesPage.dataTable.containsTextAcrossPages(profileName, 5),
        `Profile "${profileName}" should be in table`,
      ).toBe(true);

      await ssSitesPage.goto();
      await waitForAngular(page);
      expect(
        await ssSitesPage.dataTable.containsTextAcrossPages(siteName, 5),
        `Site "${siteName}" should be in table`,
      ).toBe(true);

      await ssWorkflowsPage.goto();
      await waitForAngular(page);
      expect(
        await ssWorkflowsPage.dataTable.containsTextAcrossPages(processName, 5),
        `Process "${processName}" should be in table`,
      ).toBe(true);
    });

    await test.step('Phase 6: Dashboard remains functional after all operations', async () => {
      await ssDashboardPage.goto();
      await ssDashboardPage.page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);

      await expect(ssDashboardPage.heading).toBeVisible({ timeout: 15_000 });
      await expect(ssDashboardPage.pageContent).toBeVisible({ timeout: 15_000 });

      await ssDashboardPage.sidebar.expectVisible();
      const links = await ssDashboardPage.sidebar.getLinkTexts();
      expect(
        links.length,
        'Dashboard sidebar should have navigation links',
      ).toBeGreaterThanOrEqual(1);

      const contentText = await ssDashboardPage.pageContent.textContent();
      expect(contentText?.trim().length ?? 0).toBeGreaterThan(0);
    });

    // No explicit cleanup phase -- ssFactory teardown deletes Process,
    // Profile, and Department in reverse order automatically. Site was
    // never created (read-only fixture) so no cleanup needed.
  });
});
