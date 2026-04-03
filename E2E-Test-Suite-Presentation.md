# IntellaQuest Portal — E2E Test Automation Suite

## Executive Presentation | March 2026

---

## 1. Executive Summary

The **docuquest-e2e** project is a comprehensive end-to-end test automation suite built with **Microsoft Playwright** and **TypeScript**. It validates the entire IntellaQuest portal across four core business modules — **DocuQuest**, **PeopleQuest**, **System Setup**, and **AuditQuest** — plus cross-module integration scenarios.

| Metric | Value |
|---|---|
| Total Automated Tests | **688** |
| Test Spec Files | **28** |
| Page Object Models | **46** |
| Modules Covered | **5** (4 core + integration) |
| Playwright Projects | **10** (5 test + 3 setup + 1 seed + 1 teardown) |
| Test User Roles | **6** |
| NPM Scripts | **41** |
| Target Environments | QA, Staging |
| Browser | Chrome Desktop |

The suite runs against the live QA environment (`portalqa.isoquestonline.com`) using real user credentials and production-equivalent workflows, ensuring that every test validates actual end-user behavior.

---

## 2. Business Value

### Why Automated E2E Testing Matters

- **Risk Reduction**: Every release is validated against 688 automated checks before reaching production, catching regressions that manual testing would miss.
- **Speed**: A full suite run completes in a fraction of the time required for manual regression — enabling faster, more confident releases.
- **Consistency**: Tests execute the same steps identically every time, eliminating human error and subjective judgment from quality gates.
- **Coverage Breadth**: The suite covers authentication, document lifecycle, approval workflows, people management, audit compliance, system administration, and cross-module integration — areas that are impractical to manually re-test on every release.
- **Compliance Confidence**: For ISO-regulated environments, automated tests provide auditable evidence that critical business processes function correctly.
- **Regression Safety Net**: Code changes across any module are automatically validated against all dependent workflows, preventing cascading failures from reaching production.

---

## 3. What We Test — Module-by-Module Coverage

### 3.1 DocuQuest — Document Management (221 tests, 9 files)

DocuQuest is the document management backbone of the portal. Our test coverage validates the complete document lifecycle from upload through approval to issuance.

| Test Area | File | Tests | What It Validates |
|---|---|---|---|
| **Authentication & Session** | `dq-auth.spec.ts` | 11 | OIDC login, session persistence, user profile, logout, unauthorized access |
| **Document Upload** | `dq-upload.spec.ts` | 30 | File upload (PDF, images, invalid types), drag-and-drop, form validation, metadata entry, large file handling |
| **Search & Discovery** | `dq-search.spec.ts` | 17 | Full-text search, filter by status, advanced search with date ranges, breadcrumb navigation |
| **Document Detail** | `dq-document-detail.spec.ts` | 31 | Control center, metadata display, version history, licensing, section editing, QR code generation |
| **Full Lifecycle (Gold Standard)** | `dq-full-lifecycle.spec.ts` | 10 | End-to-end: Upload → Draft → Submit → Approve → Issue — the critical happy path |
| **Workflow & State Machine** | `dq-workflow.spec.ts` | 35 | State transitions, batch operations, workflow tabs, approval/rejection flows, status validation |
| **Multi-User Approval** | `dq-multi-user.spec.ts` | 11 | Standard user upload → Admin approval, rejection with reason, role-based action visibility |
| **Revision Management** | `dq-revision.spec.ts` | 36 | Revision UI, comment threads, archive operations, change requests, revision history |
| **Lifecycle Features** | `dq-lifecycle-features.spec.ts` | 40 | Periodic review scheduling, document follow/unfollow, feedback submission, role-based access |

**Key Business Scenario**: The *Gold Standard* test (`dq-full-lifecycle.spec.ts`) validates the single most critical business workflow — a document uploaded by a standard user, submitted for approval, approved by an admin, and issued. If this test fails, a release is blocked.

### 3.2 PeopleQuest — People & Competency Management (217 tests, 7 files)

PeopleQuest manages personnel training, competency evaluation, and job requirements. Testing ensures that HR-critical workflows function correctly.

