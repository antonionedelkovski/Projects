import { type Page, type Response } from '@playwright/test';

interface ApiCall {
  method: string;
  url: string;
  status: number;
  timestamp: number;
}

/**
 * ApiMonitor — captures XHR/fetch traffic during test execution.
 *
 * Ported from the secondary project's api-helpers.ts.
 */
export class ApiMonitor {
  private readonly page: Page;
  private calls: ApiCall[] = [];
  private listener: ((response: Response) => void) | null = null;

  constructor(page: Page) {
    this.page = page;
  }

  /** Start capturing API responses. */
  startMonitoring(): void {
    this.listener = (response) => {
      const url = response.url();
      const resourceType = response.request().resourceType();
      if (
        url.includes('api') ||
        url.includes('/odata') ||
        url.includes('/graphql') ||
        url.includes('/DocuQuest/api') ||
        resourceType === 'xhr' ||
        resourceType === 'fetch'
      ) {
        this.calls.push({
          method: response.request().method(),
          url,
          status: response.status(),
          timestamp: Date.now(),
        });
      }
    };
    this.page.on('response', this.listener);
  }

  /** Stop capturing API responses. */
  stopMonitoring(): void {
    if (this.listener) {
      this.page.removeListener('response', this.listener);
      this.listener = null;
    }
  }

  /** Get all captured calls matching a URL regex. */
  getCallsMatching(pattern: RegExp): ApiCall[] {
    return this.calls.filter((c) => pattern.test(c.url));
  }

  /** Get all captured calls since a given timestamp. */
  getCallsSince(timestamp: number): ApiCall[] {
    return this.calls.filter((c) => c.timestamp >= timestamp);
  }

  /** Check if there's at least one successful (2xx) call matching the pattern. */
  hasSuccessfulCall(pattern: RegExp): boolean {
    return this.calls.some(
      (c) => pattern.test(c.url) && c.status >= 200 && c.status < 300,
    );
  }

  /** Log all captured calls to console with an optional label. */
  logAll(label?: string): void {
    const header = label || 'API CALLS';
    console.log(`\n=== ${header} (${this.calls.length} total) ===`);
    this.calls.forEach((call) => {
      console.log(`  ${call.method} ${call.status} ${call.url.substring(0, 140)}`);
    });

    const failed = this.calls.filter((c) => c.status >= 400);
    if (failed.length > 0) {
      console.log(`\n  Failed calls (${failed.length}):`);
      failed.forEach((c) => {
        console.log(`    ${c.method} ${c.status} ${c.url}`);
      });
    }
  }

  /** Clear all captured calls. */
  clear(): void {
    this.calls = [];
  }
}
