import { test as setup } from '@fixtures/index';
import { DashboardPage } from '@pages/docuquest/dashboard.page';
import { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import { softLogExpectToast, waitForAngular } from '@helpers/waits';
import type { Browser, Page, BrowserContext } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const PDF_PATH = path.resolve('tests/fixtures/files/test-document.pdf');
const SEEDED_PATH = path.resolve('.test-data/seeded.json');
const USER_STORAGE = '.auth/user.json';

/** Cache TTL — bumped from 4h to 48h. Stable titles + cleanup whitelist keep
 *  seed docs alive across runs, so the cache is meaningful for far longer. */
const MAX_SEED_AGE_MS = 48 * 60 * 60 * 1000;
/** Within this window, trust the cache without re-loading the dashboard. */
const FAST_CACHE_AGE_MS = 60 * 60 * 1000;
/** Number of parallel browser contexts when seeding cold or repairing gaps. */
const SEED_CONCURRENCY = 3;

/** Whether admin and standard user are different people. */
const HAS_SEPARATE_ADMIN =
  !!process.env.DQ_ADMIN_USERNAME &&
  process.env.DQ_ADMIN_USERNAME !== process.env.DQ_USERNAME;

type SeedTarget = 'Draft' | 'Approvals' | 'Issued' | 'Archived' | 'IssuedWithComments';

interface SeedPlan {
  key: string;
  title: string;
  target: SeedTarget;
}

interface SeededDoc {
  title: string;
  status: string;
}

/** Stable, well-known seed titles. Whitelisted in pre-cleanup/global-teardown
 *  so they survive across runs and the cache fast-path actually triggers. */
const SEED_PLAN: SeedPlan[] = [
  { key: 'Seed-Draft',     title: 'E2E-SEED-A-Draft',     target: 'Draft' },
  { key: 'Seed-Approval',  title: 'E2E-SEED-B-Approval',  target: 'Approvals' },
  { key: 'Seed-Issued',    title: 'E2E-SEED-C-Issued',    target: 'Issued' },
  { key: 'Seed-Draft-2',   title: 'E2E-SEED-D-Draft2',    target: 'Draft' },
  { key: 'Seed-Archived',  title: 'E2E-SEED-E-Archived',  target: 'Archived' },
  { key: 'Seed-Commented', title: 'E2E-SEED-F-Commented', target: 'IssuedWithComments' },
];

/**
 * Load dashboard with retries — QA occasionally serves a 403 page after
 * certain workflow operations. A brief wait and reload usually recovers.
 */
async function loadDashboardWithRetry(
  dashboard: DashboardPage,
  page: Page,
  retries = 3,
): Promise<boolean> {
  for (let i = 0; i < retries; i++) {
    try {
      await dashboard.goto();
      await dashboard.expectLoaded();
      return true;
    } catch (err) {
      const body = await page.textContent('body').catch(() => '');
      const is403 = /403|don't have.*permissions|necessary permissions/i.test(body ?? '');
      if (is403 && i < retries - 1) {
        await page.waitForTimeout(3_000);
        continue;
      }
      if (i === retries - 1) {
        console.log(`  [seed] Dashboard load failed: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
        return false;
      }
    }
  }
  return false;
}

/** Force-close any leftover modal so the next attempt starts clean. */
async function dismissLeftoverModal(page: Page): Promise<void> {
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  const stillOpen = await page.locator('.modal.in, .modal.show').first().isVisible().catch(() => false);
  if (stillOpen) {
    await page.evaluate(() => {
      document.querySelectorAll('.modal.in, .modal.show, .modal-backdrop').forEach((el) =>
        (el as HTMLElement).remove(),
      );
      document.body.classList.remove('modal-open');
    }).catch(() => {});
  }
}

/** Upload a document with up to 3 attempts. Returns true on success. */
async function uploadWithRetry(
  page: Page,
  dashboard: DashboardPage,
  title: string,
): Promise<boolean> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let uploadStatus = 0;
    try {
      await dashboard.clickUploadDocument();
      uploadStatus = await dashboard.fillUploadFormAndSubmit(PDF_PATH, {
        title,
        profileName: 'Test',
      });
    } catch (err) {
      console.error(`  Upload attempt ${attempt}/3 threw for "${title}": ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    }
    if (uploadStatus === 200) {
      await softLogExpectToast(page, /success/i);
      await page.locator('.modal.in').first().waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
      return true;
    }
    if (uploadStatus !== 0) {
      console.error(`  Upload attempt ${attempt}/3 returned status ${uploadStatus} for "${title}"`);
    }
    await dismissLeftoverModal(page);
    if (attempt < 3) {
      await loadDashboardWithRetry(dashboard, page);
    }
  }
  return false;
}

/** Approve Doc C from a separate admin browser context. */
async function approveAsAdmin(browser: Browser, title: string): Promise<'Issued' | 'Approvals'> {
  const adminStoragePath = fs.existsSync('.auth/admin.json') ? '.auth/admin.json' : USER_STORAGE;
  const adminContext = await browser.newContext({ storageState: adminStoragePath });
  const adminPage = await adminContext.newPage();
  try {
    const adminDashboard = new DashboardPage(adminPage);
    await adminDashboard.goto();
    await adminDashboard.expectLoaded();
    await waitForAngular(adminPage);

    const inApprovals = await adminDashboard.approvalsDataTable.containsText(title).catch(() => false);
    if (!inApprovals) {
      console.log(`  [seed] "${title}" not in admin Approvals -- staying Approvals`);
      return 'Approvals';
    }

    await adminDashboard.approvalsDataTable.clickRowByText(title);
    await adminPage.waitForLoadState('domcontentloaded');

    const adminDetail = new DocumentDetailPage(adminPage);
    await adminDetail.expectLoaded();

    if (!(await adminDetail.isActionAvailable('approve', 15_000))) {
      console.log(`  [seed] Approve not available for admin on "${title}"`);
      return 'Approvals';
    }
    await adminDetail.clickApprove();
    await waitForAngular(adminPage);

    if (await adminDetail.isActionAvailable('issue', 5_000)) {
      await adminDetail.clickIssue();
      await waitForAngular(adminPage);
    }
    return 'Issued';
  } catch (err) {
    console.log(`  [seed] Admin approval failed for "${title}": ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    return 'Approvals';
  } finally {
    await adminPage.close().catch(() => {});
    await adminContext.close().catch(() => {});
  }
}

/** Approve as the same standard user (single-user setups). */
async function approveAsSameUser(
  page: Page,
  dashboard: DashboardPage,
  title: string,
): Promise<'Issued' | 'Approvals'> {
  await dashboard.goto();
  await dashboard.expectLoaded();
  if (!(await dashboard.approvalsDataTable.containsText(title).catch(() => false))) {
    return 'Approvals';
  }
  try {
    await dashboard.approvalsDataTable.clickRowByText(title);
    await page.waitForLoadState('domcontentloaded');
    const detail = new DocumentDetailPage(page);
    await detail.expectLoaded();
    if (!(await detail.isActionAvailable('approve', 10_000))) {
      return 'Approvals';
    }
    await detail.clickApprove();
    await waitForAngular(page);
    if (await detail.isActionAvailable('issue', 5_000)) {
      await detail.clickIssue();
      await waitForAngular(page);
    }
    return 'Issued';
  } catch {
    return 'Approvals';
  }
}

/** Single-doc seed: upload + advance to target state. Runs in its own context.
 *
 * Idempotent: checks whether the doc already exists in a Dashboard table before
 * uploading, so repeated cold-seed runs don't accumulate duplicate drafts.
 * Post-upload Draft check uses waitForRowWithText (120s + reload) to handle the
 * server-side indexing lag (30-90s) that caused immediate containsText to miss. */
async function seedOne(browser: Browser, plan: SeedPlan): Promise<{ key: string; title: string; status: string }> {
  const context: BrowserContext = await browser.newContext({ storageState: USER_STORAGE });
  const page = await context.newPage();
  try {
    const dashboard = new DashboardPage(page);

    if (!(await loadDashboardWithRetry(dashboard, page))) {
      return { key: plan.key, title: plan.title, status: 'Missing' };
    }

    // ── Idempotency: skip upload if the doc already exists ──────────────────
    const alreadyInDraft = await dashboard.draftDataTable
      .containsTextAcrossPages(plan.title, 5)
      .catch(() => false);

    if (alreadyInDraft) {
      if (plan.target === 'Draft') {
        console.log(`  [seed] "${plan.title}" already in Draft -- reusing`);
        return { key: plan.key, title: plan.title, status: 'Draft' };
      }
      console.log(`  [seed] "${plan.title}" already in Draft -- skipping upload, advancing directly`);
    } else {
      // ── Upload ──────────────────────────────────────────────────────────────
      console.log(`  [seed] Uploading "${plan.title}" (target: ${plan.target})...`);
      if (!(await uploadWithRetry(page, dashboard, plan.title))) {
        console.error(`  [seed] Upload abandoned for "${plan.title}"`);
        return { key: plan.key, title: plan.title, status: 'Missing' };
      }
      console.log(`  [seed] Uploaded "${plan.title}"`);

      if (plan.target === 'Draft') {
        return { key: plan.key, title: plan.title, status: 'Draft' };
      }
    }

    // ── Wait for doc in Draft (handles server-side indexing lag after upload) ─
    if (!(await loadDashboardWithRetry(dashboard, page))) {
      return { key: plan.key, title: plan.title, status: 'Draft' };
    }
    await waitForAngular(page);

    const inDraft = await dashboard.draftDataTable.waitForRowWithText(plan.title, {
      timeoutMs: 120_000,
      maxPages: 5,
      reloadFn: async () => {
        await loadDashboardWithRetry(dashboard, page);
        await waitForAngular(page);
      },
    });
    if (!inDraft) {
      console.log(`  [seed] WARNING: "${plan.title}" not in Draft after 120s -- skipping advance`);
      return { key: plan.key, title: plan.title, status: 'Draft' };
    }

    // ── Advance ──────────────────────────────────────────────────────────────
    await dashboard.draftDataTable.clickRowByText(plan.title);
    await page.waitForLoadState('domcontentloaded');
    const detail = new DocumentDetailPage(page);
    await detail.expectLoaded();

    const submitResult = await detail.submitOrIssue();
    await waitForAngular(page);

    // For Approvals target, we're done at "submitted". For Issued/Archived/Commented
    // targets we may need approval (multi-stage) or in-line approve/issue.
    if (plan.target === 'Approvals') {
      if (submitResult === 'submitted') {
        console.log(`  [seed] "${plan.title}" submitted for approval`);
        return { key: plan.key, title: plan.title, status: 'Approvals' };
      }
      console.log(`  [seed] "${plan.title}" issued directly (fallback) -- target was Approvals`);
      return { key: plan.key, title: plan.title, status: 'Issued' };
    }

    // Push it to Issued.
    let currentStatus: 'Approvals' | 'Issued';
    if (submitResult === 'issued') {
      currentStatus = 'Issued';
    } else {
      // submitted — need approval
      if (HAS_SEPARATE_ADMIN) {
        currentStatus = await approveAsAdmin(browser, plan.title);
      } else {
        currentStatus = await approveAsSameUser(page, dashboard, plan.title);
      }
      if (currentStatus === 'Approvals') {
        console.log(`  [seed] "${plan.title}" stuck in Approvals -- target ${plan.target} not reachable`);
        return { key: plan.key, title: plan.title, status: 'Approvals' };
      }
    }

    if (plan.target === 'Issued') {
      console.log(`  [seed] "${plan.title}" -> Issued`);
      return { key: plan.key, title: plan.title, status: 'Issued' };
    }

    // ── Archived: re-open detail and archive ──────────────────────────────────
    if (plan.target === 'Archived') {
      if (!(await loadDashboardWithRetry(dashboard, page))) {
        return { key: plan.key, title: plan.title, status: 'Issued' };
      }
      const issuedForArchive = await dashboard.issuedDataTable.waitForRowWithText(plan.title, {
        timeoutMs: 60_000,
        maxPages: 5,
        reloadFn: async () => {
          await loadDashboardWithRetry(dashboard, page);
          await waitForAngular(page);
        },
      });
      if (!issuedForArchive) {
        return { key: plan.key, title: plan.title, status: 'Issued' };
      }
      await dashboard.issuedDataTable.clickRowByText(plan.title);
      await page.waitForLoadState('domcontentloaded');
      const detailE = new DocumentDetailPage(page);
      await detailE.expectLoaded();
      if (await detailE.isActionAvailable('archive', 10_000)) {
        await detailE.clickArchive();
        await waitForAngular(page);
        console.log(`  [seed] "${plan.title}" archived`);
        return { key: plan.key, title: plan.title, status: 'Archived' };
      }
      console.log(`  [seed] Archive not available for "${plan.title}" -- staying Issued`);
      return { key: plan.key, title: plan.title, status: 'Issued' };
    }

    // ── IssuedWithComments: re-open detail and add 2 comments ────────────────
    if (plan.target === 'IssuedWithComments') {
      if (!(await loadDashboardWithRetry(dashboard, page))) {
        return { key: plan.key, title: plan.title, status: 'Issued' };
      }
      const issuedForComment = await dashboard.issuedDataTable.waitForRowWithText(plan.title, {
        timeoutMs: 60_000,
        maxPages: 5,
        reloadFn: async () => {
          await loadDashboardWithRetry(dashboard, page);
          await waitForAngular(page);
        },
      });
      if (issuedForComment) {
        await dashboard.issuedDataTable.clickRowByText(plan.title);
        await page.waitForLoadState('domcontentloaded');
        const detailF = new DocumentDetailPage(page);
        await detailF.expectLoaded();
        try {
          await detailF.createComment(`Seed comment 1 - ${Date.now()}`);
          await waitForAngular(page);
          await detailF.createComment(`Seed comment 2 - ${Date.now()}`);
          await waitForAngular(page);
          console.log(`  [seed] "${plan.title}" has 2 seeded comments`);
        } catch (err) {
          console.log(`  [seed] Could not comment on "${plan.title}": ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
        }
      }
      return { key: plan.key, title: plan.title, status: 'Issued' };
    }

    return { key: plan.key, title: plan.title, status: 'Draft' };
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
  }
}

/** Run an array of promises with a fixed concurrency cap. */
async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    for (let i = next++; i < items.length; i = next++) {
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

/**
 * Data seed setup — runs ONCE after approval-setup, before test projects.
 *
 * Stable-title seed documents (E2E-SEED-*) survive cleanup, so this setup
 * usually hits a fast cache path and exits in <10s. Only when titles are
 * actually missing from the dashboard does it re-upload — and only the
 * missing ones, in parallel.
 */
setup('seed workflow data via browser', async ({ page, browser }) => {
  setup.setTimeout(1_200_000);

  // ── Cache fast-paths ─────────────────────────────────────────────────────
  let cached: Record<string, SeededDoc> = {};
  let cacheAge = Infinity;
  if (fs.existsSync(SEEDED_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(SEEDED_PATH, 'utf-8'));
      cacheAge = Date.now() - (raw._timestamp || 0);
      for (const [key, val] of Object.entries(raw)) {
        if (typeof val === 'object' && val !== null && 'title' in val) {
          cached[key] = val as SeededDoc;
        }
      }
    } catch {
      cached = {};
    }
  }

  // Fast path 1: very-fresh cache — trust it without touching the dashboard.
  if (cacheAge < FAST_CACHE_AGE_MS && Object.keys(cached).length >= SEED_PLAN.length) {
    const allStable = SEED_PLAN.every((p) => cached[p.key]?.title === p.title);
    if (allStable) {
      console.log(`  [seed] Cache is ${Math.round(cacheAge / 60_000)}m old (<1h) -- skipping table scan.`);
      await page.close();
      return;
    }
  }

  // Fast path 2: within TTL — verify each doc by title and build the missing list.
  const dashboard = new DashboardPage(page);
  const missing: SeedPlan[] = [];
  if (cacheAge < MAX_SEED_AGE_MS && Object.keys(cached).length > 0) {
    console.log(`  [seed] Cache is ${Math.round(cacheAge / 60_000)}m old -- verifying...`);
    if (await loadDashboardWithRetry(dashboard, page)) {
      for (const plan of SEED_PLAN) {
        // If the cached entry's title doesn't match the (now-stable) expected
        // title, treat as missing — handles upgrades from the old timestamped seed.
        const cachedDoc = cached[plan.key];
        if (!cachedDoc || cachedDoc.title !== plan.title) {
          missing.push(plan);
          continue;
        }
        // Verify against the table where the doc actually lives (cached.status),
        // NOT where we wanted it (plan.target). Workflow fallbacks (B→Issued,
        // E→Issued) are recorded in the cache and stay that way — re-seeding
        // wouldn't change the outcome on this env, so don't.
        if (cachedDoc.status === 'Archived') continue; // off-dashboard, trust cache
        let table;
        if (cachedDoc.status === 'Draft') table = dashboard.draftDataTable;
        else if (cachedDoc.status === 'Approvals') table = dashboard.approvalsDataTable;
        else if (cachedDoc.status === 'Issued') table = dashboard.issuedDataTable;
        else { missing.push(plan); continue; }
        // Use across-pages: qa-auto accumulates E2E-* docs (globalTeardown 404s
        // on listDocuments and can't cleanup), pushing seed docs to page 2+.
        const found = await table.containsTextAcrossPages(plan.title, 5).catch(() => false);
        if (!found) missing.push(plan);
      }
      if (missing.length === 0) {
        console.log('  [seed] All seeded documents present -- skipping seed.');
        await page.close();
        return;
      }
      console.log(`  [seed] ${missing.length}/${SEED_PLAN.length} missing -- re-seeding only those: ${missing.map((p) => p.key).join(', ')}`);
    } else {
      // Couldn't load dashboard — fall through to full seed
      missing.push(...SEED_PLAN);
    }
  } else {
    // No cache or stale — seed everything
    missing.push(...SEED_PLAN);
    console.log(`  [seed] Cold seed: creating all ${SEED_PLAN.length} documents.`);
  }

  // ── Close the harness page; missions use their own contexts. ──
  await page.close().catch(() => {});

  // ── Parallel seeding (concurrency cap) ───────────────────────────────────
  console.log(`  [seed] Running ${missing.length} mission(s) at concurrency ${SEED_CONCURRENCY}...`);
  const t0 = Date.now();
  const missionResults = await runPool(missing, SEED_CONCURRENCY, (plan) =>
    seedOne(browser, plan).catch((err) => {
      console.log(`  [seed] Mission "${plan.key}" threw: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
      return { key: plan.key, title: plan.title, status: 'Missing' };
    }),
  );
  console.log(`  [seed] Missions complete in ${Math.round((Date.now() - t0) / 1000)}s`);

  // ── Merge results back into the cache ───────────────────────────────────
  const newSeeded: Record<string, unknown> = { _timestamp: Date.now() };

  // Start from cached values that weren't re-seeded.
  for (const plan of SEED_PLAN) {
    if (cached[plan.key] && cached[plan.key].title === plan.title) {
      newSeeded[plan.key] = cached[plan.key];
    }
  }
  // Overwrite with fresh mission results.
  for (const r of missionResults) {
    if (r.status !== 'Missing') {
      newSeeded[r.key] = { title: r.title, status: r.status };
    } else {
      // Mission failed: drop from cache so next run retries.
      delete newSeeded[r.key];
    }
  }

  fs.mkdirSync(path.dirname(SEEDED_PATH), { recursive: true });
  fs.writeFileSync(SEEDED_PATH, JSON.stringify(newSeeded, null, 2));
  console.log(`  [seed] Wrote ${SEEDED_PATH}`);
  const summary = Object.entries(newSeeded)
    .filter(([k]) => k !== '_timestamp')
    .map(([k, v]) => `${k}=${(v as SeededDoc).status}`)
    .join(', ');
  console.log(`  [seed] Final: ${summary}`);
});
