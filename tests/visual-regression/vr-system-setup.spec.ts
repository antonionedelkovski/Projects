import { test, expect } from '@fixtures/visual-fixtures';

test.describe('[VR] System Setup Visual Regression', () => {
  test('[01] [VR-SS-01] Dashboard full-page layout', async ({
    ssDashboardPage,
    visualHelper,
  }) => {
    await ssDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(ssDashboardPage.page).toHaveScreenshot(
      'ss-dashboard-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('ss'),
      },
    );
  });

  test('[02] [VR-SS-02] Departments list page', async ({
    ssDashboardPage,
    ssNavigationPage,
    visualHelper,
  }) => {
    await ssDashboardPage.goto();
    await ssNavigationPage.navigateToDepartments();
    await visualHelper.stabilizePage();

    await expect(ssDashboardPage.page).toHaveScreenshot(
      'ss-departments-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('ss'),
      },
    );
  });

  test('[03] [VR-SS-03] Permission Profiles list page', async ({
    ssDashboardPage,
    ssNavigationPage,
    visualHelper,
  }) => {
    await ssDashboardPage.goto();
    await ssNavigationPage.navigateToPermissionProfiles();
    await visualHelper.stabilizePage();

    await expect(ssDashboardPage.page).toHaveScreenshot(
      'ss-permission-profiles-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('ss'),
      },
    );
  });

  test('[04] [VR-SS-04] Workflows list page', async ({
    ssDashboardPage,
    ssNavigationPage,
    visualHelper,
  }) => {
    await ssDashboardPage.goto();
    await ssNavigationPage.navigateToProcesses();
    await visualHelper.stabilizePage();

    await expect(ssDashboardPage.page).toHaveScreenshot(
      'ss-workflows-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('ss'),
      },
    );
  });
});
