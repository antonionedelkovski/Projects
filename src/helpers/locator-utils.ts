import { type Locator, type Page } from '@playwright/test';
import { safeIsVisible } from './waits';

/**
 * Iterate a locator, extract trimmed textContent from each element, and filter empties.
 */
export async function getTextContents(locator: Locator): Promise<string[]> {
  const count = await locator.count();
  const texts: string[] = [];
  for (let i = 0; i < count; i++) {
    const text = (await locator.nth(i).textContent())?.trim() ?? '';
    if (text) texts.push(text);
  }
  return texts;
}

/**
 * Iterate a locator, extract a named attribute from each element, and filter empties.
 */
export async function getAttributes(locator: Locator, attr: string): Promise<string[]> {
  const count = await locator.count();
  const values: string[] = [];
  for (let i = 0; i < count; i++) {
    const value = (await locator.nth(i).getAttribute(attr)) ?? '';
    if (value) values.push(value);
  }
  return values;
}

/**
 * Multi-strategy fallback for reading a metadata field value by label text.
 * Tries table-based (td/th), definition list (dt/dd), and label-based patterns.
 */
export async function getFieldValue(page: Page, label: string): Promise<string> {
  const strategies = [
    page.locator(`td:has-text("${label}") + td`).first(),
    page.locator(`th:has-text("${label}") ~ td`).first(),
    page.locator(`dt:has-text("${label}") + dd`).first(),
    page.locator(`label:has-text("${label}")`).locator('..').locator('span, div, p').first(),
  ];

  for (const loc of strategies) {
    const visible = await safeIsVisible(loc, 2_000);
    if (visible) {
      return (await loc.textContent())?.trim() ?? '';
    }
  }

  // DOM-based fallback: DocuQuest detail pages use div-based label/value pairs
  // where the label (e.g. "Department:") is in one element and the value
  // (e.g. "Information Technology") is in the next sibling element.
  const domValue = await page.evaluate((lbl) => {
    const normalLabel = lbl.toLowerCase().replace(/:$/, '');
    const allEls = document.querySelectorAll(
      '.page-content div, .page-content span, .page-content label, .page-content p',
    );
    for (const el of allEls) {
      // Check own text nodes only (not descendants)
      const ownText = Array.from(el.childNodes)
        .filter(n => n.nodeType === Node.TEXT_NODE)
        .map(n => n.textContent ?? '')
        .join('')
        .trim()
        .replace(/:$/, '')
        .toLowerCase();
      if (ownText !== normalLabel) continue;
      // Found the label — get the next sibling element's text
      const next = el.nextElementSibling;
      if (next) {
        const val = next.textContent?.trim() ?? '';
        if (val && val !== '-') return val;
      }
      // Try parent's next sibling (for wrapped layouts)
      const parentNext = el.parentElement?.nextElementSibling;
      if (parentNext) {
        const val = parentNext.textContent?.trim() ?? '';
        if (val && val !== '-') return val;
      }
    }
    return '';
  }, label).catch(() => '');

  return domValue;
}
