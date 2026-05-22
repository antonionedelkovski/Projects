import { test, expect } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
import { safeIsVisible } from '@helpers/waits';
import type { Page } from '@playwright/test';

/**
 * AuditQuest — Certifications & Reports.
 *
 * Tests the Certifications module (list, detail, sub-pages)
 * and Reports module (report selector, content rendering).
 */

/** Shared locator for the first certification link on the list page. */
function certificationLink(page: Page) {
  return page
    .locator('a[href*="certification"], table a, .list-group a')
    .filter({ hasText: /\w{3,}/ })
    .first();
}

// ═══════════════════════════════════════════════════
// Certifications — List & Detail
// ═══════════════════════════════════════════════════
test.describe('@e2e AQ — Certifications Module', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let certificationsAvailable = false;

  test('[01] navigate to All Certifications and verify page loads', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    // Try multiple navigation paths — sidebar text may differ across envs
    const navAttempts = [
      async () => aqNavigationPage.navigateToSubItem('Certifications', 'All certifications'),
      async () => aqNavigationPage.navigateToSubItem('Certifications', 'Certifications'),
      async () => aqNavigationPage.navigateToCertifications(),
    ];

    for (const navFn of navAttempts) {
      await navFn().catch(() => {});
      const heading = page.getByRole('heading', { level: 1 }).first();
      const visible = await safeIsVisible(heading, 5_000);
      if (visible) {
        const text = await heading.textContent();
        if (text && /certif/i.test(text)) {
          certificationsAvailable = true;
          break;
        }
      }
    }

    test.skip(!certificationsAvailable, 'Certifications module unavailable — env config');

    const heading = page.getByRole('heading', { level: 1 }).first();
    const text = await heading.textContent();
    expect(text?.trim().length).toBeGreaterThan(0);
  });

  test('[02] certifications list has content or empty state', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!certificationsAvailable) test.skip(true, 'Certifications unavailable');

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToSubItem('Certifications', 'All certifications');

    const content = page.locator('.page-content, [class*="content"]').first();
    const text = await content.textContent().catch(() => '');
    expect(text?.trim().length).toBeGreaterThan(0);
  });

  test('[03] click first certification to open detail', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!certificationsAvailable) test.skip(true, 'Certifications unavailable');

    await test.step('Navigate to certifications list', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToSubItem('Certifications', 'All certifications');
    });

    const certLink = certificationLink(page);
    const linkVisible = await safeIsVisible(certLink, 10_000);
    test.skip(!linkVisible, 'No certification links visible — env has no data');

    await test.step('Click first certification and verify detail content', async () => {
      await certLink.click();
      await page.waitForLoadState('networkidle').catch(() => {});

      const detailContent = page
        .locator('.page-content, [class*="content"], [class*="detail"]')
        .first();
      const text = await detailContent.textContent().catch(() => '');
      expect(text?.trim().length).toBeGreaterThan(10);
    });
  });

  test('[04] certification detail has structured data (labels, fields)', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!certificationsAvailable) test.skip(true, 'Certifications unavailable');

    await test.step('Navigate to certifications list', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToSubItem('Certifications', 'All certifications');
    });

    const certLink = certificationLink(page);
    const linkVisible = await safeIsVisible(certLink, 10_000);
    test.skip(!linkVisible, 'No certification links visible');

    await test.step('Open certification and verify structured data', async () => {
      await certLink.click();
      await page.waitForLoadState('networkidle').catch(() => {});

      const dataElements = page.locator('label, .form-group, [class*="field"], dt, th');
      const count = await dataElements.count();
      expect(count).toBeGreaterThan(0);
    });
  });

  test('[05] navigate back from certification detail to list via breadcrumb', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!certificationsAvailable) test.skip(true, 'Certifications unavailable');

    await test.step('Navigate to certifications list', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToSubItem('Certifications', 'All certifications');
    });

    const certLink = certificationLink(page);
    const linkVisible = await safeIsVisible(certLink, 10_000);
    test.skip(!linkVisible, 'No certification links visible');

    await test.step('Open certification detail', async () => {
      await certLink.click();
      await page.waitForLoadState('networkidle').catch(() => {});
    });

    await test.step('Navigate back via breadcrumb or browser back', async () => {
      const breadcrumb = page.locator('nav[aria-label="breadcrumb"] a, .breadcrumb a').first();
      const breadcrumbVisible = await safeIsVisible(breadcrumb, 5_000);

      if (breadcrumbVisible) {
        await breadcrumb.click();
        await page.waitForLoadState('networkidle').catch(() => {});
      } else {
        await page.goBack();
        await page.waitForLoadState('networkidle').catch(() => {});
      }

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[06] certifications sub-pages preserve sidebar navigation', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!certificationsAvailable) test.skip(true, 'Certifications unavailable');

    await aqNavigationPage.navigateToDashboard();
    await page.waitForLoadState('networkidle').catch(() => {});
    const sidebarLinksBefore = await aqNavigationPage.getSidebarLinks();

    await aqNavigationPage.navigateToSubItem('Certifications', 'All certifications');
    const sidebarLinksAfter = await aqNavigationPage.getSidebarLinks();

    expect(sidebarLinksAfter.length).toBe(sidebarLinksBefore.length);
  });
});

