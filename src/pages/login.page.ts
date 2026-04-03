import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';
import { ENV } from '@config/env';

export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly ssoLink: Locator;
  readonly forgotPasswordLink: Locator;
  readonly rememberMeCheckbox: Locator;
  readonly errorMessage: Locator;
  readonly accountLockedMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    // The OIDC login page may render with different IDs across sessions.
    // Use resilient selectors that match the auth setup pattern.
    this.usernameInput = page.locator(`${SEL.usernameInput}, input[name="userName"], input[name="username"]`).first();
    this.passwordInput = page.locator(`${SEL.passwordInput}, input[type="password"]`).first();
    // Use role-based selector — the login button may be <button>, <input type="submit">,
    // or <button type="button"> depending on the OIDC provider's form rendering.
    this.loginButton = page.getByRole('button', { name: /login/i });
    this.ssoLink = page.locator(SEL.ssoLink);
    this.forgotPasswordLink = page.getByText('Forgot password?');
    this.rememberMeCheckbox = page.locator(`${SEL.rememberMeCheckbox}, input[type="checkbox"]`).first();
    // Error message container — use multiple selectors for resilience across OIDC page variants
    this.errorMessage = page.locator(
      `${SEL.loginErrorContainer}, .alert, .validation-summary-errors, [class*="alert"], [class*="error"]`,
    ).filter({ hasText: /invalid|incorrect|wrong|fail|error|denied|unable|not correct/i }).first();
    this.accountLockedMessage = page.locator(SEL.loginToastDanger).filter({ hasText: /locked/i });
  }

  /** Navigate to the OIDC login page by first ending any existing session. */
  async goto() {
    // 1. Clear browser cookies
    await this.page.context().clearCookies();

    // 2. End any server-side OIDC session by hitting the logout endpoint
    await this.page.goto(`${ENV.authProvider}/Account/Logout`, {
      timeout: 15_000,
    }).catch(() => {/* logout endpoint may redirect — that's fine */});

    // 3. Clear cookies again (logout may have set new ones)
    await this.page.context().clearCookies();

    // 4. Navigate to the app — should trigger a fresh OIDC redirect to the login page
    await this.page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
    await this.page.waitForURL(new RegExp(ENV.authProvider.replace(/https?:\/\//, '')), { timeout: 30_000 });
    await this.page.waitForLoadState('domcontentloaded');

    // 5. If the form didn't render (blank page from logout transition), retry once
    // Use a broader selector to detect the form (the OIDC page may render with or without IDs)
    const formInput = this.page.locator('input[type="password"], #userName, input[name="userName"]').first();
    const hasForm = await safeIsVisible(formInput);
    if (!hasForm) {
      await this.page.context().clearCookies();
      await this.page.reload({ waitUntil: 'domcontentloaded' });
      // If still not on stsqa, navigate again
      if (!this.page.url().includes(new URL(ENV.authProvider).hostname)) {
        await this.page.goto(ENV.dashboardPath, { waitUntil: 'domcontentloaded' });
        await this.page.waitForURL(new RegExp(ENV.authProvider.replace(/https?:\/\//, '')), { timeout: 30_000 });
        await this.page.waitForLoadState('domcontentloaded');
      }
    }

    // 6. Wait for the login form to be fully rendered
    await formInput.waitFor({ state: 'visible', timeout: 15_000 });
  }

  /** Fill credentials and click login. Does NOT wait for redirect. */
  async loginWithCredentials(username: string, password: string) {
    // Try the primary selectors first; fall back to role-based selectors
    // matching the auth.setup.ts pattern for resilience.
    const usernameVisible = await safeIsVisible(this.usernameInput, 3_000);
    if (usernameVisible) {
      await this.usernameInput.fill(username);
    } else {
      await this.page.getByRole('textbox').first().fill(username);
    }

    const passwordVisible = await safeIsVisible(this.passwordInput, 3_000);
    if (passwordVisible) {
      await this.passwordInput.fill(password);
    } else {
      await this.page.locator('input[type="password"]').fill(password);
    }

    await this.loginButton.click();
  }

  /** Login and wait for successful redirect to the dashboard. */
  async loginAndExpectDashboard(username: string, password: string) {
    await this.loginWithCredentials(username, password);

    // Wait for redirect back to the app domain (portal or dashboard).
    // After OIDC login, the redirect may land on the portal "My Apps" page
    // rather than the DocuQuest dashboard — that's expected.
    const appHostname = new URL(ENV.baseUrl).hostname;
    const authHostname = new URL(ENV.authProvider).hostname;

    await this.page.waitForURL(new RegExp(appHostname), { timeout: 30_000 });
    // Wait for networkidle so OIDC session cookies are fully established
    await this.page.waitForLoadState('networkidle').catch(() => {});

    // If already on dashboard, we're done
    if (this.page.url().includes(ENV.dashboardPath)) {
      return;
    }

    // Navigate to the dashboard — wait for full load including OIDC cookie propagation
    await this.page.goto(ENV.dashboardPath, { waitUntil: 'networkidle', timeout: 30_000 });

    // If the navigation triggered another OIDC redirect (cookies not propagated yet),
    // wait for the redirect to complete and try once more
    if (this.page.url().includes(authHostname)) {
      // We got redirected back to OIDC — the session cookie wasn't ready.
      // Wait for this OIDC page to load, then navigate again.
      await this.page.waitForLoadState('domcontentloaded');
      await this.page.goto(ENV.dashboardPath, { waitUntil: 'networkidle', timeout: 30_000 });
    }
  }

  async expectInvalidCredentialsError() {
    // Try the CSS-based error locator first; fall back to text-based detection
    // since the OIDC provider may render errors in different containers.
    const errorVisible = await safeIsVisible(this.errorMessage, 10_000);
    if (errorVisible) {
      await expect(this.errorMessage).toBeVisible();
      return;
    }

    // Fallback: look for any element with error-like text content
    const errorByText = this.page.getByText(
      /invalid|incorrect|not correct|wrong password|authentication failed|login failed/i,
    ).first();
    await expect(errorByText).toBeVisible({ timeout: 5_000 });
  }

  async expectAccountLockedError() {
    await expect(this.accountLockedMessage).toBeVisible({ timeout: 10_000 });
  }
}
