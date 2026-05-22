import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] MOCQuest Visual Regression', () => {
  test('[01] [VR-MOC-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.mocDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('moc-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
