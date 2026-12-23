# DocuQuest E2E Test Suite

Playwright E2E tests for the IntellaQuest portal — **1,768 tests across 173 spec files** covering DocuQuest, PeopleQuest, System Setup, AuditQuest, PPAPQuest, PPRQuest, CIPQuest, EHSQuest, GageQuest, InspectionQuest, KnowledgeQuest, MOCQuest, PMQuest, ProjectQuest, RecordQuest, SupplierQuest, SurveyQuest, Permissions, Integration, and Visual Regression.
AngularJS frontend with .NET backend. QA environment at `https://qa-auto.intellaquest.com` (active as of 2026-04-30; `portalqa.isoquestonline.com` is decommissioned for testing).

## Project rules (read these for any test work)

Before writing or refactoring tests, consult `.claude/rules/`:
- `.claude/rules/authoring.md` — writing new specs (MUST / NEVER / ALWAYS)
- `.claude/rules/refactoring.md` — editing existing specs
- `.claude/rules/anti-patterns.md` — canonical blocklist (`/audit-spec` uses this)
- `.claude/rules/architecture.md` — fixtures, POM, path aliases, project deps

Slash commands: `/new-spec`, `/audit-spec`, `/triage`. Skills: `e2e-author`, `e2e-refactor` auto-activate.

## Commands

```bash
# Lint & type check (run after every change)
npm run lint
npm run typecheck

# Run all tests (parallel: 8 workers, ~1.5h)
npx playwright test

# Fast iteration (skip pre-cleanup for faster startup)
SKIP_CLEANUP=1 npx playwright test

# Smoke only (~5 min)
npx playwright test --grep @critical

# Run by module
# DocuQuest is split into 3 parallel projects (workflow / isolated / shared).
# Pass all three to run the full DQ suite.
npx playwright test --project=docuquest-workflow --project=docuquest-isolated --project=docuquest-shared
npx playwright test --project=peoplequest
npx playwright test --project=system-setup
npx playwright test --project=auditquest
npx playwright test --project=ppapquest
npx playwright test --project=integration

# Run by tag (cross-cutting — replaces smoke/e2e/regression directories)
npx playwright test --grep @critical
npx playwright test --grep @smoke
npx playwright test --grep @regression

# Run a single file — pick the project that contains it
# (dq-lifecycle, dq-workflow → workflow; dq-upload, dq-negative-validation,
#  dq-security, dq-role-boundaries → isolated; dq-detail, dq-sticky-notes,
#  dq-search, dq-frontpage, dq-auth → shared)
npx playwright test tests/docuquest/dq-lifecycle.spec.ts --project=docuquest-workflow

# Run with dependencies (auto-resolved — setup projects run automatically)
npx playwright test --project=docuquest-workflow

# Debug / headed
npx playwright test --debug
npx playwright test --headed

# Reports
npm run report                    # HTML report
npm run allure:generate && npm run allure:open
```

## Architecture

### Project Dependency Chain
```
auth-setup (OIDC login → .auth/user.json, .auth/admin.json)
    ↓
data-seed (UI-based upload — NOT REST API) → docuquest / peoplequest / integration
    ↓ (from auth-setup directly)
system-setup, auditquest, ppapquest
```

### Path Aliases (tsconfig)
- `@pages/*` → `src/pages/*`
- `@fixtures/*` → `src/fixtures/*`
- `@helpers/*` → `src/helpers/*`
- `@flows/*` → `src/flows/*`
- `@config/*` → `config/*`
- `@src-types/*` → `src/types/*`

