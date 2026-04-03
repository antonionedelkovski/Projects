/**
 * Scrape help articles from the QA portal (requires OIDC login).
 *
 * Usage:
 *   npx playwright test scripts/scrape-help-articles.ts --headed
 *   — or —
 *   npx ts-node scripts/scrape-help-articles.ts
 */
import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE = 'https://portalqa.isoquestonline.com';
const AUTH_HOST = 'stsqa.isoquestonline.com';
const USERNAME = 'isoadmin';
const PASSWORD = 'Florida1998!';

const ARTICLES = [
  'c1eb399d-8c32-4c0b-bbe9-b3d700732c09',
  '6df317f9-9818-47c1-b7fc-b3d700732c0f',
  '16398d9c-f2a5-4bf5-b216-b3d700732bb1',
  'd9af3c81-5e3c-4b92-9fc3-b3d700732bb8',
  'f3257b0e-4100-4afe-b15d-b3d700732bc1',
  'a8b045e1-6e05-49f1-b5e9-b3d700732bca',
  'c6fd321b-d7db-47ed-beef-b3d700732bd0',
  '8437f082-b75a-4334-b5d8-b3d700732bd5',
  '0d10a01b-a4c5-4c92-bafd-b3d700732bde',
  'cc8c4727-9723-49d0-9085-b3d700732be5',
  '681a2521-7398-48c0-a23b-b3d700732bef',
  'c0f928cc-f8b9-43fb-959a-b3d700732bf9',
  'a81e71f8-634e-4c6d-922e-b3d700732c02',
];

const HELP_BASE =
  '/knowledgebase/sites/lawrence-qa/preview/help-page/c804c5e4-70dc-474a-b45b-ae9200c99ef7/articles/';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();

  // ── Login ──
  console.log('Logging in...');
  await page.goto(`${BASE}/docuquest/sites/lawrence-qa/dashboard`);
  await page.waitForLoadState('networkidle');

  if (page.url().includes(AUTH_HOST)) {
    await page.getByRole('textbox').first().fill(USERNAME);
    await page.locator('input[type="password"]').fill(PASSWORD);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForURL(/dashboard/, { timeout: 60_000 });
  }
  console.log('Logged in successfully');

  // ── Scrape each article ──
  const results: Array<{ id: string; title: string; content: string }> = [];

  for (let i = 0; i < ARTICLES.length; i++) {
    const id = ARTICLES[i];
    const url = `${BASE}${HELP_BASE}${id}`;
    console.log(`[${i + 1}/${ARTICLES.length}] Fetching ${id}...`);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000); // let Angular render

      // Try multiple selectors for the article content
      const title = await page
        .locator('h1, h2, .article-title, .page-title, .help-title')
        .first()
        .textContent()
        .catch(() => '(no title)');

      const content = await page
        .locator(
          '.article-content, .help-content, .page-content, [class*="article"], [class*="content"], main, .container',
        )
        .first()
        .innerText()
        .catch(() => '');

      // Fallback: get full body text if no specific content found
      const bodyText = content.length > 50 ? content : await page.locator('body').innerText();

      results.push({ id, title: title?.trim() || '(no title)', content: bodyText.trim() });
      console.log(`  Title: ${title?.trim()}`);
    } catch (err) {
      console.error(`  Error: ${err}`);
      results.push({ id, title: '(error)', content: String(err) });
    }
  }

  // ── Write output ──
  const outputDir = path.resolve('results');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const outputPath = path.join(outputDir, 'help-articles.json');
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`\nWritten ${results.length} articles to ${outputPath}`);

  // Also write a readable markdown summary
  const mdLines = ['# Help Articles Summary\n'];
  for (const r of results) {
    mdLines.push(`## ${r.title}\n`);
    mdLines.push(`Article ID: \`${r.id}\`\n`);
    mdLines.push(r.content.slice(0, 3000));
    mdLines.push('\n---\n');
  }
  const mdPath = path.join(outputDir, 'help-articles.md');
  fs.writeFileSync(mdPath, mdLines.join('\n'));
  console.log(`Written markdown summary to ${mdPath}`);

  await browser.close();
}

main().catch(console.error);