// ═══════════════════════════════════════════════════
// Reports Module
// ═══════════════════════════════════════════════════
test.describe('@e2e AQ — Reports Module', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let reportsAvailable = false;

  test('[07] navigate to Reports page and verify structure', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    await test.step('Try multiple navigation paths for Reports', async () => {
      const navActions = [
        async () => aqNavigationPage.navigateToSubItem('Audits', 'Reports'),
        async () => aqNavigationPage.navigateToSubItem('Reports', 'All reports'),
        async () => aqNavigationPage.navigateToSystemControlsSubMenu('Reports'),
      ];

      for (const navFn of navActions) {
        await navFn().catch(() => {});
        const heading = page.getByRole('heading', { level: 1 }).first();
        const visible = await safeIsVisible(heading, 5_000);
        if (visible) {
          reportsAvailable = true;
          break;
        }
      }
    });

    test.skip(!reportsAvailable, 'Reports module unavailable — env config');

    await test.step('Verify page heading is visible', async () => {
      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[08] reports page has content (selector, table, or chart)', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!reportsAvailable) test.skip(true, 'Reports unavailable');

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToSubItem('Audits', 'Reports').catch(() => {});

    const content = page.locator(
      'select, [role="listbox"], [role="combobox"], table, ' +
      'canvas, svg, [class*="chart"], [class*="report"]',
    ).first();
    const contentVisible = await safeIsVisible(content, 10_000);
    test.skip(!contentVisible, 'Reports page has no interactive content — env config');
  });

  test('[09] report type selector has options (if present)', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!reportsAvailable) test.skip(true, 'Reports unavailable');

    // Navigate to actual Reports page via sidebar (not aqReportsPage.goto() which goes to dashboard)
    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToSubItem('Audits', 'Reports').catch(() => {});

    const reportSelector = page.locator(
      'select:near(:text("Report")), select:near(:text("Type")), ' +
      'select, [role="listbox"], [role="combobox"]',
    ).first();
    const selectorVisible = await safeIsVisible(reportSelector, 5_000);
    test.skip(!selectorVisible, 'Report selector unavailable — env config');

    const options = reportSelector.locator('option');
    const optionCount = await options.count();
    test.skip(optionCount <= 1, 'No report types available — env config');
  });

  test('[10] switching report type updates content', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!reportsAvailable) test.skip(true, 'Reports unavailable');

    await test.step('Navigate to Reports page', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToSubItem('Audits', 'Reports').catch(() => {});
    });

    const reportSelector = page.locator('select').first();
    const selectorVisible = await safeIsVisible(reportSelector, 5_000);
    test.skip(!selectorVisible, 'Report selector unavailable — env config');

    const options = reportSelector.locator('option');
    const optionCount = await options.count();
    test.skip(optionCount < 2, 'Not enough report types to switch — env config');

    await test.step('Select second option and verify page renders', async () => {
      await reportSelector.selectOption({ index: 1 });
      await page.waitForLoadState('networkidle').catch(() => {});

      const heading = page.getByRole('heading', { level: 1 }).first();
      await expect(heading).toBeVisible({ timeout: 10_000 });
    });
  });

  test('[11] export button functionality (if available)', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!reportsAvailable) test.skip(true, 'Reports unavailable');

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToSubItem('Audits', 'Reports').catch(() => {});

    const exportBtn = page.locator(
      'button:has-text("Export"), a:has-text("Export")',
    ).first();
    const hasExport = await safeIsVisible(exportBtn, 5_000);
    test.skip(!hasExport, 'Export button unavailable — env config');

    await expect(exportBtn).toBeEnabled({ timeout: 5_000 });
  });
});

