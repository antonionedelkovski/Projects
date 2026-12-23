import { test, expect } from '@fixtures/index';
import { HeaderComponent } from '@pages/components/header.component';
import { ENV } from '@config/env';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';

/**
 * Notification bell coverage.
 *
 * Notification-flow E2E on qa-auto is constrained: cg-notify toasts don't
 * fire (project memory `project_qa_auto_toasts_dont_fire`) and there's no
 * SMTP capture infra. The header notification bell is the only practically
 * observable notification surface today, so this spec probes it across
 * modules and env-skips gracefully where the bell isn't rendered.
 *
 * A trigger-and-assert test (submit-for-approval → bell increments) is
 * intentionally not included yet: the DocumentFactory has no submit
 * primitive, qa-auto likely shares the dead-toast notification infra, and
 * the test would env-skip in most runs. Add when the factory grows a
 * submit method or qa-auto starts firing notifications.
 */
test.describe('@regression Notification bell — cross-module', () => {
  const modules: Array<{ label: string; path: string }> = [
    { label: 'DocuQuest', path: ENV.dashboardPath },
    { label: 'PeopleQuest', path: ENV.pqDashboardPath },
    { label: 'System Setup', path: ENV.ssDashboardPath },
    { label: 'AuditQuest', path: ENV.aqDashboardPath },
    { label: 'PPAPQuest', path: ENV.ppapDashboardPath },
    { label: 'EHSQuest', path: ENV.ehsDashboardPath },
    { label: 'GageQuest', path: ENV.gageDashboardPath },
    { label: 'MOCQuest', path: ENV.mocDashboardPath },
    { label: 'PMQuest', path: ENV.pmDashboardPath },
    { label: 'ProjectQuest', path: ENV.projectDashboardPath },
    { label: 'SupplierQuest', path: ENV.supplierDashboardPath },
    { label: 'RecordQuest', path: ENV.recordDashboardPath },
    { label: 'SurveyQuest', path: ENV.surveyDashboardPath },
    { label: 'KnowledgeQuest', path: ENV.knowledgeDashboardPath },
    { label: 'CIPQuest', path: ENV.cipDashboardPath },
    { label: 'InspectionQuest', path: ENV.inspectionDashboardPath },
  ];

  for (const m of modules) {
    test(`[01] [${m.label}] bell renders and exposes a numeric count`, async ({ page }) => {
      await page.goto(m.path, { waitUntil: 'domcontentloaded' });
      await dismissWhatsNewModal(page);
      await waitForAngular(page);

      const header = new HeaderComponent(page);
      const bellPresent = await safeIsVisible(header.notificationBell, 5_000);
      test.skip(!bellPresent, `${m.label} header has no notification bell on qa-auto`);

      const badgeTexts = await header.notificationBadge.allTextContents();
      const nonNumeric = badgeTexts.filter((text) => !/^\s*\d*\+?\s*$/.test(text));
      expect(nonNumeric, 'Notification badge must be empty or a number').toEqual([]);
    });
  }
});
