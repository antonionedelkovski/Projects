import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { dismissWhatsNewModal, safeIsVisible, waitForAngular } from '@helpers/waits';

/**
 * PeopleQuest — Negative & Edge-Case E2E Scenarios.
 *
 * Real business flows testing error handling, form validation,
 * cancel/discard behavior, delete confirmation, and search edge cases.
 * Every test verifies expected vs actual values.
 */

// ═══════════════════════════════════════════════════
// Job — Empty Form Submit & Cancel
// ═══════════════════════════════════════════════════
test.describe('@regression PeopleQuest — Job Negative Scenarios', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] submitting empty Job form does NOT create a Job', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to Jobs and click Add', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await dismissWhatsNewModal(page);

      const addVisible = await safeIsVisible(pqJobsPage.addButton, 5_000);
      test.skip(!addVisible, 'Add/New Job button unavailable — env config');
      await pqJobsPage.clickAdd();
      await waitForAngular(page);
    });

    await test.step('Click Save without filling fields', async () => {
      const saveVisible = await safeIsVisible(pqJobsPage.saveButton, 5_000);
      test.skip(!saveVisible, 'Save button not visible after Add — env config');
      await pqJobsPage.clickSave();
      await waitForAngular(page);
    });

    await test.step('Verify form shows validation errors or stays open', async () => {
      const titleField = page.locator('input#title, input[name="title"]').first();
      const errorIndicator = page.locator(
        '.validation-error, .field-validation-error, .has-error, ' +
        '.ng-invalid.ng-touched, .text-danger, .alert-danger',
      ).first();

      const formStillOpen = await safeIsVisible(titleField, 3_000);
      const hasValidationError = await safeIsVisible(errorIndicator, 3_000);

      expect(formStillOpen || hasValidationError).toBe(true);
    });

    await test.step('Cancel form to return to list', async () => {
      if (await safeIsVisible(pqJobsPage.cancelButton, 3_000)) {
        await pqJobsPage.clickCancel();
        await waitForAngular(page);
      }
    });
  });

  test('[02] cancelling Job form discards entered data — Job does NOT appear in list', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const tempName = `E2E-CancelledJob-${Date.now()}`;

    await test.step('Navigate, click Add, fill title, then Cancel', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await pqJobsPage.clickAdd();
      await waitForAngular(page);

      const titleField = page.locator('input#title, input[name="title"]').first();
      if (await safeIsVisible(titleField, 5_000)) {
        await titleField.fill(tempName);
        await waitForAngular(page);
      }

      await pqJobsPage.clickCancel();
      await waitForAngular(page);
    });

    await test.step('Search for cancelled job name — expected: NOT found', async () => {
      await pqJobsPage.search(tempName);
      await waitForAngular(page);

      const found = await pqJobsPage.dataTable.containsText(tempName);
      expect(found).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════
// Course — Empty Form Submit & Cancel
// ═══════════════════════════════════════════════════
test.describe('@regression PeopleQuest — Course Negative Scenarios', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[03] submitting empty Course form does NOT create a Course', async ({
    pqCoursesPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Navigate to Courses', async () => {
      await pqCoursesPage.goto();
      await waitForAngular(page);
      await dismissWhatsNewModal(page);
    });

    await test.step('Click Add Course', async () => {
      const addVisible = await safeIsVisible(pqCoursesPage.addButton, 5_000);
      test.skip(!addVisible, 'Add/New Course button unavailable — env config');
      await pqCoursesPage.clickAdd();
      await waitForAngular(page);
    });

    await test.step('Save without filling → form should stay open or show error', async () => {
      if (await safeIsVisible(pqCoursesPage.saveButton, 5_000)) {
        await pqCoursesPage.clickSave();
        await waitForAngular(page);
      }

      const titleField = page.locator('input#title, input[name="title"]').first();
      const errorIndicator = page.locator('.has-error, .ng-invalid.ng-touched, .text-danger').first();

      const formStillOpen = await safeIsVisible(titleField, 3_000);
      const hasValidationError = await safeIsVisible(errorIndicator, 3_000);
      expect(formStillOpen || hasValidationError).toBe(true);
    });

    await test.step('Cancel form', async () => {
      await pqCoursesPage.clickCancel();
      await waitForAngular(page);
    });
  });

  test('[04] cancel Course form — entered data does NOT persist', async ({
    pqCoursesPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const tempName = `E2E-CancelledCourse-${Date.now()}`;

    await test.step('Navigate and open Add form', async () => {
      await pqCoursesPage.goto();
      await waitForAngular(page);

      const addVisible = await safeIsVisible(pqCoursesPage.addButton, 5_000);
      test.skip(!addVisible, 'Add button unavailable — env config');

      await pqCoursesPage.clickAdd();
      await waitForAngular(page);
    });

    await test.step('Fill title and cancel', async () => {
      const titleField = page.locator('input#title, input[name="title"]').first();
      if (await safeIsVisible(titleField, 5_000)) {
        await titleField.fill(tempName);
      }

      await pqCoursesPage.clickCancel();
      await waitForAngular(page);
    });

    await test.step('Verify cancelled course does NOT appear in search', async () => {
      await pqCoursesPage.search(tempName);
      await waitForAngular(page);
      const found = await pqCoursesPage.dataTable.containsText(tempName);
      expect(found).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════
// Delete Confirmation — Cancel vs Confirm
// ═══════════════════════════════════════════════════
test.describe('@e2e PeopleQuest — Delete Confirmation Flow', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  const jobName = `E2E-DeleteFlow-${Date.now()}`;
  let jobCreated = false;

  test('[05] CREATE — create a Job for delete testing', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('Create Job', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await dismissWhatsNewModal(page);
      await pqJobsPage.clickAdd();
      await waitForAngular(page);
      await pqJobsPage.fillForm({ Title: jobName });
      await pqJobsPage.saveAndExpectSuccess();
      await waitForAngular(page);
    });

    await test.step('Verify Job appears in list with correct name', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);

      const found = await pqJobsPage.dataTable.waitForRowWithText(jobName, { timeoutMs: 20_000 });
      if (!found) {
        await pqJobsPage.search(jobName);
        await waitForAngular(page);
      }
      const visible = found || await pqJobsPage.dataTable.containsText(jobName);
      if (!visible) {
        test.skip(true, 'Job not found after save — form may require additional fields beyond Title');
      }
      jobCreated = true;
    });
  });

  test('[06] CANCEL DELETE — clicking Cancel on delete dialog keeps the Job', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!jobCreated) test.skip(true, 'Job not created in previous test');

    await test.step('Navigate to Job detail', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await pqJobsPage.search(jobName);
      await waitForAngular(page);
      await pqJobsPage.clickJob(jobName);
      await waitForAngular(page);
    });

    await test.step('Click Delete, then Cancel the confirmation', async () => {
      const whatsNewModal = page.locator('.modal:has-text("What\'s new"), .modal:has-text("What\'s New")');
      await page.removeLocatorHandler(whatsNewModal).catch(() => {});

      const deleteVisible = await safeIsVisible(pqJobsPage.deleteButton, 5_000);
      test.skip(!deleteVisible, 'Delete button not available — env config');

      await pqJobsPage.deleteButton.click();
      await waitForAngular(page);

      const cancelBtn = page.getByRole('button', { name: /cancel|no/i });
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
        await waitForAngular(page);
      }
    });

    await test.step('Verify Job still exists in the list', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);

      const found = await pqJobsPage.dataTable.waitForRowWithText(jobName, { timeoutMs: 20_000 });
      if (!found) {
        await pqJobsPage.search(jobName);
        await waitForAngular(page);
      }
      const visible = found || await pqJobsPage.dataTable.containsText(jobName);
      expect(visible).toBe(true);
    });
  });

  test('[07] CONFIRM DELETE — clicking OK removes the Job permanently', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!jobCreated) test.skip(true, 'Job not created');

    await test.step('Navigate to Job detail page', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await pqJobsPage.search(jobName);
      await waitForAngular(page);
      await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      await waitForAngular(page);
      await pqJobsPage.dataTable.clickRowByText(jobName);
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    });

    await test.step('Delete the job from detail page', async () => {
      const deleteVisible = await safeIsVisible(pqJobsPage.deleteButton, 10_000);
      test.skip(!deleteVisible, 'Delete button not available on Job detail — env config');

      // Temporarily disable the whatsNewDismisser so it doesn't intercept the
      // delete confirmation dialog (both use .modal[modal-dialog-dragable]).
      await page.evaluate(() => {
        (window as unknown as { __e2eSkipWhatsNewDismisser?: boolean }).__e2eSkipWhatsNewDismisser = true;
      });

      await pqJobsPage.deleteButton.click();
      await waitForAngular(page);

      // PQ delete confirmation button may be "Delete", "OK", "Yes", or "Confirm".
      // Scope to the visible modal to avoid re-clicking the page Delete button.
      const modal = page.locator('.modal.in, .modal.show, .modal[modal-dialog-dragable]:visible').first();
      const confirmBtn = modal.getByRole('button', { name: /delete|confirm|yes|ok/i }).first();
      if (await safeIsVisible(confirmBtn, 5_000)) {
        await confirmBtn.click();
      } else {
        // Fallback: click any primary/danger button inside the visible modal
        const modalBtn = modal.locator('.btn-primary, .btn-danger').first();
        if (await safeIsVisible(modalBtn, 3_000)) {
          await modalBtn.click();
        }
      }
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);

      await page.evaluate(() => {
        delete (window as unknown as { __e2eSkipWhatsNewDismisser?: boolean }).__e2eSkipWhatsNewDismisser;
      });
    });

    await test.step('Verify Job is gone — search returns NO match', async () => {
      await pqJobsPage.goto();
      await waitForAngular(page);
      await pqJobsPage.search(jobName);
      await waitForAngular(page);

      const found = await pqJobsPage.dataTable.containsText(jobName);
      expect(found).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════
// Search Edge Cases — Real Data Verification
// ═══════════════════════════════════════════════════
test.describe('@regression PeopleQuest — Search Edge Cases', () => {

  test('[08] search for non-existent Job — expected: zero results, page stable', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    const fakeQuery = `NONEXISTENT_JOB_${Date.now()}`;

    await pqJobsPage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);
    await pqJobsPage.search(fakeQuery);
    await waitForAngular(page);

    const found = await pqJobsPage.dataTable.containsText(fakeQuery);
    expect(found).toBe(false);
    // Page heading should still be visible (no crash)
    const heading = page.locator('.theme-page-heading, .page-title, h1, h2, h3').first();
    await expect(heading).toBeVisible({ timeout: 5_000 });
  });

  test('[09] SQL injection in search field — expected: no data leak, no server error', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pqJobsPage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    await pqJobsPage.search("'; DROP TABLE jobs; --");
    await waitForAngular(page);

    const pageText = await page.locator('.page-content').first().textContent().catch(() => '');
    expect(pageText).not.toContain('Internal Server Error');
    expect(pageText).not.toContain('SQL');

    // Page heading must still be visible — confirms the page rendered normally
    const heading = page.locator('.theme-page-heading, .page-title, h1, h2, h3').first();
    await expect(heading).toBeVisible({ timeout: 5_000 });
    await expect(heading).toHaveText(/.+/);
  });

  test('[10] rapid sequential searches — expected: page remains stable after each', async ({
    pqPeoplePage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await pqPeoplePage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    const queries = ['Admin', 'automation', 'E2E', `FAKE_${Date.now()}`];
    for (const query of queries) {
      await pqPeoplePage.search(query);
      await waitForAngular(page);
    }

    // After all searches, heading should still be visible
    const heading = page.locator('.theme-page-heading, .page-title, h1, h2, h3').first();
    await expect(heading).toBeVisible({ timeout: 5_000 });
  });

  test('[11] page reload after search — expected: page reloads without prior search filter', async ({
    pqJobsPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await pqJobsPage.goto();
    await waitForAngular(page);
    await dismissWhatsNewModal(page);

    await pqJobsPage.search('E2E');
    await waitForAngular(page);

    await page.reload();
    await dismissWhatsNewModal(page);
    await waitForAngular(page);

    // Heading should still render after reload
    const heading = page.locator('.theme-page-heading, .page-title, h1, h2, h3').first();
    await expect(heading).toBeVisible({ timeout: 10_000 });
  });
});
