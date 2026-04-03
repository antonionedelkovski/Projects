import { test as setup, expect } from '@playwright/test';
import { SSDepartmentsPage } from '@pages/system-setup/ss-departments.page';
import { SSRolesPage } from '@pages/system-setup/ss-roles.page';
import { SSWorkflowsPage } from '@pages/system-setup/ss-workflows.page';
import { waitForAngular } from '@helpers/waits';
import { readSharedEntities, writeSharedEntities, type SharedEntities } from '@helpers/ss-entity-registry';

const MAX_AGE_MS = 4 * 60 * 60 * 1000; // 4 hours

/**
 * SS Seed Setup — runs ONCE after auth-setup, before system-setup tests.
 *
 * Creates shared entities (Department, Permission Profile, Process) so that
 * multiple SS test sections can reuse them instead of each creating duplicates.
 *
 * Uses 4-hour TTL caching — skips creation if recent shared.json exists
 * and entities are still in their tables.
 */
setup('seed shared SS entities', async ({ page }) => {
  setup.setTimeout(180_000);

  const timestamp = Date.now();
  console.log(`[ss-seed] Starting SS seed setup at ${new Date(timestamp).toISOString()}`);

  // ── Fast path: check if recent cached entities still exist ──
  const cached = readSharedEntities();
  if (cached && (timestamp - cached.timestamp) < MAX_AGE_MS) {
    const ageMinutes = Math.round((timestamp - cached.timestamp) / 60_000);
    console.log(`[ss-seed] Cache found — ${ageMinutes}m old (TTL: ${MAX_AGE_MS / 60_000}m). Verifying cached entities...`);

    let allFound = true;

    if (cached.department) {
      console.log(`[ss-seed] Verifying cached Department: "${cached.department}"...`);
      const deptPage = new SSDepartmentsPage(page);
      await deptPage.goto();
      await waitForAngular(page);
      const found = await deptPage.dataTable.containsText(cached.department).catch(() => false);
      console.log(`[ss-seed]   Department "${cached.department}" in table: ${found}`);
      if (!found) {
        console.log(`[ss-seed]   Department not found — will re-seed`);
        allFound = false;
      }
    } else {
      console.log('[ss-seed] No cached department — will re-seed');
      allFound = false;
    }

    if (allFound && cached.profile) {
      console.log(`[ss-seed] Verifying cached Profile: "${cached.profile}"...`);
      const rolesPage = new SSRolesPage(page);
      await rolesPage.goto();
      await waitForAngular(page);
      const found = await rolesPage.dataTable.containsText(cached.profile).catch(() => false);
      console.log(`[ss-seed]   Profile "${cached.profile}" in table: ${found}`);
      if (!found) {
        console.log(`[ss-seed]   Profile not found — will re-seed`);
        allFound = false;
      }
    } else if (allFound && !cached.profile) {
      console.log('[ss-seed] No cached profile — will re-seed');
      allFound = false;
    }

    if (allFound && cached.process) {
      console.log(`[ss-seed] Verifying cached Process: "${cached.process}"...`);
      const workflowsPage = new SSWorkflowsPage(page);
      await workflowsPage.goto();
      await waitForAngular(page);
      const found = await workflowsPage.dataTable.containsText(cached.process).catch(() => false);
      console.log(`[ss-seed]   Process "${cached.process}" in table: ${found}`);
      if (!found) {
        console.log(`[ss-seed]   Process not found — will re-seed`);
        allFound = false;
      }
    } else if (allFound && !cached.process) {
      console.log('[ss-seed] No cached process — will re-seed');
      allFound = false;
    }

    if (allFound) {
      console.log('[ss-seed] All cached SS entities verified present — skipping seed.');
      await page.close();
      return;
    }
  } else if (cached) {
    const ageMinutes = Math.round((timestamp - cached.timestamp) / 60_000);
    console.log(`[ss-seed] Cache expired — ${ageMinutes}m old (TTL: ${MAX_AGE_MS / 60_000}m). Re-seeding...`);
  } else {
    console.log('[ss-seed] No cache file found. Creating shared entities from scratch...');
  }

  // ── Create shared entities ──
  const entities: SharedEntities = { timestamp };

  // 1. Department
  console.log('[ss-seed] === Creating shared Department ===');
  const deptPage = new SSDepartmentsPage(page);
  const deptName = `E2E-Shared-Dept-${timestamp}`;
  console.log(`[ss-seed] Target name: "${deptName}"`);
  try {
    console.log('[ss-seed] Navigating to Departments page...');
    // Wait for any block-ui overlay to disappear before sidebar navigation
    await page.locator('.block-ui-container').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
    await deptPage.goto();
    await waitForAngular(page);
    console.log('[ss-seed] Departments page loaded. Clicking Add...');
    await deptPage.clickAdd();
    await waitForAngular(page);
    console.log('[ss-seed] Add modal opened. Filling form with name...');
    await deptPage.fillForm({ name: deptName });
    console.log('[ss-seed] Form filled. Saving...');
    await deptPage.saveAndExpectSuccess();
    console.log('[ss-seed] Save succeeded (toast received).');

    // Verify creation
    console.log('[ss-seed] Navigating back to Departments to verify creation...');
    await deptPage.goto();
    await waitForAngular(page);
    const deptFound = await deptPage.dataTable.containsText(deptName);
    console.log(`[ss-seed] Department "${deptName}" found in table: ${deptFound}`);
    expect(deptFound, `Department "${deptName}" should appear in table after creation`).toBe(true);
    entities.department = deptName;
    console.log(`[SS] Created Department: "${deptName}"`);
    console.log(`[ss-seed] ✓ Department "${deptName}" created and verified successfully`);
  } catch (err) {
    console.warn(`[ss-seed] ✗ Department creation FAILED: ${(err as Error).message}`);
  }

  // 2. Permission Profile
  console.log('[ss-seed] === Creating shared Permission Profile ===');
  const rolesPage = new SSRolesPage(page);
  const profileName = `E2E-Shared-Profile-${timestamp}`;
  console.log(`[ss-seed] Target name: "${profileName}"`);
  try {
    console.log('[ss-seed] Navigating to Permission Profiles page...');
    await rolesPage.goto();
    await waitForAngular(page);
    console.log('[ss-seed] Permission Profiles page loaded. Clicking Add...');
    await rolesPage.clickAdd();
    await waitForAngular(page);
    console.log('[ss-seed] Add modal opened. Filling form with Title...');
    await rolesPage.fillForm({ Title: profileName });
    console.log('[ss-seed] Form filled. Clicking Save (no toast expected in QA)...');
    await rolesPage.clickSave();
    console.log('[ss-seed] Save clicked.');

    // Verify creation
    console.log('[ss-seed] Navigating back to Permission Profiles to verify creation...');
    await rolesPage.goto();
    await waitForAngular(page);
    const profileFound = await rolesPage.dataTable.containsText(profileName);
    console.log(`[ss-seed] Profile "${profileName}" found in table: ${profileFound}`);
    expect(profileFound, `Profile "${profileName}" should appear in table after creation`).toBe(true);
    entities.profile = profileName;
    console.log(`[SS] Created Permission Profile: "${profileName}"`);
    console.log(`[ss-seed] ✓ Profile "${profileName}" created and verified successfully`);
  } catch (err) {
    console.warn(`[ss-seed] ✗ Profile creation FAILED: ${(err as Error).message}`);
  }

  // 3. Process
  console.log('[ss-seed] === Creating shared Process ===');
  const workflowsPage = new SSWorkflowsPage(page);
  const processName = `E2E-Shared-Process-${timestamp}`;
  console.log(`[ss-seed] Target name: "${processName}"`);
  try {
    console.log('[ss-seed] Navigating to Processes page...');
    await workflowsPage.goto();
    await waitForAngular(page);
    console.log('[ss-seed] Processes page loaded. Clicking Add...');
    await workflowsPage.clickAdd();
    await waitForAngular(page);
    console.log('[ss-seed] Add modal opened. Filling form with title...');
    await workflowsPage.fillForm({ title: processName });
    console.log('[ss-seed] Form filled. Saving...');
    await workflowsPage.saveAndExpectSuccess();
    console.log('[ss-seed] Save succeeded (toast received).');

    // Verify creation
    console.log('[ss-seed] Navigating back to Processes to verify creation...');
    await workflowsPage.goto();
    await waitForAngular(page);
    const processFound = await workflowsPage.dataTable.containsText(processName);
    console.log(`[ss-seed] Process "${processName}" found in table: ${processFound}`);
    expect(processFound, `Process "${processName}" should appear in table after creation`).toBe(true);
    entities.process = processName;
    console.log(`[SS] Created Workflow (Process): "${processName}"`);
    console.log(`[ss-seed] ✓ Process "${processName}" created and verified successfully`);
  } catch (err) {
    console.warn(`[ss-seed] ✗ Process creation FAILED: ${(err as Error).message}`);
  }

  // ── Write registry ──
  writeSharedEntities(entities);
  console.log('[ss-seed] === Seed Summary ===');
  console.log(`[ss-seed]   Department: ${entities.department ?? 'FAILED'}`);
  console.log(`[ss-seed]   Profile:    ${entities.profile ?? 'FAILED'}`);
  console.log(`[ss-seed]   Process:    ${entities.process ?? 'FAILED'}`);
  console.log(`[ss-seed]   Timestamp:  ${entities.timestamp}`);
  console.log('[ss-seed] Registry written to .ss-entities/shared.json');

  await page.close();
});
