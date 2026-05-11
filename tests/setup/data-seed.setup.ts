import { test as setup, expect } from '@fixtures/index';
import { DashboardPage } from '@pages/docuquest/dashboard.page';
import { DocumentDetailPage } from '@pages/docuquest/document-detail.page';
import { expectToast, softLogExpectToast, waitForAngular } from '@helpers/waits';
import path from 'path';
import fs from 'fs';

const PDF_PATH = path.resolve('tests/fixtures/files/test-document.pdf');
const SEEDED_PATH = path.resolve('.test-data/seeded.json');
const MAX_SEED_AGE_MS = 4 * 60 * 60 * 1000; // 4 hours

/** Whether admin and standard user are different people. */
const HAS_SEPARATE_ADMIN =
  !!process.env.DQ_ADMIN_USERNAME &&
  process.env.DQ_ADMIN_USERNAME !== process.env.DQ_USERNAME;

interface SeededDoc {
  title: string;
  status: string;
}

/**
 * Load dashboard with retries — QA occasionally serves a 403 "don't have
 * necessary permissions" page to the standard user after certain workflow
 * operations (e.g., a failed detail navigation). A brief wait and fresh
 * navigation usually recovers.
 */
async function loadDashboardWithRetry(
  dashboard: DashboardPage,
  page: import('@playwright/test').Page,
  retries = 3,
): Promise<boolean> {
  for (let i = 0; i < retries; i++) {
    try {
      await dashboard.goto();
      await dashboard.expectLoaded();
      return true;
    } catch (err) {
      const body = await page.textContent('body').catch(() => '');
      const is403 = /403|don't have.*permissions|necessary permissions/i.test(body ?? '');
      if (is403 && i < retries - 1) {
        console.log(`  [seed] Hit 403 on dashboard (attempt ${i + 1}/${retries}) -- waiting and retrying...`);
        await page.waitForTimeout(3_000);
        continue;
      }
      if (i === retries - 1) {
        console.log(`  [seed] Dashboard load failed after ${retries} attempts: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    }
  }
  return false;
}

/**
 * Data seed setup — runs ONCE after approval-setup, before test projects.
 *
 * Uploads 3 documents with the "Test" profile (which has an approval workflow),
 * then advances them through the workflow so all 3 dashboard tables have data:
 *   - Doc A  stays as Draft
 *   - Doc B  submitted for approval (appears in "Waiting for my response")
 *   - Doc C  submitted, approved (by admin user), and issued
 *
 * When DQ_ADMIN_USERNAME differs from DQ_USERNAME:
 *   - Standard user (DQ_USERNAME) uploads all docs and submits B & C
 *   - Admin user (DQ_ADMIN_USERNAME) approves Doc C via a separate browser context
 *
 * Fallback: if "Submit for Approval" is not available (wrong profile / no workflow),
 * the seed uses `submitOrIssue()` which will issue directly as a fallback.
 */
setup('seed workflow data via browser', async ({ page, browser }) => {
  // Bumped from 600s to 1200s: 6 uploads + archive + 2 comments takes ~15 min on qa-auto.
  setup.setTimeout(1_200_000);

  const dashboard = new DashboardPage(page);

  // ── Fast path: skip if recent seed data still exists in ALL expected tables ──
  if (fs.existsSync(SEEDED_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(SEEDED_PATH, 'utf-8'));
      const age = Date.now() - (raw._timestamp || 0);
      const docs: Record<string, SeededDoc> = {};
      for (const [key, val] of Object.entries(raw)) {
        if (typeof val === 'object' && val !== null && 'title' in val) {
          docs[key] = val as SeededDoc;
        }
      }

      if (age < MAX_SEED_AGE_MS && Object.keys(docs).length >= 3) {
        console.log(`  Seed cache is ${Math.round(age / 60_000)}m old -- verifying...`);
        await dashboard.goto();
        await dashboard.expectLoaded();

        let allFound = true;
        for (const doc of Object.values(docs)) {
          // Archived docs are off-dashboard — assume still archived if cache is fresh.
          if (doc.status === 'Archived') continue;
          let found = false;
          if (doc.status === 'Draft') {
            found = await dashboard.draftDataTable.containsText(doc.title).catch(() => false);
          } else if (doc.status === 'Approvals') {
            found = await dashboard.approvalsDataTable.containsText(doc.title).catch(() => false);
          } else if (doc.status === 'Issued') {
            found = await dashboard.issuedDataTable.containsText(doc.title).catch(() => false);
          }
          if (!found) {
            console.log(`  "${doc.title}" (${doc.status}) not found -- re-seeding...`);
            allFound = false;
            break;
          }
        }

        if (allFound) {
          console.log('  All seeded documents still present -- skipping seed.');
          await page.close();
          return;
        }
      }
    } catch {
      // Corrupted file -- proceed with seeding
    }
  }

  // ── Seed: upload 6 documents with "Test" profile ──
  // A → Draft (kept) | B → Approval | C → Issued (plain)
  // D → 2nd Draft (volume) | E → Issued+Archived | F → Issued+Comments
  const timestamp = Date.now();
  const docTitles = [
    `E2E-Seed-A-${timestamp}`,
    `E2E-Seed-B-${timestamp}`,
    `E2E-Seed-C-${timestamp}`,
    `E2E-Seed-D-${timestamp}`,
    `E2E-Seed-E-${timestamp}`,
    `E2E-Seed-F-${timestamp}`,
  ];

  const uploaded: string[] = [];

  for (let i = 0; i < docTitles.length; i++) {
    const docTitle = docTitles[i];
    console.log(`  [${i + 1}/${docTitles.length}] Uploading "${docTitle}" with "Test" profile...`);

    // Navigate to dashboard before each upload (app may redirect after modal close).
    // Use retry helper: QA sometimes serves a transient 403 page that recovers on reload.
    const loaded = await loadDashboardWithRetry(dashboard, page);
    if (!loaded) {
      console.log(`  [seed] Could not load dashboard for upload ${i + 1} -- skipping remaining uploads`);
      break;
    }

    // Retry upload up to 3 attempts — first upload of a fresh modal
    // is the flakiest (viewport scroll race on the Document profile picker,
    // navigation race on the Approvers picker rescue). Either thrown exceptions
    // or non-200 statuses count as failures. Close any leftover modal before retrying.
    let uploadStatus = 0;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await dashboard.clickUploadDocument();
        uploadStatus = await dashboard.fillUploadFormAndSubmit(PDF_PATH, {
          title: docTitle,
          profileName: 'Test',
        });
      } catch (err) {
        console.error(`  Upload attempt ${attempt}/3 threw for "${docTitle}": ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
        uploadStatus = 0;
      }
      if (uploadStatus === 200) break;
      if (uploadStatus !== 0) console.error(`  Upload attempt ${attempt}/3 returned status ${uploadStatus} for "${docTitle}"`);
      // Modal still open after non-200 — dismiss it and reload dashboard before next try
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(500);
      const stillOpen = await page.locator('.modal.in, .modal.show').first().isVisible().catch(() => false);
      if (stillOpen) {
        await page.evaluate(() => {
          document.querySelectorAll('.modal.in, .modal.show, .modal-backdrop').forEach((el) =>
            (el as HTMLElement).remove(),
          );
          document.body.classList.remove('modal-open');
        }).catch(() => {});
      }
      if (attempt < 3) {
        await loadDashboardWithRetry(dashboard, page);
      }
    }
    if (uploadStatus !== 200) {
      console.error(`  Upload abandoned after 3 attempts for "${docTitle}"`);
      continue;
    }
    // Toast may not appear if the wizard redirects to document detail page.
    // uploadStatus === 200 (modal closed) is the real success indicator.
    await softLogExpectToast(page, /success/i);
    await expect(page.locator('.modal.in')).toBeHidden({ timeout: 5_000 }).catch(() => {});
    console.log(`  Upload succeeded for "${docTitle}"`);
    uploaded.push(docTitle);
  }

  // ── Verify all uploads in Draft table ──
  if (uploaded.length > 0) {
    await dashboard.goto();
    await dashboard.expectLoaded();
    const draftTable = dashboard.draftDataTable;

    for (const title of uploaded) {
      const found = await draftTable.containsText(title).catch(() => false);
      if (found) {
        console.log(`  Confirmed "${title}" in Draft table`);
      } else {
        // Retry once after short wait -- AngularJS table rendering can lag
        await page.waitForTimeout(3_000);
        await waitForAngular(page);
        const retryFound = await draftTable.containsText(title).catch(() => false);
        if (retryFound) {
          console.log(`  Confirmed "${title}" in Draft table (after retry)`);
        } else {
          console.log(`  WARNING: "${title}" not found in Draft table after upload`);
        }
      }
    }
  }

  // ── Track final statuses ──
  const statuses: Record<string, string> = {};
  for (const t of uploaded) statuses[t] = 'Draft';

  // ── Advance Doc B (index 1) -- Submit for Approval ──
  if (uploaded.length >= 2) {
    const docB = uploaded[1];
    console.log(`  Advancing "${docB}" to Approvals...`);

    try {
      // Navigate to Doc B via dashboard Draft table row click (never page.goto for doc detail)
      await dashboard.goto();
      await dashboard.expectLoaded();
      const draftTable = dashboard.draftDataTable;
      await draftTable.clickRowByText(docB);
      await page.waitForLoadState('domcontentloaded');

      const detailPage = new DocumentDetailPage(page);
      await detailPage.expectLoaded();

      // Use submitOrIssue() for robust handling -- it tries Submit first, falls back to Issue
      const result = await detailPage.submitOrIssue();
      await waitForAngular(page);

      if (result === 'submitted') {
        console.log(`  "${docB}" submitted for approval`);
        statuses[docB] = 'Approvals';
      } else {
        console.log(`  "${docB}" issued directly (no approval workflow) -- fallback from submitOrIssue`);
        statuses[docB] = 'Issued';
      }
    } catch (err) {
      console.log(`  WARNING: Failed to advance "${docB}": ${err instanceof Error ? err.message : String(err)}`);
      // Doc B stays as Draft
    }
  }

  // ── Advance Doc C (index 2) -- Submit -> Approve (as admin) -> Issue ──
  if (uploaded.length >= 3) {
    const docC = uploaded[2];
    console.log(`  Advancing "${docC}" to Issued...`);

    try {
      // Go back to dashboard -- wait for table data to load after round-trip
      await dashboard.goto();
      await dashboard.expectLoaded();
      await waitForAngular(page);

      // Navigate to Doc C from Draft table
      const draftTable = dashboard.draftDataTable;
      const docCInDraft = await draftTable.containsText(docC).catch(() => false);
      if (!docCInDraft) {
        console.log(`  WARNING: "${docC}" not found in Draft table -- may have been moved already`);
      }

      await draftTable.clickRowByText(docC);
      await page.waitForLoadState('domcontentloaded');

      const detailPage = new DocumentDetailPage(page);
      await detailPage.expectLoaded();

      // Try submitOrIssue -- the robust method that handles both paths
      const submitResult = await detailPage.submitOrIssue();
      await waitForAngular(page);

      if (submitResult === 'issued') {
        // submitOrIssue issued it directly (no approval workflow)
        console.log(`  "${docC}" issued directly (no approval workflow) -- fallback from submitOrIssue`);
        statuses[docC] = 'Issued';
      } else {
        // Doc C is now in Approvals -- need to approve it
        console.log(`  "${docC}" submitted for approval -- now approving...`);

        if (HAS_SEPARATE_ADMIN) {
          // ── Admin user approves via separate browser context ──
          console.log(`  Using admin context (.auth/admin.json) to approve "${docC}"...`);
          const adminStoragePath = fs.existsSync('.auth/admin.json')
            ? '.auth/admin.json'
            : '.auth/user.json';
          const adminContext = await browser.newContext({ storageState: adminStoragePath });
          const adminPage = await adminContext.newPage();

          try {
            const adminDashboard = new DashboardPage(adminPage);
            await adminDashboard.goto();
            await adminDashboard.expectLoaded();
            await waitForAngular(adminPage);

            // Find Doc C in admin's approvals table
            const adminApprovalsTable = adminDashboard.approvalsDataTable;
            const docCInApprovals = await adminApprovalsTable.containsText(docC).catch(() => false);

            if (docCInApprovals) {
              await adminApprovalsTable.clickRowByText(docC);
              await adminPage.waitForLoadState('domcontentloaded');

              const adminDetailPage = new DocumentDetailPage(adminPage);
              await adminDetailPage.expectLoaded();

              const canApprove = await adminDetailPage.isActionAvailable('approve', 15_000);
              if (canApprove) {
                await adminDetailPage.clickApprove();
                await waitForAngular(adminPage);
                console.log(`  "${docC}" approved by admin`);

                // After approval in a 1-stage workflow, doc may auto-issue
                // or need explicit Issue action
                const canIssue = await adminDetailPage.isActionAvailable('issue', 5_000);
                if (canIssue) {
                  await adminDetailPage.clickIssue();
                  await waitForAngular(adminPage);
                  console.log(`  "${docC}" explicitly issued by admin`);
                } else {
                  console.log(`  "${docC}" auto-issued after approval (1-stage workflow)`);
                }
                statuses[docC] = 'Issued';
              } else {
                console.log(`  WARNING: "Approve" not available for admin on "${docC}" -- stays in Approvals`);
                statuses[docC] = 'Approvals';
              }
            } else {
              console.log(`  WARNING: "${docC}" not found in admin's Approvals table -- stays in Approvals`);
              statuses[docC] = 'Approvals';
            }
          } catch (adminErr) {
            console.log(`  WARNING: Admin approval failed for "${docC}": ${adminErr instanceof Error ? adminErr.message : String(adminErr)}`);
            statuses[docC] = 'Approvals';
          } finally {
            await adminPage.close().catch(() => {});
            await adminContext.close().catch(() => {});
          }
        } else {
          // ── Same user for standard and admin -- try approving as the same user ──
          console.log(`  No separate admin user -- trying to approve as standard user...`);

          await dashboard.goto();
          await dashboard.expectLoaded();

          const approvalsTable = dashboard.approvalsDataTable;
          const docCInApprovals = await approvalsTable.containsText(docC).catch(() => false);

          if (docCInApprovals) {
            try {
              await approvalsTable.clickRowByText(docC);
              await page.waitForLoadState('domcontentloaded');

              const approvalDetail = new DocumentDetailPage(page);
              await approvalDetail.expectLoaded();

              const canApprove = await approvalDetail.isActionAvailable('approve', 10_000);
              if (canApprove) {
                await approvalDetail.clickApprove();
                await waitForAngular(page);
                console.log(`  "${docC}" approved`);

                const canIssue = await approvalDetail.isActionAvailable('issue', 5_000);
                if (canIssue) {
                  await approvalDetail.clickIssue();
                  await waitForAngular(page);
                  console.log(`  "${docC}" explicitly issued`);
                } else {
                  console.log(`  "${docC}" auto-issued after approval (1-stage workflow)`);
                }
                statuses[docC] = 'Issued';
              } else {
                console.log(`  WARNING: "Approve" not available for "${docC}" -- stays in Approvals`);
                statuses[docC] = 'Approvals';
              }
            } catch {
              console.log(`  WARNING: Could not approve "${docC}" as same user -- stays in Approvals`);
              statuses[docC] = 'Approvals';
            }
          } else {
            console.log(`  WARNING: "${docC}" not found in Approvals table -- marking as Approvals`);
            statuses[docC] = 'Approvals';
          }
        }
      }
    } catch (err) {
      console.log(`  WARNING: Failed to advance "${docC}": ${err instanceof Error ? err.message : String(err)}`);
      // Doc C stays as Draft
    }
  }

  // ── Advance Doc E (index 4) -- Issue then Archive ──
  // Some tests need an archived document; without one they skip.
  if (uploaded.length >= 5) {
    const docE = uploaded[4];
    console.log(`  Advancing "${docE}" to Issued, then Archiving...`);
    try {
      await dashboard.goto();
      await dashboard.expectLoaded();
      await waitForAngular(page);
      await dashboard.draftDataTable.clickRowByText(docE);
      await page.waitForLoadState('domcontentloaded');

      const detailE = new DocumentDetailPage(page);
      await detailE.expectLoaded();

      // Issue the doc (use submitOrIssue which handles both workflow paths)
      const issueResult = await detailE.submitOrIssue();
      await waitForAngular(page);
      if (issueResult === 'submitted') {
        // 1-stage workflow: try to approve+issue inline as standard user
        const canApprove = await detailE.isActionAvailable('approve', 5_000);
        if (canApprove) {
          await detailE.clickApprove();
          await waitForAngular(page);
          const canIssue = await detailE.isActionAvailable('issue', 5_000);
          if (canIssue) {
            await detailE.clickIssue();
            await waitForAngular(page);
          }
        }
      }
      // At this point Doc E should be Issued. Now archive it.
      const canArchive = await detailE.isActionAvailable('archive', 10_000);
      if (canArchive) {
        await detailE.clickArchive();
        await waitForAngular(page);
        console.log(`  "${docE}" archived`);
        statuses[docE] = 'Archived';
      } else {
        console.log(`  WARNING: Archive action not available for "${docE}" -- staying Issued`);
        statuses[docE] = 'Issued';
      }
    } catch (err) {
      console.log(`  WARNING: Failed to archive "${docE}": ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // ── Advance Doc F (index 5) -- Issue then add comments ──
  // Comment-related tests need an issued doc with comments to operate on.
  if (uploaded.length >= 6) {
    const docF = uploaded[5];
    console.log(`  Advancing "${docF}" to Issued, then adding comments...`);
    try {
      await dashboard.goto();
      await dashboard.expectLoaded();
      await waitForAngular(page);
      await dashboard.draftDataTable.clickRowByText(docF);
      await page.waitForLoadState('domcontentloaded');

      const detailF = new DocumentDetailPage(page);
      await detailF.expectLoaded();

      const issueResult = await detailF.submitOrIssue();
      await waitForAngular(page);
      if (issueResult === 'submitted') {
        const canApprove = await detailF.isActionAvailable('approve', 5_000);
        if (canApprove) {
          await detailF.clickApprove();
          await waitForAngular(page);
          const canIssue = await detailF.isActionAvailable('issue', 5_000);
          if (canIssue) {
            await detailF.clickIssue();
            await waitForAngular(page);
          }
        }
      }
      // Try to add 2 comments — comment input may not be visible on every profile.
      try {
        await detailF.createComment(`Seed comment 1 - ${timestamp}`);
        await waitForAngular(page);
        await detailF.createComment(`Seed comment 2 - ${timestamp}`);
        await waitForAngular(page);
        console.log(`  "${docF}" has 2 seeded comments`);
      } catch (commentErr) {
        console.log(`  WARNING: Could not add comments to "${docF}": ${commentErr instanceof Error ? commentErr.message : String(commentErr)}`);
      }
      statuses[docF] = 'Issued';
    } catch (err) {
      console.log(`  WARNING: Failed to comment on "${docF}": ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // ── Final verification: confirm documents are in expected tables ──
  // Non-fatal: uploads already succeeded (we have their IDs in `uploaded`).
  // If the dashboard is temporarily unreachable (QA 403), skip verification
  // and write seed metadata based on the optimistic statuses.
  console.log('  Verifying final document positions...');
  const verifyLoaded = await loadDashboardWithRetry(dashboard, page);
  if (verifyLoaded) {
    await waitForAngular(page);

    for (const [title, expectedStatus] of Object.entries(statuses)) {
      // Archived docs are off-dashboard — trust the action succeeded.
      if (expectedStatus === 'Archived') {
        console.log(`  Verified: "${title}" archived (off-dashboard)`);
        continue;
      }
      let table;
      let tableName;
      if (expectedStatus === 'Draft') {
        table = dashboard.draftDataTable;
        tableName = 'Draft';
      } else if (expectedStatus === 'Approvals') {
        table = dashboard.approvalsDataTable;
        tableName = 'Approvals';
      } else if (expectedStatus === 'Issued') {
        table = dashboard.issuedDataTable;
        tableName = 'Issued';
      } else {
        continue;
      }
      const found = await table.containsText(title).catch(() => false);
      if (found) {
        console.log(`  Verified: "${title}" is in ${tableName} table`);
      } else {
        console.log(`  WARNING: "${title}" expected in ${tableName} but not found -- status may be inaccurate`);
        // Try to find it in any table and correct the status
        for (const [checkTable, checkName] of [
          [dashboard.draftDataTable, 'Draft'],
          [dashboard.approvalsDataTable, 'Approvals'],
          [dashboard.issuedDataTable, 'Issued'],
        ] as const) {
          const inTable = await checkTable.containsText(title).catch(() => false);
          if (inTable) {
            console.log(`  Corrected: "${title}" actually found in ${checkName} table`);
            statuses[title] = checkName;
            break;
          }
        }
      }
    }
  } else {
    console.log('  [seed] Skipping verification -- dashboard unreachable. Uploads already succeeded, proceeding with optimistic statuses.');
  }

  // ── Write seed metadata ──
  const seededData: Record<string, unknown> = { _timestamp: Date.now() };
  if (uploaded.length >= 1) {
    seededData['Seed-Draft'] = { title: uploaded[0], status: statuses[uploaded[0]] };
  }
  if (uploaded.length >= 2) {
    seededData['Seed-Approval'] = { title: uploaded[1], status: statuses[uploaded[1]] };
  }
  if (uploaded.length >= 3) {
    seededData['Seed-Issued'] = { title: uploaded[2], status: statuses[uploaded[2]] };
  }
  if (uploaded.length >= 4) {
    seededData['Seed-Draft-2'] = { title: uploaded[3], status: statuses[uploaded[3]] };
  }
  if (uploaded.length >= 5) {
    seededData['Seed-Archived'] = { title: uploaded[4], status: statuses[uploaded[4]] };
  }
  if (uploaded.length >= 6) {
    seededData['Seed-Commented'] = { title: uploaded[5], status: statuses[uploaded[5]] };
  }

  fs.mkdirSync(path.dirname(SEEDED_PATH), { recursive: true });
  fs.writeFileSync(SEEDED_PATH, JSON.stringify(seededData, null, 2));
  console.log(`  Seed metadata written to ${SEEDED_PATH}`);
  console.log(`  Final statuses: ${JSON.stringify(statuses, null, 2)}`);

  await page.close();
});
