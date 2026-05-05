import { test as setup } from '@playwright/test';
import { ENV } from '@config/env';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible, expectToast } from '@helpers/waits';
import fs from 'fs';
import path from 'path';

/**
 * Ensure "Test" Document Profile exists.
 *
 * Looks up the profile by name on the Document Profiles list page. If absent,
 * creates it via the UI. Writes the resolved GUID to .test-data/test-profile.json
 * so configure-approval-workflow.setup.ts can target it without a hardcoded GUID.
 *
 * The "Test" profile is the one data-seed.setup.ts uploads documents against;
 * if it doesn't exist, every seed upload stalls in the upload wizard and the
 * entire docuquest test chain cascades into failure.
 *
 * Run: npx playwright test tests/setup/ensure-test-profile.setup.ts --project=ensure-test-profile
 */

const PROFILE_NAME = 'Test';
const LIST_URL = `${ENV.sitePath}/system-controls/document-profiles`;
const STATE_FILE = path.resolve('.test-data/test-profile.json');
const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

interface TestProfileState {
  guid: string;
  name: string;
  createdByThisRun: boolean;
  _timestamp: number;
}

function writeState(state: TestProfileState) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

setup(`ensure "${PROFILE_NAME}" document profile exists`, async ({ page }) => {
  setup.setTimeout(120_000);

  console.log(`  [1/4] Loading Document Profiles list at ${LIST_URL}...`);
  try {
    await page.goto(LIST_URL, { waitUntil: 'domcontentloaded' });
  } catch (err) {
    throw new Error(`[ensure-test-profile] Could not navigate to profiles list: ${String(err).substring(0, 200)}`);
  }
  await dismissWhatsNewModal(page);
  await waitForAngular(page);

  const pageText = (await page.locator('body').textContent().catch(() => '')) ?? '';
  if (/403|don't have.*permissions|necessary permissions/i.test(pageText)) {
    throw new Error(
      `[ensure-test-profile] Admin lacks permission to manage document profiles. ` +
        `Check that DQ_ADMIN_USERNAME has Document Profile management rights on qa-auto.`,
    );
  }

  // ── Step 2: scan list for existing "Test" profile ──
  console.log(`  [2/4] Searching list for profile "${PROFILE_NAME}"...`);
  const existingGuid = await findProfileGuidByName(page, PROFILE_NAME);
  if (existingGuid) {
    console.log(`  Profile "${PROFILE_NAME}" already exists (${existingGuid}). Reusing.`);
    writeState({
      guid: existingGuid,
      name: PROFILE_NAME,
      createdByThisRun: false,
      _timestamp: Date.now(),
    });
    await page.close();
    return;
  }

  // ── Step 3: not found — create it ──
  console.log(`  [3/4] Profile "${PROFILE_NAME}" not found. Creating...`);
  const created = await createProfile(page, PROFILE_NAME);
  if (!created) {
    throw new Error(
      `[ensure-test-profile] Failed to create profile "${PROFILE_NAME}". ` +
        `Required fields may have changed; inspect screenshot in test-results/. ` +
        `Workaround: create the profile manually in System Controls → Document Profiles, then re-run.`,
    );
  }

  // ── Step 4: re-load list and resolve GUID for the new profile ──
  console.log(`  [4/4] Profile created. Resolving GUID...`);
  await page.goto(LIST_URL, { waitUntil: 'domcontentloaded' });
  await dismissWhatsNewModal(page);
  await waitForAngular(page);

  const newGuid = await findProfileGuidByName(page, PROFILE_NAME);
  if (!newGuid) {
    throw new Error(
      `[ensure-test-profile] Created profile "${PROFILE_NAME}" but could not locate it on the list page. ` +
        `Save may have failed silently — check System Controls → Document Profiles manually.`,
    );
  }
  console.log(`  Profile "${PROFILE_NAME}" created with GUID ${newGuid}.`);
  writeState({
    guid: newGuid,
    name: PROFILE_NAME,
    createdByThisRun: true,
    _timestamp: Date.now(),
  });
  await page.close();
});

/**
 * Find the GUID for a profile by name on the Document Profiles list.
 *
 * Two-strategy approach:
 *   1. Scan row HTML for a GUID-shaped string (works when the app baked the
 *      GUID into ng-href / data-id / ng-click attributes).
 *   2. Fallback: find the row by name, click its Edit button, read the GUID
 *      from the resulting URL, navigate back to the list. Works for modern
 *      AngularJS routing where the GUID is only in scope.
 */
