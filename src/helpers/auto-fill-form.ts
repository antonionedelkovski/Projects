import { type Locator, type Page } from '@playwright/test';
import { safeIsVisible, waitForAngular } from './waits';
import { selectFromUiSelect } from './ui-select';

/**
 * Auto-fill every visible required field inside a form scope with safe defaults.
 *
 * Targets the "Form did not close — env requires fields not specified in test" failure
 * pattern: a lifecycle test fills its known fields, but qa-auto has additional required
 * fields the test author didn't anticipate. Calling this before submitting fills the rest.
 *
 * Scope: pass a modal/form Locator. Defaults to the active modal on the page.
 *
 * Returns the number of fields filled (for logging).
 */
export interface AutoFillOptions {
  /** Default text for required text inputs / textareas. */
  textDefault?: string;
  /** Default number for required number inputs. */
  numberDefault?: number;
  /** Default date for required date inputs (ISO yyyy-mm-dd). */
  dateDefault?: string;
  /** Map of label → value overrides for specific fields. */
  overrides?: Record<string, string>;
  /** Skip fields whose label matches this regex. */
  skipLabels?: RegExp;
}

export interface AutoFillResult {
  filled: string[];
  detected: string[];
  skipped: string[];
}

export async function autoFillRequiredFields(
  page: Page,
  scope?: Locator,
  opts: AutoFillOptions = {},
): Promise<number> {
  const result = await autoFillRequiredFieldsDetailed(page, scope, opts);
  return result.filled.length;
}

export async function autoFillRequiredFieldsDetailed(
  page: Page,
  scope?: Locator,
  opts: AutoFillOptions = {},
): Promise<AutoFillResult> {
  const root =
    scope ??
    page.locator('.modal.in, .modal.show, [role="dialog"], form, [aria-modal="true"]').last();

  const result: AutoFillResult = { filled: [], detected: [], skipped: [] };

  if (!(await safeIsVisible(root, 3_000))) return result;

  // Two passes catch conditional fields that become required only after the first pass.
  for (let pass = 0; pass < 2; pass++) {
    const passFilled = await fillOnce(page, root, opts, result);
    await waitForAngular(page);
    if (passFilled === 0) break;
  }

  return result;
}

async function fillOnce(
  page: Page,
  root: Locator,
  opts: AutoFillOptions,
  result: AutoFillResult,
): Promise<number> {
  const textDefault = opts.textDefault ?? 'E2E';
  const numberDefault = opts.numberDefault ?? 1;
  const dateDefault = opts.dateDefault ?? new Date().toISOString().slice(0, 10);
  const overrides = opts.overrides ?? {};
  const skipLabels = opts.skipLabels;

  const schema = await captureRequiredFields(root);
  let filledThisPass = 0;

  for (const field of schema) {
    if (!result.detected.includes(field.label)) result.detected.push(field.label);

    if (skipLabels && skipLabels.test(field.label)) {
      if (!result.skipped.includes(field.label)) result.skipped.push(field.label);
      continue;
    }
    if (result.filled.includes(field.label)) continue;
    if (field.alreadyFilled) {
      if (!result.filled.includes(field.label)) result.filled.push(field.label);
      continue;
    }

    const value = overrides[field.label];

    try {
      if (field.kind === 'ui-select') {
        const chosen = await pickFirstUiSelectChoice(root, field.label, value);
        if (chosen) {
          result.filled.push(field.label);
          filledThisPass++;
        } else if (!result.skipped.includes(field.label)) {
          result.skipped.push(field.label);
        }
        continue;
      }

      const control = root.locator(field.selector).first();
      if (!(await safeIsVisible(control, 1_500))) {
        if (!result.skipped.includes(field.label)) result.skipped.push(field.label);
        continue;
      }

      switch (field.kind) {
        case 'select': {
          if (value) {
            await control.selectOption({ label: value }).catch(() => control.selectOption(value));
          } else {
            await control.selectOption({ index: 1 }).catch(() => {});
          }
          break;
        }
        case 'date':
          await control.fill(value ?? dateDefault);
          break;
        case 'number':
          await control.fill(String(value ?? numberDefault));
          break;
        case 'textarea':
        case 'text':
        default:
          await control.fill(value ?? textDefault);
          break;
      }
      result.filled.push(field.label);
      filledThisPass++;
    } catch {
      if (!result.skipped.includes(field.label)) result.skipped.push(field.label);
    }
  }

  return filledThisPass;
}

