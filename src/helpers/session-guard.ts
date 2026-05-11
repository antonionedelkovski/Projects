import type { Page } from '@playwright/test';
import { ENV } from '@config/env';
import { getRoleCredentials, getRoleCredentialsWithFallback, type UserRole } from '@config/test-users';

const OIDC_LOGIN_HOST = new URL(ENV.authProvider).hostname;
const BASE_URL_HOST = new URL(ENV.baseUrl).hostname;

/** Roles that have their own browser-context fixtures and storage-state files. */
type SessionRole = 'user' | 'admin' | 'reader' | 'contributor';

type SessionGuardOptions = {
  role?: SessionRole;
  storageStatePath?: string;
};

const DEFAULT_STORAGE_BY_ROLE: Record<SessionRole, string> = {
  user: '.auth/user.json',
  admin: '.auth/admin.json',
  reader: '.auth/reader.json',
  contributor: '.auth/contributor.json',
};

/** Map session-guard's local role names to the canonical UserRole names in test-users.ts. */
const SESSION_TO_USER_ROLE: Record<SessionRole, UserRole> = {
  user: 'standard',
  admin: 'admin',
  reader: 'reader',
  contributor: 'contributor',
};

/**
 * Returns true if the page is currently on the OIDC login page
 * (i.e. the session expired and the server redirected to the identity provider).
 */
export function isOidcLoginRedirect(page: Page): boolean {
  try {
    const url = new URL(page.url());
    return url.hostname === OIDC_LOGIN_HOST && url.pathname.startsWith('/Account/Login');
  } catch {
    return false;
  }
}

/**
 * Performs an inline OIDC login on the current page and saves
 * the refreshed cookies back to the storage state file.
 */
export async function reauthenticate(
  page: Page,
  opts: SessionGuardOptions = {},
): Promise<void> {
  const role = opts.role ?? 'user';
  const storageStatePath = opts.storageStatePath ?? DEFAULT_STORAGE_BY_ROLE[role];
  const userRole = SESSION_TO_USER_ROLE[role];

  // Admin re-auth tolerates falling back to standard-user creds (matches the
  // existing storage-state fallback in fixtures: when DQ_ADMIN_USERNAME isn't set,
  // admin.json is copied from user.json by auth-setup, so admin == standard).
  // Reader/contributor re-auth must NOT fall back — that would silently mask
  // permission-test failures by re-authing as the standard user.
  let username: string | undefined;
  let password: string | undefined;
  if (role === 'admin') {
    ({ username, password } = getRoleCredentialsWithFallback(userRole));
  } else {
    ({ username, password } = getRoleCredentials(userRole));
  }

  if (!username || !password) {
    throw new Error(
      `[session-guard] Cannot re-authenticate (${role}): credentials not set in env vars. ` +
        `Re-auth as ${role} requires its role-specific env vars — falling back to standard-user ` +
        `creds would mask permission-test failures.`,
    );
  }

  console.log(`[session-guard] Session expired — re-authenticating as ${role}...`);

  // Wait for the login form to be ready
  await page.waitForLoadState('domcontentloaded');
  const userInput = page.locator('#userName');
  const passInput = page.locator('#id_password');
  await userInput.waitFor({ state: 'visible', timeout: 15_000 });
  await passInput.waitFor({ state: 'visible', timeout: 15_000 });

  await userInput.fill(username);
  await passInput.fill(password);
  await page.getByRole('button', { name: /login/i }).click();

  // Wait for the OIDC callback to redirect back to the portal.
  // Use hostname check — regex on full URL falsely matches ReturnUrl query param.
  await page.waitForURL((url) => new URL(url).hostname === BASE_URL_HOST, {
    timeout: 90_000,
  });

  // Wait for the full redirect chain to settle (callback → signin-oidc → final destination).
  // The callback page may do a JS redirect, so wait for load + URL to leave the callback path.
  await page.waitForLoadState('load').catch(() => {});
  await page.waitForURL((u) => !u.pathname.includes('signin-oidc'), { timeout: 15_000 }).catch(() => {});
  await page.waitForLoadState('domcontentloaded').catch(() => {});

  // Persist refreshed cookies so other workers/contexts pick them up
  await page.context().storageState({ path: storageStatePath });

  console.log(`[session-guard] Re-authentication complete — cookies saved to ${storageStatePath}`);
}

/**
 * Wraps `page.goto()` with a post-navigation check: if the OIDC server
 * redirected to the login page (session expired), it re-authenticates
 * transparently and retries the navigation.
 *
 * Skips installation if the context has no cookies (intentionally
 * unauthenticated tests like login tests that use empty storageState).
 *
 * Install once per page via an auto-fixture — zero changes to test files.
 */
