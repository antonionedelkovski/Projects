import { test, expect } from '@fixtures/visual-fixtures';

test.describe('[VR] DocuQuest Visual Regression', () => {
  test('[01] [VR-DQ-01] Dashboard full-page layout', async ({
    dashboardPage,
    visualHelper,
  }) => {
    await dashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(dashboardPage.page).toHaveScreenshot('dq-dashboard-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('dq'),
    });
  });

  test('[02] [VR-DQ-02] Workflow tabs component', async ({
    dashboardPage,
    visualHelper,
  }) => {
    await dashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(dashboardPage.workflowTabs.root).toHaveScreenshot(
      'dq-workflow-tabs.png',
      { mask: visualHelper.getStructuralMasks() },
    );
  });

  test('[03] [VR-DQ-03] Sidebar navigation component', async ({
    dashboardPage,
    visualHelper,
  }) => {
    await dashboardPage.goto();
    await visualHelper.stabilizePage();

    await expect(dashboardPage.sidebar.root).toHaveScreenshot(
      'dq-sidebar.png',
      { mask: visualHelper.getStructuralMasks() },
    );
  });

  test('[04] [VR-DQ-04] Frontpage full-page layout', async ({
    frontpagePage,
    visualHelper,
  }) => {
    await frontpagePage.goto();
    await visualHelper.stabilizePage();

    await expect(frontpagePage.page).toHaveScreenshot('dq-frontpage-full.png', {
      fullPage: true,
      mask: visualHelper.getDynamicContentMasks('dq'),
    });
  });
});
