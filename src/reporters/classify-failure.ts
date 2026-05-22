/**
 * Failure category taxonomy — shared by reporters and scripts so triage
 * dashboards / reliability reports use the same labels as the per-run log.
 *
 *   env-network    qa-auto navigation/HTTP transient (ERR_*, 60s goto, frame detached)
 *   env-data       upload succeeded but row not visible / "should exist after seed"
 *                  / predicate timeout on dashboard refresh
 *   timeout-action Playwright auto-wait timeout (toBeVisible, locator.click)
 *   assertion      expect(...).toBe / toEqual / toMatch failed
 *   other          fallback
 */
export type FailureCategory =
  | 'env-network'
  | 'env-data'
  | 'timeout-action'
  | 'assertion'
  | 'other';

/**
 * Classify a failure's error message + stack into one of the FailureCategory
 * buckets. Order matters — more specific patterns first.
 *
 * Patterns derived from actual failures observed during the 2026-05 hard-wait
 * cleanup engagement (see commit history: refactor(waits) slices).
 */
export function classifyFailure(errorBlob: string): FailureCategory {
  // env-network: qa-auto transient navigation/HTTP errors
  if (
    /ERR_(CONNECTION_RESET|HTTP_RESPONSE_CODE_FAILURE|ABORTED|TIMED_OUT|NETWORK_CHANGED|EMPTY_RESPONSE)/i.test(
      errorBlob,
    )
  ) {
    return 'env-network';
  }
  if (/page\.(original)?[Gg]oto: Timeout \d+ms exceeded/.test(errorBlob)) {
    return 'env-network';
  }
  if (/frame was detached|net::ERR/i.test(errorBlob)) {
    return 'env-network';
  }

  // env-data: test data missing / not indexed (qa-auto data state issues).
  // These patterns MUST come before the assertion bucket — many of them are
  // surfaced via expect(found, 'message').toBe(true) which produces
  // "Expected: true / Received: false" and would otherwise be misclassified.
  if (/should exist after ensureProblem|should exist after seed/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/should be in Draft Documents|should appear in Draft Documents/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/No row found containing/i.test(errorBlob)) {
    return 'env-data';
  }
  // DataTableComponent.expectRowWithText() / "Draft table should contain" patterns
  if (/Expected table to contain row with/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Draft.*table should contain|Draft Documents table should contain/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Timeout \d+ms exceeded while waiting on the predicate/i.test(errorBlob)) {
    return 'env-data';
  }
  // Patterns from our custom error messages (draft-table indexing lag, seeded data missing)
  if (/should be found in [Dd]raft|not found in [Dd]raft|should appear in [Dd]raft/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/No documents available in any dashboard table/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Issued documents should be available/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Some dashboard table must have data/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Dashboard should have at least one table with documents/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/should appear in list after creation|should appear in the list/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/Document with .* profile not found/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/should appear in Draft \(polled|should appear in Draft$|should be found in Draft/i.test(errorBlob)) {
    return 'env-data';
  }
  if (/should appear in Issued Documents|not found in Issued Documents/i.test(errorBlob)) {
    return 'env-data';
  }
  // Env config: module not set up on qa-auto (e.g. InspectionQuest, SupplierQuest)
  if (/button must open.*form|button not visible.*env config/i.test(errorBlob)) {
    return 'env-data';
  }

  // timeout-action: Playwright auto-wait timeout (toBeVisible, click, etc.)
  if (/Test timeout of \d+ms exceeded/i.test(errorBlob)) {
    return 'timeout-action';
  }
  if (/Timeout \d+ms exceeded\s*\n\s*Call log/i.test(errorBlob)) {
    return 'timeout-action';
  }
  if (/locator\.\w+: Timeout \d+ms exceeded/i.test(errorBlob)) {
    return 'timeout-action';
  }
  if (/Expect "to(Be|Have)\w+" with timeout \d+ms/i.test(errorBlob)) {
    return 'timeout-action';
  }

  // assertion: explicit expect mismatches (real test failures)
  if (/Expected:.*Received:/s.test(errorBlob)) {
    return 'assertion';
  }
  if (/expect\([^)]*\)\.(toBe|toEqual|toMatch|toContain|toHaveText|toHaveURL)/.test(errorBlob)) {
    return 'assertion';
  }
  // Role/permission boundary assertions — custom error messages that are real regressions.
  if (/must NOT see|must not have access|role.* must not|permission denied unexpectedly/i.test(errorBlob)) {
    return 'assertion';
  }

  return 'other';
}

/** Strip ANSI color/style escape sequences. */
export function stripAnsi(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1B\[[0-9;]*m/g, '');
}
