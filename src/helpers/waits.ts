import { type Page, type Locator, expect, test } from '@playwright/test';
import { SEL } from './selectors';

/**
 * Wait for an API response matching a URL pattern and return it.
 */
export async function waitForApi(page: Page, urlPattern: string | RegExp, method = 'GET') {
  return page.waitForResponse(
    (resp) =>
      (typeof urlPattern === 'string'
        ? resp.url().includes(urlPattern)
        : urlPattern.test(resp.url())) && resp.request().method() === method,
  );
}

/**
 * Wait for a cg-notify toast / notification banner to appear, then verify its text.
 * The app uses angular cg-notify: `<div class="cg-notify-message alert alert-success">`.
 * Canonical selector lives in SEL.toast.
 */
export async function expectToast(page: Page, textPattern: RegExp, timeout = 10_000) {
  const toast = page.locator(SEL.toast);
  await expect(toast.filter({ hasText: textPattern }).first()).toBeVisible({ timeout });
}

/**
 * Diagnostic version of expectToast — logs but never fails. Used during the
 * Phase A toast-coverage sweep: tells us where toasts are firing (and their
 * text), and where they're missing entirely. Writes to console.log + a
 * dedicated `.test-data/toast-coverage.log` so we can later turn the data
 * into hard assertions where reliable.
 *
 * Replaces the `await expectToast(...).catch(() => {})` pattern. Same call
 * shape; identical timing window; never throws. Console output is greppable
 * by `[toast-coverage]` prefix.
 */
export async function softLogExpectToast(
  page: Page,
  textPattern: RegExp,
  timeout = 5_000,
  context = 'unspecified',
): Promise<void> {
  const toast = page.locator('.cg-notify-message, [class*="toast"], [role="alert"]');
  // Look at ALL toasts visible in the timeout window, not just matching ones —
  // gives us the actual toast text for analysis.
  const allText = await toast.first()
    .waitFor({ state: 'visible', timeout })
    .then(async () => {
      const texts = await toast.allTextContents().catch(() => []);
      return texts.map((t) => t.trim().slice(0, 120)).filter(Boolean).join(' | ');
    })
    .catch(() => null);

  const status = allText === null
    ? 'NONE'
    : textPattern.test(allText) ? 'MATCH' : 'MISMATCH';

  // Write to a dedicated coverage log alongside wizard-debug.log
  try {
    const fs = await import('fs');
    fs.mkdirSync('.test-data', { recursive: true });
    fs.appendFileSync(
      '.test-data/toast-coverage.log',
      `${new Date().toISOString()} [${status}] pattern=${textPattern.source} ctx="${context}" text=${JSON.stringify(allText ?? '')}\n`,
    );
  } catch { /* swallow — diagnostic only */ }

  // Also surface to console (visible in test output)
  if (status === 'NONE') {
    console.log(`[toast-coverage] NONE  pattern=${textPattern.source}  ctx="${context}"`);
  } else if (status === 'MISMATCH') {
    console.log(`[toast-coverage] MISMATCH pattern=${textPattern.source}  text="${allText}"  ctx="${context}"`);
  }
  // MATCH path is silent (the expected case)
}

/**
 * Wait for a modal/dialog to appear.
 * Pass an optional `selector` to target a specific modal instead of the first match.
 */
export async function waitForModal(page: Page, timeoutOrSelector?: number | string, timeout = 10_000) {
  // Default selector targets ANY visible Bootstrap modal (including upload modal
  // which has [modal-dialog-dragable]). The whatsNewDismisser auto-fixture handles
  // "What's new" dismissal separately via addLocatorHandler.
  let selector = '.modal.in, .modal.show, [role="dialog"]';
  if (typeof timeoutOrSelector === 'string') {
    selector = timeoutOrSelector;
  } else if (typeof timeoutOrSelector === 'number') {
    timeout = timeoutOrSelector;
  }
  const modal = page.locator(selector);
  await expect(modal.first()).toBeVisible({ timeout });
  return modal.first();
}

/**
 * Dismiss a confirmation dialog by clicking the confirm button.
 *
 * The `whatsNewDismisser` auto-fixture races to dismiss `.modal[modal-dialog-dragable]`
 * modals that lack form inputs — and PQ delete-confirm modals match that filter,
 * so the dismisser may click the X (cancel) before this helper runs. Caller is
 * expected to have unregistered the handler first; this helper still tolerates a
 * pre-dismissed modal (returns silently) so it doesn't fail with a misleading
 * "button not visible" error after a dismisser race.
 */
export async function confirmDialog(page: Page, timeout = 5_000) {
  const confirm = page.getByRole('button', { name: /confirm|yes|ok/i });
  if (await safeIsVisible(confirm, timeout)) {
    await confirm.click();
  }
}

