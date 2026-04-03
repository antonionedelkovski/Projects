import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';
import { getTextContents, getFieldValue } from '@helpers/locator-utils';

/**
 * Document Control Center component.
 *
 * Represents the document work-center sections on the detail page:
 * key required properties, additional properties (rendering, coversheet,
 * footer, watermark), review/retention policies, revision comments,
 * and access/permissions.
 */
export class DocumentControlCenterComponent {
  readonly root: Locator;
  readonly keyProperties: Locator;
  readonly additionalProperties: Locator;
  readonly profileField: Locator;
  readonly typeField: Locator;
  readonly departmentField: Locator;
  readonly referenceField: Locator;
  readonly retentionField: Locator;
  readonly accessSection: Locator;
  readonly reviewPolicy: Locator;
  readonly revisionComments: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator(SEL.controlCenterSection).first();
    this.keyProperties = page.locator(SEL.controlCenterKeyProperties).first();
    this.additionalProperties = page.locator(SEL.controlCenterAdditionalProperties).first();

    // The DOM may use table (td/th), definition list (dt/dd), OR div-based
    // label/value pairs. Use CSS selectors as primary, text-based as fallback.
    this.profileField = page.locator(SEL.controlCenterProfileField)
      .or(page.getByText('Document profile:', { exact: true }))
      .first();
    this.typeField = page.locator(SEL.controlCenterTypeField)
      .or(page.getByText('Document Type:', { exact: true }))
      .first();
    this.departmentField = page.locator(SEL.controlCenterDepartmentField)
      .or(page.getByText('Department:', { exact: true }))
      .first();
    this.referenceField = page.locator(SEL.controlCenterReferenceField)
      .or(page.getByText('Reference number:', { exact: true }))
      .first();
    this.retentionField = page.locator(SEL.controlCenterRetentionField)
      .or(page.getByText(/retention/i))
      .first();

    this.accessSection = page.locator(SEL.controlCenterAccessSection).first();
    this.reviewPolicy = page.locator(SEL.controlCenterReviewPolicy).first();
    this.revisionComments = page.locator(SEL.controlCenterRevisionComments).first();
  }

  /** Check if the control center section is visible. */
  async isVisible(): Promise<boolean> {
    return safeIsVisible(this.root, 5_000);
  }

  /** Get the value of a metadata field by label text. */
  async getFieldValue(label: string): Promise<string> {
    return getFieldValue(this.page, label);
  }

  /** Get all section headings within the control center. */
  async getSectionHeadings(): Promise<string[]> {
    return getTextContents(
      this.page.locator(
        '.page-content h3, .page-content h4, .page-content .section-title, .page-content legend, ' +
        '.page-content .portlet-title .caption, .page-content .panel-heading, .page-content .card-header, ' +
        '.page-content .portlet-title',
      ),
    );
  }

  /** Get users/groups listed in the access/permissions section. */
  async getAccessList(): Promise<string[]> {
    return getTextContents(this.accessSection.locator('li, tr, .user-entry, .group-entry'));
  }
}
