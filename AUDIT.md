# DocuQuest E2E — Automation Audit

> **Date:** 2026-02-26
> **Scope:** Full project audit of `docuquest-e2e` Playwright test suite
> **Target app:** DocuQuest (AngularJS document management system on `portalqa.isoquestonline.com`)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Critical Issues (Fix Immediately)](#2-critical-issues)
3. [Architecture & Project Structure](#3-architecture--project-structure)
4. [Playwright Configuration](#4-playwright-configuration)
5. [Page Object Model Quality](#5-page-object-model-quality)
6. [Fixtures & Dependency Injection](#6-fixtures--dependency-injection)
7. [Helpers & Utilities](#7-helpers--utilities)
8. [Test Quality & Coverage](#8-test-quality--coverage)
9. [Data Management & Cleanup](#9-data-management--cleanup)
10. [Authentication Strategy](#10-authentication-strategy)
11. [CI/CD Pipeline](#11-cicd-pipeline)
12. [Reporting & Observability](#12-reporting--observability)
13. [Environment Configuration](#13-environment-configuration)
14. [Test Tagging Strategy](#14-test-tagging-strategy)
15. [Prioritized Recommendations](#15-prioritized-recommendations)

---

## 1. Executive Summary

The project is **well-structured with strong fundamentals**: proper POM architecture, fixture-based DI, OIDC auth state reuse, centralized selectors, typed data models, CI/CD pipeline, and a flakiness detection script. It represents a solid mid-level automation foundation.

However, there are **meaningful gaps that prevent it from being production-grade**:

| Area | Rating | Key Issue |
|------|--------|-----------|
| Security | **RED** | Real credentials committed in `.env` |
| Test Data | **RED** | No cleanup — documents accumulate forever |
| Browser Coverage | **RED** | Only Chromium works despite CI matrix claiming 3 browsers |
| POM Architecture | **YELLOW** | DashboardPage is a 359-line God Object |
| Wait Strategy | **YELLOW** | 40+ instances of `waitForTimeout()` — the #1 flakiness source |
| Multi-User Testing | **YELLOW** | Single user only — cannot test approval workflows end-to-end |
| Dead Code | **YELLOW** | ~30% of helpers, types, and fixture files are unused |
| Test Assertions | **GREEN** | Good mix of positive/negative, parameterized tabs |
| CI/CD | **GREEN** | Solid pipeline with artifacts, reports, cron |
| Auth | **GREEN** | Storage state reuse, OIDC flow, session cleanup |

---

## 2. Critical Issues

### 2.1 Credentials Exposed in `.env`

**File:** `.env` — contains `DQ_USERNAME=isoadmin` and `DQ_PASSWORD=Florida1998!`

While `.gitignore` lists `.env`, the file exists on disk and may have been committed before being gitignored. The `.auth/user.json` file also contains live session cookies and tokens.

**Action:**
- Rotate the credentials immediately
- Run `git log --diff-filter=A -- .env` to check if it was ever committed
- If found in history, use `git filter-branch` or BFG Repo-Cleaner to purge it
- Add `.auth/` to `.gitignore` if not already present

### 2.2 Browser Projects Don't Exist

The CI workflow matrix runs `chromium`, `firefox`, `webkit`, but `playwright.config.ts` only defines two projects: `auth-setup` and `chromium`. Firefox and WebKit tests silently fail in CI.

**Action:** Add `firefox` and `webkit` projects to the config (see [Section 4](#4-playwright-configuration)).

### 2.3 No Test Data Cleanup

Every test run creates documents (`E2E-Upload-*`, `E2E-Lifecycle-*`, `E2E-Verify-*`, `E2E-Meta-*`, `E2E-HappyPath-*`, `E2E-Revision-*`, `E2E-Advanced-*`) that persist forever in the QA environment. Over hundreds of runs, this degrades search performance and table usability.

**Action:** Implement `globalTeardown` or `afterAll` hooks that use `ApiClient.deleteDocument()` to clean up E2E-created documents (see [Section 9](#9-data-management--cleanup)).

---

## 3. Architecture & Project Structure

### Current Layout

```
docuquest-e2e/
  .github/workflows/e2e.yml       # CI/CD pipeline
  config/                          # Environment configs (UNUSED)
    env.qa.ts, env.staging.ts, test-users.ts
  docs/                            # MCP integration docs
  scripts/                         # Flakiness report tooling
    flakiness-report.ts
  src/
    fixtures/                      # Playwright custom fixtures
      index.ts                     # Primary (used by all tests)
      auth.fixture.ts              # DEAD CODE — duplicates index.ts
      test-data.fixture.ts         # DEAD CODE — duplicates index.ts
    helpers/
      api-client.ts                # REST API client for setup/teardown
      selectors.ts                 # Centralized CSS selectors
      waits.ts                     # Wait helpers (partially unused)
    mcp/                           # MCP integration (UNUSED by tests)
    pages/                         # Page Object Models
      components/                  # Reusable UI components
        header.component.ts
        modal.component.ts
        sidebar.component.ts
        widget.component.ts        # Actually "DataTableComponent" — misnamed
    types/
      index.ts                     # TypeScript interfaces & constants
  tests/
    auth/         (login, logout)
    dashboard/    (load, navigation)
    debug/        (inspector scripts — excluded from runs)
    documents/    (13 spec files — primary coverage)
    fixtures/files/ (PDF, PNG, EXE test files)
    navigation/   (breadcrumbs, sidebar)
    sites/        (site-switching)
```

### What to Change

| Issue | Recommendation |
|-------|---------------|
| `widget.component.ts` filename doesn't match `DataTableComponent` class | Rename to `data-table.component.ts` |
| No barrel exports | Add `src/pages/index.ts` for discoverability |
| No formatting config | Add `.prettierrc` alongside ESLint |
| `src/mcp/` is entirely unused by tests | Move to `tools/mcp/` or document its purpose |
| Dead fixture files | Remove `auth.fixture.ts` and `test-data.fixture.ts` or consolidate into `index.ts` |

---

## 4. Playwright Configuration

### Current State (`playwright.config.ts`)

- Sensible timeouts: 60s global, 10s expect, 15s action, 30s navigation
- `fullyParallel: true` for maximum speed
- `forbidOnly: !!process.env.CI` prevents `.only()` commits
- Retries: 2 in CI, 0 locally
- Trace on first retry, screenshots on failure, video on first retry
- Auth setup project with dependency chain
- Three reporters: HTML, JSON, JUnit; GitHub reporter in CI
- Debug tests excluded via `testIgnore`

### What to Change

**Add missing browser projects:**
```typescript
// playwright.config.ts — projects section
projects: [
  { name: 'auth-setup', testMatch: /auth\.setup\.ts/ },
  {
    name: 'chromium',
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['auth-setup'],
  },
  {
    name: 'firefox',
    use: { ...devices['Desktop Firefox'] },
    dependencies: ['auth-setup'],
  },
  {
    name: 'webkit',
    use: { ...devices['Desktop Safari'] },
    dependencies: ['auth-setup'],
  },
  {
    name: 'mobile-chrome',
    use: { ...devices['Pixel 5'] },
    dependencies: ['auth-setup'],
  },
],
```

**Fix hardcoded CI workers:**
```typescript
// Current (fragile):
workers: process.env.CI ? 4 : undefined,
// Better:
workers: process.env.CI ? '50%' : undefined,
```

**Add `globalTeardown`:**
```typescript
globalTeardown: './src/global-teardown.ts',
```

---

## 5. Page Object Model Quality

### DashboardPage — God Object Problem

`dashboard.page.ts` is **359 lines** handling 5 responsibilities:

1. Dashboard layout (heading, tables, buttons)
2. Search interactions (ui-select)
3. Upload modal form filling (170+ lines)
4. Workflow tab management
5. Table row counting

**Recommendation:** Extract into focused components:

```
dashboard.page.ts           → Layout, navigation, search (150 lines)
upload-modal.component.ts   → Form filling, picker logic (170 lines)
workflow-tabs.component.ts  → Tab switching, badge counts (50 lines)
```

### DocumentsPage Overlaps DashboardPage

Both define `uploadButton`, `searchTrigger`, `searchInput`, `documentTable`, and both `goto()` to the same URL. `DocumentsPage` is partially redundant.

**Recommendation:** Either remove `DocumentsPage` or make it the canonical owner of document-related interactions while `DashboardPage` handles only layout/navigation.

### Missing Base Page Class

Common patterns repeated across every page:
- `goto()` + `waitForLoadState('networkidle')`
- `expectLoaded()` with URL + heading assertions
- Error checking for 500/404 pages

**Recommendation:**
```typescript
abstract class BasePage {
  abstract readonly expectedUrlPattern: RegExp;
  abstract readonly expectedHeading: RegExp;

  async goto(path: string) {
    await this.page.goto(path);
    await this.page.waitForLoadState('networkidle');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(this.expectedUrlPattern);
    await expect(this.heading).toHaveText(this.expectedHeading);
  }
}
```

### SitesPage Uses Speculative Selectors

Multiple fallback selectors (`[data-testid="site-switcher"]`, `.site-selector`, `.site-dropdown`) suggest the actual DOM hasn't been verified. Tests silently skip when the switcher isn't found.

### Excessive `waitForTimeout()` in POM Methods

The `pickFromUploadModal()` method alone has **10 instances** of `waitForTimeout()` ranging from 300ms to 3000ms. These are the #1 source of flakiness and slowness.

**Replace with:**
```typescript
// Instead of:
await page.waitForTimeout(1500);
// Use:
await choices.first().waitFor({ state: 'visible', timeout: 5000 });
```

### Identical Workflow Button Selectors

In `selectors.ts`, six selectors share the exact same CSS:
```typescript
approveButton:        'button.btn.btn-sm.btn-default',
rejectButton:         'button.btn.btn-sm.btn-default',
changeRequestButton:  'button.btn.btn-sm.btn-default',
reviseButton:         'button.btn.btn-sm.btn-default',
archiveButton:        'button.btn.btn-sm.btn-default',
issueButton:          'button.btn.btn-sm.btn-default',
```

These are **indistinguishable** and unusable as-is. The `DashboardPage` works around this with `.filter({ hasText: ... })`, but the SEL constants give a false sense of specificity.

**Recommendation:** Either fix the selectors to include text filters, or remove them and use `.getByRole('button', { name: ... })` directly.

---

## 6. Fixtures & Dependency Injection

### Current State

`src/fixtures/index.ts` extends Playwright's `test` with:
- `loginPage`, `dashboardPage`, `documentsPage`, `sitesPage`, `navigationPage`
- `modal` (ModalComponent)
- `apiClient` (ApiClient with storage state reuse)
- `testFiles` (paths to PDF, image, large PDF, invalid EXE)

### Dead Code

| File | Export | Status |
|------|--------|--------|
| `auth.fixture.ts` | `testWithApi` | Never imported by any test |
| `test-data.fixture.ts` | `testWithData` | Never imported by any test |
| `test-data.fixture.ts` | `testData.searchQuery` | Hardcoded in tests instead |

**Recommendation:** Delete both files. Everything they provide is already in `index.ts`.

### Missing Fixtures

| Fixture | Purpose |
|---------|---------|
| `cleanupDocs` | Tracks document IDs created during tests, deletes them in teardown |
| `adminPage` | Separate auth context for admin-role operations |
| `readonlyPage` | Separate auth context for readonly-role verification |
| `testDocument` | Creates a document via API before test, deletes after |

### File Path Resolution

```typescript
// Current (CWD-dependent):
const fixtureDir = path.resolve('tests/fixtures/files');
// Better (project-relative):
const fixtureDir = path.resolve(__dirname, '../../tests/fixtures/files');
```

---

## 7. Helpers & Utilities

### `waits.ts` — Partially Useful

| Helper | Used? | Assessment |
|--------|-------|-----------|
| `waitForApi()` | No | Useful concept but never called |
| `waitForNetworkIdle()` | No | One-liner wrapper — no added value |
| `expectToast()` | Yes (1 test) | Good but selector includes non-existent `data-testid` |
| `waitForModal()` | Yes (5 tests) | Good |
| `confirmDialog()` | Yes (3 tests) | Good |

**Recommendation:** Remove `waitForNetworkIdle()`. Fix `expectToast()` selector. Add a missing helper:

```typescript
/** Wait for AngularJS digest cycle to complete */
async function waitForAngular(page: Page) {
  await page.evaluate(() => {
    return new Promise<void>((resolve) => {
      const ng = (window as any).angular;
      if (!ng) { resolve(); return; }
      const injector = ng.element(document.body).injector();
      if (!injector) { resolve(); return; }
      injector.get('$browser').notifyWhenNoOutstandingRequests(resolve);
    });
  });
}
```

This single helper would replace most `waitForTimeout()` calls in the project.

### `api-client.ts` — Placeholder Upload

```typescript
// Current (sends empty buffer):
buffer: Buffer.from('')
// Should read actual file:
buffer: fs.readFileSync(filePath)
```

Also missing: TypeScript return types, a response wrapper type, and retry logic.

### `selectors.ts` — Needs Cleanup

Good concept (centralized selectors), but:
- 6 identical button selectors (see POM section)
- No `data-testid` attributes (the AngularJS app doesn't have them)
- Some selectors are overly specific (`div.page-sidebar-wrapper div.page-sidebar.navbar-collapse.collapse ul.page-sidebar-menu`) — fragile against CSS changes

### Missing Helper: `safeIsVisible()`

The pattern `await locator.isVisible().catch(() => false)` appears **40+ times** across the codebase.

```typescript
// Add to waits.ts:
export async function safeIsVisible(locator: Locator): Promise<boolean> {
  return locator.isVisible().catch(() => false);
}
```

---

## 8. Test Quality & Coverage

### Coverage by Feature

| Feature Area | Test Files | Tests | Assessment |
|-------------|-----------|-------|-----------|
| Login/Logout | 2 | 8 | Good coverage |
| Dashboard Load | 1 | 8 | Good — includes performance check |
| Dashboard Navigation | 1 | 7 | Good |
| Document Upload | 2 | ~12 | Good — positive + negative |
| Document Search | 1 | 9 | Good — includes XSS, edge cases |
| Document Tables | 1 | 9 | Good |
| Document View/Download | 1 | 5 | Adequate |
| Document Lifecycle | 2 | ~24 | Very thorough |
| Workflow Tabs | 1 | ~30 | Excellent — parameterized |
| Workflow Actions | 1 | 9 | Good |
| State Transitions | 1 | ~10 | Good concept, relies on live data |
| Revision Cycle | 1 | ~8 | Good |
| Archive/Review/Feedback | 1 | ~12 | Good |
| Metadata Integrity | 1 | ~8 | Good — API vs UI consistency |
| Negative Workflows | 1 | ~8 | Good — double-submit, concurrent ops |
| Sidebar Navigation | 1 | 7 | Good |
| Breadcrumbs | 1 | 5 | Good |
| Site Switching | 1 | 4 | Adequate |

### Coverage Gaps

| Missing Area | Impact | Effort |
|-------------|--------|--------|
| **Accessibility testing** (axe-core) | High — legal compliance | Medium |
| **Multi-user role tests** (admin, readonly) | High — workflow accuracy | High |
| **Visual regression** (screenshot comparison) | Medium — UI drift detection | Low |
| **Mobile viewport testing** | Medium — responsive layout | Low |
| **Performance budgets** (beyond single check) | Medium — regression detection | Low |
| **Offline/network failure** | Low — edge case | Medium |
| **File size limit validation** | Low — `large-file.pdf` exists but untested | Low |
| **Internationalization** | Low — single-language app | Low |

### Anti-Patterns Found in Tests

#### 1. Tests That Can Never Fail

```typescript
// Count can never be negative — this always passes:
expect(count).toBeGreaterThanOrEqual(0);

// Silent pass when no data exists:
if (hasData) { /* real assertions */ }
// else: test passes with zero assertions
```

**Fix:** Add `test.skip(!hasData, 'reason')` or `expect(hasData).toBeTruthy()` to make the precondition explicit.

#### 2. Overly Broad Body Text Assertions

```typescript
await expect(page.locator('body')).not.toContainText(/error|500|404/i);
```

This fails if any document on the page contains the word "error" in its title. Use more specific selectors.

#### 3. Mutable Shared State in Serial Tests

```typescript
let uploadedDocTitle: string; // set in test #1, used in test #3
```

If test #1 fails, `uploadedDocTitle` is undefined and test #3 fails with a misleading error. Add a guard:

```typescript
test('Phase 3: ...', async () => {
  test.skip(!uploadedDocTitle, 'Phase 1 upload did not succeed');
  // ...
});
```

#### 4. `Date.now()` at Module Level

```typescript
const uploadTitle = `E2E-Advanced-${Date.now()}`; // evaluated at import time
```

In serial test suites, this means all tests share the same timestamp even if they run minutes apart. Move `Date.now()` inside the test body or into `beforeAll`.

#### 5. Duplicate Test Coverage

| Test | Appears In |
|------|-----------|
| Quick Approval without selection | `document-negative-workflows.spec.ts` AND `document-workflow-actions.spec.ts` |
| Upload form validation | `document-upload.spec.ts` AND `document-lifecycle-advanced.spec.ts` |
| Workflow tab traversal | `workflow-tabs.spec.ts` AND `document-lifecycle.spec.ts` |

**Recommendation:** Remove duplicates. Keep the more thorough version.

#### 6. Missing `expect.soft()` for Multi-Assertion Tests

Tests that check multiple independent conditions should use `expect.soft()` so all failures are reported, not just the first one:

```typescript
// Current:
expect(headerVisible).toBeTruthy();     // fails here
expect(tableVisible).toBeTruthy();      // never checked
expect(buttonVisible).toBeTruthy();     // never checked

// Better:
expect.soft(headerVisible).toBeTruthy();
expect.soft(tableVisible).toBeTruthy();
expect.soft(buttonVisible).toBeTruthy();
```

---

## 9. Data Management & Cleanup

### Current State: No Cleanup

Every test run creates documents with predictable prefixes:
- `E2E-Upload-*`
- `E2E-Lifecycle-*`
- `E2E-Verify-*`
- `E2E-Meta-*`
- `E2E-HappyPath-*`
- `E2E-Revision-*`
- `E2E-Advanced-*`

These are never deleted. The `ApiClient.deleteDocument()` method exists but is never called.

### Recommended Cleanup Strategy

**Option A: Global Teardown (recommended)**

```typescript
// src/global-teardown.ts
import { request } from '@playwright/test';

export default async function globalTeardown() {
  const baseUrl = process.env.BASE_URL || 'https://portalqa.isoquestonline.com';
  const context = await request.newContext({
    baseURL: baseUrl,
    storageState: '.auth/user.json',
  });

  // List and delete all E2E-created documents
  const response = await context.get(`${baseUrl}/api/.../documents?prefix=E2E-`);
  if (response.ok()) {
    const docs = await response.json();
    for (const doc of docs) {
      await context.delete(`${baseUrl}/api/documents/${doc.id}`);
    }
  }
  await context.dispose();
}
```

**Option B: Fixture-Based Cleanup**

```typescript
// In fixtures/index.ts:
cleanupDocs: async ({ apiClient }, use) => {
  const createdIds: string[] = [];
  await use({
    track(id: string) { createdIds.push(id); },
  });
  // Teardown: delete all tracked documents
  for (const id of createdIds) {
    await apiClient.deleteDocument(id).catch(() => {});
  }
},
```

### Test Data Factory

For tests that need specific preconditions (e.g., "a document in Approved state"), build a factory:

```typescript
class TestDataFactory {
  constructor(private apiClient: ApiClient) {}

  async createDraftDocument(title: string): Promise<string> { ... }
  async createApprovedDocument(title: string): Promise<string> { ... }
  async createArchivedDocument(title: string): Promise<string> { ... }
}
```

This eliminates dependency on QA environment state and makes tests deterministic.

---

## 10. Authentication Strategy

### Current State

- OIDC login against `stsqa.isoquestonline.com`
- Storage state saved to `.auth/user.json`
- Auth setup project runs first, all browser projects depend on it
- Single user: `isoadmin`

### What's Missing: Multi-User Support

Document workflows require **different actors**:
- Author creates/revises documents
- Approver approves/rejects
- Reviewer provides feedback
- Admin manages system settings
- Readonly user has view-only access

Currently, all tests run as `isoadmin`, which means:
- Cannot test that a readonly user **cannot** upload
- Cannot test the full approve flow (author submits → approver approves)
- Cannot verify permission boundaries

### Recommended Multi-User Architecture

```typescript
// playwright.config.ts
projects: [
  { name: 'auth-setup-admin',  testMatch: /auth\.setup\.admin\.ts/ },
  { name: 'auth-setup-author', testMatch: /auth\.setup\.author\.ts/ },
  {
    name: 'chromium',
    dependencies: ['auth-setup-admin', 'auth-setup-author'],
  },
],

// Fixtures:
adminPage: async ({ browser }, use) => {
  const ctx = await browser.newContext({ storageState: '.auth/admin.json' });
  const page = await ctx.newPage();
  await use(new DashboardPage(page));
  await ctx.close();
},
authorPage: async ({ browser }, use) => {
  const ctx = await browser.newContext({ storageState: '.auth/author.json' });
  const page = await ctx.newPage();
  await use(new DashboardPage(page));
  await ctx.close();
},
```

### Token Expiry Handling

Long test runs (3+ minutes) may outlive the session token. Add a guard:

```typescript
async ensureAuthenticated() {
  const response = await this.page.goto('/docuquest/sites/lawrence-qa/dashboard');
  if (this.page.url().includes('stsqa.isoquestonline.com')) {
    throw new Error('Session expired — re-authentication required');
  }
}
```

---

## 11. CI/CD Pipeline

### Current State (`.github/workflows/e2e.yml`)

- Triggers: push (main/develop), PRs (main), nightly cron (2 AM UTC), manual dispatch
- Lint + typecheck job as gate
- Matrix: chromium/firefox/webkit with `fail-fast: false`
- Artifacts: HTML reports (14d), test results (14d), traces (7d)
- GitHub Pages report deployment
- Secrets for credentials

### Issues

| Issue | Impact | Fix |
|-------|--------|-----|
| Firefox/WebKit projects don't exist in config | Tests silently fail | Add projects to config |
| No concurrency control | Parallel PRs cause state conflicts | Add `concurrency` group |
| No browser binary caching | ~60s extra install time per run | Cache `~/.cache/ms-playwright` |
| Nightly runs full suite without `@regression` filter | Longer than necessary | Add grep filter for cron |
| No failure notifications | Team misses broken builds | Add Slack/Teams webhook |

### Recommended Additions

```yaml
# Concurrency control — prevent parallel runs against same QA env
concurrency:
  group: e2e-${{ github.event_name }}
  cancel-in-progress: true

# Browser caching
- name: Cache Playwright browsers
  uses: actions/cache@v4
  with:
    path: ~/.cache/ms-playwright
    key: playwright-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
```

---

## 12. Reporting & Observability

### Current Reporters

| Reporter | Output | Purpose |
|----------|--------|---------|
| `html` | `playwright-report/` | Human browsing |
| `json` | `results/results.json` | Machine parsing |
| `junit` | `results/junit.xml` | CI integration |
| `github` (CI only) | Annotations | PR feedback |

### What's Missing

| Tool | Purpose | Effort |
|------|---------|--------|
| **Allure reporter** | Rich analytics, trends, categories | Low (`.gitignore` already lists `allure-results/`) |
| **CTRF reporter** | Standardized test results for notifications | Low |
| **Custom Slack reporter** | Real-time failure alerts | Medium |
| **Test history tracking** | Flakiness trends over time | Medium |

### Flakiness Detection

The project includes `scripts/flakiness-report.ts` with a 5% threshold — good practice. But it requires manual two-step execution. Integrate it into CI as an automatic step.

### Tracing Strategy

Currently traces are only captured on first retry. For debugging production issues, consider:
```typescript
trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
```

---

## 13. Environment Configuration

### Current State

```
config/
  env.qa.ts        # Defines QA_ENV with URLs, paths, credentials
  env.staging.ts   # Defines STAGING_ENV
  test-users.ts    # Defines TEST_USERS reading from env vars
```

### Critical Problem: These Files Are Never Imported

The hardcoded path `/docuquest/sites/lawrence-qa/dashboard` appears **14 times** across the codebase in:
- `LoginPage.goto()`
- `DashboardPage.goto()`
- `DocumentsPage.goto()`
- `auth.setup.ts`
- Multiple test files

Meanwhile, `config/env.qa.ts` defines `dashboardPath: '/docuquest/sites/lawrence-qa/dashboard'` that nothing uses.

### Recommended Approach

```typescript
// config/env.ts
const ENV_CONFIG = {
  qa: { ... },
  staging: { ... },
};

export const ENV = ENV_CONFIG[process.env.TEST_ENV || 'qa'];

// Usage everywhere:
import { ENV } from '../config/env';
await this.page.goto(ENV.dashboardPath);
```

This enables running against staging with a single change: `TEST_ENV=staging npx playwright test`.

### `test-users.ts` — Unused

Defines `standard`, `admin`, `readonly` user profiles but no test file imports them. Wire these into the multi-user auth strategy (see [Section 10](#10-authentication-strategy)).

---

## 14. Test Tagging Strategy

### Current Tags

| Tag | Meaning | Script |
|-----|---------|--------|
| `@smoke` | Fast sanity checks | `test:smoke` |
| `@critical` | Core business flows | `test:critical` |
| `@regression` | Full regression suite | `test:regression` |

Tags are embedded in `test.describe()` titles and filtered via `--grep`.

### What to Add

| Tag | Purpose |
|-----|---------|
| `@slow` | Tests with 120s+ timeouts — exclude from quick feedback loops |
| `@flaky` | Known flaky tests — quarantine while investigating |
| `@upload` | All tests that create documents — run cleanup after |
| `@api` | Tests that exercise API client — can run without browser |

### Playwright v1.42+ Tag API

Consider migrating from title-based tags to the native tag API:

```typescript
// Current:
test.describe('@regression @critical Document Lifecycle', () => { ... });

// Modern Playwright:
test('Upload document', { tag: ['@critical', '@upload'] }, async () => { ... });
```

This enables `--grep @critical --grep-invert @slow` for precise filtering.

---

## 15. Prioritized Recommendations

### P0 — Critical (Do This Week)

| # | Action | Files | Impact |
|---|--------|-------|--------|
| 1 | **Rotate credentials** and purge from git history | `.env`, `.auth/` | Security |
| 2 | **Add Firefox/WebKit projects** to config | `playwright.config.ts` | CI accuracy |
| 3 | **Implement test data cleanup** via globalTeardown | New: `src/global-teardown.ts` | Environment health |

### P1 — High Priority (This Sprint)

| # | Action | Files | Impact |
|---|--------|-------|--------|
| 4 | **Extract UploadModalComponent** from DashboardPage | `dashboard.page.ts`, new component | Maintainability |
| 5 | **Replace all `waitForTimeout()`** with explicit waits or `waitForAngular()` | All POMs and tests | Stability, speed |
| 6 | **Remove dead code**: unused fixtures, types, helpers | 6+ files | Clarity |
| 7 | **Use environment config** instead of hardcoded URLs | 14 locations | Flexibility |
| 8 | **Add multi-user auth** for role-based workflow tests | Auth setup, fixtures | Coverage accuracy |

### P2 — Medium Priority (Next Sprint)

| # | Action | Files | Impact |
|---|--------|-------|--------|
| 9 | **Add accessibility testing** with `@axe-core/playwright` | New test file | Compliance |
| 10 | **Add Prettier** for consistent formatting | `.prettierrc`, `package.json` | DX |
| 11 | **Fix identical button selectors** | `selectors.ts` | Reliability |
| 12 | **Add `expect.soft()`** for multi-assertion tests | Multiple test files | Debugging |
| 13 | **Add CI concurrency control** | `.github/workflows/e2e.yml` | Stability |
| 14 | **Use TypeScript path aliases** already configured | All imports | Readability |
| 15 | **Remove duplicate tests** across spec files | 3 test files | Maintenance |

### P3 — Nice to Have (Backlog)

| # | Action | Impact |
|---|--------|--------|
| 16 | Add Allure reporter for analytics | Observability |
| 17 | Add Slack/Teams CI notifications | Team awareness |
| 18 | Add visual regression testing | UI drift detection |
| 19 | Add mobile viewport project | Responsive coverage |
| 20 | Create `BasePage` abstract class | Code reuse |
| 21 | Add performance budget tests | Regression detection |
| 22 | Integrate flakiness report into CI | Automated quality tracking |

---

## Appendix: TypeScript Path Aliases (Configured but Unused)

`tsconfig.json` defines:
```json
{
  "paths": {
    "@pages/*": ["src/pages/*"],
    "@fixtures/*": ["src/fixtures/*"],
    "@helpers/*": ["src/helpers/*"],
    "@config/*": ["config/*"],
    "@mcp/*": ["src/mcp/*"]
  }
}
```

No file in the project uses them. All imports use relative paths like `../../src/fixtures`.

**To activate:** Ensure `tsconfig-paths` or Playwright's built-in resolution handles them, then migrate imports:
```typescript
// Before:
import { test, expect } from '../../src/fixtures';
// After:
import { test, expect } from '@fixtures/index';
```
