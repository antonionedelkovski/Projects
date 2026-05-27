/**
 * GageQuest live-app discovery probe.
 * Uses the stored .auth/user.json session (refreshed by auth-setup) and waits
 * for networkidle + AngularJS HTTP drain before reading DOM content.
 *
 * Run: RUN_PROBES=1 npx playwright test tests/setup/gage-discovery.probe.ts --project=probe-gage-discovery
 */
import { test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { ENV } from '@config/env';

const BASE = ENV.baseUrl;
const GAGE = `${BASE}${ENV.gageSitePath}`;
const DASH = `${BASE}${ENV.gageDashboardPath}`;

const OUT = path.join(process.cwd(), 'runs', 'gage-probe');
fs.mkdirSync(OUT, { recursive: true });

// ─── helpers ──────────────────────────────────────────────────────────────
type PW = import('@playwright/test').Page;

async function snap(page: PW, label: string) {
  await page.screenshot({ path: path.join(OUT, `${label}.png`), fullPage: true });
}

async function settle(page: PW, timeout = 20_000) {
  const sub = Math.min(timeout, 8_000);
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForLoadState('networkidle', { timeout }).catch(() => {});
  // AngularJS $http drain
  await page.waitForFunction(() => {
    const w = window as Window & { angular?: { element?: (el: Element) => { injector?: () => { get?: (s: string) => unknown } } } };
    if (!w.angular?.element) return true;
    try {
      const $http = w.angular.element(document.body).injector?.()?.get?.('$http') as { pendingRequests?: unknown[] } | undefined;
      return !$http?.pendingRequests?.length;
    } catch { return true; }
  }, undefined, { timeout: sub }).catch(() => {});
  // Wait for at least one h1/h2/h3 to appear (app is rendered)
  await page.locator('h1, h2, h3, .page-title, [ng-app]').first().waitFor({ state: 'visible', timeout: sub }).catch(() => {});
}

async function dump(page: PW, label: string) {
  const info = await page.evaluate(() => {
    const text = (el: Element) => (el as HTMLElement).innerText?.trim() ?? '';
    return {
      heading: (document.querySelector('h1, h2.page-title, h3.page-title, .page-header h1, [ng-app] h2, [ng-app] h3') as HTMLElement)?.innerText?.trim() ?? '',
      tabs: [...new Set(Array.from(document.querySelectorAll('.nav-tabs a, ul.nav-tabs li a, span.links-as-tabs a, [role="tab"]')).map(text).filter(Boolean))],
      tableHeaders: [...new Set(Array.from(document.querySelectorAll('table.ng-table thead th, table thead th')).map(text).filter(Boolean))],
      buttons: [...new Set(Array.from(document.querySelectorAll('button:not([disabled]), a.btn:not([disabled])')).map(text).filter(t => t && t.length < 60))],
      formLabels: [...new Set(Array.from(document.querySelectorAll('label:not(.sr-only), .control-label')).map(text).filter(Boolean))],
      sidebarLinks: [...new Set(Array.from(document.querySelectorAll('.sidebar a, aside a, nav.side-nav a, .nav-sidebar a')).map(text).filter(Boolean))],
      rowCount: document.querySelectorAll('table tbody tr:not(.ng-hide)').length,
      url: location.href,
    };
  });

  console.log(`\n═══ ${label} ═══`);
  if (info.heading) console.log(`  HEADING   : ${info.heading}`);
  if (info.tabs.length) console.log(`  TABS      : ${info.tabs.join(' | ')}`);
  if (info.tableHeaders.length) console.log(`  TABLE COLS: ${info.tableHeaders.join(' | ')}`);
  if (info.buttons.length) console.log(`  BUTTONS   : ${info.buttons.join(' | ')}`);
  if (info.formLabels.length) console.log(`  LABELS    : ${info.formLabels.slice(0, 20).join(' | ')}`);
  if (info.sidebarLinks.length) console.log(`  SIDEBAR   : ${info.sidebarLinks.join(' | ')}`);
  console.log(`  ROWS      : ${info.rowCount}`);
  console.log(`  URL       : ${info.url}`);
  return info;
}

// ─── use stored auth session ───────────────────────────────────────────────
test.use({
  storageState: '.auth/user.json',
  viewport: { width: 1440, height: 900 },
});

// Non-serial: each test navigates independently so one failure doesn't skip the rest.
// test.describe.configure({ mode: 'serial' });

// ─── tests ─────────────────────────────────────────────────────────────────
test('01 — dashboard: heading, tabs, table columns, buttons', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await settle(page);
  await snap(page, '01a-dashboard');
  const dash = await dump(page, 'DASHBOARD');

  // If still on SSO login page, auth is expired
  if (page.url().includes('intellaquest.com/Account/Login') || page.url().includes('autosso')) {
    console.log('AUTH SESSION EXPIRED — need to re-run auth-setup');
    return;
  }

  // Click each dashboard tab — scope strictly to page content area to avoid sidebar matches
  const dashTabs = page.locator('.page-content .nav-tabs a, .content-wrapper .nav-tabs a, .main-content .nav-tabs a, section .nav-tabs a').filter({ hasText: /equipment/i });
  const tabCount = await dashTabs.count();
  console.log(`  Dashboard tabs found: ${tabCount}`);
  for (let i = 0; i < tabCount; i++) {
    const lbl = (await dashTabs.nth(i).innerText().catch(() => '')).trim();
    if (!lbl) continue;
    await dashTabs.nth(i).click({ timeout: 5_000 }).catch(() => {});
    await settle(page, 5_000);
    const headers = await page.locator('table thead th').allInnerTexts().catch(() => []);
    const rows = await page.locator('table tbody tr:not(.ng-hide)').count().catch(() => 0);
    console.log(`  TAB "${lbl}": cols=[${headers.filter(h => h.trim()).join(', ')}] rows=${rows}`);
  }
  await snap(page, '01b-after-tabs');
  console.log('\nSidebar discovered:', dash.sidebarLinks);
});

