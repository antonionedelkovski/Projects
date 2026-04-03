import { type Page } from '@playwright/test';
import { SEL } from './selectors';
import { waitForAngular, safeIsVisible } from './waits';

/**
 * Interact with an AngularJS `ui-select` dropdown widget.
 *
 * Strategy:
 * 1. Find `<label>` matching text -> get `for` attribute -> locate container
 * 2. Fallback: find `.ui-select-container` near the label's parent
 * 3. Click `span.ui-select-toggle` to open dropdown
 * 4. Fill `input.ui-select-search` with value
 * 5. Click matching `.ui-select-choices-row`
 * 6. `waitForAngular()` after selection
 *
 * @returns `true` if selection succeeded, `false` if the field was not found.
 */
export async function selectFromUiSelect(
  page: Page,
  label: string,
  value: string,
): Promise<boolean> {
  // Strategy 1: find label -> for attr -> container by ID
  const labelEl = page.locator('label').filter({ hasText: new RegExp(label, 'i') }).first();
  const labelVisible = await safeIsVisible(labelEl, 5_000);

  let container = page.locator('__never__'); // placeholder

  if (labelVisible) {
    const forAttr = await labelEl.getAttribute('for').catch(() => null);
    if (forAttr) {
      // The `for` may point to the ui-select container or an element inside it
      const target = page.locator(`#${forAttr}`);
      const isContainer = await target.evaluate(
        (el) => el.classList.contains('ui-select-container'),
      ).catch(() => false);
      if (isContainer) {
        container = target;
      } else {
        // Check if target is inside a ui-select-container
        const parent = target.locator('xpath=ancestor::*[contains(@class,"ui-select-container")]').first();
        if (await safeIsVisible(parent, 2_000)) {
          container = parent;
        }
      }
    }

    // Strategy 2: find .ui-select-container near the label's parent
    if (!(await safeIsVisible(container, 2_000))) {
      const parentContainer = labelEl.locator('..').locator(SEL.pqUiSelectContainer).first();
      if (await safeIsVisible(parentContainer, 2_000)) {
        container = parentContainer;
      } else {
        // Try grandparent (.form-group typically wraps label + control)
        const gpContainer = labelEl.locator('xpath=ancestor::*[contains(@class,"form-group")]')
          .first()
          .locator(SEL.pqUiSelectContainer)
          .first();
        if (await safeIsVisible(gpContainer, 2_000)) {
          container = gpContainer;
        }
      }
    }
  }

  // Final check: do we have a visible container?
  if (!(await safeIsVisible(container, 3_000))) {
    return false;
  }

  // Click toggle to open the dropdown
  const toggle = container.locator(SEL.pqUiSelectToggle).first();
  if (await safeIsVisible(toggle, 3_000)) {
    await toggle.click();
  } else {
    // Some ui-selects open on container click
    await container.click();
  }

  // Type into the search input
  const searchInput = container.locator(SEL.pqUiSelectSearch).first();
  await searchInput.waitFor({ state: 'visible', timeout: 5_000 });
  await searchInput.fill('');
  await searchInput.pressSequentially(value, { delay: 30 });
  await waitForAngular(page);

  // Wait briefly for choices to appear, then click the first matching row
  const choiceRow = container.locator(SEL.pqUiSelectChoicesRow).first();
  try {
    await choiceRow.waitFor({ state: 'visible', timeout: 10_000 });
    await choiceRow.click();
  } catch {
    // Try page-level choices (some ui-selects append to body)
    const bodyRow = page.locator(SEL.pqUiSelectChoicesRow).first();
    if (await safeIsVisible(bodyRow, 3_000)) {
      await bodyRow.click();
    } else {
      return false;
    }
  }

  await waitForAngular(page);
  return true;
}

/**
 * Discover all ui-select dropdown fields on the current page.
 * Returns the label text associated with each ui-select container.
 */
export async function discoverUiSelectFields(page: Page): Promise<string[]> {
  const containers = page.locator(SEL.pqUiSelectContainer);
  const count = await containers.count();
  const labels: string[] = [];

  for (let i = 0; i < count; i++) {
    const container = containers.nth(i);

    // Try to find associated label via id
    const id = await container.getAttribute('id').catch(() => null);
    if (id) {
      const label = page.locator(`label[for="${id}"]`).first();
      if (await safeIsVisible(label, 1_000)) {
        const text = await label.textContent();
        if (text?.trim()) {
          labels.push(text.trim());
          continue;
        }
      }
    }

    // Try to find label in the same form-group ancestor
    const formGroup = container.locator('xpath=ancestor::*[contains(@class,"form-group")]').first();
    if (await safeIsVisible(formGroup, 1_000)) {
      const label = formGroup.locator('label').first();
      const text = await label.textContent().catch(() => null);
      if (text?.trim()) {
        labels.push(text.trim());
        continue;
      }
    }

    // Try sibling label
    const siblingLabel = container.locator('xpath=preceding-sibling::label').first();
    const siblingText = await siblingLabel.textContent().catch(() => null);
    if (siblingText?.trim()) {
      labels.push(siblingText.trim());
      continue;
    }

    // Fallback: use placeholder text from the toggle
    const toggle = container.locator(SEL.pqUiSelectToggle).first();
    const placeholder = await toggle.textContent().catch(() => null);
    labels.push(placeholder?.trim() || `[ui-select #${i}]`);
  }

  return labels;
}
