import { test as setup } from '@playwright/test';
import { waitForAngular, safeIsVisible, dismissWhatsNewModal } from '@helpers/waits';
import { ENV } from '@config/env';
import * as fs from 'fs';

const BASE_URL = 'https://qa-auto.intellaquest.com';
const ADMIN_USER = 'automation_admin';
const ADMIN_PASS = 'Asd123!@#';
const ISO_USER = 'isoadmin';
const ISO_PASS = 'AljsRnCtV4qcQv5KFfHwj*1';

async function loginAs(page: import('@playwright/test').Page, username: string, password: string) {
  await page.goto(`${BASE_URL}${ENV.dashboardPath}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});
  const loginForm = page.locator('#userName, input[name="Username"]').first();
  if (await safeIsVisible(loginForm, 10_000)) {
    await loginForm.fill(username);
    await page.locator('#id_password, input[name="Password"], input[type="password"]').first().fill(password);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForURL(
      (url) => url.hostname === new URL(BASE_URL).hostname && !url.pathname.includes('signin-oidc'),
      { timeout: 90_000 },
    );
    await page.waitForLoadState('load').catch(() => {});
  }
  await waitForAngular(page);
  console.log(`  Logged in as ${username} → ${page.url()}`);
}

function getSite(url: string): string {
  return url.match(/\/sites\/([^/]+)\//)?.[1] ?? 'qa-auto';
}

// ─── PROBE: dump permission profile HTML to find the right selector ───────────
setup('PROBE: dump All Apps Admin profile HTML', async ({ page }) => {
  setup.setTimeout(120_000);
  await loginAs(page, ADMIN_USER, ADMIN_PASS);
  await dismissWhatsNewModal(page);

  const site = getSite(page.url());
  const permUrl = `${BASE_URL}/isoquest/sites/${site}/system-controls/permission-profiles`;
  await page.goto(permUrl, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  // eslint-disable-next-line no-restricted-syntax -- AP-OK: AngularJS ng-table render
  await page.waitForTimeout(2000);
  await waitForAngular(page);

  // Click first profile (All Apps Admin)
  const firstRow = page.locator('tr[ng-repeat]').first();
  const editBtn = firstRow.locator('a, button').filter({ hasText: /edit/i }).first();
  if (await safeIsVisible(editBtn, 2_000)) {
    await editBtn.click();
  } else {
    await firstRow.locator('td a').first().click();
  }
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  // eslint-disable-next-line no-restricted-syntax -- AP-OK: wait for AngularJS permissions tree to render
  await page.waitForTimeout(3000);
  await waitForAngular(page);

  console.log(`  Profile edit URL: ${page.url()}`);
  await page.screenshot({ path: 'runs/probe-profile-edit.png', fullPage: true });

  // Dump permission section HTML (not entire page — too large)
  const permSection = page.locator('.portlet, .panel, [ng-repeat*="permission"], [ng-repeat*="module"]').first();
  const html = await permSection.innerHTML().catch(() => 'not found');
  fs.writeFileSync('runs/probe-profile-html.txt', html.slice(0, 50_000));
  console.log(`  HTML dumped to runs/probe-profile-html.txt (${html.length} chars)`);

  // Also try evaluating the AngularJS scope to find permission structure
  const scopeData = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ng = (window as any).angular;
    if (!ng) return 'no angular';
    // Find first element with ng-repeat that mentions permission
    const els = document.querySelectorAll('[ng-repeat]');
    const result: string[] = [];
    for (const el of Array.from(els).slice(0, 5)) {
      result.push(`ng-repeat="${el.getAttribute('ng-repeat')}" text="${el.textContent?.trim().slice(0, 100)}"`);
    }
    return result.join('\n');
  });
  console.log(`  ng-repeat elements:\n${scopeData}`);

  // Try to find labels with actual text (wait for Angular to interpolate)
  const allLabels = await page.locator('label').allTextContents();
  const nonEmpty = allLabels.filter(t => t.trim().length > 0).slice(0, 50);
  console.log(`  Label texts (${nonEmpty.length}):`);
  nonEmpty.forEach((t, i) => console.log(`    [${i}] "${t.trim().slice(0, 80)}"`));
});

// ─── FIX: Permission profiles — use JS eval to find and toggle permission ─────
setup('FIX: enable Add Personnel via AngularJS scope', async ({ page }) => {
  setup.setTimeout(300_000);
  await loginAs(page, ADMIN_USER, ADMIN_PASS);
  await dismissWhatsNewModal(page);

  const site = getSite(page.url());
  const permUrl = `${BASE_URL}/isoquest/sites/${site}/system-controls/permission-profiles`;
  await page.goto(permUrl, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  // eslint-disable-next-line no-restricted-syntax -- AP-OK: AngularJS ng-table render
  await page.waitForTimeout(2000);
  await waitForAngular(page);

  const rows = page.locator('tr[ng-repeat]');
  const rowCount = await rows.count();
  console.log(`  ${rowCount} profiles found`);

  for (let i = 0; i < rowCount; i++) {
    const freshRows = page.locator('tr[ng-repeat]');
    const row = freshRows.nth(i);
    const nameText = await row.locator('td').first().textContent().catch(() => `Profile ${i}`);
    console.log(`\n  ═══ "${nameText?.trim()}" ═══`);

    try {
    const editBtn = row.locator('a, button').filter({ hasText: /edit/i }).first();
    if (await safeIsVisible(editBtn, 1_000)) {
      await editBtn.click();
    } else {
      await row.locator('td a').first().click();
    }
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    // eslint-disable-next-line no-restricted-syntax -- AP-OK: wait for permissions tree to render all labels
    await page.waitForTimeout(3000);
    await waitForAngular(page);

    // Use the stable DOM id for the PQ Administrator checkbox
    const pqAdminCb = page.locator('#PeopleQuestAdministrator');
    const cbExists = (await pqAdminCb.count()) > 0;
    if (!cbExists) {
      console.log(`  #PeopleQuestAdministrator not found — skipping`);
    } else {
      const isChecked = await pqAdminCb.evaluate(el => (el as HTMLInputElement).checked);
      const isDisabled = await pqAdminCb.evaluate(el => (el as HTMLInputElement).disabled);
      console.log(`  PQAdmin: checked=${isChecked} disabled=${isDisabled}`);

      if (isChecked) {
        console.log(`  ✓ PeopleQuest Administrator already checked`);
      } else {
        if (isDisabled) {
          // PQ module is "No" — call onSelectModule via the AngularJS $rootScope walk.
          // jQuery Uniform hides radios so DOM clicks don't trigger ng-change; the
          // injector API works even with debugInfoEnabled(false) on qa-auto.
          const enableResult = await page.evaluate(() => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const ng = (window as any).angular;
            if (!ng) return 'no angular';
            const injEl = document.querySelector('[ng-app]') ?? document.body;
            const $injector = ng.element(injEl).injector();
            if (!$injector) return 'no injector';
            const $rootScope = $injector.get('$rootScope') as Record<string, unknown>;

            // Walk the scope tree to find the permission-edit controller scope
            // (must have BOTH availableModules AND isRoleAllowed)
            function findScope(scope: Record<string, unknown> | null, depth: number): Record<string, unknown> | null {
              if (!scope || depth > 20) return null;
              if (Array.isArray(scope['availableModules']) && typeof scope['isRoleAllowed'] === 'function') return scope;
              const child = findScope(scope['$$childHead'] as Record<string, unknown> | null, depth + 1);
              if (child) return child;
              return findScope(scope['$$nextSibling'] as Record<string, unknown> | null, depth + 1);
            }

            const ctrlScope = findScope($rootScope, 0);
            if (!ctrlScope) {
              // Debug: find a scope with just availableModules to see what keys it has
              const findAnyScope = (scope: Record<string, unknown> | null, depth: number): Record<string, unknown> | null => {
                if (!scope || depth > 20) return null;
                if (Array.isArray(scope['availableModules'])) return scope;
                const child = findAnyScope(scope['$$childHead'] as Record<string, unknown> | null, depth + 1);
                if (child) return child;
                return findAnyScope(scope['$$nextSibling'] as Record<string, unknown> | null, depth + 1);
              };
              const anyScope = findAnyScope($rootScope, 0);
              const keys = anyScope ? Object.keys(anyScope).filter(k => !k.startsWith('$')).slice(0, 10) : [];
              return `controller scope not found. nearest scope keys: ${keys.join(', ')}`;
            }

            const modules = ctrlScope['availableModules'] as Array<Record<string, unknown>>;
            const pqMod = modules.find(m => /PeopleQuest/i.test(String(m['Name'] ?? m['ModuleName'] ?? '')));
            if (!pqMod) return `PQ module not found (modules: ${modules.map(m => m['Name'] ?? m['ModuleName']).join(', ')})`;

            const modId = pqMod['Id'];
            const onSelect = ctrlScope['onSelectModule'] as ((id: unknown, val: boolean) => void) | undefined;
            if (!onSelect) return 'onSelectModule not in scope';

            // ModuleRoles is an array of plain strings e.g. "PeopleQuestAdministrator"
            const pqRoles = pqMod['ModuleRoles'] as Array<unknown> | undefined;
            const pqAdminRole = pqRoles?.find(r =>
              typeof r === 'string'
                ? /Administrator/i.test(r)
                : /Administrator/i.test(String((r as Record<string, unknown>)['Name'] ?? (r as Record<string, unknown>)['Value'] ?? ''))
            );

            // Check isRoleAllowed with the found role
            const isAllowed = ctrlScope['isRoleAllowed'] as ((role: unknown) => boolean) | undefined;
            const allowedResult = isAllowed && pqAdminRole !== undefined ? isAllowed(pqAdminRole) : `fn=${typeof isAllowed} role=${pqAdminRole}`;

            const selMods = ctrlScope['selectedModules'] as Record<string, string | boolean>;
            const selModsValue = selMods[String(modId)];
            const roleType = typeof pqAdminRole;
            const roleVal = JSON.stringify(pqAdminRole)?.slice(0, 50);

            return `PQ: modId=${modId} selMods=${JSON.stringify(selModsValue)} isAllowed=${allowedResult} roleType=${roleType} roleVal=${roleVal} rolesLen=${pqRoles?.length ?? 'undef'}`;
          });
          console.log(`  enableResult: ${enableResult}`);
          await waitForAngular(page);
          // eslint-disable-next-line no-restricted-syntax -- AP-OK: wait for AngularJS to re-evaluate ng-disabled on role checkboxes
          await page.waitForTimeout(500);
          await waitForAngular(page);

          const stillDisabled = await pqAdminCb.evaluate(el => (el as HTMLInputElement).disabled);
          console.log(`  after module enable: disabled=${stillDisabled}`);
        }

        // Click the role checkbox using force (jQuery Uniform wraps the input)
        await pqAdminCb.click({ force: true });
        await waitForAngular(page);
        const nowChecked = await pqAdminCb.evaluate(el => (el as HTMLInputElement).checked);
        console.log(`  after role click: checked=${nowChecked}`);
      }
    }

    // Save
    const saveBtn = page.locator('button[type="submit"], button').filter({ hasText: /save/i }).first();
    if (await safeIsVisible(saveBtn, 2_000)) {
      await saveBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      console.log(`  Saved`);
    }
    } catch (profileErr) {
      console.log(`  Profile ${i} error: ${profileErr instanceof Error ? profileErr.message.split('\n')[0] : String(profileErr)}`);
    }

    await page.goto(permUrl, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    // eslint-disable-next-line no-restricted-syntax -- AP-OK: AngularJS ng-table needs settle time
    await page.waitForTimeout(1500);
    await waitForAngular(page);
  }

  await page.screenshot({ path: 'runs/fix-perm-done.png' });
});

