import { test as base } from '@playwright/test';
import { PPRDashboardPage } from '@pages/pprquest/ppr-dashboard.page';
import { PPRNavigationPage } from '@pages/pprquest/ppr-navigation.page';
import { PPRAllPage } from '@pages/pprquest/ppr-all.page';
import { PPRDetailPage } from '@pages/pprquest/ppr-detail.page';
import { PPRWizardComponent } from '@pages/pprquest/ppr-wizard.component';

/** PPRQuest fixtures: 4 page objects + wizard component. */
export type PprFixtures = {
  pprDashboardPage: PPRDashboardPage;
  pprNavigationPage: PPRNavigationPage;
  pprAllPage: PPRAllPage;
  pprDetailPage: PPRDetailPage;
  pprWizard: PPRWizardComponent;
};

export const pprTest = base.extend<PprFixtures>({
  pprDashboardPage: async ({ page }, use) => {
    await use(new PPRDashboardPage(page));
  },
  pprNavigationPage: async ({ page }, use) => {
    await use(new PPRNavigationPage(page));
  },
  pprAllPage: async ({ page }, use) => {
    await use(new PPRAllPage(page));
  },
  pprDetailPage: async ({ page }, use) => {
    await use(new PPRDetailPage(page));
  },
  pprWizard: async ({ page }, use) => {
    await use(new PPRWizardComponent(page));
  },
});
