/**
 * Probe qa-auto upload modal — open it once, dump every visible field/button
 * across all parts. Use to design env-aware fillUploadFormAndSubmit().
 */
import { test } from '@playwright/test';
import { ENV } from '@config/env';

const authProviderHost = new URL(ENV.authProvider).hostname;

test.describe('Probe upload form', () => {
  test('open upload modal and dump full structure', async ({ page }) => {
    test.setTimeout(180_000);

    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    if (page.url().includes(authProviderHost)) {
      await page.locator('#userName').fill(process.env.DQ_USERNAME!);
      await page.locator('#id_password').fill(process.env.DQ_PASSWORD!);
      await page.getByRole('button', { name: /login/i }).click();
      await page.waitForURL((u) => new URL(u).hostname !== authProviderHost, { timeout: 90_000 });
    }
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3_000);

    // Click Upload Document
    const uploadBtn = page.locator('button, a').filter({ hasText: /upload document/i }).first();
    await uploadBtn.click();
    await page.waitForTimeout(3_000);

    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').last();

    // Dump all section headings
    const headings = await modal.evaluate((root) => {
      return Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, [role="heading"]'))
        .map((h) => ({ level: h.getAttribute('aria-level') ?? h.tagName.toLowerCase(), text: (h.textContent ?? '').trim().slice(0, 100) }));
    });
    console.log('\n=== HEADINGS ===');
    for (const h of headings) console.log(`  [${h.level}] ${h.text}`);

    // Dump all labels with their adjacent input/select metadata
    const fieldMap = await modal.evaluate((root) => {
      const labels = Array.from(root.querySelectorAll('label, .control-label, .field-label'));
      return labels.map((l) => {
        const text = (l.textContent ?? '').trim();
        const required = text.includes('*');
        // Find nearest input/select after this label
        let next: Element | null = l.nextElementSibling;
        let attempts = 0;
        let widget: { tag: string; type: string; name: string; uiSelectName: string } | null = null;
        while (next && attempts++ < 10) {
          const inp = next.matches('input, select, textarea')
            ? next
            : next.querySelector('input, select, textarea');
          if (inp) {
            widget = {
              tag: inp.tagName.toLowerCase(),
              type: (inp as HTMLInputElement).type ?? '',
              name: inp.getAttribute('name') ?? '',
              uiSelectName: inp.closest('[class*="ui-select-container"]')?.getAttribute('name') ?? '',
            };
            break;
          }
          const ui = next.matches('[class*="ui-select-container"]') ? next : next.querySelector('[class*="ui-select-container"]');
          if (ui) {
            widget = {
              tag: 'ui-select',
              type: '',
              name: '',
              uiSelectName: ui.getAttribute('name') ?? '',
            };
            break;
          }
          next = next.nextElementSibling;
        }
        return { text: text.slice(0, 80), required, widget };
      });
    });

    console.log('\n=== FIELDS (label → widget) ===');
    for (const f of fieldMap) {
      const w = f.widget ? `${f.widget.tag}[${f.widget.type}] name="${f.widget.name}" ui="${f.widget.uiSelectName}"` : '(none)';
      console.log(`  ${f.required ? '*' : ' '} "${f.text}" → ${w}`);
    }

    // Dump buttons (Save, Next, Submit, etc.)
    const buttons = await modal.evaluate((root) =>
      Array.from(root.querySelectorAll('button')).map((b) => ({
        text: (b.textContent ?? '').trim().slice(0, 40),
        type: (b as HTMLButtonElement).type,
        disabled: (b as HTMLButtonElement).disabled,
      })),
    );
    console.log('\n=== BUTTONS ===');
    for (const b of buttons) console.log(`  [${b.type}${b.disabled ? ' DISABLED' : ''}] "${b.text}"`);
  });
});