| Test Area | File | Tests | What It Validates |
|---|---|---|---|
| **Dashboard** | `pq-dashboard.spec.ts` | 14 | Dashboard loading, widget rendering, data table integrity, navigation to sub-pages |
| **Training Records** | `pq-training.spec.ts` | 29 | Training record creation, modification, status tracking, completion workflows |
| **Competency Evaluation** | `pq-competence.spec.ts` | 34 | Competency assessment forms, scoring, approval states, test management |
| **Entity CRUD** | `pq-entity-crud.spec.ts` | 7 | Create/Read/Update/Delete for Jobs, Training plans, Courses |
| **Job Requirements** | `pq-requirements.spec.ts` | 55 | Competency requirement definitions, assignment to roles, validation rules |
| **Reports** | `pq-reports.spec.ts` | 35 | Training matrix, competency gap analysis, report generation and data accuracy |
| **Detail Integration** | `pq-detail-integration.spec.ts` | 43 | Personnel detail views, cross-reference with training/competency data |

### 3.3 System Setup — Administration & Configuration (111 tests, 5 files)

System Setup is the administrative backbone — departments, permission profiles, workflows, and system controls. Misconfiguration here impacts every other module.

| Test Area | File | Tests | What It Validates |
|---|---|---|---|
| **Admin Lifecycle (Gold Standard)** | `ss-admin-lifecycle.spec.ts` | 13 | Department → Permission Profile → Site → Process creation chain with full assertions |
| **Entity CRUD** | `ss-entity-crud.spec.ts` | 23 | Create/Read/Update/Delete across Departments, Permission Profiles, Sites, Processes |
| **Personnel & Membership** | `ss-personnel-membership.spec.ts` | 18 | User-department assignment, membership management, role assignment |
| **Roles & Settings** | `ss-roles-settings.spec.ts` | 11 | Permission profile configuration, role-based access toggles, settings validation |
| **System Controls** | `ss-system-controls.spec.ts` | 46 | Models, Locations, Programs, Currencies, Contacts, Customers, Suppliers — full CRUD for each |

**Key Business Scenario**: The *Admin Lifecycle* test validates the dependency chain that must work for any new organizational unit: create a Department → assign a Permission Profile → configure a Site → define a Process.

### 3.4 AuditQuest — Audit & Compliance (118 tests, 5 files)

AuditQuest handles audit scheduling, execution, findings, and corrective actions. These tests ensure compliance workflows remain intact.

| Test Area | File | Tests | What It Validates |
|---|---|---|---|
| **Dashboard** | `aq-dashboard.spec.ts` | 20 | Dashboard sections, data integrity, navigation, ARIA accessibility |
| **Audit Lifecycle** | `aq-audit-lifecycle.spec.ts` | 25 | Full audit cycle: Schedule → Execute → Findings → Corrective Actions |
| **Schedule & Findings** | `aq-schedule-findings.spec.ts` | 23 | Audit scheduling, finding creation, severity classification |
| **CRUD Operations** | `aq-crud.spec.ts` | 30 | Create/Read/Update/Delete for audit entities |
| **System Controls** | `aq-system-controls.spec.ts` | 20 | Checklist groups, audit types, finding categories configuration |

### 3.5 Integration — Cross-Module Scenarios (21 tests, 2 files)

| Test Area | File | Tests | What It Validates |
|---|---|---|---|
| **Cross-Module** | `cross-module.spec.ts` | 11 | Document creation in DQ → visibility in PQ/SS, shared entity consistency |
| **Quality Manager Workflow** | `quality-manager-daily-workflow.spec.ts` | 10 | A quality manager's typical daily workflow across all modules |

---

## 4. Architecture & Technical Design

### 4.1 Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Test Framework** | Playwright | 1.58.2 | Browser automation, assertions, parallelization |
| **Language** | TypeScript | 5.6.0 | Type safety, IDE support, maintainability |
| **Code Quality** | ESLint + Prettier | 8.57 / 3.4.0 | Consistent code style, automated formatting |
| **Accessibility** | Axe Core | 4.10.0 | WCAG compliance scanning |
| **Reporting** | Allure Playwright | 3.6.0 | Visual reports, CI integration, historical trends |
| **Environment** | dotenv | 16.4.0 | Environment variable management |
| **AI Integration** | Playwright MCP | 0.0.28 | Model Context Protocol for AI-assisted testing |

### 4.2 Page Object Model

The suite uses the **Page Object Model (POM)** design pattern — the industry standard for maintainable test automation:

