/** AuditQuest selectors. Modern UI — NOT AngularJS shell.
 *  Headings are div[role="heading"] aria-level=N (not <h1>/<h2>);
 *  prefer page.getByRole('heading', { level: N }) over CSS where possible. */
export const AQ_SEL = {
  // ── AQ Layout ──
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
} as const;
