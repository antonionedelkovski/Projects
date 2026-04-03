import { chromium } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const BASE = 'https://portalqa.isoquestonline.com';
const PRR_BASE = '/prrquest/sites/lawrence-qa';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    storageState: path.resolve('.auth/user.json'),
  });
  const page = await context.newPage();
  const dir = path.resolve('temp/prrquest-screenshots');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const output: string[] = ['# PRRQuest App Exploration (correct URL: /prrquest/)\n'];

  // ── 1. Dashboard ──
  console.log('=== DASHBOARD ===');
  const resp = await page.goto(`${BASE}${PRR_BASE}/dashboard`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  console.log('Status:', resp?.status());
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(dir, '01-dashboard.png'), fullPage: true });
  output.push(`## Dashboard\nURL: ${page.url()}\nStatus: ${resp?.status()}\n`);

  // Sidebar
  const sidebarLinks = await page.evaluate(() => {
    const links = document.querySelectorAll('ul > li > a');
    return Array.from(links)
      .map(a => ({
        text: a.textContent?.replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim() || '',
        href: a.getAttribute('href') || '',
        parentLi: a.closest('li')?.closest('ul')?.closest('li')?.querySelector(':scope > a')?.textContent?.replace(/[^\x20-\x7E]/g, '').trim() || '',
      }))
      .filter(l => l.text.length > 0);
  });
  output.push('### Sidebar Links\n');
  console.log('\nSidebar Links:');
  for (const link of sidebarLinks) {
    const parentNote = link.parentLi ? ` (parent: "${link.parentLi}")` : '';
    const line = `- **${link.text}** → \`${link.href}\`${parentNote}`;
    output.push(line);
    console.log(`  ${link.text} → ${link.href}${parentNote}`);
  }
  output.push('');

  // Headings
  const headings = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('h1,h2,h3,h4,[role="heading"]'))
      .map(h => ({
        tag: h.tagName,
        level: h.getAttribute('aria-level') || '',
        text: h.textContent?.trim().substring(0, 100) || '',
      }));
  });
  output.push('### Headings\n');
  console.log('\nHeadings:');
  for (const h of headings) {
    const line = `- ${h.tag}[level=${h.level}]: "${h.text}"`;
    output.push(line);
    console.log(`  ${line}`);
  }
  output.push('');

  // Buttons
  const buttons = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, a.btn, [class*="btn"]'))
      .map(b => b.textContent?.trim())
      .filter(t => t && t.length > 1 && t.length < 100);
  });
  output.push('### Buttons\n' + JSON.stringify(buttons, null, 2) + '\n');

  // Tabs
  const tabs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('[role="tab"], .nav-tabs a, .nav-tabs li, .status-tab'))
      .map(t => t.textContent?.trim())
      .filter(t => t && t.length > 0);
  });
  output.push('### Status Tabs\n' + JSON.stringify(tabs, null, 2) + '\n');

  // Tables
  const tableHeaders = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('table thead th, [role="columnheader"]'))
      .map(h => h.textContent?.trim())
      .filter(t => t && t.length > 0);
  });
  output.push('### Table Headers\n' + JSON.stringify(tableHeaders, null, 2) + '\n');
  console.log('\nTable Headers:', tableHeaders);

  // Dashboard sections
  const sections = await page.evaluate(() => {
    const sectionEls = document.querySelectorAll('.card, .panel, .section, [class*="card"], [class*="panel"]');
    return Array.from(sectionEls).slice(0, 20).map(s => ({
      heading: s.querySelector('h1,h2,h3,h4,h5,.card-title,.panel-title,[role="heading"]')?.textContent?.trim() || 'no heading',
      className: s.className.substring(0, 100),
    }));
  });
  output.push('### Dashboard Sections\n' + JSON.stringify(sections, null, 2) + '\n');

  // ── 2. Navigate via sidebar to find pages ──
  console.log('\n=== EXPLORING SIDEBAR DESTINATIONS ===');
  output.push('## Sidebar Destinations\n');

  // Find the sidebar root (ul with Dashboard link)
  const sidebarRoot = page.locator('ul').filter({
    has: page.locator(':scope > li > a').filter({ hasText: /Dashboard/ }),
  }).first();
  const sidebarExists = await sidebarRoot.isVisible().catch(() => false);
  console.log('Sidebar root found:', sidebarExists);

  if (sidebarExists) {
    // Get all top-level links in the sidebar
    const topLinks = await sidebarRoot.locator(':scope > li > a').allTextContents();
    console.log('Top-level sidebar items:', topLinks.map(t => t.replace(/[^\x20-\x7E]/g, '').trim()));

    // For each top-level that has children, get sub-links
    const topLis = sidebarRoot.locator(':scope > li');
    const topCount = await topLis.count();
    for (let i = 0; i < topCount; i++) {
      const li = topLis.nth(i);
      const linkText = await li.locator(':scope > a').first().textContent() || '';
      const cleanText = linkText.replace(/[^\x20-\x7E]/g, '').trim();
      const subUl = li.locator(':scope > ul');
      const hasSub = await subUl.isVisible().catch(() => false);
      if (hasSub) {
        const subLinks = await subUl.locator(':scope > li > a').allTextContents();
        const cleanSubs = subLinks.map(t => t.replace(/[^\x20-\x7E]/g, '').trim());
        console.log(`  ${cleanText} → [${cleanSubs.join(', ')}]`);
        output.push(`- **${cleanText}** (expandable): ${cleanSubs.join(', ')}`);
      } else {
        // Try clicking to expand
        await li.locator(':scope > a').first().click().catch(() => {});
        await page.waitForTimeout(1000);
        const subNow = await subUl.isVisible().catch(() => false);
        if (subNow) {
          const subLinks = await subUl.locator(':scope > li > a').allTextContents();
          const cleanSubs = subLinks.map(t => t.replace(/[^\x20-\x7E]/g, '').trim());
          console.log(`  ${cleanText} → [${cleanSubs.join(', ')}] (after expand)`);
          output.push(`- **${cleanText}** (expandable): ${cleanSubs.join(', ')}`);
        } else {
          console.log(`  ${cleanText} (leaf)`);
          output.push(`- **${cleanText}** (leaf)`);
        }
      }
    }
  }
  output.push('');

  // ── 3. Detail Page ──
  console.log('\n=== DETAIL PAGE ===');
  output.push('## Detail Page\n');
  // Go back to dashboard
  await page.goto(`${BASE}${PRR_BASE}/dashboard`, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.waitForTimeout(3000);

  const firstLink = page.locator('table tbody tr a, [role="grid"] a, .data-grid a, td a').first();
  if (await firstLink.isVisible().catch(() => false)) {
    const linkText = await firstLink.textContent();
    console.log('First data link:', linkText?.trim());
    await firstLink.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(dir, '02-detail.png'), fullPage: true });
    output.push(`URL: ${page.url()}\n`);

    const detailTabs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('[role="tab"], .nav-tabs a, .nav-tabs li, .nav-link'))
        .map(t => t.textContent?.trim())
        .filter(t => t && t.length > 1 && t.length < 100);
    });
    output.push('### Detail Tabs\n' + JSON.stringify(detailTabs, null, 2) + '\n');
    console.log('Detail tabs:', detailTabs);

    const detailHeadings = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"]'))
        .map(h => h.textContent?.trim().substring(0, 100))
        .filter(Boolean);
    });
    output.push('### Detail Headings\n' + JSON.stringify(detailHeadings, null, 2) + '\n');
    console.log('Detail headings:', detailHeadings);
  } else {
    output.push('No data rows found\n');
    console.log('No data rows found');
  }

  // ── 4. System Controls ──
  console.log('\n=== SYSTEM CONTROLS ===');
  output.push('## System Controls\n');

  // Navigate to System Controls via sidebar
  await page.goto(`${BASE}${PRR_BASE}/dashboard`, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.waitForTimeout(2000);

  // Try known SC URL patterns
  const scGuesses = [
    'problem-types', 'categories', 'resolution-types', 'root-causes',
    'severity', 'priority', 'types', 'statuses', 'sources',
    'classification', 'roles', 'groups', 'departments',
    'problem-categories', 'root-cause-categories', 'severity-levels',
    'priority-levels', 'personnel-groups', 'notification-templates',
  ];

  for (const sc of scGuesses) {
    const url = `${BASE}${PRR_BASE}/system-controls/${sc}`;
    const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10_000 }).catch(() => null);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1500);
    const status = r?.status() || 'err';
    const heading = await page.evaluate(() => {
      const h = document.querySelector('[role="heading"], h1, h2, h3');
      return h?.textContent?.trim().substring(0, 100) || 'none';
    });
    const hasTable = await page.locator('table').first().isVisible().catch(() => false);
    if (status === 200 || hasTable) {
      console.log(`  ✓ ${sc}: status=${status}, heading="${heading}", table=${hasTable}`);
      output.push(`- **${sc}**: status=${status}, heading="${heading}", table=${hasTable}`);
    }
  }
  output.push('');

  // ── 5. Settings ──
  console.log('\n=== SETTINGS ===');
  output.push('## Settings\n');
  const settingsResp = await page.goto(`${BASE}${PRR_BASE}/settings`, {
    waitUntil: 'networkidle',
    timeout: 20_000,
  }).catch(() => null);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(dir, '03-settings.png'), fullPage: true });
  output.push(`URL: ${page.url()}\nStatus: ${settingsResp?.status()}\n`);

  const settingsText = await page.evaluate(() => document.body?.innerText?.trim().substring(0, 3000) || 'EMPTY');
  output.push('### Settings Content\n```\n' + settingsText + '\n```\n');
  console.log('Settings:', settingsText.substring(0, 200));

  // ── 6. All Problems (try different URLs) ──
  console.log('\n=== ALL PROBLEMS ===');
  output.push('## All Problems\n');
  const allGuesses = [
    '/problems/all-problems', '/all-problems', '/problems', '/all',
    '/problems/all', '/list', '/problems/list',
  ];
  for (const suffix of allGuesses) {
    const url = `${BASE}${PRR_BASE}${suffix}`;
    const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10_000 }).catch(() => null);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(2000);
    const status = r?.status() || 'err';
    const hasTable = await page.locator('table').first().isVisible().catch(() => false);
    const heading = await page.evaluate(() => {
      const h = document.querySelector('[role="heading"], h1, h2, h3');
      return h?.textContent?.trim().substring(0, 100) || 'none';
    });
    if (status === 200 || hasTable) {
      console.log(`  ✓ ${suffix}: status=${status}, heading="${heading}", table=${hasTable}`);
      output.push(`- **${suffix}**: status=${status}, heading="${heading}", table=${hasTable}`);
      if (hasTable) {
        await page.screenshot({ path: path.join(dir, '04-all-problems.png'), fullPage: true });
      }
    }
  }

  // Write output
  const outputPath = path.resolve('temp/prrquest-exploration.md');
  fs.writeFileSync(outputPath, output.join('\n'));
  console.log(`\nResults: ${outputPath}`);

  await browser.close();
})();
