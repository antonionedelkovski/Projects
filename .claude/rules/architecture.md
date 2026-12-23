# Architecture Rules — Fixtures, paths, POM, project deps

## Path aliases (tsconfig)

1. **MUST** use these aliases for all imports. **NEVER** use relative paths across folders.
    - `@pages/*` → `src/pages/*`
    - `@fixtures/*` → `src/fixtures/*`
    - `@helpers/*` → `src/helpers/*`
    - `@config/*` → `config/*`
    - `@src-types/*` → `src/types/*`

2. **NEVER** add a new path alias without updating `tsconfig.json` AND `playwright.config.ts` resolve config.

## Page objects

3. **MUST** extend `BasePage` (`src/pages/base.page.ts`) for every page object. **MUST** declare `expectedUrlPattern` and `expectedHeading`.
4. **MUST** expose `goto()` and `expectLoaded()` (inherited). **NEVER** override `expectLoaded()` to skip URL/heading checks.
5. **MUST** place page objects in `src/pages/<module>/<page>.page.ts`. Component-level reusables in `src/pages/components/`.
6. **NEVER** put assertion logic (`expect(...)`) inside a page object — page objects are interaction-only. Tests assert.
7. **MUST** name methods imperatively (`clickUploadDocument`, `fillUploadForm`, `selectProfile`). **NEVER** name with `get*` returning a Locator chain — return the Locator directly as a property if needed.

## Fixtures

8. **MUST** add new fixtures to `src/fixtures/index.ts`. **NEVER** define test-scoped fixtures inline in spec files.
9. **MUST** keep the `angularReady` auto-fixture in place. **NEVER** disable it for a single test — disable explicitly and document why.
10. **MUST** use `storageState` for role-based contexts (reader, contributor). **NEVER** call `LoginPage.login()` from a test body to switch roles.

## Project dependency chain

11. **MUST** preserve the chain in `playwright.config.ts`:
    ```
    auth-setup → data-seed → docuquest / peoplequest / integration
    auth-setup → system-setup / auditquest / ppapquest
    ```
12. **NEVER** add a `data-seed` dependency to system-setup / auditquest / ppapquest — they don't need DQ documents.
13. **MUST** declare new test projects with the correct `dependencies`. **NEVER** ship a project with `dependencies: []` unless it genuinely needs no auth.

## Data seeding

14. **MUST** seed via the browser-based UI factory (`DocumentFactory`, `PeopleFactory`, `SSFactory`). **NEVER** speculatively call REST endpoints — the API is .NET RPC and returns 404.
15. **MUST** use `E2E-SEED-*` titles for the data-seed project only. **NEVER** use that prefix in regular test files — globalTeardown protects those titles.
16. **MUST** keep the per-module cache TTL at 24h (`scripts/ensure-data.ts`). **NEVER** invalidate the cache from a test.

## API client

17. **MUST** use `ApiClient` for cleanup (`deleteDocument`, etc.). **NEVER** call `page.request.*` directly for cleanup.
18. **MUST** dispose API contexts with `await ctx.dispose()` after `afterAll` cleanup.

## Config

19. **MUST** read env URLs through `@config/env` (`ENV.baseUrl`, `ENV.*`). **NEVER** read `process.env.BASE_URL` directly in a test or page object.
20. **MUST** read timeouts through `@config/timeouts` (`TIMEOUTS.standard`, `TIMEOUTS.lifecycle`, `TIMEOUTS.upload`). **NEVER** pass raw ms.
21. **MUST** read user credentials through `@config/test-users` profiles. **NEVER** read `process.env.DQ_PASSWORD` in a test.

## Selectors

22. **MUST** follow the locator order in `authoring.md` rule 30 (user-facing locators first). **MUST** centralize any CSS selector in `SEL` (`src/helpers/selectors.ts`). **NEVER** duplicate a CSS selector across two files.
23. **MUST** prefer `data-*` attributes over class or structure when a CSS selector is needed. **NEVER** use CSS text matching (`:has-text()`, `:text()`) where `getByRole` with a name works.

## Helpers

24. **MUST** put cross-spec utilities in `src/helpers/`. **NEVER** colocate helpers next to spec files.
25. **MUST** use existing helpers when they cover the case:
    - `waitForAngular(page)` — after navigation/interaction
    - `dismissWhatsNewModal(page)` — first PQ nav
    - `safeIsVisible(locator, timeout)` — conditional checks
    - `expectToast(page, /pattern/i)` — toast verification
    - `selectFromUiSelect(page, label, value)` — ui-select
    - `navigateToSubMenu(parent, child)` — PQ expandable sidebar