async function findProfileGuidByName(
  page: import('@playwright/test').Page,
  name: string,
): Promise<string | null> {
  await page.locator('table tbody tr, .ng-table tbody tr').first()
    .waitFor({ state: 'visible', timeout: 15_000 })
    .catch(() => {});

  // Strategy 1: scan row HTML for a baked-in GUID.
  const scanResult = await page.evaluate((profileName: string) => {
    const target = profileName.trim().toLowerCase();
    const rows = Array.from(document.querySelectorAll('table tbody tr, .ng-table tbody tr'));
    const seen: { row: number; cells: string[] }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const cellTexts = Array.from(row.querySelectorAll('td')).map((c) => (c.textContent ?? '').trim());
      seen.push({ row: i, cells: cellTexts });

      const matched = cellTexts.some((t) => t.toLowerCase() === target);
      if (!matched) continue;

      const m = row.outerHTML.match(/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/);
      if (m) return { guid: m[1], rowIndex: i, debug: null };
      return { guid: null, rowIndex: i, debug: { reason: 'matched but no GUID in row HTML', row: i, cellTexts } };
    }
    return { guid: null, rowIndex: -1, debug: { reason: 'no row matched', sample: seen.slice(0, 5) } };
  }, name);

  if (scanResult.guid) return scanResult.guid;

  // No GUID in HTML — Strategy 2: click Edit, read GUID from URL.
  if (scanResult.rowIndex < 0) {
    if (scanResult.debug) {
      console.log(`  [findProfileGuidByName] ${JSON.stringify(scanResult.debug).slice(0, 500)}`);
    }
    return null;
  }

  console.log(`  [findProfileGuidByName] No GUID in row HTML; clicking Edit on row ${scanResult.rowIndex}...`);
  const startUrl = page.url();
  const row = page.locator('table tbody tr, .ng-table tbody tr').nth(scanResult.rowIndex);
  const editBtn = row.locator(
    'button:has-text("Edit"), a:has-text("Edit"), [ng-click*="edit" i]:has-text("Edit")',
  ).first();
  if (!(await safeIsVisible(editBtn, 5_000))) {
    console.log('  [findProfileGuidByName] No Edit button visible on matched row.');
    return null;
  }
  await editBtn.click();
  // Wait for URL to change away from the list page.
  try {
    await page.waitForURL((u) => u.toString() !== startUrl, { timeout: 10_000 });
  } catch {
    // URL didn't change — give up.
    return null;
  }
  const editUrl = page.url();
  const m = editUrl.match(/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/);

  // Navigate back to the list so subsequent calls (or follow-up logic) see it.
  await page.goto(startUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await waitForAngular(page);

  return m?.[1] ?? null;
}

/**
 * Create a new Document Profile with the given name.
 * Returns true on success, false if creation could not be completed.
 */