```
src/pages/ (46 files)
├── base.page.ts              Abstract base: goto(), expectLoaded()
├── crud-base.page.ts          CRUD operations base
├── login.page.ts              OIDC authentication
├── navigation.page.ts         Global navigation
├── components/ (11 files)     Reusable UI components
│   ├── data-table             Table interaction (sort, filter, paginate)
│   ├── upload-modal            File upload dialog
│   ├── workflow-tabs           Status workflow navigation
│   ├── advanced-search         Search with date/status filters
│   └── ...7 more              Modals, sidebar, QR code, revision history
├── docuquest/ (5 files)       DQ-specific pages
├── peoplequest/ (8 files)     PQ-specific pages
├── system-setup/ (10 files)   SS-specific pages
└── auditquest/ (8 files)      AQ-specific pages
```

**Why this matters**: If the UI changes, we update ONE page object — not hundreds of test files. This reduces maintenance cost by an order of magnitude compared to tests that interact with the DOM directly.

### 4.3 Test Execution Pipeline

```
                           ┌─────────────┐
                           │  auth-setup  │   OIDC login → .auth/user.json
                           │              │              → .auth/admin.json
                           └──────┬───────┘
                                  │
            ┌─────────────────────┼──────────────────────┐
            │                     │                      │
            ▼                     ▼                      ▼
   ┌─────────────────┐    ┌────────────┐          ┌────────────┐
   │ approval-setup  │    │  ss-seed   │          │ auditquest │
   │ Configure       │    │ Create     │          │ 118 tests  │
   │ workflow stages │    │ shared     │          │ (self-     │
   └────────┬────────┘    │ entities   │          │  seeding)  │
            │             └──────┬─────┘          └────────────┘
            ▼                    │
   ┌─────────────────┐          ▼
   │   data-seed     │   ┌──────────────┐
   │ Upload shared   │   │ system-setup │
   │ test documents  │   │  111 tests   │
   └────────┬────────┘   └──────┬───────┘
            │                   │
   ┌────────┼────────┐         ▼
   │        │        │   ┌──────────────┐
   ▼        ▼        ▼   │  ss-cleanup  │
┌──────┐ ┌──────┐ ┌───┐  │ Delete all   │
│  DQ  │ │  PQ  │ │Int│  │ E2E-* data   │
│ 221  │ │ 217  │ │21 │  └──────────────┘
└──────┘ └──────┘ └───┘
```

**Key Design Decisions:**
- **Authentication runs once** — all tests share session cookies, eliminating redundant logins
- **Data seeding is browser-based** — the .NET RPC backend doesn't expose REST APIs, so we seed through the UI (exactly like a real user would)
- **System Setup has automated cleanup** — a teardown project deletes all `E2E-*` entities after tests complete, keeping QA clean even after interrupted runs
- **Serial within files, parallel across projects** — prevents flakiness from shared state while maintaining reasonable execution speed
- **AuditQuest is self-seeding** — creates and manages its own test entities independently

### 4.4 Environment Configuration

| Setting | Local | CI |
|---|---|---|
| Workers | 2 | 50% of available CPUs |
| Retries | 1 | 2 |
| Test Timeout | 60s | 60s |
| Assertion Timeout | 10s | 10s |
| Action Timeout | 15s | 15s |
| Navigation Timeout | 90s | 90s |
| Trace | On failure | On failure |
| Screenshots | On failure | On failure |
| Video | On failure | On failure |

### 4.5 Multi-Environment Support

| Environment | Base URL | Auth Provider | Site |
|---|---|---|---|
| **QA** (active) | `portalqa.isoquestonline.com` | `stsqa.isoquestonline.com` | `lawrence-qa` |
| **Staging** (configured) | `portalstaging.isoquestonline.com` | `stsstaging.isoquestonline.com` | `lawrence-staging` |

Switching environments requires changing a single variable: `TEST_ENV=staging`.

---

## 5. Test Quality Practices

### 5.1 Resilience Patterns

The suite is designed for **resilience against QA environment variability**:

- **Graceful Skip**: Tests that depend on environment-specific data (approval workflows, specific documents) use `test.skip()` instead of hard failures — distinguishing "feature not configured" from "feature is broken"
- **Multi-path Workflows**: Tests detect whether a document profile has approval workflows and branch accordingly (`submit for approval` vs `issue directly`)
- **Serial Dependency Chains**: Multi-step tests (upload → submit → approve) track state and skip downstream tests when prerequisites fail
- **Timeout Tiers**: 9 named timeout levels (from 10s assertions to 120s lifecycle tests) tuned for AngularJS response times
- **Automatic Retry**: 1 retry locally, 2 retries in CI — transient failures from network or environment instability are automatically recovered

