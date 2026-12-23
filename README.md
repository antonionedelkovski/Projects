# DocuQuest E2E Automation Suite

Playwright-based end-to-end test suite for the **IntellaQuest Portal** — covering **DocuQuest**, **PeopleQuest**, and **System Setup** modules.

**Target Environment:** `https://portalqa.isoquestonline.com` (QA)
**Site:** `lawrence-qa`
**Tech Stack:** AngularJS frontend + .NET backend

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Environment Variables](#environment-variables)
- [Running Tests](#running-tests)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Test Projects & Dependency Chain](#test-projects--dependency-chain)
- [Page Object Model](#page-object-model)
- [Components](#components)
- [Helpers & Utilities](#helpers--utilities)
- [Fixtures](#fixtures)
- [Test Coverage](#test-coverage)
- [Test Tags](#test-tags)
- [CI/CD Pipeline](#cicd-pipeline)
- [Reporting](#reporting)
- [Writing New Tests](#writing-new-tests)
- [Known Patterns & Gotchas](#known-patterns--gotchas)
- [Flakiness Detection](#flakiness-detection)
- [MCP Integration](#mcp-integration)
- [Onboarding Checklist](#onboarding-checklist)

---

## Prerequisites

- **Node.js** >= 22 (latest 22.x, 24.x or 26.x)
- **npm** >= 10

## Setup

```bash
git clone <repo-url>
cd docuquest-e2e
npm ci
npx playwright install --with-deps chromium
```

To update Playwright, run `npm install -D @playwright/test@latest`, then the install command above.

## Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

| Variable             | Description                                 | Required |
| -------------------- | ------------------------------------------- | -------- |
| `BASE_URL`           | Application base URL (default: QA portal)   | Yes      |
| `DQ_USERNAME`        | Login username for QA environment            | Yes      |
| `DQ_PASSWORD`        | Login password for QA environment            | Yes      |
| `DQ_ADMIN_USERNAME`  | Admin user for admin-level tests             | Optional |
| `DQ_ADMIN_PASSWORD`  | Admin password                               | Optional |
| `TEST_ENV`           | Environment selector (`qa` or `staging`)     | Optional |

**Never commit `.env` — it is in `.gitignore`.**

---

## Running Tests

### By Module

```bash
# All tests (runs full dependency chain)
npx playwright test

# DocuQuest only
npm run test:chromium

# PeopleQuest only
npm run test:peoplequest

# System Setup only
npm run test:system-setup

# Integration (cross-app) tests
npm run test:integration
```

### By Test Level

```bash
# Smoke tests — core happy paths
npm run test:smoke

# Critical path — P0 flows
npm run test:critical

# Full regression
npm run test:regression
```

### By Tag (grep)

```bash
npx playwright test --grep @smoke
npx playwright test --grep @critical
npx playwright test --grep @regression
npx playwright test --grep @security
npx playwright test --grep @resilience
npx playwright test --grep-invert @regression   # skip slow tests
```

### Debug & Development

```bash
# Headed mode (see the browser)
npm run test:headed

# Debug mode (step through with inspector)
npm run test:debug

# Interactive UI mode
npm run test:ui

# Codegen (record actions, or use "Pick locator" to get a resilient locator)
npm run codegen -- https://qa-auto.intellaquest.com
npm run codegen:auth   # already signed in; needs .auth/user.json from auth-setup
```

Codegen output is a starting point: move it into page objects and add assertions before committing.

---

## Project Structure

```
docuquest-e2e/
├── .github/
│   └── workflows/
│       └── e2e.yml                    CI/CD pipeline
├── config/
│   ├── env.ts                         Environment selector (qa/staging)
│   ├── env.qa.ts                      QA environment URLs & paths
│   ├── env.staging.ts                 Staging environment URLs & paths
│   ├── test-users.ts                  User profile definitions
│   └── timeouts.ts                    Timeout constants
├── src/
│   ├── fixtures/
│   │   ├── index.ts                   Custom Playwright fixtures (all page objects)
│   │   └── api.ts                     API context factory
│   ├── helpers/
│   │   ├── waits.ts                   Wait utilities (Angular, modals, toasts)
│   │   ├── selectors.ts              Centralized CSS selector constants
│   │   ├── locator-utils.ts          DOM text/attribute extraction
│   │   ├── api-client.ts             REST API client for setup/teardown
│   │   ├── api-monitor.ts            Network traffic capture & inspection
│   │   └── test-data-factory.ts      Document precondition factory
│   ├── pages/
│   │   ├── base.page.ts              Abstract base for all pages
│   │   ├── crud-base.page.ts         Abstract base for CRUD pages
│   │   ├── login.page.ts             OIDC login page
│   │   ├── navigation.page.ts        Sidebar & breadcrumb navigation
│   │   ├── components/
│   │   │   ├── base-modal.component.ts
│   │   │   ├── modal.component.ts
│   │   │   ├── data-table.component.ts
│   │   │   ├── sidebar.component.ts
│   │   │   ├── header.component.ts
│   │   │   ├── upload-modal.component.ts
│   │   │   ├── workflow-tabs.component.ts
│   │   │   ├── advanced-search.component.ts
│   │   │   ├── revision-history.component.ts
│   │   │   ├── document-control-center.component.ts
│   │   │   └── qr-code-modal.component.ts
│   │   ├── docuquest/
│   │   │   ├── dashboard.page.ts       Main DQ dashboard
│   │   │   ├── documents.page.ts       Document list & search
│   │   │   ├── document-detail.page.ts Document detail & workflow actions
│   │   │   ├── frontpage.page.ts       Public bulletin board
│   │   │   └── sites.page.ts           Site switching
│   │   ├── peoplequest/
│   │   │   ├── pq-dashboard.page.ts    PQ dashboard
│   │   │   ├── pq-navigation.page.ts   PQ sidebar with sub-menus
│   │   │   ├── pq-jobs.page.ts         Jobs management
│   │   │   ├── pq-people.page.ts       People management
│   │   │   ├── pq-courses.page.ts      Course management
│   │   │   ├── pq-training-records.page.ts Training records
│   │   │   ├── pq-tests.page.ts        Test/exam management
│   │   │   └── pq-reports.page.ts      Reports & export
│   │   └── system-setup/
│   │       ├── ss-dashboard.page.ts    SS dashboard
│   │       ├── ss-navigation.page.ts   SS sidebar navigation
│   │       ├── ss-users.page.ts        User management
│   │       ├── ss-roles.page.ts        Role configuration
│   │       ├── ss-departments.page.ts  Department setup
│   │       ├── ss-sites.page.ts        Site configuration
│   │       ├── ss-settings.page.ts     Global/site settings
│   │       ├── ss-email-settings.page.ts Email configuration
│   │       ├── ss-workflows.page.ts    Workflow definitions
│   │       ├── ss-document-types.page.ts Document type setup
│   │       └── ss-audit-log.page.ts    Audit log viewer
│   └── types/                          TypeScript interfaces
├── tests/
│   ├── setup/
│   │   ├── auth.setup.ts              OIDC authentication (user + admin)
│   │   └── data-seed.setup.ts         Upload test documents via UI
│   ├── fixtures/
│   │   └── files/
│   │       └── test-document.pdf      Test file for upload
│   ├── docuquest/
│   │   ├── smoke/                     Core happy-path tests
│   │   ├── regression/                Full coverage tests
│   │   └── e2e/                       Multi-step workflow tests
│   ├── peoplequest/
│   │   ├── smoke/                     PQ core tests
│   │   ├── regression/                PQ full coverage
│   │   └── e2e/                       PQ lifecycle & integration
│   ├── system-setup/
│   │   ├── smoke/                     SS core tests
│   │   ├── regression/                SS full coverage
│   │   └── e2e/                       SS lifecycle & integration
│   └── integration/
│       └── docuquest-peoplequest.spec.ts Cross-app tests
├── .test-data/
│   └── seeded.json                    Generated seed metadata (gitignored)
├── .auth/
│   ├── user.json                      Standard user storage state (gitignored)
│   └── admin.json                     Admin user storage state (gitignored)
├── playwright.config.ts
├── tsconfig.json
├── package.json
├── AUDIT.md
└── docs/
    └── mcp-integration.md
```

---

## Architecture

### High-Level Flow

```
  ┌──────────────┐
  │  auth-setup  │   Authenticates via OIDC, saves storage state
  └──────┬───────┘
         │
  ┌──────▼───────┐
  │  data-seed   │   Uploads 3 test documents via browser UI
  └──────┬───────┘
         │
   ┌─────┼──────────────┬────────────────┐
   │     │              │                │
┌──▼──┐ ┌▼──────────┐ ┌▼─────────────┐ ┌▼───────────┐
│ DQ  │ │    PQ     │ │ System Setup │ │Integration │
│Tests│ │   Tests   │ │    Tests     │ │   Tests    │
└─────┘ └───────────┘ └──────────────┘ └────────────┘
```

### Application Under Test

The IntellaQuest portal is an AngularJS single-page application with a .NET backend, consisting of three main modules:

| Module        | URL Path           | Purpose                                |
| ------------- | ------------------ | -------------------------------------- |
| DocuQuest     | `/docuquest/`      | Document management & approval workflows |
| PeopleQuest   | `/peoplequest/`    | HR training, jobs, people, courses     |
| System Setup  | `/isoquest/`       | Admin configuration (users, roles, departments) |

All three modules share a common OIDC authentication provider at `https://stsqa.isoquestonline.com`.

---

## Test Projects & Dependency Chain

Defined in `playwright.config.ts`, the test execution follows a strict dependency chain:

| Project        | Depends On   | Workers | Tests Directory          | Storage State         |
| -------------- | ------------ | ------- | ----------------------- | -------------------- |
| `auth-setup`   | —            | 1       | `tests/setup/auth.setup.ts` | Produces `.auth/user.json`, `.auth/admin.json` |
| `data-seed`    | auth-setup   | 1       | `tests/setup/data-seed.setup.ts` | Uses `.auth/user.json` |
| `docuquest`    | data-seed    | 3       | `tests/docuquest/`      | `.auth/user.json`    |
| `peoplequest`  | data-seed    | 3       | `tests/peoplequest/`    | `.auth/user.json`    |
| `system-setup` | data-seed    | 3       | `tests/system-setup/`   | `.auth/user.json`    |
| `integration`  | data-seed    | 1       | `tests/integration/`    | `.auth/user.json`    |

### Global Configuration

| Setting             | Value                     |
| ------------------- | ------------------------- |
| Test timeout        | 60 seconds                |
| Action timeout      | 15 seconds                |
| Navigation timeout  | 90 seconds                |
| Retries             | 2 (CI) / 1 (local)       |
| Workers             | 50% CPU (CI) / 3 (local) |
| `fullyParallel`     | `false`                   |
| Traces              | Retained on first retry   |
| Screenshots         | On failure only           |
| Video               | Retained on failure       |

---

## Page Object Model

### Class Hierarchy

```
BasePage (abstract)
├── goto(path?)
├── expectLoaded()
│
├── CrudBasePage (abstract) — extends BasePage
│   ├── search(query)
│   ├── clickAdd() / fillForm(fields) / clickSave() / clickDelete()
│   ├── saveAndExpectSuccess() / deleteAndExpectSuccess()
│   ├── getFieldValue(label)
│   └── get dataTable → DataTableComponent
│   │
│   ├── PqJobsPage
│   ├── PqPeoplePage
│   ├── PqCoursesPage
│   ├── PqTestsPage
│   ├── PqTrainingRecordsPage
│   ├── SsUsersPage
│   ├── SsRolesPage
│   ├── SsDepartmentsPage
│   ├── SsSitesPage
│   ├── SsDocumentTypesPage
│   ├── SsWorkflowsPage
│   ├── SsEmailSettingsPage
│   └── SsAuditLogPage
│
├── DashboardPage
├── DocumentDetailPage
├── FrontpagePage
├── DocumentsPage
├── SitesPage
├── LoginPage
├── NavigationPage
├── PqDashboardPage
├── PqNavigationPage
├── PqReportsPage
├── SsDashboardPage
├── SsNavigationPage
└── SsSettingsPage
```

### BasePage

All page objects extend `BasePage`, which provides:

- `page` — Playwright `Page` instance
- `expectedUrlPattern` — RegExp to validate URL after navigation
- `expectedHeading` — RegExp to validate page heading
- `goto(path?)` — Navigate with `domcontentloaded` wait
- `expectLoaded()` — Assert URL + heading visible

### CrudBasePage

Extends `BasePage` for standard CRUD entity pages. Provides shared selectors and methods:

- **Selectors:** heading, breadcrumbs, searchInput, addButton, saveButton, cancelButton, deleteButton
- **Actions:** `search()`, `clickAdd()`, `fillForm()`, `clickSave()`, `clickDelete()`
- **Convenience:** `saveAndExpectSuccess()`, `deleteAndExpectSuccess()` (action + toast verification)
- **Data:** `get dataTable` returns a `DataTableComponent` wrapping the page's ng-table

---

## Components

Reusable UI component objects scoped to a container locator:

### DataTableComponent (`data-table.component.ts`)

Wraps `ng-table` elements. Key methods:

| Method                   | Description                                                |
| ------------------------ | ---------------------------------------------------------- |
| `getColumnHeaders()`     | Returns array of header text values                        |
| `getRowCount()`          | Count all `<tr>` in tbody (may include placeholder rows)   |
| `getDataRowCount()`      | Count rows excluding colspan placeholders                  |
| `hasData()`              | Reliable check — waits 5s, checks for "no records" text    |
| `clickFirstRow()`        | Click first data row                                       |
| `clickRowByText(text)`   | Click row containing specific text                         |
| `expectRowWithText()`    | Assert a row with text exists                              |
| `expectNoRowWithText()`  | Assert no row with text exists                             |
| `getAllFirstColumnTexts()`| Get text from first column of each row                    |

> **Important:** Use `hasData()` over `getRowCount()`. The row count method has a false-zero bug when any row contains a `td[colspan]` placeholder.

### WorkflowTabsComponent (`workflow-tabs.component.ts`)

Manages the 6 workflow status tabs on the DocuQuest dashboard:

| Tab                 | Description                          |
| ------------------- | ------------------------------------ |
| Approvals           | Documents pending approval (default) |
| Change Requests     | Rejected documents needing revision  |
| Pending Revision    | Documents under active revision      |
| Archive Approvals   | Documents pending archival           |
| Periodic Review     | Documents due for periodic review    |
| Feedback Requests   | Documents with pending feedback      |

Key methods: `switchTo(tabName)`, `getTabCount(tabName)`, `getAllTabCounts()`, `isDocumentInTab()`, `expectDocumentInTab()`, `verifyDocumentMovedBetweenTabs()`

### UploadModalComponent (`upload-modal.component.ts`)

Handles the document upload form with dependent dropdowns:

- `fillAndSubmit(filePath, options?)` — Fill all fields and submit
- Handles `ui-select` pickers via `pickFromModal()` with retry strategy
- Supports field skipping via options object
- Manages dependent dropdown chain: Document Profile → Document Type

### SidebarComponent (`sidebar.component.ts`)

- `navigateTo(linkText)` — Click sidebar link
- `navigateToSubMenu(parent, child)` — Expand parent menu, click child (required for PQ and SS)
- `hasLink(text)` / `getLinkTexts()` — Query available links
- `collapse()` / `expand()` / `getActiveLink()`

### HeaderComponent (`header.component.ts`)

- `getUsername()` — Get displayed username
- `openUserMenu()` / `logout()`
- `openNotifications()`
- `switchLanguage()` / `getCurrentLanguage()` / `getAvailableLanguages()`

### Other Components

| Component                      | Purpose                                      |
| ------------------------------ | -------------------------------------------- |
| `BaseModalComponent`           | Abstract modal base (visible/hidden/confirm/cancel) |
| `ModalComponent`               | Generic modal wrapper                        |
| `AdvancedSearchComponent`      | Metadata search with field filters           |
| `RevisionHistoryComponent`     | Revision list tab on document detail         |
| `DocumentControlCenterComponent`| Document metadata section viewer            |
| `QrCodeModalComponent`         | QR code generation and download modal        |

---

## Helpers & Utilities

### waits.ts — Wait Utilities

| Function                    | Description                                                  |
| --------------------------- | ------------------------------------------------------------ |
| `waitForAngular(page)`      | Wait for AngularJS `$browser.notifyWhenNoOutstandingRequests()` — the primary wait strategy for this app |
| `waitForApi(page, url, method)` | Wait for a specific API response by URL pattern and HTTP method |
| `expectToast(page, pattern, timeout?)` | Assert toast notification matching pattern appears (default 10s) |
| `waitForModal(page, selector?, timeout?)` | Wait for dialog/modal to appear (default 10s) |
| `confirmDialog(page)`       | Click the confirm button in an active dialog                 |
| `safeIsVisible(locator, timeout?)` | Non-throwing visibility check — returns `false` instead of throwing |
| `dismissWhatsNewModal(page)` | Three-strategy PQ modal dismissal: button click → Escape → JS force-hide |

### selectors.ts — CSS Selector Constants

Centralized constants organized by area:

- **Layout:** sidebar, header, breadcrumbs, pagination
- **Auth:** login form fields
- **Workflow:** tabs, action buttons, modals
- **DocuQuest:** tables, search, upload, documents, revisions, QR codes, sticky notes
- **PeopleQuest:** filters, status badges, reports
- **System Setup:** form sections, permissions, toggles

### api-client.ts — REST API Client

Provides programmatic document management for test setup/teardown:

- **Document CRUD:** `uploadDocument()`, `deleteDocument()`, `getDocument()`, `listDocuments()`
- **Workflow:** `submitForApproval()`, `approveDocument()`, `requestChanges()`, `archiveDocument()`, `rejectDocument()`
- **Advanced:** `requestPeriodicReview()`, `requestFeedback()`, `submitChangeRequest()`, `acceptChangeRequest()`
- **History:** `getRevisionHistory()`, `getPeriodicReviewHistory()`, `getApprovalHistory()`

> **Note:** The actual .NET backend uses RPC-style endpoints (`POST /DocuQuest/api/sites/{site}/{Controller}/{Action}`), not REST. Some API client methods may return 404. Data seeding uses browser UI instead.

### api-monitor.ts — Network Traffic Capture

Attaches to a page to capture XHR/fetch responses:

- `startMonitoring(page)` / `stopMonitoring()`
- `getCallsMatching(pattern)` / `getCallsSince(timestamp)`
- `hasSuccessfulCall(pattern)` — Check for 2xx responses
- `logAll()` / `clear()`

### test-data-factory.ts — Document Precondition Factory

Creates documents in specific workflow states for test preconditions:

- `createDraftDocument()`, `createSubmittedDocument()`, `createApprovedDocument()`
- `createArchivedDocument()`, `createDocumentWithChangeRequest()`
- `createDocumentUnderPeriodicReview()`, `createDocumentWithFeedbackRequest()`
- `cleanup()` — Deletes all tracked documents
- Title format: `E2E-{prefix}-{timestamp}-{randomString}`

### locator-utils.ts — DOM Extraction Helpers

- `getTextContents(locator)` — Extract trimmed text from multiple elements
- `getAttributes(locator, attr)` — Extract attribute values
- `getFieldValue(page, label)` — Multi-strategy field value retrieval (table, definition list, label-based, bold-text)

---

## Fixtures

Custom fixtures are defined in `src/fixtures/index.ts` and extend the Playwright `test` object. Import from fixtures, not directly from `@playwright/test`:

```typescript
import { test, expect } from '../../src/fixtures';
```

### Page Object Fixtures

| Fixture              | Type                     | Module       |
| -------------------- | ------------------------ | ------------ |
| `loginPage`          | `LoginPage`              | Shared       |
| `dashboardPage`      | `DashboardPage`          | DocuQuest    |
| `documentsPage`      | `DocumentsPage`          | DocuQuest    |
| `sitesPage`          | `SitesPage`              | DocuQuest    |
| `navigationPage`     | `NavigationPage`         | DocuQuest    |
| `modal`              | `ModalComponent`         | Shared       |
| `pqDashboardPage`    | `PqDashboardPage`        | PeopleQuest  |
| `pqJobsPage`         | `PqJobsPage`             | PeopleQuest  |
| `pqPeoplePage`       | `PqPeoplePage`           | PeopleQuest  |
| `pqTrainingRecordsPage` | `PqTrainingRecordsPage` | PeopleQuest |
| `pqCoursesPage`      | `PqCoursesPage`          | PeopleQuest  |
| `pqTestsPage`        | `PqTestsPage`            | PeopleQuest  |
| `pqReportsPage`      | `PqReportsPage`          | PeopleQuest  |
| `pqNavigationPage`   | `PqNavigationPage`       | PeopleQuest  |
| `ssDashboardPage`    | `SsDashboardPage`        | System Setup |
| `ssNavigationPage`   | `SsNavigationPage`       | System Setup |
| `ssUsersPage`        | `SsUsersPage`            | System Setup |
| `ssRolesPage`        | `SsRolesPage`            | System Setup |
| `ssSitesPage`        | `SsSitesPage`            | System Setup |
| `ssSettingsPage`     | `SsSettingsPage`         | System Setup |
| `ssAuditLogPage`     | `SsAuditLogPage`         | System Setup |
| `ssDepartmentsPage`  | `SsDepartmentsPage`      | System Setup |
| `ssWorkflowsPage`    | `SsWorkflowsPage`        | System Setup |
| `ssDocumentTypesPage`| `SsDocumentTypesPage`    | System Setup |
| `ssEmailSettingsPage`| `SsEmailSettingsPage`    | System Setup |

### Utility Fixtures

| Fixture            | Type                | Description                              |
| ------------------ | ------------------- | ---------------------------------------- |
| `apiClient`        | `ApiClient`         | Standard user API client                 |
| `adminApiClient`   | `ApiClient`         | Admin user API client                    |
| `testFiles`        | `object`            | Paths to test fixtures (PDF, image, exe) |
| `axeBuilder`       | `AxeBuilder`        | Accessibility scanner                    |
| `testDataFactory`  | `TestDataFactory`   | Document precondition creator            |
| `apiMonitor`       | `ApiMonitor`        | Network traffic inspector                |
| `adminPage`        | `Page`              | Separate browser context for admin       |
| `adminDashboard`   | `DashboardPage`     | Admin dashboard page object              |
| `adminDetailPage`  | `DocumentDetailPage`| Admin document detail page object        |

### Auto-Fixture

- `angularReady` — Automatically waits for AngularJS digest cycle on every page load. Applied to all tests without manual invocation.

---

## Test Coverage

### Summary

| Module            | Files | Test Cases | Coverage Areas                                    |
| ----------------- | ----- | ---------- | ------------------------------------------------- |
| Setup             | 2     | 3          | OIDC auth, data seeding                           |
| DocuQuest         | 14    | ~120       | Auth, upload, search, dashboard, workflows, roles |
| PeopleQuest       | 24    | ~160       | CRUD, navigation, training lifecycle, reports     |
| System Setup      | 22    | ~140       | CRUD, permissions, settings, audit, navigation    |
| Integration       | 1     | 11         | Cross-app session, navigation, data consistency   |
| **Total**         | **47**| **~430+**  |                                                   |

### DocuQuest Tests

#### Smoke (`tests/docuquest/smoke/`)

| File                    | Tests | What It Covers                                                    |
| ----------------------- | ----- | ----------------------------------------------------------------- |
| `login.spec.ts`         | 5     | OIDC redirect, form elements, valid/invalid login, forgot password |
| `frontpage.spec.ts`     | 8     | Bulletin board, document links, simple search, landing behavior   |
| `dashboard-tables.spec.ts` | 12 | 3 tables structure, data rows, action buttons, pagination         |
| `upload.spec.ts`        | 9     | Upload modal, valid PDF upload, validation errors, .exe rejection |
| `search.spec.ts`        | 10    | Search trigger, results, navigation to detail, XSS/SQL injection |

#### Regression (`tests/docuquest/regression/`)

| File                          | Tests | What It Covers                                                  |
| ----------------------------- | ----- | --------------------------------------------------------------- |
| `auth/logout.spec.ts`         | 3     | Logout redirect, re-access blocked, cookies cleared             |
| `auth/session-resilience.spec.ts` | 6 | Cookie clearing, unauthenticated rejection, multi-tab, refresh  |
| `auth/user-profile.spec.ts`   | 7     | Username display, dropdown menu, logout option, session cookie  |
| `upload/metadata.spec.ts`     | 8     | Required fields, ui-select pickers, form labels, keyboard nav   |
| `upload/security.spec.ts`     | 8     | Path traversal, zero-byte, double extension, XSS, race conditions |
| `discover/search-navigate.spec.ts` | 8 | Search results, detail navigation, back button, rapid searches |
| `documents/archive-review.spec.ts` | 10 | Archive/Review/Feedback tabs, cross-tab exclusivity, badge counts |
| `documents/versioning.spec.ts` | 4    | Version info in metadata, recognizable format                   |
| `documents/cross-tab-state.spec.ts` | 11 | Badge-count-to-row matching, no duplicates, tab idempotency   |

#### E2E (`tests/docuquest/e2e/`)

| File                          | Tests | What It Covers                                                  |
| ----------------------------- | ----- | --------------------------------------------------------------- |
| `workflow-transitions.spec.ts` | 14   | 6 workflow tabs, state machine transitions (Approve/Reject), badge counts |
| `role-permissions.spec.ts`    | 5     | Standard vs admin action visibility per document state          |
| `multi-user-approval.spec.ts` | 6     | Upload → Submit → Admin Approve → Issued; Admin Reject → Change Requests |
| `multi-user-rejection.spec.ts`| 6     | Upload → Submit → Reject → Revise → Approve cycle              |

### PeopleQuest Tests

#### Smoke (`tests/peoplequest/smoke/`)

| File                  | Tests | What It Covers                                     |
| --------------------- | ----- | -------------------------------------------------- |
| `pq-dashboard.spec.ts` | 6   | Dashboard load, heading, breadcrumbs, sidebar, header, console errors |
| `pq-navigation.spec.ts`| 8   | Navigate to all 6 modules, breadcrumbs, back navigation |
| `pq-tables.spec.ts`   | 5    | Jobs/People/Training/Courses tables render with columns |

#### Regression (`tests/peoplequest/regression/`)

| File                             | Tests | What It Covers                                    |
| -------------------------------- | ----- | ------------------------------------------------- |
| `pq-jobs.spec.ts`               | 11    | Full CRUD for Jobs + sort + search + pagination   |
| `pq-people.spec.ts`             | 12    | Full CRUD for People + compliance indicators      |
| `pq-courses.spec.ts`            | 11    | Full CRUD for Courses + linked jobs section       |
| `pq-tests.spec.ts`              | 11    | Full CRUD for Tests + results/scores section      |
| `pq-training-records.spec.ts`   | 13    | Full CRUD + status filter + status indicators     |
| `pq-reports.spec.ts`            | 9     | Report selector, Job/Personnel/Test/Course reports, export |
| `pq-competence-evaluation.spec.ts`| 6   | Page load, table, detail click, filter, breadcrumbs |
| `pq-training-effectiveness.spec.ts`| 6  | Page load, table, detail click, filter, breadcrumbs |
| `pq-accessibility.spec.ts`      | 4     | WCAG axe-core scans on Dashboard, Jobs, People, Reports |

#### E2E (`tests/peoplequest/e2e/`)

| File                              | Tests | What It Covers                                  |
| --------------------------------- | ----- | ----------------------------------------------- |
| `pq-training-lifecycle.spec.ts`   | 10    | Full lifecycle: Job → Course → Person → Record → cleanup |
| `pq-cross-module-linkage.spec.ts` | 8     | Entity relationships, training requirements, cleanup |
| `pq-entity-crud-lifecycle.spec.ts`| 10    | Create/Read/Update/Delete for Jobs and Courses  |
| `pq-sidebar-navigation.spec.ts`  | 12    | All links, module navigation, round-trips, breadcrumbs |
| `pq-table-interactions.spec.ts`  | 8     | 5 tables structure, row click detail, navigation consistency |
| `pq-dashboard-integrity.spec.ts` | 8     | Heading, sidebar, widgets, training summary, reload, console |
| `pq-search-filter-flow.spec.ts`  | 8     | Create entities, search, filter, clear, cleanup |
| `pq-training-records-flow.spec.ts`| 8    | CRUD + status badges + filter + update persistence |
| `pq-reports-verification.spec.ts`| 6     | Report types, export, table rendering, navigation |
| `pq-persist-dashboard-reports.spec.ts`| 5| Job persistence across navigation (no cleanup)  |
| `pq-persist-entities.spec.ts`    | 8     | Job + Course persistence with updates (no cleanup) |
| `pq-persist-training-data.spec.ts`| 8    | Person + Record persistence (no cleanup)        |

### System Setup Tests

#### Smoke (`tests/system-setup/smoke/`)

| File                 | Tests | What It Covers                                      |
| -------------------- | ----- | --------------------------------------------------- |
| `ss-dashboard.spec.ts`| 6    | Dashboard load, heading, breadcrumbs, sidebar, header, console errors |
| `ss-navigation.spec.ts`| 10  | Navigate to all 7 sub-modules, breadcrumbs, back nav |
| `ss-tables.spec.ts`  | 5     | Users/Roles/Sites/Departments tables render         |

#### Regression (`tests/system-setup/regression/`)

| File                          | Tests | What It Covers                                    |
| ----------------------------- | ----- | ------------------------------------------------- |
| `ss-departments.spec.ts`     | 11    | Full CRUD for Departments + sort + search + pagination |
| `ss-sites.spec.ts`           | 11    | Full CRUD for Sites                               |
| `ss-roles.spec.ts`           | 11    | Full CRUD for Roles                               |
| `ss-users.spec.ts`           | 11    | Full CRUD for Users                               |
| `ss-document-types.spec.ts`  | 11    | Full CRUD for Document Types                      |
| `ss-workflows.spec.ts`       | 11    | Full CRUD for Workflows                           |
| `ss-audit-log.spec.ts`       | 11    | Audit log viewing, filtering, search              |
| `ss-email-settings.spec.ts`  | 11    | Email configuration management                    |
| `ss-settings.spec.ts`        | 11    | Global/site settings                              |
| `ss-accessibility.spec.ts`   | 4     | WCAG axe-core scans on Dashboard, Users, Roles, Settings |

#### E2E (`tests/system-setup/e2e/`)

| File                              | Tests | What It Covers                                  |
| --------------------------------- | ----- | ----------------------------------------------- |
| `ss-admin-config-lifecycle.spec.ts`| 10   | Full lifecycle: Department → Profile → Site → Process → cleanup |
| `ss-cross-module-linkage.spec.ts` | 8     | Entity creation, permission checkboxes, cleanup |
| `ss-entity-crud-lifecycle.spec.ts`| 10    | Create/Read/Update/Delete for Departments and Sites |
| `ss-sidebar-navigation.spec.ts`  | 12    | All links, 7 sub-modules, round-trips, sidebar resilience |
| `ss-table-interactions.spec.ts`  | 8     | 4 tables structure, row click detail, navigation consistency |
| `ss-dashboard-integrity.spec.ts` | 8     | Heading, sidebar, widgets, reload, console, sub-menu nav |
| `ss-search-filter-flow.spec.ts`  | 8     | Create entities, search, clear, cleanup         |
| `ss-role-permissions-flow.spec.ts`| 8    | Permission profile CRUD, checkbox toggle, persistence |
| `ss-settings-management.spec.ts` | 8     | Global/Site settings read, update, restore, cancel |

### Integration Tests

| File                               | Tests | What It Covers                                |
| ---------------------------------- | ----- | --------------------------------------------- |
| `docuquest-peoplequest.spec.ts`    | 11    | Cross-app session persistence, header consistency, OIDC cookies, upload in DQ then verify PQ |

---

## Test Tags

Tests are tagged in `test.describe` titles:

| Tag           | Scope                              | When to Run       |
| ------------- | ---------------------------------- | ----------------- |
| `@smoke`      | Core happy paths                   | Every deploy      |
| `@critical`   | P0 flows (auth, dashboard, upload) | Every PR merge    |
| `@regression` | Full coverage                      | Nightly           |
| `@security`   | Security edge cases (XSS, injection) | Weekly          |
| `@resilience` | Session resilience & recovery      | Weekly            |

```bash
npx playwright test --grep @smoke
npx playwright test --grep @critical
npx playwright test --grep @regression
npx playwright test --grep @security
```

---

## CI/CD Pipeline

Defined in `.github/workflows/e2e.yml`.

### Triggers

| Trigger            | Condition                                     |
| ------------------ | --------------------------------------------- |
| Push               | `main`, `master` or `develop` branches        |
| Pull Request       | To `main` or `master`                         |
| Schedule (nightly) | Full regression — 2:00 AM UTC daily           |
| Schedule (weekly)  | Flakiness detection — 4:00 AM UTC Sundays     |
| Schedule (weekly)  | Data cleanup — 5:00 AM UTC Sundays            |
| Manual             | Configurable suite (`@smoke`/`@critical`/`@regression`/all) and browser |

### Jobs

```
lint-and-typecheck  →  changed-tests (PRs only)  →  e2e-tests  →  publish-report
                                                               →  notify-on-failure
                    →  flakiness-detection (weekly only)
                    →  weekly-cleanup (weekly only)
```

1. **lint-and-typecheck** — ESLint + TypeScript validation gate
2. **changed-tests** — `@critical`/`@smoke` tests affected by the PR, for fast feedback; then
   **e2e-tests** — Chromium matrix: smoke, e2e (2 shards), regression (3 shards)
3. **publish-report** — Merge blob reports into one HTML report → deploy to GitHub Pages (main only)
4. **flakiness-detection** — Runs `--repeat-each=3`, outputs JSON
5. **weekly-cleanup** — Runs auth-setup then cleanup script
6. **notify-on-failure** — Posts to webhook on failure

### Artifacts

| Artifact            | Retention |
| ------------------- | --------- |
| Merged HTML report  | 30 days   |
| Test traces         | 14 days   |
| JUnit XML           | 14 days   |
| Flakiness JSON      | 30 days   |

---

## Reporting

### Local Reports

```bash
# Open HTML report after a run
npm run report

# Generate Allure report
npm run allure:generate
npm run allure:open
```

### Report Types Configured

| Reporter     | Output                   | Purpose                          |
| ------------ | ------------------------ | -------------------------------- |
| HTML         | `playwright-report/`     | Interactive local browsing       |
| JSON         | `results/results.json`   | Programmatic analysis            |
| JUnit XML    | `results/junit.xml`      | CI integration                   |
| Allure       | `allure-results/`        | Rich dashboards with history     |
| GitHub       | CI annotations           | In-PR failure annotations (CI only) |

---

## Writing New Tests

### Guidelines

1. **Import from fixtures**, not `@playwright/test`:
   ```typescript
   import { test, expect } from '../../src/fixtures';
   ```

2. **Use page objects** — never write raw selectors in test files:
   ```typescript
   test('example', async ({ dashboardPage }) => {
     await dashboardPage.goto();
     await dashboardPage.expectLoaded();
   });
   ```

3. **Tag tests** with `@smoke`, `@critical`, or `@regression` in `test.describe`:
   ```typescript
   test.describe('@regression Upload Security', () => { ... });
   ```

4. **Prefer semantic locators** — `getByRole()`, `getByLabel()`, `getByText()` over CSS selectors.

5. **Never use `waitForTimeout()`** — use `waitForAngular()`, `waitForURL()`, `expect().toBeVisible()`, or `safeIsVisible()`.

6. **Keep tests independent** — no test should depend on another test's side effects.

7. **Use `CrudBasePage`** for new entity CRUD pages — inherit shared patterns:
   ```typescript
   export class MyEntityPage extends CrudBasePage {
     readonly expectedUrlPattern = /my-entity/;
     readonly expectedHeading = /My Entity/i;
     // ... define selectors and tableLocator
   }
   ```

8. **Use `DataTableComponent.hasData()`** — not `getRowCount()` (false-zero bug).

9. **PQ pages need modal dismissal** — call `dismissWhatsNewModal()` after navigation.

10. **PQ/SS sidebar uses sub-menus** — use `navigateToSubMenu('Parent', 'Child')`, not direct URL.

### Adding a New Module Page

1. Create page object in `src/pages/<module>/`
2. Extend `CrudBasePage` (for entity pages) or `BasePage` (for custom pages)
3. Add fixture in `src/fixtures/index.ts`
4. Create test specs in `tests/<module>/<level>/`

---

## Known Patterns & Gotchas

### AngularJS Application

- **Wait strategy:** Use `waitForAngular()` instead of `networkidle`. The app uses `$browser.notifyWhenNoOutstandingRequests()` for proper synchronization.
- **ui-select dropdowns:** Async rendering — use `pickFromModal()` with retry strategy from UploadModalComponent.
- **No `data-testid` attributes** — selectors rely on CSS classes, IDs, and text content.
- **Dependent dropdowns:** Document Profile selection changes available Document Types.

### PeopleQuest Module

- **"What's new" modal** appears on every PQ page navigation as a `[role="dialog"]`. Use `dismissWhatsNewModal()` helper (3 strategies: button click → Escape → JS force-hide).
- **Sidebar sub-menus** are expandable — use `navigateToSubMenu('Jobs', 'All Jobs')`.
- **Jobs page:** "New Job" opens an inline form (not modal). Title field is `input#title` (lowercase ID, uppercase label).
- **Direct URL navigation** redirects to dashboard — always use sidebar navigation.

### Data & Environment

- **No approval workflows** in QA document profiles — seed creates Draft documents only; "Submit for Approval" button never appears.
- **Admin = Standard user** in QA — role-permission tests that require different privilege levels may skip.
- **API endpoints are .NET RPC**, not REST — speculative REST calls return 404. Data seeding must use browser UI.

### Reliability

- **`DataTableComponent.hasData()`** — Reliable (waits 5s, checks "no records" text).
- **`getTableRowCount()`** — Has false-zero bug (returns 0 if ANY row has `td[colspan]`).
- **Linter auto-modifies** `waits.ts` and `pq-jobs.page.ts` — check for unintended changes after edits.
- **`playwright.config.ts`** may get overwritten by sync — verify all 6 projects are present.

---

## Flakiness Detection

```bash
# Run every test 5 times to detect flaky tests
npm run test:flaky-detect

# Generate human-readable flakiness report
npm run test:flaky-report
```

Also runs weekly in CI (Sundays at 4 AM UTC) with `--repeat-each=3`.

---

## MCP Integration

The project includes MCP (Model Context Protocol) server integration for AI-assisted test authoring.

```bash
# Start MCP server
npm run mcp:server

# Run tests with MCP
npm run mcp:test
```

See `docs/mcp-integration.md` for detailed configuration, Claude Desktop/Code integration, and programmatic API usage.

---

## Onboarding Checklist

1. Clone repo, run `npm ci` and `npx playwright install --with-deps`
2. Get QA credentials from team lead, create `.env` from `.env.example`
3. Run `npm run test:smoke` to verify setup works
4. Run `npm run test:ui` to explore tests interactively
5. Read `src/fixtures/index.ts` to understand available fixtures
6. Read `src/pages/base.page.ts` and `src/pages/crud-base.page.ts` for POM patterns
7. Read `src/helpers/waits.ts` for AngularJS wait strategies
8. Write your first test following existing patterns in `tests/docuquest/smoke/`
9. Use `npm run codegen` for selector discovery
10. Review `AUDIT.md` for known issues and improvement recommendations
