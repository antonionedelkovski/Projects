import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ARTICLES = [
  '2394de12-9ea6-4534-8e1f-b3d700732a3f',
  'b5b62203-4f7b-420d-9e2e-b3d700732a45',
  '5274ca06-73d4-4796-a69b-b3d700732a52',
  '7eed0748-fc05-4a6c-a22e-b3d700732a5b',
  '75d48929-8fd2-4804-a2f1-b3d700732a64',
  '8a35ffd4-c848-42b0-89b0-b3d700732a6a',
  'a1ecc82e-9273-43a6-957b-b3d700732a70',
  'db2e3113-0a76-4abc-82f8-b3d700732a77',
  '39a520f8-ea1b-4d1e-b4cb-b3d700732a80',
  '972591a7-124d-4355-8113-b3d700732a87',
  'a0367548-c7e4-404a-8322-b3d700732a90',
  'a8d758b7-f468-4af4-94e8-b3d700732a99',
  '25c8ae64-742f-4ac9-bc3f-b3d700732aa1',
];

const BASE = 'https://portalqa.isoquestonline.com/knowledgebase/sites/lawrence-qa/preview/help-page/c804c5e4-70dc-474a-b45b-ae9200c99ef7/articles';

async function waitForAngular(page: any) {
  await page.evaluate(() => new Promise<void>(resolve => {
    const ng = (window as any).angular;
    if (!ng) { resolve(); return; }
    try {
      const injector = ng.element(document.body).injector();
      if (!injector) { resolve(); return; }
      injector.get('$browser').notifyWhenNoOutstandingRequests(resolve);
    } catch { resolve(); }
  })).catch(() => {});
}