test('02 — sidebar navigation: map all links', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await settle(page);
  await snap(page, '02a-sidebar');

  // Expand all collapsible sidebar groups
  const collapseToggles = page.locator('.sidebar [data-toggle="collapse"], .sidebar .parent, .sidebar li.has-sub > a');
  const toggleCount = await collapseToggles.count();
  for (let i = 0; i < toggleCount; i++) {
    await collapseToggles.nth(i).click().catch(() => {});
    await page.waitForTimeout(300);
  }
  await snap(page, '02b-sidebar-expanded');

  const allLinks = await page.locator('.sidebar a, aside a, [ui-sref], nav a[href]').allInnerTexts().catch(() => []);
  console.log('\nALL SIDEBAR LINKS:', [...new Set(allLinks.filter(l => l.trim()))]);
});

test('03 — equipment list: columns, row count, actions', async ({ page }) => {
  test.setTimeout(90_000);

  // Try multiple URL patterns for the equipment list
  for (const url of [`${GAGE}/equipment`, `${GAGE}/equipments`, DASH]) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 }).catch(() => {});
    await settle(page);
    const cols = await page.locator('table thead th').count().catch(() => 0);
    if (cols > 0) break;
  }
  await snap(page, '03a-equipment-list');
  const info = await dump(page, 'EQUIPMENT LIST');

  // Navigate into first row
  if (info.rowCount > 0) {
    const firstLink = page.locator('table tbody tr').first().locator('a, td').first();
    await firstLink.click().catch(() => {});
    await settle(page);
    await snap(page, '03b-equipment-detail');
    const detail = await dump(page, 'EQUIPMENT DETAIL');

    // Explore each tab on the detail page
    for (let i = 0; i < detail.tabs.length; i++) {
      const tabEl = page.locator('.nav-tabs li a').nth(i);
      const tabText = (await tabEl.innerText().catch(() => '')).trim();
      if (!tabText) continue;
      await tabEl.click({ timeout: 5_000 }).catch(() => {});
      await settle(page, 5_000);
      await snap(page, `03c-detail-${tabText.replace(/\W+/g, '_').slice(0, 20)}`);
      const tabBtns = await page.locator('.tab-pane.active button, .tab-pane.active a.btn').allInnerTexts().catch(() => []);
      const tabCols = await page.locator('.tab-pane.active table thead th').allInnerTexts().catch(() => []);
      const tabLabels = await page.locator('.tab-pane.active label, .tab-pane.active .control-label').allInnerTexts().catch(() => []);
      console.log(`  DETAIL TAB "${tabText}": btns=[${tabBtns.filter(b=>b.trim()).join(', ')}] cols=[${tabCols.filter(c=>c.trim()).join(', ')}] fields=[${tabLabels.filter(l=>l.trim()).slice(0,8).join(', ')}]`);
    }
  }
});

