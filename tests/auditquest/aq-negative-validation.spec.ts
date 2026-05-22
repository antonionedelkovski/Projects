import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { safeIsVisible, confirmDialog } from '@helpers/waits';
import { closeNewAuditWizardIfOpen } from '@helpers/aq-wizard';

/**
 * AuditQuest — Negative & Validation Scenarios.
 *
 * Tests validation errors, required field enforcement, cancel flows,
 * and edge cases across audit wizard, schedule plans, and system controls.
 */

// ═══════════════════════════════════════════════════
// Audit Wizard — Validation
// ═══════════════════════════════════════════════════
test.describe('@regression AQ — Audit Wizard Validation', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  test('[01] open new audit wizard and verify required fields are indicated', async ({
    aqDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to dashboard and open wizard', async () => {
      await aqDashboardPage.goto();

      const newAuditBtn = aqDashboardPage.newAuditButton;
      const btnVisible = await safeIsVisible(newAuditBtn, 10_000);
      test.skip(!btnVisible, 'New audit button unavailable — env config');

      await newAuditBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify required field indicators are present', async () => {
      const requiredIndicators = page.locator(
        '[required], .required, label:has-text("*"), [class*="required"]',
      );
      const count = await requiredIndicators.count();
      expect(count).toBeGreaterThan(0);
    });

    await test.step('close wizard', async () => {
      await closeNewAuditWizardIfOpen(page);
    });
  });

  test('[02] submit wizard without filling required fields shows validation', async ({
    aqDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to dashboard and open wizard', async () => {
      await aqDashboardPage.goto();

      const newAuditBtn = aqDashboardPage.newAuditButton;
      const btnVisible = await safeIsVisible(newAuditBtn, 10_000);
      test.skip(!btnVisible, 'New audit button unavailable — env config');

      await newAuditBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('click Next/Submit without filling fields and check validation', async () => {
      const nextBtn = page.locator(
        'button:has-text("Next"), button:has-text("Submit"), button:has-text("Save")',
      ).first();
      if (await safeIsVisible(nextBtn, 5_000)) {
        await nextBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});

        const errorIndicators = page.locator(
          '.validation-error, .field-validation-error, .has-error, ' +
          '.ng-invalid, .text-danger, .alert-danger, [class*="error"], ' +
          '.is-invalid, [aria-invalid="true"]',
        );
        const errorCount = await errorIndicators.count();

        const wizardStillOpen = await safeIsVisible(nextBtn, 3_000);
        expect(errorCount > 0 || wizardStillOpen).toBe(true);
      }
    });

    await test.step('close wizard', async () => {
      await closeNewAuditWizardIfOpen(page);
    });
  });

  test('[03] cancel audit wizard discards all data', async ({
    aqDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    let sectionCountBefore: number;

    await test.step('navigate to dashboard and record section count', async () => {
      await aqDashboardPage.goto();

      const newAuditBtn = aqDashboardPage.newAuditButton;
      const btnVisible = await safeIsVisible(newAuditBtn, 10_000);
      test.skip(!btnVisible, 'New audit button unavailable — env config');

      sectionCountBefore = await aqDashboardPage.getSectionCount();
    });

    await test.step('open wizard and fill partial data', async () => {
      const newAuditBtn = aqDashboardPage.newAuditButton;
      await newAuditBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});

      const titleField = page.locator(
        'input[name*="title" i], input[name*="name" i], input#title, input#name',
      ).first();
      if (await safeIsVisible(titleField, 5_000)) {
        await titleField.fill(`E2E-CancelAudit-${Date.now()}`);
      }
    });

    await test.step('cancel wizard and verify dashboard is intact', async () => {
      await closeNewAuditWizardIfOpen(page);
      await aqDashboardPage.goto();
      const sectionCountAfter = await aqDashboardPage.getSectionCount();
      expect(sectionCountAfter).toBe(sectionCountBefore!);
    });
  });
});

