import type { EnvironmentConfig } from './env.types';

/**
 * qa-auto — dedicated IntellaQuest QA automation tenant.
 * Site slug is `qa-auto` (observed via dashboard sidebar probe).
 */
export const QA_AUTO_ENV: EnvironmentConfig = {
  baseUrl: 'https://qa-auto.intellaquest.com',
  authProvider: 'https://qa-autosso.intellaquest.com',
  // DocuQuest
  sitePath: '/docuquest/sites/qa-auto',
  dashboardPath: '/docuquest/sites/qa-auto/dashboard',
  apiBaseUrl: 'https://qa-auto.intellaquest.com/api',
  // PeopleQuest
  pqSitePath: '/peoplequest/sites/qa-auto',
  pqDashboardPath: '/peoplequest/sites/qa-auto/dashboard',
  pqApiBaseUrl: 'https://qa-auto.intellaquest.com/api',
  // System Setup (ISOQuest)
  ssSitePath: '/isoquest/sites/qa-auto',
  ssDashboardPath: '/isoquest/sites/qa-auto/dashboard',
  // AuditQuest
  aqSitePath: '/auditquest/sites/qa-auto',
  aqDashboardPath: '/auditquest/sites/qa-auto/dashboard',
  // PPAPQuest
  ppapSitePath: '/ppapquest/sites/qa-auto',
  ppapDashboardPath: '/ppapquest/sites/qa-auto/dashboard',
  // PPRQuest (module URL is /prrquest/)
  pprSitePath: '/prrquest/sites/qa-auto',
  pprDashboardPath: '/prrquest/sites/qa-auto/dashboard',
  // MOCQuest
  mocSitePath: '/mocquest/sites/qa-auto',
  mocDashboardPath: '/mocquest/sites/qa-auto/dashboard',
  // EHSQuest
  ehsSitePath: '/ehsquest/sites/qa-auto',
  ehsDashboardPath: '/ehsquest/sites/qa-auto/dashboard',
  // SupplierQuest
  supplierSitePath: '/supplierquest/sites/qa-auto',
  supplierDashboardPath: '/supplierquest/sites/qa-auto/dashboard',
  // CIPQuest
  cipSitePath: '/cipquest/sites/qa-auto',
  cipDashboardPath: '/cipquest/sites/qa-auto/dashboard',
  // GageQuest
  gageSitePath: '/gagequest/sites/qa-auto',
  gageDashboardPath: '/gagequest/sites/qa-auto/dashboard',
  // InspectionQuest
  inspectionSitePath: '/inspectionquest/sites/qa-auto',
  inspectionDashboardPath: '/inspectionquest/sites/qa-auto/dashboard',
  // RecordQuest
  recordSitePath: '/recordquest/sites/qa-auto',
  recordDashboardPath: '/recordquest/sites/qa-auto/dashboard',
  // ProjectQuest
  projectSitePath: '/projectquest/sites/qa-auto',
  projectDashboardPath: '/projectquest/sites/qa-auto/dashboard',
  // PMQuest
  pmSitePath: '/pmquest/sites/qa-auto',
  pmDashboardPath: '/pmquest/sites/qa-auto/dashboard',
  // SurveyQuest
  surveySitePath: '/surveyquest/sites/qa-auto',
  surveyDashboardPath: '/surveyquest/sites/qa-auto/dashboard',
  // KnowledgeQuest
  knowledgeSitePath: '/knowledgequest/sites/qa-auto',
  knowledgeDashboardPath: '/knowledgequest/sites/qa-auto/dashboard',
};