### 5.2 Test Tagging & Filtering

Tests are tagged for selective execution:

| Tag | Purpose | Example Command |
|---|---|---|
| `@critical` | Must-pass for any release | `npm run test:critical` |
| `@smoke` | Quick health check | `npm run test:smoke` |
| `@e2e` | Full end-to-end scenarios | `npm run test:e2e` |
| `@regression` | Comprehensive regression | `npm run test:regression` |

Module-specific runs are also available:
```
npm run test:docuquest          npm run test:auditquest
npm run test:peoplequest        npm run test:integration
npm run test:system-setup
```

Each module also supports level-specific runs (e.g., `npm run test:docuquest:smoke`).

### 5.3 Reporting

Five report formats serve different audiences:

| Report | Audience | Content |
|---|---|---|
| **Allure** | QA Team, Management | Visual dashboard with trends, pass/fail charts, test history, step-by-step traces |
| **HTML** | Developers | Detailed per-test traces, screenshots, DOM snapshots, step-by-step playback |
| **JUnit XML** | CI/CD Pipeline | Machine-readable for GitHub Actions / Jenkins integration |
| **JSON** | Analytics | Raw data for custom dashboards and metrics |
| **GitHub** | Pull Request Reviews | Inline CI feedback directly on PRs (CI only) |

### 5.4 Quality Tooling

| Tool | Command | Purpose |
|---|---|---|
| Flakiness Detector | `npm run test:flaky-detect` | Runs each test 5 times — flags inconsistent results |
| Flakiness Report | `npm run test:flaky-report` | Generates human-readable flakiness summary |
| Skip Monitor | `npm run test:skip-monitor` | Tracks how many tests are being skipped and why |
| Test Numbering | `npm run number-tests` | Auto-numbers all test cases sequentially across files |
| Type Checking | `npm run typecheck` | TypeScript strict-mode validation |
| Lint | `npm run lint` | ESLint code quality checks |
| Format | `npm run format:check` | Prettier formatting validation |

---

## 6. Coverage Summary

### 6.1 Functional Coverage Matrix

| Business Capability | DQ | PQ | SS | AQ | Integration | Total |
|---|---|---|---|---|---|---|
| Authentication & Session | 11 | — | — | — | — | **11** |
| Document Upload & Metadata | 30 | — | — | — | — | **30** |
| Search & Discovery | 17 | — | — | — | — | **17** |
| Document Lifecycle (Full) | 10 | — | — | — | — | **10** |
| Workflow State Machine | 35 | — | — | — | — | **35** |
| Multi-User Approval/Rejection | 11 | — | — | — | — | **11** |
| Revision & Change Requests | 36 | — | — | — | — | **36** |
| Lifecycle Features | 40 | — | — | — | — | **40** |
| Document Detail & Control Center | 31 | — | — | — | — | **31** |
| Dashboard & Navigation | — | 14 | — | 20 | — | **34** |
| Training & Competency | — | 63 | — | — | — | **63** |
| People Requirements | — | 55 | — | — | — | **55** |
| Reports & Analytics | — | 35 | — | — | — | **35** |
| People Detail Integration | — | 43 | — | — | — | **43** |
| Entity CRUD | — | 7 | 23 | 30 | — | **60** |
| Admin Lifecycle | — | — | 13 | — | — | **13** |
| Permission & Role Management | — | — | 11 | — | — | **11** |
| Personnel & Membership | — | — | 18 | — | — | **18** |
| System Controls (all entity types) | — | — | 46 | 20 | — | **66** |
| Audit Lifecycle | — | — | — | 25 | — | **25** |
| Schedule & Findings | — | — | — | 23 | — | **23** |
| Cross-Module Workflows | — | — | — | — | 11 | **11** |
| Quality Manager Daily Ops | — | — | — | — | 10 | **10** |
| **Module Total** | **221** | **217** | **111** | **118** | **21** | **688** |

### 6.2 User Role Coverage

