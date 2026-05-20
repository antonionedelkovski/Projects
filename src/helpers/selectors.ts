/**
 * Centralized selector constants.
 *
 * Keep CSS/data-attribute selectors here so they're easy to update when the
 * DOM changes. Page objects reference these instead of inlining selectors.
 *
 * Prefer Playwright's built-in locator methods (getByRole, getByLabel, etc.)
 * wherever possible — use these only when a semantic locator isn't available.
 */
export const SEL = {
  // ── Layout ──
  sidebar: '.page-sidebar-wrapper .page-sidebar ul.page-sidebar-menu',
  sidebarWrapper: 'div.page-sidebar-wrapper',
  sidebarActiveItem: 'ul.page-sidebar-menu li.active',
  sidebarSubMenu: 'ul.sub-menu',
  sidebarToggle: 'button#sidebar-toggle',
  header: '.page-header.navbar-fixed-top',
  breadcrumbs: 'ul.page-breadcrumb',
  pageTitle: 'h3.page-title',
  pageContainer: 'div.page-container',
  body: 'body[ng-controller="AppController"]',

  // ── User menu ──
  userMenu: 'li.dropdown.dropdown-user',
  userMenuName: 'span.username.selected-title',
  userMenuIcon: '.dropdown-user i.fa-user',

  // ── Notifications ──
  notificationBell: 'div.notification-icon',
  notificationBellIcon: '.notification-icon i.fa-bell',

  // ── Dashboard ──
  dashboardTabs: 'span.links-as-tabs',
  documentTableParent: '.table-responsive',

  // ── Documents / Tables ──
  documentTable: 'table.ng-table',
  documentRow: 'table.ng-table tbody tr',

  // ── Search (AngularJS ui-select) ──
  searchInput: 'input.ui-select-search[type="search"]',
  searchPlaceholder: 'span.ui-select-toggle',

  // ── Action buttons ──
  // uploadDocumentButton removed — use `page.getByRole('link', { name: /Upload Document/i })`
  // (the previous CSS-only selector matched every green small button on the page).
  myFacilityDocumentsLink: 'a.btn.btn-success.btn-sm[href*="my-facility-issued-documents"]',

  // ── Workflow action buttons/links (mix of <a> links and <button> elements) ──
  workflowActionButton: 'a[href="javascript:;"], a[href^="javascript"], button.btn.btn-sm',

  // ── Auth (OIDC login page) ──
  usernameInput: '#userName',
  passwordInput: '#id_password',
  loginButton: 'button[type="submit"]',
  ssoLink: 'a.external-login-link',
  rememberMeCheckbox: '#RememberLogin',
  loginErrorContainer: 'div.login-alert-wrapper',
  loginToastDanger: 'div.toast-icon.toast-danger',

  // ── Workflow ──
  workflowTabActive: 'div.page-content span.links-as-tabs a.active, div.page-content span.links-as-tabs a[style*="bold"]',
  workflowTableContainer: 'div.page-content .table-responsive',

  // ── Modal ──
  modalActive: '.modal.in:not([modal-dialog-dragable]), .modal.show:not([modal-dialog-dragable])',
  modalBody: '.modal-body',
  modalHeader: '.modal-header',
  modalCloseButton: 'button.close, button[aria-label*="close"], .close-button, .btn-close, button:has-text("Close")',
  modalHeading: 'h1, h2, h3, h4, [data-testid*="title"]',

  // ── Generic ──
  toast: '.cg-notify-message',
  modal: '.modal, [role="dialog"]',
  fileInput: 'input[type="file"]',
  pagination: '.pagination',

  // ── Frontpage ──
  frontpageBulletinBoard: '.bulletin-board, [class*="bulletin"], .front-page-content, .frontpage-content',
  frontpageLinks: '.bulletin-board a, .front-page-content a, .frontpage-content a, .page-content a[href*="document"]',
  frontpageSearchInput: 'input[type="search"], input[type="text"][placeholder*="search" i]',
  frontpageSearchButton: 'button[type="submit"], button:has(i.fa-search), a:has(i.fa-search)',
  frontpageSearchResults: '.search-results, .search-result-list, [class*="search-result"]',

  // ── Advanced Search ──
  advancedSearchToggle: 'a:has-text("Advanced"), button:has-text("Advanced"), [class*="advanced-search"] a, [class*="advanced-search"] button',
  advancedSearchPanel: '.advanced-search, [class*="advanced-search"], .search-panel, [class*="search-panel"]',
  advancedSearchNameField: 'input[name="name"], input[placeholder*="name" i], input[ng-model*="name" i]',
  advancedSearchTypeField: 'select[name="type"], [ng-model*="type" i], .ui-select-container[ng-model*="type" i]',
  advancedSearchPartNumberField: 'input[name="partNumber"], input[placeholder*="part" i], input[ng-model*="partNumber" i]',
  advancedSearchClearButton: 'button:has-text("Clear"), button:has-text("Reset"), a:has-text("Clear"), a:has-text("Reset")',
  advancedSearchSubmitButton: 'button[type="submit"]:has-text("Search"), button:has-text("Search")',

  // ── Light Signals / Visual Management ──
  lightSignalIndicator: '[class*="light-signal"], [class*="status-indicator"], span[class*="signal"], .indicator-dot',
  lightSignalDue: '[class*="signal-due"], [class*="indicator-warning"], .status-due',
  lightSignalOverdue: '[class*="signal-overdue"], [class*="indicator-danger"], .status-overdue',
  lightSignalComingDue: '[class*="signal-coming"], [class*="indicator-info"], .status-coming-due',

  // ── Document Control Center ──
  controlCenterSection: '.page-content, .control-center, [class*="control-center"], .document-properties, [class*="document-properties"]',
  controlCenterKeyProperties: '.key-properties, [class*="key-properties"], .required-properties',
  controlCenterAdditionalProperties: 'div:has-text("Additional document properties"), .additional-properties, [class*="additional-properties"], .extra-properties',
  controlCenterProfileField: 'td:has-text("Profile") + td, th:has-text("Profile") ~ td, dt:has-text("Profile") + dd',
  controlCenterTypeField: 'td:has-text("Type") + td, th:has-text("Type") ~ td, dt:has-text("Type") + dd',
  controlCenterDepartmentField: 'td:has-text("Department") + td, th:has-text("Department") ~ td, dt:has-text("Department") + dd',
  controlCenterReferenceField: 'td:has-text("Reference") + td, th:has-text("Reference") ~ td, dt:has-text("Reference") + dd',
  controlCenterRetentionField: 'td:has-text("Retention") + td, th:has-text("Retention") ~ td, dt:has-text("Retention") + dd',
  controlCenterAccessSection: '.access-permissions, [class*="access-perm"], [class*="document-access"], .page-content div:has(> div:has-text("Access")), .portlet:has-text("Access"), .panel:has-text("Access"), .card:has-text("Access")',
  controlCenterReviewPolicy: '[class*="review-policy"], [class*="scheduled-review"], .page-content div:has(> div:has-text("Review")), .portlet:has-text("Review"), .panel:has-text("Periodic review")',
  controlCenterRevisionComments: '[class*="revision-comment"], .revision-comments',

  // ── Rendering Settings ──
  renderingConfig: '[class*="rendering"], [class*="pdf-config"], .rendering-settings',
  renderingCoversheet: '[class*="coversheet"], td:has-text("Coversheet") + td, th:has-text("Coversheet") ~ td',
  renderingFooter: '[class*="footer-config"], td:has-text("Footer") + td, th:has-text("Footer") ~ td',
  renderingWatermark: '[class*="watermark"], td:has-text("Watermark") + td, th:has-text("Watermark") ~ td',
  collaborationPortalLink: 'a[href*="collaboration"], a:has-text("Collaboration Portal")',

  // ── i18n / Language ──
  languageDropdown: '.language-selector, [class*="language"], select[ng-model*="language" i], .dropdown-language',
  languageOption: '.language-selector option, .language-option, [class*="language"] li, [class*="language"] a',

  // ── Change Requests ──
  changeRequestForm: '.change-request-form, [class*="change-request"], form[name*="changeRequest"]',
  changeRequestReasonInput: 'textarea[name*="reason"], textarea[ng-model*="reason"], textarea[placeholder*="reason" i]',
  changeRequestSubmitButton: 'button:has-text("Submit"), button[type="submit"]',
  changeRequestTab: 'li:has-text("Change Request"), a:has-text("Change Request"), [class*="tab"]:has-text("Change Request")',

  // ── Revisions ──
  // The Revisions tab content uses a `table.table-striped` (NOT ng-table).
  // Columns: Revision Number, Revised from, (icons), Document Status, Date Created, Issued/Archived Date, Created by
  revisionsTab: 'li:has-text("Revision"), a:has-text("Revision"), [class*="tab"]:has-text("Revision")',
  revisionsList: 'table.table-striped, table.table',
  revisionEntry: 'table.table-striped tbody tr, table.table tbody tr',
  revisionVersion: 'td:first-child',
  revisionDate: 'td:nth-child(5)',
  revisionAuthor: 'td:last-child',
  revisionActive: 'tr.active, tr.current',

  // ── Document Preview & Download ──
  // Preview button on qa-auto is `<a class="btn btn-primary btn-sm" ng-click="openViewDialog($event)">Preview</a>`
  // — no href, just ng-click. Older portalqa shapes used `href="javascript:;"`. Match both
  // and also the eye-icon variant some legacy detail pages use.
  previewButton: 'a[ng-click*="openViewDialog"]:has-text("Preview"), a.btn:has-text("Preview"), button:has-text("Preview"), a[href^="javascript"]:has-text("Preview"), a:has(i.fa-eye), button:has(i.fa-eye)',
  // Download dropdown on qa-auto is `<button class="btn btn-primary dropdown-toggle">Download</button>`.
  // Match the specific class signature first, fall back to looser matches for legacy shapes.
  downloadDropdownToggle: 'button.btn.dropdown-toggle:has-text("Download"), button.dropdown-toggle:has-text("Download"), .theme-page-heading button:has-text("Download"), .page-content button:has-text("Download")',
  // Menu items live in `ul.dropdown-menu.download-section` on qa-auto. Match by href pattern
  // (URL: `/api/sites/<site>/download/document/<guid>` or `/download/nativedocument/<guid>`).
  downloadMenuLink: 'ul.dropdown-menu a[href*="/download/document/"], [role="menu"] a[href*="/download/document/"], .dropdown-menu li a:has-text("Download"):not(:has-text("native"))',
  downloadNativeMenuLink: 'ul.dropdown-menu a[href*="/download/nativedocument/"], [role="menu"] a[href*="/download/nativedocument/"], .dropdown-menu li a:has-text("Download native")',
  // Preview viewer elements (loaded after clicking preview)
  previewViewer: 'iframe[src*="preview"], iframe[src*="document"], embed[type="application/pdf"], object[type="application/pdf"], .preview-container, [class*="preview-viewer"], [class*="document-viewer"]',

  // ── QR Codes ──
  qrCodeButton: 'button:has-text("QR"), a:has-text("QR"), button:has(i.fa-qrcode), [class*="qr-code"] button',
  // qa-auto renders the QR popup as a generic Bootstrap/AngularJS modal — not
  // tagged with .qr-code-modal. Match by content: any open modal that contains
  // either a QR <img> or "Current version"/"Permalink" option labels.
  qrCodeModal:
    '.qr-code-modal, [class*="qr-modal"], ' +
    '.modal.in:has(img[src*="qr" i]), .modal.in:has(img[alt*="QR" i]), ' +
    '.modal.in:has(:text-matches("current version", "i")), ' +
    '.modal.in:has(:text-matches("permalink", "i")), ' +
    '.modal[modal-dialog-dragable]:has(img), ' +
    '[uib-modal-window]:has(img)',
  qrCodeImage:
    '.qr-code-modal img, [class*="qr-modal"] img, ' +
    '.modal.in img[src*="qr" i], .modal.in img[alt*="QR" i], ' +
    '.modal.in img[src^="data:image"], ' +
    '.modal[modal-dialog-dragable] img[src^="data:image"]',
  qrCodeCurrentVersion: 'input[value*="current"], label:has-text("Current"), [class*="qr-option"]:has-text("Current")',
  qrCodePermalink: 'input[value*="permalink"], label:has-text("Permalink"), [class*="qr-option"]:has-text("Permalink")',
  qrCodeDownload: 'button:has-text("Download"), a:has-text("Download"), a[download]',

  // ── Sticky Notes ──
  // Tab: "Sticky notes" in the detail page tab bar.
  // Content: "Add sticky note" button + 3-column layout (Pending / No expiration date / Completed).
  // Each column shows sticky note entries or "No records found".
  stickyNoteTab: 'li:has-text("Sticky notes")',
  stickyNoteAddButton: 'button:has-text("Add sticky note"), a:has-text("Add sticky note")',
  stickyNoteForm: '.modal.in form, .modal.show form, [role="dialog"] form, .modal.in .modal-body, .modal.show .modal-body',
  stickyNoteTextInput: 'textarea, [contenteditable="true"], .ql-editor, input[type="text"]',
  stickyNoteReminderDate: 'input[type="date"], input[name*="date"], input[name*="reminder"], [class*="date-picker"] input',
  stickyNoteList: '.page-content table, .page-content [class*="col"]',
  stickyNoteEntry: '.page-content table tbody tr:not(:has(td[colspan]))',
  stickyNoteRichTextEditor: '[contenteditable="true"], .ql-editor',

  // ── Periodic Review ──
  periodicReviewTab: 'li:has-text("Periodic review"), a:has-text("Periodic Review"), [class*="tab"]:has-text("Periodic Review")',
  periodicReviewHistory: '.periodic-review-history, [class*="periodic-review"], .review-history-table',
  periodicReviewEntry: '.periodic-review-entry, [class*="review-row"], .review-history-table tr',
  retentionPolicySection: '.retention-policy, [class*="retention"], [class*="disposition"], .page-content:has-text("Retention"), .page-content:has-text("Periodic review")',
  dispositionStage: '.disposition-stage, [class*="disposition-stage"], .page-sidebar a:has-text("Disposition stage"), a:has-text("Disposition stage"), li:has-text("Disposition stage")',

  // ── Approval History ──
  approvalHistoryLog: '.approval-history, [class*="approval-history"], .approval-log',
  approvalHistoryEntry: '.approval-history-entry, [class*="approval-row"], .approval-log tr',
  workflowTypeIndicator: '[class*="workflow-type"], [class*="approval-type"], span:has-text("Parallel"), span:has-text("Serial"), span:has-text("Voting")',
  approvalStageIndicator: '.approval-stage, [class*="stage-indicator"], [class*="current-stage"]',

  // ═══════════════════════════════════════════════════════════════════════════
  // PeopleQuest
  // ═══════════════════════════════════════════════════════════════════════════

  // ── PQ Layout (shares same shell as DocuQuest) ──
  pqPageContent: 'div.page-content',
  pqPageTitle: 'h3.page-title',

  // ── PQ Tables (same ng-table pattern) ──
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

  // ═══════════════════════════════════════════════════════════════════════════
  // System Setup
  // ═══════════════════════════════════════════════════════════════════════════

  // ── SS Layout ──
  ssPageContent: 'div.page-content',
  ssPageTitle: 'h3.page-title',
  ssDashboardHeading: 'h1, h3.page-title',
  ssSettingsHeading: 'h1',

  // ── SS Tables (same ng-table pattern) ──
  ssDataTable: 'table.ng-table',
  ssDataRow: 'table.ng-table tbody tr',

  // ── SS Filters / Search ──
  ssFilterPanel: '.filter-panel, [class*="filter"], .search-panel',
  ssSearchInput: 'input[type="search"], input.ui-select-search, input[placeholder*="search" i]',

  // ── SS Detail Views ──
  ssDetailSection: '.detail-section, .page-content .portlet-body, .page-content .panel-body',
  ssFormSection: 'form, .form-horizontal, .form-group',

  // ── SS Action Buttons ──
  ssActionButton: 'button.btn, a.btn',
  ssSaveButton: 'button:has-text("Save"), button:has-text("Submit"), button[type="submit"]',
  ssCancelButton: 'button:has-text("Cancel"), a:has-text("Cancel")',
  ssDeleteButton: 'button:has-text("Delete"), a:has-text("Delete")',
  ssAddButton: 'button.btn-success',

  // ── SS Toggle / Permissions ──
  ssToggleSwitch: 'input[type="checkbox"], .toggle, [class*="switch"]',
  ssPermissionCheckbox: 'input[type="checkbox"]',

  // ═══════════════════════════════════════════════════════════════════════════
  // AuditQuest (Modern UI — NOT AngularJS shell)
  // ═══════════════════════════════════════════════════════════════════════════

  // ── AQ Layout (uses ARIA role headings, nav breadcrumb, header element) ──
  // NOTE: AQ headings are NOT <h1>/<h2> tags — they are divs with role="heading"
  // Use page.getByRole('heading', { level: N }) for matching, not CSS selectors
  aqPageTitle: 'h1, [role="heading"][aria-level="1"]',
  aqBreadcrumbs: 'nav[aria-label="breadcrumb"]',
  aqHeader: 'header',

  // ── AQ Dashboard ──
  aqDashboardSectionHeading: 'h2, [role="heading"][aria-level="2"]',
  aqPendingSummary: 'div:has(> :text("My pending:"))',
  aqNoRecords: ':text("No records found")',

  // ── AQ Search ──
  aqSearchInput: '[role="combobox"], input[type="search"], input[placeholder*="search" i]',

  // ── AQ Action Buttons ──
  aqNewAuditButton: 'button:has-text("New audit")',
  aqAddButton: 'button:has-text("Add"), button:has-text("New"), a:has-text("Add"), a:has-text("New")',
  aqSaveButton: 'button:has-text("Save"), button[type="submit"]',
  aqCancelButton: 'button:has-text("Cancel"), a:has-text("Cancel")',
  aqDeleteButton: 'button:has-text("Delete"), a:has-text("Delete")',

  // ── AQ Status Indicators ──
  aqStatusBadge: '.badge, .label, [class*="status-badge"], [class*="status-label"]',

  // ═══════════════════════════════════════════════════════════════════════════
  // PPAPQuest (Modern UI — same framework as AuditQuest)
  // ═══════════════════════════════════════════════════════════════════════════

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

  // ═══════════════════════════════════════════════════════════════════════════
  // PPRQuest (Modern UI — same framework as AuditQuest/PPAPQuest)
  // ═══════════════════════════════════════════════════════════════════════════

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

  // ── PPR/PPAP Shared ──
  pprPpapSidebarRoot: 'ul:has(> li > a:has-text("Dashboard"))',
  pprPpapLoadingSpinner: 'iq-loading-spinner .backdrop, .backdrop.full-screen',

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