### Key Files
| File | Purpose |
|------|---------|
| `playwright.config.ts` | Projects, timeouts, reporters, base URL |
| `src/fixtures/index.ts` | All test fixtures (page objects, API clients, test files) |
| `src/helpers/selectors.ts` | Centralized CSS selectors (`SEL.*`) |
| `src/helpers/waits.ts` | `waitForAngular`, `dismissWhatsNewModal`, `safeIsVisible`, `expectToast` |
| `src/helpers/api-client.ts` | API client for seeding/cleanup |
| `src/helpers/test-data-factory.ts` | Creates documents in specific workflow states |
| `src/helpers/ui-select.ts` | AngularJS ui-select dropdown interaction |
| `src/flows/dq-document.flow.ts` | DocuQuest business flows: upload, submit, approve, poll-out-of-draft |
| `src/types/index.ts` | Shared types: `WorkflowStatus`, `WORKFLOW_TABS`, etc. |
| `src/pages/base.page.ts` | Abstract base with `goto()`, `expectLoaded()` |
| `src/reporters/history-reporter.ts` | Append-only JSONL run history for flake/reliability analysis |
| `src/reporters/classify-failure.ts` | Shared failure-category classifier (env-network / env-data / timeout-action / assertion / other) |
| `scripts/reliability-report.ts` | Aggregate `results/test-history.jsonl` → flake scores, p95 durations, retry counts |
| `config/env.qa.ts` | QA environment URLs and paths |
| `config/timeouts.ts` | Named timeout constants |
| `config/test-users.ts` | Role-based user profiles from env vars |

## Test Structure

Flat by feature — no smoke/e2e/regression subdirectories. Test level is indicated by tags in describe blocks.

**1,768 tests · 173 spec files** (run `grep -r "^\s*test(" tests/ --include="*.spec.ts" -l | xargs grep -c "^\s*test(" | awk -F: '{s+=$2} END {print s}'` to recount).

