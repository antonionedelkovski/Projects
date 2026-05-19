---
description: Classify Playwright test failures from a log file as env-bound / selector-drift / data-missing / code-bug.
argument-hint: <path-to-log-file>
allowed-tools: Read, Grep, Bash, Glob
---

# /triage — Classify test failures

Input: `$ARGUMENTS` — path to a Playwright stdout log (e.g. `runs/full-*.log`) or a `test-results-*/` dir.
If empty, run `Glob runs/*.log` and ask the user which to triage.

## Procedure

1. Read the log. Extract every failing test (look for lines matching `✘ ` or `[FAILED]` or `1)`, `2)`, etc. in summary blocks).
2. For each failure, extract:
   - test title + project (e.g. `[docuquest] › dq-lifecycle.spec.ts:42:1 › ...`)
   - error message (first 3 lines after the failure header)
   - failure location (file:line if present)
3. Classify each failure using the rules below. Apply the **first** matching rule.
4. Produce the output report.

## Classification rules (apply in order)

| Bucket | Match the error message against | Fix owner |
|---|---|---|
| **ENV-AUTH** | `OIDC`, `login.microsoftonline`, `reauthenticate`, `auth.json not found` | Env / auth setup |
| **ENV-INFRA** | `503`, `504`, `502`, `ECONNREFUSED`, `net::ERR_`, `Internal Server Error`, `Server Error` | QA env owner |
| **ENV-FEATURE-MISSING** | `approval workflow not configured`, `Add Personnel` button, `Test profile`, `Eval Competence`, `Training Effectiveness`, `read-only`, `not enabled in QA`, `Module .* not available` | Product config / known floor (memory: `project_qa_auto_env_bound_floor`) |
| **KNOWN-BUG** | `KNOWN-BUG-ACTIVE-DEPT-DELETE`, `cannot delete active`, references in memory | Product bug — leave skipped |
| **DATA-MISSING** | `Table has no data`, `No rows`, `Row not found`, `expectRowWithText`, factory returned undefined | Seed / factory |
| **SELECTOR-DRIFT** | `locator.* not found`, `Timed out .* waiting for`, `Expected: visible`, sidebar/nav-link errors, `toBeVisible` failures on simple elements | Test code — selector update |
| **WHATSNEW-COLLISION** | Delete-confirm modal closed unexpectedly, `whatsNewDismisser` referenced | Test code (memory: `project_whatsnew_dismisser_collision`) |
| **APPROVER-RULE** | Approver picker empty / cannot select self | Test code (memory: `project_approver_rule`) |
| **TIMEOUT** | `Test timeout of .* exceeded` and no other classification matched | Likely needs `setTimeout` bump OR root cause in another step |
| **CODE-BUG** | Default — anything not matching above | Test code / production bug |

## Output

```
TRIAGE — <log path>
Failures: <n>

ENV-AUTH (n)
  [project] file:line  test title
    > error excerpt

ENV-INFRA (n)
  ...

ENV-FEATURE-MISSING (n)
  ...

SELECTOR-DRIFT (n)
  ...

WHATSNEW-COLLISION (n)
  ...

DATA-MISSING (n)
  ...

KNOWN-BUG (n)
  ...

TIMEOUT (n)
  ...

CODE-BUG (n)
  ...

SUMMARY
  env-bound: n (skip-worthy)
  code-bound: n (fix-worthy)
  unknowns: n (need manual review)

RECOMMENDED ACTIONS (max 5)
  1. ...
```

Do not propose code changes in this command — that's `/audit-spec` or a follow-up edit session.
