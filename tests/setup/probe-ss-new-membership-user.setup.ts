import { test as setup } from '@playwright/test';
import { dismissWhatsNewModal, waitForAngular } from '@helpers/waits';
import fs from 'fs';
import path from 'path';

/**
 * Auto-probe SS New Membership user form:
 *  1. Navigate to SS All Personnel
 *  2. Click "New Membership user" button
 *  3. Wait for form to appear
 *  4. Dump all input/select/ui-select fields + labels + ng-model
 *
 * Run: RUN_PROBES=1 npx playwright test --headed --project=probe-ss-new-membership-user
 */

setup('probe SS New Membership user form', async ({ page }) => {
  setup.setTimeout(120_000);

  await page.goto('https://qa-auto.intellaquest.com/isoquest/sites/qa-auto/system-controls/personel');
  await dismissWhatsNewModal(page);
  await waitForAngular(page);

  // Click "New Membership user"
  const btn = page.locator('button:has-text("New Membership user")').first();
  await btn.waitFor({ state: 'visible', timeout: 15_000 });
  console.log('[probe] Found "New Membership user" button, clicking...');
  await btn.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  await page.waitForTimeout(2_000);

  // Capture form
  const dump = await page.evaluate(() => {
    // Look for modal or form that appeared
    const root = document.querySelector('.modal.in, .modal.show, [role="dialog"]')
      ?? document.querySelector('form.ng-pristine, form.ng-dirty, form')
      ?? document.body;

    const fields: Array<Record<string, unknown>> = [];
    const inputs = root.querySelectorAll('input, select, textarea, ui-select');
    for (const el of inputs) {
      const e = el as HTMLElement;
      const isSearch = el.getAttribute('type') === 'search';
      if (isSearch) continue; // skip ui-select internal search inputs
      // Find associated label
      let labelText = '';
      const id = (el as HTMLInputElement).id;
      if (id) {
        const lbl = document.querySelector(`label[for="${id}"]`);
        labelText = lbl?.textContent?.trim() ?? '';
      }
      if (!labelText) {
        // Look up the closest row/form-group label
        const parent = el.closest('.form-group, .row, .col-md-6, .col-md-4, .col-sm-6, td');
        labelText = parent?.querySelector('label')?.textContent?.trim() ?? '';
      }
      fields.push({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type'),
        name: el.getAttribute('name'),
        id: el.getAttribute('id'),
        ngModel: el.getAttribute('ng-model'),
        placeholder: el.getAttribute('placeholder'),
        required: el.hasAttribute('required'),
        ngRequired: el.getAttribute('ng-required') === 'true' || el.classList.contains('ng-invalid-required'),
        visible: !!(e.offsetParent || e.tagName === 'SELECT'),
        label: labelText.slice(0, 80),
      });
    }
    const buttons: Array<{ text: string; classes: string }> = [];
    for (const b of root.querySelectorAll('button, a.btn')) {
      const t = (b.textContent ?? '').trim();
      if (t.length > 0 && t.length < 60) {
        buttons.push({ text: t, classes: b.getAttribute('class') ?? '' });
      }
    }
    return {
      fields,
      buttons,
      rootTag: root.tagName.toLowerCase(),
      rootClass: root.getAttribute('class') ?? '',
      url: window.location.href,
    };
  });

  const outDir = path.resolve('.probe');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'ss-new-membership-user.json');
  fs.writeFileSync(outFile, JSON.stringify(dump, null, 2));

  await page.screenshot({ path: path.join(outDir, 'ss-new-membership-user.png'), fullPage: true }).catch(() => {});

  console.log(`[probe] URL after click: ${dump.url}`);
  console.log(`[probe] Root: <${dump.rootTag} class="${dump.rootClass.slice(0, 60)}...">`);
  console.log(`[probe] Captured ${dump.fields.length} fields, ${dump.buttons.length} buttons`);
  console.log(`[probe] Visible required fields:`);
  for (const f of dump.fields) {
    if (f.visible && (f.required || f.ngRequired)) {
      console.log(`    label="${f.label}" tag=${f.tag} type=${f.type ?? ''} ng-model=${f.ngModel ?? ''}`);
    }
  }
  console.log(`[probe] Buttons:`);
  for (const b of dump.buttons) {
    console.log(`    "${b.text}" — ${b.classes.slice(0, 60)}`);
  }
  console.log(`[probe] Output: ${outFile}`);

  await page.waitForTimeout(3_000);
});