// ─── FIX: Advance stuck E2E-SEED-* Draft docs ────────────────────────────────
setup('FIX: advance E2E-SEED-* Draft docs to Issued', async ({ page }) => {
  setup.setTimeout(300_000);
  await loginAs(page, ISO_USER, ISO_PASS);
  await dismissWhatsNewModal(page);

  const site = getSite(page.url());
  const dashUrl = `${BASE_URL}/docuquest/sites/${site}/dashboard`;
  await page.goto(dashUrl, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  await dismissWhatsNewModal(page);

  // eslint-disable-next-line no-restricted-syntax -- AP-OK: wait for AngularJS dashboard portlets to fully render
  await page.waitForTimeout(5000);
  await waitForAngular(page);
  await page.screenshot({ path: 'runs/fix-seed-dashboard.png', fullPage: true });
  console.log(`  Dashboard screenshot → runs/fix-seed-dashboard.png`);

  // Collect E2E-SEED-* hrefs from dashboard (My Draft Documents section)
  const hrefs = new Set<string>();

  // Documents on the DQ dashboard are plain table rows (tbody tr), not anchor links.
  // DataTableComponent uses clickRowByText which clicks the row directly.
  // Collect all E2E-SEED-* row texts from the "My Draft Documents" portlet.
  const seedRowTexts: string[] = [];

  // Diagnose: print all section headings on the page
  const sectionHeadings = page.locator('div.page-content').locator('h3, h4, [class*="portlet-title"], [class*="heading"]');
  const headingCount = await sectionHeadings.count();
  console.log(`  Section headings on page (${headingCount}):`);
  for (let h = 0; h < Math.min(headingCount, 10); h++) {
    const ht = (await sectionHeadings.nth(h).textContent())?.trim();
    console.log(`    [${h}] "${ht?.slice(0, 60)}"`);
  }

  // Use case-insensitive regex match for the section heading
  const draftSection = page
    .locator('div.page-content div:has(table.ng-table)')
    .filter({ has: page.getByText(/my draft documents/i) })
    .locator('table.ng-table')
    .first();

  const draftRows = draftSection.locator('tbody tr').filter({ hasText: /E2E-SEED-/i });
  const draftCount = await draftRows.count();
  console.log(`  "My Draft Documents" E2E-SEED-* rows: ${draftCount}`);

  for (let i = 0; i < draftCount; i++) {
    const text = (await draftRows.nth(i).textContent())?.trim() ?? '';
    console.log(`  [${i}] "${text.slice(0, 80)}"`);
    seedRowTexts.push(text);
  }

  // Also check all rows on the page in case the portlet doesn't render all drafts
  const allSeedRows = page.locator('tbody tr').filter({ hasText: /E2E-SEED-/i });
  const allCount = await allSeedRows.count();
  console.log(`  All E2E-SEED-* rows on page: ${allCount}`);

  // Click each Draft seed row and issue the document
  for (let i = 0; i < draftCount; i++) {
    // Re-locate rows after each navigation back to dashboard
    await page.goto(dashUrl, { waitUntil: 'domcontentloaded' });
    await waitForAngular(page);
    // eslint-disable-next-line no-restricted-syntax -- AP-OK: wait for AngularJS dashboard tables to render
    await page.waitForTimeout(3000);
    await waitForAngular(page);

    const freshSection = page
      .locator('div.page-content div:has(table.ng-table)')
      .filter({ has: page.getByText('My Draft Documents', { exact: false }) })
      .locator('table.ng-table')
      .first();
    const freshRows = freshSection.locator('tbody tr').filter({ hasText: /E2E-SEED-/i });
    const freshCount = await freshRows.count();
    if (freshCount === 0) {
      console.log(`  No more E2E-SEED-* draft rows after ${i} advances`);
      break;
    }

    const row = freshRows.first();
    const rowText = (await row.textContent())?.trim() ?? '';
    console.log(`\n  Processing row: "${rowText.slice(0, 80)}"`);
    await row.click();
    await page.waitForLoadState('domcontentloaded');
    await waitForAngular(page);
    // eslint-disable-next-line no-restricted-syntax -- AP-OK: wait for doc detail page to render action buttons
    await page.waitForTimeout(1000);
    console.log(`  Navigated to: ${page.url()}`);

    const submitBtn = page
      .locator('button, a')
      .filter({ hasText: /Submit for Approval|Issue Document|Issue Now/i })
      .first();
    if (await safeIsVisible(submitBtn, 5_000)) {
      const txt = await submitBtn.textContent();
      console.log(`  Clicking: "${txt?.trim()}"`);
      await submitBtn.click();
      await waitForAngular(page);
      // eslint-disable-next-line no-restricted-syntax -- AP-OK: modal animation settle
      await page.waitForTimeout(500);
      const confirmBtn = page
        .locator('.modal button, [uib-modal-window] button, button')
        .filter({ hasText: /confirm|yes|ok/i })
        .first();
      if (await safeIsVisible(confirmBtn, 3_000)) {
        await confirmBtn.click();
        await waitForAngular(page);
      }
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      // eslint-disable-next-line no-restricted-syntax -- AP-OK: settle after issue action
      await page.waitForTimeout(1000);
      console.log(`  Done → ${page.url()}`);
    } else {
      console.log(`  No submit/issue button found — may be in non-Draft state already`);
    }
  }

  await page.screenshot({ path: 'runs/fix-seed-final.png' });
  console.log(`\n  Processed ${hrefs.size} E2E-SEED-* docs — runs/fix-seed-final.png`);
});
