import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] PPRQuest Visual Regression', () => {
  test('[01] [VR-PPR-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.pprDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('ppr-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
