# IntellaQuest Portal — E2E Test Suite Report

**Date:** April 2026
**Environment:** QA (`portalqa.isoquestonline.com`)
**Framework:** Playwright + TypeScript

---

## Executive Summary

This automated E2E test suite validates the IntellaQuest portal across **6 application modules** with **868 test scenarios** covering authentication, document lifecycle, training management, audit compliance, supply chain quality (PPAP), and problem resolution (PPR).

The suite runs against the QA environment and covers critical business workflows end-to-end, ensuring that changes to any module do not break cross-module functionality.

---

## What This Test Suite Covers

### Modules Under Test

| Module | Purpose | Test Files | Tests |
|--------|---------|-----------|-------|
| **DocuQuest** | Document management, approval workflows, revision control | 13 files | ~320 |
| **PeopleQuest** | Training records, jobs, courses, competence tracking | 10 files | ~303 |
| **System Setup** | Departments, roles, permissions, system configuration | 7 files | ~185 |
| **AuditQuest** | Audit management, findings, schedule plans, certifications | 6 files | ~125 |
| **PPAPQuest** | Production Part Approval Process (supply chain quality) | 5 files | ~94 |
| **PPRQuest** | Problem/Problem Report tracking, corrective actions | 5 files | ~76 |
| **Integration** | Cross-module workflows, session persistence | 3 files | ~33 |
| **Setup/Seed** | Authentication, data seeding, cleanup | 6 files | Setup |
| **Total** | | **55 files** | **868 tests** |

### Test Categories

| Category | Count | Purpose |
|----------|-------|---------|
| `@critical` | ~50 | Must-pass tests for release gates |
| `@smoke` | ~30 | Quick health checks (< 5 min) |
| `@e2e` | ~250 | Full business workflow tests |
| `@regression` | ~400 | Comprehensive feature coverage |
| `@security` | 9 | XSS, SQL injection, permissions |

---

## Key Business Workflows Tested

### 1. Document Lifecycle (DocuQuest)
- **Upload** -> **Draft** -> **Submit for Approval** -> **Approved** -> **Issued**
- **Revision cycle:** Issued -> Request Changes -> Revise -> Re-approve
- **Double rejection:** Reject -> Revise -> Reject again -> Revise -> Approve
- **Archive** and periodic review scheduling
- **Multi-user approval:** Standard user uploads, admin approves/rejects
- Batch operations (quick approve, quick reject)

### 2. Training Management (PeopleQuest)
- Job -> Course -> Person -> Training Record lifecycle
- Job-Course bidirectional linkage
- Competence assessment and tracking
- Training completion workflows
- Reports with drill-down and export

### 3. Audit Compliance (AuditQuest)
- Audit creation via 4-step wizard
- Finding management with category indicators
- Schedule plan CRUD (attention, expiring, expired)
- Certification tracking
- System Controls entity management

### 4. Supply Chain Quality (PPAPQuest)
- PPAP creation via 4-step wizard (Details -> Team -> Requirements)
- Requirements checklist management
- Progress timeline tracking
- Settings configuration with feature toggles
- System Controls CRUD (Levels, Requirements, Personnel Groups)

### 5. Problem Resolution (PPRQuest)
- Problem creation via single-page wizard
- Status transitions: Draft -> Waiting -> Accepted -> Closed
- Resolution matrix completion (all resolutions required)
- History audit trail with timestamps
- Soft-delete behavior verification
- No Collaboration Portal / No EHS integration (business rule)

### 6. Cross-Module Integration
- **Session persistence** across all 6 modules (DQ -> PQ -> AQ -> PPAP -> PPR -> SS -> DQ)
- **Quality Manager daily workflow** spanning 4 applications
- **Deep link / bookmark** verification for direct URL access
- **Cross-module data visibility** (documents referenced in training)

---

## Security Testing

| Test | What It Verifies |
|------|-----------------|
| XSS in document titles | `<script>` tags are escaped, not executed |
| SQL injection in search | `'; DROP TABLE` payloads don't cause errors |
| SQL injection in advanced search | Multi-field injection handled safely |
| Zero-byte file upload | Server handles empty files without crashing |
| Special character filenames | Parentheses, brackets, braces in filenames |
| Permission boundaries | Standard users can't see admin-only actions |
| State-based action control | Issued documents hide approve/reject buttons |
| Duplicate prevention | Single upload creates exactly 1 document |

---

## Architecture

### Test Pyramid

```
                    +---------+
                    |  E2E    |  ~250 tests - Full workflows
                   +----------+
                  | Regression |  ~400 tests - Feature coverage
                 +-------------+
                |    Smoke      |  ~30 tests - Quick health checks
               +----------------+
              |    Security      |  9 tests - XSS, SQLi, permissions
             +-------------------+
            |   Setup / Seed      |  Data preparation
           +----------------------+
```

