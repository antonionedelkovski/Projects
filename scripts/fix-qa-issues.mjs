/**
 * Standalone fix script for two qa-auto issues.
 * Run: node scripts/fix-qa-issues.mjs
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE_URL = 'https://qa-auto.intellaquest.com';
const AUTH_PROVIDER_HOST = 'qa-autosso.intellaquest.com';
const ADMIN_USERNAME = 'administrator_admin';
const ADMIN_PASSWORD = 'Asd123!@#';
const ISOADMIN_USERNAME = 'isoadmin';
const ISOADMIN_PASSWORD = 'AljsRnCtV4qcQv5KFfHwj*1';
const AUTOMATION_ADMIN_PASSWORD = 'Asd123!@#';

// WAF bypass
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.7632.6 Safari/537.36';

const screenshotDir = path.join(__dirname, 'screenshots');
if (!fs.existsSync(screenshotDir)) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

let idx = 0;
async function ss(page, label) {
  const file = path.join(screenshotDir, `${String(++idx).padStart(3, '0')}-${label}.png`);
  await page.screenshot({ path: file, fullPage: true }).catch(() => {});
  console.log(`  [SS] ${path.basename(file)}`);
}

async function loginAs(page, username, password) {
  console.log(`\n[LOGIN] as ${username}`);

  // Navigate to DQ dashboard — will redirect to SSO if not logged in
  await page.goto(`${BASE_URL}/docuquest/sites/qa-auto/dashboard`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });

  // Wait for page to settle (may do redirects)
  await page.waitForLoadState('load', { timeout: 45_000 }).catch(() => {});

  const currentUrl = page.url();
  console.log(`[LOGIN] After initial nav: ${currentUrl}`);

  // Check if we're already on the portal
  if (currentUrl.includes('qa-auto.intellaquest.com') && currentUrl.includes('dashboard')) {
    console.log(`[LOGIN] Already authenticated`);
    return;
  }

  // We should be on the SSO login page
  if (!currentUrl.includes(AUTH_PROVIDER_HOST)) {
    // Wait a bit more for redirect to complete
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(2000);
    const url2 = page.url();
    console.log(`[LOGIN] After waiting: ${url2}`);
    if (!url2.includes(AUTH_PROVIDER_HOST) && url2.includes('dashboard')) {
      console.log(`[LOGIN] Already on dashboard`);
      return;
    }
  }

  await ss(page, 'login-page');

  // Fill login form
  const usernameInput = page.locator('#userName');
  const passwordInput = page.locator('#id_password');

  await usernameInput.waitFor({ state: 'visible', timeout: 20_000 });
  await usernameInput.fill(username);
  await passwordInput.fill(password);
  await ss(page, 'login-filled');

  await page.getByRole('button', { name: /login/i }).click();
  console.log(`[LOGIN] Submitted credentials`);

  // Wait for the redirect to complete — watch for either dashboard or signin-oidc → dashboard
  // Use polling instead of waitForURL to handle multi-hop redirects
  let landed = false;
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(1000);
    const url = page.url();
    if (url.includes('qa-auto.intellaquest.com') && url.includes('dashboard')) {
      console.log(`[LOGIN] Landed on dashboard: ${url}`);
      landed = true;
      break;
    }
    if (i % 5 === 0) console.log(`[LOGIN] Waiting... (${i}s) current: ${url}`);
  }

  if (!landed) {
    await ss(page, 'login-stuck');
    throw new Error(`[LOGIN] Failed to reach dashboard after 60s. URL: ${page.url()}`);
  }

  await page.waitForLoadState('domcontentloaded');
  console.log(`[LOGIN] Success — ${page.url()}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// ISSUE 1: Fix Add Personnel permission
// ─────────────────────────────────────────────────────────────────────────────
async function issue1(browser) {
  console.log('\n' + '━'.repeat(70));
  console.log('ISSUE 1: Fix Add Personnel permission for isoadmin in PeopleQuest');
  console.log('━'.repeat(70));

  const ctx = await browser.newContext({ userAgent: USER_AGENT });
  const page = await ctx.newPage();

  try {
    await loginAs(page, ADMIN_USERNAME, ADMIN_PASSWORD);
    await ss(page, 'admin-dashboard');

    // ── Phase A: Navigate to System Setup to understand the URL structure ──
    console.log('\n[SS] Going to System Setup...');
    await page.goto(`${BASE_URL}/isoquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded', timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await ss(page, 'ss-dashboard');

    // Gather all links to understand structure
    const allLinks = await page.$$eval('a[href]', els =>
      els.map(a => ({ text: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' }))
        .filter(l => l.text.length > 0)
    );
    console.log('[SS] All links on SS dashboard:');
    allLinks.forEach(l => console.log(`  "${l.text}" → ${l.href}`));

    // ── Phase B: Find isoadmin's permission profile ──
    // Try All Personnel page
    console.log('\n[SS] Looking for All Personnel or Users page...');

    // Based on the app structure, all-personnel is typically under the site
    const tryPaths = [
      '/isoquest/sites/qa-auto/all-personnel',
      '/isoquest/sites/qa-auto/personnel',
      '/isoquest/sites/qa-auto/users',
      '/isoquest/sites/qa-auto/members',
    ];

    for (const p of tryPaths) {
      await page.goto(`${BASE_URL}${p}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      console.log(`  ${p} → ${url}`);
      if (!url.includes('/dashboard')) {
        await ss(page, `ss-personnel-found`);
        console.log(`  ✓ Found personnel page`);

        // Get page content summary
        const rows = await page.$$eval('tr', trs => trs.map(tr => tr.textContent?.trim() ?? '').filter(t => t.length > 0));
        console.log(`  Table rows (first 10):`, rows.slice(0, 10));

        // Search for isoadmin
        const searchBoxes = page.locator('input[type="search"], input[placeholder*="search" i], input[ng-model*="search" i], input[name*="search" i]');
        const searchCount = await searchBoxes.count();
        console.log(`  Search boxes found: ${searchCount}`);

        if (searchCount > 0) {
          await searchBoxes.first().fill('isoadmin');
          await page.waitForTimeout(2000);
          await ss(page, 'ss-personnel-isoadmin-search');
          const afterSearch = await page.$$eval('tr', trs => trs.map(tr => tr.textContent?.trim() ?? '').filter(t => t.length > 0));
          console.log(`  After search rows:`, afterSearch.slice(0, 10));
        }
        break;
      }
    }

    // ── Phase C: Find PeopleQuest Permission Profiles ──
    console.log('\n[PQ] Navigating to PeopleQuest...');
    await page.goto(`${BASE_URL}/peoplequest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded', timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await ss(page, 'pq-dashboard-admin');

    const pqLinks = await page.$$eval('a[href]', els =>
      els.map(a => ({ text: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' }))
        .filter(l => l.text.length > 0)
    );
    console.log('[PQ] All links on PQ dashboard:');
    pqLinks.forEach(l => console.log(`  "${l.text}" → ${l.href}`));

    // Try to find System Controls in PQ sidebar
    const pqSystemControlsLinks = pqLinks.filter(l =>
      /system.control|permission.profile|admin|setting/i.test(l.text)
    );
    console.log('[PQ] System controls related links:', pqSystemControlsLinks);

    // Try navigating to PQ System Controls paths
    const pqScPaths = [
      '/peoplequest/sites/qa-auto/systemcontrols',
      '/peoplequest/sites/qa-auto/system-controls',
      '/peoplequest/sites/qa-auto/admin',
      '/peoplequest/sites/qa-auto/settings',
    ];

    for (const p of pqScPaths) {
      await page.goto(`${BASE_URL}${p}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      console.log(`  ${p} → ${url}`);
      if (!url.includes('/dashboard')) {
        await ss(page, `pq-sc-found`);
        console.log(`  ✓ Found PQ System Controls`);

        const scLinks = await page.$$eval('a[href]', els =>
          els.map(a => ({ text: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' }))
            .filter(l => l.text.length > 0)
        );
        console.log('[PQ SC] Links:', scLinks.map(l => `"${l.text}" → ${l.href}`).join('\n  '));
        break;
      }
    }

    // ── Phase D: Click System Controls in PQ sidebar ──
    console.log('\n[PQ] Trying to expand System Controls in sidebar...');
    await page.goto(`${BASE_URL}/peoplequest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded', timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});

    // Look for expandable nav items in sidebar
    const sidebarItems = await page.$$eval(
      '.sidebar li, .sidebar a, nav li, #nav li, [ng-controller*="nav" i] li',
      els => els.map(el => ({
        tag: el.tagName,
        text: el.textContent?.trim() ?? '',
        class: el.className,
        href: el.tagName === 'A' ? el.getAttribute('href') : '',
      })).filter(e => e.text.length > 0)
    );
    console.log('[PQ] Sidebar items:', JSON.stringify(sidebarItems.slice(0, 30), null, 2));

    // Specifically look for "System Controls" expandable item
    const sysCtrl = page.locator('a, button, li, span').filter({ hasText: /system controls/i }).first();
    if (await sysCtrl.isVisible().catch(() => false)) {
      console.log('[PQ] Found System Controls in nav, clicking...');
      await sysCtrl.click();
      await page.waitForTimeout(1000);
      await ss(page, 'pq-sysctrl-expanded');

      // Look for Permission Profiles link now
      const permProf = page.locator('a').filter({ hasText: /permission.profile/i }).first();
      if (await permProf.isVisible().catch(() => false)) {
        const href = await permProf.getAttribute('href');
        console.log(`[PQ] Found Permission Profiles link: ${href}`);
        await permProf.click();
        await page.waitForLoadState('networkidle').catch(() => {});
        await ss(page, 'pq-permission-profiles');

        const profLinks = await page.$$eval('a[href]', els =>
          els.map(a => ({ text: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' }))
            .filter(l => l.text.length > 0)
        );
        console.log('[PQ PP] Links:', profLinks);

        // Look for table of profiles
        const rows = await page.$$eval('tr', trs =>
          trs.map(tr => tr.textContent?.trim() ?? '').filter(t => t.length > 0)
        );
        console.log('[PQ PP] Profile rows:', rows.slice(0, 20));
      }
    } else {
      console.log('[PQ] No "System Controls" visible in nav');
    }

    console.log('\n[ISSUE 1] Exploration complete — see screenshots');

  } finally {
    await ctx.close();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ISSUE 2: Check DocuQuest data-seed documents
// ─────────────────────────────────────────────────────────────────────────────
async function issue2_asIsoadmin(browser) {
  console.log('\n' + '━'.repeat(70));
  console.log('ISSUE 2: DocuQuest data-seed document check (as isoadmin)');
  console.log('━'.repeat(70));

  const ctx = await browser.newContext({ userAgent: USER_AGENT });
  const page = await ctx.newPage();

  try {
    await loginAs(page, ISOADMIN_USERNAME, ISOADMIN_PASSWORD);

    console.log('\n[DQ] Navigating to DocuQuest dashboard...');
    await page.goto(`${BASE_URL}/docuquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded', timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await ss(page, 'dq-dashboard-isoadmin');

    // Get all dashboard links
    const dqLinks = await page.$$eval('a[href]', els =>
      els.map(a => ({ text: a.textContent?.trim() ?? '', href: a.getAttribute('href') ?? '' }))
        .filter(l => l.text.length > 0)
    );
    console.log('[DQ] Dashboard links:', dqLinks.map(l => `"${l.text}" → ${l.href}`).join('\n  '));

    // Check workflow tabs
    const wfTabs = [
      { tab: 'Draft', paths: ['/docuquest/sites/qa-auto/workflow/draft', '/docuquest/sites/qa-auto/draft'] },
      { tab: 'Approvals', paths: ['/docuquest/sites/qa-auto/workflow/approvals', '/docuquest/sites/qa-auto/approvals'] },
      { tab: 'Issued', paths: ['/docuquest/sites/qa-auto/workflow/issued', '/docuquest/sites/qa-auto/issued'] },
    ];

    for (const { tab, paths } of wfTabs) {
      console.log(`\n[DQ] Checking ${tab} tab...`);
      let found = false;
      for (const p of paths) {
        await page.goto(`${BASE_URL}${p}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
        await page.waitForLoadState('networkidle').catch(() => {});
        const url = page.url();
        if (!url.includes('/dashboard')) {
          found = true;
          await ss(page, `dq-${tab.toLowerCase()}-tab`);
          const rows = await page.$$eval('tr, [ng-repeat]', els =>
            els.map(el => el.textContent?.trim() ?? '').filter(t => t.length > 3 && t.length < 300)
          );
          console.log(`  ${tab} rows (first 15):`, rows.slice(0, 15));
          const seedRows = rows.filter(r => /e2e-seed/i.test(r));
          console.log(`  E2E-SEED rows: ${seedRows.length}`, seedRows);
          break;
        }
      }
      if (!found) {
        // Try clicking a tab link in the UI
        const tabLink = page.locator('a, button, li').filter({ hasText: new RegExp(tab, 'i') }).first();
        if (await tabLink.isVisible().catch(() => false)) {
          await tabLink.click();
          await page.waitForLoadState('networkidle').catch(() => {});
          await ss(page, `dq-${tab.toLowerCase()}-via-click`);
          const rows = await page.$$eval('tr, [ng-repeat]', els =>
            els.map(el => el.textContent?.trim() ?? '').filter(t => t.length > 3 && t.length < 300)
          );
          console.log(`  ${tab} rows via click:`, rows.slice(0, 10));
        } else {
          console.log(`  Could not find ${tab} tab`);
        }
      }
    }

    // Look at dashboard summary cards/widgets
    const dashboardWidgets = await page.$$eval(
      '.dashboard-widget, .panel, .card, [class*="widget"], [class*="panel"]',
      els => els.map(el => el.textContent?.trim() ?? '').filter(t => t.length > 0).slice(0, 10)
    );
    console.log('\n[DQ] Dashboard widgets text:', dashboardWidgets);

  } finally {
    await ctx.close();
  }
}

async function issue2_asAutomationAdmin(browser) {
  console.log('\n[DQ] Checking pending approvals as automation_admin...');

  const ctx = await browser.newContext({ userAgent: USER_AGENT });
  const page = await ctx.newPage();

  try {
    await loginAs(page, 'automation_admin', AUTOMATION_ADMIN_PASSWORD);
    await ss(page, 'automation-admin-dashboard');

    await page.goto(`${BASE_URL}/docuquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded', timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await ss(page, 'dq-dashboard-automation-admin');

    // Check approvals
    const approvalPaths = [
      '/docuquest/sites/qa-auto/workflow/approvals',
      '/docuquest/sites/qa-auto/approvals',
      '/docuquest/sites/qa-auto/my-approvals',
    ];
    for (const p of approvalPaths) {
      await page.goto(`${BASE_URL}${p}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      if (!url.includes('/dashboard')) {
        await ss(page, 'dq-approvals-automation-admin');
        const rows = await page.$$eval('tr, [ng-repeat]', els =>
          els.map(el => el.textContent?.trim() ?? '').filter(t => t.length > 3 && t.length < 300)
        );
        console.log('[DQ] Approvals rows as automation_admin:', rows.slice(0, 20));
        const seedRows = rows.filter(r => /e2e-seed/i.test(r));
        console.log('[DQ] E2E-SEED docs in approvals:', seedRows);
        break;
      }
    }
  } catch (err) {
    console.log(`[DQ] automation_admin login failed: ${err.message}`);
  } finally {
    await ctx.close();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({
  headless: false,
  slowMo: 200,
  args: ['--start-maximized', '--disable-blink-features=AutomationControlled'],
});

try {
  await issue1(browser);
  await issue2_asIsoadmin(browser);
  await issue2_asAutomationAdmin(browser);
} catch (err) {
  console.error('Fatal error:', err.message);
} finally {
  await browser.close();
}

console.log('\n' + '━'.repeat(70));
console.log(`Screenshots saved in: ${screenshotDir}`);
console.log('━'.repeat(70));
