---
name: e2e-author
description: Use when the user asks to write a NEW Playwright E2E test, spec, or scenario for the DocuQuest portal (DocuQuest, PeopleQuest, System Setup, AuditQuest, PPAPQuest). Triggers — "add a test for X", "write a spec for Y", "I need a test that covers Z", "scaffold a test". Encodes this project's POM + fixtures conventions, env-skip pattern, role auth, cleanup, and tagging so new tests pass lint/typecheck on first run and don't reintroduce known anti-patterns.
---

# e2e-author — Conventions for new Playwright tests

You're writing a new test in this repo. Follow these rules; they're non-obvious and project-specific.

## Imports (every spec file)

```ts
import { expect, test } from '@fixtures/index';      // NEVER '@playwright/test'
import { TIMEOUTS } from '@config/timeouts';
import { ENV } from '@config/env';                    // when touching URLs
// Page objects via @pages/<module>/<page>.page
// Helpers via @helpers/<name>
```

Type-only imports of `Page`, `Locator` from `@playwright/test` are OK; `test` and `expect` are not.

## Describe block

```ts
test.describe('@critical|@regression|@smoke|@e2e <Human Title>', () => {
  // serial only when steps share mutable state
  test.describe.configure({ mode: 'serial', retries: 0 });
  ...
});
```

- Every top-level describe **must** have a tag. Without one, the test won't be picked up by tagged runs.
- Default to parallel. Use `serial` only for true state-machine flows (upload → submit → approve → archive).

## Timeouts

- Always call `test.setTimeout(TIMEOUTS.<named>)` in long tests. Available constants: `standard`, `lifecycle`, `upload`. Don't pass raw ms.
- Lifecycle tests previously failed at 300s — current floor is 600s (`TIMEOUTS.lifecycle`).

## Page object first

Don't write `page.locator('...').click()` for known interactions — use the POM method (`dashboardPage.clickUploadDocument()`, `documentDetailPage.submitOrIssue()`, etc.). If the method doesn't exist, add it to the page object; don't inline.

## AngularJS-specific (this app is AngularJS, NOT Angular)

- After every navigation OR significant user interaction, call `await waitForAngular(page)`.
- ui-select dropdowns: `await selectFromUiSelect(page, 'Label', 'Value')` — never click ng options directly.
- `.scope()` returns undefined (debugInfo disabled) — see memory `reference_angularjs_debug_disabled`. Use `injector().get('$rootScope')` and walk `$$childHead`/`$$nextSibling`.
- PQ pages: call `await dismissWhatsNewModal(page)` on first nav. BUT: before any delete-confirm modal, call `page.removeLocatorHandler(...)` for the whatsNew handler — it collides with the confirm modal and silently cancels deletions (memory `project_whatsnew_dismisser_collision`).

## Env-skip pattern (DO NOT use `expect(...).toBe(true)` to gate env config)

Wrong:
```ts
const addButton = page.locator('button:has-text("Add")');
expect(await addButton.isVisible()).toBe(true);  // ❌ masks env gap as failure
```

Right:
```ts
const addButton = page.locator('button:has-text("Add")');
const canAdd = await safeIsVisible(addButton, 2_000);
test.skip(!canAdd, 'Add button unavailable on qa-auto — env config');
```

Examples in code: `dq-detail.spec.ts` (comment/sticky/preview gates), `pq-training.spec.ts` (Eval Competence, Training Effectiveness).

## Approver picker (DocuQuest)

The approver picker excludes the current user. When logged in as `isoadmin`, pick `automation_admin`; when logged in as `automation_admin`, pick `isoadmin`. **Hardcode the swap — do not derive from env vars** (memory `project_approver_rule`).

## Data creation

- Unique titles: `` `E2E-${prefix}-${Date.now()}` ``. Stable seed titles (`E2E-SEED-*`) are reserved for the data-seed project and protected by globalTeardown.
- Track created IDs in a `const createdIds: string[] = []` array.
- Always pair with `test.afterAll` cleanup using `ApiClient.deleteDocument()` (or module equivalent).
- Approval workflow may not be configured on a profile — use the `submitOrIssue()` fallback that returns `'submitted' | 'issued'` and branch downstream.

## Data tables

- `expectRowWithText(title)` for assertions, `clickRowByText(title)` for navigation.
- `hasData()` for "is the table populated?" — `getTableRowCount()` has a false-zero bug.

## Tags reference

| Tag | Meaning |
|---|---|
| `@critical` | Smoke-critical; fails block merge. ~5 min subset. |
| `@regression` | Full regression suite. |
| `@smoke` | Quick happy path. |
| `@e2e` | End-to-end flow (often serial). |

## Step labels

Every test should use `test.step('Arrange', ...)`, `test.step('Act', ...)`, `test.step('Assert', ...)` (or feature phases for longer flows). The user dislikes tests "buried in boilerplate" — labelled steps make the intent readable (memory `feedback_test_visibility`).

## Don't write tests for

Multisite Test Environment, US, Lessons Learned, What's new, Join Our Community, Help Center links. These are out of scope (CLAUDE.md).

## Before declaring done

1. `npm run lint` — must be clean.
2. `npm run typecheck` — must be clean.
3. `npm run number-tests` — keeps `1.` / `2.` / `3.` ... prefixes in sync.
4. Run the new tests headless against qa-auto: `npx playwright test <path> --project=<module>`.

If you can't run the tests (env unavailable), say so explicitly — don't claim success.
