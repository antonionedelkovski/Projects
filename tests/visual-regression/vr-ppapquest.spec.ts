import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] PPAPQuest Visual Regression', () => {
  test('[01] [VR-PPAP-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.ppapDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('ppap-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
