/**
 * DocuQuest notification-panel discovery probe.
 * Clicks the header bell and dumps the resulting DOM so we can find the
 * real panel/item selectors (dq-notifications [02] env-skips because none of
 * the current SEL.notificationPanel candidates match qa-auto's markup).
 *
 * Run: RUN_PROBES=1 npx playwright test tests/setup/notification-panel-discovery.probe.ts --project=probe-notification-panel
 */
import { test } from '@playwright/test';
import { ENV } from '@config/env';
import { SEL } from '@helpers/selectors';

test.use({ storageState: '.auth/user.json', viewport: { width: 1440, height: 900 } });

test('dump notification-icon DOM before + after bell click', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(`${ENV.baseUrl}${ENV.dashboardPath}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => {});

  const bell = page.locator(SEL.notificationBell).first();
  await bell.waitFor({ state: 'visible', timeout: 10_000 });

  const dumpIcon = async (label: string) => {
    const html = await page.locator(SEL.notificationBell).first().evaluate((el) => el.outerHTML).catch(() => '(not found)');
    console.log(`\n═══ notification-icon ${label} ═══`);
    console.log(html.slice(0, 4000));
  };

  await dumpIcon('BEFORE click');

  // Snapshot all visible dropdown-ish containers before click
  const openMenus = async () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('ul.dropdown-menu, [uib-dropdown-menu], .dropdown.open, [class*="notif" i]'))
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => ({ cls: el.className, tag: el.tagName, text: (el as HTMLElement).innerText?.slice(0, 80) ?? '' })),
    );

  console.log('\nVISIBLE dropdown/notif containers BEFORE:', JSON.stringify(await openMenus(), null, 2));

  await bell.click();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.locator('body').waitFor({ state: 'visible' });

  await dumpIcon('AFTER click');
  console.log('\nVISIBLE dropdown/notif containers AFTER:', JSON.stringify(await openMenus(), null, 2));

  // Whole-document scan for anything that looks like a notification surface
  const candidates = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[class*="notif" i], [id*="notif" i], [ng-repeat*="notif" i]'))
      .map((el) => ({ tag: el.tagName, cls: el.className, id: el.id, visible: (el as HTMLElement).offsetParent !== null })),
  );
  console.log('\nALL notif-ish elements in DOM:', JSON.stringify(candidates, null, 2));

  await page.screenshot({ path: 'runs/notif-panel-after-click.png', fullPage: false }).catch(() => {});
});
