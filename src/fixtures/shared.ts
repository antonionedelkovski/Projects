import { test as base, type APIRequestContext, type Page, type PlaywrightWorkerArgs } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DashboardPage } from '@pages/docuquest/dashboard.page';
import { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import { waitForAngular, dismissAllAppsOverlay } from '@helpers/waits';
import { ApiClient } from '@helpers/api-client';
import { ApiMonitor } from '@helpers/api-monitor';
import { installSessionGuard } from '@helpers/session-guard';
import { ENV } from '@config/env';
import path from 'path';
import fs from 'fs';

/**
 * Shared / cross-module fixtures. Everything that's not bound to a single
 * application module lives here:
 *   - storage-state resolvers (admin / reader / contributor)
 *   - ApiClient variants per role
 *   - axe-core, ApiMonitor
 *   - multi-user browser contexts (adminPage / readerPage / contributorPage)
 *   - auto-fixtures: ensureAuthenticated, angularReady, whatsNewDismisser
 *
 * Module-specific fixture files (dq.ts, pq.ts, …) extend `sharedTest` so they
 * can declare fixtures that depend on shared ones (e.g. documentFactory →
 * apiClient). Final `index.ts` then `mergeTests`-combines every module's
 * `test` into one and exposes it as the canonical `test` symbol.
 */

function getAdminStorageState(): string {
  return fs.existsSync('.auth/admin.json') ? '.auth/admin.json' : '.auth/user.json';
}

const ROLE_AUTH_FALLBACK_WARNED = new Set<string>();

function resolveRoleStorage(
  role: 'reader' | 'contributor' | 'external',
  preferredPath: string,
): string {
  if (fs.existsSync(preferredPath)) return preferredPath;

  const envVarByRole: Record<'reader' | 'contributor' | 'external', string> = {
    reader: 'DQ_READER_USERNAME',
    contributor: 'DQ_CONTRIBUTOR_USERNAME',
    external: 'DQ_EXTERNAL_USERNAME',
  };
  const envVar = envVarByRole[role];
  const message =
    `[fixtures] ${preferredPath} not found — ${role}Page will fall back to .auth/user.json. ` +
    `Permission tests against the ${role} role will run as the standard user and may give ` +
    `false negatives. Set ${envVar} (and the matching _PASSWORD) and re-run the auth-setup ` +
    `project to fix; set STRICT_ROLE_AUTH=1 to fail loudly instead of warning.`;

  if (process.env.STRICT_ROLE_AUTH === '1') {
    throw new Error(message);
  }

  if (!ROLE_AUTH_FALLBACK_WARNED.has(role)) {
    ROLE_AUTH_FALLBACK_WARNED.add(role);
    console.warn(message);
  }
  return '.auth/user.json';
}

function getReaderStorageState(): string {
  return resolveRoleStorage('reader', '.auth/reader.json');
}

function getContributorStorageState(): string {
  return resolveRoleStorage('contributor', '.auth/contributor.json');
}

function getExternalStorageState(): string {
  return resolveRoleStorage('external', '.auth/external.json');
}

/**
 * Build an ApiClient bound to a specific storage-state file.
 *
 * Returns the client plus the underlying APIRequestContext so the caller can
 * dispose it on fixture teardown. The 4 ApiClient fixtures (standard / admin
 * / reader / contributor) collapse to one-line wrappers around this builder.
 */
async function buildApiClient(
  playwright: PlaywrightWorkerArgs['playwright'],
  storageState: string,
): Promise<{ client: ApiClient; ctx: APIRequestContext }> {
  const baseUrl = process.env.BASE_URL || ENV.baseUrl;
  const ctx = await playwright.request.newContext({ baseURL: baseUrl, storageState });
  return { client: new ApiClient(ctx, baseUrl), ctx };
}

export type SharedFixtures = {
  apiClient: ApiClient;
  adminApiClient: ApiClient;
  readerApiClient: ApiClient;
  contributorApiClient: ApiClient;
  testFiles: {
    pdf: string;
    largeFile: string;
    invalidFile: string;
    image: string;
  };
  axeBuilder: AxeBuilder;
  apiMonitor: ApiMonitor;

  // Multi-user browser contexts. Each is a separate context with its own
  // storage state. Role-fallback warnings live in resolveRoleStorage.
  adminPage: Page;
  adminDashboard: DashboardPage;
  adminDetailPage: DocumentDetailPage;
  readerPage: Page;
  readerDashboard: DashboardPage;
  contributorPage: Page;
  contributorDashboard: DashboardPage;
  externalPage: Page;
  externalDashboard: DashboardPage;

  ensureAuthenticated: void;
  angularReady: void;
  whatsNewDismisser: void;
};

export const sharedTest = base.extend<SharedFixtures>({
  apiClient: async ({ playwright }, use) => {
    const { client, ctx } = await buildApiClient(playwright, '.auth/user.json');
    await use(client);
    await ctx.dispose();
  },

  adminApiClient: async ({ playwright }, use) => {
    const { client, ctx } = await buildApiClient(playwright, getAdminStorageState());
    await use(client);
    await ctx.dispose();
  },

  readerApiClient: async ({ playwright }, use) => {
    const { client, ctx } = await buildApiClient(playwright, getReaderStorageState());
    await use(client);
    await ctx.dispose();
  },

  contributorApiClient: async ({ playwright }, use) => {
    const { client, ctx } = await buildApiClient(playwright, getContributorStorageState());
    await use(client);
    await ctx.dispose();
  },

  // eslint-disable-next-line no-empty-pattern
  testFiles: async ({}, use) => {
    const fixturesDir = path.resolve('tests/fixtures/files');
    await use({
      pdf: path.join(fixturesDir, 'test-document.pdf'),
      largeFile: path.join(fixturesDir, 'large-file.pdf'),
      invalidFile: path.join(fixturesDir, 'malicious.exe'),
      image: path.join(fixturesDir, 'test-image.png'),
    });
  },

  axeBuilder: async ({ page }, use) => {
    await use(new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']));
  },

  apiMonitor: async ({ page }, use) => {
    const monitor = new ApiMonitor(page);
    await use(monitor);
    monitor.stopMonitoring();
  },

  adminPage: async ({ browser }, use) => {
    const adminStoragePath = getAdminStorageState();
    const context = await browser.newContext({ storageState: adminStoragePath });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'admin', storageStatePath: adminStoragePath });
    await use(page);
    await context.close();
  },

  adminDashboard: async ({ adminPage }, use) => {
    await use(new DashboardPage(adminPage));
  },

  adminDetailPage: async ({ adminPage }, use) => {
    await use(new DocumentDetailPage(adminPage));
  },

  readerPage: async ({ browser }, use) => {
    const storage = getReaderStorageState();
    const context = await browser.newContext({ storageState: storage });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'reader', storageStatePath: storage });
    await use(page);
    await context.close();
  },

  readerDashboard: async ({ readerPage }, use) => {
    await use(new DashboardPage(readerPage));
  },

  contributorPage: async ({ browser }, use) => {
    const storage = getContributorStorageState();
    const context = await browser.newContext({ storageState: storage });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'contributor', storageStatePath: storage });
    await use(page);
    await context.close();
  },

  contributorDashboard: async ({ contributorPage }, use) => {
    await use(new DashboardPage(contributorPage));
  },

  externalPage: async ({ browser }, use) => {
    const storage = getExternalStorageState();
    const context = await browser.newContext({ storageState: storage });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'external', storageStatePath: storage });
    await use(page);
    await context.close();
  },

  externalDashboard: async ({ externalPage }, use) => {
    await use(new DashboardPage(externalPage));
  },

  ensureAuthenticated: [async ({ page }, use) => {
    await installSessionGuard(page);
    await use(undefined);
  }, { auto: true }],

  angularReady: [async ({ page }, use) => {
    page.on('load', () => {
      waitForAngular(page).catch(() => {});
      dismissAllAppsOverlay(page).catch(() => {});
    });
    await use(undefined);
  }, { auto: true }],

  whatsNewDismisser: [async ({ page }, use) => {
    // Target ONLY the draggable info modal (What's New), NOT CRUD form modals
    // or confirmation dialogs. PQ CRUD forms also use modal-dialog-dragable,
    // and PQ delete-confirmation dialogs share the same modal class.
    // Filter out: (a) modals with form inputs → CRUD forms,
    //             (b) modals with a Cancel button → confirmation dialogs.
    const whatsNewModal = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).filter({
      hasNot: page.locator('button:has-text("Cancel")'),
    }).first();
    await page.addLocatorHandler(whatsNewModal, async (overlay) => {
      // Allow tests to temporarily disable the dismisser (e.g., during delete confirmation)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const skip = await page.evaluate(() => !!(window as any).__e2eSkipWhatsNewDismisser).catch(() => false);
      if (skip) return;
      const closeBtn = overlay.locator(
        'button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")',
      ).first();
      await closeBtn.click({ timeout: 3_000 }).catch(async () => {
        await page.evaluate(() => {
          document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => {
            const hasFormInputs = !!el.querySelector('input[type="text"], input[type="number"], textarea');
            const hasCancelBtn = Array.from(el.querySelectorAll('button')).some(btn => /Cancel/i.test(btn.textContent || ''));
            if (!hasFormInputs && !hasCancelBtn) {
              (el as HTMLElement).remove();
            }
          });
        }).catch(() => {});
      });
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
      await page.evaluate(() => {
        const allModals = document.querySelectorAll('.modal');
        if (allModals.length === 0) {
          document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
          document.body.classList.remove('modal-open');
        }
      }).catch(() => {});
    });

    // AQ "What's new" modal (modern UI — lacks modal-dialog-dragable attr).
    const aqWhatsNewModal = page.locator('.modal:not([modal-dialog-dragable])').filter({
      has: page.locator('.modal-header, .modal-title').filter({ hasText: /What.?s new/i }),
    }).first();
    await page.addLocatorHandler(aqWhatsNewModal, async (overlay) => {
      const closeBtn = overlay.locator(
        'button:has-text("Close"), button.close, [data-dismiss="modal"]',
      ).first();
      await closeBtn.click({ timeout: 3_000 }).catch(async () => {
        await page.evaluate(() => {
          document.querySelectorAll('.modal').forEach(el => {
            if (el.querySelector('.modal-header')?.textContent?.includes('What')) el.remove();
          });
          const remainingModals = document.querySelectorAll('.modal');
          if (remainingModals.length === 0) {
            document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
            document.body.classList.remove('modal-open');
          }
        }).catch(() => {});
      });
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
    });

    await use(undefined);
  }, { auto: true }],
});
