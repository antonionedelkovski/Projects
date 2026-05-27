/** MOCQuest selectors. AngularJS shell (Metronic `.page-content` layout).
 *  Keys prefixed `moc*` to avoid collision in the flat-merged SEL barrel. */
export const MOC_SEL = {
  // ── Layout ──
  mocPageContent: '.page-content',
  mocHeading: 'h1, h2, h3, h4, [role="heading"]',
  mocSidebarLinks: '.page-sidebar-menu a, .page-sidebar a',

  // ── Create flow ──
  mocNewButton: 'button:has-text("New change request"), a:has-text("New change request")',
  mocModal: '.modal.show, .modal.in, [role="dialog"]',
  mocUiSelectChoice: '.ui-select-choices-row',
  mocToast: '.cg-notify-message, [class*="toast"], [role="alert"]',
  mocInvalidUiSelect: '.ui-select-container.ng-invalid-required, .ui-select-container.ng-invalid',
  mocFormErrors: '.text-danger, .invalid-feedback, .help-block, .error-message',

  // ── Detail ──
  mocDetailTabs:
    '.nav-tabs a, .nav-tabs li, [role="tab"], .page-content li > a[data-toggle="tab"]',
  mocTabPane: '.page-content, .tab-content, .tab-pane',
  mocDetailSections: '.page-content h3, .page-content h4, .portlet, .panel, .card',

  // ── Tables ──
  mocPageContentSections:
    '.page-content table, .page-content .portlet, .page-content .panel, .page-content .card',
  mocTableHeaders: '.page-content table thead th',
  mocTableRows: '.page-content table tbody tr',
} as const;
