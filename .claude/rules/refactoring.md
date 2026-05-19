# Refactoring Rules — Editing existing E2E specs

These rules apply on top of [authoring.md](authoring.md) when changing existing code.

## Before touching code

1. **MUST** read the whole file first. **NEVER** edit blind based on a grep snippet.
2. **MUST** run (or invoke) `/audit-spec <path>` to enumerate anti-patterns before proposing changes.
3. **MUST** group findings into: risk-free auto-fixes, judgment calls, user decisions. Apply only the first category without confirmation.

## Risk-free fixes (apply directly, show diff)

4. **ALWAYS** swap `from '@playwright/test'` → `from '@fixtures/index'` for `test`/`expect` imports.
5. **ALWAYS** replace hardcoded URLs (`lawrence-qa`, `portalqa.isoquestonline.com`, raw IPs) with `ENV.baseUrl` / `ENV.<key>`.
6. **ALWAYS** replace `: any` / `as any` with the real type. If the type is genuinely unknown, use `unknown` + narrowing.
7. **ALWAYS** convert XPath selectors to `SEL.*` or `data-*` equivalents when one exists.

## Judgment calls (propose first, apply after confirmation)

8. **MUST** convert `expect(...).toBe(true)` env-config gates to `test.skip(!cond, '<reason>')` only when the assertion gates env presence (button/tab/profile/role), **NEVER** when the assertion is the thing under test.
9. **MUST** convert `getTableRowCount() > 0` to `await table.hasData()` when used as a truthiness gate. Keep the count call only if the test asserts an exact number, and add a one-line comment explaining the bug.
10. **SHOULD** propose moving `await page.locator(...)` chains >2 levels deep for known UI elements into the relevant page object.

## Step labels and readability

11. **MUST** wrap pre-existing flat test bodies in `test.step()` calls when refactoring. The user dislikes tests buried in boilerplate.
12. **MUST** push reusable setup into fixtures (`src/fixtures/index.ts`) or POM methods. **NEVER** duplicate setup across multiple tests in the same file.

## File consolidation / splitting

13. **NEVER** consolidate or split files without explicit user approval — git history and selectors depend on filenames.
14. **MUST** flag duplicate-purpose files (e.g. `lifecycle.spec.ts` + `dq-lifecycle.spec.ts`) and ask before merging.
15. **MUST** flag spec files >800 LoC and propose a feature-axis split, with file names and test counts, before changing anything.

## Skips and product bugs

16. **NEVER** remove a `test.skip(true, ...)` hard skip without identifying why it exists. Check memory entries (`project_*_bug.md`) and the most recent commit that touched the skip first.
17. **MUST** update the skip message to reference a tracking ID (`KNOWN-BUG-*`) when one exists.

## Memory-backed patterns

18. **MUST** apply the approver swap (memory `project_approver_rule`) when refactoring approver-picker code — hardcode the swap.
19. **MUST** add the `page.removeLocatorHandler(...)` guard before delete-confirm modals in PQ specs (memory `project_whatsnew_dismisser_collision`).
20. **MUST** use `injector().get('$rootScope')` + `$$childHead`/`$$nextSibling` walk for scope access (memory `reference_angularjs_debug_disabled`). `.scope()` returns `undefined` on qa-auto.

## Forbidden refactors

21. **NEVER** add `try/catch` around internal helper calls "just in case". Internal helpers throw on real failures and we want to see them.
22. **NEVER** add fallbacks for scenarios that can't happen. Trust framework guarantees. Only validate at system boundaries.
23. **NEVER** add comments explaining WHAT the code does. Comments only for non-obvious WHY (workaround for a specific bug, hidden constraint).
24. **NEVER** write new docstrings or summary markdown files unless the user explicitly asks.
25. **NEVER** introduce feature flags or backwards-compat shims — just change the code.

## After refactoring

26. **MUST** run `npm run lint && npm run typecheck`. Both must pass.
27. **MUST** run `npm run number-tests` if any test count changed.
28. **MUST** rerun the spec headless: `npx playwright test <path> --project=<module>`.
29. **NEVER** trust headed-overnight runs to verify a fix. Rerun headless first (memory `feedback_headed_overnight`).
30. **MUST** update or remove memory entries that become stale because of the refactor.
