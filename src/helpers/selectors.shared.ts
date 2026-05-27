/**
 * Shared selector constants used across modules (page shell, auth, modal
 * primitives, generic search/frontpage). Re-exported via `selectors.ts`
 * as part of the merged `SEL` const.
 */
export const SHARED_SEL = {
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

  // ── Notifications / Announcements ──
  // qa-auto: bell is title="Announcements"; panel is an ng-if gated on having
  // announcement data (empty → `<!---->` placeholder, no panel DOM). See
  // tests/setup/notification-panel-discovery.probe.ts.
  notificationBell: 'div.notification-icon',
  notificationBellIcon: '.notification-icon i.fa-bell',
  notificationBellBadge: '.notification-icon .badge, .notification-icon .notif-count, .notification-icon span.label',
  notificationPanel: '.notification-icon .dropdown-menu, .notification-list, [class*="notification-panel"], ul.notif-dropdown',
  notificationItem: '.notification-icon .dropdown-menu li, .notification-list li, .notif-item',

  // ── Dashboard (DocuQuest shell, also used by other AngularJS modules) ──
  dashboardTabs: 'span.links-as-tabs',
  documentTableParent: '.table-responsive',

  // ── Documents / Tables ──
  documentTable: 'table.ng-table',
  documentRow: 'table.ng-table tbody tr',

  // ── Search (AngularJS ui-select) ──
  searchInput: 'input.ui-select-search[type="search"]',
  searchPlaceholder: 'span.ui-select-toggle',

  // ── Action buttons ──
  myFacilityDocumentsLink: 'a.btn.btn-success.btn-sm[href*="my-facility-issued-documents"]',

  // ── Workflow action buttons/links ──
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
} as const;
