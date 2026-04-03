import { test, expect } from '@fixtures/visual-fixtures';

test.describe('[VR] AuditQuest Visual Regression', () => {
  test('[01] [VR-AQ-01] Dashboard full-page layout', async ({
    aqDashboardPage,
    visualHelper,
  }) => {
    await aqDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(aqDashboardPage.page).toHaveScreenshot(
      'aq-dashboard-full.png',
      {
        fullPage: true,
        mask: visualHelper.getDynamicContentMasks('aq'),
      },
    );
  });

  test('[02] [VR-AQ-02] Dashboard content section', async ({
    aqDashboardPage,
    visualHelper,
  }) => {
    await aqDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(aqDashboardPage.pageContent).toHaveScreenshot(
      'aq-dashboard-content.png',
      { mask: visualHelper.getStructuralMasks() },
    );
  });

  test('[03] [VR-AQ-03] Sidebar navigation', async ({
    aqDashboardPage,
    visualHelper,
  }) => {
    await aqDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(aqDashboardPage.sidebar.root).toHaveScreenshot(
      'aq-sidebar.png',
      { mask: visualHelper.getStructuralMasks() },
    );
  });

  test('[04] [VR-AQ-04] Header bar', async ({
    aqDashboardPage,
    visualHelper,
  }) => {
    await aqDashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(aqDashboardPage.headerBar).toHaveScreenshot(
      'aq-header-bar.png',
      { mask: visualHelper.getStructuralMasks() },
    );
  });
});
