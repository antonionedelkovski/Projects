/**
 * Create 3 automation users on qa-auto via ISOQuest Personnel UI.
 *
 * Required form fields discovered via probe-user-form.setup.ts:
 *   - User ID, Password, First Name, Last Name
 *   - Hire Date, Date on Job   (required date pickers)
 *   - Status (selStatus)       (required dropdown)
 *   - Permission profile        (ui-select)
 *
 * Run:
 *   npx playwright test --project=create-automation-users
 */
import { test, expect, type Page } from '@playwright/test';
import { ENV } from '@config/env';

interface UserToCreate {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
  permissionProfile: string;
}

const USERS: UserToCreate[] = [
  {
    username: 'automation_admin',
    password: 'Asd123!@#',
    firstName: 'Automation',
    lastName: 'Admin',
    email: 'automation_admin@intellaquest.com',
    permissionProfile: 'Admin',
  },
  {
    username: 'automation_reader',
    password: 'Asd123!@#',
    firstName: 'Automation',
    lastName: 'Reader',
    email: 'automation_reader@intellaquest.com',
    permissionProfile: 'Reader',
  },
  {
    username: 'automation_isoadmin',
    password: 'Asd123!@#',
    firstName: 'Automation',
    lastName: 'IsoAdmin',
    email: 'automation_isoadmin@intellaquest.com',
    permissionProfile: 'ISO Admin',
  },
];

const authProviderHost = new URL(ENV.authProvider).hostname;
const TODAY = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

