import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] GageQuest Visual Regression', () => {
  test('[01] [VR-GAGE-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.gageDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('gage-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
