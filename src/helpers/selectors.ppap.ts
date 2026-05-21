/** PPAPQuest selectors. Modern UI — same framework as AuditQuest. */
export const PPAP_SEL = {
  // ── PPAP Layout ──
  ppapPageTitle: 'h1, [role="heading"][aria-level="1"]',
  ppapBreadcrumbs: 'nav[aria-label="breadcrumb"]',
  ppapHeader: 'header',

  // ── PPAP Search ──
  ppapSearchInput: '[role="combobox"], input[type="search"], input[placeholder*="search" i]',

  // ── PPAP Action Buttons ──
  ppapNewButton:
    'button:has-text("New PPAP"), a:has-text("New PPAP"), ' +
    'button:has-text("Add PPAP"), a:has-text("Add PPAP"), ' +
    'button:has-text("Create PPAP"), a:has-text("Create PPAP"), ' +
    'button.btn-success, a.btn-success, ' +
    '[aria-label*="new ppap" i], [aria-label*="add ppap" i], [aria-label*="create ppap" i]',
  ppapExportButton: 'button:has-text("Export"), a:has-text("Export")',
  ppapDeleteButton: 'button:has-text("Delete"), a:has-text("Delete")',
  ppapCancelButton: 'button:has-text("Cancel"), a:has-text("Cancel")',
  ppapEditButton: 'button:has-text("Edit"), a:has-text("Edit")',
  ppapSaveButton: 'button:has-text("Save"), button[type="submit"]',

  // ── PPAP Status Indicators ──
  ppapStatusBadge: '.badge, .label, [class*="status-badge"], [class*="status-label"]',

  // ── PPAP Dashboard (verified from live DOM) ──
  ppapDashboardHeading: 'h3, h4, [role="heading"]',
  ppapSectionHeadings: 'h4',
  ppapStatusTabs: '[role="tablist"], .nav-tabs, .status-tabs',
  ppapDashboardTable: 'table:has(th)',
  ppapTableRowLink: 'table tbody tr a, [role="grid"] a, .data-grid a',

  // ── PPAP Detail (verified from live DOM) ──
  ppapProgressTimeline: '[class*="progress"], [class*="timeline"], [class*="stepper"], .wizard-steps',
  ppapDetailTabs: '[role="tab"], .nav-tabs a, .nav-tabs li',
  ppapToggleProgress: 'a:has-text("Hide progress"), a:has-text("Show progress"), button:has-text("Hide progress"), button:has-text("Show progress")',

  // ── PPAP Wizard (verified from live DOM) ──
  ppapWizardModal: '.modal.in, .modal.show, .modal.d-block, ngb-modal-window',
  ppapWizardErrors: '.invalid-feedback, .error-message, .text-danger, [class*="validation-error"], .help-block',
  ppapWizardDropdownOption: '[role="option"], .ng-option',

  // ── PPAP All ──
  ppapAllSearchToggle: ':text("Search"):not(table *):not(nav *)',
  ppapAllWithSelected: 'button:has-text("With selected"), a:has-text("With selected")',
  ppapAllPagination: '.pagination, [class*="paginator"], nav[aria-label*="pagination" i]',
} as const;
