import { test as setup, expect } from '@playwright/test';
import { ENV } from '@config/env';

const AUTH_FILE = '.auth/user.json';
const ADMIN_AUTH_FILE = '.auth/admin.json';

const authProviderHost = new URL(ENV.authProvider).hostname;
const baseUrlHost = new URL(ENV.baseUrl).hostname;

/**
 * Fill the STS login form and submit.
 */
async function fillLoginForm(
  page: import('@playwright/test').Page,
  username: string,
  password: string,
) {
  const usernameInput = page.locator('#userName');
  const passwordInput = page.locator('#id_password');
  await usernameInput.waitFor({ state: 'visible', timeout: 15_000 });
  await passwordInput.waitFor({ state: 'visible', timeout: 15_000 });

  await usernameInput.fill(username);
  await passwordInput.fill(password);
  await page.getByRole('button', { name: /login/i }).click();
}

/**
 * Wait for the OIDC redirect chain to land on the portal.
 */
async function waitForPortalRedirect(page: import('@playwright/test').Page) {
  // Use hostname check — regex on the full URL falsely matches the ReturnUrl query param.
  await page.waitForURL((url) => new URL(url).hostname === baseUrlHost, {
    timeout: 90_000,
  });
  // Wait for the full redirect chain to settle (signin-oidc → dashboard)
  await page.waitForLoadState('load').catch(() => {});
  await page
    .waitForURL((u) => !u.pathname.includes('signin-oidc'), { timeout: 15_000 })
    .catch(() => {});
}

/**
 * Global auth setup — runs ONCE before any browser project.
 */
setup('authenticate via OIDC login', async ({ page }) => {
  // Retry the entire auth flow up to 2 times — OIDC redirects are inherently flaky
  // (network timeouts, stale cookies, identity provider intermittent errors).
  const MAX_RETRIES = 2;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      // Avoid networkidle — OIDC servers often have long-polling/analytics that
      // prevent idle from resolving. Instead, wait for the URL to settle.
      await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});

      const alreadyOnDashboard = page.url().includes('dashboard');

      if (!alreadyOnDashboard) {
        await page.waitForURL(new RegExp(authProviderHost), { timeout: 30_000 });
        await page.waitForLoadState('domcontentloaded');

        const username = process.env.DQ_USERNAME;
        const password = process.env.DQ_PASSWORD;

        if (!username || !password) {
          throw new Error(
            'DQ_USERNAME and DQ_PASSWORD environment variables must be set. ' +
              'Copy .env.example to .env and fill in your credentials.',
          );
        }

        await fillLoginForm(page, username, password);
        await waitForPortalRedirect(page);
      }

      await page.waitForLoadState('domcontentloaded');
      await expect(page).toHaveURL(/dashboard/, { timeout: 15_000 });
      await page.context().storageState({ path: AUTH_FILE });
      return; // Success — exit retry loop
    } catch (err) {
      if (attempt === MAX_RETRIES) throw err;
      console.log(`[auth-setup] Attempt ${attempt} failed, retrying...`);
      // Clear cookies and retry from scratch
      await page.context().clearCookies();
    }
  }
});

/**
 * Admin auth setup — runs ONCE, saves separate admin storage state.
 * Skipped if DQ_ADMIN_USERNAME is not configured or equals the standard user.
 */
setup('authenticate admin via OIDC login', async ({ page }) => {
  setup.setTimeout(120_000);
  const adminUsername = process.env.DQ_ADMIN_USERNAME;
  const adminPassword = process.env.DQ_ADMIN_PASSWORD;

  // Skip if admin credentials are not configured or same as standard user
  if (!adminUsername || !adminPassword || adminUsername === process.env.DQ_USERNAME) {
    const fs = await import('fs');
    if (fs.existsSync(AUTH_FILE)) {
      fs.copyFileSync(AUTH_FILE, ADMIN_AUTH_FILE);
    }
    return;
  }

  const MAX_RETRIES = 2;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});

      const alreadyOnDashboard = page.url().includes('dashboard');

      if (!alreadyOnDashboard) {
        await page.waitForURL(new RegExp(authProviderHost), { timeout: 30_000 });
        await page.waitForLoadState('domcontentloaded');

        await fillLoginForm(page, adminUsername, adminPassword);
        await waitForPortalRedirect(page);
      }

      await page.waitForLoadState('domcontentloaded');
      await expect(page).toHaveURL(/dashboard/, { timeout: 15_000 });
      await page.context().storageState({ path: ADMIN_AUTH_FILE });
      return;
    } catch (err) {
      if (attempt === MAX_RETRIES) throw err;
      console.log(`[auth-setup] Admin attempt ${attempt} failed, retrying...`);
      await page.context().clearCookies();
    }
  }
});
