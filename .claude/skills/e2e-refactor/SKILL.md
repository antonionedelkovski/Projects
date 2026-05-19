---
name: e2e-refactor
description: Use when the user asks to refactor, clean up, deflake, or improve an EXISTING Playwright spec in this repo. Triggers — "refactor X.spec.ts", "clean up Y tests", "make these tests less flaky", "consolidate these spec files", "improve coverage of Z", "fix the env failures in W". Encodes anti-patterns specific to this project (env-asserts, getTableRowCount, whatsNew collision, approver rule, hardcoded URLs) and the user's preference for fewer, well-labelled files over many bloated ones.
---

# e2e-refactor — Refactoring existing specs

## Before touching code

1. Read the whole file you're refactoring.
2. Run `/audit-spec <path>` mentally (or invoke it) to get the anti-pattern list.
3. Group the findings: **risk-free auto-fixes** vs **judgment calls** vs **needs user decision**. Confirm scope before applying judgment-call changes.

## Risk-free fixes (apply without asking, but show the diff)

| Anti-pattern | Fix |
|---|---|
| `import { test, expect } from '@playwright/test'` | `from '@fixtures/index'` |
| `xpath=...` or `//...` selectors when a `data-*` or `SEL.*` exists | Replace with the centralized selector. |
| Hardcoded `lawrence-qa`, `portalqa.isoquestonline.com`, or raw IPs | Replace with `ENV.baseUrl` / `ENV.<key>`. |
| Mixed quotes / missing trailing commas | Run `npm run lint -- --fix` after edits. |
| `: any` / `as any` | Replace with the real type. If unknown, prefer `unknown` + narrowing. |
| Test creating data without `test.afterAll` cleanup | Add the standard `createdIds` array + ApiClient cleanup block. |

## Judgment calls (propose, then apply)

### 1. Env-assertion → `test.skip`

```ts
// Before
expect(await page.locator('...').isVisible()).toBe(true);

// After
const isAvail = await safeIsVisible(page.locator('...'), 2_000);
test.skip(!isAvail, '<feature> unavailable on qa-auto — env config');
```

Only convert when the assertion is gating env-config presence (a button, tab, profile, role). **Don't** convert assertions that are the actual thing under test.

### 2. `getTableRowCount` → `hasData`

If the call result is used as `> 0` / truthiness / "table populated" → swap to `await table.hasData()`. If the test genuinely needs the exact count, keep but add a comment about the bug.

### 3. `expect(...).toBe(true)` patterns in env-config bulk pass (memory)

Reference: 2026-05-11 bulk env-skip pass converted these across dq-detail, dq-lifecycle, dq-search, dq-upload, pq-training, pq-requirements, pq-dashboard, pq-document-tab, pq-entity-crud, pq-reports. Pattern is well-established.

### 4. Step labels

Wrap each logical phase in `test.step('Arrange'|'Act'|'Assert'|<feature phase>, async () => {...})`. The user explicitly prefers labelled phases with setup pushed into fixtures/POMs (memory `feedback_test_visibility`).

### 5. POM extraction

If you see `await page.locator(...)` chains >2 levels for known UI elements, propose moving them to the relevant page object. Don't silently inline new helpers — push into `src/pages/<module>/*.page.ts`.

### 6. Approver rule

If you see approver name derived from env vars or guessed, hardcode the swap (`isoadmin` ↔ `automation_admin`). Memory `project_approver_rule`.

### 7. WhatsNew + delete-confirm collision (PQ)

Before any code that triggers a delete-confirm modal in `tests/peoplequest/`, add `page.removeLocatorHandler(...)` for the whatsNew handler. Memory `project_whatsnew_dismisser_collision`.

## Consolidation (needs user decision)

The user prefers fewer files. Watch for:
- Twin files like `lifecycle.spec.ts` + `dq-lifecycle.spec.ts`, `admin-lifecycle.spec.ts` + `ss-admin-lifecycle.spec.ts` — likely candidates for merge.
- Files >800 LoC — propose splitting by feature (e.g. `pq-training` could become `pq-training-lifecycle` + `pq-training-effectiveness` + `pq-training-competence`).

**Always ask before consolidating or splitting** — git history and test selectors depend on file names.

## Don't

- Don't bulk-rewrite without showing the user the diff plan first.
- Don't remove `test.skip(true, '...')` hard skips without understanding why they're there (could be a known product bug; check memory).
- Don't introduce `: any`, `as unknown as`, or `// @ts-ignore`. The project is strict.
- Don't add error handling, fallbacks, or "just in case" try/catch — internal helpers throw on real failures and we want to see them.
- Don't add comments explaining WHAT the code does. Only comments for non-obvious WHY (workaround for a specific bug, hidden constraint).
- Don't write new docstrings or markdown summaries unless the user asks.

## After refactoring

1. `npm run lint` and `npm run typecheck`.
2. `npm run number-tests` if you added/removed any tests.
3. Run the spec headless: `npx playwright test <path> --project=<module>`. **Do not trust headed-overnight runs** (memory `feedback_headed_overnight`) — rerun headless before claiming a fix.
4. Update or remove related memory entries that became stale (e.g. an env-skip you removed because the env was fixed).
