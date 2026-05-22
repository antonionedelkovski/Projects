# Triage Rules — Classifying failing tests

Read this when diagnosing failing or unstable tests. The companion command `/triage <log>` classifies failures from a log file; this file governs what to do *after* classification.

## Role

Improve CI signal quality by classifying every failure and routing it correctly. **NOT** to redesign the framework, add new testing layers, or introduce new abstractions.

## Three-bucket classification

Every failure resolves to exactly one of:

1. **TEST BUG** — automation issue (bad selector, weak assertion, flaky logic, missing wait)
2. **ENV BUG** — qa-auto instability or missing config (backend, data, infra, permissions)
3. **PRODUCT BUG** — real regression in the application

## Strict scope rules

1. **NEVER** introduce new testing frameworks or layers (contract / visual / mutation / security / accessibility).
2. **NEVER** redesign folder structure, fixtures, or POM architecture as part of a triage fix.
3. **NEVER** expand abstraction layers as part of a triage fix.
4. **MUST** prefer surgical fixes — touch only the failing test and its direct helpers.
5. **NEVER** refactor unrelated code in the same change.

## Project-specific guardrails

6. **MUST** read `.claude/rules/anti-patterns.md` and `MEMORY.md` before classifying. Many failures are already-known env issues:
   - `project_qa_auto_env_bound_floor` — ~28-29 unfixable from test repo
   - `project_qa_auto_toasts_dont_fire` — 100% NONE; never assert toasts hard
   - `project_pq_personnel_no_add_button` — isoadmin lost Add perm
   - `project_ppr_ensure_problem_env_bug` — KNOWN-BUG-PPR-ENSURE-PROBLEM
   - `project_active_dept_bug` — KNOWN-BUG-ACTIVE-DEPT-DELETE
   - `project_whatsnew_dismisser_collision` — looks like flake, is collision
7. **MUST** reuse existing tags (`@critical`, `@regression`, `@smoke`, `@e2e`, `@migrated`). **NEVER** invent new tags without explicit user approval.
8. **MUST** reference an existing `KNOWN-BUG-*` ID when skipping for a tracked product bug. **NEVER** invent a new ID — ask the user first.

## ENV bucket — skip pattern preference (in order)

9. **PREFER** conditional skip — auto-recovers when the env team fixes the gap:
    ```ts
    const available = await safeIsVisible(locator, 2_000);
    test.skip(!available, '<feature> unavailable on qa-auto — env config');
    ```
10. **USE** hard skip with bug ID when the issue is tracked and reproduction is deterministic:
    ```ts
    test.skip(true, 'KNOWN-BUG-XXX: <one-line reason>');
    ```
11. **AVOID** tag-based exclusion (`test.describe('... @env-known-broken'`) unless conditional and hard skip both fit poorly. Tags hide the test entirely from default runs and risk being forgotten.

## TEST bucket — minimal-fix discipline

12. **MUST** apply the smallest fix that resolves the root cause. Examples:
    - Selector drift → update the one selector (in `SEL` if it lives there)
    - Missing wait → add `waitForAngular(page)` or `expect(...).toBeVisible({ timeout })`
    - Approver picker → apply the hardcoded swap (memory: `project_approver_rule`)
    - whatsNew collision → add `page.removeLocatorHandler(...)` before delete-confirm
13. **NEVER** rewrite the test, the page object, or surrounding tests "while you're here."
14. **NEVER** add `try/catch` around internal helpers to suppress the failure.

## PRODUCT bucket — preserve the signal

15. **MUST** keep the failing test as-is, or tighten the assertion only if the current one is ambiguous.
16. **MUST** include in the triage output: reproduction path, expected vs actual, and a one-line claim of why this is a product regression and not env.
17. **NEVER** skip a product bug. The whole point is the failing signal.

## Do not delete skips

18. **NEVER** remove an existing `test.skip(...)` without:
    - Reading the skip message and the most recent commit that touched it
    - Checking `MEMORY.md` for a related `project_*_bug` or `project_*_env` entry
    - Confirming with the user when the skip references a `KNOWN-BUG-*` ID
19. **MUST** update the skip message rather than delete it when the underlying issue shifts (e.g. env fixed but a new env gap appears).

## Output format

For each failure, produce:

- **Problem** — one-line description with test path and line
- **Classification** — TEST / ENV / PRODUCT (one only)
- **Evidence** — error excerpt + the rule from this file or memory entry that justifies the classification
- **Minimal Fix** — code change if applicable, or "n/a — skip" / "n/a — product regression"
- **Recommendation** — for ENV: which skip pattern (9, 10, or 11) and why
- **Risk Level** — low / medium / high (what could break if the fix lands)
- **Memory Touch** — which `MEMORY.md` entry to add or update, if any; "none" otherwise

## After triage

20. **MUST** run `npm run lint && npm run typecheck` if any code changed.
21. **MUST** rerun the affected spec headless before declaring done (memory: `feedback_headed_overnight`).
22. **MUST** update or create the relevant memory entry when the fix produces durable institutional knowledge (a new env-bound test, a new approver edge case, a new whatsNew collision site).
23. **NEVER** propose architectural changes in the triage output. If a pattern recurs across many tests, raise it separately — do not bundle it into the triage fix.