async function createProfile(
  page: import('@playwright/test').Page,
  name: string,
): Promise<boolean> {
  // Click "Add" / "New" button on the list page.
  const addBtn = page.locator('.page-content').locator(
    'button:has-text("Add"):not([disabled]), a:has-text("Add"):not(:has-text("What")), ' +
      'button:has-text("New"):not([disabled]), a:has-text("New"):not(:has-text("What"))',
  ).first();

  if (!(await safeIsVisible(addBtn, 10_000))) {
    console.log('  [WARN] No "Add" button found on profiles list page.');
    return false;
  }
  await addBtn.scrollIntoViewIfNeeded();
  await addBtn.click();
  await waitForAngular(page);

  // Two possible UX paths:
  //   (a) inline navigation to a new-profile edit page
  //   (b) a modal with a Name field
  // Handle both: look for a Name input either in a modal or on the page.
  const nameInputCandidates = [
    'input[ng-model*="Name" i]',
    'input[name="Name"]',
    'input[placeholder*="name" i]',
    'input[type="text"]:visible',
  ];
  let nameInput: import('@playwright/test').Locator | null = null;
  for (const sel of nameInputCandidates) {
    const candidate = page.locator(sel).first();
    if (await safeIsVisible(candidate, 5_000)) {
      nameInput = candidate;
      break;
    }
  }
  if (!nameInput) {
    console.log('  [WARN] Could not locate Name input on new-profile form.');
    return false;
  }
  await nameInput.fill(name);
  console.log(`  Name field filled with "${name}".`);

  // Auto-fill any required ui-select dropdowns by selecting the first available option.
  await autoFillRequiredUiSelects(page);

  // Save: prefer a Save / Create button inside the active form/modal.
  const saveBtn = page.locator(
    'button[type="submit"]:visible, button:has-text("Save"):visible, button:has-text("Create"):visible',
  ).first();
  if (!(await safeIsVisible(saveBtn, 5_000))) {
    console.log('  [WARN] No Save button found on new-profile form.');
    return false;
  }
  await saveBtn.scrollIntoViewIfNeeded();
  await saveBtn.click();

  // Success indicators: success toast, modal closes, or URL changes to edit page.
  const toastOk = await expectToast(page, /success|saved|created/i, 10_000)
    .then(() => true)
    .catch(() => false);
  if (toastOk) {
    console.log('  Save succeeded (toast detected).');
    await waitForAngular(page);
    return true;
  }

  // No toast — check if URL now contains a GUID-shaped edit-document-profile path.
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  const url = page.url();
  if (/edit-document-profile\//.test(url) && GUID_RE.test(url)) {
    console.log('  Save likely succeeded (URL changed to edit page).');
    return true;
  }

  // Last-ditch: log validation errors so the operator can adjust required fields.
  const errors = await page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll('.ng-invalid, .has-error, .text-danger').forEach((el) => {
      const t = el.textContent?.trim();
      if (t && t.length > 1 && t.length < 200) out.push(`[${el.tagName}] ${t.slice(0, 100)}`);
    });
    return out.slice(0, 10);
  });
  if (errors.length > 0) {
    console.log('  Validation errors after save:');
    for (const e of errors) console.log(`    ${e}`);
  }
  return false;
}

/**
 * Open every required ui-select on the active form/modal and pick the first option.
 *
 * Loops until no progress is made (or hits MAX_PASSES). The Document Profile
 * form has chained dropdowns: e.g. Department, then Doc Type (depends on Dept),
 * then Owner (depends on Doc Type). Disabled selects unlock as their parent
 * gets filled, so a single pass only fills the first of a chain. Passes happen
 * in document order to honor parent-before-child dependencies.
 */
async function autoFillRequiredUiSelects(page: import('@playwright/test').Page): Promise<void> {
  const MAX_PASSES = 5;
  // Prefer dropdowns inside an active modal; fall back to page-level form.
  const modal = page.locator('.modal.in, .modal.show').first();
  const scope = (await safeIsVisible(modal, 1_000)) ? modal : page.locator('.page-content');

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const containers = scope.locator('.ui-select-container');
    const count = await containers.count();
    let filledThisPass = 0;

    for (let i = 0; i < count; i++) {
      const container = containers.nth(i);
      const state = await container.evaluate((el) => ({
        hasValue: el.classList.contains('ng-not-empty'),
        isDisabled:
          el.classList.contains('ui-select-disabled') ||
          el.querySelector('button[disabled]') !== null,
        isVisible: (el as HTMLElement).offsetParent !== null,
      })).catch(() => ({ hasValue: false, isDisabled: true, isVisible: false }));

      if (state.hasValue || state.isDisabled || !state.isVisible) continue;

      try {
        const toggle = container.locator('span.ui-select-toggle, .btn-default, .ui-select-match').first();
        await toggle.scrollIntoViewIfNeeded({ timeout: 3_000 });
        await toggle.click();
        await waitForAngular(page);

        const searchInput = container.locator('input.ui-select-search').first();
        if (await safeIsVisible(searchInput, 2_000)) {
          await searchInput.pressSequentially('a', { delay: 50 });
          await container.locator('.ui-select-choices-row').first()
            .waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
        }

        const choice = container.locator('.ui-select-choices-row').first();
        const pageChoice = page.locator('.ui-select-choices-row').first();
        if (await safeIsVisible(choice, 2_000)) {
          await choice.click();
          filledThisPass += 1;
        } else if (await safeIsVisible(pageChoice, 2_000)) {
          await pageChoice.click();
          filledThisPass += 1;
        } else {
          await page.keyboard.press('Escape').catch(() => {});
        }
        await waitForAngular(page);
      } catch {
        await page.keyboard.press('Escape').catch(() => {});
        await waitForAngular(page);
      }
    }

    console.log(`  autoFillRequiredUiSelects pass ${pass + 1}: filled ${filledThisPass} dropdown(s)`);
    if (filledThisPass === 0) break; // converged
  }
}
