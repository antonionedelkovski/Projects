---
description: Audit a Playwright spec file for project anti-patterns (read-only report).
argument-hint: <path-to-spec-file>
allowed-tools: Read, Grep, Glob, Bash
---

# /audit-spec — Anti-pattern audit

Audit the spec file `$ARGUMENTS` against this project's conventions. **Do not modify the file.** Produce a findings report.

If `$ARGUMENTS` is empty or not a `.spec.ts` under `tests/`, stop and ask the user for a path.

## Procedure

1. Read the target file once.
2. Run each check below. For each finding, record: **severity** (high/med/low), **line(s)**, **rule**, **snippet**, **suggested fix** (one line).
3. At the end, print a summary table and a "next actions" list (max 5 items, ordered by leverage).

## Checks (run all)

| # | Severity | Rule | How to detect |
|---|---|---|---|
| 1 | high | Wrong test import | `import .* from ['"]@playwright/test['"]` — must use `@fixtures/index` for `test`/`expect` (types like `Page`, `Locator` from `@playwright/test` are fine). |
| 2 | high | Env-config `expect(...).toBe(true)` instead of `test.skip` | Pattern `expect\(.*\)\.toBe\(true\)` immediately preceded by a check like "is X visible / available / enabled". These mask env gaps as failures — convert to `test.skip(!cond, 'reason')`. |
| 3 | high | `getTableRowCount` used as truthiness gate | Memory: has a false-zero bug. Prefer `await table.hasData()`. |
| 4 | high | Hardcoded env URL | `lawrence-qa`, `portalqa\.isoquestonline\.com`, or raw IP. Should use `ENV.baseUrl` / `ENV.*` from `@config/env`. |
| 5 | high | Hardcoded approver username | Memory `project_approver_rule`: approver depends on the running user (isoadmin↔automation_admin). If approver is derived from `process.env.DQ_USERNAME` or similar, flag — must be hardcoded swap. |
| 6 | med | Missing `test.setTimeout(TIMEOUTS.*)` | Serial suite (`describe.configure({ mode: 'serial' })`) or `@critical`/`@regression` describe with >3 tests and no `setTimeout` call anywhere. |
| 7 | med | Missing `afterAll` cleanup when data is created | File calls `uploadDocument`, `createPerson`, `createCourse`, `createJob`, `createTest`, `DocumentFactory.*create*`, etc. but has no `test.afterAll` with `deleteDocument`/`delete*`. |
| 8 | med | Missing tag on describe | Top-level `test.describe(` whose title lacks `@critical`/`@regression`/`@smoke`/`@e2e`. |
| 9 | med | Non-unique test data title | Calls creating an entity use a literal string for title (no `${Date.now()}` / `${randomUUID}` interpolation). |
| 10 | med | Hard skip `test.skip(true, ...)` | Flag for review — should be conditional or removed. |
| 11 | low | XPath selector | `page.locator('//` or `xpath=` in test body. Prefer `SEL.*` / data attributes. |
| 12 | low | `any` type | TS strict mode is on; `: any` or `as any` should be replaced. |
| 13 | low | PQ test that doesn't `dismissWhatsNewModal` | File is under `tests/peoplequest/` and does not call `dismissWhatsNewModal` anywhere — likely flaky on first nav. |
| 14 | low | Direct `page.locator(...).click()` for nav elements | When a POM method probably exists (e.g. `dashboardPage.clickUploadDocument()`). Heuristic — flag chains >2 levels deep. |
| 15 | low | File size | Spec file >800 LoC — suggest splitting by feature. |
| 16 | low | Duplicate test titles | Two `test(` blocks with the same title in this file. |

## Output format

```
File: <relative path>  (<n> LoC)

HIGH (n findings)
  L123  rule-1-wrong-test-import
        > import { test, expect } from '@playwright/test';
        ↳ Change to @fixtures/index

MED (n findings)
  ...

LOW (n findings)
  ...

SUMMARY
  high: n   med: n   low: n
  est. effort: <S/M/L>

NEXT ACTIONS (in order)
  1. ...
  2. ...
```

Do not auto-apply fixes. End the response there.
