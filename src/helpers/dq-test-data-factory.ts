import { type Page, expect } from '@playwright/test';
import type { DashboardPage } from '@pages/docuquest/dashboard.page';
import type { ApiClient } from '@helpers/api-client';
import { expectToast, softLogExpectToast } from '@helpers/waits';

export interface CreatedDoc {
  /** Document ID parsed from the dashboard row href; empty if upload failed mid-flow. */
  id: string;
  title: string;
}

export interface DraftOptions {
  filePath: string;
  title?: string;
  profileName?: string;
}

/**
 * Per-test factory for DocuQuest documents with automatic API-based cleanup.
 *
 * Replaces the per-file boilerplate of declaring `createdDocIds` arrays plus
 * a `test.afterAll` block that opens an APIRequestContext just to call
 * `deleteDocument`. Tests that need a fresh document do:
 *
 *   const { title } = await documentFactory.draft({ filePath: testFiles.pdf });
 *
 * and the doc is deleted automatically when the test ends -- even if the
 * test fails mid-way.
 *
 * For tests that already create documents via their own UI path (e.g. the
 * gold-standard lifecycle test that needs to assert on each upload step),
 * call `register({ id, title })` to opt in to the same cleanup.
 */
export class DocumentFactory {
  private readonly created: CreatedDoc[] = [];

  constructor(
    private readonly page: Page,
    private readonly dashboardPage: DashboardPage,
    private readonly apiClient: ApiClient,
  ) {}

  /** Track a doc that was created outside the factory so cleanup also handles it. */
  register(doc: CreatedDoc): void {
    this.created.push(doc);
  }

  /**
   * Upload a fresh draft document via the dashboard upload modal.
   * Captures the new document's ID by scanning the Draft table row, so
   * cleanup can delete it via the API even if the test crashes later.
   */
  async draft(options: DraftOptions): Promise<CreatedDoc> {
    const title =
      options.title ?? `E2E-Doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.dashboardPage.goto();
    await this.dashboardPage.expectLoaded();
    await this.dashboardPage.clickUploadDocument();

    const status = await this.dashboardPage.fillUploadFormAndSubmit(options.filePath, {
      title,
      profileName: options.profileName,
    });
    expect(status, `Upload POST should succeed for "${title}"`).toBe(200);
    await softLogExpectToast(this.page, /success/i);

    const id = await this.captureDraftIdByTitle(title);
    const doc: CreatedDoc = { id, title };
    this.created.push(doc);
    return doc;
  }

  /** Returns the docs created or registered so far -- mainly for assertions. */
  list(): readonly CreatedDoc[] {
    return this.created;
  }

  /**
   * Delete every tracked doc via the API. Called automatically by the
   * fixture teardown -- tests should not invoke this directly.
   * Best-effort: errors are swallowed so one failed delete doesn't mask
   * the test result.
   */
  async cleanup(): Promise<void> {
    for (const doc of this.created) {
      if (!doc.id) continue;
      await this.apiClient.deleteDocument(doc.id).catch(() => {});
    }
  }

  /**
   * Find the just-uploaded draft row by title and parse its document ID
   * out of the row's anchor href. Returns '' if the row has no link or
   * the href doesn't match the expected pattern -- callers should treat
   * an empty ID as "not cleanable via API" and rely on the orphan sweeper.
   */
  private async captureDraftIdByTitle(title: string): Promise<string> {
    await this.dashboardPage.goto();
    await this.dashboardPage.expectLoaded();
    const draftTable = this.dashboardPage.draftDataTable;
    await draftTable.expectRowWithText(title);
    const rowIndex = await draftTable.findRowIndexByText(title);
    if (rowIndex < 0) {
      this.warnUncleanable(title, 'no row matching title in Draft table');
      return '';
    }
    const rowLink = draftTable.root
      .locator('tbody tr')
      .nth(rowIndex)
      .locator('a[href*="document"]')
      .first();
    const href = await rowLink.getAttribute('href').catch(() => '');
    const match = href?.match(/document[s]?\/(\d+|[a-f0-9-]+)/i);
    if (!match) {
      this.warnUncleanable(title, `href="${href ?? '(none)'}" did not match document/<id> pattern`);
      return '';
    }
    return match[1];
  }

  /** Log a clear warning when ID capture fails so the leak is visible. */
  private warnUncleanable(title: string, reason: string): void {
    console.warn(
      `[documentFactory] Could not capture ID for "${title}" (${reason}). ` +
      `Doc will leak in Drafts until pre-run-cleanup or orphan sweeper deletes it.`,
    );
  }
}