```
tests/
├── setup/                              # Auth + data seed (3 files)
├── fixtures/files/                     # test-document.pdf, etc.
│
├── docuquest/                          # 16 files · 363 tests
│   ├── dq-auth.spec.ts                 # Login, session, user profile (10)
│   ├── dq-security.spec.ts             # XSS, SQL injection, perms, double-submit (9)
│   ├── dq-upload.spec.ts               # Upload, drag-drop, file types, validation (38)
│   ├── dq-search.spec.ts               # Search, advanced search, edge cases (27)
│   ├── dq-detail.spec.ts               # Detail page: control center, metadata, licensing, QR, share, preview, download (69)
│   ├── dq-workflow.spec.ts             # State machine, batch ops, tabs, multi-user, double-rejection (56)
│   ├── dq-lifecycle.spec.ts            # Full lifecycle, revision, periodic review, feedback, archive, follow, roles (86)
│   ├── dq-frontpage.spec.ts            # FrontPage / public document landing (17)
│   ├── dq-dashboard-interactions.spec.ts  # Dashboard tab/filter interactions (13)
│   ├── dq-sticky-notes.spec.ts         # Sticky notes CRUD (8)
│   ├── dq-notifications.spec.ts        # Notification bell + panel (7)
│   ├── dq-negative-validation.spec.ts  # Negative/boundary validation (12)
│   └── dq-role-boundaries.spec.ts      # Role-based action gating (7)
│
├── peoplequest/                        # 12 files · 283 tests
│   ├── pq-dashboard.spec.ts            # Dashboard, navigation, views, accessibility (46)
│   ├── pq-training.spec.ts             # Training lifecycle, competence, effectiveness (70)
│   ├── pq-requirements.spec.ts         # Job-Course linkage, person-job training, compliance (55)
│   ├── pq-reports.spec.ts              # Reports page structure, drill-down, export, validation (35)
│   ├── pq-entity-crud.spec.ts          # CRUD for Jobs/Courses/People/Tests + persistent + round-trip (25)
│   ├── pq-document-tab.spec.ts         # DQ↔PQ document linkage (7)
│   ├── pq-system-controls.spec.ts      # PQ system controls (13)
│   ├── pq-person-compliance.spec.ts    # Person-level compliance indicators (9)
│   ├── pq-negative-validation.spec.ts  # Negative validation (11)
│   └── pq-role-boundaries.spec.ts      # Role-based action gating (7)
│
├── system-setup/                       # 11 files · 132 tests
│   ├── ss-admin-lifecycle.spec.ts      # Gold standard: Dept → Profile → Site → Process (13)
│   ├── ss-entity-crud.spec.ts          # Entity CRUD (20)
│   ├── ss-sc-crud.spec.ts              # System Controls CRUD (28)
│   ├── ss-sc-tables.spec.ts            # System Controls table structure (4)
│   ├── ss-roles-settings.spec.ts       # Roles & settings (11)
│   ├── ss-business-logic.spec.ts       # Business logic validations (13)
│   ├── ss-personnel-membership.spec.ts # Personnel membership flow (18)
│   ├── ss-user-profile-assignment.spec.ts  # User-profile assignment (10)
│   ├── ss-negative-validation.spec.ts  # Negative validation (10)
│   └── ss-concurrency.spec.ts          # Concurrent-edit safety (4)
│
├── auditquest/                         # 13 files · 182 tests
│   ├── aq-dashboard.spec.ts (13)
│   ├── aq-audit-lifecycle.spec.ts (25)
│   ├── aq-schedule-findings.spec.ts (19)
│   ├── aq-crud.spec.ts (24)
│   ├── aq-system-controls.spec.ts (17)
│   ├── aq-findings-crud.spec.ts (16)
│   ├── aq-corrective-actions.spec.ts (8)
│   ├── aq-certifications-reports.spec.ts (15)
│   ├── aq-full-workflow.spec.ts (7)
│   ├── aq-deep-validation.spec.ts (14)
│   ├── aq-negative-validation.spec.ts (11)
│   ├── aq-role-boundaries.spec.ts (6)
│   └── aq-workflow-violations.spec.ts (7)
│
├── ppapquest/                          # 8 files · 66 tests
│   ├── ppap-01-lifecycle.spec.ts (12)
│   ├── ppap-02-dashboard.spec.ts (10)
│   ├── ppap-03-detail-features.spec.ts (8)
│   ├── ppap-04-edge-cases.spec.ts (4)
│   ├── ppap-05-system-controls.spec.ts (15)
│   ├── ppap-06-attachments.spec.ts (4)
│   ├── ppap-negative-validation.spec.ts (7)
│   └── ppap-role-boundaries.spec.ts (6)
│
├── pprquest/                           # 6 files · 64 tests
│   ├── ppr-01-lifecycle.spec.ts (13)
│   ├── ppr-02-dashboard.spec.ts (10)
│   ├── ppr-03-detail-features.spec.ts (10)
│   ├── ppr-04-business-logic.spec.ts (6)
│   ├── ppr-05-system-controls.spec.ts (15)
│   └── ppr-06-corrective-actions.spec.ts (10)
│
├── cipquest/                           # 5 files · 38 tests
├── ehsquest/                           # 6 files · 47 tests
├── gagequest/                          # 7 files · 53 tests
├── inspectionquest/                    # 6 files · 34 tests
├── knowledgequest/                     # 6 files · 47 tests
├── mocquest/                           # 6 files · 44 tests
├── pmquest/                            # 6 files · 41 tests
├── projectquest/                       # 6 files · 41 tests
├── recordquest/                        # 6 files · 45 tests
├── supplierquest/                      # 6 files · 51 tests
├── surveyquest/                        # 6 files · 41 tests
│
├── permissions/                        # 17 files · 112 tests
│   # One file per module: <module>-permissions.spec.ts
│
├── integration/                        # 7 files · 55 tests
│   ├── cross-module.spec.ts (11)
│   ├── deep-integration.spec.ts (12)
│   ├── quality-manager-daily-workflow.spec.ts (10)
│   ├── safety-operations-workflow.spec.ts (8)
│   └── newer-modules-session.spec.ts (12)
│
└── visual-regression/                  # 17 files · 29 tests
    # One vr-<module>.spec.ts per module (4 snapshot assertions each)
```

