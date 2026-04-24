/**
 * Headed probe — opens "New Membership user" modal and waits 3 minutes so
 * the user can inspect the form (red asterisks, tooltips) and tell Claude
 * which fields are required.
 *
 * Run with:
 *   npx playwright test --project=probe-user-form --headed
 */
import { test } from '@playwright/test';
import { ENV } from '@config/env';

const authProviderHost = new URL(ENV.authProvider).hostname;

test.describe('Probe user form (headed)', () => {
  test('open modal and pause for inspection', async ({ page }) => {
    test.setTimeout(300_000);

    await page.goto(`${ENV.ssSitePath}/system-controls/personel`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('load').catch(() => {});
    if (page.url().includes(authProviderHost)) {
      await page.locator('#userName').fill(process.env.DQ_ADMIN_USERNAME!);
      await page.locator('#id_password').fill(process.env.DQ_ADMIN_PASSWORD!);
      await page.getByRole('button', { name: /login/i }).click();
      await page.waitForURL((u) => new URL(u).hostname !== authProviderHost, { timeout: 90_000 });
    }
    await page.waitForTimeout(3_000);

    const addBtn = page.locator('button, a').filter({ hasText: /^\s*(Add|New)\s*$/i }).first();
    if (await addBtn.isVisible().catch(() => false)) {
      await addBtn.click();
      await page.waitForTimeout(500);
    }
    const newMembership = page.locator('button, a').filter({ hasText: /New Membership/i }).first();
    await newMembership.click();
    await page.waitForTimeout(2_500);

    console.log('\n========================================');
    console.log('  MODAL IS OPEN. Inspect for 3 minutes.');
    console.log('  - Look for red asterisks (*) next to field labels.');
    console.log('  - Note which fields are required.');
    console.log('  - You can ALSO click Submit now with an empty form');
    console.log('    so the validation highlights every required field.');
    console.log('========================================\n');

    // Hold the page open for 3 minutes so you can inspect.
    await page.waitForTimeout(180_000);
  });
});
