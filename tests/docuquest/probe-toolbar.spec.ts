import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular } from '@helpers/waits';
import fs from 'fs';
import path from 'path';

/**
 * Probe — dumps the Document Detail page's action toolbar HTML for an
 * Issued document so we can identify the right selectors for Preview /
 * Download / Comment / etc.
 *
 * Tagged @probe-toolbar — opt-in only, doesn't run in default suites.
 * Run via: npx playwright test --project=docuquest --grep @probe-toolbar
 *
 * Output: writes a structured dump to .test-data/toolbar-probe.json with:
 *  - All buttons visible on the detail page (text + class + parent)
 *  - All anchor tags with href patterns matching documents/preview/download
 *  - The action-bar container's outerHTML (truncated)
 *  - Icon classes used (fa-* / svg)
 */
test.describe('@probe-toolbar Document Detail Toolbar Probe', () => {
  test('dump action-toolbar HTML on an Issued document', async ({
    dashboardPage,
    documentDetailPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);

    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const issued = dashboardPage.issuedDataTable;
    expect(await issued.hasData(), 'Issued table needs at least one doc to probe').toBe(true);
    await issued.clickFirstRow();
    await page.waitForLoadState('networkidle');
    await documentDetailPage.expectLoaded();
    await waitForAngular(page);

    const dump = await page.evaluate(() => {
      function truncate(s: string, n: number): string {
        return s.length > n ? s.slice(0, n) + '…' : s;
      }
      function visible(el: Element): boolean {
        const e = el as HTMLElement;
        if (e.offsetParent !== null) return true;
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }

      const actionContainerCandidates = [
        '.theme-page-heading',
        '.page-content > .row:first-child',
        '.document-actions',
        '.detail-actions',
        '.action-bar',
        '.btn-toolbar',
        '[class*="action"]',
      ];
      const containerHits: { selector: string; html: string }[] = [];
      for (const sel of actionContainerCandidates) {
        const els = Array.from(document.querySelectorAll(sel)).filter(visible);
        for (const el of els.slice(0, 2)) {
          containerHits.push({ selector: sel, html: truncate(el.outerHTML, 800) });
        }
      }

      // Every visible button + anchor in the top half of the page
      const interactive = Array.from(document.querySelectorAll('button, a')).filter(visible);
      const buttons: Array<{
        tag: string; text: string; classes: string; href?: string;
        ngClick?: string; iconClasses?: string; parent?: string;
      }> = [];
      for (const el of interactive) {
        const tag = el.tagName;
        const text = (el.textContent ?? '').trim();
        const classes = (el.className || '').toString().slice(0, 80);
        const href = (el as HTMLAnchorElement).href;
        const ngClick = el.getAttribute('ng-click') ?? undefined;
        const iconEl = el.querySelector('i, span[class*="fa"], svg');
        const iconClasses = iconEl ? (iconEl.className || '').toString().slice(0, 60) : undefined;
        const parent = el.parentElement
          ? (el.parentElement.className || el.parentElement.tagName).toString().slice(0, 60)
          : undefined;
        buttons.push({
          tag, text: text.slice(0, 80), classes,
          ...(href ? { href: truncate(href, 120) } : {}),
          ...(ngClick ? { ngClick: truncate(ngClick, 80) } : {}),
          ...(iconClasses ? { iconClasses } : {}),
          ...(parent ? { parent } : {}),
        });
      }

      // Look specifically for Preview / Download / Comment text matches
      const lookups = ['Preview', 'Download', 'Comment', 'Submit', 'Approve', 'Issue', 'Archive', 'Edit', 'Revise'];
      const matches: Record<string, Array<{ tag: string; classes: string; ngClick?: string }>> = {};
      for (const word of lookups) {
        const re = new RegExp(`\\b${word}\\b`, 'i');
        matches[word] = buttons
          .filter((b) => re.test(b.text))
          .slice(0, 5)
          .map((b) => ({ tag: b.tag, classes: b.classes, ngClick: b.ngClick }));
      }

      return {
        url: window.location.href,
        containerHits,
        buttonCount: buttons.length,
        matches,
        topButtons: buttons.slice(0, 30),
      };
    });

    fs.mkdirSync('.test-data', { recursive: true });
    const outPath = path.resolve('.test-data/toolbar-probe.json');
    fs.writeFileSync(outPath, JSON.stringify(dump, null, 2));
    console.log(`[probe-toolbar] Wrote ${outPath}`);
    console.log(`[probe-toolbar] Found ${dump.buttonCount} interactive elements`);
    console.log(`[probe-toolbar] Word matches: ${JSON.stringify(
      Object.fromEntries(Object.entries(dump.matches).map(([k, v]) => [k, v.length])),
    )}`);

    // Now click the Download dropdown to expose its menu, dump the menu items.
    const downloadToggle = page.locator('button.dropdown-toggle:has-text("Download")').first();
    if (await downloadToggle.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await downloadToggle.click();
      await page.waitForTimeout(500);
      const menuDump = await page.evaluate(() => {
        function vis(el: Element): boolean {
          const e = el as HTMLElement;
          if (e.offsetParent !== null) return true;
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }
        const menus = Array.from(document.querySelectorAll('ul.dropdown-menu, [role="menu"]')).filter(vis);
        return menus.slice(0, 3).map((m) => {
          const items = Array.from(m.querySelectorAll('a, button, li'))
            .filter(vis)
            .slice(0, 10)
            .map((el) => ({
              tag: el.tagName,
              text: (el.textContent ?? '').trim().slice(0, 60),
              href: (el as HTMLAnchorElement).href ? (el as HTMLAnchorElement).href.slice(0, 120) : undefined,
              ngClick: el.getAttribute('ng-click') ?? undefined,
              classes: (el.className || '').toString().slice(0, 80),
            }));
          return { menuClass: (m.className || '').toString().slice(0, 60), items };
        });
      });
      const menuPath = path.resolve('.test-data/download-menu-probe.json');
      fs.writeFileSync(menuPath, JSON.stringify(menuDump, null, 2));
      console.log(`[probe-toolbar] Wrote ${menuPath}`);
    } else {
      console.log('[probe-toolbar] Download toggle not visible — skipping menu probe');
    }
  });

  test('dump dashboard search dropdown for common terms', async ({
    dashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.lifecycle);
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
    await waitForAngular(page);

    const terms = ['policy', 'pol', 'E2E', 'Seed', 'Lifecycle', 'a'];
    const searchResults: Record<string, { count: number; sample: string[] }> = {};

    for (const term of terms) {
      await dashboardPage.search(term);
      await page.waitForTimeout(800);
      const choices = page.locator('.ui-select-choices-row');
      const count = await choices.count().catch(() => 0);
      const sample: string[] = [];
      for (let i = 0; i < Math.min(count, 5); i++) {
        const t = await choices.nth(i).textContent().catch(() => '');
        if (t) sample.push(t.trim().slice(0, 80));
      }
      searchResults[term] = { count, sample };
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(300);
    }

    const outPath = path.resolve('.test-data/search-probe.json');
    fs.writeFileSync(outPath, JSON.stringify(searchResults, null, 2));
    console.log(`[search-probe] Wrote ${outPath}`);
    for (const [t, r] of Object.entries(searchResults)) {
      console.log(`[search-probe] "${t}" => ${r.count} results`);
    }
  });
});
