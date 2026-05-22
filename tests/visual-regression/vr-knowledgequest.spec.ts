import { test, expect } from '@fixtures/visual-fixtures';
import { ENV } from '@config/env';

test.describe('[VR] KnowledgeQuest Visual Regression', () => {
  test('[01] [VR-KQ-01] Dashboard full-page layout', async ({ page, visualHelper }) => {
    await page.goto(ENV.knowledgeDashboardPath, { waitUntil: 'domcontentloaded' });
    await visualHelper.stabilizePage();

    await expect(page).toHaveScreenshot('knowledge-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('generic'),
    });
  });
});
