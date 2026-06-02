---
name: project-ci-workflow-state
description: CI workflow status after CI1 fix (2026-05-21) — matrix project names reconciled, but several gaps remain.
metadata:
  type: project
---

CI1 (commit 2801081, 2026-05-21) fixed the `.github/workflows/e2e.yml` e2e job matrix project names. Previously the matrix used stale `docuquest-smoke`, `peoplequest-e2e`, `system-setup-regression` etc. (removed when DQ was split into workflow/isolated/shared in 4cd7f7b). Every scheduled/PR e2e run was silently no-op'ing.

**Why:** 466d9374 ("reconcile package.json + e2e.yml") only fixed the flakiness-detection step. The main matrix was missed.

**How to apply:** When changing playwright.config.ts project names again, grep `.github/workflows/` for old names BEFORE merging. Suite tagging now flows through matrix.grep → resolved --grep=@<tag>.

**Open CI gaps (next agent to pick up):**
- No upload of `failure-categorization.json` (R1 reporter output) as an artifact — currently lost after run.
- `publish-report` uses peaceiris/actions-gh-pages but no GitHub Pages config is enforced; if Pages is disabled the step silently no-ops.
- `notify-on-failure` uses webhook secret that may not be set; currently fails gracefully with `|| true` but is invisible.
- No matrix entry for `ppapquest`-only smoke/regression — ppapquest is bundled into the multi-project flag list, which loses per-project isolation in shards.
- `lint-and-typecheck` job uses `cache: npm` but doesn't cache `~/.cache/ms-playwright` (the e2e job does). Lint job is faster than browser install anyway so likely OK.
