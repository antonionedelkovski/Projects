import { test as base } from '@playwright/test';
import { PPAPDashboardPage } from '@pages/ppapquest/ppap-dashboard.page';
import { PPAPNavigationPage } from '@pages/ppapquest/ppap-navigation.page';
import { PPAPAllPage } from '@pages/ppapquest/ppap-all.page';
import { PPAPDetailPage } from '@pages/ppapquest/ppap-detail.page';
import { PPAPWizardComponent } from '@pages/ppapquest/ppap-wizard.component';

/** PPAPQuest fixtures: 4 page objects + wizard component. */
export type PpapFixtures = {
  ppapDashboardPage: PPAPDashboardPage;
  ppapNavigationPage: PPAPNavigationPage;
  ppapAllPage: PPAPAllPage;
  ppapDetailPage: PPAPDetailPage;
  ppapWizard: PPAPWizardComponent;
};

export const ppapTest = base.extend<PpapFixtures>({
  ppapDashboardPage: async ({ page }, use) => {
    await use(new PPAPDashboardPage(page));
  },
  ppapNavigationPage: async ({ page }, use) => {
    await use(new PPAPNavigationPage(page));
  },
  ppapAllPage: async ({ page }, use) => {
    await use(new PPAPAllPage(page));
  },
  ppapDetailPage: async ({ page }, use) => {
    await use(new PPAPDetailPage(page));
  },
  ppapWizard: async ({ page }, use) => {
    await use(new PPAPWizardComponent(page));
  },
});
