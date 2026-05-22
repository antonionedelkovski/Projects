import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] CIPQuest Visual Regression', () => {
  test('[01] [VR-CIP-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.cipDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('cip-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
