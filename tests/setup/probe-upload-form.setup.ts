/**
 * Probe qa-auto upload modal — open it, scroll through ALL parts, capture
 * the entire form structure (all required fields across Part 1, 2, 3).
 */
import { test } from '@playwright/test';
import { ENV } from '@config/env';

const authProviderHost = new URL(ENV.authProvider).hostname;

test.describe('Probe upload form (all parts)', () => {
  test('capture full modal structure including scrolled content', async ({ page }) => {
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

    const uploadBtn = page.locator('button, a').filter({ hasText: /upload document/i }).first();
    await uploadBtn.click();
    await page.waitForTimeout(3_000);

    const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').last();

    // Scroll modal body fully and capture every label seen across the scroll positions.
    const allFieldsAcrossScroll = await modal.evaluate((root) => {
      const body = root.querySelector('.modal-body, .modal-content') as HTMLElement | null;
      const seenLabels = new Set<string>();
      const out: Array<{
        partHeading: string;
        labelText: string;
        required: boolean;
        widget: string;
      }> = [];
      let currentPart = '';

      function captureCurrentView() {
        // Capture all visible part-headings
        for (const h of Array.from(root.querySelectorAll('h3, h4, h5'))) {
          const txt = (h.textContent ?? '').trim();
          if (/Part \d/i.test(txt)) currentPart = txt;
        }
        // Capture all visible labels
        for (const l of Array.from(root.querySelectorAll('label, .control-label, .field-label'))) {
          const text = (l.textContent ?? '').trim();
          if (!text || text.length > 80 || seenLabels.has(text)) continue;
          if (!(l as HTMLElement).offsetParent) continue;
          seenLabels.add(text);
          // Find adjacent widget
          let widget = '(unknown)';
          let next: Element | null = l.nextElementSibling;
          let attempts = 0;
          while (next && attempts++ < 6) {
            const w =
              next.matches('input, select, textarea')
                ? next
                : next.querySelector('input, select, textarea, [class*="ui-select-container"]');
            if (w) {
              const tag = w.tagName.toLowerCase();
              const type = (w as HTMLInputElement).type ?? '';
              const name = w.getAttribute('name') ?? '';
              const ng = w.getAttribute('ng-model') ?? '';
              const ui = w.classList.contains('ui-select-container')
                ? `ui-select name="${w.getAttribute('name') ?? ''}"`
                : '';
              widget = ui || `${tag}[${type}] name="${name}" ng-model="${ng}"`;
              break;
            }
            next = next.nextElementSibling;
          }
          out.push({ partHeading: currentPart, labelText: text, required: text.includes('*'), widget });
        }
      }

      if (!body) {
        captureCurrentView();
        return out;
      }
      // Scroll through body
      const scrollHeight = body.scrollHeight;
      const step = body.clientHeight * 0.6;
      for (let pos = 0; pos <= scrollHeight; pos += step) {
        body.scrollTop = pos;
        captureCurrentView();
      }
      body.scrollTop = scrollHeight;
      captureCurrentView();
      return out;
    });

    // Group by part
    const grouped: Record<string, typeof allFieldsAcrossScroll> = {};
    for (const f of allFieldsAcrossScroll) {
      const key = f.partHeading || '(no part heading)';
      grouped[key] ??= [];
      grouped[key].push(f);
    }

    console.log('\n=== UPLOAD MODAL FULL STRUCTURE ===');
    for (const [part, fields] of Object.entries(grouped)) {
      console.log(`\n  ${part}:`);
      for (const f of fields) {
        console.log(`    ${f.required ? '*' : ' '} "${f.labelText.replace(/\s+/g, ' ').trim()}" → ${f.widget}`);
      }
    }
    console.log(`\nTotal labels captured: ${allFieldsAcrossScroll.length}`);
  });
});
