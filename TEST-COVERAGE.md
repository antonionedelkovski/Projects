# E2E Test Coverage — IntellaQuest Portal

> 768 automated tests across 37 spec files, covering 5 modules + cross-module integration.
> Environment: QA (`portalqa.isoquestonline.com`) | Framework: Playwright | Tags: `@critical`, `@smoke`, `@e2e`, `@regression`

---

## Table of Contents

1. [DocuQuest (DQ) — Document Management](#1-docuquest-dq--document-management)
2. [PeopleQuest (PQ) — Training & Competence](#2-peoplequest-pq--training--competence)
3. [System Setup (SS) — Admin Configuration](#3-system-setup-ss--admin-configuration)
4. [AuditQuest (AQ) — Audit Management](#4-auditquest-aq--audit-management)
5. [PPAPQuest — PPAP Process Management](#5-ppapquest--ppap-process-management)
6. [Cross-Module Integration](#6-cross-module-integration)
7. [Coverage Gaps & Not Covered](#7-coverage-gaps--not-covered)

---

## 1. DocuQuest (DQ) — Document Management

**9 files, ~280 tests** | Gold standard: `dq-full-lifecycle.spec.ts`

### 1.1 Authentication (`dq-auth.spec.ts`) — 10 tests

| # | Test | What It Verifies | Tag |
|---|------|-----------------|-----|
| 01 | Unauthenticated redirect to login | OIDC login URL is correct | @critical @smoke |
| 02 | Valid credentials → dashboard | Login succeeds, dashboard loads with correct state | @critical @smoke |
| 03 | Invalid credentials → error | Error message shown on login page | @critical @smoke |
| 04 | Forgot password link | Link navigates to account recovery page | @critical @smoke |
| 05 | Back button after logout | No sensitive data exposed after logout | @regression |
| 06 | Logout → login page | Redirect to login with correct auth URL | @critical @regression |
| 07 | Dashboard after logout | Requires re-authentication | @critical @regression |
| 08 | Clear cookies mid-session | Redirects to login | @regression |
| 09 | Unauthenticated API requests | API requests rejected (401/403) | @regression |
| 10 | Page refresh preserves session | Session state survives refresh | @regression |

### 1.2 Upload (`dq-upload.spec.ts`) — 29 tests

| Group | What It Covers | Tests |
|-------|---------------|-------|
| **Draft Verification** @critical | Upload document, verify in Draft table, multiple sequential uploads | 01–03 |
| **File Validation** @critical | Empty file, size limits, duplicate title, missing required fields | 04–07 |
| **Upload Modal Interaction** @e2e | Cancel modal, verify no document created | 08–10 |
| **API Traffic Monitoring** @regression | Upload captures correct API calls, no server errors | 11–15 |
| **Form Validation** @critical @regression | Empty submit validation, skip title/file/profile/department | 16–21 |
| **Wizard Field Interaction** @e2e | Profile → Doc Type cascade, Reference Number enable, owner search | 22–29 |

### 1.3 Search & Navigation (`dq-search.spec.ts`) — 17 tests

| Group | What It Covers | Tests |
|-------|---------------|-------|
| **Search & Navigation** @smoke | Keyword search, partial match, empty results, special characters, result click | 01–08 |
| **Document Detail View** @regression | Click rows from Approvals/Draft/Issued tables → detail page | 09–11 |
| **Document CRUD Edge Cases** @regression | Create with all/minimum fields, search uploaded doc | 12–14 |
| **Advanced Search** @regression | Search by name, by document type, multi-criteria narrowing | 15–17 |

### 1.4 Document Detail (`dq-document-detail.spec.ts`) — 12 tests

| Group | What It Covers | Tests |
|-------|---------------|-------|
| **Preview — Viewer** @smoke | Preview button visible, clicking triggers action | 01–02 |
| **Preview — Multi-State** @regression | Preview on Draft/Issued/Approvals, unsupported file type, close preview | 03–08 |
| **Metadata & Links** @regression | Properties display, title matches upload, revision/status/dates, links functional | 09–12 |

### 1.5 Full Lifecycle (`dq-full-lifecycle.spec.ts`) — 10 tests ⭐ GOLD STANDARD

| Step | What It Verifies |
|------|-----------------|
| 1 | Upload new document with unique title |
| 2 | Document appears in Draft table |
| 3 | Navigate to detail, verify Draft state actions |
| 4 | Submit for approval (or Issue directly if no workflow) |
| 5 | Document moves from Drafts to Approvals/Issued |
| 6 | Navigate to Approvals, verify approval actions |
| 7 | Approve document → moves to Issued |
| 8 | Document appears in Issued Documents |
| 9 | Upload second document (system handles multiple) |
| 10 | Final verification — both documents trackable, dashboard intact |

### 1.6 Workflow State Machine (`dq-workflow.spec.ts`) — 16 tests

| Flow | What It Covers |
|------|---------------|
| **Approval path** | Upload → Draft → Submit → Approvals → Approve → Issued |
| **Rejection path** | Upload → Draft → Submit → Approvals → Reject → Change Requests |
| **Revision cycle** | Change Requests → Request Changes → Approvals → Approve → Issued |
| **Final state** | Both documents in correct final states, counts verified |

### 1.7 Multi-User (`dq-multi-user.spec.ts`) — 11 tests

| Flow | What It Covers |
|------|---------------|
| **Standard + Admin approval** | User uploads → User submits → Admin approves → User sees Issued |
| **Rejection + revision cycle** | User uploads → User submits → Admin rejects → User sees in Change Requests → User revises → Admin approves → Issued |

### 1.8 Revision UI (`dq-revision.spec.ts`) — 15 tests

| Group | What It Covers |
|-------|---------------|
| **Revision Flow** @e2e | Upload → Submit → Reject → Change Requests → Revise → Approve → Issued |
| **Comments & History** @regression | Add revision comment, comment persists, visible in audit trail, revision count increments |

### 1.9 Lifecycle Features (`dq-lifecycle-features.spec.ts`) — 17 tests

| Group | What It Covers |
|-------|---------------|
| **Periodic Review** @e2e | Configure periodic review schedule, issue with review, verify next review date |
| **Follow, Feedback, Roles** @regression | Follow document, submit feedback, role-based visibility (owner/approver/viewer), archive and verify |

---

## 2. PeopleQuest (PQ) — Training & Competence

**7 files, ~303 tests** | Uses generated CRUD tests via `generate-crud-tests.ts`

### 2.1 Dashboard (`pq-dashboard.spec.ts`) — 14 tests

| Group | What It Covers |
|-------|---------------|
| **Navigation Smoke** @smoke | Back navigation returns to PQ |
| **Tables Smoke** @smoke | Jobs table has data rows |
| **Dashboard Data** @e2e | Create Job/Course/Person → verify dashboard widgets → navigate to each entity list → cleanup |

### 2.2 Training Lifecycle (`pq-training.spec.ts`) — 29 tests

| Group | What It Covers |
|-------|---------------|
| **Full Training Lifecycle** @e2e | Job → Course → Person → verify dashboard → cleanup |
| **Training Records Flow** @e2e | Create record → verify in table → detail fields → status badges → filter → update → verify persist → delete |
| **Training Completion** @e2e | Create Course+Job+Person → find completion actions → complete agreement training → supervisor completes course → verify on Person detail → cleanup |

### 2.3 Competence (`pq-competence.spec.ts`) — 28 tests

| Group | What It Covers |
|-------|---------------|
| **Competence Assessment** @e2e | Create Competence Level → Course → Test → verify detail/fields → update → cleanup |
| **Training Effectiveness** @e2e | Create Course+Job+Person → effectiveness review → fill form → verify status → check Evaluation module → cleanup |
| **Evaluation of Competence** @regression | Page loads, table renders, click detail, filter by status, breadcrumbs |

### 2.4 Entity CRUD (`pq-entity-crud.spec.ts`) — ~100+ generated tests

| Entity | CRUD Operations | Notes |
|--------|----------------|-------|
| **Jobs** | Create, Read, Update, Delete | Modal form with `input#title` |
| **Courses** | Create, Read, Update, Delete | Modal form with `input#title` |
| **People/Personnel** | Create, Read, Update, Delete | + compliance indicators check |
| **Tests/Exams** | Create, Read, Update, Delete | Modal with `input#name` |
| **Training Records** | Read-only | + status filter + status badges |
| **Course Schedules** | Read-only | If available in QA |
| **Course Categories** | Read-only | If available in QA |
| **Test Groups** | Read-only | If available in QA |
| **Organization Chart** | Read-only | Page loads, heading visible |

Also includes:
- **Table Structure** @e2e — Column structure for Training Records, Tests, Jobs tables
- **Search & Filter** @e2e — Non-existent search, clear/reset, status filter, partial name search

### 2.5 Requirements & Linkage (`pq-requirements.spec.ts`) — ~14 tests

| Group | What It Covers |
|-------|---------------|
| **Job-Course Linkage** @e2e | Create Course+Job → add Course as Job requirement → verify bidirectional → remove → cleanup |
| **Person-Job Training Cascade** @e2e | Course+Job(+Course req)+Person(+Job) → Person shows required Course → Person appears in Job people → cleanup |

### 2.6 Reports (`pq-reports.spec.ts`) — 11 tests

| Group | What It Covers |
|-------|---------------|
| **Page Structure & Types** @e2e | Reports page loads, Job/Personnel/Training/Course/Test report types render with data |
| **Drill-Down & Export** @e2e | Row click detail, data completeness, export button, Test Usage tab |

### 2.7 Detail Integration (`pq-detail-integration.spec.ts`) — ~19 tests

| Group | What It Covers |
|-------|---------------|
| **Module Data Round-Trip** @e2e | Create Job+Course → cleanup (verifies PQ navigation cycle) |
| **Document Tab Integration** @e2e | DocuQuest document → PeopleQuest tab → add Job as requirement → bidirectional verify → remove → cleanup |
| **Persistent Entities** @regression | Create Job/Course/Person/Training Record → verify detail fields → cleanup |

---

## 3. System Setup (SS) — Admin Configuration

**4 files, ~185 tests** | Gold standard: `ss-admin-lifecycle.spec.ts`

### 3.1 Admin Lifecycle (`ss-admin-lifecycle.spec.ts`) — 13 tests ⭐ GOLD STANDARD

| Step | What It Verifies |
|------|-----------------|
| 1 | Create Department → verify in table |
| 2 | Create Permission Profile → verify in table → verify permissions section |
| 3 | Verify existing Site → verify in Sites table |
| 4 | Create Process → verify in table → verify detail section |
| 5 | All created entities exist in their tables |
| 6 | Dashboard functional after all operations |
| 7 | Cleanup — delete in reverse order |

### 3.2 Entity CRUD (`ss-entity-crud.spec.ts`) — ~50+ tests

| Group | What It Covers |
|-------|---------------|
| **Entity CRUD Lifecycle** @e2e | Create Dept → detail fields → update → verify → deactivate+delete |
| **Table CRUD Interactions** @e2e | Create Dept → click row → edit modal → search → Sites/Profiles/Processes tables |
| **Search & Filter** @e2e | Search by name, non-existent entity, clear search, Profiles/Processes search |
| **Dashboard Data** @e2e | Navigate from dashboard to Departments |
| **Generated CRUD** @regression | Departments, Sites, Roles (Profiles), Workflows (Processes) — full CRUD suites |

### 3.3 System Controls (`ss-system-controls.spec.ts`) — ~21+ tests

| What It Covers |
|---------------|
| Engineering change numbers, Document configurations, Publishing workflows, Document numbering schemes, Retention categories, Revision management, Compliance rules — each verified to load with table |

### 3.4 Roles & Settings (`ss-roles-settings.spec.ts`) — ~20+ tests

| Group | What It Covers |
|-------|---------------|
| **Permission Profiles Flow** @e2e | Create profile → verify table → permission checkboxes → toggle permission → verify persist → update name → delete |
| **Site Settings** @e2e | Settings page loads → save/cancel buttons work → cancel discards changes |
| **Generated CRUD** @regression | Settings CRUD, Email Settings CRUD (+ email template section) |

---

## 4. AuditQuest (AQ) — Audit Management

**6 files, ~125 tests** | Modern UI (not AngularJS)

### 4.1 Dashboard (`aq-dashboard.spec.ts`) — 13 tests

| Group | What It Covers |
|-------|---------------|
| **Navigation Smoke** @smoke | Back navigation returns to AQ |
| **Dashboard Verification** @e2e | Section headings, New audit button, search, section content, page reload, console errors, pending summary |
| **Audit Detail Tabs** @regression | Navigate to detail from list, tab navigation, breadcrumb nav |
| **Finding Categories** @regression | Findings page loads, category filter dropdown |

### 4.2 Audit Lifecycle (`aq-audit-lifecycle.spec.ts`) — 25 tests

| Group | What It Covers |
|-------|---------------|
| **Full Lifecycle** @e2e | Create audit → verify wizard → All Audits list → detail → Improvements → Schedule → Calendar → Certifications → SC → Settings → dashboard → sidebar consistency → cleanup |
| **Detail Interaction** @e2e | Action buttons present, breadcrumb back navigation |
| **Execution Workflow** @e2e | Dashboard → All Audits → detail page → tabs → Improvements → detail → Schedules → dashboard → no console errors |

### 4.3 Schedule & Findings (`aq-schedule-findings.spec.ts`) — 19 tests

| Group | What It Covers |
|-------|---------------|
| **Schedule Plan CRUD** @e2e | All audit plans → Add form → verify list → Attention/Expire/Expired sub-pages → reload persist → cleanup |
| **Findings Management** @e2e | Improvements list → Add button → detail → categories → Improvement category/types/Root cause/Source SC pages |
| **Audit Views** @e2e | My audits, All audits, breadcrumb updates |

### 4.4 CRUD Operations (`aq-crud.spec.ts`) — 24 tests

| Group | What It Covers |
|-------|---------------|
| **List Page Interactions** @e2e | SC Add button, Certifications list |
| **Search & Navigation** @e2e | Search combobox, sub-menu navigation (Audits/Improvements/Calendar), breadcrumbs |
| **Module Data Round-Trip** @e2e | Dashboard → Schedules → Findings → dashboard persist |
| **Audit CRUD** @regression | Create via wizard → Read → detail → Update → verify → Delete → sort |
| **Schedule Plan CRUD** @regression | Navigate → Create → Read → Delete |
| **Findings & Checklists** @regression | Findings Add button + detail, Checklist groups page + reload |

### 4.5 System Controls (`aq-system-controls.spec.ts`) — 17 tests

| Group | What It Covers |
|-------|---------------|
| **Checklist Groups** @regression | Navigate, detail page, search |
| **SC Navigation** @regression | Checklist groups/Standards/Audit types/Finding types/categories/scopes |
| **Schedule & Findings** @regression | Schedule table, findings categories |
| **SC CRUD** @regression | Audit types Add + form + delete |
| **Certifications** @regression | List content, detail, sub-page navigation |
| **Accessibility** @regression | WCAG violations on Dashboard/All Audits/Improvements/Settings |

### 4.6 Deep Validation (`aq-deep-validation.spec.ts`) — 14 tests

| Group | What It Covers |
|-------|---------------|
| **SC Entity CRUD** @e2e | Create Audit Type → search → detail → delete |
| **Findings Search & Detail** @e2e | Search findings → detail data fields → navigate back |
| **Audit Detail Tabs** @e2e | Switch tabs → content changes, valid status + action buttons |
| **Schedule Plan Detail** @e2e | Open plan detail → verify real data |
| **Calendar Navigation** @e2e | Switch calendar sub-menus, date navigation |
| **Checklist Drill-Down** @e2e | Open checklist group → items/structure → go back |
| **Multi-Module Journey** @e2e | Dashboard → audits → detail → findings → detail → dashboard |

---

## 5. PPAPQuest — PPAP Process Management

**4 files, 45 tests** | Modern UI (same framework as AQ)

### 5.1 Dashboard (`ppap-dashboard.spec.ts`) — 10 tests

| Group | What It Covers |
|-------|---------------|
| **Layout** @smoke | Dashboard heading, sidebar links, sections (pending/requests/draft), status tabs |
| **Search & Navigation** @e2e | Search combobox, row click → detail, New PPAP wizard, sidebar nav (All PPAP/Settings/SC) |
| **Data & Status** @regression | Table columns + status badges, export + pagination on All PPAP |

### 5.2 Lifecycle (`ppap-lifecycle.spec.ts`) — 12 tests ⭐ GOLD STANDARD

| Step | What It Verifies |
|------|-----------------|
| 01 | Create PPAP — Step 1 (Details) via 4-step wizard |
| 02 | Wizard Step 2 — additional details |
| 03 | Wizard Step 3 — assign PPAP Team |
| 04 | Wizard Step 4 — configure Requirements and Save |
| 05 | PPAP appears in dashboard + detail page loads |
| 06 | Detail shows correct data (timeline, title, team) |
| 07 | All tabs visible on detail page |
| 08 | Edit PPAP details and team |
| 09 | PPAP in "All PPAP" list |
| 10 | Delete the created PPAP |
| 11 | Deleted PPAP no longer in All PPAP |
| 12 | Wizard validation, cancel, back, auto-ID |

### 5.3 Detail Features (`ppap-detail-features.spec.ts`) — 8 tests

| Group | What It Covers |
|-------|---------------|
| **Tabs** @regression | All 6 tabs load (Details, Requirements, Last rejected, Attachments, Discussion, History), requirements count+clickability |
| **Actions & Timeline** @regression | Export dropdown, cancel confirmation, progress timeline stages + toggle, "Need help" link |
| **Field Values** @e2e | PPAP/First Review/Approval status badges, maturity/dates/created-modified by, heading visible |

### 5.4 System Controls (`ppap-system-controls.spec.ts`) — 15 tests

| Group | What It Covers |
|-------|---------------|
| **SC Navigation** @smoke | Levels, Requirements, Requirement Types, Personnel Groups, Functional Responsibilities, Part Number PPAP Criterias, Reasons for Submission, Reject Reasons |
| **SC CRUD** @e2e | Table data, Add button, Create entity, Read entity, Delete entity |
| **Settings** @regression | Page loads, general tab + toggles, notifications tab, configure fields tab, reports + help article tabs |
| **Color Part Number** @regression | Page loads with table columns |
| **All PPAP Features** @regression | Search panel + batch actions |

---

## 6. Cross-Module Integration

**2 files, ~21 tests**

### 6.1 Cross-Module (`cross-module.spec.ts`) — 11 tests

| Group | What It Covers |
|-------|---------------|
| **Four-App Round Trip** @critical | Session persists across DQ → PQ → SS → AQ → DQ |
| **AQ ↔ DQ Navigation** @e2e | Username consistent, dashboard loads after cross-visit, session intact on return |
| **DQ ↔ PQ Integration** @e2e | Upload in DQ → verify in drafts → PQ dashboard loads → PQ Jobs has data → return to DQ intact |

### 6.2 Quality Manager Workflow (`quality-manager-daily-workflow.spec.ts`) — 10 tests

| Step | What It Verifies |
|------|-----------------|
| 01 | Start in System Setup — departments list loads |
| 02 | Navigate to DocuQuest — upload new document |
| 03 | Submit document for approval |
| 04 | Navigate to PeopleQuest — Jobs page loads |
| 05 | PQ Dashboard — training widgets visible |
| 06 | Navigate to AuditQuest — dashboard sections |
| 07 | AQ Audits — audit list accessible |
| 08 | Return to DocuQuest — document in correct tab |
| 09 | Document title matches across round-trip |
| 10 | Dashboard intact after full workflow |

---

## 7. Coverage Gaps & Not Covered

### Explicitly NOT Tested (per CLAUDE.md)
- Multisite Test Environment
- US (module)
- Lessons Learned
- "What's new" modal content
- Join Our Community
- Help Center links

### Known Gaps / Low Coverage Areas

| Area | Current Coverage | Gap |
|------|-----------------|-----|
| **DQ: Notifications** | Not tested | Email notifications, in-app notification bell, read/unread |
| **DQ: Collaboration Portal** | Not tested | External sharing, portal access |
| **DQ: Rendering Settings** | Selectors defined, not tested | Coversheet, footer, watermark configuration |
| **DQ: i18n / Language** | Selectors defined, not tested | Language switching, translated content |
| **DQ: Sticky Notes** | Selectors defined, not tested | Add/edit/delete sticky notes, pending/completed columns |
| **DQ: QR Codes** | Selectors defined, not tested | Generate, current version vs. permalink, download |
| **DQ: Document Types CRUD** | Generated CRUD only | No domain-specific tests for type configuration |
| **PQ: Skill Matrix** | Not tested | If exists in QA |
| **PQ: Induction Checklists** | Not tested | If exists in QA |
| **PQ: Succession Planning** | Not tested | If exists in QA |
| **SS: Customer/Contact/Supplier** | Not tested | ui-select parent relationships |
| **SS: Email Template Content** | Tab visible only | No template editing or preview |
| **AQ: Audit Execution** | Navigation only | No actual audit field filling, checklist completion, finding creation during audit |
| **AQ: Audit Reports** | Page navigation only | No report generation, PDF export, schedule reports |
| **AQ: Corrective Actions** | Not tested | CAPA workflow if exists |
| **PPAP: Submission Workflow** | Navigation + CRUD | No actual PPAP submission to customer, review cycle |
| **PPAP: Requirements Completion** | Tab visible | No requirement-by-requirement fill/upload |
| **PPAP: Notifications** | Not tested | Email/in-app notifications for PPAP events |
| **Integration: DQ ↔ AQ** | Session only | No document-to-audit linkage |
| **Integration: PQ ↔ AQ** | Not tested | Auditor qualifications, training requirements |
| **Performance** | Not tested | Page load times, large dataset handling |
| **Mobile / Responsive** | Not tested | Viewport sizes, touch interactions |
| **Accessibility** | AQ only (4 tests) | DQ/PQ/SS/PPAP have no WCAG tests |

### Coverage Summary by Priority

| Priority | Module | Estimated Coverage |
|----------|--------|--------------------|
| High | DocuQuest — Core workflow | ✅ 90% (upload → approve → issue) |
| High | DocuQuest — Authentication | ✅ 95% (login, logout, session) |
| High | PeopleQuest — Entity CRUD | ✅ 85% (Jobs, Courses, People, Tests) |
| High | PeopleQuest — Training flow | ✅ 80% (lifecycle, completion, requirements) |
| Medium | System Setup — Admin config | ✅ 75% (Dept, Profile, Site, Process) |
| Medium | AuditQuest — Navigation | ✅ 85% (all modules, tabs, breadcrumbs) |
| Medium | AuditQuest — CRUD | ✅ 60% (audit create limited by complex wizard) |
| Medium | PPAPQuest — Lifecycle | ✅ 70% (create, detail, edit, delete) |
| Low | Notifications | ❌ 0% |
| Low | Rendering/i18n | ❌ 0% |
| Low | Accessibility | ⚠️ 10% (AQ only) |
| Low | Performance | ❌ 0% |
