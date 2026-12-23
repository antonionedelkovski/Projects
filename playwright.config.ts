import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import { ENV } from './config/env';
import { TIMEOUTS } from './config/timeouts';

dotenv.config();

// Resolve BASE_URL through @config/env so the env shape lives in one place and
// matches the resolution tests use (rule architecture.md #19).
const BASE_URL = process.env.BASE_URL || ENV.baseUrl;

/** Skip pre-run cleanup for faster iteration: SKIP_CLEANUP=1 npx playwright test */
const SKIP_CLEANUP = !!process.env.SKIP_CLEANUP;

/** Run one-off probe projects (form-field/tenant probes, user creation). Opt-in. */
const RUN_PROBES = !!process.env.RUN_PROBES;

/** Shared browser + auth config for all test projects */
const CHROME_WITH_AUTH = {
  ...devices['Desktop Chrome'],
  storageState: '.auth/user.json',
} as const;

/**
 * Standard project shape for modules that depend only on ensure-data and use
 * the default auth session. Most non-DQ/PQ/SS modules follow this pattern;
 * this helper collapses the boilerplate.
 *
 * @param name           Module name (also used to build the testMatch regex)
 * @param workers        1 = serial (lifecycle modules), 4 = parallel (dashboard-only)
 * @param fullyParallel  Enable Playwright parallel-within-file (dashboard-only)
 */
function ensureDataModule(
  name: string,
  { workers = 1, fullyParallel = false }: { workers?: number; fullyParallel?: boolean } = {},
) {
  return {
    name,
    testMatch: new RegExp(`${name}/`),
    workers,
    ...(fullyParallel ? { fullyParallel: true } : {}),
    use: CHROME_WITH_AUTH,
    dependencies: ['ensure-data'],
  };
}

/**
 * Same shape as `ensureDataModule` but depends on `auth-setup` only — for
 * standalone modules that create their own data and never read the
 * DQ/PQ/AQ/PPAP/PPR seed that `ensure-data` produces. Skipping `ensure-data`
 * drops its 7-module check (~30-90s) from single-module runs.
 */
function authOnlyModule(
  name: string,
  { workers = 1, fullyParallel = false }: { workers?: number; fullyParallel?: boolean } = {},
) {
  return {
    name,
    testMatch: new RegExp(`${name}/`),
    workers,
    ...(fullyParallel ? { fullyParallel: true } : {}),
    use: CHROME_WITH_AUTH,
    dependencies: ['auth-setup'],
  };
}