| Role | Environment Variable | What We Test |
|---|---|---|
| **Standard User** | `DQ_USERNAME` | Upload, search, view, submit for approval |
| **Admin User** | `DQ_ADMIN_USERNAME` | Approve, reject, manage workflows, system configuration |
| **Read-Only User** | `DQ_READONLY_USERNAME` | View-only access, button visibility restrictions |
| **PQ Standard User** | `PQ_USERNAME` | Training records, competency forms |
| **PQ Admin User** | `PQ_ADMIN_USERNAME` | People management, requirement configuration |
| **SS Admin User** | `SS_ADMIN_USERNAME` | System administration, entity management |

### 6.3 Entity Coverage (CRUD Operations)

| Entity Type | Create | Read | Update | Delete | Module |
|---|---|---|---|---|---|
| Documents | Yes | Yes | Yes | Yes | DocuQuest |
| Document Revisions | Yes | Yes | — | — | DocuQuest |
| Departments | Yes | Yes | Yes | Yes | System Setup |
| Permission Profiles | Yes | Yes | Yes | Yes | System Setup |
| Sites | Read-only | Yes | — | — | System Setup |
| Processes (Workflows) | Yes | Yes | Yes | Yes | System Setup |
| Users | — | Yes | Yes | — | System Setup |
| Models | Yes | Yes | Yes | Yes | System Setup |
| Locations | Yes | Yes | Yes | Yes | System Setup |
| Programs | Yes | Yes | Yes | Yes | System Setup |
| Currencies | Yes | Yes | Yes | Yes | System Setup |
| Contacts | Yes | Yes | Yes | Yes | System Setup |
| Customers | Yes | Yes | Yes | Yes | System Setup |
| Suppliers | Yes | Yes | Yes | Yes | System Setup |
| Jobs | Yes | Yes | Yes | Yes | PeopleQuest |
| Training Records | Yes | Yes | Yes | — | PeopleQuest |
| Courses | Yes | Yes | Yes | Yes | PeopleQuest |
| Audits | Yes | Yes | Yes | Yes | AuditQuest |
| Checklist Groups | Yes | Yes | Yes | Yes | AuditQuest |
| Findings | Yes | Yes | Yes | Yes | AuditQuest |

---

## 7. Source Code Structure

### 7.1 Full Project Layout

```
docuquest-e2e/
├── playwright.config.ts            10 Playwright projects
├── package.json                    41 NPM scripts, 13 dependencies
├── tsconfig.json                   Path aliases (@pages, @helpers, etc.)
├── .env                            Environment credentials
│
├── config/ (5 files)
│   ├── env.ts                      Environment selector (QA / Staging)
│   ├── env.qa.ts                   QA URLs and paths
│   ├── env.staging.ts              Staging URLs and paths
│   ├── timeouts.ts                 9 named timeout constants
│   └── test-users.ts              6 role-based user profiles
│
├── src/
│   ├── fixtures/ (2 files)
│   │   ├── index.ts                All test fixtures (page objects, API, files)
│   │   └── api.ts                  API context creation
│   │
│   ├── pages/ (46 files)
│   │   ├── base.page.ts            Abstract base class
│   │   ├── crud-base.page.ts       CRUD operations base
│   │   ├── login.page.ts           OIDC login page
│   │   ├── navigation.page.ts      Global navigation
│   │   ├── components/ (11)        Reusable: data-table, modal, upload, search...
│   │   ├── docuquest/ (5)          Dashboard, document-detail, documents, frontpage, sites
│   │   ├── peoplequest/ (8)        Dashboard, courses, jobs, navigation, people, reports, tests, training
│   │   ├── system-setup/ (10)      Dashboard, departments, doc-types, email, nav, roles, settings, sites, users, workflows
│   │   └── auditquest/ (8)         Dashboard, navigation, detail, schedule, checklists, findings, reports, sidebar
│   │
│   ├── helpers/ (10 files)
│   │   ├── selectors.ts            Centralized CSS selectors (SEL.*)
│   │   ├── waits.ts                waitForAngular, dismissWhatsNewModal, expectToast
│   │   ├── api-client.ts           API client (upload, approve, issue, archive...)
│   │   ├── test-data-factory.ts    Create documents in specific workflow states
│   │   ├── api-monitor.ts          Network traffic monitoring
│   │   ├── locator-utils.ts        Locator utility functions
│   │   ├── serial-cleanup.ts       Serial cleanup operations
│   │   ├── session-guard.ts        Session guard installation
│   │   ├── ss-entity-registry.ts   System Setup entity tracking
│   │   └── ui-select.ts            AngularJS ui-select dropdown interaction
│   │
│   ├── types/ (1 file)
│   │   └── index.ts                WorkflowStatus, WORKFLOW_TABS, shared types
│   │
│   └── test-generators/ (2 files)
│       ├── generate-crud-tests.ts  Generic CRUD test generation
│       └── generate-settings-tests.ts  Settings test generation
│
├── tests/
│   ├── setup/ (5 files)            Auth, approval workflow, data seed, SS seed, SS cleanup
│   ├── fixtures/files/             test-document.pdf, large-file, invalid-file, image
│   ├── docuquest/ (9 files)        221 tests
│   ├── peoplequest/ (7 files)      217 tests
│   ├── system-setup/ (5 files)     111 tests
│   ├── auditquest/ (5 files)       118 tests
│   └── integration/ (2 files)      21 tests
│
└── results/                        Generated reports (HTML, JSON, JUnit, Allure)
```

