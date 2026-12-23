# Anti-patterns — Canonical blocklist

The list `/audit-spec` checks against. Each entry: detection pattern → why it's wrong → fix.

## HIGH severity

### AP-01 — `@playwright/test` import for `test`/`expect`
- **Detect:** `import\s*\{[^}]*\b(test|expect)\b[^}]*\}\s*from\s*['"]@playwright/test['"]`
- **Why:** Bypasses project fixtures (angularReady auto-fixture, page objects, factories). Tests work in isolation but skip critical setup.
- **Fix:** Import from `@fixtures/index`. Keep type-only imports of `Page`, `Locator` from `@playwright/test`.

### AP-02 — `expect(...).toBe(true)` env-config gate
- **Detect:** `expect\(.*\.(isVisible|count|isEnabled)\(\)\)\.toBe\(true\)` near a comment/string mentioning "available", "enabled", "configured".
- **Why:** Masks env gaps as test failures. Fails the suite when qa-auto lacks the feature, instead of reporting the test as not-applicable.
- **Fix:** `test.skip(!cond, '<feature> unavailable on qa-auto — env config')`.

### AP-03 — `getTableRowCount()` truthiness gate
- **Detect:** `getTableRowCount\(\)` used in a boolean context (`> 0`, `if (count)`, `!count`).
- **Why:** False-zero bug — returns 0 even when rows exist.
- **Fix:** `await table.hasData()`.

### AP-04 — Hardcoded env URL
- **Detect:** `lawrence-qa`, `portalqa\.isoquestonline\.com`, IP-literal patterns.
- **Why:** Locks the test to one env; portalqa is decommissioned (memory `project_active_env`).
- **Fix:** `ENV.baseUrl` / `ENV.<key>` from `@config/env`.

### AP-05 — Approver derived from current user
- **Detect:** Approver string built from `process.env.DQ_USERNAME` / `process.env.PQ_USERNAME` / similar.
- **Why:** The picker excludes the current user; selection silently fails.
- **Fix:** Hardcode the swap: `isoadmin` ↔ `automation_admin`.

### AP-06 — Direct `@playwright/test` `test.beforeAll` opening browser context
- **Detect:** `await playwright.chromium.launch()` or `browser.newContext()` inside a spec file.
- **Why:** Bypasses storage-state, role auth, fixture setup. Use `test.use({ storageState: ... })` or a fixture instead.
- **Fix:** Use the existing fixture pattern.

## MEDIUM severity

### AP-07 — Missing `test.setTimeout(TIMEOUTS.*)` on long suite
- **Detect:** Spec uses serial mode OR has `@critical`/`@regression` tag AND any test has >5 awaits with no `setTimeout` anywhere.
- **Why:** Default 30s timeout fails on lifecycle/upload paths (current floor 600s).
- **Fix:** Add `test.setTimeout(TIMEOUTS.lifecycle)` at the top of long tests.

### AP-08 — Missing `afterAll` cleanup for created data
- **Detect:** Spec calls `uploadDocument`, `createPerson`, `createCourse`, `createJob`, `createTest`, `*Factory.*create*` and has no `test.afterAll` with corresponding `delete*`.
- **Why:** Leaks data into the env; subsequent runs see drift.
- **Fix:** Standard `createdIds` array + ApiClient cleanup block.

### AP-09 — Untagged describe block
- **Detect:** `test.describe\(` whose title string lacks `@critical`, `@regression`, `@smoke`, or `@e2e`.
- **Why:** Tagged runs (`--grep @critical`) miss the suite entirely.
- **Fix:** Add the appropriate tag to the describe title.

### AP-10 — Non-unique test data title
- **Detect:** Creation call (upload, createPerson, etc.) with a string-literal `title` containing no template interpolation.
- **Why:** Collisions across reruns and between workers in parallel mode.
- **Fix:** `` `E2E-${prefix}-${Date.now()}` ``.

### AP-11 — Hard skip `test.skip(true, ...)`
- **Detect:** Literal `test.skip(true,`.
- **Why:** Permanently disables the test with no condition. Often left behind after debugging.
- **Fix:** Either make conditional or delete. If it's a tracked product bug, reference the bug ID in the message.

## LOW severity

### AP-12 — XPath selector
- **Detect:** `page.locator\(['"]//` or `'xpath='`.
- **Why:** Brittle, hard to read; this project prefers user-facing locators (`authoring.md` rule 30).
- **Fix:** Replace with `getByRole` / `getByLabel`; otherwise a data attribute or `SEL.*` constant.

### AP-13 — `any` type
- **Detect:** `: any\b`, `as any\b`, `<any>`.
- **Why:** Strict mode is on; `any` undermines coverage.
- **Fix:** Replace with real type; `unknown` + narrowing if genuinely unknown.

### AP-14 — PQ spec without `dismissWhatsNewModal`
- **Detect:** File under `tests/peoplequest/` with no `dismissWhatsNewModal` call.
- **Why:** First nav opens the modal; subsequent clicks miss their targets.
- **Fix:** Add `await dismissWhatsNewModal(page)` after the first nav.

### AP-15 — Inline locator chain >2 levels for known UI
- **Detect:** `page.locator\(.*\)\.locator\(.*\)\.locator\(` and the target element is in `SEL` or a POM.
- **Why:** Duplicates POM logic; breaks DRY; future selector drift becomes O(n) to fix.
- **Fix:** Move to the appropriate page object method.

### AP-16 — Spec file >800 LoC
- **Detect:** `wc -l <file>` > 800.
- **Why:** Hard to navigate, slows IDE, signals the file covers too many features.
- **Fix:** Propose a feature-axis split — don't apply without user approval.

### AP-17 — Duplicate test titles
- **Detect:** Two `test('<same title>'` within one file.
- **Why:** Playwright report dedupes / confuses results; `--grep` selects both.
- **Fix:** Make titles unique. Use `number-tests` to enforce numeric prefixes.

### AP-18 — Mixed quotes / missing trailing comma
- **Detect:** Lint failures.
- **Why:** Code style consistency.
- **Fix:** `npm run lint -- --fix`.

### AP-19 — `page.waitForTimeout(ms)` fixed pad
- **Detect:** `CallExpression[callee.property.name='waitForTimeout']` — enforced via ESLint rule `no-restricted-syntax` in `.eslintrc.json`.
- **Why:** Fixed-millisecond waits mask flake and waste runtime. AngularJS digest, modal transitions, network settling, and animation completion are all observable signals that should be waited on deterministically.
- **Fix (decision tree):**
  - AngularJS digest after `page.evaluate()` scope mutation, ui-select pick, tab click, sort, pagination, expand/collapse → `await waitForAngular(page)`
  - Modal/element visibility transition where downstream code has no timeout → `await locator.waitFor({ state, timeout })`
  - Assertion that the element should appear → `await expect(locator).toBeVisible({ timeout })`
  - AJAX settling after navigation/action → `await page.waitForLoadState('networkidle').catch(() => {})`
  - Existing `safeIsVisible(locator, timeoutMs)` poll already covers the wait → REMOVE the pad
- **Legitimate KEEPs** (still need `// eslint-disable-next-line no-restricted-syntax -- AP-OK: <reason>`):
  - Retry backoff inside catch / poll-loop intervals
  - OIDC redirect-chain settling timing
  - WAF-trigger test conditions (the wait IS the test)
  - TinyMCE iframe initialization (~3s, not Angular-bound)
  - CSS slide-in/transition padding where digest fires before animation
