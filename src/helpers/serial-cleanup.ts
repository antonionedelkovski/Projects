import { type Browser } from '@playwright/test';
import { ENV } from '@config/env';

export interface CleanupTask {
  pageObjectName: 'jobs' | 'courses' | 'people' | 'departments' | 'sites' | 'workflows';
  entityName: string;
}

export async function cleanupEntities(
  browser: Browser,
  tasks: CleanupTask[],
): Promise<void> {
  if (tasks.length === 0) return;
  let context;
  try {
    context = await browser.newContext({ storageState: '.auth/user.json' });
    const page = await context.newPage();

    const PAGE_URLS: Record<string, string> = {
      jobs: `${ENV.pqSitePath}/jobs`,
      courses: `${ENV.pqSitePath}/courses`,
      people: `${ENV.pqSitePath}/people`,
      departments: ENV.ssDashboardPath,
      sites: ENV.ssDashboardPath,
      workflows: ENV.ssDashboardPath,
    };

    for (const task of tasks) {
      try {
        await page.goto(PAGE_URLS[task.pageObjectName], {
          waitUntil: 'domcontentloaded', timeout: 30_000,
        });
        // Wait for Angular
        await page.evaluate(() => new Promise<void>(resolve => {
          const ng = (window as unknown as Record<string, unknown>).angular as
            | { element: (el: Element) => { injector: () => { get: (name: string) => { notifyWhenNoOutstandingRequests: (cb: () => void) => void } } | undefined } }
            | undefined;
          if (!ng) { resolve(); return; }
          const inj = ng.element(document.body).injector();
          if (!inj) { resolve(); return; }
          inj.get('$browser').notifyWhenNoOutstandingRequests(resolve);
        })).catch(() => {});

        const row = page.locator('table tbody tr').filter({ hasText: task.entityName }).first();
        if (!(await row.isVisible().catch(() => false))) continue;

        // Try row-level Delete action link (SS pattern)
        const deleteLink = row.locator('a').filter({ hasText: /delete/i }).first();
        if (await deleteLink.isVisible().catch(() => false)) {
          await deleteLink.click({ timeout: 5_000 });
          await page.getByRole('button', { name: /confirm|yes|ok/i }).click({ timeout: 5_000 });
        }
        await page.waitForLoadState('domcontentloaded').catch(() => {});
      } catch {
        // Best-effort — swallow all errors
      }
    }
  } finally {
    await context?.close().catch(() => {});
  }
}