test('04 — New Equipment form: fields, dropdowns, wizard steps', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await settle(page);

  const newBtn = page.locator('button, a').filter({ hasText: /^New equipment$/i }).first();
  if (!await newBtn.isVisible({ timeout: 8_000 }).catch(() => false)) {
    // Also try from equipment list page
    await page.goto(`${GAGE}/equipment`, { waitUntil: 'domcontentloaded', timeout: 20_000 }).catch(() => {});
    await settle(page);
  }
  const btn2 = page.locator('button, a').filter({ hasText: /new equipment/i }).first();
  if (!await btn2.isVisible({ timeout: 5_000 }).catch(() => false)) {
    console.log('No "New equipment" button found'); return;
  }
  await btn2.click();
  await settle(page);
  await snap(page, '04-new-equipment');
  await dump(page, 'NEW EQUIPMENT FORM');

  const dropdowns = await page.locator('ui-select, .ui-select-container, select').count();
  const required = await page.locator('[required], .required, label:has-text("*")').allInnerTexts().catch(() => []);
  const wizardSteps = await page.locator('.steps li, .wizard-step, [class*="step"]').allInnerTexts().catch(() => []);
  console.log(`  DROPDOWNS: ${dropdowns}`);
  console.log(`  REQUIRED:  ${required.filter(r => r.trim())}`);
  if (wizardSteps.length) console.log(`  WIZARD STEPS: ${wizardSteps.filter(s => s.trim())}`);

  await page.keyboard.press('Escape').catch(() => {});
});

test('05 — Quick Calibration form: fields, result options', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await settle(page);

  const btn = page.locator('button, a').filter({ hasText: /quick calibration/i }).first();
  if (!await btn.isVisible({ timeout: 8_000 }).catch(() => false)) {
    console.log('No quick calibration button'); return;
  }
  await btn.click();
  await settle(page);
  await snap(page, '05-quick-cal');
  await dump(page, 'QUICK CALIBRATION FORM');

  // Open each ui-select and capture options
  const selects = page.locator('ui-select, .ui-select-container');
  const selectCount = await selects.count();
  for (let i = 0; i < selectCount; i++) {
    await selects.nth(i).click().catch(() => {});
    await settle(page, 3_000);
    const opts = await page.locator('.ui-select-choices-row-inner, .ui-select-choices-row span').allInnerTexts().catch(() => []);
    if (opts.length) console.log(`  DROPDOWN ${i + 1} OPTIONS: ${opts.filter(o => o.trim()).slice(0, 15).join(', ')}`);
    await page.keyboard.press('Escape').catch(() => {});
  }
  await page.keyboard.press('Escape').catch(() => {});
});

