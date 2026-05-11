/**
 * Probe: verify that the 3 automation users can authenticate against the QA env.
 *
 * Run on demand via:
 *   npx playwright test --project=probe-automation-users
 *
 * For each user, this attempts an OIDC login and reports success/failure
 * with the landing URL. Does NOT save any storage state — purely diagnostic.
 *
 * Expected env vars:
 *   DQ_USERNAME / DQ_PASSWORD              → primary (typically automation_admin)
 *   DQ_READER_USERNAME / DQ_READER_PASSWORD
 *   DQ_CONTRIBUTOR_USERNAME / DQ_CONTRIBUTOR_PASSWORD
 */
import { test } from '@playwright/test';
import { ENV } from '@config/env';

const authProviderHost = new URL(ENV.authProvider).hostname;
const baseUrlHost = new URL(ENV.baseUrl).hostname;

interface ProbeResult {
  label: string;
  username: string;
  status: 'pass' | 'fail' | 'skipped';
  detail: string;
}

async function probeUser(
  page: import('@playwright/test').Page,
  label: string,
  username: string | undefined,
  password: string | undefined,
): Promise<ProbeResult> {
  if (!username || !password) {
    return { label, username: username ?? '(unset)', status: 'skipped', detail: 'env vars not set' };
  }
  try {
    await page.context().clearCookies();
    await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});

    const alreadyOnDashboard = page.url().includes('dashboard');
    if (!alreadyOnDashboard) {
      await page.waitForURL(new RegExp(authProviderHost), { timeout: 30_000 });
      await page.locator('#userName').fill(username);
      await page.locator('#id_password').fill(password);
      await page.getByRole('button', { name: /login/i }).click();

      await page.waitForURL((url) => new URL(url).hostname === baseUrlHost, { timeout: 90_000 });
      await page.waitForLoadState('load').catch(() => {});
    }

    const finalUrl = page.url();
    const onDashboard = /dashboard/.test(finalUrl);
    if (onDashboard) {
      return { label, username, status: 'pass', detail: `landed on ${new URL(finalUrl).pathname}` };
    }
    return { label, username, status: 'fail', detail: `unexpected URL: ${finalUrl}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message.split('\n')[0] : String(err);
    return { label, username, status: 'fail', detail: msg };
  }
}

test.describe('Probe automation users', () => {
  test('verify all 3 automation users can authenticate', async ({ browser }) => {
    test.setTimeout(360_000);

    const probes: Array<{ label: string; user?: string; pass?: string }> = [
      {
        label: 'Standard (DQ_USERNAME)',
        user: process.env.DQ_USERNAME,
        pass: process.env.DQ_PASSWORD,
      },
      {
        label: 'Reader (DQ_READER_USERNAME)',
        user: process.env.DQ_READER_USERNAME,
        pass: process.env.DQ_READER_PASSWORD,
      },
      {
        label: 'Contributor (DQ_CONTRIBUTOR_USERNAME)',
        user: process.env.DQ_CONTRIBUTOR_USERNAME,
        pass: process.env.DQ_CONTRIBUTOR_PASSWORD,
      },
    ];

    const results: ProbeResult[] = [];
    for (const p of probes) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        results.push(await probeUser(page, p.label, p.user, p.pass));
      } finally {
        await ctx.close();
      }
    }

    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('AUTOMATION USER PROBE RESULTS');
    console.log('═══════════════════════════════════════════════════════════════');
    for (const r of results) {
      const marker = r.status === 'pass' ? '✓' : r.status === 'fail' ? '✗' : '–';
      console.log(`  ${marker} ${r.label.padEnd(40)} (${r.username}): ${r.status.toUpperCase()} — ${r.detail}`);
    }
    console.log('═══════════════════════════════════════════════════════════════\n');

    const failed = results.filter((r) => r.status === 'fail');
    if (failed.length > 0) {
      throw new Error(
        `${failed.length} user(s) failed to authenticate: ${failed
          .map((f) => `${f.label} (${f.username})`)
          .join(', ')}`,
      );
    }

    const skipped = results.filter((r) => r.status === 'skipped');
    if (skipped.length > 0) {
      console.log(
        `WARNING: ${skipped.length} probe(s) skipped — set the env vars in .env to test all users.`,
      );
    }
  });
});