export default defineConfig({
  testDir: './tests',
  globalTeardown: './src/global-teardown.ts',
  timeout: 60_000,
  fullyParallel: false, // default off — projects opt-in below
  forbidOnly: !!process.env.CI,
  // Local: 0 — new flake surfaces immediately during authoring instead of being
  // masked by an auto-retry. CI keeps 2 to absorb qa-auto's transient 5xx.
  retries: process.env.CI ? 2 : 0,
  // CI: 50% of vCPUs (typically 1-2 on ubuntu-latest). Local: 8 workers default
  // (16 caused OOM with 22 worker exits on a 16GB dev machine — full-20260518 run).
  // Override locally: PLAYWRIGHT_WORKERS=12 npx playwright test
  workers: Number(process.env.PLAYWRIGHT_WORKERS ?? (process.env.CI ? 1 : 8)),
  // Stop before the CI job limit kills the run, so reports are still written.
  globalTimeout: process.env.CI
    ? Number(process.env.PW_GLOBAL_TIMEOUT_MIN ?? TIMEOUTS.ciRunMinutes) * 60_000
    : 0,

  reporter: [
    // No `list` reporter: it emits Unicode glyphs (› ✓ ✘) that mojibake when
    // stdout is redirected to a file and read with Windows PowerShell's
    // Get-Content (ANSI default). TestLogReporter covers verbose output in ASCII.
    ['./src/reporters/test-log-reporter.ts'],
    ['./src/reporters/history-reporter.ts'],
    ['html', { open: 'never' }],
    ...(process.env.FULL_REPORT ? [
      ['json', { outputFile: 'results/results.json' }] as ['json', { outputFile: string }],
      ['junit', { outputFile: 'results/junit.xml' }] as ['junit', { outputFile: string }],
      ['allure-playwright'] as ['allure-playwright'],
    ] : []),
    ...(process.env.CI ? [['github'] as [string], ['blob'] as [string]] : []),
  ],

  expect: {
    timeout: 10_000,
  },

  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    ignoreHTTPSErrors: true,
    // qa-auto WAF blocks requests with "HeadlessChrome" in the UA. Override
    // with a normal Chrome UA so tests can hit the tenant.
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.7632.6 Safari/537.36',
  },

  projects: [
    // ─────────────────────────────────────────────
    // 🔐 AUTH SETUP — split per role so a normal run only auths the standard user.
    //
    // Default: `auth-setup` runs ONLY the standard-user OIDC login (saves ~30s/run
    // by not auth'ing reader+contributor every time). Projects that need a
    // role-specific session (admin, reader, contributor) opt in by depending on
    // the matching auth-setup-<role> project.
    //
    // Why 4 projects (not 4 files): `auth.setup.ts` already has 4 named setup()
    // blocks — using `grep` here selects which one each project runs without
    // duplicating the OIDC login logic.
    // ─────────────────────────────────────────────
    {
      name: 'auth-setup',
      testDir: './tests/setup',
      testMatch: /auth\.setup\.ts/,
      grep: /authenticate via OIDC login/,
      workers: 1,
      // OIDC redirect-chain (login → /callback → app) on cold start exceeds the
      // global 60s nav cap. Bumped to 90s to absorb redirect settling without
      // burning a CI retry.
      // retries:1 at the project level gives a third attempt with a fresh browser
      // context when qa-auto is unreachable for the full 2-attempt internal window
      // (~130s). The internal MAX_RETRIES=2 handles transient redirects; this
      // handles genuine multi-minute outages.
      retries: 1,
      use: { navigationTimeout: 90_000 },
    },
    {
      name: 'auth-setup-admin',
      testDir: './tests/setup',
      testMatch: /auth\.setup\.ts/,
      grep: /authenticate admin via OIDC login/,
      workers: 1,
      retries: 1,
      use: { navigationTimeout: 90_000 },
      // When DQ_ADMIN_USERNAME == DQ_USERNAME (single-user setup), this block
      // copies user.json → admin.json instead of doing a fresh OIDC login.
      // user.json must exist for the copy to land — so depend on auth-setup.
      dependencies: ['auth-setup'],
    },
    {
      name: 'auth-setup-reader',
      testDir: './tests/setup',
      testMatch: /auth\.setup\.ts/,
      grep: /authenticate reader via OIDC login/,
      workers: 1,
      retries: 1,
      use: { navigationTimeout: 90_000 },
      // Reader auth currently never falls back to user.json (it skips silently
      // if env vars are missing), but keeping standard auth as a dep is cheap
      // and makes the chain consistent with admin/contributor.
      dependencies: ['auth-setup'],
    },
    {
      name: 'auth-setup-contributor',
      testDir: './tests/setup',
      testMatch: /auth\.setup\.ts/,
      grep: /authenticate contributor via OIDC login/,
      workers: 1,
      retries: 1,
      use: { navigationTimeout: 90_000 },
      dependencies: ['auth-setup'],
    },

    // ─────────────────────────────────────────────
    // 🔬 ONE-OFF PROBES — opt-in via RUN_PROBES=1
    //    These projects exist for ad-hoc tenant/form-field probing and user
    //    creation. They are excluded from default runs so the full suite
    //    doesn't pick them up. Run explicitly with --project=<probe-name>:
    //      RUN_PROBES=1 npx playwright test --project=probe-qa-auto
    // ─────────────────────────────────────────────
    ...(RUN_PROBES ? [
      // One-off: create the 3 automation users
      {
        name: 'create-automation-users',
        testDir: './tests/setup',
        testMatch: /create-automation-users\.setup\.ts/,
        workers: 1,
      },
      // Probe qa-auto tenant structure
      {
        name: 'probe-qa-auto',
        testDir: './tests/setup',
        testMatch: /probe-qa-auto\.setup\.ts/,
        workers: 1,
      },
      // Probe user form fields (headed)
      {
        name: 'probe-user-form',
        testDir: './tests/setup',
        testMatch: /probe-user-form\.setup\.ts/,
        workers: 1,
      },
      // Probe upload modal structure
      {
        name: 'probe-upload-form',
        testDir: './tests/setup',
        testMatch: /probe-upload-form\.setup\.ts/,
        workers: 1,
      },
      // Probe Personnel Add User form
      {
        name: 'probe-personnel-form',
        testDir: './tests/setup',
        testMatch: /probe-personnel-form\.setup\.ts/,
        workers: 1,
        use: CHROME_WITH_AUTH,
        dependencies: ['auth-setup'],
      },
      // Live-app discovery probes
      {
        name: 'probe-gage-discovery',
        testDir: './tests/setup',
        testMatch: /gage-discovery\.probe\.ts/,
        workers: 1,
        use: CHROME_WITH_AUTH,
        dependencies: ['auth-setup'],
      },
      // Probe DQ header notification panel DOM
      {
        name: 'probe-notification-panel',
        testDir: './tests/setup',
        testMatch: /notification-panel-discovery\.probe\.ts/,
        workers: 1,
        use: CHROME_WITH_AUTH,
        dependencies: ['auth-setup'],
      },
      // Probe Supplier Add form
      {
        name: 'probe-supplier-form',
        testDir: './tests/setup',
        testMatch: /probe-supplier-form\.setup\.ts/,
        workers: 1,
        use: CHROME_WITH_AUTH,
        dependencies: ['auth-setup'],
      },
      // Verify the 3 automation users can authenticate
      {
        name: 'probe-automation-users',
        testDir: './tests/setup',
        testMatch: /probe-automation-users\.setup\.ts/,
        workers: 1,
      },
      // Probe SS All Personnel → Create Person form (human-driven)
      {
        name: 'probe-ss-create-person',
        testDir: './tests/setup',
        testMatch: /probe-ss-create-person\.setup\.ts/,
        workers: 1,
        use: { ...devices['Desktop Chrome'], storageState: '.auth/admin.json' },
        dependencies: ['auth-setup-admin'],
      },
      // Probe SS "New Membership user" form (auto-clicks button, captures fields)
      {
        name: 'probe-ss-new-membership-user',
        testDir: './tests/setup',
        testMatch: /probe-ss-new-membership-user\.setup\.ts/,
        workers: 1,
        use: { ...devices['Desktop Chrome'], storageState: '.auth/admin.json' },
        dependencies: ['auth-setup-admin'],
      },
    ] : []),

    // ─────────────────────────────────────────────
    // 📦 ENSURE TEST DATA (idempotent — creates entities only if tables are empty)
    // ─────────────────────────────────────────────
    {
      name: 'ensure-data',
      testDir: './tests/setup',
      testMatch: /ensure-test-data\.setup\.ts/,
      // 7 module checks are independent (DQ/PQ-Jobs/Courses/People/AQ/PPAP/PPR).
      // Each opens its own browser context — safe to parallelize.
      workers: 3,
      fullyParallel: true,
      use: CHROME_WITH_AUTH,
      dependencies: ['auth-setup'],
    },

    // ─────────────────────────────────────────────
    // 🧹 PRE-RUN CLEANUP (delete leftover E2E-* from interrupted runs)
    //    Skip with: SKIP_CLEANUP=1 npx playwright test
    // ─────────────────────────────────────────────
    ...(!SKIP_CLEANUP ? [{
      name: 'pre-cleanup',
      testDir: './tests/setup',
      testMatch: /pre-run-cleanup\.setup\.ts/,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['auth-setup'],
    }] : []),

    // ─────────────────────────────────────────────
    // 📋 ENSURE "Test" DOCUMENT PROFILE EXISTS
    //    Looks up the profile by name; creates it via UI if missing.
    //    Writes GUID to .test-data/test-profile.json for approval-setup.
    //    Needs admin auth (System Controls → Document Profiles).
    // ─────────────────────────────────────────────
    {
      name: 'ensure-test-profile',
      testDir: './tests/setup',
      testMatch: /ensure-test-profile\.setup\.ts/,
      workers: 1,
      use: {
        ...devices['Desktop Chrome'],
        storageState: '.auth/admin.json',
      },
      dependencies: ['auth-setup-admin'],
    },

    // ─────────────────────────────────────────────
    // ✅ APPROVAL WORKFLOW SETUP (needs admin permissions)
    // ─────────────────────────────────────────────
    {
      name: 'approval-setup',
      testDir: './tests/setup',
      testMatch: /configure-approval-workflow\.setup\.ts/,
      workers: 1,
      use: {
        ...devices['Desktop Chrome'],
        storageState: '.auth/admin.json',
      },
      // Needs admin auth (storageState=admin.json). ensure-test-profile must
      // run first — approval-setup reads the profile GUID from the state file
      // it writes.
      dependencies: ['auth-setup-admin', 'ensure-test-profile'],
    },

    // ─────────────────────────────────────────────
    // 🌱 DATA SEED
    // ─────────────────────────────────────────────
    {
      name: 'data-seed',
      testDir: './tests/setup',
      testMatch: /data-seed\.setup\.ts/,
      workers: 1,
      use: CHROME_WITH_AUTH,
      // approval-setup MUST run before data-seed: data-seed uploads documents
      // with the "Test" profile, and the upload wizard's Step 3 ("Permissions
      // and Approval") requires an approver to be picked from a profile-level
      // workflow config. Without approval-setup, the Approver picker is empty,
      // every upload stalls on Step 3, and the wizard "Save and close"-fallback
      // leaves docs in a broken "Continue wizard form" state.
      dependencies: SKIP_CLEANUP
        ? ['ensure-data', 'approval-setup']
        : ['pre-cleanup', 'ensure-data', 'approval-setup'],
    },

    // ─────────────────────────────────────────────
    // 🧪 DOCUQUEST — split into 3 projects that run in parallel
    //
    // Files within a project are still serial (workers=1) to preserve
    // file-level state contracts. But the 3 projects run concurrently
    // as independent Playwright projects, cutting wall-clock roughly in
    // half compared to one big serial docuquest project.
    //
    // Grouping rationale:
    //   workflow  — full lifecycle/state-machine specs that create their own
    //               docs and walk Draft → Approvals → Issued → Archived
    //   isolated  — specs where every test creates its own E2E-${Date.now()}
    //               doc and cleans up; no reads of seeded data
    //   shared    — specs that READ or modify the E2E-SEED-* docs (detail,
    //               sticky-notes, search, frontpage); also dq-auth which
    //               can disturb OIDC sessions (session-guard re-auths)
    //
    // testIgnore excludes probe-toolbar.spec.ts which is an ad-hoc probe.
    // ─────────────────────────────────────────────
    {
      name: 'docuquest-workflow',
      testMatch: /docuquest\/(dq-lifecycle|dq-workflow|lifecycle)\.spec\.ts/,
      workers: 1,
      // Lifecycle tests can run 5-10min each; floor the project to TIMEOUTS.lifecycle (600s)
      // so a test that forgets `test.setTimeout()` doesn't silently die at the global 60s.
      timeout: TIMEOUTS.lifecycle,
      use: CHROME_WITH_AUTH,
      dependencies: ['data-seed'],
    },
    {
      name: 'docuquest-isolated',
      testMatch: /docuquest\/(dq-upload|dq-negative-validation|dq-security|dq-role-boundaries|upload-draft)\.spec\.ts/,
      workers: 1,
      timeout: TIMEOUTS.lifecycle,
      use: CHROME_WITH_AUTH,
      dependencies: ['data-seed'],
    },
    {
      name: 'docuquest-shared',
      testMatch: /docuquest\/(dq-detail|dq-sticky-notes|dq-search|dq-frontpage|dq-auth|dq-notifications|dq-dashboard-interactions)\.spec\.ts/,
      workers: 1,
      timeout: TIMEOUTS.lifecycle,
      use: CHROME_WITH_AUTH,
      dependencies: ['data-seed'],
    },

    // ─────────────────────────────────────────────
    // 🔑 ROLE PERMISSIONS (3 projects — one per role)
    //    Grep-based routing: each project loads its role's storage state
    //    and runs ALL tests across all permission spec files tagged with
    //    its role. This way per-module spec files cover all 3 roles in
    //    @reader/@contributor/@admin describe blocks.
    //    Run individually:
    //      npx playwright test --project=permissions-reader
    //      npx playwright test --project=permissions-contributor
    //      npx playwright test --project=permissions-admin
    // ─────────────────────────────────────────────
    {
      name: 'permissions-reader',
      testMatch: /permissions\/.*\.spec\.ts/,
      grep: /@reader/,
      workers: 1,
      use: {
        ...devices['Desktop Chrome'],
        storageState: '.auth/reader.json',
      },
      // Needs reader auth (storageState=reader.json). data-seed pulls in standard + admin transitively.
      dependencies: ['auth-setup-reader', 'data-seed'],
    },
    {
      name: 'permissions-contributor',
      testMatch: /permissions\/.*\.spec\.ts/,
      grep: /@contributor/,
      workers: 1,
      use: {
        ...devices['Desktop Chrome'],
        storageState: '.auth/contributor.json',
      },
      // Needs contributor auth (storageState=contributor.json). data-seed pulls in standard + admin transitively.
      dependencies: ['auth-setup-contributor', 'data-seed'],
    },
    {
      name: 'permissions-admin',
      testMatch: /permissions\/.*\.spec\.ts/,
      grep: /@admin/,
      workers: 1,
      use: {
        ...devices['Desktop Chrome'],
        storageState: '.auth/admin.json',
      },
      // Needs admin auth. data-seed pulls in standard transitively.
      dependencies: ['auth-setup-admin', 'data-seed'],
    },

    // ─────────────────────────────────────────────
    // 👥 PEOPLEQUEST (10 files, 231 tests)
    //    workers=1: serial — entity creation conflicts at higher parallelism
    // ─────────────────────────────────────────────
    {
      name: 'peoplequest',
      testMatch: /peoplequest\//,
      workers: 1,
      timeout: TIMEOUTS.lifecycle,
      use: CHROME_WITH_AUTH,
      dependencies: ['data-seed'],
    },

    // ─────────────────────────────────────────────
    // 🌱 SS SEED (shared Department, Profile, Process)
    // ─────────────────────────────────────────────
    {
      name: 'ss-seed',
      testDir: './tests/setup',
      testMatch: /ss-seed\.setup\.ts/,
      workers: 1,
      use: CHROME_WITH_AUTH,
      // SS creates its own Department/Profile/Process. It does not consume any
      // DQ/PQ/AQ/PPAP/PPR data, so `ensure-data` (which navigates 5 modules)
      // is dropped from this chain.
      dependencies: SKIP_CLEANUP ? ['auth-setup'] : ['pre-cleanup'],
    },

    // ─────────────────────────────────────────────
    // 🧹 SS CLEANUP (teardown)
    // ─────────────────────────────────────────────
    {
      name: 'ss-cleanup',
      testDir: './tests/setup',
      testMatch: /ss-cleanup\.teardown\.ts/,
      workers: 1,
      use: CHROME_WITH_AUTH,
    },

    // ─────────────────────────────────────────────
    // ⚙ SYSTEM SETUP (7 files, 107 tests)
    //    workers=3: sc-tables, sc-crud, business-logic can overlap
    // ─────────────────────────────────────────────
    {
      name: 'system-setup',
      testMatch: /system-setup\//,
      workers: 3,
      use: CHROME_WITH_AUTH,
      dependencies: ['ss-seed'],
      teardown: 'ss-cleanup',
    },

    // ─────────────────────────────────────────────
    // 🔍 AUDITQUEST (6 files, 112 tests)
    //    workers=2: files are mostly independent (read + navigate)
    // ─────────────────────────────────────────────
    {
      name: 'auditquest',
      testMatch: /auditquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: SKIP_CLEANUP ? ['ensure-data'] : ['pre-cleanup', 'ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📋 PPAPQUEST (5 files, 49 tests)
    //    workers=1: lifecycle must create data before detail tests use it
    // ─────────────────────────────────────────────
    {
      name: 'ppapquest',
      testMatch: /ppapquest\//,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: SKIP_CLEANUP ? ['ensure-data'] : ['pre-cleanup', 'ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🧩 SIMPLE MODULE PROJECTS (12)
    //    workers=1  → lifecycle modules (data creation must complete before
    //                  subsequent tests in the same module read it)
    //    workers=4 + fullyParallel=true → dashboard-only modules (read-only,
    //                  safe to parallelize across files)
    //
    //    pprquest reads PPR seed data → ensureDataModule (depends on ensure-data).
    //    The other 11 create their own data and never read the DQ/PQ/AQ/PPAP/PPR
    //    seed → authOnlyModule (depends on auth-setup only, skips the ensure-data
    //    7-module check). Both helpers are defined at the top of this file.
    // ─────────────────────────────────────────────
    ensureDataModule('pprquest'),
    authOnlyModule('cipquest'),
    authOnlyModule('gagequest'),
    authOnlyModule('recordquest'),
    authOnlyModule('projectquest', { workers: 4, fullyParallel: true }),
    authOnlyModule('inspectionquest', { workers: 4, fullyParallel: true }),
    authOnlyModule('pmquest', { workers: 4, fullyParallel: true }),
    authOnlyModule('surveyquest', { workers: 4, fullyParallel: true }),
    authOnlyModule('knowledgequest', { workers: 4, fullyParallel: true }),
    authOnlyModule('mocquest', { workers: 4, fullyParallel: true }),
    authOnlyModule('ehsquest', { workers: 4, fullyParallel: true }),
    authOnlyModule('supplierquest', { workers: 4, fullyParallel: true }),

    // ─────────────────────────────────────────────
    // 🔗 INTEGRATION (3 files, 33 tests)
    //    workers=1: cross-module tests are inherently sequential
    // ─────────────────────────────────────────────
    {
      name: 'integration',
      testMatch: /integration\//,
      workers: 1,
      timeout: TIMEOUTS.lifecycle,
      use: CHROME_WITH_AUTH,
      dependencies: ['data-seed'],
    },

    // ─────────────────────────────────────────────
    // 🖥 FRONTEND (UI validation — file types, permalink, download)
    //    Self-contained: each spec uploads its own data, no data-seed needed.
    //    npx playwright test --project=frontend
    // ─────────────────────────────────────────────
    {
      name: 'frontend',
      testDir: './tests/docuquest',
      testMatch: /dq-(upload|share-permalink|download-issued)\.spec\.ts/,
      grep: /@file-types|@share-permalink|@download/,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📸 VISUAL REGRESSION (opt-in)
    // ─────────────────────────────────────────────
    {
      name: 'visual-regression',
      grep: process.env.RUN_VR ? undefined : /@visual-regression-opt-in/,
      testDir: './tests/visual-regression',
      testMatch: /vr-.*\.spec\.ts/,
      workers: 1,
      use: {
        ...CHROME_WITH_AUTH,
        viewport: { width: 1280, height: 720 },
        video: 'off',
        trace: 'off',
      },
      dependencies: ['data-seed'],
      expect: {
        toHaveScreenshot: {
          maxDiffPixelRatio: 0.01,
          animations: 'disabled',
        },
      },
    },
  ],
});