test('06 — Calibration Records: columns, detail fields', async ({ page }) => {
  test.setTimeout(60_000);
  // Try multiple URLs
  for (const url of [`${GAGE}/calibration`, `${GAGE}/calibration-records`]) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 }).catch(() => {});
    await settle(page);
    if (await page.locator('table thead th').count().catch(() => 0) > 0) break;
  }
  // Try via sidebar link
  if (await page.locator('table thead th').count().catch(() => 0) === 0) {
    await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 20_000 });
    await settle(page);
    const link = page.locator('a').filter({ hasText: /calibration records/i }).first();
    if (await link.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await link.click(); await settle(page);
    }
  }
  await snap(page, '06a-cal-records');
  const info = await dump(page, 'CALIBRATION RECORDS PAGE');

  if (info.rowCount > 0) {
    await page.locator('table tbody tr').first().locator('a').first().click().catch(() => {});
    await settle(page);
    await snap(page, '06b-cal-detail');
    await dump(page, 'CAL RECORD DETAIL');
  }
});

test('07 — System Controls sub-pages: structure and CRUD buttons', async ({ page }) => {
  test.setTimeout(120_000);
  const pages = [
    ['Equipment groups', `${GAGE}/equipment-groups`],
    ['Equipment locations', `${GAGE}/equipment-locations`],
    ['Measurement units', `${GAGE}/measurement-units`],
    ['Asset types', `${GAGE}/asset-types`],
    ['Calibration points', `${GAGE}/calibration-points`],
    ['Equipment log', `${GAGE}/equipment-log`],
    ['Personnel groups', `${GAGE}/personnel-groups`],
  ];
  for (const [name, url] of pages) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => {});
    await settle(page, 8_000);
    const heading = await page.locator('h1, h2, h3, .page-title').first().innerText().catch(() => '');
    const cols = await page.locator('table thead th').allInnerTexts().catch(() => []);
    const btns = await page.locator('button:not([disabled]), a.btn').allInnerTexts().catch(() => []);
    console.log(`\nSC "${name}": heading="${heading.trim()}" | cols=[${cols.filter(c=>c.trim()).join(', ')}] | btns=[${btns.filter(b=>b.trim()).join(', ')}]`);
  }
  await snap(page, '07-sc-last');
});

