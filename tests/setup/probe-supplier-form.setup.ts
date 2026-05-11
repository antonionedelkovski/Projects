/**
 * Headless probe — opens the Supplier Add modal, dumps every form field,
 * then submits empty to surface required fields. Output: .probe/supplier-form.json.
 *
 * Goal: identify the minimum required ui-selects so the SS supplier tests
 * can fill them without timing out on every AJAX dropdown.
 *
 * Run with:
 *   npx playwright test --project=probe-supplier-form
 */
import { test as setup } from '@playwright/test';
import { waitForAngular } from '@helpers/waits';
import { SSNavigationPage } from '@pages/system-setup/ss-navigation.page';
import { writeFileSync, mkdirSync } from 'node:fs';

setup('probe Supplier Add form', async ({ page }) => {
  setup.setTimeout(120_000);

  // Suppliers is a 3-level navigation: System Controls → Suppliers → Suppliers.
  // Re-use the same nav helper the SS suite uses so we hit the same DOM path.
  const nav = new SSNavigationPage(page);
  await nav.navigateToDashboard();
  await nav.navigateToSubSubItem('System Controls', 'Suppliers', 'Suppliers');
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);
  await page.waitForLoadState('networkidle').catch(() => {});

  // Click Add
  const addBtn = page.locator('button.btn-success').first();
  await addBtn.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);

  const modal = page.locator(
    '.modal.in:has(input, select, textarea), .modal.show:has(input, select, textarea), [role="dialog"]:has(input, select, textarea)',
  ).first();
  await modal.waitFor({ state: 'visible', timeout: 10_000 });

  // Fill name only (mimic skipUiSelects=true), then submit, then capture invalid fields
  const nameInput = modal.locator('input[name*="name" i], input[name*="title" i]').first();
  if (await nameInput.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await nameInput.fill(`E2E-Probe-Supplier-${Date.now()}`);
  }
  await waitForAngular(page);

  const fields = await modal.evaluate((root) => {
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('input, select, textarea, .ui-select-container'),
    );
    const findLabel = (el: HTMLElement): string | null => {
      const id = el.getAttribute('id');
      if (id) {
        const labelFor = root.querySelector(`label[for="${id}"]`);
        if (labelFor) return labelFor.textContent?.trim() ?? null;
      }
      const wrap = el.closest('.form-group, .row');
      if (wrap) {
        const lbl = wrap.querySelector('label');
        if (lbl) return lbl.textContent?.trim() ?? null;
      }
      return null;
    };
    return els.map((el) => {
      const tag = el.tagName.toLowerCase();
      const isUiSelect = el.classList.contains('ui-select-container');
      const inputEl = isUiSelect ? null : (el as HTMLInputElement);
      return {
        tag: isUiSelect ? 'ui-select' : tag,
        type: inputEl?.getAttribute('type') ?? null,
        name: inputEl?.getAttribute('name') ?? el.getAttribute('name'),
        ngModel: el.getAttribute('ng-model'),
        label: findLabel(el),
        required: el.hasAttribute('required'),
        ngRequired: el.getAttribute('ng-required') !== null,
        ngInvalid: el.classList.contains('ng-invalid'),
        visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
        disabled:
          (inputEl as HTMLInputElement | null)?.disabled === true ||
          el.classList.contains('select2-container-disabled') ||
          el.getAttribute('disabled') !== null,
      };
    });
  });

  // Submit empty (with name filled) to trigger validation
  const saveBtn = modal.locator('button.btn-primary, button:has-text("Save")').first();
  if (await saveBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await saveBtn.click().catch(() => {});
    await waitForAngular(page);
  }

  const invalidAfterSubmit = await modal.evaluate((root) => {
    return Array.from(root.querySelectorAll<HTMLElement>('.ng-invalid'))
      .filter((el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length))
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        name: el.getAttribute('name'),
        ngModel: el.getAttribute('ng-model'),
        label: (() => {
          const id = el.getAttribute('id');
          if (id) {
            const lf = root.querySelector(`label[for="${id}"]`);
            if (lf) return lf.textContent?.trim();
          }
          return el.closest('.form-group')?.querySelector('label')?.textContent?.trim() ?? null;
        })(),
        classes: el.className.slice(0, 200),
      }));
  });

  const out = { fields, invalidAfterSubmit, capturedAt: new Date().toISOString() };
  mkdirSync('.probe', { recursive: true });
  writeFileSync('.probe/supplier-form.json', JSON.stringify(out, null, 2), 'utf-8');
  console.log(`[probe-supplier-form] Wrote ${out.fields.length} fields, ${out.invalidAfterSubmit.length} invalid → .probe/supplier-form.json`);
});