### 7.2 File Counts Summary

| Category | Files | Purpose |
|---|---|---|
| Test Spec Files | 28 | Automated test cases |
| Setup / Teardown | 5 | Auth, seeding, cleanup |
| Page Objects | 46 | UI interaction encapsulation |
| Helpers | 10 | Shared utilities and tools |
| Fixtures | 2 | Test fixture definitions |
| Config | 5 | Environment, timeouts, users |
| Test Generators | 2 | CRUD/settings test generation |
| **Total Source** | **98** | |

---

## 8. Infrastructure & Maintenance

### 8.1 What Makes This Suite Maintainable

| Practice | Benefit |
|---|---|
| **Page Object Model** | UI changes require updating one file, not hundreds of tests |
| **Centralized Selectors** | All CSS selectors in `selectors.ts` — no scattered magic strings |
| **Shared Components** | Data tables, modals, navigation are reusable across all 4 modules |
| **Test Generators** | Generic CRUD and settings tests are generated from configuration, reducing boilerplate |
| **Auto-numbered Tests** | `npm run number-tests` keeps test IDs sequential across files |
| **Environment Abstraction** | Switching from QA to Staging requires changing one variable |
| **TypeScript Strict Mode** | Compile-time type safety prevents runtime errors |
| **ESLint + Prettier** | Enforced code style consistency across all contributors |
| **Path Aliases** | `@pages/*`, `@helpers/*`, `@config/*` — clean imports, no brittle relative paths |

### 8.2 Automated Data Lifecycle

| Phase | Project | What It Does |
|---|---|---|
| **Auth** | `auth-setup` | OIDC login → saves session cookies for all subsequent tests |
| **Workflow Config** | `approval-setup` | Ensures document approval workflow is configured with test stage |
| **DQ Seeding** | `data-seed` | Uploads shared test documents via browser UI (4-hour TTL cache) |
| **SS Seeding** | `ss-seed` | Creates shared Department, Permission Profile, Process (4-hour TTL cache) |
| **Cleanup** | `ss-cleanup` | Deletes ALL `E2E-*` entities from System Setup — even from interrupted runs |

### 8.3 Timeout Configuration

| Timeout | Duration | Use Case |
|---|---|---|
| `expect` | 10s | Assertion-level: element visibility, text content |
| `action` | 15s | Click, fill, select — individual UI interactions |
| `navigation` | 60s | Page.goto(), waitForURL |
| `default` | 60s | Standard test timeout |
| `extended` | 90s | Multi-step interactions |
| `upload` | 120s | File upload + form filling + server processing |
| `lifecycle` | 120s | Full document lifecycle (create → issue → archive) |
| `workflow` | 120s | Multi-step approval chains, revision cycles |
| `e2e` | 120s | End-to-end scenarios traversing several pages |

---

## 9. Key Metrics & KPIs

| KPI | Current State |
|---|---|
| **Total Test Count** | 688 automated tests |
| **Spec Files** | 28 test files |
| **Module Coverage** | 4/4 portal modules + cross-module integration |
| **Gold Standard Tests** | 2 (DQ full lifecycle + SS admin lifecycle) |
| **Workflow Coverage** | Full lifecycle, rejection cycle, revision cycle, multi-user approval |
| **CRUD Coverage** | 20 entity types across all modules |
| **Role Coverage** | 6 user roles (standard, admin, read-only, PQ standard, PQ admin, SS admin) |
| **Environments** | QA (active), Staging (configured) |
| **Retry Strategy** | 1 retry local, 2 retries CI |
| **Report Formats** | 5 (Allure, HTML, JUnit, JSON, GitHub) |
| **Source Files** | 98 total (pages, helpers, fixtures, config, generators) |
| **NPM Scripts** | 41 (test execution, quality, reporting, utilities) |