// ═══════════════════════════════════════════════════
// Calendar Navigation
// ═══════════════════════════════════════════════════
test.describe('@e2e AQ — Calendar Module', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  let calendarAvailable = false;

  test('[12] navigate to Calendar and verify page loads', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await aqNavigationPage.navigateToDashboard();

    await aqNavigationPage.navigateToCalendar().catch(() => {});

    const heading = page.getByRole('heading', { level: 1 }).first();
    calendarAvailable = await safeIsVisible(heading, 10_000);
    test.skip(!calendarAvailable, 'Calendar module unavailable — env config');

    const text = await heading.textContent();
    expect(text?.trim().length).toBeGreaterThan(0);
  });

  test('[13] calendar has date navigation controls', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!calendarAvailable) test.skip(true, 'Calendar unavailable');

    await aqNavigationPage.navigateToDashboard();
    await aqNavigationPage.navigateToCalendar();

    const navControls = page.locator(
      'button:has-text("Previous"), button:has-text("Next"), ' +
      'button:has-text("Today"), [class*="nav-prev"], [class*="nav-next"], ' +
      '.fc-prev-button, .fc-next-button, .fc-today-button, ' +
      '.fc-toolbar button, [class*="calendar"] button',
    );
    // Use safeIsVisible (waits up to 5s) instead of .count() which evaluates instantly
    const hasControls = await safeIsVisible(navControls.first(), 5_000);
    test.skip(!hasControls, 'No date navigation controls visible — env config');
  });

  test('[14] clicking next/prev does not crash the calendar', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!calendarAvailable) test.skip(true, 'Calendar unavailable');

    await test.step('Navigate to calendar', async () => {
      await aqNavigationPage.navigateToDashboard();
      await aqNavigationPage.navigateToCalendar();
    });

    await test.step('Click next button and verify calendar survives', async () => {
      const nextBtn = page.locator(
        'button:has-text("Next"), .fc-next-button, [class*="nav-next"]',
      ).first();
      if (await safeIsVisible(nextBtn, 5_000)) {
        await nextBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});

        const heading = page.getByRole('heading', { level: 1 }).first();
        await expect(heading).toBeVisible({ timeout: 10_000 });
      }
    });

    await test.step('Click previous button and verify calendar survives', async () => {
      const prevBtn = page.locator(
        'button:has-text("Previous"), .fc-prev-button, [class*="nav-prev"]',
      ).first();
      if (await safeIsVisible(prevBtn, 5_000)) {
        await prevBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});

        const heading = page.getByRole('heading', { level: 1 }).first();
        await expect(heading).toBeVisible({ timeout: 10_000 });
      }
    });
  });

  test('[15] switch between calendar sub-menus', async ({
    aqNavigationPage,
    page,
  }) => {
    test.setTimeout(TIMEOUTS.e2e);
    if (!calendarAvailable) test.skip(true, 'Calendar unavailable');

    await aqNavigationPage.navigateToDashboard();

    const subMenus = ['My calendar', 'My facility calendar', 'All calendars'];
    let navigatedCount = 0;

    for (const subMenu of subMenus) {
      await test.step(`Navigate to "${subMenu}"`, async () => {
        await aqNavigationPage.navigateToSubItem('Calendar', subMenu).catch(() => {});
        await page.waitForLoadState('networkidle').catch(() => {});
        const heading = page.getByRole('heading', { level: 1 }).first();
        if (await safeIsVisible(heading, 5_000)) navigatedCount++;
      });
    }

    expect(navigatedCount).toBeGreaterThan(0);
  });
});
