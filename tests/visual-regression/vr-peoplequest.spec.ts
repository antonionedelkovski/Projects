import { test, expect } from '@fixtures/visual-fixtures';

test.describe('[VR] PeopleQuest Visual Regression', () => {
  test('[01] [VR-PQ-01] Dashboard full-page layout', async ({
    pqDashboardPage,
    visualHelper,
  }) => {
    await pqDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(pqDashboardPage.page).toHaveScreenshot(
      'pq-dashboard-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('pq'),
      },
    );
  });

  test('[02] [VR-PQ-02] Dashboard content section', async ({
    pqDashboardPage,
    visualHelper,
  }) => {
    await pqDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(pqDashboardPage.pageContent).toHaveScreenshot(
      'pq-dashboard-content.png',
      { mask: visualHelper.getDynamicContentMasks('pq') },
    );
  });

  test('[03] [VR-PQ-03] Jobs list page', async ({
    pqJobsPage,
    visualHelper,
  }) => {
    await pqJobsPage.goto();
    await visualHelper.stabilizePage();

    await expect(pqJobsPage.page).toHaveScreenshot('pq-jobs-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('pq'),
    });
  });

  test('[04] [VR-PQ-04] Training Records list page', async ({
    pqTrainingRecordsPage,
    visualHelper,
  }) => {
    await pqTrainingRecordsPage.goto();
    await visualHelper.stabilizePage();

    await expect(pqTrainingRecordsPage.page).toHaveScreenshot(
      'pq-training-records-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('pq'),
      },
    );
  });
});
