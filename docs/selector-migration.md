# Selector centralization — migration tracker

Inline CSS/ID/attribute selectors in specs (`page.locator('.foo')`) violate AP-15.
They should live in `SEL` (`src/helpers/selectors.*.ts`) so selector drift is a
one-file fix instead of an N-file hunt.

## Enforcement

`.eslintrc.json` has a `no-restricted-syntax` rule (severity **warn**) scoped to
`tests/**/*.spec.ts` that flags `.locator('<css>')` where the selector starts with
`.`, `#`, or `[`. It is `warn`, not `error`, so the existing backlog doesn't break
the build. New specs authored via `e2e-author` should treat it as must-fix.

Escape hatch for genuine one-offs (exploratory probes):
```ts
// eslint-disable-next-line no-restricted-syntax -- AP-15-OK: <reason>
```

Graduation path: once a module's specs are fully migrated, add an `overrides`
block pinning that module's glob to `error` so it can't regress.

## Recipe (mechanical, behavior-preserving)

1. Create `src/helpers/selectors.<module>.ts` exporting `<MODULE>_SEL` with keys
   prefixed by the module abbreviation (avoids collision in the flat-merged barrel).
   See `src/helpers/selectors.moc.ts` for the reference shape.
2. Wire it into `src/helpers/selectors.ts` (import + spread into `SEL`).
3. In the spec, replace each `page.locator('<css>')` with `page.locator(SEL.<key>)`
   — **the selector string is unchanged**, only its location, so behavior is identical.
4. `npm run typecheck` + `npx eslint <file>` (0 warnings) + headless rerun of the spec.

`mocquest/moc-lifecycle.spec.ts` is the completed reference (commit history).

## Backlog — top offenders (AP-15 warning count, from `npx eslint "tests/**/*.spec.ts"`)

As of 2026-05-27: **934 warnings across 141 files**. Top targets:

| Count | File | Has selectors.*.ts? |
|------:|------|---------------------|
| 88 | docuquest/dq-upload.spec.ts | yes (selectors.dq) |
| 38 | docuquest/dq-lifecycle.spec.ts | yes (selectors.dq) |
| 32 | docuquest/dq-detail.spec.ts | yes (selectors.dq) |
| 24 | peoplequest/pq-training.spec.ts | yes (selectors.pq) |
| 19 | gagequest/gage-lifecycle.spec.ts | **no — needs selectors.gage** |
| 19 | recordquest/record-lifecycle.spec.ts | **no — needs selectors.record** |
| 18 | cipquest/cip-lifecycle.spec.ts | **no — needs selectors.cip** |
| 17 | docuquest/dq-search.spec.ts | yes (selectors.dq) |
| 17 | ehsquest/ehs-lifecycle.spec.ts | **no — needs selectors.ehs** |
| 17 | knowledgequest/knowledge-publishing-workflow.spec.ts | **no — needs selectors.knowledge** |
| 16 | supplierquest/sq-qualification-workflow.spec.ts | **no — needs selectors.supplier** |
| 15 | peoplequest/pq-dashboard.spec.ts | yes (selectors.pq) |
| 15 | peoplequest/pq-reports.spec.ts | yes (selectors.pq) |
| 15 | pprquest/ppr-05-system-controls.spec.ts | yes (selectors.ppr) |
| 14 | system-setup/ss-negative-validation.spec.ts | yes (selectors.ss) |

Modules still lacking a `selectors.*.ts` file entirely:
`cip`, `gage`, `record`, `project`, `inspection`, `pm`, `survey`, `knowledge`,
`ehs`, `supplier` (10). `moc` is done.

## Done

- `moc` — `selectors.moc.ts` created; `moc-lifecycle.spec.ts` migrated (0 AP-15 warnings).
