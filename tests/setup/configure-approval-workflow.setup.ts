import { test as setup, expect } from '@playwright/test';
import { ENV } from '@config/env';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible, expectToast } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';
import fs from 'fs';
import path from 'path';

/**
 * Configure Approval Workflow on "Test" Document Profile
 *
 * Adds an approval stage to the "Test" document profile so documents using
 * that profile require approval before being issued. Idempotent.
 *
 * The approver is set to the admin user (DQ_ADMIN_USERNAME) so that a
 * DIFFERENT user can approve documents submitted by the standard user.
 *
 * Profile GUID is read from .test-data/test-profile.json (written by
 * ensure-test-profile.setup.ts) — no hardcoded GUID, so this works across
 * environments where the profile may have been recreated.
 *
 * Run: npx playwright test tests/setup/configure-approval-workflow.setup.ts --project=approval-setup
 */

const TEST_PROFILE_STATE = path.resolve('.test-data/test-profile.json');

function loadTestProfileGuid(): string {
  if (!fs.existsSync(TEST_PROFILE_STATE)) {
    throw new Error(
      `[approval-setup] ${TEST_PROFILE_STATE} not found. ` +
        `Run the ensure-test-profile setup first (it should run automatically as a dependency).`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(TEST_PROFILE_STATE, 'utf-8')) as { guid?: string };
  if (!raw.guid) {
    throw new Error(`[approval-setup] ${TEST_PROFILE_STATE} is missing the "guid" field.`);
  }
  return raw.guid;
}

/**
 * The Approvers picker excludes the currently logged-in user — you can't be
 * your own approver. approval-setup logs in as DQ_ADMIN_USERNAME (typically
 * `isoadmin`); the picker therefore offers the OTHER admin (`automation_admin`)
 * but NOT the current user. So we hard-code the OTHER admin as the search.
 *
 * If you flip the env so DQ_ADMIN_USERNAME=automation_admin, also flip these
 * (the rule is "search for the admin you are NOT currently logged in as").
 */
const APPROVER_SEARCH_TERM = 'automation_admin';
/** Last-ditch fallbacks. Kept short and deterministic. */
const APPROVER_FALLBACKS = ['isoadmin', 'Admin', 'admin']
  .filter((s) => s !== APPROVER_SEARCH_TERM);


setup('configure approval workflow on Test document profile', async ({ page }) => {
  setup.setTimeout(120_000);

  // Resolve the Test profile GUID at runtime (not module-load time) — the state
  // file is written by ensure-test-profile.setup.ts, which is a project dep.
  // Reading at module load would race with that dep on a fresh checkout.
  const TEST_PROFILE_EDIT_URL =
    `${ENV.sitePath}/system-controls/document-profiles/edit-document-profile/${loadTestProfileGuid()}`;

  // ── Step 1: Navigate to the Test profile edit page ──
  console.log('  [1/5] Navigating to Test profile edit page...');
  try {
    await page.goto(TEST_PROFILE_EDIT_URL, { waitUntil: 'domcontentloaded' });
  } catch (err) {
    console.log(`  [WARN] Could not navigate to profile page: ${String(err).substring(0, 100)}`);
    console.log('  Tests will use direct-issue path instead of approval workflow.');
    return;
  }
  await dismissWhatsNewModal(page);
  await waitForAngular(page);

  const currentUrl = page.url();
  const pageText = await page.locator('body').textContent().catch(() => '') ?? '';
  if (!currentUrl.includes('edit-document-profile') || pageText.includes('403') || pageText.includes('permissions')) {
    console.log(`  [WARN] No permission to configure approval workflow (URL: ${currentUrl.substring(currentUrl.lastIndexOf('/'))}).`);
    console.log('  Tests will use direct-issue path instead of approval workflow.');
    return;
  }
  console.log(`  URL: ${currentUrl}`);

  // ── Step 2: Check if an approval stage already exists ──
  console.log('  [2/5] Checking for existing approval stages...');
  const existingStage = page.locator('[ng-repeat*="stage in model.ApprovalStages"]');
  const stageCount = await existingStage.count();

  if (stageCount > 0) {
    // Check if the existing stage has ANY approver configured (not necessarily matching our env var).
    // A working approval stage with any valid approver is better than removing and failing to re-add.
    const stageEl0 = existingStage.first();
    const approverText = await stageEl0.locator('.ui-select-match').nth(1)
      .textContent().catch(() => '');
    const hasAnyApprover = approverText && approverText.trim().length > 0 && !/select|choose|none/i.test(approverText.trim());

    if (hasAnyApprover) {
      console.log(`  ✅ Stage already configured with approver "${approverText?.trim()}" — keeping existing configuration.`);
      return;
    }
    console.log(`  Stage exists but no valid approver found ("${approverText?.trim()}"). Removing and re-creating...`);
    // Click "Remove Stage" button to delete the existing misconfigured stage
    const removeBtn = stageEl0.locator('button, a').filter({ hasText: /Remove|Delete/i }).first();
    if (await safeIsVisible(removeBtn, 3_000)) {
      await removeBtn.click();
      await page.waitForTimeout(1000);
      await waitForAngular(page);
    }
    // Verify removal succeeded — if stage is still there, save and bail
    const postRemoveCount = await existingStage.count();
    if (postRemoveCount > 0) {
      console.log(`  ⚠ Stage removal failed (${postRemoveCount} stage(s) remain). Skipping re-creation to avoid duplicates.`);
      return;
    }
    // Fall through to re-create the stage with correct approver
  }

  console.log('  Adding approval stage with correct approver...');

  // ── Step 3: Click "Add Stage" button ──
  console.log('  [3/5] Clicking "Add Stage"...');
  const addStageBtn = page.locator('button').filter({ hasText: /Add Stage/i }).first();
  await addStageBtn.scrollIntoViewIfNeeded();
  await addStageBtn.click();
  await page.waitForTimeout(1500);
  await waitForAngular(page);

  // Verify stage appeared
  const newStage = page.locator('[ng-repeat*="stage in model.ApprovalStages"]').first();
  await expect(newStage).toBeVisible({ timeout: 10_000 });
  console.log('  Stage #1 created.');

  // Fill in stage title
  const stageTitleInput = page.locator('input[ng-model="stage.StageName"]').first();
  if (await safeIsVisible(stageTitleInput, 3_000)) {
    await stageTitleInput.fill('E2E-Approval-Stage');
    console.log('  Stage title set.');
  }

  // ── Step 4: Select approval type via AngularJS scope (most reliable) ──
  console.log('  [4/5] Selecting approval type...');

  // First, try clicking the ui-select to open it
  const stageEl = page.locator('[ng-repeat*="stage in model.ApprovalStages"]').first();
  const typePickerContainer = stageEl.locator('.ui-select-container').first();

  let typeSelected = false;

  if (await safeIsVisible(typePickerContainer, 5_000)) {
    // Click the toggle to open dropdown
    const toggle = typePickerContainer.locator('span.ui-select-toggle, .btn-default, .ui-select-match').first();
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await page.waitForTimeout(500);

    // Type "Parallel" in the search
    const searchInput = typePickerContainer.locator('input.ui-select-search[type="search"]').first();
    if (await safeIsVisible(searchInput, 3_000)) {
      await searchInput.fill('');
      await searchInput.pressSequentially('Parallel', { delay: 50 });
      await page.waitForTimeout(1000);
      await waitForAngular(page);

      // Click the first matching choice row
      // Choices may be appended to body, not inside the container
      const choiceInContainer = typePickerContainer.locator('.ui-select-choices-row').first();
      const choiceOnPage = page.locator('.ui-select-choices-row').first();

      if (await safeIsVisible(choiceInContainer, 3_000)) {
        await choiceInContainer.click();
        typeSelected = true;
        console.log('  Approval type "Parallel" selected via container choice.');
      } else if (await safeIsVisible(choiceOnPage, 3_000)) {
        await choiceOnPage.click();
        typeSelected = true;
        console.log('  Approval type "Parallel" selected via page choice.');
      }
      await waitForAngular(page);
    }
  }

  if (!typeSelected) {
    // Fallback: set via AngularJS scope
    console.log('  UI selection failed, trying AngularJS scope...');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    typeSelected = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ng = (window as any).angular;
      if (!ng) return false;
      const stageEls = document.querySelectorAll('[ng-repeat*="stage in model.ApprovalStages"]');
      if (stageEls.length === 0) return false;
      const scope = ng.element(stageEls[0]).scope();
      if (!scope || !scope.stage) return false;

      // Get available types from parent scope
      const parentScope = scope.$parent;
      const types = parentScope?.approvalTypes || parentScope?.availableApprovalTypes;
      if (types && types.length > 0) {
        scope.stage.selectedApprovalType = types[0];
        scope.$apply();
        return true;
      }
      return false;
    });
    if (typeSelected) console.log('  Approval type set via AngularJS scope.');
  }

  // Debug: check what the selection looks like now
  const selectedText = await typePickerContainer.locator('.ui-select-match span').first()
    .textContent().catch(() => '(none)');
  console.log(`  Approval type display: "${selectedText?.trim()}"`);

  // ── Step 4b: Select approvers (required field that appears after approval type) ──
  console.log('  Selecting approvers...');
  await page.waitForTimeout(1000);
  await waitForAngular(page);

  // The "Approvers" field is a ui-select inside the stage portlet
  // It appears after selecting the approval type
  const approverContainers = stageEl.locator('.ui-select-container');
  const approverContainerCount = await approverContainers.count();
  console.log(`  ui-select containers in stage: ${approverContainerCount}`);

  // The first ui-select is the approval type picker, subsequent ones are for approvers
  let approverSelected = false;
  for (let i = 1; i < approverContainerCount; i++) {
    const container = approverContainers.nth(i);
    if (!(await safeIsVisible(container, 2_000))) continue;

    // Check if this container is the approvers picker
    const parentText = await container.locator('..').locator('label').first()
      .textContent().catch(() => '');
    console.log(`  Container [${i}] label: "${parentText?.trim()}"`);

    if (/approver/i.test(parentText || '')) {
      // Click the toggle/container to open
      const toggle = container.locator('span.ui-select-toggle, .btn-default, .ui-select-match').first();
      if (await safeIsVisible(toggle, 2_000)) {
        await toggle.scrollIntoViewIfNeeded();
        await toggle.click();
      } else {
        await container.click();
      }
      await page.waitForTimeout(500);

      // Type to search for an approver (try "Admin" first — common test user)
      const searchInput = container.locator('input.ui-select-search[type="search"]').first();
      if (await safeIsVisible(searchInput, 3_000)) {
        await searchInput.fill('');
        await searchInput.pressSequentially(APPROVER_SEARCH_TERM, { delay: 50 });
        await page.waitForTimeout(1500);
        await waitForAngular(page);

        // Click the first matching choice
        const choice = container.locator('.ui-select-choices-row').first();
        const pageChoice = page.locator('.ui-select-choices-row').first();

        if (await safeIsVisible(choice, 3_000)) {
          await choice.click();
          approverSelected = true;
          console.log('  Approver selected via container choice.');
        } else if (await safeIsVisible(pageChoice, 3_000)) {
          await pageChoice.click();
          approverSelected = true;
          console.log('  Approver selected via page choice.');
        }
        await waitForAngular(page);
      }
      break;
    }
  }

  // If label-based search didn't work, try finding the approvers picker differently
  if (!approverSelected) {
    console.log('  Label search failed, trying broader approach...');

    // Look for the approver picker by finding a label containing "Approver" near a ui-select
    const approverLabel = stageEl.locator('label').filter({ hasText: /Approver/i }).first();
    if (await safeIsVisible(approverLabel, 3_000)) {
      // Find the nearest ui-select container
      const nearbyContainer = approverLabel.locator('..').locator('.ui-select-container').first();
      if (!(await safeIsVisible(nearbyContainer, 2_000))) {
        // Try grandparent
        const gpContainer = approverLabel.locator('xpath=ancestor::div[contains(@class,"row")]')
          .first().locator('.ui-select-container').first();
        if (await safeIsVisible(gpContainer, 2_000)) {
          await gpContainer.click();
          await page.waitForTimeout(500);
          const searchInput = gpContainer.locator('input.ui-select-search[type="search"]').first();
          if (await safeIsVisible(searchInput, 3_000)) {
            // CRITICAL: clear before typing — earlier attempts may have left
            // text in the search input. Without this, the search becomes
            // "isoadminisoadmin" (or worse) and no row matches.
            await searchInput.fill('');
            await searchInput.pressSequentially(APPROVER_SEARCH_TERM, { delay: 50 });
            await page.waitForTimeout(1500);
            await waitForAngular(page);
            const choice = page.locator('.ui-select-choices-row').first();
            if (await safeIsVisible(choice, 3_000)) {
              await choice.click();
              approverSelected = true;
              console.log('  Approver selected via grandparent container.');
            }
            await waitForAngular(page);
          }
        }
      } else {
        await nearbyContainer.click();
        await page.waitForTimeout(500);
        const searchInput = nearbyContainer.locator('input.ui-select-search[type="search"]').first();
        if (await safeIsVisible(searchInput, 3_000)) {
          // CRITICAL: clear before typing — see comment in gpContainer branch.
          await searchInput.fill('');
          await searchInput.pressSequentially(APPROVER_SEARCH_TERM, { delay: 50 });
          await page.waitForTimeout(1500);
          await waitForAngular(page);
          const choice = page.locator('.ui-select-choices-row').first();
          if (await safeIsVisible(choice, 3_000)) {
            await choice.click();
            approverSelected = true;
            console.log('  Approver selected via nearby container.');
          }
          await waitForAngular(page);
        }
      }
    }
  }

  if (!approverSelected) {
    console.log('  ⚠ Could not find/select approver. Trying selectFromUiSelect...');
    approverSelected = await selectFromUiSelect(page, 'Approvers', APPROVER_SEARCH_TERM);
    if (approverSelected) console.log('  Approver selected via selectFromUiSelect.');
  }

  // Try fallback search terms if primary didn't work
  if (!approverSelected) {
    for (const fallback of APPROVER_FALLBACKS) {
      if (fallback.toLowerCase() === APPROVER_SEARCH_TERM.toLowerCase()) continue;
      console.log(`  Trying fallback approver search: "${fallback}"...`);
      approverSelected = await selectFromUiSelect(page, 'Approvers', fallback);
      if (approverSelected) {
        console.log(`  Approver selected via fallback "${fallback}".`);
        break;
      }
    }
  }

  console.log(`  Approver selected: ${approverSelected} (search term: "${APPROVER_SEARCH_TERM}")`);

  // FAIL LOUD: if no approver was matched, do NOT save the stage. Saving it
  // empty leaves the workflow in a broken state where data-seed's upload wizard
  // reaches the Approver picker, sees no eligible users, and stalls every upload.
  // Better to fail this setup loudly so the operator fixes the underlying issue
  // (admin user not matching, account not enabled as approver, etc.) instead of
  // letting downstream data-seed and 200+ tests cascade into garbage failures.
  if (!approverSelected) {
    throw new Error(
      `[approval-setup] Could not select any approver after trying ` +
        `"${APPROVER_SEARCH_TERM}" and fallbacks ${JSON.stringify(APPROVER_FALLBACKS)}. ` +
        `Cause is usually one of:\n` +
        `  - DQ_ADMIN_USERNAME does not match any user in the qa-auto user directory\n` +
        `  - The admin user is not enabled as an approver candidate for this facility\n` +
        `  - The Approvers picker typeahead changed its API/selector\n` +
        `Refusing to save a stage with no approver — data-seed and all docuquest ` +
        `tests would fail downstream. Fix the user / picker, then re-run.`,
    );
  }

  // Leave "Enforce Default Approvers" UNCHECKED — checking it surfaces an
  // additional required "Name *" sub-form field on qa-auto that we have no way
  // to fill (the field appears bound to the same broken picker model). Without
  // that field, save fails validation. So we leave it unchecked and accept that
  // submissions will see the per-submission picker (which is buggy on qa-auto
  // but at least allows the save to persist).
  const enforceCheckbox = page.locator('input#enforce-default-approvers, input[ng-model="model.EnforceDefaultApprovers"]').first();
  if (await safeIsVisible(enforceCheckbox, 3_000)) {
    const isChecked = await enforceCheckbox.isChecked();
    if (isChecked) {
      console.log('  Unchecking "Enforce Default Approvers" (avoids Name-required validation error)...');
      await enforceCheckbox.uncheck();
      await waitForAngular(page);
    } else {
      console.log('  "Enforce Default Approvers" already unchecked.');
    }
  }

  // ── Step 5: Save the profile ──
  console.log('  [5/5] Saving profile...');

  // Use page.evaluate to find and click the correct Save button
  // The Save button is inside the ng-include that wraps the approval section
  const saved = await page.evaluate(() => {
    // Find the Document approval portlet
    const portlets = document.querySelectorAll('.portlet.box.primary');
    for (const portlet of portlets) {
      const caption = portlet.querySelector('.caption');
      if (caption?.textContent?.includes('Document approval')) {
        const saveBtn = portlet.querySelector('button[type="submit"]') as HTMLButtonElement;
        if (saveBtn) {
          saveBtn.click();
          return true;
        }
      }
    }
    // Fallback: click the first visible submit button
    const submitBtns = document.querySelectorAll('button[type="submit"]');
    for (const btn of submitBtns) {
      const style = window.getComputedStyle(btn);
      if (style.display !== 'none' && style.visibility !== 'hidden') {
        (btn as HTMLButtonElement).click();
        return true;
      }
    }
    return false;
  });
  console.log(`  Save button clicked: ${saved}`);

  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(3000);
  await waitForAngular(page);

  // Check for success toast or error
  try {
    await expectToast(page, /success|saved|updated/i, 15_000);
    console.log('  ✅ Profile saved successfully!');
  } catch {
    // Check for specific validation errors
    const allErrors = await page.evaluate(() => {
      const errors: string[] = [];
      // Check for AngularJS form errors
      document.querySelectorAll('.ng-invalid, .has-error, .text-danger').forEach(el => {
        const text = el.textContent?.trim();
        if (text && text.length > 1 && text.length < 200) {
          errors.push(`[${el.tagName}] ${text.slice(0, 100)}`);
        }
      });
      return errors.slice(0, 10);
    });
    if (allErrors.length > 0) {
      console.log('  Validation errors after save:');
      for (const err of allErrors) {
        console.log(`    ${err}`);
      }
    }

    // Check if page redirected (would indicate success without toast)
    console.log(`  Current URL after save: ${page.url()}`);
  }

  // Verify: navigate back to edit page and check stage persisted
  await page.goto(TEST_PROFILE_EDIT_URL, { waitUntil: 'domcontentloaded' });
  await dismissWhatsNewModal(page);
  await waitForAngular(page);

  const verifyStage = page.locator('[ng-repeat*="stage in model.ApprovalStages"]');
  const verifyCount = await verifyStage.count();
  console.log(`  Verification: ${verifyCount} stage(s) found after save.`);

  if (verifyCount > 0) {
    console.log('  ✅ Approval workflow configured on "Test" profile!');
  } else {
    console.log('  ⚠ Stage may not have persisted. Check validation errors above.');
  }

  await page.close();
});
