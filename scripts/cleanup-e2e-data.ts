/**
 * Scheduled E2E Data Cleanup
 *
 * Runs independently to clean up stale E2E-created documents.
 * Intended for weekly CI execution.
 *
 * Usage:
 *   npx ts-node scripts/cleanup-e2e-data.ts
 */
import { request } from '@playwright/test';
import { ENV } from '../config/env';
import { ApiClient } from '../src/helpers/api-client';
import fs from 'fs';

async function cleanup() {
  const storageStatePath = '.auth/user.json';
  if (!fs.existsSync(storageStatePath)) {
    console.log('[cleanup] No auth state found — skipping.');
    console.log('[cleanup] Run auth setup first: npx playwright test --project=auth-setup');
    process.exit(0);
  }

  const baseUrl = process.env.BASE_URL || ENV.baseUrl;

  const context = await request.newContext({
    baseURL: baseUrl,
    storageState: storageStatePath,
  });

  const client = new ApiClient(context, baseUrl);
  let cleanedCount = 0;

  try {
    const documents = await client.listDocuments(ENV.sitePath);

    if (Array.isArray(documents)) {
      const e2eDocs = documents.filter(
        (doc: Record<string, unknown>) =>
          typeof doc.name === 'string' && doc.name.startsWith('E2E-'),
      );

      console.log(`[cleanup] Found ${e2eDocs.length} E2E documents to clean up.`);

      for (const doc of e2eDocs) {
        const id = (doc as Record<string, string>).id ||
                   (doc as Record<string, string>).documentId ||
                   (doc as Record<string, string>).Id;
        if (id) {
          const response = await client.deleteDocument(id).catch(() => null);
          if (response?.ok()) {
            cleanedCount++;
          } else {
            console.log(`[cleanup] Failed to delete ${id} (may be in protected state)`);
          }
        }
      }
    } else {
      console.log('[cleanup] Could not fetch documents list:', documents);
    }
  } catch (e) {
    console.error('[cleanup] Cleanup failed:', e);
    process.exit(1);
  } finally {
    await context.dispose();
  }

  console.log(`[cleanup] Cleaned up ${cleanedCount} documents.`);
}

cleanup();