async function main() {
  const outDir = path.resolve('scraped-articles');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();

  // Login
  console.log('[1/3] Logging in...');
  await page.goto(`${BASE}/${ARTICLES[0]}`, { waitUntil: 'networkidle', timeout: 30_000 }).catch(() => {});
  const userField = page.locator('#userName, input[name="userName"], input[type="text"]').first();
  if (await userField.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await userField.fill('isoadmin');
    await page.locator('#id_password, input[type="password"]').first().fill('Florida1998!');
    const submitBtn = page.locator('button[type="submit"], .btn-primary').first();
    if (await submitBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await submitBtn.click();
    } else {
      await page.locator('#id_password').press('Enter');
    }
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
    console.log(`    Logged in: ${page.url()}`);
  }

  // For each category page: load it, find all article cards, click into each one
  console.log(`[2/3] Scraping ${ARTICLES.length} category pages + sub-articles...`);
  let globalArticleIdx = 0;

  for (let i = 0; i < ARTICLES.length; i++) {
    const id = ARTICLES[i];
    const url = `${BASE}/${id}`;
    const catNum = String(i + 1).padStart(2, '0');
    console.log(`\n=== Category ${i + 1}/${ARTICLES.length}: ${id} ===`);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      await page.waitForTimeout(3_000);
      await waitForAngular(page);
      await page.waitForTimeout(1_000);

      // Get category title
      const catTitle = await page.locator('h1, h2, .page-title').first().textContent().catch(() => 'Unknown');
      console.log(`  Category: "${catTitle?.trim()}"`);

      // Screenshot the category listing page
      await page.screenshot({ path: path.join(outDir, `cat-${catNum}.png`), fullPage: true });

      // Find all article cards — look for card titles/links
      const cardLinks = page.locator('a[href*="article"], .article-card a, h3 a, h4 a, .card-title a, a h3, a h4');
      let linkCount = await cardLinks.count();

      // Fallback: look for "Read more" links or card headings that are clickable
      if (linkCount === 0) {
        const altLinks = page.locator('a:has-text("Read"), a:has-text("View"), .card a, .kb-article-card a');
        linkCount = await altLinks.count();
      }

      // Also try: links with "knowledgequest" or "article" hrefs
      const articleLinks = page.locator('a[href*="knowledgequest"], a[href*="/article"]');
      const articleLinkCount = await articleLinks.count();

      // Collect all unique article hrefs from the page
      const hrefs: string[] = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href]'));
        return links
          .map(a => a.getAttribute('href') || '')
          .filter(h => h.includes('article') || h.includes('knowledgequest') || h.includes('kb-'))
          .filter((v, i, arr) => arr.indexOf(v) === i);
      });

      // Also get card data directly from the DOM
      const cards = await page.evaluate(() => {
        // Look for article cards by common patterns
        const cardEls = document.querySelectorAll('.article-card, [class*="article"], [class*="card"]');
        const results: Array<{title: string; summary: string; category: string; tags: string[]; kbId: string; href: string}> = [];

        for (const card of cardEls) {
          const titleEl = card.querySelector('h3, h4, h5, .card-title, .article-title, strong');
          const summaryEl = card.querySelector('p, .card-text, .summary, .description');
          const categoryEl = card.querySelector('.category, [class*="category"], .badge');
          const tagEls = card.querySelectorAll('.tag, [class*="tag"], .label');
          const kbIdEl = card.querySelector('[class*="kb-id"], small, .text-muted');
          const linkEl = card.querySelector('a[href]');

          if (titleEl?.textContent?.trim()) {
            results.push({
              title: titleEl.textContent.trim(),
              summary: summaryEl?.textContent?.trim() || '',
              category: categoryEl?.textContent?.trim() || '',
              tags: Array.from(tagEls).map(t => t.textContent?.trim() || ''),
              kbId: kbIdEl?.textContent?.trim() || '',
              href: linkEl?.getAttribute('href') || '',
            });
          }
        }
        return results;
      });

      console.log(`  Found ${cards.length} cards, ${hrefs.length} article links`);

      // Save category data
      const catData = {
        categoryTitle: catTitle?.trim(),
        categoryUrl: url,
        articleCount: cards.length,
        articles: cards,
        allHrefs: hrefs,
      };
      fs.writeFileSync(
        path.join(outDir, `cat-${catNum}-data.json`),
        JSON.stringify(catData, null, 2),
        'utf-8',
      );

      // Now click into each card to get full article content
      for (let j = 0; j < cards.length; j++) {
        globalArticleIdx++;
        const card = cards[j];
        const artNum = String(globalArticleIdx).padStart(3, '0');
        console.log(`    [${j + 1}/${cards.length}] "${card.title}" (${card.kbId})`);

        if (card.href) {
          try {
            // Navigate to the sub-article
            const fullUrl = card.href.startsWith('http') ? card.href : `https://portalqa.isoquestonline.com${card.href}`;
            await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 });
            await page.waitForTimeout(3_000);
            await waitForAngular(page);
            await page.waitForTimeout(1_500);

            // Scroll to load all content
            await page.evaluate(() => {
              return new Promise<void>(resolve => {
                let total = 0;
                const timer = setInterval(() => {
                  window.scrollBy(0, 300);
                  total += 300;
                  if (total >= document.body.scrollHeight) { clearInterval(timer); window.scrollTo(0, 0); resolve(); }
                }, 80);
                setTimeout(() => { clearInterval(timer); window.scrollTo(0, 0); resolve(); }, 4_000);
              });
            });
            await page.waitForTimeout(500);

            // Screenshot
            await page.screenshot({ path: path.join(outDir, `art-${artNum}.png`), fullPage: true });

            // Extract full article content
            const content = await page.evaluate(() => {
              const allText: string[] = [];
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
              let node: Node | null;
              while ((node = walker.nextNode())) {
                const text = node.textContent?.trim();
                if (text && text.length > 2) allText.push(text);
              }

              const paragraphs = Array.from(document.querySelectorAll('p'))
                .map(p => p.textContent?.trim()).filter(t => t && t.length > 5);
              const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5'))
                .map(h => `[${h.tagName}] ${h.textContent?.trim()}`);
              const listItems = Array.from(document.querySelectorAll('li'))
                .map(li => li.textContent?.trim()).filter(Boolean);
              const images = Array.from(document.querySelectorAll('img'))
                .map(img => ({ alt: img.alt || '', src: (img.src || '').substring(0, 200) }));

              return { fullText: allText.join('\n'), paragraphs, headings, listItems, images, url: window.location.href };
            });

            // Save
            const txt = [
              `ARTICLE: ${card.title}`,
              `KB ID: ${card.kbId}`,
              `CATEGORY: ${catTitle?.trim()} (${catNum})`,
              `URL: ${content.url}`,
              `Tags: ${card.tags.join(', ')}`,
              '',
              '═══ HEADINGS ═══',
              ...content.headings,
              '',
              '═══ PARAGRAPHS ═══',
              ...(content.paragraphs as string[]),
              '',
              '═══ STEPS / LIST ITEMS ═══',
              ...(content.listItems as string[]),
              '',
              '═══ FULL TEXT ═══',
              content.fullText.substring(0, 20000),
              '',
              `═══ IMAGES (${content.images.length}) ═══`,
              ...content.images.map(img => `  alt="${img.alt}" src=${img.src}`),
            ].join('\n');

            fs.writeFileSync(path.join(outDir, `art-${artNum}.txt`), txt, 'utf-8');
            console.log(`      ${content.paragraphs.length} paragraphs, ${content.listItems.length} steps, ${content.images.length} imgs`);
          } catch (err) {
            console.error(`      ERROR: ${err}`);
          }
        } else {
          // No link — save card summary only
          const txt = `ARTICLE: ${card.title}\nKB ID: ${card.kbId}\nSUMMARY: ${card.summary}\nTags: ${card.tags.join(', ')}\n(No link to full article)`;
          fs.writeFileSync(path.join(outDir, `art-${artNum}.txt`), txt, 'utf-8');
        }
      }

      // If no cards found, save the raw text from the page
      if (cards.length === 0) {
        const rawText = await page.locator('body').textContent().catch(() => '');
        fs.writeFileSync(
          path.join(outDir, `cat-${catNum}-raw.txt`),
          `CATEGORY: ${catTitle?.trim()}\nURL: ${url}\n\nRAW TEXT:\n${rawText?.substring(0, 10000)}`,
          'utf-8',
        );
      }
    } catch (err) {
      console.error(`  ERROR loading category: ${err}`);
    }
  }

  await browser.close();
  console.log(`\n[3/3] Done! ${globalArticleIdx} articles scraped to: ${outDir}`);
}

main().catch(console.error);
