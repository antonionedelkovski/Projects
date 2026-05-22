import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] ProjectQuest Visual Regression', () => {
  test('[01] [VR-PROJ-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.projectDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('project-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
