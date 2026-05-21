import { mergeTests, expect } from '@playwright/test';
import { dqTest } from './dq';
import { pqTest } from './pq';
import { ssTest } from './ss';
import { aqTest } from './aq';
import { ppapTest } from './ppap';
import { pprTest } from './ppr';

/**
 * Merged fixture barrel.
 *
 * Every spec imports `{ test, expect }` from `@fixtures/index`. The module-
 * specific fixture declarations live in sibling files (`dq.ts`, `pq.ts`, …)
 * and are composed here via Playwright's `mergeTests`.
 *
 * `dqTest` extends `sharedTest` (so DocuQuest's `documentFactory` can wire
 * itself to the shared `apiClient`); the rest extend `base` directly because
 * their fixtures are self-contained. `mergeTests` unions all fixture sets at
 * both the runtime and type level — auto-fixtures from `sharedTest`
 * (angularReady, whatsNewDismisser, ensureAuthenticated) run for every test.
 */
export const test = mergeTests(dqTest, pqTest, ssTest, aqTest, ppapTest, pprTest);

export { expect };
