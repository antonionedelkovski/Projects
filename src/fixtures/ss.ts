import { test as base } from '@playwright/test';
import { SSDashboardPage } from '@pages/system-setup/ss-dashboard.page';
import { SSNavigationPage } from '@pages/system-setup/ss-navigation.page';
import { SSUsersPage } from '@pages/system-setup/ss-users.page';
import { SSRolesPage } from '@pages/system-setup/ss-roles.page';
import { SSSitesPage } from '@pages/system-setup/ss-sites.page';
import { SSSettingsPage } from '@pages/system-setup/ss-settings.page';
import { SSDepartmentsPage } from '@pages/system-setup/ss-departments.page';
import { SSWorkflowsPage } from '@pages/system-setup/ss-workflows.page';
import { SSDocumentTypesPage } from '@pages/system-setup/ss-document-types.page';
import { SSEmailSettingsPage } from '@pages/system-setup/ss-email-settings.page';
import { SSFactory } from '@helpers/ss-test-data-factory';

/**
 * System Setup fixtures: 10 page objects + SSFactory.
 *
 * SSFactory walks UI for create + cleanup (no REST API). Departments are
 * deactivated before delete (KNOWN-BUG-ACTIVE-DEPT-DELETE).
 */
export type SsFixtures = {
  ssDashboardPage: SSDashboardPage;
  ssNavigationPage: SSNavigationPage;
  ssUsersPage: SSUsersPage;
  ssRolesPage: SSRolesPage;
  ssSitesPage: SSSitesPage;
  ssSettingsPage: SSSettingsPage;
  ssDepartmentsPage: SSDepartmentsPage;
  ssWorkflowsPage: SSWorkflowsPage;
  ssDocumentTypesPage: SSDocumentTypesPage;
  ssEmailSettingsPage: SSEmailSettingsPage;
  ssFactory: SSFactory;
};

export const ssTest = base.extend<SsFixtures>({
  ssDashboardPage: async ({ page }, use) => {
    await use(new SSDashboardPage(page));
  },
  ssNavigationPage: async ({ page }, use) => {
    await use(new SSNavigationPage(page));
  },
  ssUsersPage: async ({ page }, use) => {
    await use(new SSUsersPage(page));
  },
  ssRolesPage: async ({ page }, use) => {
    await use(new SSRolesPage(page));
  },
  ssSitesPage: async ({ page }, use) => {
    await use(new SSSitesPage(page));
  },
  ssSettingsPage: async ({ page }, use) => {
    await use(new SSSettingsPage(page));
  },
  ssDepartmentsPage: async ({ page }, use) => {
    await use(new SSDepartmentsPage(page));
  },
  ssWorkflowsPage: async ({ page }, use) => {
    await use(new SSWorkflowsPage(page));
  },
  ssDocumentTypesPage: async ({ page }, use) => {
    await use(new SSDocumentTypesPage(page));
  },
  ssEmailSettingsPage: async ({ page }, use) => {
    await use(new SSEmailSettingsPage(page));
  },
  ssFactory: async ({ page, ssDepartmentsPage, ssRolesPage, ssWorkflowsPage }, use) => {
    const factory = new SSFactory(page, ssDepartmentsPage, ssRolesPage, ssWorkflowsPage);
    await use(factory);
    await factory.cleanup();
  },
});
