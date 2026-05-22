/**
 * Standalone fix script for two qa-auto issues:
 * 1. Enable "Add Personnel" permission for isoadmin in PeopleQuest
 * 2. Investigate DocuQuest data-seed document state
 *
 * Run with: npx ts-node --esm scripts/fix-issues.ts
 * OR as a standalone playwright script via node.
 */

import { chromium, Browser, Page } from 'playwright';

const BASE_URL = 'https://qa-auto.intellaquest.com';
const AUTH_PROVIDER = 'https://qa-autosso.intellaquest.com';
const ADMIN_USERNAME = 'administrator_admin';
const ADMIN_PASSWORD = 'Asd123!@#';
const ISOADMIN_USERNAME = 'isoadmin';
const ISOADMIN_PASSWORD = 'AljsRnCtV4qcQv5KFfHwj*1';

// Non-headless Chrome UA that passes WAF
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.7632.6 Safari/537.36';

async function loginAs(page: Page, username: string, password: string) {
  console.log(`\n[LOGIN] Navigating as ${username}...`);
  await page.goto(`${BASE_URL}/docuquest/sites/qa-auto/dashboard`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => {});

  if (page.url().includes('dashboard')) {
    console.log(`[LOGIN] Already on dashboard`);
    return;
  }

  // Wait for STS login page
  await page.waitForURL(new RegExp(new URL(AUTH_PROVIDER).hostname), { timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');

  const usernameInput = page.locator('#userName');
  const passwordInput = page.locator('#id_password');
  await usernameInput.waitFor({ state: 'visible', timeout: 15_000 });
  await passwordInput.waitFor({ state: 'visible', timeout: 15_000 });

  await usernameInput.fill(username);
  await passwordInput.fill(password);
  await page.getByRole('button', { name: /login/i }).click();

  // Wait for redirect back to portal
  const baseUrlHost = new URL(BASE_URL).hostname;
  await page.waitForURL((url) => new URL(url).hostname === baseUrlHost, { timeout: 90_000 });
  await page.waitForLoadState('load').catch(() => {});
  await page
    .waitForURL((u) => !u.pathname.includes('signin-oidc'), { timeout: 15_000 })
    .catch(() => {});
  await page.waitForLoadState('domcontentloaded');
  console.log(`[LOGIN] Logged in as ${username}, URL: ${page.url()}`);
}

async function takeScreenshot(page: Page, name: string) {
  const filename = `scripts/screenshots/${name}-${Date.now()}.png`;
  await page.screenshot({ path: filename, fullPage: true });
  console.log(`[SCREENSHOT] ${filename}`);
}

async function issue1_fixAddPersonnelPermission(browser: Browser) {
  console.log('\n' + '='.repeat(60));
  console.log('ISSUE 1: Fixing Add Personnel permission for isoadmin');
  console.log('='.repeat(60));

  const context = await browser.newContext({ userAgent: USER_AGENT });
  const page = await context.newPage();

  try {
    await loginAs(page, ADMIN_USERNAME, ADMIN_PASSWORD);

    // Navigate to System Setup → Permission Profiles
    console.log('\n[SS] Navigating to System Setup...');
    await page.goto(`${BASE_URL}/isoquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await takeScreenshot(page, 'ss-dashboard');

    // First: find which permission profile isoadmin is assigned to
    // Navigate to All Personnel in System Setup
    console.log('[SS] Looking for All Personnel to find isoadmin profile...');

    // Try navigating to SS users/personnel
    const navLinks = await page.locator('a[href*="personnel"], a[href*="users"]').all();
    console.log(`[SS] Found ${navLinks.length} personnel/users nav links`);

    // Take screenshot of SS dashboard with navigation visible
    await takeScreenshot(page, 'ss-dashboard-nav');

    // Try to find the sidebar links
    const sidebarLinks = await page.locator('.sidebar a, nav a, [ng-controller] a').all();
    console.log(`[SS] Found ${sidebarLinks.length} sidebar links`);

    for (const link of sidebarLinks.slice(0, 20)) {
      const text = await link.textContent().catch(() => '');
      const href = await link.getAttribute('href').catch(() => '');
      if (text?.trim()) {
        console.log(`  Link: "${text.trim()}" → ${href}`);
      }
    }

    // Navigate directly to Permission Profiles in System Setup
    console.log('\n[SS] Navigating to Permission Profiles...');

    // Try the SS permission profiles path
    const permProfilePaths = [
      '/isoquest/sites/qa-auto/permission-profiles',
      '/isoquest/sites/qa-auto/permissionprofiles',
      '/isoquest/sites/qa-auto/roles',
      '/isoquest/sites/qa-auto/security',
    ];

    let foundPermProfiles = false;
    for (const path of permProfilePaths) {
      console.log(`[SS] Trying: ${BASE_URL}${path}`);
      await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      console.log(`  → Landed at: ${url}`);
      if (!url.includes('dashboard') && !url.includes('error') && !url.includes('404')) {
        foundPermProfiles = true;
        await takeScreenshot(page, `ss-perm-profiles-${path.split('/').pop()}`);
        break;
      }
    }

    if (!foundPermProfiles) {
      // Navigate via UI clicks
      console.log('[SS] Direct nav failed, trying UI clicks...');
      await page.goto(`${BASE_URL}/isoquest/sites/qa-auto/dashboard`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForLoadState('networkidle').catch(() => {});
      await takeScreenshot(page, 'ss-dashboard-for-nav');

      // Look for permission profiles in nav
      const permLinks = page.locator('a, button').filter({ hasText: /permission|profile|role|security/i });
      const permCount = await permLinks.count();
      console.log(`[SS] Found ${permCount} permission-related links`);
      for (let i = 0; i < Math.min(permCount, 5); i++) {
        const text = await permLinks.nth(i).textContent();
        const href = await permLinks.nth(i).getAttribute('href');
        console.log(`  ${i}: "${text?.trim()}" → ${href}`);
      }
      if (permCount > 0) {
        await permLinks.first().click();
        await page.waitForLoadState('networkidle').catch(() => {});
        await takeScreenshot(page, 'ss-perm-after-click');
      }
    }

    // Now look for isoadmin user to find their profile
    // Navigate to All Users in SS
    console.log('\n[SS] Looking for isoadmin user profile assignment...');
    const userPaths = [
      '/isoquest/sites/qa-auto/users',
      '/isoquest/sites/qa-auto/personnel',
      '/isoquest/sites/qa-auto/members',
    ];

    for (const path of userPaths) {
      console.log(`[SS] Trying users path: ${BASE_URL}${path}`);
      await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      console.log(`  → Landed at: ${url}`);
      if (!url.includes('dashboard') && !url.includes('error')) {
        await takeScreenshot(page, `ss-users-${path.split('/').pop()}`);

        // Search for isoadmin
        const searchBox = page.locator('input[type="search"], input[placeholder*="search" i], input[ng-model*="search" i]');
        if (await searchBox.isVisible().catch(() => false)) {
          await searchBox.fill('isoadmin');
          await page.waitForTimeout(2000);
          await takeScreenshot(page, 'ss-users-isoadmin-search');
        }
        break;
      }
    }

    // Try another approach: navigate to PeopleQuest Permission Profiles
    console.log('\n[PQ] Looking for PeopleQuest permission profiles...');
    await page.goto(`${BASE_URL}/peoplequest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await takeScreenshot(page, 'pq-dashboard-admin');

    // Look at the full page HTML to understand the navigation structure
    const pageTitle = await page.title();
    console.log(`[PQ] Page title: ${pageTitle}`);

    // Get all links on the page
    const allLinks = await page.locator('a[href]').all();
    const linkInfo: Array<{text: string, href: string}> = [];
    for (const link of allLinks.slice(0, 50)) {
      const text = (await link.textContent().catch(() => '') ?? '').trim();
      const href = await link.getAttribute('href').catch(() => '') ?? '';
      if (text && href) {
        linkInfo.push({ text, href });
      }
    }
    console.log('[PQ] Navigation links:');
    linkInfo.forEach(l => console.log(`  "${l.text}" → ${l.href}`));

  } finally {
    await context.close();
  }
}

async function issue1_findAndFixPermissions(browser: Browser) {
  console.log('\n' + '='.repeat(60));
  console.log('ISSUE 1 (Phase 2): Finding and fixing permission profile');
  console.log('='.repeat(60));

  const context = await browser.newContext({ userAgent: USER_AGENT });
  const page = await context.newPage();

  try {
    await loginAs(page, ADMIN_USERNAME, ADMIN_PASSWORD);

    // Navigate to System Setup
    console.log('\n[SS] Going to System Setup...');
    await page.goto(`${BASE_URL}/isoquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});

    // Get current page URL and take screenshot
    console.log(`Current URL: ${page.url()}`);
    await takeScreenshot(page, 'phase2-ss-dashboard');

    // Look at the nav structure more carefully
    const navHTML = await page.locator('nav, .sidebar, [ng-controller*="nav" i], [ng-controller*="menu" i]').first().innerHTML().catch(() => 'not found');
    console.log(`Nav HTML (first 2000 chars): ${navHTML.substring(0, 2000)}`);

    // Try to find Permission Profiles link
    const allAnchors = page.locator('a');
    const count = await allAnchors.count();
    console.log(`Total anchors: ${count}`);

    for (let i = 0; i < Math.min(count, 30); i++) {
      const text = await allAnchors.nth(i).textContent().catch(() => '');
      const href = await allAnchors.nth(i).getAttribute('href').catch(() => '');
      if (text?.trim()) {
        console.log(`  [${i}] "${text.trim()}" → ${href}`);
      }
    }

  } finally {
    await context.close();
  }
}

async function issue2_checkDocuQuestSeedDocs(browser: Browser) {
  console.log('\n' + '='.repeat(60));
  console.log('ISSUE 2: Checking DocuQuest data-seed document state');
  console.log('='.repeat(60));

  const context = await browser.newContext({ userAgent: USER_AGENT });
  const page = await context.newPage();

  try {
    await loginAs(page, ISOADMIN_USERNAME, ISOADMIN_PASSWORD);

    console.log('\n[DQ] Navigating to DocuQuest dashboard...');
    await page.goto(`${BASE_URL}/docuquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.waitForLoadState('networkidle').catch(() => {});
    await takeScreenshot(page, 'dq-dashboard-overview');

    // Get dashboard summary counts
    const pageContent = await page.content();
    console.log(`[DQ] Dashboard URL: ${page.url()}`);

    // Look for dashboard tables/counts
    const tableHeaders = await page.locator('h2, h3, h4, .panel-heading, .widget-title').all();
    for (const header of tableHeaders) {
      const text = await header.textContent().catch(() => '');
      if (text?.trim()) {
        console.log(`  Header: "${text.trim()}"`);
      }
    }

    // Look for Draft, Approvals, Issued sections
    const sectionTitles = ['Draft', 'Approvals', 'Issued', 'Archived'];
    for (const title of sectionTitles) {
      const section = page.locator(`*:has-text("${title}")`).first();
      if (await section.isVisible().catch(() => false)) {
        console.log(`\n[DQ] Found section: ${title}`);
      }
    }

    // Check each tab/section for E2E-SEED documents
    const tabLinks = page.locator('a[href*="draft"], a[href*="approval"], a[href*="issued"]');
    const tabCount = await tabLinks.count();
    console.log(`\n[DQ] Found ${tabCount} tab links`);

    // Navigate to All Documents / Managed Documents
    const managedPaths = [
      '/docuquest/sites/qa-auto/documents',
      '/docuquest/sites/qa-auto/all-documents',
      '/docuquest/sites/qa-auto/manage',
    ];

    for (const path of managedPaths) {
      await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      if (!url.includes('dashboard')) {
        console.log(`\n[DQ] Found documents page at: ${url}`);
        await takeScreenshot(page, 'dq-all-documents');
        break;
      }
    }

    // Try the workflow tabs
    console.log('\n[DQ] Checking workflow tabs...');
    const workflowPaths = [
      '/docuquest/sites/qa-auto/workflow/draft',
      '/docuquest/sites/qa-auto/workflow/approvals',
      '/docuquest/sites/qa-auto/workflow/issued',
      '/docuquest/sites/qa-auto/workflow',
    ];

    for (const path of workflowPaths) {
      await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded', timeout: 15_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const url = page.url();
      console.log(`[DQ] Path ${path} → ${url}`);
      if (!url.includes('dashboard')) {
        await takeScreenshot(page, `dq-workflow-${path.split('/').pop()}`);
        // Look for E2E-SEED documents
        const rows = await page.locator('tr, .doc-row, [ng-repeat]').all();
        console.log(`  Found ${rows.length} rows`);
        break;
      }
    }

    // Try the management/control center
    console.log('\n[DQ] Trying management paths...');
    await page.goto(`${BASE_URL}/docuquest/sites/qa-auto/dashboard`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForLoadState('networkidle').catch(() => {});

    // Get all links from dashboard
    const dashLinks = await page.locator('a[href]').all();
    console.log(`[DQ] Dashboard links:`);
    for (const link of dashLinks.slice(0, 30)) {
      const text = ((await link.textContent().catch(() => '')) ?? '').trim();
      const href = await link.getAttribute('href').catch(() => '') ?? '';
      if (text && href && href.includes('docuquest')) {
        console.log(`  "${text}" → ${href}`);
      }
    }

  } finally {
    await context.close();
  }
}

async function main() {
  // Create screenshots directory
  const fs = await import('fs');
  const path = await import('path');
  const screenshotDir = path.join(process.cwd(), 'scripts', 'screenshots');
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }
  console.log(`Screenshots will be saved to: ${screenshotDir}`);

  const browser = await chromium.launch({
    headless: false,
    args: ['--start-maximized'],
  });

  try {
    await issue1_fixAddPersonnelPermission(browser);
    await issue2_checkDocuQuestSeedDocs(browser);
  } finally {
    await browser.close();
  }

  console.log('\n' + '='.repeat(60));
  console.log('Script completed. Check screenshots/ directory.');
  console.log('='.repeat(60));
}

main().catch(console.error);