export async function installSessionGuard(
  page: Page,
  opts: SessionGuardOptions = {},
): Promise<void> {
  // If the context was created with empty storageState (no cookies),
  // this is an intentionally unauthenticated test — don't install the guard.
  const initialCookies = await page.context().cookies();
  if (initialCookies.length === 0) {
    return;
  }

  const originalGoto = page.goto.bind(page);

  // qa-auto sporadically returns HTTP 5xx / aborts the frame during navigation.
  // One blip on a serial-describe's first test cascades into 10+ skipped
  // siblings (mode: 'serial', retries: 0). Retry once on these transient
  // network classes — backed off enough for the WAF/server to recover.
  const isTransientNavError = (msg: string): boolean =>
    msg.includes('ERR_HTTP_RESPONSE_CODE_FAILURE') ||
    msg.includes('ERR_ABORTED') ||
    msg.includes('ERR_TIMED_OUT') ||
    msg.includes('ERR_NETWORK_CHANGED') ||
    msg.includes('ERR_CONNECTION_RESET') ||
    msg.includes('frame was detached');

  const gotoWithTransientRetry = async (
    url: string,
    options?: Parameters<Page['goto']>[1],
  ) => {
    try {
      return await originalGoto(url, options);
    } catch (err) {
      const msg = String(err);
      if (!isTransientNavError(msg)) throw err;
      console.warn(`[session-guard] Transient nav error for ${url} — retrying once. (${msg.split('\n')[0]})`);
      await page.waitForTimeout(1_500);
      return await originalGoto(url, options);
    }
  };

  page.goto = async function guardedGoto(
    url: string,
    options?: Parameters<Page['goto']>[1],
  ) {
    let response;
    try {
      response = await gotoWithTransientRetry(url, options);
    } catch (err) {
      const msg = String(err);
      if (msg.includes('Target page') || msg.includes('Target closed') ||
          msg.includes('Browser has been closed') || msg.includes('Context has been closed')) {
        return null; // Let test fail on its own assertion
      }
      throw err;
    }

    if (isOidcLoginRedirect(page)) {
      // Only re-authenticate if the context still has cookies.
      // After logout or intentional cookie-clearing, cookies will be empty
      // and we should NOT re-authenticate (the test is verifying unauthenticated behavior).
      const currentCookies = await page.context().cookies();
      if (currentCookies.length === 0) return response;

      await reauthenticate(page, opts);

      // After re-auth, the OIDC callback's ReturnUrl may have already
      // redirected to the target URL. Wait for it to arrive there naturally.
      const targetPath = new URL(url, ENV.baseUrl).pathname;
      if (!page.url().includes(targetPath)) {
        // Give the ReturnUrl redirect time to complete before retrying
        try {
          await page.waitForURL((u) => u.pathname.includes(targetPath), { timeout: 10_000 });
        } catch {
          // ReturnUrl didn't get us there — retry, catching "interrupted" in case
          // a late redirect fires simultaneously.
          try {
            return await originalGoto(url, options);
          } catch (retryErr) {
            if (String(retryErr).includes('interrupted')) {
              await page.waitForLoadState('domcontentloaded').catch(() => {});
              return null;
            }
            throw retryErr;
          }
        }
      }
    }

    // Second check: wait for AngularJS digest cycle which may trigger
    // a client-side redirect to OIDC after domcontentloaded.
    try {
      await page.waitForLoadState('load', { timeout: 5_000 });
    } catch (loadErr) {
      const msg = String(loadErr);
      if (msg.includes('Target page') || msg.includes('Target closed') ||
          msg.includes('Browser has been closed') || msg.includes('Context has been closed')) {
        return null;
      }
      /* proceed — page may not fully load before Angular redirects */
    }

    if (isOidcLoginRedirect(page)) {
      const currentCookies = await page.context().cookies();
      if (currentCookies.length === 0) return response;

      await reauthenticate(page, opts);
      const targetPath = new URL(url, ENV.baseUrl).pathname;
      if (!page.url().includes(targetPath)) {
        try {
          await page.waitForURL((u) => u.pathname.includes(targetPath), { timeout: 10_000 });
        } catch {
          try {
            return await originalGoto(url, options);
          } catch (retryErr) {
            if (String(retryErr).includes('interrupted')) {
              await page.waitForLoadState('domcontentloaded').catch(() => {});
              return null;
            }
            throw retryErr;
          }
        }
      }
    }

    return response;
  };
}