/**
 * Safely check if a locator is visible without throwing.
 * Replaces the common `.isVisible().catch(() => false)` pattern.
 */
export async function safeIsVisible(locator: Locator, timeout?: number): Promise<boolean> {
  try {
    if (timeout) {
      await locator.waitFor({ state: 'visible', timeout });
      return true;
    }
    return await locator.isVisible();
  } catch {
    return false;
  }
}

/**
 * Try to dismiss a modal by iterating a list of close-button selectors and
 * clicking the first one that's visible. Returns `true` if dismissal completed
 * (modal became hidden), `false` otherwise — callers can chain a fallback.
 *
 * @param afterClick optional follow-up handler. Used by dismissModalIfPresent
 *                   to dismiss "Discard changes?" confirmation modals that may
 *                   appear when closing a modal with unsaved data.
 */
async function tryCloseModalViaButton(
  modal: Locator,
  closeSelectors: readonly string[],
  options: {
    afterClick?: () => Promise<void>;
    clickTimeout?: number;
    hideTimeout?: number;
  } = {},
): Promise<boolean> {
  const { afterClick, clickTimeout = 2_000, hideTimeout = 3_000 } = options;
  for (const sel of closeSelectors) {
    const btn = modal.locator(sel).first();
    if (!(await btn.isVisible().catch(() => false))) continue;
    try {
      await btn.click({ timeout: clickTimeout });
      if (afterClick) await afterClick();
      await modal.waitFor({ state: 'hidden', timeout: hideTimeout });
      return true;
    } catch { /* try next selector */ }
  }
  return false;
}

/**
 * Dismiss the "What's new" modal that may appear on AngularJS page navigation.
 * Tries three strategies in order: close button click, Escape key, JS force-hide.
 * No-op if no modal is present.
 *
 * Safe to use JS force-hide here because What's-New modals carry no user data.
 * For modals that may have unsaved input, use `dismissModalIfPresent` instead.
 */
export async function dismissWhatsNewModal(page: Page) {
  const modal = page.locator('.modal.in, .modal.show, [role="dialog"]').first();
  try {
    await modal.waitFor({ state: 'visible', timeout: 3_000 });
  } catch {
    return; // No modal appeared — nothing to dismiss
  }

  const closed = await tryCloseModalViaButton(modal, [
    'button.close',
    '[data-dismiss="modal"]',
    'button:has-text("Close")',
    'button:has-text("OK")',
    'button:has-text("Got it")',
  ]);
  if (closed) return;

  // Strategy 2: Escape
  try {
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden', timeout: 2_000 });
    return;
  } catch { /* fall through */ }

  // Strategy 3: force-hide via JS (safe for What's-New — no user data)
  await page.evaluate(() => {
    document.querySelectorAll('.modal.in, .modal.show, .modal-backdrop').forEach(el => {
      (el as HTMLElement).style.display = 'none';
    });
    document.body.classList.remove('modal-open');
  });
}

/**
 * Quick, non-blocking dismiss of any currently visible Bootstrap modal.
 * Unlike dismissWhatsNewModal, this does NOT wait for a modal to appear —
 * it only dismisses one that is already visible right now (0ms overhead if none).
 *
 * Includes a "Discard changes?" follow-up handler because this is called from
 * spots where the modal may have unsaved input (wizards, CRUD forms).
 */
export async function dismissModalIfPresent(page: Page) {
  const modal = page.locator('.modal.in, .modal.show').first();
  if (!(await modal.isVisible().catch(() => false))) return;

  const dismissDiscardPrompt = async () => {
    const discard = page.locator(
      'button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")',
    ).first();
    if (await safeIsVisible(discard, 1_500)) {
      await discard.click({ timeout: 2_000 }).catch(() => {});
    }
  };

  const closed = await tryCloseModalViaButton(modal, [
    'button.close',
    '[data-dismiss="modal"]',
    'button:has-text("Close")',
    'button:has-text("Cancel")',
    'button:has-text("Save and close")',
    'a:has-text("Save and close")',
    'button:has-text("OK")',
    'button:has-text("Got it")',
    '[aria-label="Close"]',
    '.btn-close',
  ], { afterClick: dismissDiscardPrompt, clickTimeout: 3_000 });
  if (closed) return;

  // Fallback: Escape + discard handling
  await page.keyboard.press('Escape');
  await dismissDiscardPrompt();
  await modal.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
}

/**
 * Wait for AngularJS to finish all pending HTTP requests and digest cycles.
 * No-op if angular is not present on the page.
 * @param timeout Max wait in ms (default 15 000). Resolves silently on timeout
 *   so tests are not blocked by perpetually-pending AngularJS requests.
 */
