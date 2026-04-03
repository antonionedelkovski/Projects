import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest detail page — individual PPAP with progress timeline, tabs, and actions.
 *
 * URL pattern: /ppapquest/sites/lawrence-qa/ppap/{guid}
 *
 * Features:
 * - Progress timeline (6 stages): PPAP Details, Team setup, Submission level and requirements,
 *   In approval, Approved, Closed
 * - 6 tabs: PPAP Details, PPAP Requirements, Last rejected submissions, Attachments,
 *   Internal Discussion, History
 * - Edit buttons per section (PPAP Details, PPAP Team)
 * - Export, Delete, Cancel action buttons
 */
export class PPAPDetailPage extends BasePage {
  readonly expectedUrlPattern = /ppapquest.*ppap\//i;
  readonly expectedHeading = /PPAP/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly progressTimeline: Locator;
  readonly statusBadge: Locator;

  // Tabs
  readonly detailsTab: Locator;
  readonly requirementsTab: Locator;
  readonly rejectedTab: Locator;
  readonly attachmentsTab: Locator;
  readonly discussionTab: Locator;
  readonly historyTab: Locator;

  // Action buttons
  readonly exportButton: Locator;
  readonly deleteButton: Locator;
  readonly cancelButton: Locator;

  // Edit buttons
  readonly detailsEditButton: Locator;
  readonly teamEditButton: Locator;

  constructor(page: Page) {
    super(page);

    this.heading = page.getByRole('heading', { level: 1 }).first();
    this.breadcrumbs = page.locator(SEL.ppapBreadcrumbs);
    this.progressTimeline = page.locator(SEL.ppapProgressTimeline).first();
    this.statusBadge = page.locator(SEL.ppapStatusBadge).first();

    // Tabs
    this.detailsTab = page.locator(SEL.ppapDetailTabs).filter({ hasText: /PPAP Details/i }).first();
    this.requirementsTab = page.locator(SEL.ppapDetailTabs).filter({ hasText: /Requirements/i }).first();
    this.rejectedTab = page.locator(SEL.ppapDetailTabs).filter({ hasText: /Last rejected/i }).first();
    this.attachmentsTab = page.locator(SEL.ppapDetailTabs).filter({ hasText: /Attachments/i }).first();
    this.discussionTab = page.locator(SEL.ppapDetailTabs).filter({ hasText: /Internal Discussion/i }).first();
    this.historyTab = page.locator(SEL.ppapDetailTabs).filter({ hasText: /History/i }).first();

    // Action buttons
    this.exportButton = page.locator(SEL.ppapExportButton).first();
    this.deleteButton = page.locator(SEL.ppapDeleteButton).first();
    this.cancelButton = page.locator(SEL.ppapCancelButton).first();

    // Edit buttons — scoped to sections
    this.detailsEditButton = page.locator(SEL.ppapEditButton).first();
    this.teamEditButton = page.locator(SEL.ppapEditButton).nth(1);
  }

  /** Extract the PPAP title from the heading. */
  async getTitle(): Promise<string> {
    const text = await this.heading.textContent();
    return text?.trim() ?? '';
  }

  /** Extract the PPAP Status badge text. */
  async getStatus(): Promise<string> {
    if (await safeIsVisible(this.statusBadge, 5_000)) {
      const text = await this.statusBadge.textContent();
      return text?.trim() ?? '';
    }
    return '';
  }

  /** Get the first review status badge text. */
  async getFirstReviewStatus(): Promise<string> {
    const badge = this.page.locator('.badge, .label, [class*="status"]').filter({ hasText: /review/i }).first();
    if (await safeIsVisible(badge, 3_000)) {
      return (await badge.textContent())?.trim() ?? '';
    }
    // Fallback: look for labeled field
    return this.getFieldValue('First Review Status');
  }

  /** Get the approval status badge text. */
  async getApprovalStatus(): Promise<string> {
    return this.getFieldValue('Approval Status');
  }

  /** Get the maturity status text. */
  async getMaturityStatus(): Promise<string> {
    return this.getFieldValue('Maturity');
  }

  /** Click a tab by its text label. */
  async clickTab(tabName: string) {
    const tab = this.page
      .locator(SEL.ppapDetailTabs)
      .filter({ hasText: new RegExp(tabName, 'i') })
      .first();
    await tab.click();
    await waitForAngular(this.page);
    await this.page.waitForLoadState('networkidle').catch(() => {});
  }