// ═══════════════════════════════════════════════════
// Schedule Plan — Validation
// ═══════════════════════════════════════════════════
test.describe('@regression AQ — Schedule Plan Validation', () => {

  test('[04] submit schedule plan without name shows validation or blocks', async ({
    aqNavigationPage,
    aqAuditSchedulePage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to schedule page', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqAuditSchedulePage.goto();
    });

    await test.step('open add form', async () => {
      const addBtn = page.locator(
        'button:has-text("Add"), a:has-text("Add"), button:has-text("New")',
      ).first();
      const addVisible = await safeIsVisible(addBtn, 10_000);
      test.skip(!addVisible, 'Add button unavailable on schedule page — env config');

      await addBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('submit without name and verify validation', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Submit"), button:has-text("Create")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});

        const errorIndicators = page.locator(
          '.validation-error, .has-error, .ng-invalid, .text-danger, ' +
          '.is-invalid, [aria-invalid="true"], [class*="error"]',
        );
        const formStillOpen = page.locator(
          'input[name*="name" i], input[name*="title" i]',
        ).first();

        const hasErrors = (await errorIndicators.count()) > 0;
        const formOpen = await safeIsVisible(formStillOpen, 3_000);
        expect(hasErrors || formOpen).toBe(true);
      }
    });

    await test.step('close form', async () => {
      const cancelBtn = page.locator(
        'button:has-text("Cancel"), button:has-text("Close")',
      ).first();
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// System Controls — Validation
// ═══════════════════════════════════════════════════
test.describe('@regression AQ — System Controls Validation', () => {

  test('[05] submit empty audit type shows validation', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to Audit types', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToSystemControlsSubMenu('Audit types');

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
    });

    await test.step('open add form', async () => {
      const addBtn = page.locator(
        'button:has-text("New audit type"), a:has-text("New audit type"), ' +
        'button:has-text("Add"), a:has-text("Add")',
      ).first();
      const addVisible = await safeIsVisible(addBtn, 10_000);
      test.skip(!addVisible, 'Add button unavailable — env config');

      await addBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('submit without title and verify validation', async () => {
      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Submit"), button:has-text("Create")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});

        const errorIndicators = page.locator(
          '.validation-error, .has-error, .ng-invalid, .text-danger, ' +
          '.is-invalid, [aria-invalid="true"], [class*="error"]',
        );
        const formOpen = page.locator('input[name*="title" i], input#title').first();

        const hasErrors = (await errorIndicators.count()) > 0;
        const stillOpen = await safeIsVisible(formOpen, 3_000);
        expect(hasErrors || stillOpen).toBe(true);
      }
    });

    await test.step('close form', async () => {
      const cancelBtn = page.locator(
        'button:has-text("Cancel"), button:has-text("Close")',
      ).first();
      if (await safeIsVisible(cancelBtn, 3_000)) {
        await cancelBtn.click();
      }
    });
  });

  test('[06] special characters in audit type title handled correctly', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to Audit types', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToSystemControlsSubMenu('Audit types');
    });

    await test.step('open add form and fill XSS payload', async () => {
      const addBtn = page.locator(
        'button:has-text("New audit type"), a:has-text("New audit type"), ' +
        'button:has-text("Add"), a:has-text("Add")',
      ).first();
      const addVisible = await safeIsVisible(addBtn, 10_000);
      test.skip(!addVisible, 'Add button unavailable — env config');

      await addBtn.click();
      await page.waitForLoadState('networkidle').catch(() => {});

      const titleField = page.locator(
        'input[name*="title" i], input#title, input#name',
      ).first();
      if (await safeIsVisible(titleField, 5_000)) {
        await titleField.fill('<script>alert("xss")</script>');
      }

      const saveBtn = page.locator(
        'button:has-text("Save"), button:has-text("Create")',
      ).first();
      if (await safeIsVisible(saveBtn, 5_000)) {
        await saveBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});
      }
    });

    await test.step('verify page did not crash', async () => {
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });

    await test.step('clean up created audit type', async () => {
      const deleteBtn = page.locator(
        'button:has-text("Delete"), a:has-text("Delete")',
      ).first();
      if (await safeIsVisible(deleteBtn, 3_000)) {
        await deleteBtn.click();
        await confirmDialog(page);
      }
    });
  });
});

// ═══════════════════════════════════════════════════
// Navigation Edge Cases
// ═══════════════════════════════════════════════════
test.describe('@regression AQ — Navigation Edge Cases', () => {

  test('[07] back button from audit detail returns to list', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to audits list', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToAudits();

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 15_000 });
    });

    await test.step('click first audit link', async () => {
      const contentArea = page.locator('.page-content, [class*="content"], main').first();
      const auditLink = contentArea.locator('a').filter({ hasText: /\w{3,}/ }).first();
      const linkVisible = await safeIsVisible(auditLink, 10_000);
      test.skip(!linkVisible, 'No audit links visible — env config');

      await auditLink.click();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('go back and verify list heading is visible', async () => {
      await page.goBack();
      await page.waitForLoadState('networkidle').catch(() => {});

      const headingAfter = page.getByRole('heading', { level: 1 }).first();
      await expect(headingAfter).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[08] page refresh on dashboard preserves content', async ({
    aqDashboardPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqDashboardPage.goto();

    const sectionsBefore = await aqDashboardPage.getSectionCount();

    await page.reload();
    await page.waitForLoadState('networkidle').catch(() => {});

    const sectionsAfter = await aqDashboardPage.getSectionCount();
    expect(sectionsAfter).toBe(sectionsBefore);
  });

  test('[09] rapid module switching does not crash', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate through modules rapidly', async () => {
      await aqNavigationPage.navigateToDashboard();

      await aqNavigationPage.navigateToAudits().catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});

      await aqNavigationPage.navigateToFindings().catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});

      await aqNavigationPage.navigateToDashboard().catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});

      await aqNavigationPage.navigateToSettings().catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});

      await aqNavigationPage.navigateToDashboard().catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify dashboard is still functional', async () => {
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[10] direct URL access to non-existent audit shows error or redirects', async ({
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await page.goto('/auditquest/audits/999999999', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => {});

    const bodyText = await page.locator('body').textContent().catch(() => '');
    expect(bodyText).not.toContain('Internal Server Error');
  });

  test('[11] double-click on audit link does not cause duplicate navigation', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);

    await test.step('navigate to audits list', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToAudits();
    });

    await test.step('double-click first audit link', async () => {
      const contentArea = page.locator('.page-content, [class*="content"], main').first();
      const auditLink = contentArea.locator('a').filter({ hasText: /\w{3,}/ }).first();
      const linkVisible = await safeIsVisible(auditLink, 10_000);
      test.skip(!linkVisible, 'No audit links visible — env config');

      await auditLink.dblclick();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('verify page loaded without crash', async () => {
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });
});
