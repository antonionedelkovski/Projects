/** PPRQuest selectors. Modern UI — same framework as AuditQuest/PPAPQuest.
 *  Also includes pprPpap* keys shared between PPR and PPAP. */
export const PPR_SEL = {
  // ── PPR Layout ──
  pprPageTitle: 'h1, [role="heading"][aria-level="1"]',
  pprBreadcrumbs: 'nav[aria-label="breadcrumb"]',
  pprHeader: 'header',

  // ── PPR Search ──
  pprSearchInput: '[role="combobox"], input[type="search"], input[placeholder*="search" i]',

  // ── PPR Action Buttons ──
  pprNewButton:
    'button:has-text("New Problem"), a:has-text("New Problem"), ' +
    'button:has-text("New PPR"), a:has-text("New PPR"), ' +
    'button:has-text("Add Problem"), a:has-text("Add Problem"), ' +
    'button:has-text("Create Problem"), a:has-text("Create Problem"), ' +
    'button:has-text("New"), button.btn-success, a.btn-success, ' +
    '[aria-label*="new problem" i], [aria-label*="add problem" i], [aria-label*="create problem" i]',
  pprExportButton: 'button:has-text("Export"), a:has-text("Export")',
  pprDeleteButton: 'button:has-text("Delete"), a:has-text("Delete")',
  pprCancelButton: 'button:has-text("Cancel"), a:has-text("Cancel")',
  pprEditButton: 'button:has-text("Edit"), a:has-text("Edit")',
  pprSaveButton: 'button:has-text("Save"), button[type="submit"]',

  // ── PPR Status Indicators ──
  pprStatusBadge: '.badge, .label, [class*="status-badge"], [class*="status-label"]',

  // ── PPR Resolution Matrix ──
  pprResolutionMatrix: '[class*="resolution"], [class*="matrix"], table:has(th:has-text("Resolution"))',
  pprResolutionRow: 'table tbody tr:has(td), [class*="resolution-row"]',
  pprResolutionRequired: '.required, [class*="required"], input[required]',

  // ── PPR Dashboard (verified from live DOM) ──
  pprDashboardHeading: 'h3, h4, [role="heading"]',
  pprSectionHeadings: 'h4',
  pprStatusTabs: '[role="tablist"], .nav-tabs, .status-tabs',
  pprDashboardSearchMatch: '.ui-select-match[placeholder*="Search"]',
  pprDashboardTable: 'table:has(th)',
  pprTableRowLink: 'table tbody tr a, [role="grid"] a, .data-grid a',

  // ── PPR Detail (verified from live DOM) ──
  pprProgressTimeline: '.theme-steps, [class*="theme-step"], [class*="progress-timeline"], [class*="timeline"], [class*="stepper"], .wizard-steps',
  pprThemeStepItems: '.theme-steps li, [class*="theme-step-list"] > li',
  pprExportDropdownToggle: 'span.dropdown-toggle:has-text("Problem export"), button.dropdown-toggle:has-text("Problem export"), a.dropdown-toggle:has-text("Problem export")',
  pprDetailTabs: '[role="tab"], .nav-tabs a, .nav-tabs li a, ul.nav li a',
  pprToggleProgress: 'a:has-text("Hide problem progress"), a:has-text("Show problem progress"), button:has-text("Hide progress"), button:has-text("Show progress"), button:has-text("Hide Fields"), button:has-text("Show Fields"), a:has-text("Hide Fields"), a:has-text("Show Fields")',
  pprCollaborationPortalLink: 'a[href*="collaboration"], a:has-text("Collaboration Portal")',
  pprEhsToggle: 'label:has-text("Show in EHS"), input[name*="showInEhs" i], [class*="ehs-integration"]',

  // ── PPR Wizard (verified from live DOM) ──
  pprWizardModal: '.modal.in, .modal.show, ngb-modal-window, .modal.d-block',
  pprWizardTitleInput: '.modal.in input[name="title"], .modal.in input#title, .modal.show input[name="title"]',
  pprWizardTitleFallback: '.modal.in input[type="text"]:not([readonly]):not([disabled]):not(.ui-select-search)',
  pprWizardSubmit: '.modal.in button[type="submit"], .modal.in button:has-text("Submit")',
  pprWizardCancel: '.modal.in button:has-text("Cancel")',
  pprWizardCloseX: '.modal.in [aria-label="Close"], .modal.in button.close',
  pprWizardErrors: '.modal.in .invalid-feedback, .modal.in .error-message, .modal.in .text-danger, .modal.in .help-block',
  pprWizardCorrectiveActions: '.modal.in input[name="CorrectiveActions"]',
  pprWizardTinyIframe: '.modal.in iframe',
  pprWizardInvalidRequired: '.modal.in input.ng-invalid-required:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([readonly]):not([disabled]):not(.ui-select-search)',
  pprWizardUiSelectContainers: '.modal.in .ui-select-container, .modal.show .ui-select-container',

  // ── PPR All Problems ──
  pprAllSearchToggle: ':text("Search"):not(table *):not(nav *)',
  pprAllWithSelected: 'button:has-text("With selected"), a:has-text("With selected")',
  pprAllPagination: '.pagination, [class*="paginator"], nav[aria-label*="pagination" i]',

  // ── PPR/PPAP Shared (sidebar root + loading spinner shared between modern modules) ──
  pprPpapSidebarRoot: 'ul:has(> li > a:has-text("Dashboard"))',
  pprPpapLoadingSpinner: 'iq-loading-spinner .backdrop, .backdrop.full-screen',
} as const;
