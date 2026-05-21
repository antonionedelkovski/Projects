import { test as base } from '@playwright/test';
import { AQDashboardPage } from '@pages/auditquest/aq-dashboard.page';
import { AQNavigationPage } from '@pages/auditquest/aq-navigation.page';
import { AQAuditSchedulePage } from '@pages/auditquest/aq-audit-schedule.page';
import { AQAuditDetailPage } from '@pages/auditquest/aq-audit-detail.page';
import { AQFindingsPage } from '@pages/auditquest/aq-findings.page';
import { AQReportsPage } from '@pages/auditquest/aq-reports.page';
import { AQChecklistsPage } from '@pages/auditquest/aq-checklists.page';

/** AuditQuest fixtures: 7 page objects. No factory yet — UI-only specs. */
export type AqFixtures = {
  aqDashboardPage: AQDashboardPage;
  aqNavigationPage: AQNavigationPage;
  aqAuditSchedulePage: AQAuditSchedulePage;
  aqAuditDetailPage: AQAuditDetailPage;
  aqFindingsPage: AQFindingsPage;
  aqReportsPage: AQReportsPage;
  aqChecklistsPage: AQChecklistsPage;
};

export const aqTest = base.extend<AqFixtures>({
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
});
