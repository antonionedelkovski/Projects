/**
 * Frontend performance budgets (Layer 1).
 *
 * Each route declares thresholds in milliseconds. Tests under `tests/performance/`
 * capture timings via `src/helpers/perf-metrics.ts` and fail if any measurement
 * exceeds its budget.
 *
 * Budgets are intentionally generous for the AngularJS + .NET QA environment.
 * Tighten once a baseline run establishes real p50/p95 numbers.
 *
 * Metric glossary:
 *   ttfb           — time to first byte (request start → response start)
 *   domContent     — navigationStart → DOMContentLoaded
 *   load           — navigationStart → load event
 *   angularStable  — navigationStart → Angular has no outstanding $http requests
 *   interactive    — navigationStart → first meaningful paint + Angular stable
 *   lcp            — Largest Contentful Paint (Core Web Vital)
 *   action         — user-initiated action (click/search/submit) → UI settled
 */

export interface RouteBudget {
  ttfb?: number;
  domContent?: number;
  load?: number;
  angularStable?: number;
  interactive?: number;
  lcp?: number;
}

export interface ActionBudget {
  action: number;
}

// Budgets derived from warm-run baseline on portalqa (2026-04-17):
//   dashboard warm p95: ttfb ~350, domContent ~940, load ~1040, angularStable ~2150
// ~1.5× headroom for QA variability; revisit after 1-2 weeks of trend data.
export const ROUTE_BUDGETS = {
  'docuquest.dashboard': {
    ttfb: 700,
    domContent: 1_700,
    load: 2_200,
    angularStable: 3_500,
    interactive: 3_500,
    lcp: 3_000,
  },
  'docuquest.documents': {
    ttfb: 600,
    domContent: 1_800,
    angularStable: 4_500,
    interactive: 4_500,
    lcp: 3_500,
  },
  'docuquest.documentDetail': {
    ttfb: 600,
    domContent: 2_000,
    angularStable: 5_000,
    interactive: 5_000,
    lcp: 4_000,
  },
  'docuquest.frontpage': {
    ttfb: 600,
    domContent: 1_500,
    angularStable: 3_500,
    interactive: 3_500,
    lcp: 3_000,
  },
  'peoplequest.dashboard': {
    ttfb: 600,
    domContent: 1_800,
    angularStable: 4_500,
    interactive: 4_500,
    lcp: 3_500,
  },
  'system-setup.dashboard': {
    ttfb: 600,
    domContent: 1_500,
    angularStable: 3_500,
    interactive: 3_500,
  },
} as const satisfies Record<string, RouteBudget>;

export type RouteKey = keyof typeof ROUTE_BUDGETS;

// Action budgets: observed warm p50 × ~1.4 to absorb QA variance without masking
// real regressions. Tighten after a week of trend data.
export const ACTION_BUDGETS = {
  'docuquest.search': { action: 4_500 },
  'docuquest.workflowTabSwitch': { action: 2_500 },
  'docuquest.quickApproval': { action: 4_000 },
  'docuquest.openUploadModal': { action: 3_500 },
  'docuquest.openAdvancedSearch': { action: 2_000 },
} as const satisfies Record<string, ActionBudget>;

export type ActionKey = keyof typeof ACTION_BUDGETS;

/** Fraction of iterations allowed to exceed budget before the suite fails. */
export const TOLERANCE = {
  /** p95 must stay under budget — up to 5% of samples may exceed. */
  p95: 0.05,
} as const;
