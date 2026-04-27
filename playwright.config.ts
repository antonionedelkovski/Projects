import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config();

const BASE_URL = process.env.BASE_URL || 'https://portalqa.isoquestonline.com';

/** Skip pre-run cleanup for faster iteration: SKIP_CLEANUP=1 npx playwright test */
const SKIP_CLEANUP = !!process.env.SKIP_CLEANUP;

/** Shared browser + auth config for all test projects */
const CHROME_WITH_AUTH = {
  ...devices['Desktop Chrome'],
  storageState: '.auth/user.json',
} as const;

export default defineConfig({
  testDir: './tests',
  globalTeardown: './src/global-teardown.ts',
  timeout: 60_000,
  fullyParallel: false, // default off — projects opt-in below
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? '50%' : 2, // 2 workers — QA server can't handle more

  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ...(process.env.FULL_REPORT ? [
      ['json', { outputFile: 'results/results.json' }] as ['json', { outputFile: string }],
      ['junit', { outputFile: 'results/junit.xml' }] as ['junit', { outputFile: string }],
      ['allure-playwright'] as ['allure-playwright'],
    ] : []),
    ...(process.env.CI ? [['github'] as [string]] : []),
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
    // 🔐 AUTH SETUP
    // ─────────────────────────────────────────────
    {
      name: 'auth-setup',
      testDir: './tests/setup',
      testMatch: /auth\.setup\.ts/,
      workers: 1,
    },

    // One-off: create the 3 automation users (run on-demand only)
    {
      name: 'create-automation-users',
      testDir: './tests/setup',
      testMatch: /create-automation-users\.setup\.ts/,
      workers: 1,
    },

    // One-off: probe qa-auto tenant structure
    {
      name: 'probe-qa-auto',
      testDir: './tests/setup',
      testMatch: /probe-qa-auto\.setup\.ts/,
      workers: 1,
    },

    // One-off: probe user form fields
    {
      name: 'probe-user-form',
      testDir: './tests/setup',
      testMatch: /probe-user-form\.setup\.ts/,
      workers: 1,
    },

    // One-off: probe upload modal structure
    {
      name: 'probe-upload-form',
      testDir: './tests/setup',
      testMatch: /probe-upload-form\.setup\.ts/,
      workers: 1,
    },

    // ─────────────────────────────────────────────
    // 📦 ENSURE TEST DATA (idempotent — creates entities only if tables are empty)
    // ─────────────────────────────────────────────
    {
      name: 'ensure-data',
      testDir: './tests/setup',
      testMatch: /ensure-test-data\.setup\.ts/,
      workers: 1,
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
      dependencies: ['auth-setup'],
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
      dependencies: SKIP_CLEANUP ? ['ensure-data'] : ['pre-cleanup', 'ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🧪 DOCUQUEST (15 files, 275 tests)
    //    workers=1: serial — files share Draft/Issued tables
    // ─────────────────────────────────────────────
    {
      name: 'docuquest',
      testMatch: /docuquest\//,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['data-seed'],
    },

    // ─────────────────────────────────────────────
    // 👥 PEOPLEQUEST (10 files, 231 tests)
    //    workers=1: serial — entity creation conflicts at higher parallelism
    // ─────────────────────────────────────────────
    {
      name: 'peoplequest',
      testMatch: /peoplequest\//,
      workers: 1,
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
      dependencies: SKIP_CLEANUP ? ['ensure-data'] : ['pre-cleanup', 'ensure-data'],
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
    //    workers=2: sc-tables, sc-crud, business-logic can overlap
    // ─────────────────────────────────────────────
    {
      name: 'system-setup',
      testMatch: /system-setup\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ss-seed'],
      teardown: 'ss-cleanup',
    },

    // ─────────────────────────────────────────────
    // 🔍 AUDITQUEST (6 files, 112 tests)
    //    workers=3: files are mostly independent (read + navigate)
    // ─────────────────────────────────────────────
    {
      name: 'auditquest',
      testMatch: /auditquest\//,
      workers: 1,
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
    // 📝 PPRQUEST (5 files, 54 tests)
    //    workers=1: lifecycle must create data before detail tests use it
    // ─────────────────────────────────────────────
    {
      name: 'pprquest',
      testMatch: /pprquest\//,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🏭 CIPQUEST (2 files, 20 tests)
    //    workers=1: lifecycle creates data before subsequent tests use it
    // ─────────────────────────────────────────────
    {
      name: 'cipquest',
      testMatch: /cipquest\//,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📏 GAGEQUEST (2 files, 20 tests)
    //    workers=1: lifecycle creates data before subsequent tests use it
    // ─────────────────────────────────────────────
    {
      name: 'gagequest',
      testMatch: /gagequest\//,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🔎 INSPECTIONQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'inspectionquest',
      testMatch: /inspectionquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📁 RECORDQUEST (2 files, 18 tests)
    //    workers=1: lifecycle creates data before subsequent tests use it
    // ─────────────────────────────────────────────
    {
      name: 'recordquest',
      testMatch: /recordquest\//,
      workers: 1,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📊 PROJECTQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'projectquest',
      testMatch: /projectquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🛠 PMQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'pmquest',
      testMatch: /pmquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📝 SURVEYQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'surveyquest',
      testMatch: /surveyquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 📚 KNOWLEDGEQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'knowledgequest',
      testMatch: /knowledgequest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🔄 MOCQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'mocquest',
      testMatch: /mocquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🛡 EHSQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'ehsquest',
      testMatch: /ehsquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🤝 SUPPLIERQUEST (1 file, 8 tests)
    //    workers=1: dashboard-only tests
    // ─────────────────────────────────────────────
    {
      name: 'supplierquest',
      testMatch: /supplierquest\//,
      workers: 2,
      use: CHROME_WITH_AUTH,
      dependencies: ['ensure-data'],
    },

    // ─────────────────────────────────────────────
    // 🔗 INTEGRATION (3 files, 33 tests)
    //    workers=1: cross-module tests are inherently sequential
    // ─────────────────────────────────────────────
    {
      name: 'integration',
      testMatch: /integration\//,
      workers: 1,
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
    // ⏱ PERFORMANCE (Layer 1 — frontend UX timings)
    //    Opt-in: npx playwright test --project=performance
    //    Or tag-filter:   npx playwright test --grep @perf
    //    Tune iterations: PERF_ITERATIONS=10 npx playwright test --project=performance
    // ─────────────────────────────────────────────
    {
      name: 'performance',
      testDir: './tests/performance',
      testMatch: /perf-.*\.spec\.ts/,
      workers: 1,
      retries: 0,
      use: {
        ...CHROME_WITH_AUTH,
        trace: 'on',
        video: 'off',
      },
      dependencies: ['auth-setup'],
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
