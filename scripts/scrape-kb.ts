/**
 * Scrape PPRQuest knowledge base articles from the QA portal (requires OIDC login).
 *
 * Usage:
 *   npx ts-node scripts/scrape-kb.ts
 *
 * Uses .auth/user.json storage state for authentication.
 * Output: temp/pprquest-kb-articles.md
 */
import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE = 'https://portalqa.isoquestonline.com';
const AUTH_HOST = 'stsqa.isoquestonline.com';
const USERNAME = 'isoadmin';
const PASSWORD = 'Florida1998!';

const HELP_BASE =
  '/knowledgebase/sites/lawrence-qa/preview/help-page/c804c5e4-70dc-474a-b45b-ae9200c99ef7/articles/';

const ARTICLES = [
  '6a28405b-c229-4478-bc3a-b416004361c8',
  '53deb871-0c04-498e-a8e7-b416004361cd',
  'ea365a76-6e33-4e24-aa11-b416004361d1',
  '3401f14f-b7d3-4e5b-8f80-b416004361d6',
  'a8bfd965-60cc-4200-8810-b416004361da',
  '7e5d985b-8e45-49ea-917d-b416004361df',
  '2ca0b818-20f8-4cab-9b42-b416004361e5',
  '86e60cf1-8e03-4b3e-bc5f-b416004361ea',
];

async function main() {
  const browser = await chromium.launch({ headless: true });

  // Try loading existing storage state first
  let context;
  const storageStatePath = path.resolve('.auth/user.json');
  if (fs.existsSync(storageStatePath)) {
    console.log('Using existing auth storage state...');
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      storageState: storageStatePath,
    });
  } else {
    console.log('No auth storage state found — will perform OIDC login...');
    context = await browser.newContext({ ignoreHTTPSErrors: true });
  }

  const page = await context.newPage();

  // Navigate to verify auth — re-login if needed
  console.log('Verifying authentication...');
  await page.goto(`${BASE}/docuquest/sites/lawrence-qa/dashboard`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await page.waitForLoadState('networkidle').catch(() => {});

  if (page.url().includes(AUTH_HOST)) {
    console.log('Session expired — logging in...');
    await page.getByRole('textbox').first().fill(USERNAME);
    await page.locator('input[type="password"]').fill(PASSWORD);
    await page.getByRole('button', { name: /login/i }).click();
    await page.waitForURL(/dashboard/, { timeout: 60_000 });
  }
  console.log('Authenticated successfully');

  // Scrape each KB article
  const results: Array<{ id: string; title: string; content: string }> = [];

  for (let i = 0; i < ARTICLES.length; i++) {
    const id = ARTICLES[i];
    const url = `${BASE}${HELP_BASE}${id}`;
    console.log(`[${i + 1}/${ARTICLES.length}] Fetching ${id}...`);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(2000); // let Angular render

      // Extract title
      const title = await page
        .locator('h1, h2, .article-title, .page-title, .help-title')
        .first()
        .textContent()
        .catch(() => '(no title)');

      // Extract article content — try specific selectors first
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

  // Write markdown output
  const outputDir = path.resolve('temp');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const mdLines = ['# PPRQuest Knowledge Base Articles\n'];
  for (const r of results) {
    mdLines.push(`## ${r.title}\n`);
    mdLines.push(`Article ID: \`${r.id}\`\n`);
    mdLines.push(r.content.slice(0, 5000));
    mdLines.push('\n---\n');
  }
  const mdPath = path.join(outputDir, 'pprquest-kb-articles.md');
  fs.writeFileSync(mdPath, mdLines.join('\n'));
  console.log(`\nWritten ${results.length} articles to ${mdPath}`);

  // Also write JSON for structured access
  const jsonPath = path.join(outputDir, 'pprquest-kb-articles.json');
  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));
  console.log(`Written JSON to ${jsonPath}`);

  await browser.close();
}

main().catch(console.error);
