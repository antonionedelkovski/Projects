/** DocuQuest-specific selectors — detail-page features (Control Center,
 *  rendering, revisions, preview, QR, sticky notes, periodic review,
 *  approval history). Re-exported via `selectors.ts`. */
export const DQ_SEL = {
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

  // ── Revisions (Revisions tab uses table.table-striped, NOT ng-table) ──
  revisionsTab: 'li:has-text("Revision"), a:has-text("Revision"), [class*="tab"]:has-text("Revision")',
  revisionsList: 'table.table-striped, table.table',
  revisionEntry: 'table.table-striped tbody tr, table.table tbody tr',
  revisionVersion: 'td:first-child',
  revisionDate: 'td:nth-child(5)',
  revisionAuthor: 'td:last-child',
  revisionActive: 'tr.active, tr.current',

  // ── Document Preview & Download ──
  // Preview button on qa-auto is <a class="btn btn-primary btn-sm" ng-click="openViewDialog($event)">.
  previewButton: 'a[ng-click*="openViewDialog"]:has-text("Preview"), a.btn:has-text("Preview"), button:has-text("Preview"), a[href^="javascript"]:has-text("Preview"), a:has(i.fa-eye), button:has(i.fa-eye)',
  downloadDropdownToggle: 'button.btn.dropdown-toggle:has-text("Download"), button.dropdown-toggle:has-text("Download"), .theme-page-heading button:has-text("Download"), .page-content button:has-text("Download")',
  downloadMenuLink: 'ul.dropdown-menu a[href*="/download/document/"], [role="menu"] a[href*="/download/document/"], .dropdown-menu li a:has-text("Download"):not(:has-text("native"))',
  downloadNativeMenuLink: 'ul.dropdown-menu a[href*="/download/nativedocument/"], [role="menu"] a[href*="/download/nativedocument/"], .dropdown-menu li a:has-text("Download native")',
  previewViewer: 'iframe[src*="preview"], iframe[src*="document"], embed[type="application/pdf"], object[type="application/pdf"], .preview-container, [class*="preview-viewer"], [class*="document-viewer"]',

  // ── QR Codes ──
  qrCodeButton: 'button:has-text("QR"), a:has-text("QR"), button:has(i.fa-qrcode), [class*="qr-code"] button',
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
} as const;
