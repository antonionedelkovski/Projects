import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { BasePage } from '../base.page';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPRQuest detail page — individual problem view.
 *
 * URL pattern: /prrquest/sites/lawrence-qa/problems/{guid}
 *
 * Heading: "2026-03-XXXX - {Title}" (h3 or large styled text)
 * Progress timeline: Required fields to start work → Accepted → Required fields for closure → Closed
 * Tabs (VERIFIED): Problem details, Quality Alerts, Relations, Portal access, Attachments, Reviews and feedback, History
 * Actions: Back, Edit team, Accept Problem Responsibility, Re-assign, Problem exports, Delete
 */
export class PPRDetailPage extends BasePage {
  readonly expectedUrlPattern = /prrquest.*problem/i;
  readonly expectedHeading = /Problem|PPR/i;

  readonly heading: Locator;
  readonly breadcrumbs: Locator;
  readonly progressTimeline: Locator;
  readonly statusBadge: Locator;

  // Action buttons
  readonly exportButton: Locator;
  readonly deleteButton: Locator;
  readonly cancelButton: Locator;

  // Edit buttons
  readonly detailsEditButton: Locator;

  constructor(page: Page) {
    super(page);

    this.heading = page.locator(SEL.pprDashboardHeading).first();
    this.breadcrumbs = page.locator(SEL.pprBreadcrumbs);
    this.progressTimeline = page.locator(SEL.pprProgressTimeline).first();
    this.statusBadge = page.locator(SEL.pprStatusBadge).first();

    this.exportButton = page.locator(SEL.pprExportDropdownToggle).first();
    this.deleteButton = page.locator(SEL.pprDeleteButton).first();
    this.cancelButton = page.locator(SEL.pprCancelButton).first();
    this.detailsEditButton = page.locator(SEL.pprEditButton).first();
  }

  /** Extract the problem title from the heading. */
  async getTitle(): Promise<string> {
    await this.heading.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
    const text = await this.heading.textContent().catch(() => '');
    return text?.trim() ?? '';
  }

