import { type Page, expect } from '@playwright/test';
import type { DashboardPage } from '@pages/docuquest/dashboard.page';
import type { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import type { DocumentFactory, CreatedDoc, DraftOptions } from '@helpers/dq-test-data-factory';
import { waitForAngular } from '@helpers/waits';
import { TIMEOUTS } from '@config/timeouts';

/**
 * DocuQuest business flows.
 *
 * Page objects (`DashboardPage`, `DocumentDetailPage`) handle single-page
 * interactions. The `DocumentFactory` creates raw drafts and tracks cleanup.
 * This flow class composes them into business-meaningful sequences that
 * specs were previously inlining 6+ times each:
 *
 *   - "open the document detail page from the dashboard by title"
 *   - "submit a draft for approval, with graceful issue-fallback when the
 *     QA profile lacks an approval workflow"
 *   - "verify the document has left the Draft table"
 *   - "upload a draft and submit it in one call"
 *
 * Approval (admin-side) is intentionally a separate method that assumes
 * the caller already switched to an admin browser context. Mixing roles
 * inside a single flow method would make the API misleading.
 *
 * Example:
 *
 *   test('round-trip a doc', async ({ dqDocumentFlow, testFiles }) => {
 *     const { title, path } = await dqDocumentFlow.uploadAndSubmit({
 *       filePath: testFiles.pdf,
 *     });
 *     test.skip(path === 'issued', 'profile lacks approval workflow');
 *     // …admin context approves separately
 *   });
 */
export class DqDocumentFlow {
  constructor(
    private readonly page: Page,
    private readonly dashboardPage: DashboardPage,
    private readonly documentDetailPage: DocumentDetailPage,
    private readonly documentFactory: DocumentFactory,
  ) {}

  /**
   * Navigate to the dashboard, click the row matching `title`, and wait for
   * the detail page to load. Centralizes the 5-line dance that specs repeat
   * every time they need to operate on an existing document.
   */
  async openDetailByTitle(title: string): Promise<void> {
    await this.dashboardPage.goto();
    await this.dashboardPage.expectLoaded();
    await this.dashboardPage.draftDataTable.clickRowByText(title);
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await this.documentDetailPage.expectLoaded();
    await waitForAngular(this.page);
  }

  /**
   * Submit the document currently on the detail page for approval, or issue
   * it directly when the profile has no approval workflow. Wraps the QA-env
   * fallback that 6+ tests inline today.
   *
   * Returns `'submitted'` or `'issued'` so callers can branch downstream
   * assertions. Throws on genuinely missing actions (caller can `test.skip`).
   */
  async submitOrIssueCurrent(): Promise<'submitted' | 'issued'> {
    return this.documentDetailPage.submitOrIssue();
  }

  /**
   * Compose `openDetailByTitle` + `submitOrIssueCurrent` into one call.
   * Use when the document already exists in Draft and the test only needs
   * to drive it forward.
   */
  async submitDraftByTitle(title: string): Promise<'submitted' | 'issued'> {
    await this.openDetailByTitle(title);
    return this.submitOrIssueCurrent();
  }

  /**
   * Upload a fresh draft via the dashboard upload modal (via the factory,
   * so cleanup is automatic), then submit it for approval. Returns the doc
   * id/title plus which workflow path the QA profile took.
   *
   * The factory call already takes ~30s on qa-auto, so callers should bump
   * the test timeout to `TIMEOUTS.lifecycle`.
   */
  async uploadAndSubmit(
    options: DraftOptions,
  ): Promise<CreatedDoc & { path: 'submitted' | 'issued' }> {
    const doc = await this.documentFactory.draft(options);
    const path = await this.submitDraftByTitle(doc.title);
    return { ...doc, path };
  }

  /**
   * Poll the dashboard until `title` is no longer in the Draft table. Use
   * after submit/issue/approve to confirm the document has left the bucket
   * the workflow was driving it out of.
   *
   * The poll exists because qa-auto's ng-table re-renders lag the workflow
   * mutation by a few seconds; a single read is racy.
   *
   * **Side effect:** the browser ends on the dashboard after this call.
   * If you need to interact with the document detail page next, call
   * `openDetailByTitle(title)` explicitly afterward.
   */
  async expectLeftDraftTable(title: string, timeoutMs = 30_000): Promise<void> {
    await expect(async () => {
      await this.dashboardPage.goto();
      await this.dashboardPage.expectLoaded();
      const stillInDrafts = await this.dashboardPage.draftDataTable.containsText(title);
      expect(stillInDrafts, `"${title}" should have left Draft table`).toBe(false);
    }).toPass({ timeout: timeoutMs, intervals: [5_000, 10_000] });
  }

  /**
   * Approve the document currently on the detail page. The caller MUST be
   * driving an admin browser context (`storageState: '.auth/admin.json'`);
   * non-admin users won't see the Approve button and this will throw.
   *
   * Pair with `openDetailByTitle(title)` in the admin context, OR call
   * `approveByTitle(title)` for the combined helper.
   */
  async approveCurrent(): Promise<void> {
    await this.documentDetailPage.clickApprove();
  }

  /**
   * Combined helper: open the document by title in the current (admin)
   * context, then approve. See `approveCurrent` for the role caveat.
   */
  async approveByTitle(title: string): Promise<void> {
    await this.openDetailByTitle(title);
    await this.approveCurrent();
  }

  /** Convenience accessor for the lifecycle timeout most callers need. */
  static readonly lifecycleTimeoutMs = TIMEOUTS.lifecycle;
}
