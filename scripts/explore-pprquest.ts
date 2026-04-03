/**
 * Explore the PPRQuest module — capture sidebar, dashboard, pages, DOM structure.
 *
 * Usage:
 *   npx ts-node scripts/explore-pprquest.ts
 *
 * Uses .auth/user.json storage state.
 * Output: temp/pprquest-exploration.md + screenshots in temp/pprquest-screenshots/
 */
import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE = 'https://portalqa.isoquestonline.com';
const PPR_BASE = '/pprquest/sites/lawrence-qa';
const AUTH_HOST = 'stsqa.isoquestonline.com';
const USERNAME = 'isoadmin';
const PASSWORD = 'Florida1998!';

async function main() {
  const browser = await chromium.launch({ headless: true });

  let context;
  const storageStatePath = path.resolve('.auth/user.json');
  if (fs.existsSync(storageStatePath)) {
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      storageState: storageStatePath,
    });
  } else {
    context = await browser.newContext({ ignoreHTTPSErrors: true });
  }

  const page = await context.newPage();
  const screenshotDir = path.resolve('temp/pprquest-screenshots');
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });

  const output: string[] = ['# PPRQuest App Exploration\n'];

  // Authenticate
  console.log('Verifying authentication...');
  await page.goto(`${BASE}/docuquest/sites/lawrence-qa/dashboard`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await page.waitForLoadState('networkidle').catch(() => {});

  if (page.url().includes(AUTH_HOST)) {
    console.log('Logging in...');
    await page.getByRole('textbox').first().fill(USERNAME);
    await page.locator('input[type="password"]').fill(PASSWORD);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForURL(/dashboard/, { timeout: 60_000 });
  }
  console.log('Authenticated');

  // ── 1. Dashboard ──
  console.log('\n=== DASHBOARD ===');
  output.push('## Dashboard\n');
  await page.goto(`${BASE}${PPR_BASE}/dashboard`, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(screenshotDir, '01-dashboard.png'), fullPage: true });

  const dashboardUrl = page.url();
  output.push(`URL: ${dashboardUrl}\n`);

  // Sidebar links
  const sidebarLinks = await page.evaluate(() => {
    const links = document.querySelectorAll('ul > li > a');
    return Array.from(links)
      .map(a => ({
        text: a.textContent?.replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim() || '',
        href: a.getAttribute('href') || '',
      }))
      .filter(l => l.text.length > 0);
  });
  output.push('### Sidebar Links\n');
  for (const link of sidebarLinks) {
    output.push(`- **${link.text}** → \`${link.href}\``);
  }
  output.push('');

  // Section headings
  const sections = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,[role="heading"]'))
      .map(h => h.textContent?.trim())
      .filter(t => t && t.length > 2);
  });
  output.push('### Section Headings\n');
  output.push(JSON.stringify(sections, null, 2));
  output.push('');

  // Buttons
  const buttons = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, a.btn, [class*="btn"]'))
      .map(b => b.textContent?.trim())
      .filter(t => t && t.length > 1 && t.length < 100);
  });
  output.push('### Buttons\n');
  output.push(JSON.stringify(buttons, null, 2));
  output.push('');

  // Status tabs
  const tabs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('[role="tab"], .nav-tabs a, .nav-tabs li, .status-tab'))
      .map(t => t.textContent?.trim())
      .filter(t => t && t.length > 0);
  });
  output.push('### Status Tabs\n');
  output.push(JSON.stringify(tabs, null, 2));
  output.push('');

  // Tables
  const tableHeaders = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('table thead th, [role="columnheader"]'))
      .map(h => h.textContent?.trim())
      .filter(t => t && t.length > 0);
  });
  output.push('### Table Headers\n');
  output.push(JSON.stringify(tableHeaders, null, 2));
  output.push('');

  // ── 2. Detail Page ──
  console.log('\n=== DETAIL PAGE ===');
  output.push('## Detail Page\n');
  const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a').first();
  if (await firstLink.isVisible().catch(() => false)) {
    await firstLink.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(3000);
    output.push(`URL: ${page.url()}\n`);
    await page.screenshot({ path: path.join(screenshotDir, '02-detail.png'), fullPage: true });

    const detailTabs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('[role="tab"], .nav-tabs a, .nav-tabs li'))
        .map(t => t.textContent?.trim())
        .filter(t => t && t.length > 1 && t.length < 100);
    });
    output.push('### Detail Tabs\n');
    output.push(JSON.stringify(detailTabs, null, 2));
    output.push('');

    const detailButtons = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('button, a.btn, [class*="btn"]'))
        .map(b => b.textContent?.trim())
        .filter(t => t && t.length > 1 && t.length < 100);
    });
    output.push('### Detail Buttons\n');
    output.push(JSON.stringify(detailButtons, null, 2));
    output.push('');

    const fieldLabels = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('label, dt, th, .form-group label'))
        .map(l => l.textContent?.trim())
        .filter(t => t && t.length > 1 && t.length < 100);
    });
    output.push('### Field Labels\n');
    output.push(JSON.stringify(fieldLabels.slice(0, 50), null, 2));
    output.push('');

    // Resolution matrix
    const resolutionElements = await page.evaluate(() => {
      const els = document.querySelectorAll('[class*="resolution"], [class*="matrix"], th:has(~ th)');
      return Array.from(els).map(e => ({
        tag: e.tagName,
        class: e.className,
        text: e.textContent?.trim().slice(0, 200),
      }));
    });
    output.push('### Resolution Matrix Elements\n');
    output.push(JSON.stringify(resolutionElements, null, 2));
    output.push('');
  } else {
    output.push('No data rows found on dashboard to navigate to detail\n');
  }

  // ── 3. All Problems ──
  console.log('\n=== ALL PROBLEMS ===');
  output.push('## All Problems\n');
  await page.goto(`${BASE}${PPR_BASE}/problems/all-problems`, { waitUntil: 'networkidle', timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(screenshotDir, '03-all-problems.png'), fullPage: true });
  output.push(`URL: ${page.url()}\n`);

  const allHeaders = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('table thead th, [role="columnheader"]'))
      .map(h => h.textContent?.trim())
      .filter(t => t && t.length > 0);
  });
  output.push('### Table Headers\n');
  output.push(JSON.stringify(allHeaders, null, 2));
  output.push('');

  // ── 4. System Controls ──
  console.log('\n=== SYSTEM CONTROLS ===');
  output.push('## System Controls\n');

  const scItems = [
    'problem-types', 'problem-categories', 'resolution-types', 'root-cause-categories',
    'severity-levels', 'priority-levels', 'departments', 'personnel-groups',
    'roles', 'statuses', 'sources', 'corrective-actions',
    'classification-types', 'risk-levels', 'notification-templates', 'report-templates',
  ];

  for (const item of scItems) {
    const url = `${BASE}${PPR_BASE}/system-controls/${item}`;
    await page.goto(url, { waitUntil: 'networkidle', timeout: 20_000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const heading = await page.evaluate(() => {
      const h = document.querySelector('h1, [role="heading"]');
      return h ? h.textContent?.trim() : 'no heading';
    });
    const hasTable = await page.locator('table').first().isVisible().catch(() => false);
    const addBtn = page.locator('button, a').filter({ hasText: /New|Add/i }).first();
    const hasAddBtn = await addBtn.isVisible().catch(() => false);
    const rowCount = hasTable ? await page.locator('table tbody tr').count().catch(() => 0) : 0;
    const line = `- **${item}**: heading="${heading}", table=${hasTable}, rows=${rowCount}, addBtn=${hasAddBtn}`;
    output.push(line);
    console.log(line);
  }
  output.push('');

  // ── 5. New Problem Wizard ──
  console.log('\n=== NEW PROBLEM WIZARD ===');
  output.push('## New Problem Wizard\n');
  await page.goto(`${BASE}${PPR_BASE}/dashboard`, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.waitForTimeout(2000);

  const newBtn = page.locator('button, a').filter({ hasText: /New Problem|New PPR/i }).first();
  if (await newBtn.isVisible().catch(() => false)) {
    await newBtn.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(screenshotDir, '04-new-problem-wizard.png'), fullPage: true });

    const wizardContent = await page.evaluate(() => document.body.innerText.substring(0, 5000));
    output.push('### Wizard Content (first 5000 chars)\n');
    output.push('```\n' + wizardContent + '\n```\n');

    // Close wizard
    const closeBtn = page.locator('[aria-label="Close"], button.close, .btn-close').first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click();
      await page.waitForTimeout(1000);
      const confirmDiscard = page.locator('button').filter({ hasText: /Discard|Yes|OK|Leave/i }).first();
      if (await confirmDiscard.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmDiscard.click();
      }
    }
  } else {
    output.push('No "New Problem" button found on dashboard\n');
  }

  // ── 6. Settings ──
  console.log('\n=== SETTINGS ===');
  output.push('## Settings\n');
  await page.goto(`${BASE}${PPR_BASE}/settings`, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(screenshotDir, '05-settings.png'), fullPage: true });
  output.push(`URL: ${page.url()}\n`);

  const settingsContent = await page.evaluate(() => document.body.innerText.substring(0, 3000));
  output.push('### Settings Content\n');
  output.push('```\n' + settingsContent + '\n```\n');

  // Write output
  const outputPath = path.resolve('temp/pprquest-exploration.md');
  fs.writeFileSync(outputPath, output.join('\n'));
  console.log(`\nExploration results written to ${outputPath}`);
  console.log(`Screenshots saved to ${screenshotDir}`);

  await browser.close();
}

main().catch(console.error);