  /** Get all visible tab names. */
  async getTabNames(): Promise<string[]> {
    const tabs = this.page.locator(SEL.ppapDetailTabs);
    const count = await tabs.count();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await tabs.nth(i).textContent();
      if (text?.trim()) names.push(text.trim());
    }
    return names;
  }

  /** Get requirements count badge text (e.g., "0/2"). */
  async getRequirementsCount(): Promise<string> {
    const badge = this.requirementsTab.locator('.badge, span').first();
    if (await safeIsVisible(badge, 3_000)) {
      return (await badge.textContent())?.trim() ?? '';
    }
    return '';
  }

  /** Click Edit button for a section. */
  async clickEdit(section: 'PPAP Details' | 'PPAP Team') {
    // Find the section heading, then the Edit button near it
    const sectionHeading = this.page.locator('h2, h3, h4, [role="heading"]').filter({ hasText: new RegExp(section, 'i') }).first();
    const editBtn = sectionHeading.locator('..').locator(SEL.ppapEditButton).first();
    if (await safeIsVisible(editBtn, 5_000)) {
      await editBtn.click();
    } else {
      // Fallback: use positional edit buttons
      if (section === 'PPAP Details') {
        await this.detailsEditButton.click();
      } else {
        await this.teamEditButton.click();
      }
    }
    await waitForAngular(this.page);
  }

  /** Click Export button. */
  async clickExport() {
    await this.exportButton.click();
    await waitForAngular(this.page);
  }

  /** Click Delete button and confirm. */
  async clickDelete() {
    await this.deleteButton.click();
    // Handle confirmation dialog
    const confirmBtn = this.page.getByRole('button', { name: /confirm|yes|ok|delete/i });
    if (await safeIsVisible(confirmBtn, 5_000)) {
      await confirmBtn.click();
    }
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Click Cancel button and confirm. */
  async clickCancel() {
    await this.cancelButton.click();
    const confirmBtn = this.page.getByRole('button', { name: /confirm|yes|ok/i });
    if (await safeIsVisible(confirmBtn, 5_000)) {
      await confirmBtn.click();
    }
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Get progress timeline stage names and statuses. */
  async getProgressStages(): Promise<Array<{ name: string; completed: boolean }>> {
    const stages = this.page.locator('[class*="step"], [class*="stage"], .wizard-step, .progress-step');
    const count = await stages.count();
    const result: Array<{ name: string; completed: boolean }> = [];
    for (let i = 0; i < count; i++) {
      const text = await stages.nth(i).textContent();
      const classes = await stages.nth(i).getAttribute('class') ?? '';
      const completed = classes.includes('complete') || classes.includes('done') || classes.includes('active');
      if (text?.trim()) {
        result.push({ name: text.trim(), completed });
      }
    }
    return result;
  }

  /** Generic field value extractor — finds label text then extracts the adjacent value. */
  async getFieldValue(label: string): Promise<string> {
    // Strategy 1: dt/dd pairs
    const dd = this.page.locator(`dt:has-text("${label}") + dd`).first();
    if (await safeIsVisible(dd, 2_000)) {
      return (await dd.textContent())?.trim() ?? '';
    }
    // Strategy 2: label + sibling or parent
    const labelEl = this.page.locator(`label:has-text("${label}"), th:has-text("${label}"), td:has-text("${label}")`).first();
    if (await safeIsVisible(labelEl, 2_000)) {
      const sibling = labelEl.locator('+ td, + dd, + span, + div').first();
      if (await safeIsVisible(sibling, 1_000)) {
        return (await sibling.textContent())?.trim() ?? '';
      }
    }
    // Strategy 3: text content near the label
    const container = this.page.locator(`div:has(> :text("${label}")), tr:has(:text("${label}"))`).first();
    if (await safeIsVisible(container, 1_000)) {
      const fullText = await container.textContent();
      // Remove the label text to get the value
      return fullText?.replace(label, '').replace(/[:\s]+/, ' ').trim() ?? '';
    }
    return '';
  }

  /** Extract team member name by role label. */
  async getTeamMember(role: string): Promise<string> {
    return this.getFieldValue(role);
  }

  /** Toggle progress timeline visibility. */
  async toggleProgress() {
    const toggleBtn = this.page.locator(SEL.ppapToggleProgress).first();
    if (await safeIsVisible(toggleBtn, 3_000)) {
      await toggleBtn.click();
      await waitForAngular(this.page);
    }
  }

  /** Check if the progress timeline is visible. */
  async isProgressVisible(): Promise<boolean> {
    return safeIsVisible(this.progressTimeline, 3_000);
  }
}
