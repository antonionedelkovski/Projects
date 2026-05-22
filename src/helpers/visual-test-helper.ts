import { type Page, type Locator } from '@playwright/test';
import { waitForAngular, dismissWhatsNewModal } from '@helpers/waits';

/**
 * Visual regression test helper.
 *
 * Provides page stabilization (freeze animations, hide dynamic content)
 * and dynamic-content masks for Playwright's `toHaveScreenshot()`.
 */
export class VisualTestHelper {
  constructor(private readonly page: Page) {}

  /**
   * Stabilize the page for deterministic screenshots:
   * - Wait for AngularJS digest + network idle
   * - Dismiss any "What's new" modal
   * - Inject CSS to freeze animations, transitions, cursors, scrollbars
   * - Wait 500ms for final paint settle
   */
  async stabilizePage(): Promise<void> {
    await waitForAngular(this.page);
    await this.page.waitForLoadState('networkidle').catch(() => {});
    await dismissWhatsNewModal(this.page);

    // Inject CSS to freeze all rendering artifacts
    await this.page.addStyleTag({
      content: `
        *, *::before, *::after {
          animation-duration: 0s !important;
          animation-delay: 0s !important;
          transition-duration: 0s !important;
          transition-delay: 0s !important;
          caret-color: transparent !important;
        }
        /* Hide scrollbars */
        ::-webkit-scrollbar { display: none !important; }
        * { scrollbar-width: none !important; }
        /* Hide loading spinners */
        .loading, .spinner, [class*="loading"], [class*="spinner"],
        .fa-spinner, .fa-spin { visibility: hidden !important; }
        /* Hide toast notifications */
        .cg-notify-message, [class*="toast"], .toast-container {
          display: none !important;
        }
      `,
    });

    // Let the browser settle after CSS injection (AngularJS digest may re-run).
    await waitForAngular(this.page);
  }

  /**
   * Return locators for dynamic content that should be masked in full-page screenshots.
   * Covers timestamps, user names, badges, and module-specific table columns.
   */
  getDynamicContentMasks(
    module: 'dq' | 'pq' | 'ss' | 'aq' | 'generic',
  ): Locator[] {
    const page = this.page;
    const masks: Locator[] = [
      // Global dynamic elements
      page.locator('.cg-notify-message'),
      page.locator('[class*="toast"]'),
      page.locator('.badge, .label-info, .label-warning, .label-success, .label-danger'),
      page.locator('span.username, .dropdown-user .username'),
    ];

    switch (module) {
      case 'dq':
      case 'pq':
        // AngularJS ng-table: mask date/time and "modified by" columns
        masks.push(
          page.locator('table.ng-table td:nth-child(3)'), // typically date column
          page.locator('table.ng-table td:nth-child(4)'), // typically modified-by column
          page.locator('table.ng-table td:nth-child(5)'), // overflow date columns
        );
        break;
      case 'ss':
        // SS tables: mask modified-by and date columns
        masks.push(
          page.locator('table.ng-table td:nth-child(2)'), // date/modified columns
          page.locator('table.ng-table td:nth-child(3)'),
        );
        break;
      case 'aq':
        // AQ uses standard <table> (not ng-table) and div-based data grids
        masks.push(
          page.locator('table td:nth-child(3)'),
          page.locator('table td:nth-child(4)'),
          page.locator('[role="grid"] [role="cell"]:nth-child(3)'),
          page.locator('[role="grid"] [role="cell"]:nth-child(4)'),
        );
        break;
      case 'generic':
        // Smaller modules (CIP/EHS/MOC/PM/Gage/Inspection/Knowledge/Project/
        // Record/Supplier/Survey/PPAP/PPR): mask common date / modified-by /
        // ID columns across ng-table and standard <table> renderings.
        masks.push(
          page.locator('table.ng-table td:nth-child(2)'),
          page.locator('table.ng-table td:nth-child(3)'),
          page.locator('table.ng-table td:nth-child(4)'),
          page.locator('table td:nth-child(2)'),
          page.locator('table td:nth-child(3)'),
          page.locator('table td:nth-child(4)'),
        );
        break;
    }

    return masks;
  }

  /**
   * Lightweight masks for component-level screenshots (sidebar, tabs, header).
   * Only masks globally dynamic elements — no table columns.
   */
  getStructuralMasks(): Locator[] {
    return [
      this.page.locator('.cg-notify-message'),
      this.page.locator('[class*="toast"]'),
      this.page.locator('.badge, .label-info, .label-warning, .label-success, .label-danger'),
      this.page.locator('span.username, .dropdown-user .username'),
    ];
  }
}