  /** Extract the problem status badge text. */
  async getStatus(): Promise<string> {
    // Strategy 1: DOM traversal — find text node "Problem status", traverse up to field row, get value sibling
    // PRRQuest DOM: span("Problem status") inside div.name inside field-row; value is sibling of div.name
    const statusFromDom = await this.page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = (walker.currentNode.textContent || '').trim();
        if (text === 'Problem status' || text === 'Problem status:') {
          let el = walker.currentNode.parentElement;
          for (let depth = 0; depth < 3 && el; depth++) {
            const parent = el.parentElement;
            if (!parent) break;
            const siblings = Array.from(parent.children);
            const idx = siblings.indexOf(el);
            if (idx >= 0 && idx < siblings.length - 1) {
              const val = (siblings[idx + 1].textContent || '').trim();
              if (val && val !== '' && !val.includes('Problem') && val.length < 100) {
                return val;
              }
            }
            el = parent;
          }
        }
      }
      return '';
    });
    if (statusFromDom) return statusFromDom;

    // Strategy 2: getFieldValue fallback (works for simpler label/value layouts)
    const statusValue = await this.getFieldValue('Problem status');
    if (statusValue) return statusValue;

    // Strategy 3: Status badge element
    if (await safeIsVisible(this.statusBadge, 3_000)) {
      const text = await this.statusBadge.textContent();
      if (text?.trim()) return text.trim();
    }

    // Strategy 4: Look for known status text on the page
    const statusLabel = this.page.locator('text=/Waiting for acceptance|Open|Closed|In progress|Accepted|Draft/i').first();
    if (await safeIsVisible(statusLabel, 3_000)) {
      return (await statusLabel.textContent())?.trim() ?? '';
    }
    return '';
  }

  async getSeverity(): Promise<string> { return this.getFieldValue('Severity'); }
  async getPriority(): Promise<string> { return this.getFieldValue('Priority'); }
  async getSource(): Promise<string> { return this.getFieldValue('Source'); }

  /** Click a tab by its text label. */
  async clickTab(tabName: string) {
    const tab = this.page
      .locator(SEL.pprDetailTabs)
      .filter({ hasText: new RegExp(tabName, 'i') })
      .first();
    if (await safeIsVisible(tab, 5_000)) {
      await tab.click();
      await waitForAngular(this.page);
      await this.page.waitForLoadState('networkidle').catch(() => {});
    }
  }

  /** Get all visible tab names. */
  async getTabNames(): Promise<string[]> {
    const tabs = this.page.locator(SEL.pprDetailTabs);
    const count = await tabs.count();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await tabs.nth(i).textContent();
      if (text?.trim()) names.push(text.trim());
    }
    return names;
  }

  /** Click Export button. */
  async clickExport() {
    await this.exportButton.click();
    await waitForAngular(this.page);
  }

  /** Click Delete button and confirm. */
  async clickDelete() {
    await this.deleteButton.click();
    const confirmBtn = this.page.getByRole('button', { name: /confirm|yes|ok|delete/i });
    if (await safeIsVisible(confirmBtn, 5_000)) {
      await confirmBtn.click();
    }
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Get progress timeline stage names and statuses. */
  async getProgressStages(): Promise<Array<{ name: string; completed: boolean }>> {
    const themeSteps = this.page.locator(SEL.pprThemeStepItems);
    let count = await themeSteps.count();

    if (count > 0) {
      const result: Array<{ name: string; completed: boolean }> = [];
      for (let i = 0; i < count; i++) {
        const text = await themeSteps.nth(i).textContent();
        const classes = await themeSteps.nth(i).getAttribute('class') ?? '';
        const completed = classes.includes('complete') || classes.includes('done') || classes.includes('active') || classes.includes('passed');
        if (text?.trim()) {
          result.push({ name: text.trim().split('\n')[0].trim(), completed });
        }
      }
      return result;
    }

    // Fallback: generic step selectors
    const stages = this.page.locator('[class*="step"], [class*="stage"], .wizard-step, .progress-step');
    count = await stages.count();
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

  /**
   * Resolution matrix: get all resolution entries.
   * PRRQuest may not have a separate Resolution tab — check Problem details tab for resolution fields.
   */
  async getResolutionMatrixEntries(): Promise<Array<{ name: string; required: boolean; filled: boolean }>> {
    // Try clicking "Resolution" or "Reviews" tab (PRRQuest may use different name)
    const resTab = this.page.locator(SEL.pprDetailTabs)
      .filter({ hasText: /resolution|review/i }).first();
    if (await safeIsVisible(resTab, 3_000)) {
      await resTab.click();
      await waitForAngular(this.page);
    }

    const entries: Array<{ name: string; required: boolean; filled: boolean }> = [];

    // Strategy 1: table-based resolution matrix
    const matrixTable = this.page.locator(SEL.pprResolutionMatrix).first();
    if (await safeIsVisible(matrixTable, 3_000)) {
      const rows = matrixTable.locator('tbody tr');
      const rowCount = await rows.count();
      for (let i = 0; i < rowCount; i++) {
        const name = await rows.nth(i).locator('td').first().textContent();
        const row = rows.nth(i);
        const hasRequired = await row.locator('.required, [class*="required"], input[required]').count() > 0;
        const hasValue = await row.locator('input:not([value=""]), select option:checked:not([value=""])').count() > 0;
        if (name?.trim()) {
          entries.push({ name: name.trim(), required: hasRequired, filled: hasValue });
        }
      }
    }
    return entries;
  }

  /** Verify ALL resolutions in the matrix are present and required. */
  async verifyResolutionMatrixCompleteness(): Promise<{
    totalResolutions: number;
    requiredResolutions: number;
    allRequired: boolean;
  }> {
    const entries = await this.getResolutionMatrixEntries();
    const required = entries.filter(e => e.required);
    return {
      totalResolutions: entries.length,
      requiredResolutions: required.length,
      allRequired: entries.length > 0 && entries.every(e => e.required),
    };
  }

  /** Verify NO Collaboration Portal link/integration is present. */
  async hasCollaborationPortalLink(): Promise<boolean> {
    const link = this.page.locator(SEL.collaborationPortalLink).first();
    return safeIsVisible(link, 3_000);
  }

  /** Verify NO EHS visibility indicators are present (dedicated EHS module integration). */
  async hasEhsVisibility(): Promise<boolean> {
    // Only check within the main content area (exclude sidebar navigation)
    // Look for a dedicated "Show in EHS" toggle or EHS integration checkbox
    const mainContent = this.page.locator('.page-content, .main-content, [class*="detail"], .tab-content').first();
    if (!(await safeIsVisible(mainContent, 3_000))) return false;
    const ehsToggle = mainContent.locator(
      'label:has-text("Show in EHS"), input[name*="showInEhs" i], [class*="ehs-integration"]',
    ).first();
    return safeIsVisible(ehsToggle, 2_000);
  }

  /** Generic field value extractor. */
  async getFieldValue(label: string): Promise<string> {
    // Strategy 1: dt/dd pairs
    const dd = this.page.locator(`dt:has-text("${label}") + dd`).first();
    if (await safeIsVisible(dd, 2_000)) {
      return (await dd.textContent())?.trim() ?? '';
    }
    // Strategy 2: label/th/td + sibling
    const labelEl = this.page.locator(`label:has-text("${label}"), th:has-text("${label}"), td:has-text("${label}")`).first();
    if (await safeIsVisible(labelEl, 2_000)) {
      const sibling = labelEl.locator('+ td, + dd, + span, + div').first();
      if (await safeIsVisible(sibling, 1_000)) {
        return (await sibling.textContent())?.trim() ?? '';
      }
    }
    // Strategy 3: div-based layout (PRRQuest detail page uses nested div pairs: div>"Label:" + div>Value)
    const value = await this.page.evaluate((labelText) => {
      const allElements = document.querySelectorAll('div, span');
      for (const el of allElements) {
        // Check this element's direct child text nodes for the label
        const childTextNodes = Array.from(el.childNodes)
          .filter(n => n.nodeType === Node.TEXT_NODE)
          .map(n => n.textContent?.trim() ?? '');
        const directText = childTextNodes.join(' ');
        if (directText.includes(`${labelText}:`) || directText.includes(labelText)) {
          // Value is in the next sibling element
          const next = el.nextElementSibling;
          if (next) {
            const val = next.textContent?.trim();
            if (val && val.length < 200 && !val.includes(`${labelText}:`)) return val;
          }
        }
      }
      return '';
    }, label);
    if (value) return value;
    return '';
  }

  /** Toggle progress timeline visibility. */
  async toggleProgress() {
    const toggleBtn = this.page.locator(SEL.pprToggleProgress).first();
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
