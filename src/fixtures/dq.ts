import { sharedTest } from './shared';
import { LoginPage } from '@pages/login.page';
import { DashboardPage } from '@pages/docuquest/dashboard.page';
import { DocumentsPage } from '@pages/docuquest/documents.page';
import { SitesPage } from '@pages/docuquest/sites.page';
import { NavigationPage } from '@pages/navigation.page';
import { ModalComponent } from '@pages/components/modal.component';
import { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import { FrontpagePage } from '@pages/docuquest/frontpage.page';
import { DocumentFactory } from '@helpers/dq-test-data-factory';
import { DqDocumentFlow } from '@flows/dq-document.flow';

/**
 * DocuQuest fixtures: page objects + DocumentFactory.
 *
 * DocumentFactory depends on apiClient (shared) and dashboardPage (this
 * module), so this file extends `sharedTest` rather than `base`.
 */
export type DqFixtures = {
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  documentsPage: DocumentsPage;
  sitesPage: SitesPage;
  navigationPage: NavigationPage;
  modal: ModalComponent;
  documentDetailPage: DocumentDetailPage;
  frontpagePage: FrontpagePage;
  documentFactory: DocumentFactory;
  dqDocumentFlow: DqDocumentFlow;
};

export const dqTest = sharedTest.extend<DqFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },

  documentsPage: async ({ page }, use) => {
    await use(new DocumentsPage(page));
  },

  sitesPage: async ({ page }, use) => {
    await use(new SitesPage(page));
  },

  navigationPage: async ({ page }, use) => {
    await use(new NavigationPage(page));
  },

  modal: async ({ page }, use) => {
    await use(new ModalComponent(page));
  },

  documentDetailPage: async ({ page }, use) => {
    await use(new DocumentDetailPage(page));
  },

  frontpagePage: async ({ page }, use) => {
    await use(new FrontpagePage(page));
  },

  documentFactory: async ({ page, dashboardPage, apiClient }, use) => {
    const factory = new DocumentFactory(page, dashboardPage, apiClient);
    await use(factory);
    await factory.cleanup();
  },

  dqDocumentFlow: async (
    { page, dashboardPage, documentDetailPage, documentFactory },
    use,
  ) => {
    await use(new DqDocumentFlow(page, dashboardPage, documentDetailPage, documentFactory));
  },
});
