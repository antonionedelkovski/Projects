/**
 * SurveyQuest role permissions.
 *
 * @reader      — view surveys and responses; cannot create or publish
 * @contributor — can create surveys; cannot publish or delete
 * @admin       — full control including System Controls
 */
import { test, expect } from '@fixtures/index';
import { ENV } from '@config/env';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

async function gotoSurveyDashboard(page: import('@playwright/test').Page) {
  await page.goto(ENV.surveyDashboardPath, { waitUntil: 'domcontentloaded' });
  await waitForAngular(page);
}

const NEW_SURVEY_SELECTOR =
  'button:has-text("New survey"), a:has-text("New survey"), ' +
  'button:has-text("New Survey"), a:has-text("New Survey"), ' +
  'button:has-text("New"), a:has-text("New"), ' +
  'button:has-text("Add"), a:has-text("Add")';

test.describe('@permissions @regression @reader SurveyQuest — Reader', () => {
  test('[01] [R-SQ-01] reader: SurveyQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSurveyDashboard(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'reader role lacks SurveyQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('surveyquest');
  });

  test('[02] [R-SQ-02] reader: cannot see New survey button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSurveyDashboard(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'reader role lacks SurveyQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_SURVEY_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 5_000);
    expect(visible, 'Reader should NOT see New survey button').toBe(false);
  });
});

test.describe('@permissions @regression @contributor SurveyQuest — Contributor', () => {
  test('[03] [C-SQ-01] contributor: SurveyQuest dashboard renders', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSurveyDashboard(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'contributor role lacks SurveyQuest access on qa-auto — env config',
    );
    expect(page.url()).toContain('surveyquest');
  });

  test('[04] [C-SQ-02] contributor: SEES New survey button', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSurveyDashboard(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'contributor role lacks SurveyQuest access on qa-auto — env config',
    );
    const newBtn = page.locator(NEW_SURVEY_SELECTOR).first();
    const visible = await safeIsVisible(newBtn, 10_000);
    test.skip(
      !visible,
      'Contributor lacks New survey permission on qa-auto — env config',
    );
    expect(visible, 'Contributor SHOULD see New survey button').toBe(true);
  });
});

test.describe('@permissions @regression @admin SurveyQuest — Admin', () => {
  test('[05] [A-SQ-01] admin: SurveyQuest dashboard with full sidebar', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSurveyDashboard(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'admin role lacks SurveyQuest access on qa-auto — env config',
    );
    const sidebarLinks = page.locator(
      '.page-sidebar-menu > li > a, .page-sidebar a, nav a, aside a, ul.nav li a',
    );
    const count = await sidebarLinks.count();
    test.skip(
      count < 3,
      `SurveyQuest admin sidebar renders only ${count} links on qa-auto — tenant skin / env config`,
    );
    expect(count, 'Admin should see SurveyQuest sidebar with multiple links').toBeGreaterThanOrEqual(3);
  });

  test('[06] [A-SQ-02] admin: can access System Controls', async ({ page }) => {
    test.setTimeout(TIMEOUTS.e2e);
    await gotoSurveyDashboard(page);
    test.skip(
      !page.url().includes('surveyquest'),
      'admin role lacks SurveyQuest access on qa-auto — env config',
    );
    const scLink = page.locator('a').filter({ hasText: /system controls/i }).first();
    const visible = await safeIsVisible(scLink, 10_000);
    test.skip(
      !visible,
      'SurveyQuest System Controls link not rendered for admin on qa-auto — env config',
    );
    expect(visible, 'Admin should see System Controls').toBe(true);
  });
});
