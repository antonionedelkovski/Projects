import { request } from '@playwright/test';
import { ENV } from '@config/env';
import { ApiClient } from './helpers/api-client';
import fs from 'fs';

/**
 * Global teardown — runs ONCE after all test projects complete.
 *
 * Cleans up any E2E-created documents (title prefix "E2E-") so that
 * repeated test runs don't pollute the environment with stale data.
 */
async function globalTeardown() {
  const storageStatePath = '.auth/user.json';
  if (!fs.existsSync(storageStatePath)) {
    console.log('[teardown] No auth state found — skipping cleanup.');
    return;
  }

  const baseUrl = process.env.BASE_URL || ENV.baseUrl;

  const context = await request.newContext({
    baseURL: baseUrl,
    storageState: storageStatePath,
  });

  const client = new ApiClient(context, baseUrl);

  try {
    const documents = await client.listDocuments(ENV.sitePath);

    if (Array.isArray(documents)) {
      const e2eDocs = documents.filter(
        (doc: Record<string, unknown>) =>
          typeof doc.name === 'string' && doc.name.startsWith('E2E-'),
      );

      console.log(`[teardown] Found ${e2eDocs.length} E2E documents to clean up.`);

      for (const doc of e2eDocs) {
        const id = (doc as Record<string, string>).id ||
                   (doc as Record<string, string>).documentId ||
                   (doc as Record<string, string>).Id;
        if (id) {
          await client.deleteDocument(id).catch(() => {
            // Deletion may fail for documents in certain states — that's OK
          });
        }
      }
    }
  } catch (e) {
    console.log('[teardown] Cleanup failed (non-fatal):', e);
  } finally {
    await context.dispose();
  }
}

export default globalTeardown;
