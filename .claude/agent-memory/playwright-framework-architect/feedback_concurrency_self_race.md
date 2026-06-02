---
name: concurrency-self-race-pattern
description: New concurrency/double-submit tests must NOT swallow click errors on both race arms — Promise.allSettled + explicit expect on fulfilled status keeps the premise honest.
metadata:
  type: feedback
---

In two-context "race" tests (`Promise.all([userCtx.click(), adminCtx.click()])`),
do NOT use `.click().catch(() => {})` on both arms. One silent no-op makes
the downstream "≤1 row" assertion vacuously satisfied, hiding broken setup
as a false-positive pass.

Use `Promise.allSettled([...])` + `expect(both fulfilled).toBe(true)` to
require that both clicks actually dispatched. Asymmetric swallowing
(catching only the second click) is fine — it documents the expected
single-disabled-button case (see `pq-concurrency.spec.ts [04]`).

**Why:** Caught during B17 audit of commit 112386e — `pq-concurrency [01]`
swallowed both arms and the test would have passed even if neither modal
opened. The forbidden-refactors rule "NEVER add try/catch just in case"
also applies to `.catch(() => {})` on the await side.

**How to apply:** When auditing new race/concurrency specs, grep
`Promise\.all\(\[[^\]]*\.click\(\)\.catch` — if both arms have catch
blocks, that's a self-race anti-pattern.

Related: [[ap-04-hardcoded-env-paths]]
