const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ storageState: '.auth/user.json' });
  const page = await context.newPage();
  const screenshotDir = path.join(__dirname, '..', 'ppap-screenshots');
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });

  // 1. Dashboard
  console.log('=== DASHBOARD ===');
  await page.goto('https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/dashboard', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(screenshotDir, '01-dashboard.png'), fullPage: true });

  const dashSections = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,[class*="title"],[class*="heading"]'))
      .map(h => h.innerText.trim()).filter(t => t.length > 2);
  });
  console.log('Dashboard sections:', JSON.stringify(dashSections));

  const buttons = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, a.btn, [class*="btn"]'))
      .map(b => b.innerText.trim()).filter(t => t.length > 1 && t.length < 100);
  });
  console.log('Buttons:', JSON.stringify(buttons));

  // 2. Click first PPAP row
  console.log('\n=== PPAP DETAIL ===');
  const firstRow = page.locator('table tbody tr').first();
  if (await firstRow.isVisible().catch(() => false)) {
    const firstLink = firstRow.locator('a').first();
    if (await firstLink.isVisible().catch(() => false)) {
      await firstLink.click();
    } else {
      await firstRow.click();
    }
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(3000);
    console.log('Detail URL:', page.url());
    await page.screenshot({ path: path.join(screenshotDir, '02-ppap-detail.png'), fullPage: true });

    const tabs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('[role="tab"], .nav-tabs a, .nav-tabs li, .tab-item, [class*="tab"]'))
        .map(t => t.innerText.trim()).filter(t => t.length > 1 && t.length < 100);
    });
    console.log('Tabs:', JSON.stringify(tabs));

    const detailBtns = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('button, a.btn, [class*="btn"]'))
        .map(b => b.innerText.trim()).filter(t => t.length > 1 && t.length < 100);
    });
    console.log('Detail buttons:', JSON.stringify(detailBtns));

    const labels = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('label, .form-group label, [class*="label"]'))
        .map(l => l.innerText.trim()).filter(t => t.length > 1 && t.length < 100);
    });
    console.log('Field labels:', JSON.stringify(labels.slice(0, 40)));
  }

  // 3. All PPAP
  console.log('\n=== ALL PPAP ===');
  await page.goto('https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/ppap/all-ppap', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(screenshotDir, '03-all-ppap.png'), fullPage: true });
  const allHeaders = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('table thead th, [role="columnheader"]'))
      .map(h => h.innerText.trim()).filter(t => t.length > 0);
  });
  console.log('Table headers:', JSON.stringify(allHeaders));

  // 4. System Controls
  console.log('\n=== SYSTEM CONTROLS ===');
  const scItems = ['personnel-groups', 'functional-responsibilities', 'levels', 'requirements', 'requirement-types',
    'part-number-ppap-criterias', 'part-number-groups', 'buy-statuses', 'reasons-for-submission',
    'reject-reasons', 'request-types', 'review-types', 'program-stages', 'submission-requirements',
    'roles', 'reasons-for-cancelation'];

  for (const item of scItems) {
    const url = `https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/system-controls/${item}`;
    await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const heading = await page.evaluate(() => {
      const h = document.querySelector('h1, [role="heading"]');
      return h ? h.innerText.trim() : 'no heading';
    });
    const hasTable = await page.locator('table').first().isVisible().catch(() => false);
    const addBtn = await page.locator('button, a').filter({ hasText: /New|Add/i }).first();
    const hasAddBtn = await addBtn.isVisible().catch(() => false);
    const addBtnText = hasAddBtn ? await addBtn.innerText().catch(() => '') : '';
    const rowCount = hasTable ? await page.locator('table tbody tr').count().catch(() => 0) : 0;
    console.log(`${item}: heading="${heading}", table=${hasTable}, rows=${rowCount}, addBtn="${addBtnText.trim()}"`);
  }

  // 5. New PPAP wizard
  console.log('\n=== NEW PPAP WIZARD ===');
  await page.goto('https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/dashboard', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  const newBtn = page.locator('button, a').filter({ hasText: /New PPAP/i }).first();
  if (await newBtn.isVisible().catch(() => false)) {
    await newBtn.click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(3000);
    console.log('Wizard URL:', page.url());
    await page.screenshot({ path: path.join(screenshotDir, '04-new-ppap-wizard.png'), fullPage: true });

    const wizardContent = await page.evaluate(() => document.body.innerText.substring(0, 3000));
    console.log('Wizard content:', wizardContent);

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
  }

  // 6. Color - Part number
  console.log('\n=== COLOR PART NUMBER ===');
  await page.goto('https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/color-part-number', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(screenshotDir, '05-color-part-number.png'), fullPage: true });
  const colorHeaders = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('table thead th, [role="columnheader"]'))
      .map(h => h.innerText.trim()).filter(t => t.length > 0);
  });
  console.log('Color table headers:', JSON.stringify(colorHeaders));

  // 7. Settings
  console.log('\n=== SETTINGS ===');
  await page.goto('https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/settings', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(screenshotDir, '06-settings.png'), fullPage: true });
  const settingsContent = await page.evaluate(() => document.body.innerText.substring(0, 2000));
  console.log('Settings:', settingsContent);

  // 8. PPAP Requests / Drafts
  console.log('\n=== PPAP REQUESTS ===');
  await page.goto('https://portalqa.isoquestonline.com/ppapquest/sites/lawrence-qa/ppap/all-ppap-requests', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  const reqHeaders = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('table thead th'))
      .map(h => h.innerText.trim()).filter(t => t.length > 0);
  });
  console.log('Request headers:', JSON.stringify(reqHeaders));

  await browser.close();
  console.log('\nScreenshots saved to:', screenshotDir);
})();
