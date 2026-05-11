import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { LoginPage } from '@pages/login.page';
import { DashboardPage } from '@pages/docuquest/dashboard.page';
import { waitForAngular, dismissAllAppsOverlay } from '@helpers/waits';
import { DocumentsPage } from '@pages/docuquest/documents.page';
import { SitesPage } from '@pages/docuquest/sites.page';
import { NavigationPage } from '@pages/navigation.page';
import { ModalComponent } from '@pages/components/modal.component';
import { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import { FrontpagePage } from '@pages/docuquest/frontpage.page';
import { PQDashboardPage } from '@pages/peoplequest/pq-dashboard.page';
import { PQJobsPage } from '@pages/peoplequest/pq-jobs.page';
import { PQPeoplePage } from '@pages/peoplequest/pq-people.page';
import { PQTrainingRecordsPage } from '@pages/peoplequest/pq-training-records.page';
import { PQCoursesPage } from '@pages/peoplequest/pq-courses.page';
import { PQTestsPage } from '@pages/peoplequest/pq-tests.page';
import { PQReportsPage } from '@pages/peoplequest/pq-reports.page';
import { PQOrganizationChartPage } from '@pages/peoplequest/pq-organization-chart.page';
import { PQCourseSchedulesPage } from '@pages/peoplequest/pq-course-schedules.page';
import { PQCourseCategoriesPage } from '@pages/peoplequest/pq-course-categories.page';
import { PQTestGroupsPage } from '@pages/peoplequest/pq-test-groups.page';
import { PQNavigationPage } from '@pages/peoplequest/pq-navigation.page';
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
import { AQDashboardPage } from '@pages/auditquest/aq-dashboard.page';
import { AQNavigationPage } from '@pages/auditquest/aq-navigation.page';
import { AQAuditSchedulePage } from '@pages/auditquest/aq-audit-schedule.page';
import { AQAuditDetailPage } from '@pages/auditquest/aq-audit-detail.page';
import { AQFindingsPage } from '@pages/auditquest/aq-findings.page';
import { AQReportsPage } from '@pages/auditquest/aq-reports.page';
import { AQChecklistsPage } from '@pages/auditquest/aq-checklists.page';
import { PPAPDashboardPage } from '@pages/ppapquest/ppap-dashboard.page';
import { PPAPNavigationPage } from '@pages/ppapquest/ppap-navigation.page';
import { PPAPAllPage } from '@pages/ppapquest/ppap-all.page';
import { PPAPDetailPage } from '@pages/ppapquest/ppap-detail.page';
import { PPAPWizardComponent } from '@pages/ppapquest/ppap-wizard.component';
import { PPRDashboardPage } from '@pages/pprquest/ppr-dashboard.page';
import { PPRNavigationPage } from '@pages/pprquest/ppr-navigation.page';
import { PPRAllPage } from '@pages/pprquest/ppr-all.page';
import { PPRDetailPage } from '@pages/pprquest/ppr-detail.page';
import { PPRWizardComponent } from '@pages/pprquest/ppr-wizard.component';
import { ApiClient } from '@helpers/api-client';
import { ApiMonitor } from '@helpers/api-monitor';
import { DocumentFactory } from '@helpers/dq-test-data-factory';
import { PeopleFactory } from '@helpers/pq-test-data-factory';
import { SSFactory } from '@helpers/ss-test-data-factory';
import { installSessionGuard } from '@helpers/session-guard';
import { ENV } from '@config/env';
import path from 'path';
import fs from 'fs';

function getAdminStorageState(): string {
  return fs.existsSync('.auth/admin.json') ? '.auth/admin.json' : '.auth/user.json';
}

/**
 * Storage-state resolver for permission-sensitive roles (reader, contributor).
 *
 * Falling back silently to user.json would mask permission-test failures —
 * a test asserting "reader cannot upload" would pass-as-standard-user (who CAN upload),
 * giving a false negative. So:
 *   - by default, log a deduped warning when the role's auth file is missing,
 *   - and if STRICT_ROLE_AUTH=1, throw instead so CI fails loudly.
 */
const ROLE_AUTH_FALLBACK_WARNED = new Set<string>();

function resolveRoleStorage(
  role: 'reader' | 'contributor',
  preferredPath: string,
): string {
  if (fs.existsSync(preferredPath)) return preferredPath;

  const envVar = role === 'reader' ? 'DQ_READER_USERNAME' : 'DQ_CONTRIBUTOR_USERNAME';
  const message =
    `[fixtures] ${preferredPath} not found — ${role}Page will fall back to .auth/user.json. ` +
    `Permission tests against the ${role} role will run as the standard user and may give ` +
    `false negatives. Set ${envVar} (and the matching _PASSWORD) and re-run the auth-setup ` +
    `project to fix; set STRICT_ROLE_AUTH=1 to fail loudly instead of warning.`;

  if (process.env.STRICT_ROLE_AUTH === '1') {
    throw new Error(message);
  }

  if (!ROLE_AUTH_FALLBACK_WARNED.has(role)) {
    ROLE_AUTH_FALLBACK_WARNED.add(role);
    console.warn(message);
  }
  return '.auth/user.json';
}

function getReaderStorageState(): string {
  return resolveRoleStorage('reader', '.auth/reader.json');
}

function getContributorStorageState(): string {
  return resolveRoleStorage('contributor', '.auth/contributor.json');
}

/**
 * Merged custom fixtures — every test file imports { test, expect } from here
 * instead of directly from @playwright/test.
 */
type DocuQuestFixtures = {
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  documentsPage: DocumentsPage;
  sitesPage: SitesPage;
  navigationPage: NavigationPage;
  modal: ModalComponent;
  documentDetailPage: DocumentDetailPage;
  frontpagePage: FrontpagePage;
  apiClient: ApiClient;
  adminApiClient: ApiClient;
  /**
   * Per-test DocuQuest document factory. Creates documents via the UI and
   * deletes them via the API on test teardown -- replaces per-file
   * `createdDocIds[]` + `test.afterAll` cleanup boilerplate.
   */
  documentFactory: DocumentFactory;
  /**
   * Per-test PeopleQuest entity factory. Creates Jobs/Courses/People via
   * the UI and deletes them via the UI on test teardown -- replaces
   * per-file `xCreated` flags + reverse-deletion `test.afterAll` blocks.
   * PQ has no working REST API so cleanup walks the same UI flow tests use.
   */
  peopleFactory: PeopleFactory;
  /**
   * Per-test System Setup entity factory. Creates Departments / Permission
   * Profiles / Processes via the UI and deletes them via the UI on test
   * teardown -- replaces per-file `xCreated` flags + reverse-deletion
   * `test.afterAll` blocks. SS has no working REST API for these entities,
   * so cleanup walks the same UI flow tests use; departments are deactivated
   * before delete (KNOWN-BUG-ACTIVE-DEPT-DELETE).
   */
  ssFactory: SSFactory;
  testFiles: {
    pdf: string;
    largeFile: string;
    invalidFile: string;
    image: string;
  };
  /** axe-core accessibility scanner pre-configured for the current page. */
  axeBuilder: AxeBuilder;
  /** API network traffic monitor. Call startMonitoring() to begin capture. */
  apiMonitor: ApiMonitor;
  /** Separate browser context for admin user (multi-user tests). */
  adminPage: Page;
  /** Admin DashboardPage POM (multi-user tests). */
  adminDashboard: DashboardPage;
  /** Admin DocumentDetailPage POM (multi-user tests). */
  adminDetailPage: DocumentDetailPage;
  /** Separate browser context for reader user (permission/role tests). Falls back to user.json if reader auth not configured (warns; throws if STRICT_ROLE_AUTH=1). */
  readerPage: Page;
  /** Reader DashboardPage POM. */
  readerDashboard: DashboardPage;
  /** API client authenticated as reader (permission tests against backend). */
  readerApiClient: ApiClient;
  /** Separate browser context for contributor user (permission/role tests). Falls back to user.json if contributor auth not configured (warns; throws if STRICT_ROLE_AUTH=1). */
  contributorPage: Page;
  /** Contributor DashboardPage POM. */
  contributorDashboard: DashboardPage;
  /** API client authenticated as contributor. */
  contributorApiClient: ApiClient;

  // ── PeopleQuest page objects ──
  pqDashboardPage: PQDashboardPage;
  pqJobsPage: PQJobsPage;
  pqPeoplePage: PQPeoplePage;
  pqTrainingRecordsPage: PQTrainingRecordsPage;
  pqCoursesPage: PQCoursesPage;
  pqTestsPage: PQTestsPage;
  pqReportsPage: PQReportsPage;
  pqOrganizationChartPage: PQOrganizationChartPage;
  pqCourseSchedulesPage: PQCourseSchedulesPage;
  pqCourseCategoriesPage: PQCourseCategoriesPage;
  pqTestGroupsPage: PQTestGroupsPage;
  pqNavigationPage: PQNavigationPage;

  // ── AuditQuest page objects ──
  aqDashboardPage: AQDashboardPage;
  aqNavigationPage: AQNavigationPage;
  aqAuditSchedulePage: AQAuditSchedulePage;
  aqAuditDetailPage: AQAuditDetailPage;
  aqFindingsPage: AQFindingsPage;
  aqReportsPage: AQReportsPage;
  aqChecklistsPage: AQChecklistsPage;

  // ── PPAPQuest page objects ──
  ppapDashboardPage: PPAPDashboardPage;
  ppapNavigationPage: PPAPNavigationPage;
  ppapAllPage: PPAPAllPage;
  ppapDetailPage: PPAPDetailPage;
  ppapWizard: PPAPWizardComponent;

  // ── PPRQuest page objects ──
  pprDashboardPage: PPRDashboardPage;
  pprNavigationPage: PPRNavigationPage;
  pprAllPage: PPRAllPage;
  pprDetailPage: PPRDetailPage;
  pprWizard: PPRWizardComponent;

  // ── System Setup page objects ──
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
  ensureAuthenticated: void;
  angularReady: void;
  whatsNewDismisser: void;
};

export const test = base.extend<DocuQuestFixtures>({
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

  apiClient: async ({ playwright }, use) => {
    const baseUrl = process.env.BASE_URL || ENV.baseUrl;
    const context: APIRequestContext = await playwright.request.newContext({
      baseURL: baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(context, baseUrl);
    await use(client);
    await context.dispose();
  },

  adminApiClient: async ({ playwright }, use) => {
    const baseUrl = process.env.BASE_URL || ENV.baseUrl;
    const context: APIRequestContext = await playwright.request.newContext({
      baseURL: baseUrl,
      storageState: getAdminStorageState(),
    });
    const client = new ApiClient(context, baseUrl);
    await use(client);
    await context.dispose();
  },

  documentFactory: async ({ page, dashboardPage, apiClient }, use) => {
    const factory = new DocumentFactory(page, dashboardPage, apiClient);
    await use(factory);
    await factory.cleanup();
  },

  peopleFactory: async ({ page, pqJobsPage, pqCoursesPage, pqPeoplePage }, use) => {
    const factory = new PeopleFactory(page, pqJobsPage, pqCoursesPage, pqPeoplePage);
    await use(factory);
    await factory.cleanup();
  },

  ssFactory: async ({ page, ssDepartmentsPage, ssRolesPage, ssWorkflowsPage }, use) => {
    const factory = new SSFactory(page, ssDepartmentsPage, ssRolesPage, ssWorkflowsPage);
    await use(factory);
    await factory.cleanup();
  },

  // eslint-disable-next-line no-empty-pattern
  testFiles: async ({}, use) => {
    const fixturesDir = path.resolve('tests/fixtures/files');
    await use({
      pdf: path.join(fixturesDir, 'test-document.pdf'),
      largeFile: path.join(fixturesDir, 'large-file.pdf'),
      invalidFile: path.join(fixturesDir, 'malicious.exe'),
      image: path.join(fixturesDir, 'test-image.png'),
    });
  },

  axeBuilder: async ({ page }, use) => {
    await use(new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']));
  },

  apiMonitor: async ({ page }, use) => {
    const monitor = new ApiMonitor(page);
    await use(monitor);
    monitor.stopMonitoring();
  },

  adminPage: async ({ browser }, use) => {
    const adminStoragePath = getAdminStorageState();
    const context = await browser.newContext({ storageState: adminStoragePath });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'admin', storageStatePath: adminStoragePath });
    await use(page);
    await context.close();
  },

  adminDashboard: async ({ adminPage }, use) => {
    await use(new DashboardPage(adminPage));
  },

  adminDetailPage: async ({ adminPage }, use) => {
    await use(new DocumentDetailPage(adminPage));
  },

  // ── Reader fixtures (role-permission tests) ──
  readerPage: async ({ browser }, use) => {
    const storage = getReaderStorageState();
    const context = await browser.newContext({ storageState: storage });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'reader', storageStatePath: storage });
    await use(page);
    await context.close();
  },

  readerDashboard: async ({ readerPage }, use) => {
    await use(new DashboardPage(readerPage));
  },

  readerApiClient: async ({ playwright }, use) => {
    const baseUrl = process.env.BASE_URL || ENV.baseUrl;
    const context: APIRequestContext = await playwright.request.newContext({
      baseURL: baseUrl,
      storageState: getReaderStorageState(),
    });
    const client = new ApiClient(context, baseUrl);
    await use(client);
    await context.dispose();
  },

  // ── Contributor fixtures (role-permission tests) ──
  contributorPage: async ({ browser }, use) => {
    const storage = getContributorStorageState();
    const context = await browser.newContext({ storageState: storage });
    const page = await context.newPage();
    await installSessionGuard(page, { role: 'contributor', storageStatePath: storage });
    await use(page);
    await context.close();
  },

  contributorDashboard: async ({ contributorPage }, use) => {
    await use(new DashboardPage(contributorPage));
  },

  contributorApiClient: async ({ playwright }, use) => {
    const baseUrl = process.env.BASE_URL || ENV.baseUrl;
    const context: APIRequestContext = await playwright.request.newContext({
      baseURL: baseUrl,
      storageState: getContributorStorageState(),
    });
    const client = new ApiClient(context, baseUrl);
    await use(client);
    await context.dispose();
  },

  // ── PeopleQuest fixtures ──
  pqDashboardPage: async ({ page }, use) => {
    await use(new PQDashboardPage(page));
  },
  pqJobsPage: async ({ page }, use) => {
    await use(new PQJobsPage(page));
  },
  pqPeoplePage: async ({ page }, use) => {
    await use(new PQPeoplePage(page));
  },
  pqTrainingRecordsPage: async ({ page }, use) => {
    await use(new PQTrainingRecordsPage(page));
  },
  pqCoursesPage: async ({ page }, use) => {
    await use(new PQCoursesPage(page));
  },
  pqTestsPage: async ({ page }, use) => {
    await use(new PQTestsPage(page));
  },
  pqReportsPage: async ({ page }, use) => {
    await use(new PQReportsPage(page));
  },
  pqOrganizationChartPage: async ({ page }, use) => {
    await use(new PQOrganizationChartPage(page));
  },
  pqCourseSchedulesPage: async ({ page }, use) => {
    await use(new PQCourseSchedulesPage(page));
  },
  pqCourseCategoriesPage: async ({ page }, use) => {
    await use(new PQCourseCategoriesPage(page));
  },
  pqTestGroupsPage: async ({ page }, use) => {
    await use(new PQTestGroupsPage(page));
  },
  pqNavigationPage: async ({ page }, use) => {
    await use(new PQNavigationPage(page));
  },

  // ── AuditQuest fixtures ──
  aqDashboardPage: async ({ page }, use) => {
    await use(new AQDashboardPage(page));
  },
  aqNavigationPage: async ({ page }, use) => {
    await use(new AQNavigationPage(page));
  },
  aqAuditSchedulePage: async ({ page }, use) => {
    await use(new AQAuditSchedulePage(page));
  },
  aqAuditDetailPage: async ({ page }, use) => {
    await use(new AQAuditDetailPage(page));
  },
  aqFindingsPage: async ({ page }, use) => {
    await use(new AQFindingsPage(page));
  },
  aqReportsPage: async ({ page }, use) => {
    await use(new AQReportsPage(page));
  },
  aqChecklistsPage: async ({ page }, use) => {
    await use(new AQChecklistsPage(page));
  },

  // ── PPAPQuest fixtures ──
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

  // ── PPRQuest fixtures ──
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

  // ── System Setup fixtures ──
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

  // ── Auto-fixture: re-authenticate on OIDC session expiry ──
  ensureAuthenticated: [async ({ page }, use) => {
    await installSessionGuard(page);
    await use(undefined);
  }, { auto: true }],

  // ── Auto-fixture: wait for AngularJS on every page load ──
  angularReady: [async ({ page }, use) => {
    page.on('load', () => {
      waitForAngular(page).catch(() => {});
      // Dismiss "All Apps" overlay after every page load
      dismissAllAppsOverlay(page).catch(() => {});
    });
    await use(undefined);
  }, { auto: true }],

  // ── Auto-fixture: dismiss "What's new" modal whenever it blocks an action ──
  whatsNewDismisser: [async ({ page }, use) => {
    // Target ONLY the draggable info modal (What's New), NOT CRUD form modals.
    // PQ CRUD forms (New Job, New Course, etc.) also use modal-dialog-dragable,
    // so filter them out by excluding modals that contain form inputs.
    const whatsNewModal = page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await page.addLocatorHandler(whatsNewModal, async (overlay) => {
      // Strategy 1: click close button (scoped to the What's New overlay)
      const closeBtn = overlay.locator(
        'button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")',
      ).first();
      await closeBtn.click({ timeout: 3_000 }).catch(async () => {
        // Strategy 2: force-remove ONLY the What's New dragable modal (no form inputs).
        // NEVER remove dragable modals that contain form inputs — those are CRUD forms.
        await page.evaluate(() => {
          document.querySelectorAll('.modal[modal-dialog-dragable]').forEach(el => {
            if (!el.querySelector('input[type="text"], input[type="number"], textarea')) {
              (el as HTMLElement).remove();
            }
          });
        }).catch(() => {});
      });
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
      // Clean up backdrop + modal-open ONLY if NO modals of any kind remain in the DOM.
      // Must check ALL modals (including dragable CRUD forms) to avoid removing the
      // backdrop for a still-open form modal.
      await page.evaluate(() => {
        const allModals = document.querySelectorAll('.modal');
        if (allModals.length === 0) {
          document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
          document.body.classList.remove('modal-open');
        }
      }).catch(() => {})
    });

    // Also handle AQ "What's new" modal (modern UI — lacks modal-dialog-dragable attr).
    // Identified by having "What's new" in the modal header to avoid matching CRUD modals.
    const aqWhatsNewModal = page.locator('.modal:not([modal-dialog-dragable])').filter({
      has: page.locator('.modal-header, .modal-title').filter({ hasText: /What.?s new/i }),
    }).first();
    await page.addLocatorHandler(aqWhatsNewModal, async (overlay) => {
      const closeBtn = overlay.locator(
        'button:has-text("Close"), button.close, [data-dismiss="modal"]',
      ).first();
      await closeBtn.click({ timeout: 3_000 }).catch(async () => {
        // Fallback: force-remove ONLY the What's New modal, preserve other modals
        await page.evaluate(() => {
          document.querySelectorAll('.modal').forEach(el => {
            if (el.querySelector('.modal-header')?.textContent?.includes('What')) el.remove();
          });
          // Only clean up backdrop if no OTHER modals remain
          const remainingModals = document.querySelectorAll('.modal');
          if (remainingModals.length === 0) {
            document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
            document.body.classList.remove('modal-open');
          }
        }).catch(() => {});
      });
      await overlay.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
    });

    await use(undefined);
  }, { auto: true }],
});

export { expect };
