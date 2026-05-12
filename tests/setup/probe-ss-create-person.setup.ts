import { test as setup } from '@playwright/test';
import { dismissWhatsNewModal } from '@helpers/waits';
import fs from 'fs';
import path from 'path';

/**
 * One-off probe: open SS → All Personnel and pause for human to click "Add".
 * After the human clicks the button that opens the Create-Person form,
 * dumps the resulting form DOM to .probe/ss-create-person-form.json.
 *
 * Run: RUN_PROBES=1 npx playwright test --headed tests/setup/probe-ss-create-person.setup.ts --project=probe-ss-create-person
 */

setup('probe SS Create Person form', async ({ page }) => {
  setup.setTimeout(600_000);

  await page.goto('https://qa-auto.intellaquest.com/isoquest/sites/qa-auto/system-controls/personel');
  await dismissWhatsNewModal(page);

  console.log('\n========================================');
  console.log('  Browser is now open on All Personnel page.');
  console.log('  Please:');
  console.log('   1. Click the button that opens "Create Person"');
  console.log('   2. Once the form is visible, leave it open');
  console.log('   3. The probe will dump the form fields automatically in 90 seconds');
  console.log('   4. Or close the browser to skip');
  console.log('========================================\n');

  // Wait for the human to click. We poll for a visible modal/form with input
  // fields (signature of a "create" form vs a list).
  let formAppeared = false;
  for (let i = 0; i < 90; i++) {
    const modal = page.locator('.modal.in:visible, .modal.show:visible, [role="dialog"]:visible').first();
    const formInModal = modal.locator('input[type="text"], input[type="email"]:visible').first();
    const visible = await formInModal.isVisible({ timeout: 1000 }).catch(() => false);
    if (visible) {
      formAppeared = true;
      console.log(`[probe] Form detected after ${i+1}s — capturing in 3s...`);
      await page.waitForTimeout(3_000);
      break;
    }
  }

  if (!formAppeared) {
    console.log('[probe] No form detected within 90s — taking a screenshot anyway.');
  }

  // Capture all fields in any visible modal
  const dump = await page.evaluate(() => {
    const modal = document.querySelector('.modal.in, .modal.show, [role="dialog"]');
    const root: Element = modal ?? document.body;
    const fields: Array<Record<string, unknown>> = [];
    const inputs = root.querySelectorAll('input, select, textarea, ui-select');
    for (const el of inputs) {
      const e = el as HTMLElement;
      // Skip search/hidden helpers inside ui-select
      const isSearch = el.getAttribute('type') === 'search';
      if (isSearch && !el.getAttribute('ng-model')?.includes('searchUser')) continue;
      const labelEl = el.closest('div')?.querySelector('label')
        ?? document.querySelector(`label[for="${(el as HTMLInputElement).id}"]`);
      const labelText = labelEl?.textContent?.trim() ?? '';
      const visible = !!(e.offsetParent || e.tagName === 'SELECT');
      fields.push({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type'),
        name: el.getAttribute('name'),
        id: el.getAttribute('id'),
        placeholder: el.getAttribute('placeholder'),
        ngModel: el.getAttribute('ng-model'),
        required: el.hasAttribute('required'),
        ngRequired: el.getAttribute('ng-required') === 'true' || el.classList.contains('ng-invalid-required'),
        visible,
        label: labelText.slice(0, 80),
      });
    }
    // Also list buttons present in the modal
    const buttons: Array<{ text: string; classes: string }> = [];
    for (const b of root.querySelectorAll('button, a.btn')) {
      const t = (b.textContent ?? '').trim();
      if (t.length > 0 && t.length < 60) {
        buttons.push({ text: t, classes: b.getAttribute('class') ?? '' });
      }
    }
    return { fields, buttons, modalClass: modal?.getAttribute('class') ?? '(no modal)' };
  });

  const outDir = path.resolve('.probe');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'ss-create-person-form.json');
  fs.writeFileSync(outFile, JSON.stringify(dump, null, 2));

  // Also take a screenshot
  await page.screenshot({ path: path.join(outDir, 'ss-create-person-form.png'), fullPage: true }).catch(() => {});

  console.log(`[probe] Wrote ${dump.fields.length} fields, ${dump.buttons.length} buttons → ${outFile}`);
  console.log(`[probe] Modal class: ${dump.modalClass}`);
  console.log(`[probe] Buttons: ${dump.buttons.map((b) => `"${b.text}"`).join(', ')}`);
  console.log(`[probe] Screenshot: .probe/ss-create-person-form.png`);

  // Pause an extra moment so the human can close the window cleanly.
  await page.waitForTimeout(2_000);
});
