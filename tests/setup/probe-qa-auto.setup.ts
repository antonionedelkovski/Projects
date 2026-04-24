/**
 * Probe qa-auto tenant — log in as isoadmin, dump dashboard URL, sidebar links,
 * and any link that looks like a user-admin route. Use this to discover the
 * correct path before running create-automation-users.setup.ts.
 *
 * Run:
 *   npx playwright test --project=probe-qa-auto --headed
 */
import { test } from '@playwright/test';
import { ENV } from '@config/env';

const authProviderHost = new URL(ENV.authProvider).hostname;

test.describe('Probe qa-auto', () => {
  test('land on base URL, dump navigation', async ({ page }) => {
    test.setTimeout(120_000);

    await page.goto(ENV.baseUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});

    if (page.url().includes(authProviderHost)) {
      const username = process.env.DQ_ADMIN_USERNAME || process.env.DQ_USERNAME;
      const password = process.env.DQ_ADMIN_PASSWORD || process.env.DQ_PASSWORD;
      if (!username || !password) throw new Error('Missing DQ_ADMIN_USERNAME/PASSWORD');
      await page.locator('#userName').fill(username);
      await page.locator('#id_password').fill(password);
      await page.getByRole('button', { name: /login/i }).click();
      await page.waitForURL((u) => new URL(u).hostname !== authProviderHost, { timeout: 90_000 });
      await page.waitForLoadState('domcontentloaded');
    }

    await page.waitForTimeout(3_000);
    console.log(`\n[probe] Final URL after login: ${page.url()}`);

    // Dump all link hrefs on the page
    const links = await page.evaluate(() => {
      const anchors = Array.from(document.querySelectorAll('a[href]'));
      return anchors
        .map((a) => ({
          text: (a.textContent ?? '').trim().slice(0, 60),
          href: (a as HTMLAnchorElement).getAttribute('href') ?? '',
        }))
        .filter((l) => l.href && !l.href.startsWith('javascript:') && l.href !== '#')
        .slice(0, 200);
    });

    console.log(`\n[probe] Found ${links.length} links on dashboard:`);
    for (const l of links) {
      console.log(`  ${l.text.padEnd(60)} → ${l.href}`);
    }

    // Filter for user/admin-related
    const userLinks = links.filter((l) =>
      /user|personel|personnel|admin|profile|member/i.test(l.text + ' ' + l.href),
    );
    console.log(`\n[probe] User/admin-related links (${userLinks.length}):`);
    for (const l of userLinks) {
      console.log(`  ${l.text.padEnd(60)} → ${l.href}`);
    }

    await page.screenshot({ path: 'temp/qa-auto-dashboard.png', fullPage: true });
    console.log(`\n[probe] Full-page screenshot: temp/qa-auto-dashboard.png`);
  });
});
