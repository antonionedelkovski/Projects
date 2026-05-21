import { request } from '@playwright/test';
import { ENV } from '@config/env';
import { ApiClient } from './helpers/api-client';
import fs from 'fs';

/**
 * Global teardown — runs ONCE after all test projects complete.
 *
 * Cleans up E2E-* documents via the working DELETE /api/documents/{id} endpoint.
 * The pre-run-cleanup setup intentionally does NOT clean DQ (browser-based delete
 * doesn't work — DQ rows have no inline delete action), so this teardown is the
 * canonical place for DQ leftover cleanup.
 *
 * Robust against API field naming variation: tries `name`, `title`, `documentName`,
 * `documentTitle` for the title field, and `id`, `documentId`, `Id` for the ID field.
 * Different tenants of the .NET RPC backend have returned different shapes.
 */
async function globalTeardown() {
  const storageStatePath = '.auth/user.json';
  if (!fs.existsSync(storageStatePath)) {
    console.log('[global-teardown] No auth state — skipping cleanup.');
    return;
  }

  const baseUrl = process.env.BASE_URL || ENV.baseUrl;
  const context = await request.newContext({ baseURL: baseUrl, storageState: storageStatePath });
  const client = new ApiClient(context, baseUrl);

  try {
    const documents = await client.listDocuments(ENV.sitePath);

    if (!Array.isArray(documents)) {
      // 404 is expected when the tenant has no documents for this site path —
      // log at info level so it doesn't appear as a failure in CI logs.
      const status = (documents as { _status?: number })._status;
      if (status === 404) {
        console.log('[global-teardown] listDocuments returned 404 — no documents to clean.');
      } else {
        console.warn(
          `[global-teardown] listDocuments did not return an array -- got: ${JSON.stringify(documents).substring(0, 200)}`,
        );
      }
      return;
    }

    const titleOf = (doc: Record<string, unknown>): string | undefined => {
      const candidates = ['name', 'title', 'documentName', 'documentTitle', 'Name', 'Title'];
      for (const k of candidates) {
        const v = doc[k];
        if (typeof v === 'string') return v;
      }
      return undefined;
    };

    const idOf = (doc: Record<string, unknown>): string | undefined => {
      const candidates = ['id', 'documentId', 'Id', 'DocumentId'];
      for (const k of candidates) {
        const v = doc[k];
        if (typeof v === 'string' || typeof v === 'number') return String(v);
      }
      return undefined;
    };

    // Whitelist E2E-SEED-* — those are stable-titled fixtures owned by
    // data-seed.setup.ts. Wiping them every run forces a 15-min re-seed.
    // Leave them so the seed cache (.test-data/seeded.json) survives runs.
    const e2eDocs = documents.filter((d) => {
      const t = titleOf(d as Record<string, unknown>);
      return t !== undefined && t.startsWith('E2E-') && !t.startsWith('E2E-SEED-');
    });

    console.log(
      `[global-teardown] listDocuments returned ${documents.length} docs; ${e2eDocs.length} match E2E-* (excluding E2E-SEED-*).`,
    );

    if (e2eDocs.length === 0) return;

    // Parallel deletes — faster than sequential, and one failure doesn't block others.
    const results = await Promise.allSettled(
      e2eDocs.map(async (doc) => {
        const d = doc as Record<string, unknown>;
        const id = idOf(d);
        const title = titleOf(d) ?? '<unknown>';
        if (!id) {
          throw new Error(`No id field on doc "${title}" (keys: ${Object.keys(d).join(', ')})`);
        }
        const resp = await client.deleteDocument(id);
        if (!resp.ok()) {
          throw new Error(`HTTP ${resp.status()} deleting "${title}" (${id})`);
        }
        return title;
      }),
    );

    const succeeded = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.filter((r) => r.status === 'rejected');
    console.log(`[global-teardown] Deleted ${succeeded}/${e2eDocs.length} E2E-* documents.`);
    if (failed.length > 0) {
      const reasons = failed
        .slice(0, 5)
        .map((r) => (r as PromiseRejectedResult).reason?.message ?? String((r as PromiseRejectedResult).reason));
      console.warn(`[global-teardown] ${failed.length} deletions failed. First reasons:\n  - ${reasons.join('\n  - ')}`);
    }
  } catch (e) {
    console.warn('[global-teardown] Cleanup failed (non-fatal):', e instanceof Error ? e.message : e);
  } finally {
    await context.dispose();
  }
}

export default globalTeardown;
