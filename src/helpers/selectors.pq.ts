/** PeopleQuest selectors. */
export const PQ_SEL = {
  // ── PQ Layout (shares same shell as DocuQuest) ──
  pqPageContent: 'div.page-content',
  pqPageTitle: 'h3.page-title',

  // ── PQ Tables ──
  pqDataTable: 'table.ng-table',
  pqDataRow: 'table.ng-table tbody tr',

  // ── PQ Dashboard ──
  pqDashboardWidgets: '.page-content .portlet, .page-content .widget, .page-content .panel',
  pqTrainingSummary: '[class*="training-summary"], [class*="compliance"], .page-content .portlet',

  // ── PQ Filters / Search ──
  pqFilterPanel: '.filter-panel, [class*="filter"], .search-panel',
  pqStatusFilter: 'select[ng-model*="status"], [class*="status-filter"]',
  pqSearchInput: 'input[type="search"], input.ui-select-search, input[placeholder*="search" i]',

  // ── PQ Detail Views ──
  pqDetailSection: '.detail-section, .page-content .portlet-body, .page-content .panel-body',
  pqDetailTitle: 'h3.page-title, h4.page-title',
  pqDetailTable: '.detail-section table, .portlet-body table, .panel-body table',

  // ── PQ Status Indicators ──
  pqStatusBadge: '.badge, .label, [class*="status-badge"], [class*="status-label"]',
  pqComplianceIndicator: '[class*="compliance"], [class*="compliant"], [class*="non-compliant"]',

  // ── PQ Action Buttons ──
  pqAddButton: '.page-content button:has-text("Add"):not([disabled]), .page-content a:has-text("Add"):not(:has-text("What")), .page-content button:has-text("New"):not([disabled]), .page-content a:has-text("New"):not(:has-text("What"))',
  pqSaveButton: 'button:has-text("Save"), button:has-text("Submit"), a:has-text("Save"), a:has-text("Submit"), button[type="submit"]',
  pqCancelButton: 'button:has-text("Cancel"), a:has-text("Cancel")',
  pqDeleteButton: '.page-content button:has-text("Delete"), .page-content .portlet a:has-text("Delete"), .page-content .panel a:has-text("Delete"), .page-content .btn:has-text("Delete"), .theme-page-heading a:has-text("Delete"), .theme-page-heading button:has-text("Delete")',
  pqFormSection: 'form, .form-horizontal, .form-group',

  // ── PQ Reports ──
  pqReportSelector: 'select[ng-model*="report"], [class*="report-type"]',
  pqReportTable: 'table.ng-table, .report-table',
  pqExportButton: 'button:has-text("Export"), a:has-text("Export"), button:has(i.fa-download)',

  // ── PQ ui-select dropdowns (AngularJS) ──
  pqUiSelectContainer: '.ui-select-container',
  pqUiSelectSearch: 'input.ui-select-search[type="search"]',
  pqUiSelectChoicesRow: '.ui-select-choices-row',
  pqUiSelectToggle: 'span.ui-select-toggle',
} as const;
