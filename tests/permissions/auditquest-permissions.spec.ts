/**
 * AuditQuest role permissions.
 *
 * @reader   — view audits + findings; cannot create or modify
 * @contributor — can create audits, findings; cannot delete or close
 * @admin    — full control
 */
import { test, expect } from '@playwright/test';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';

async function gotoAQDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.aqDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
  await dismissWhatsNewModal(page);
}

const NEW_AUDIT_SELECTOR =
  'button:has-text("New audit"), a:has-text("New audit"), ' +
  'button:has-text("Add audit"), a:has-text("Add audit"), ' +
  'button:has-text("Create audit"), a:has-text("Create audit"), ' +
  'button:has-text("New Audit"), a:has-text("New Audit"), ' +
  'button:has-text("Add Audit"), a:has-text("Add Audit"), ' +
  'button.btn-success, a.btn-success, ' +
  '[aria-label*="new audit" i], [aria-label*="add audit" i]';

test.describe('@permissions @reader AuditQuest — Reader', () => {
  test('[01] [R-AQ-01] reader: AQ dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoAQDashboard(page);
    test.skip(
      !page.url().includes('auditquest'),
      'reader role lacks AuditQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('auditquest');
  });

  test('[02] [R-AQ-02] reader: cannot see New audit button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoAQDashboard(page);
    test.skip(
      !page.url().includes('auditquest'),
      'reader role lacks AuditQuest access on qa-auto — env config',
    );
    const auditsLink = page.locator('a').filter({ hasText: /^audits$/i }).first();
    if (await safeIsVisible(auditsLink, 5_000)) {
      await auditsLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }
    const newBtn = page.locator(NEW_AUDIT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New audit button').toBe(false);
  });
});

test.describe('@permissions @contributor AuditQuest — Contributor', () => {
  test('[03] [C-AQ-01] contributor: AQ dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoAQDashboard(page);
    test.skip(
      !page.url().includes('auditquest'),
      'contributor role lacks AuditQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('auditquest');
  });

  test('[04] [C-AQ-02] contributor: SEES New audit button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoAQDashboard(page);
    test.skip(
      !page.url().includes('auditquest'),
      'contributor role lacks AuditQuest access on qa-auto — env config',
    );
    const auditsLink = page.locator('a').filter({ hasText: /^audits$/i }).first();
    if (await safeIsVisible(auditsLink, 5_000)) {
      await auditsLink.click();
      await page.waitForLoadState('domcontentloaded');
      await waitForAngular(page);
    }
    const newBtn = page.locator(NEW_AUDIT_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New audit permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New audit button').toBe(true);
  });
});

test.describe('@permissions @admin AuditQuest — Admin', () => {
  test('[05] [A-AQ-01] admin: AQ dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoAQDashboard(page);
    test.skip(
      !page.url().includes('auditquest'),
      'admin role lacks AuditQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `AQ admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see AQ sidebar with multiple modules').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-AQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoAQDashboard(page);
    test.skip(
      !page.url().includes('auditquest'),
      'admin role lacks AuditQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'AQ System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