async function loginAsIsoadmin(page: Page) {
  await page.goto(`${ENV.ssSitePath}/system-controls/personel`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForLoadState('load').catch(() => {});

  if (page.url().includes(authProviderHost)) {
    const username = process.env.DQ_ADMIN_USERNAME || process.env.DQ_USERNAME;
    const password = process.env.DQ_ADMIN_PASSWORD || process.env.DQ_PASSWORD;
    if (!username || !password) {
      throw new Error('DQ_ADMIN_USERNAME / DQ_ADMIN_PASSWORD must be set in .env');
    }
    await page.locator('#userName').fill(username);
    await page.locator('#id_password').fill(password);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForURL((u) => new URL(u).hostname !== authProviderHost, { timeout: 90_000 });
    await page.waitForLoadState('domcontentloaded');
  }
  await page.waitForTimeout(2_000);
}

/** Fill a text input that follows a label with matching text (label has no `for` attribute). */
async function fillByLabel(page: Page, labelText: string, value: string, opts: { modal?: boolean } = {}) {
  const root = opts.modal
    ? page.locator('.modal.in, .modal.show, [role="dialog"]').first()
    : page;
  // The input is the NEXT text-field sibling after the label (by DOM order).
  const label = root.locator('label, .control-label, .field-label').filter({ hasText: new RegExp(`^\\s*${escapeRegex(labelText)}\\s*$`, 'i') }).first();
  if (!(await label.isVisible().catch(() => false))) return false;

  const input = label.locator(
    'xpath=following::input[@type="text" or @type="password" or @type="email" or not(@type)][1]',
  ).first();
  if (!(await input.isVisible().catch(() => false))) return false;

  await input.fill(value);
  return true;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Select a ui-select option by its visible label. Scopes to the nearest
 *  `.form-group` ancestor of the label so we pick the right container. */
async function selectUiSelectByLabel(page: Page, labelText: string, value: string) {
  const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
  const label = modal.locator('label, .control-label, .field-label').filter({ hasText: new RegExp(`^\\s*${escapeRegex(labelText)}\\s*$`, 'i') }).first();
  if (!(await label.isVisible().catch(() => false))) return false;

  // Walk to nearest form-group ancestor, then find the ui-select inside.
  const group = label.locator('xpath=ancestor::*[contains(@class,"form-group") or contains(@class,"row") or contains(@class,"col-")][1]').first();
  const container = (await group.count() > 0
    ? group.locator('[class*="ui-select-container"]').first()
    : label.locator('xpath=following::*[contains(@class,"ui-select-container")][1]').first()
  );
  if (!(await container.isVisible().catch(() => false))) return false;

  // Check if already set.
  const alreadySet = await container.evaluate((el) => el.classList.contains('ng-not-empty') && !el.classList.contains('ng-empty')).catch(() => false);
  if (alreadySet && !value) return true;

  const toggle = container.locator('.ui-select-toggle, .ui-select-match, .btn-default').first();
  if (await toggle.isVisible().catch(() => false)) {
    await toggle.click().catch(async () => await container.click({ force: true }));
  } else {
    await container.click({ force: true });
  }
  await page.waitForTimeout(400);
  const search = page.locator('input.ui-select-search').last();
  if (value && await search.isVisible().catch(() => false)) {
    await search.fill(value);
    await page.waitForTimeout(600);
  }
  let choice = value
    ? page.locator('.ui-select-choices-row').filter({ hasText: new RegExp(escapeRegex(value), 'i') }).first()
    : page.locator('.ui-select-choices-row').first();
  if (!(await choice.isVisible().catch(() => false))) {
    // Clear search if we filtered to nothing, then fall back to first.
    if (value && await search.isVisible().catch(() => false)) {
      await search.fill('');
      await page.waitForTimeout(400);
    }
    choice = page.locator('.ui-select-choices-row').first();
  }
  if (await choice.isVisible().catch(() => false)) {
    await choice.click({ force: true });
    return true;
  }
  return false;
}

/** Select an option in a ui-select by its `name` attribute (more reliable than label-XPath). */
async function selectUiSelectByName(page: Page, name: string, value: string): Promise<boolean> {
  const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
  const container = modal.locator(`[name="${name}"]`).first();
  if (!(await container.isVisible().catch(() => false))) return false;

  // Click the toggle within the container to open the dropdown.
  const toggle = container.locator('.ui-select-toggle, .ui-select-match, .btn-default').first();
  if (await toggle.isVisible().catch(() => false)) {
    await toggle.click();
  } else {
    await container.click();
  }
  await page.waitForTimeout(400);

  // Choices may append to body — search page-wide.
  const search = page.locator('input.ui-select-search').last();
  if (value && await search.isVisible().catch(() => false)) {
    await search.fill(value);
    await page.waitForTimeout(800);
  }
  // Prefer exact-ish match
  let choice = page.locator('.ui-select-choices-row').filter({ hasText: new RegExp(escapeRegex(value), 'i') }).first();
  if (!(await choice.isVisible().catch(() => false))) {
    choice = page.locator('.ui-select-choices-row').first();
  }
  if (await choice.isVisible().catch(() => false)) {
    await choice.click();
    return true;
  }
  return false;
}

async function createUser(page: Page, user: UserToCreate) {
  console.log(`\n=== Creating user: ${user.username} ===`);

  // Fresh navigation + any leftover modal dismissal.
  await page.keyboard.press('Escape').catch(() => {});
  await page.goto(`${ENV.ssSitePath}/system-controls/personel`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('load').catch(() => {});
  await page.waitForTimeout(2_000);

  // Open Add dropdown → New Membership user
  const addBtn = page.locator('button, a').filter({ hasText: /^\s*(Add|New)\s*$/i }).first();
  if (await addBtn.isVisible().catch(() => false)) {
    await addBtn.click();
    await page.waitForTimeout(600);
  }
  const newMembership = page.locator('button, a').filter({ hasText: /New Membership/i }).first();
  const nmVisible = await newMembership.isVisible().catch(() => false);
  if (!nmVisible) {
    console.log(`  ✗ "New Membership user" not visible — skipping ${user.username}`);
    return;
  }
  await newMembership.click({ force: true });
  await page.waitForTimeout(3_000);

  const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
  await expect(modal, 'membership form modal visible').toBeVisible({ timeout: 10_000 });

  // Fill required text fields.
  console.log(`  [fill] User ID = ${user.username}`);
  await fillByLabel(page, 'User ID', user.username, { modal: true });
  console.log(`  [fill] Password = ***`);
  await fillByLabel(page, 'Password', user.password, { modal: true });
  console.log(`  [fill] First Name = ${user.firstName}`);
  await fillByLabel(page, 'First Name', user.firstName, { modal: true });
  console.log(`  [fill] Last Name = ${user.lastName}`);
  await fillByLabel(page, 'Last Name', user.lastName, { modal: true });
  console.log(`  [fill] E-mail = ${user.email}`);
  await fillByLabel(page, 'E-mail', user.email, { modal: true });

  // Hire Date / Date on Job — AngularJS datepickers need type-and-blur to trigger
  // the ng-model $parser. A single .fill() doesn't update the model.
  // Format: the widget renders M/D/YYYY in the US locale — use that.
  const dateNow = new Date();
  const dateStr = `${dateNow.getMonth() + 1}/${dateNow.getDate()}/${dateNow.getFullYear()}`;
  const datePickers = modal.locator('input[name^="datepicker_"]');
  const dpCount = await datePickers.count();
  for (let i = 0; i < Math.min(dpCount, 2); i++) {
    const dp = datePickers.nth(i);
    if (await dp.isVisible().catch(() => false)) {
      // Type the date, then Tab out to blur (triggers ng-model $parser).
      // DO NOT press Escape here — that closes the AngularJS modal.
      await dp.click().catch(() => {});
      await dp.fill('').catch(() => {});
      await dp.type(dateStr, { delay: 20 }).catch(() => {});
      await dp.press('Tab').catch(() => {});
      await page.waitForTimeout(300);
      console.log(`  [fill] Datepicker[${i}] = ${dateStr}`);
    }
  }

  // Status (selStatus native <select>) — pick the first active option.
  const statusSelect = modal.locator('select[name="selStatus"]').first();
  if (await statusSelect.isVisible().catch(() => false)) {
    // Pick the first option that looks "active-like" (Active/Enabled), fallback to index 1.
    const picked = await statusSelect.evaluate((el: HTMLSelectElement) => {
      const opts = Array.from(el.options).filter((o) => !o.disabled && o.value);
      const active = opts.find((o) => /active|enabled|open/i.test(o.textContent ?? ''));
      const chosen = active ?? opts[0];
      if (chosen) {
        el.value = chosen.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return chosen.textContent?.trim() ?? '';
      }
      return '';
    });
    console.log(`  [fill] Status = "${picked}"`);
  }

  // Fill required ui-select fields by label. Names (pickerNNN) change per
  // page load; labels are stable.
  const selectFields: Array<[string, string]> = [
    ['Citizenship', 'USA'],
    ['Primary facility', ''],     // first option
    ['Department', ''],           // first option
    ['Permission profile', user.permissionProfile],
    ['Default Module', 'System Setup'],
    ['Default language', 'English'],
  ];
  for (const [labelText, value] of selectFields) {
    const ok = await selectUiSelectByLabel(page, labelText, value);
    console.log(`  [fill] ${labelText} = ${ok ? (value || 'first') : 'FAIL'}`);
  }

  // Submit
  const submitBtn = modal.locator('button[type="submit"], button:has-text("Submit")').first();
  await expect(submitBtn, 'Submit button visible').toBeVisible({ timeout: 10_000 });
  await submitBtn.click();
  await page.waitForTimeout(3_000);

  // Check result.
  const modalStillOpen = await modal.isVisible().catch(() => false);
  if (!modalStillOpen) {
    console.log(`  ✓ modal closed — user "${user.username}" appears saved`);
    return;
  }

  // Deep error extraction: walk every invalid form control and find its label.
  const invalidFields = await modal.evaluate((root) => {
    const controls = Array.from(root.querySelectorAll('.ng-invalid, input.ng-invalid, select.ng-invalid, [class*="ng-invalid"]'));
    return controls
      .filter((c) => !c.classList.contains('ng-form') && !c.matches('form')) // skip form-level
      .filter((c) => (c as HTMLElement).offsetParent !== null || (c as HTMLElement).tagName === 'INPUT')
      .map((c) => {
        const el = c as HTMLElement;
        // Find nearest preceding label by walking up DOM
        let label = '';
        // 1) id/for match
        const id = el.getAttribute('id');
        if (id) {
          const byFor = root.querySelector(`label[for="${id}"]`);
          if (byFor?.textContent) label = byFor.textContent.trim();
        }
        // 2) ancestor's preceding label
        if (!label) {
          let node: HTMLElement | null = el;
          while (node && !label) {
            const prev = node.previousElementSibling;
            if (prev?.tagName === 'LABEL') { label = prev.textContent?.trim() ?? ''; break; }
            // or check within parent for a label sibling
            const parentLabel = node.parentElement?.querySelector(':scope > label, :scope > .control-label, :scope > .field-label');
            if (parentLabel?.textContent) { label = parentLabel.textContent.trim(); break; }
            node = node.parentElement;
            if (node && (node.classList.contains('form-group') || node.tagName === 'FORM')) break;
          }
        }
        return {
          label: label.slice(0, 80),
          tag: el.tagName.toLowerCase(),
          name: el.getAttribute('name') ?? '',
          ngModel: el.getAttribute('ng-model') ?? '',
          type: (el as HTMLInputElement).type ?? '',
        };
      })
      .filter((f) => f.label || f.name || f.ngModel);
  });

  if (invalidFields.length > 0) {
    console.log(`  ⚠ ${invalidFields.length} invalid field(s):`);
    for (const f of invalidFields.slice(0, 15)) {
      console.log(`    - label="${f.label}" tag=${f.tag} name="${f.name}" ng-model="${f.ngModel}" type="${f.type}"`);
    }
  } else {
    console.log('  · modal still open — no invalid fields found; may be server-side rejection');
  }

  // Dismiss for next iteration.
  const cancelBtn = modal.locator('button:has-text("Cancel"), button.close').first();
  if (await cancelBtn.isVisible().catch(() => false)) {
    await cancelBtn.click();
    await page.waitForTimeout(500);
  }
}

test.describe('Automation user creation (one-off)', () => {
  test.describe.configure({ mode: 'serial' });

  test('log in as isoadmin and create 3 automation users', async ({ page }) => {
    test.setTimeout(600_000);
    await loginAsIsoadmin(page);
    console.log(`\n[create-users] Logged in. Base URL: ${ENV.baseUrl}`);

    for (const user of USERS) {
      try {
        await createUser(page, user);
      } catch (err) {
        console.log(`  ✗ error creating "${user.username}": ${String(err).substring(0, 200)}`);
      }
    }

    console.log('\n[create-users] Done — review per-user status above.');
  });
});
