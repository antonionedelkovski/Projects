/**
 * Headless probe — opens "New Membership user" modal, dumps every form field
 * (name/id/type/required/label/placeholder/ng-model), then submits empty to
 * surface validation errors. Output: .probe/personnel-form.json.
 *
 * Goal: identify required fields that the existing fillForm() helper isn't
 * satisfying so we can extend the test suite to actually create users on
 * qa-auto (currently env-skipped — see project_session_status.md 2026-05-07).
 *
 * Run with:
 *   npx playwright test --project=probe-personnel-form
 */
import { test as setup } from '@playwright/test';
import { ENV } from '@config/env';
import { waitForAngular, dismissWhatsNewModal } from '@helpers/waits';
import { writeFileSync, mkdirSync } from 'node:fs';

interface FieldInfo {
  tag: string;
  type: string | null;
  name: string | null;
  id: string | null;
  ngModel: string | null;
  placeholder: string | null;
  required: boolean;
  ngRequired: boolean;
  ngInvalid: boolean;
  visible: boolean;
  disabled: boolean;
  label: string | null;
  options?: string[];
}

setup('probe Personnel Add User form', async ({ page }) => {
  setup.setTimeout(120_000);

  await page.goto(`${ENV.ssSitePath}/system-controls/personel`, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  await dismissWhatsNewModal(page);

  // Open Add modal — the .btn-success on Personnel has the
  // `iq-add-edit-personel-membership-dialog` directive so it opens the
  // membership form directly (no "New Membership" sub-step on qa-auto).
  const addBtn = page.locator('button.btn-success').first();
  await addBtn.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);

  // Locate the modal — prefer the dialog with form inputs over outer wrappers
  const modal = page.locator(
    '.modal.in:has(input, select, textarea), .modal.show:has(input, select, textarea), [role="dialog"]:has(input, select, textarea)',
  ).first();
  await modal.waitFor({ state: 'visible', timeout: 10_000 });

  // ── Pass 1: enumerate every field in the modal ──────────────────────────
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
      const wrap = el.closest('.form-group, .row, label');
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
      const required = el.hasAttribute('required') || el.classList.contains('ng-required');
      const ngRequired = el.getAttribute('ng-required') !== null;
      const ngInvalid = el.classList.contains('ng-invalid');
      const visible = !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      const disabled =
        (inputEl as HTMLInputElement | null)?.disabled === true ||
        el.classList.contains('select2-container-disabled') ||
        el.getAttribute('disabled') !== null;
      const options =
        tag === 'select'
          ? Array.from((el as HTMLSelectElement).options).map((o) => o.text)
          : undefined;
      return {
        tag: isUiSelect ? 'ui-select' : tag,
        type: inputEl?.getAttribute('type') ?? null,
        name: inputEl?.getAttribute('name') ?? el.getAttribute('name'),
        id: el.getAttribute('id'),
        ngModel: el.getAttribute('ng-model'),
        placeholder: inputEl?.getAttribute('placeholder') ?? null,
        required,
        ngRequired,
        ngInvalid,
        visible,
        disabled,
        label: findLabel(el),
        options,
      } as FieldInfo;
    });
  });

  // ── Pass 2: click Save with form empty to trigger validation ────────────
  const saveBtn = page.locator('.modal.in button.btn-primary, .modal.in button:has-text("Save")').first();
  if (await saveBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await saveBtn.click().catch(() => {});
    await waitForAngular(page);
  }

  // ── Pass 3: collect ng-invalid fields after submit ──────────────────────
  const invalidAfterSubmit = await modal.evaluate((root) => {
    return Array.from(root.querySelectorAll<HTMLElement>('.ng-invalid'))
      .filter((el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length))
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        name: el.getAttribute('name'),
        id: el.getAttribute('id'),
        ngModel: el.getAttribute('ng-model'),
        label: (() => {
          const id = el.getAttribute('id');
          if (id) {
            const lf = root.querySelector(`label[for="${id}"]`);
            if (lf) return lf.textContent?.trim();
          }
          return el.closest('.form-group')?.querySelector('label')?.textContent?.trim() ?? null;
        })(),
        classes: el.className,
      }));
  });

  // ── Pass 4: collect any visible error text (toasts, inline errors) ──────
  const errorMessages = await modal.evaluate((root) => {
    return Array.from(
      root.querySelectorAll<HTMLElement>('.help-block, .error-message, .text-danger, [ng-messages]'),
    )
      .filter((el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length))
      .map((el) => el.textContent?.trim())
      .filter((t): t is string => !!t && t.length > 0);
  });

  const out = { fields, invalidAfterSubmit, errorMessages, capturedAt: new Date().toISOString() };
  mkdirSync('.probe', { recursive: true });
  writeFileSync('.probe/personnel-form.json', JSON.stringify(out, null, 2), 'utf-8');
  console.log(`[probe-personnel-form] Wrote ${out.fields.length} fields, ${out.invalidAfterSubmit.length} invalid, ${out.errorMessages.length} errors → .probe/personnel-form.json`);
});