export async function waitForAngular(page: Page, timeout = 10_000) {
  // Use native setTimeout (not page.waitForTimeout) so it reliably races against
  // page.evaluate() — page.waitForTimeout is tied to Playwright internals and
  // does not guarantee the race resolves when a page has perpetually-pending requests.
  let timedOut = false;
  const timeoutPromise = new Promise<void>(resolve =>
    setTimeout(() => { timedOut = true; resolve(); }, timeout),
  );
  await Promise.race([
    page.evaluate(() => new Promise<void>(resolve => {
      const ng = (window as unknown as Record<string, unknown>).angular as
        | { element: (el: Element) => { injector: () => { get: (name: string) => { notifyWhenNoOutstandingRequests: (cb: () => void) => void } } | null } }
        | undefined;
      if (!ng) { resolve(); return; }
      const injector = ng.element(document.body).injector();
      if (!injector) { resolve(); return; }
      injector.get('$browser').notifyWhenNoOutstandingRequests(resolve);
    })).catch(() => {}),
    timeoutPromise,
  ]);
  // Surface the timeout to the trace/report instead of swallowing silently —
  // helps forensics when a downstream assertion fails because Angular never
  // settled. Outside test context (setup hooks, load handlers) test.info()
  // throws; fall back to console.warn.
  if (timedOut) {
    try {
      test.info().annotations.push({
        type: 'angular-stability-timeout',
        description: `waitForAngular hit its ${timeout}ms ceiling at ${page.url()}`,
      });
    } catch {
      console.warn(`[waitForAngular] stability timeout (${timeout}ms) at ${page.url()}`);
    }
  }
}

/**
 * Wait for network to become idle, with a short max timeout.
 * PQ pages may have persistent connections (long-polling, WebSocket)
 * that prevent networkidle from ever resolving. This wrapper ensures
 * we don't block the test for more than `maxMs` milliseconds.
 */
export async function waitForNetworkIdle(page: Page, maxMs = 5_000) {
  await Promise.race([
    page.waitForLoadState('networkidle').catch(() => {}),
    page.waitForTimeout(maxMs),
  ]);
}

/**
 * Combined PQ page-ready wait — replaces the sequential triple-wait chain:
 *   waitForNetworkIdle(10s) → dismissWhatsNewModal(3s) → waitForAngular(15s) → dismissWhatsNewModal(3s)
 * with a parallel wait + single modal dismiss:
 *   Promise.all(networkIdle(5s), angular(8s)) → dismissWhatsNewModal
 *
 * Worst-case: ~8s (max of parallel waits) + 3s modal = ~11s vs ~31s sequential.
 * Typical: 2-4s total.
 */
export async function waitForPQReady(page: Page) {
  await Promise.all([
    waitForNetworkIdle(page, 5_000),
    waitForAngular(page, 8_000),
  ]);
  await dismissWhatsNewModal(page);
}

/**
 * Dismiss the "All Apps" overlay that may appear on IntellaQuest modules.
 * The overlay is a blurred blue backdrop with module links that blocks all content.
 * Tries: Escape key → JS removal of overlay elements.
 */
export async function dismissAllAppsOverlay(page: Page) {
  // Check if the overlay is present (blurred backdrop)
  const hasOverlay = await page.evaluate(() => {
    const body = document.body;
    const style = window.getComputedStyle(body);
    // The overlay applies filter: blur() or adds a backdrop element
    const isBlurred = style.filter?.includes('blur') || style.webkitFilter?.includes('blur');
    const hasBackdrop = !!document.querySelector(
      '.page-header-menu-apps-wrap, [class*="all-apps-overlay"], ' +
      '.blur-overlay, [class*="app-overlay"], .page-header-menu.in',
    );
    return isBlurred || hasBackdrop;
  }).catch(() => false);

  if (!hasOverlay) return;

  // Strategy 1: Press Escape (then let the digest run before the JS fallback)
  await page.keyboard.press('Escape');
  await waitForAngular(page);

  // Strategy 2: Remove overlay via JS
  await page.evaluate(() => {
    // Remove any overlay/backdrop elements
    const selectors = [
      '.page-header-menu-apps-wrap',
      '[class*="all-apps-overlay"]',
      '.blur-overlay',
      '.page-header-menu.in',
    ];
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach(el => {
        (el as HTMLElement).style.display = 'none';
      });
    }
    // Remove blur from body
    document.body.style.filter = 'none';
    document.body.style.webkitFilter = 'none';
    document.body.classList.remove('modal-open');
  }).catch(() => {});
}

/**
 * Stable click: waits for visibility, AngularJS stability, and enabled state
 * before clicking. Prevents clicking elements before Angular finishes rendering.
 *
 *   visible → Angular stable → enabled → click
 */
export async function stableClick(page: Page, locator: Locator, timeout = 10_000) {
  await expect(locator).toBeVisible({ timeout });
  await waitForAngular(page);
  await expect(locator).toBeEnabled({ timeout: 5_000 });
  await locator.click();
}