### Technology Stack

| Component | Technology |
|-----------|-----------|
| Test Framework | Playwright (latest) |
| Language | TypeScript (strict mode) |
| Design Pattern | Page Object Model (POM) |
| CI/CD | GitHub Actions compatible |
| Reporting | HTML, Allure, JUnit XML |
| Accessibility | Axe-core (WCAG 2.1) |
| Auth | OIDC (auto-recovery on session expiry) |

### Key Design Decisions

1. **UI-based data seeding** — The .NET backend uses RPC endpoints (not REST), so test data is created through browser interactions rather than API calls
2. **Approval workflow fallback** — QA environment may not have approval workflows configured, so tests automatically detect and handle both "submit for approval" and "direct issue" paths
3. **Session guard** — Transparent OIDC re-authentication if session expires mid-test
4. **Serial test chains** — Lifecycle tests run sequentially to build on previous state, with cleanup in `afterAll`
5. **Centralized selectors** — All CSS selectors in a single `SEL` object for easy maintenance

---

## Test Execution

### Running Tests

```bash
# Full suite (~3 hours)
npx playwright test

# By module (5-30 min each)
npx playwright test --project=docuquest
npx playwright test --project=peoplequest
npx playwright test --project=system-setup
npx playwright test --project=auditquest
npx playwright test --project=ppapquest
npx playwright test --project=pprquest

# By priority
npx playwright test --grep @critical    # ~50 tests, ~15 min
npx playwright test --grep @smoke       # ~30 tests, ~5 min

# Fast iteration (skip pre-cleanup)
SKIP_CLEANUP=1 npx playwright test --project=docuquest
```

### Latest Full Run Results

| Metric | Count |
|--------|-------|
| Total Tests | 868 |
| Passed | ~543 |
| Failed | ~52 (pre-existing, tracked) |
| Skipped | ~153 (conditional — data-dependent) |
| Duration | ~3.2 hours |

### Known Issues

| Issue | Module | Status |
|-------|--------|--------|
| Active departments cannot be deleted | System Setup | Known bug (tracked) |
| Some System Controls pages have different names than sidebar | PPRQuest | SC names vary by config |
| PQ Training Completion flow depends on QA data | PeopleQuest | Conditional skip |

---

## Test Data Management

- **Naming convention:** All test entities use `E2E-{Feature}-{timestamp}` format
- **Automatic cleanup:** `test.afterAll()` hooks delete created documents via API
- **Pre-run cleanup:** Optional cleanup step removes stale E2E entities from previous runs
- **Data isolation:** Each test run uses unique timestamps to avoid collisions

---

## Reporting

| Report Type | Command | Output |
|------------|---------|--------|
| HTML | `npm run report` | Interactive browser report |
| Allure | `npm run allure:generate && npm run allure:open` | Rich dashboards with trends |
| JUnit XML | `FULL_REPORT=1 npx playwright test` | CI/CD integration |
| Screenshots | Automatic on failure | `test-results/` directory |
| Traces | Retained on failure | Playwright trace viewer |

---

## Coverage Summary

### What IS Covered
- Authentication (OIDC login, logout, session persistence, session recovery)
- Full CRUD lifecycle for all major entities across 6 modules
- Document workflow state machine (Draft -> Approval -> Issued -> Archive)
- Multi-user workflows (standard user + admin interactions)
- Cross-module session persistence and navigation
- Security (XSS, SQL injection, permission boundaries)
- Accessibility (WCAG compliance on AuditQuest pages)

### What Is NOT Covered (by design)
- API-level testing (backend is .NET RPC, not REST)
- Performance/load testing (separate concern)
- Mobile viewport testing (desktop-only portal)
- Multi-site testing (excluded per requirements)
- Email notification verification (external system)
- Multisite Test Environment, Lessons Learned, What's New, Help Center (excluded per requirements)

---

## Maintenance

| Activity | Frequency | Who |
|----------|-----------|-----|
| Run full suite | Daily (CI) or per PR | Automated |
| Review failures | After each run | QA Engineer |
| Update selectors | When UI changes | QA Engineer |
| Add new tests | Per feature/sprint | QA Engineer |
| Update test data | When QA env resets | QA Engineer |

---

*Generated by the E2E Test Suite — IntellaQuest QA Team*


  Running them                        
  # Against a different environment
  BASll threetsuit/s togltheg      oquestonline.com \
  npx playwright test --grep "@file-types|@share-permalink|@download"malink|@download"