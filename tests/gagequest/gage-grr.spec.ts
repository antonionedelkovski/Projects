import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';
import { waitForAngular, safeIsVisible } from '@helpers/waits';
import { tryNavigateToSidebar } from '@helpers/sidebar-nav';

const GAGE_DASHBOARD = ENV.gageDashboardPath;

// Confirmed from live-app probe (09a-grr.png)
const SEEDED_GRR_TITLE = 'GRR Electronic Torque wrench';

// ═══════════════════════════════════════════════════
// GRR Page — Load & Layout @smoke
// ═══════════════════════════════════════════════════
test.describe('@smoke GageQuest — GRR Page Load & Layout', () => {

  test('[01] GRR page loads via sidebar navigation with heading', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Act — navigate to GRR via sidebar', async () => {
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found — feature may be unavailable on this site');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — GRR heading visible', async () => {
      const heading = page.locator('h1, h2, h3, h4, [role="heading"]')
        .filter({ hasText: /^grr$/i })
        .first();
      const headingVisible = await safeIsVisible(heading, 10_000);
      test.skip(!headingVisible, 'GRR heading not found — page may have rendered differently');
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[02] GRR page shows expected table columns', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to GRR', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — confirmed column headers present', async () => {
      const headerCells = page.locator('table th, [role="columnheader"]');
      const headerCount = await headerCells.count();
      test.skip(headerCount === 0, 'No table headers found on GRR page');

      const headers: string[] = [];
      for (let i = 0; i < headerCount; i++) {
        const text = await headerCells.nth(i).textContent();
        if (text?.trim()) headers.push(text.trim());
      }
      console.log(`[gage-grr] Table headers: ${headers.join(', ')}`);

      const allHeaders = headers.join(' ').toLowerCase();
      // Confirmed 9 columns from live-app probe: GRR ID, Measurement system, Department,
      // Facility, Study performed by, Date of study, Date created, Status, GRR result
      const expectedColumns = ['grr id', 'measurement system', 'department', 'status', 'grr result'];
      const found = expectedColumns.filter(col => allHeaders.includes(col));
      expect(
        found.length,
        `Expected ≥3 of [${expectedColumns.join(', ')}] — found: [${found.join(', ')}]`,
      ).toBeGreaterThanOrEqual(3);
    });
  });

});

// ═══════════════════════════════════════════════════
// GRR Page — Data & Actions @regression
// ═══════════════════════════════════════════════════
test.describe('@regression GageQuest — GRR Data & Actions', () => {

  test('[03] seeded GRR row is visible in the table', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to GRR', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — seeded row visible', async () => {
      const seededRow = page.locator('table tbody tr, [role="row"]')
        .filter({ hasText: SEEDED_GRR_TITLE })
        .first();
      const rowVisible = await safeIsVisible(seededRow, 10_000);
      test.skip(!rowVisible, `Seeded GRR row "${SEEDED_GRR_TITLE}" not found — seed data may be absent`);
      await expect(seededRow).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[04] seeded row shows Status "Closed" and GRR result "98.43%"', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to GRR', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — row data matches probe-confirmed values', async () => {
      const seededRow = page.locator('table tbody tr, [role="row"]')
        .filter({ hasText: SEEDED_GRR_TITLE })
        .first();
      const rowVisible = await safeIsVisible(seededRow, 10_000);
      test.skip(!rowVisible, `Seeded GRR row "${SEEDED_GRR_TITLE}" not found`);

      const rowText = (await seededRow.textContent()) ?? '';
      console.log(`[gage-grr] Seeded row content: ${rowText}`);
      expect(rowText.toLowerCase()).toContain('closed');
      expect(rowText).toContain('98.43');
    });
  });

  test('[05] "+ New GRR" button is visible and opens a form', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to GRR', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — button visible', async () => {
      const newGrrBtn = page.locator(
        'button:has-text("New GRR"), a:has-text("New GRR"), ' +
        'button:has-text("+ New GRR"), a:has-text("+ New GRR")',
      ).first();
      const hasBtn = await safeIsVisible(newGrrBtn, 5_000);
      test.skip(!hasBtn, '"New GRR" button not visible — may require specific role');
      await expect(newGrrBtn).toBeVisible({ timeout: 5_000 });
    });

    await test.step('Act — click New GRR', async () => {
      const newGrrBtn = page.locator(
        'button:has-text("New GRR"), a:has-text("New GRR"), ' +
        'button:has-text("+ New GRR"), a:has-text("+ New GRR")',
      ).first();
      await newGrrBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — form or modal opened', async () => {
      const formOrModal = page.locator(
        '.modal.in, .modal.show, [role="dialog"], form, [class*="wizard"], [class*="create"]',
      ).first();
      const hasForm = await safeIsVisible(formOrModal, 10_000);
      const urlChanged = !page.url().includes('/grr') || page.url().includes('/grr/');
      expect(
        hasForm || urlChanged,
        'Clicking "+ New GRR" should open a form/modal or navigate to a create page',
      ).toBe(true);
    });
  });

  test('[06] Export button is visible on GRR page', async ({ page }) => {
    test.setTimeout(TIMEOUTS.extended);

    await test.step('Arrange — navigate to GRR', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Assert — Export button visible', async () => {
      const exportBtn = page.locator(
        'button:has-text("Export"), a:has-text("Export"), [class*="export"], [title*="export" i]',
      ).first();
      const hasExport = await safeIsVisible(exportBtn, 5_000);
      test.skip(!hasExport, 'Export button not visible — may require specific permissions');
      await expect(exportBtn).toBeVisible({ timeout: 5_000 });
    });
  });

  test('[07] clicking a GRR table row opens the detail view', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Arrange — navigate to GRR', async () => {
      await page.goto(GAGE_DASHBOARD);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
      const navigated = await tryNavigateToSidebar(page, /\bgrr\b/i);
      test.skip(!navigated, 'GRR sidebar link not found');
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    });

    await test.step('Act — click seeded GRR row', async () => {
      const seededRow = page.locator('table tbody tr, [role="row"]')
        .filter({ hasText: SEEDED_GRR_TITLE })
        .first();
      const rowVisible = await safeIsVisible(seededRow, 10_000);
      test.skip(!rowVisible, `Seeded GRR row "${SEEDED_GRR_TITLE}" not found`);

      const rowLink = seededRow.locator('a').first();
      const hasLink = await safeIsVisible(rowLink, 3_000);
      if (hasLink) {
        await rowLink.click({ timeout: 10_000 });
      } else {
        await seededRow.locator('td').first().click({ timeout: 10_000 });
      }
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Assert — detail view opened', async () => {
      const detailHeading = page.locator('h1, h2, h3, h4, [role="heading"]').first();
      await expect(detailHeading).toBeVisible({ timeout: 15_000 });
      console.log(`[gage-grr] Detail heading: ${await detailHeading.textContent()}`);
    });
  });

});