Tags: `@critical`, `@regression`, `@smoke`, `@e2e` in describe block names. Serial suites use `test.describe.configure({ mode: 'serial' })`.

## Code Conventions

### Page Object Model
All page objects extend `BasePage` with `expectedUrlPattern`, `expectedHeading`, `goto()`, `expectLoaded()`.

### Writing Tests
- Import fixtures from `@fixtures/index` (NOT `@playwright/test` directly)
- Use `test.setTimeout(TIMEOUTS.lifecycle)` for long flows
- Use `waitForAngular(page)` after user interactions
- Use `page.waitForLoadState('networkidle')` after navigation
- Use `safeIsVisible(locator, timeout)` for conditional checks (never throws)
- Use `expectToast(page, /success/i)` to verify toast notifications
- Unique titles: `` `E2E-${prefix}-${Date.now()}` ``
- Cleanup in `test.afterAll()` via `ApiClient.deleteDocument()`

### Data Tables
- Use `DataTableComponent` for ng-table interaction
- `hasData()` is reliable; `getTableRowCount()` has a false-zero bug
- `expectRowWithText(title)` for assertions, `clickRowByText(title)` for navigation

### AngularJS-Specific
- ui-select dropdowns: use `selectFromUiSelect(page, label, value)` from `@helpers/ui-select`
- The `angularReady` auto-fixture waits for AngularJS digest on every page load
- PQ sidebar uses expandable sub-menus: use `navigateToSubMenu(parent, child)`
- PQ pages show "What's new" modal on navigation: use `dismissWhatsNewModal(page)`

### Approval Workflow Fallback
QA document profiles may not have approval workflows configured. Tests use a fallback pattern:
- `documentDetailPage.submitOrIssue()` returns `'submitted' | 'issued'`
- Branch downstream assertions based on which path was taken
- Skip approval-specific tests with `test.skip(path === 'issued', 'reason')`
- `TestDataFactory.createApprovedDocument()` falls back to `issueDocument()` automatically

### Data Seeding
- API endpoints are .NET RPC — speculative REST calls fail with 404
- Data seed uses browser-based UI upload (NOT API)
- `TestDataFactory` tracks created IDs for cleanup
- `ApiClient` methods: `uploadDocument`, `submitForApproval`, `approveDocument`, `issueDocument`, `archiveDocument`, etc.

## Style

- TypeScript strict mode, no `any`
- Single quotes, trailing commas, 100 char print width
- Unused params prefixed with `_`
- CSS selectors centralized in `SEL` object (`src/helpers/selectors.ts`)
- Locator order for new/edited code: `getByRole` → `getByLabel` / `getByPlaceholder` → `getByText` → stable `data-*` attribute → `SEL.*` CSS. No XPath

## Environment Variables

```env
BASE_URL=https://portalqa.isoquestonline.com
DQ_USERNAME=...
DQ_PASSWORD=...
DQ_ADMIN_USERNAME=...        # optional, falls back to DQ_*
DQ_ADMIN_PASSWORD=...
PQ_USERNAME=...              # optional, falls back to DQ_*
SS_ADMIN_USERNAME=...
TEST_ENV=qa                  # qa | staging
```

## DO NOT

- Do not write tests for: Multisite Test Environment, US, Lessons Learned, What's new, Join Our Community, Help Center links
- Do not use REST API for data seeding (it's .NET RPC, returns 404)
- Do not use `getTableRowCount()` for reliability checks (use `hasData()`)
- Do not import from `@playwright/test` in test files (use `@fixtures/index`)
- Do not hard-code "Submit for Approval" availability (use `submitOrIssue()` fallback)


#When you add new tests, just run npm run number-tests and the script will renumber the entire file to keep the sequence clean.