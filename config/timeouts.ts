/**
 * Named timeout constants — replaces magic numbers scattered across test files.
 *
 * Usage:
 *   import { TIMEOUTS } from '../../config/timeouts';
 *   test.setTimeout(TIMEOUTS.upload);
 */
export const TIMEOUTS = {
  /** Default test timeout (Playwright config level). */
  default: 60_000,

  /** Tests involving file upload + form filling + server processing. */
  upload: 600_000,

  /** Full document lifecycle tests (create → submit → approve → issue → archive). */
  lifecycle: 600_000,

  /** Multi-step workflow tests (approval chains, revision cycles). */
  workflow: 120_000,

  /** End-to-end smoke/sanity that traverse several pages. */
  e2e: 120_000,

  /** Tests with moderate multi-step interactions. */
  extended: 45_000,

  /** Expect-level timeout for slow-rendering elements. */
  expect: 10_000,

  /** Action-level timeout (clicks, fills). */
  action: 15_000,

  /** Navigation timeout (page.goto, waitForURL). */
  navigation: 60_000,

  /** Whole-run limit on CI, in minutes. Keep below the 240-minute Azure shard limit. */
  ciRunMinutes: 210,
} as const;
