# Authoring Rules — Writing new E2E tests

## Imports

1. **MUST** import `test` and `expect` from `@fixtures/index`. **NEVER** from `@playwright/test` (type-only imports of `Page`, `Locator`, `APIRequestContext` are allowed).
2. **MUST** use path aliases: `@pages/*`, `@fixtures/*`, `@helpers/*`, `@config/*`, `@src-types/*`. **NEVER** use relative paths like `../../pages/...`.
3. **MUST** import `TIMEOUTS` from `@config/timeouts`. **NEVER** pass raw milliseconds to `test.setTimeout()`.

## File layout

4. **MUST** place the file under the correct module folder: `tests/<module>/<slug>.spec.ts` where `module ∈ {docuquest, peoplequest, system-setup, auditquest, ppapquest, integration, setup}`.
5. **NEVER** create `smoke/`, `e2e/`, or `regression/` subdirectories. Test level is expressed via tags, not folders.
6. **MUST** use kebab-case for spec filenames. Prefix with the module abbreviation (`dq-`, `pq-`, `ss-`, `aq-`, `ppap-`).

## Describe blocks

7. **MUST** tag every top-level `test.describe` with exactly one of `@critical`, `@regression`, `@smoke`, `@e2e`. **NEVER** ship an untagged describe.
8. **MUST** use `test.describe.configure({ mode: 'serial', retries: 0 })` when tests share mutable state across cases. **ALWAYS** default to parallel otherwise.
9. **NEVER** put `test.beforeEach` setup inline if it's reusable — extract to a fixture in `src/fixtures/index.ts`.

## Test body

10. **MUST** call `test.setTimeout(TIMEOUTS.<named>)` in any test that uploads, navigates >2 pages, or runs >20s. Named constants only: `standard`, `lifecycle` (600s minimum), `upload`.
11. **MUST** wrap each logical phase in `test.step('<label>', async () => {...})`. **NEVER** leave a multi-action test as a flat list of awaits.
12. **MUST** use page objects for known UI elements (e.g. `dashboardPage.clickUploadDocument()`). **NEVER** inline `page.locator(...).click()` for an element a POM already covers — extend the POM instead.
13. **MUST** call `await waitForAngular(page)` after navigations and significant interactions. The app is AngularJS, not Angular.
14. **MUST** use `selectFromUiSelect(page, label, value)` for ui-select dropdowns. **NEVER** click ng-option DOM nodes directly.
15. **MUST** use `safeIsVisible(locator, timeout)` for conditional checks. **NEVER** wrap `isVisible()` in `try/catch` to swallow errors.

## Env gating (critical pattern)

16. **NEVER** write `expect(await x.isVisible()).toBe(true)` to verify env config (a feature button, a tab, a profile, a role). This pattern masks env gaps as test failures.
17. **MUST** instead use:
    ```ts
    const available = await safeIsVisible(locator, 2_000);
    test.skip(!available, '<feature> unavailable on qa-auto — env config');
    ```
18. **MUST** include the env reason in the skip message — future audits depend on it.

## PeopleQuest specifics

19. **MUST** call `await dismissWhatsNewModal(page)` on the first navigation into any PQ page.
20. **MUST** call `page.removeLocatorHandler(...)` for the whatsNew handler **before** triggering any delete-confirm modal in PQ. The handler clicks the modal's X (cancel) and silently cancels the deletion.
21. **MUST** use `navigateToSubMenu(parent, child)` for PQ sidebar — sub-menus are expandable.

## DocuQuest approver picker

22. **MUST** hardcode the approver swap: `isoadmin` → `automation_admin`; `automation_admin` → `isoadmin`. The picker excludes the current user.
23. **NEVER** derive the approver from `process.env.DQ_USERNAME` or similar — it picks the same user and fails.

## Data creation

24. **MUST** generate unique titles via `` `E2E-${prefix}-${Date.now()}` ``. **NEVER** use a static literal for a created entity's title.
25. **NEVER** use the `E2E-SEED-*` prefix in tests — that's reserved for the data-seed project and protected by globalTeardown.
26. **MUST** track created IDs in `const createdIds: string[] = []` and pair every creation with a `test.afterAll` cleanup using `ApiClient.deleteDocument()` (or module equivalent).
27. **MUST** use `submitOrIssue()` (returns `'submitted' | 'issued'`) when approval workflow availability is uncertain. **NEVER** hardcode "Submit for Approval" as guaranteed.

## Data tables

28. **MUST** use `expectRowWithText(title)` for assertions and `clickRowByText(title)` for navigation.
29. **MUST** use `await table.hasData()` for "is the table populated?" checks. **NEVER** use `getTableRowCount()` as a truthiness gate — it has a false-zero bug.

## Selectors

30. **MUST** pick locators in this order for new or edited code: `getByRole` → `getByLabel` / `getByPlaceholder` → `getByText` → stable `data-*` attribute → `SEL.*` CSS. Drop to CSS only when the AngularJS markup exposes no usable role, label or text. **NEVER** bulk-migrate untouched locators.
31. **MUST** put any CSS selector in `SEL` (`@helpers/selectors`), never inline in a spec. Use `npm run codegen:auth` and "Pick locator" to find a resilient one. **NEVER** write XPath (`//...` or `xpath=`). The app has almost no `data-testid`; verify one exists before using `getByTestId`.

## Style

32. **MUST** use single quotes, trailing commas, 100-char print width.
33. **NEVER** use `any`, `as any`, `as unknown as`, or `// @ts-ignore`. Strict mode is on.
34. **MUST** prefix unused params with `_`.

## Out of scope (do not write tests for)

35. **NEVER** write tests for: Multisite Test Environment, US, Lessons Learned, What's new, Join Our Community, Help Center links.

## Done definition

36. **MUST** run `npm run lint && npm run typecheck` before declaring done. Both must pass.
37. **MUST** run `npm run number-tests` after adding/removing tests in a file.
38. **SHOULD** run the new spec headless against qa-auto: `npx playwright test <path> --project=<module>`.
39. **NEVER** claim success based on a headed-overnight run — rerun headless first.