interface FieldDescriptor {
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'ui-select';
  selector: string;
  alreadyFilled: boolean;
}

async function captureRequiredFields(root: Locator): Promise<FieldDescriptor[]> {
  return root.evaluate((el) => {
    const out: FieldDescriptor[] = [];
    const seenSelectors = new Set<string>();

    function controlSelector(c: Element): string {
      const id = c.getAttribute('id');
      if (id) return `#${CSS.escape(id)}`;
      const name = c.getAttribute('name');
      if (name) return `${c.tagName.toLowerCase()}[name="${CSS.escape(name)}"]`;
      const ngModel = c.getAttribute('ng-model');
      if (ngModel) return `[ng-model="${CSS.escape(ngModel)}"]`;
      return '';
    }

    function isRequired(label: HTMLElement, control: Element | null): boolean {
      if ((label.textContent ?? '').trim().endsWith('*')) return true;
      if (label.classList.contains('required')) return true;
      if (!control) return false;
      if (control.hasAttribute('required')) return true;
      if (control.getAttribute('aria-required') === 'true') return true;
      if (control.getAttribute('ng-required') === 'true') return true;
      return false;
    }

    function isFilled(c: Element): boolean {
      if (c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement) {
        return c.value.trim().length > 0;
      }
      if (c instanceof HTMLSelectElement) {
        return c.value.trim().length > 0 && c.selectedIndex > 0;
      }
      if (c.classList.contains('ui-select-container')) {
        // A ui-select shows the chosen value inside .ui-select-match (non-placeholder span).
        const match = c.querySelector('.ui-select-match');
        if (!match) return false;
        // Placeholder element typically has class "ui-select-placeholder" or is shown when empty.
        const placeholderEl = match.querySelector('.ui-select-placeholder, .ng-hide');
        const visibleText = (match.textContent ?? '').trim();
        if (!visibleText) return false;
        // If placeholder is visible AND its text equals the match text, the field is empty.
        const placeholderText = (placeholderEl?.textContent ?? '').trim();
        if (placeholderText && placeholderText === visibleText) return false;
        return true;
      }
      return false;
    }

    function findLabelFor(control: Element): string {
      const id = control.getAttribute('id');
      if (id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        const t = (lbl?.textContent ?? '').trim().replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ');
        if (t) return t;
      }
      // Walk up ancestors for a form-group containing a label
      let parent: Element | null = control.parentElement;
      let depth = 0;
      while (parent && depth++ < 6) {
        if (parent.classList.contains('form-group') || parent.tagName === 'FIELDSET') {
          const lbl = parent.querySelector('label, .control-label, .field-label');
          const t = (lbl?.textContent ?? '').trim().replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ');
          if (t) return t;
        }
        parent = parent.parentElement;
      }
      // Fallback: preceding-sibling label, placeholder, aria-label
      const sibling = control.previousElementSibling;
      if (sibling?.tagName === 'LABEL') {
        const t = (sibling.textContent ?? '').trim().replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ');
        if (t) return t;
      }
      const placeholder = control.getAttribute('placeholder');
      if (placeholder) return placeholder.trim();
      const ariaLabel = control.getAttribute('aria-label');
      if (ariaLabel) return ariaLabel.trim();
      const ngModel = control.getAttribute('ng-model');
      if (ngModel) return `[${ngModel}]`;
      return '';
    }

    function pushField(control: Element, labelText: string): void {
      if (!labelText || labelText.length > 80) return;

      let kind: FieldDescriptor['kind'] = 'text';
      let selector = controlSelector(control);

      if (control.classList.contains('ui-select-container')) {
        kind = 'ui-select';
        selector = selector || '.ui-select-container';
      } else if (control instanceof HTMLSelectElement) {
        kind = 'select';
      } else if (control instanceof HTMLTextAreaElement) {
        kind = 'textarea';
      } else if (control instanceof HTMLInputElement) {
        const t = (control.type || 'text').toLowerCase();
        if (t === 'number') kind = 'number';
        else if (t === 'date' || t === 'datetime-local') kind = 'date';
        else if (t === 'hidden' || t === 'checkbox' || t === 'radio' || t === 'file') return;
        else kind = 'text';
      } else {
        return;
      }

      if (!selector || seenSelectors.has(selector)) return;
      seenSelectors.add(selector);

      out.push({
        label: labelText,
        kind,
        selector,
        alreadyFilled: isFilled(control),
      });
    }

    // Strategy 1: label-driven discovery (works when labels end with `*` or controls have required attrs).
    const labels = Array.from(el.querySelectorAll('label, .control-label, .field-label'));
    for (const label of labels) {
      const lbl = label as HTMLElement;
      const labelText = (lbl.textContent ?? '').trim().replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ');
      if (!labelText || labelText.length > 80) continue;
      if (!lbl.offsetParent) continue;

      const forAttr = lbl.getAttribute('for');
      let control: Element | null = null;
      if (forAttr) control = document.getElementById(forAttr);
      if (!control) {
        const sibling = lbl.parentElement?.querySelector(
          'input, textarea, select, .ui-select-container',
        );
        if (sibling) control = sibling;
      }
      if (!control) continue;
      if (!isRequired(lbl, control)) continue;

      pushField(control, labelText);
    }

    // Strategy 2: AngularJS .ng-invalid-required — Angular adds this class when a required
    // control is empty AND has been touched. Catches forms that don't mark labels with `*`.
    const ngInvalid = Array.from(
      el.querySelectorAll('.ng-invalid-required, .ng-invalid.ng-required'),
    );
    for (const control of ngInvalid) {
      const ctrl = control as Element;
      if (!(ctrl as HTMLElement).offsetParent) continue;
      if (ctrl instanceof HTMLInputElement) {
        const t = (ctrl.type || 'text').toLowerCase();
        if (t === 'hidden' || t === 'checkbox' || t === 'radio' || t === 'file') continue;
      }
      const labelText = findLabelFor(ctrl);
      pushField(ctrl, labelText);
    }

    // Strategy 3: attribute-based discovery. Angular's .ng-invalid-required only appears
    // after a field is touched/blurred, so untouched-but-required fields are missed by
    // Strategy 2. This catches them via [required] / [ng-required] attrs regardless of
    // validation state.
    const attrRequired = Array.from(
      el.querySelectorAll(
        'input[required], textarea[required], select[required], ' +
          'input[ng-required], textarea[ng-required], select[ng-required], ' +
          '[ng-required="true"], [aria-required="true"]',
      ),
    );
    for (const control of attrRequired) {
      const ctrl = control as Element;
      if (!(ctrl as HTMLElement).offsetParent) continue;
      // Skip ng-required="false" / falsey values
      const ngReq = ctrl.getAttribute('ng-required');
      if (ngReq === 'false' || ngReq === '0') continue;
      if (ctrl instanceof HTMLInputElement) {
        const t = (ctrl.type || 'text').toLowerCase();
        if (t === 'hidden' || t === 'checkbox' || t === 'radio' || t === 'file') continue;
      }
      const labelText = findLabelFor(ctrl);
      pushField(ctrl, labelText);
    }

    // Strategy 4: ui-select containers that wrap a [ng-required] inner element.
    const uiSelectRequired = Array.from(el.querySelectorAll('.ui-select-container'));
    for (const container of uiSelectRequired) {
      if (!(container as HTMLElement).offsetParent) continue;
      const inner = container.querySelector('[required], [ng-required]:not([ng-required="false"]), [aria-required="true"]');
      const cls = container.className;
      const isRequired = !!inner || /\bng-(invalid-)?required\b/.test(cls);
      if (!isRequired) continue;
      const labelText = findLabelFor(container);
      pushField(container, labelText);
    }

    return out;
  });
}

async function pickFirstUiSelectChoice(
  scope: Locator,
  label: string,
  value: string | undefined,
): Promise<boolean> {
  // Delegate to the project's proven ui-select helper. It locates the container by
  // label (via for/id, form-group ancestor, or sibling label) and handles toggle +
  // search + choice click. Passing an empty value selects the first available choice.
  return selectFromUiSelect(scope.page(), label, value ?? '');
}
