/** System Setup selectors. */
export const SS_SEL = {
  // ── SS Layout ──
  ssPageContent: 'div.page-content',
  ssPageTitle: 'h3.page-title',
  ssDashboardHeading: 'h1, h3.page-title',
  ssSettingsHeading: 'h1',

  // ── SS Tables ──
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
} as const;
