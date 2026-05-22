import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] SupplierQuest Visual Regression', () => {
  test('[01] [VR-SQ-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.supplierDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('supplier-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