test('09 — sidebar navigation: GRR, Reports sub-items, Cal Records, Equipment list', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await settle(page);

  const sidebar = page.locator('.page-sidebar-menu, .sidebar-menu, nav.sidebar ul, .sidebar ul.nav');

  async function clickSidebarLink(pattern: RegExp): Promise<boolean> {
    const link = sidebar.locator('a').filter({ hasText: pattern }).first();
    if (!await link.isVisible({ timeout: 3_000 }).catch(() => false)) {
      // try expanding parent items first
      const parents = sidebar.locator('li.has-sub > a, li.nav-item > a.dropdown-toggle');
      const pc = await parents.count();
      for (let i = 0; i < pc; i++) {
        await parents.nth(i).click().catch(() => {});
        await page.waitForTimeout(400);
        if (await link.isVisible({ timeout: 1_000 }).catch(() => false)) break;
      }
    }
    if (!await link.isVisible({ timeout: 3_000 }).catch(() => false)) return false;
    await link.click({ timeout: 5_000 }).catch(() => {});
    await settle(page, 15_000);
    return true;
  }

  // ── GRR page ──────────────────────────────────────────────────────────────
  const grrReached = await clickSidebarLink(/\bgrr\b/i);
  if (grrReached) {
    await snap(page, '09a-grr');
    await dump(page, 'GRR PAGE');
  } else {
    console.log('GRR sidebar link not found');
  }
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 20_000 });
  await settle(page);

  // ── Reports (expand + capture sub-items) ─────────────────────────────────
  const reportsToggle = sidebar.locator('a').filter({ hasText: /^reports$/i }).first();
  if (await reportsToggle.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await reportsToggle.click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(600);
    await snap(page, '09b-reports-expanded');
    const subLinks = await sidebar.locator('li ul a, li.sub-menu a, li.open a').allInnerTexts().catch(() => []);
    console.log('REPORTS SUB-LINKS:', subLinks.filter(l => l.trim()));

    // Click first visible sub-link
    const firstSub = sidebar.locator('li ul a, li.sub-menu a').first();
    if (await firstSub.isVisible({ timeout: 2_000 }).catch(() => false)) {
      const subLabel = (await firstSub.innerText().catch(() => '')).trim();
      await firstSub.click({ timeout: 5_000 }).catch(() => {});
      await settle(page, 12_000);
      await snap(page, '09c-report-sub');
      await dump(page, `REPORT: ${subLabel}`);
    }
  } else {
    console.log('Reports sidebar link not found');
  }
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 20_000 });
  await settle(page);

  // ── Calibration Records (list view) ──────────────────────────────────────
  const calReached = await clickSidebarLink(/calibration records/i);
  if (calReached) {
    await snap(page, '09d-cal-records-sidebar');
    const calInfo = await dump(page, 'CALIBRATION RECORDS (sidebar nav)');
    // Click first row if any
    if (calInfo.rowCount > 0) {
      await page.locator('table tbody tr').first().locator('a').first().click({ timeout: 5_000 }).catch(() => {});
      await settle(page, 10_000);
      await snap(page, '09e-cal-record-detail');
      await dump(page, 'CAL RECORD DETAIL (sidebar nav)');
      await page.goBack().catch(() => {});
      await settle(page, 5_000);
    }
    // Also check sub-links within Cal Records
    const calSubs = await sidebar.locator('a').filter({ hasText: /calibration/i }).allInnerTexts().catch(() => []);
    console.log('CALIBRATION sidebar sub-links:', calSubs.filter(l => l.trim()));
  } else {
    console.log('Calibration Records sidebar link not found');
  }
  await page.goto(DASH, { waitUntil: 'domcontentloaded', timeout: 20_000 });
  await settle(page);

  // ── Equipment list (sidebar expand → All equipment or similar) ────────────
  const equipToggle = sidebar.locator('a').filter({ hasText: /^equipment$/i }).first();
  if (await equipToggle.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await equipToggle.click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(600);
    await snap(page, '09f-equipment-expanded');
    const equipSubs = await sidebar.locator('li ul a, li.sub-menu a').allInnerTexts().catch(() => []);
    console.log('EQUIPMENT SUB-LINKS:', equipSubs.filter(l => l.trim()));

    // Click the first sub-link (likely "All equipment" or similar)
    const firstEquipSub = sidebar.locator('li ul a, li.sub-menu a').filter({ hasText: /equipment/i }).first();
    if (await firstEquipSub.isVisible({ timeout: 2_000 }).catch(() => false)) {
      const label = (await firstEquipSub.innerText().catch(() => '')).trim();
      await firstEquipSub.click({ timeout: 5_000 }).catch(() => {});
      await settle(page, 12_000);
      await snap(page, '09g-equipment-list');
      await dump(page, `EQUIPMENT LIST: ${label}`);
    }
  } else {
    console.log('Equipment sidebar link not found or is a direct link');
    // Equipment might be a direct link on this sidebar
    const equipLink = sidebar.locator('a').filter({ hasText: /equipment/i }).first();
    if (await equipLink.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await equipLink.click({ timeout: 5_000 }).catch(() => {});
      await settle(page, 12_000);
      await snap(page, '09g-equipment-list');
      await dump(page, 'EQUIPMENT LIST (direct)');
    }
  }
});

test('08 — Settings page fields', async ({ page }) => {
  test.setTimeout(30_000);
  await page.goto(`${GAGE}/settings`, { waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => {});
  await settle(page);
  await snap(page, '08-settings');
  await dump(page, 'SETTINGS PAGE');
});
