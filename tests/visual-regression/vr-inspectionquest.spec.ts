import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] InspectionQuest Visual Regression', () => {
  test('[01] [VR-INSP-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.inspectionDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('inspection-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