---

## 10. Dependencies & Toolchain

### 10.1 Runtime & Development Dependencies

| Package | Version | Purpose |
|---|---|---|
| `@playwright/test` | ^1.58.2 | Test framework and browser automation |
| `typescript` | ^5.6.0 | Type-safe language |
| `@axe-core/playwright` | ^4.10.0 | WCAG accessibility scanning |
| `allure-playwright` | ^3.6.0 | Allure report integration |
| `allure` | ^3.3.1 | Allure CLI for report generation |
| `@playwright/mcp` | ^0.0.28 | Model Context Protocol integration |
| `dotenv` | ^16.4.0 | Environment variable management |
| `eslint` | ^8.57.0 | Code linting |
| `@typescript-eslint/*` | ^8.0.0 | TypeScript-specific lint rules |
| `eslint-config-prettier` | ^9.1.0 | ESLint + Prettier compatibility |
| `prettier` | ^3.4.0 | Code formatting |
| `@types/node` | ^25.3.0 | Node.js type definitions |

### 10.2 NPM Scripts Catalog (41 commands)

| Category | Commands | Count |
|---|---|---|
| **Test Execution** | `test`, `test:smoke`, `test:e2e`, `test:regression`, `test:critical` | 5 |
| **Module-Specific** | `test:{module}`, `test:{module}:smoke/e2e/regression` | 16 |
| **Debug Modes** | `test:headed`, `test:debug`, `test:ui` | 3 |
| **Quality Analysis** | `test:flaky-detect`, `test:flaky-report`, `test:skip-monitor` | 3 |
| **Code Quality** | `lint`, `lint:fix`, `typecheck`, `format`, `format:check` | 5 |
| **Reporting** | `report`, `allure:generate`, `allure:open` | 3 |
| **Utilities** | `codegen`, `number-tests`, `number-tests:dry` | 3 |
| **MCP Integration** | `mcp:server`, `mcp:test` | 2 |
| **Integration** | `test:integration` | 1 |

---

## 11. Future Considerations

### Potential Enhancements

| Enhancement | Impact | Effort |
|---|---|---|
| **Visual Regression Testing** | Catch UI layout regressions via screenshot comparison | Medium |
| **Performance Baselines** | Track page load times as test assertions | Low |
| **API-Level Testing** | Direct API tests when REST endpoints become available | High |
| **Mobile Viewport Testing** | Tablet and mobile viewport coverage | Medium |
| **Parallel Execution** | Increase worker count as test isolation matures | Low |
| **CI/CD Pipeline** | Automated runs on every PR + nightly schedules | Medium |
| **Test Data Isolation** | Per-run data with guaranteed cleanup | High |
| **Accessibility Expansion** | Axe scans on all pages (currently selective) | Low |

---

## 12. Summary

The **docuquest-e2e** suite provides **688 automated end-to-end tests** across the entire IntellaQuest portal, organized in **28 spec files** powered by **46 page objects** and **10 helper modules**.

It validates critical business workflows:
- **Document lifecycle**: Upload → Draft → Approval → Issuance → Revision → Archive
- **Multi-user approval chains**: Standard user submits, Admin approves/rejects
- **People & competency management**: Training records, requirements, competency evaluation
- **Audit compliance**: Schedule → Execute → Findings → Corrective actions
- **System administration**: Departments, profiles, workflows, system controls (20 entity types)
- **Cross-module integration**: End-to-end quality manager daily operations

The suite is built on industry-standard tooling (Playwright + TypeScript), follows best practices (Page Object Model, centralized selectors, graceful degradation), and produces comprehensive reports for both technical and business audiences through **5 reporting formats**.

**Bottom line**: Every release is validated against 688 automated checks covering 4 business modules, 6 user roles, and 20 entity types — with consistent, auditable results that support ISO compliance requirements.

---

*Generated: March 13, 2026 | Project: docuquest-e2e v1.0.0 | Verified against source*
