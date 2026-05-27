/**
 * Centralized selector constants — barrel.
 *
 * Selectors live per-module so module owners can evolve them independently;
 * they're merged here into the single `SEL` const that the rest of the
 * codebase imports.
 *
 * Prefer Playwright's built-in locator methods (getByRole, getByLabel, etc.)
 * wherever possible — use these constants only when a semantic locator
 * isn't available.
 */
import { SHARED_SEL } from './selectors.shared';
import { DQ_SEL } from './selectors.dq';
import { PQ_SEL } from './selectors.pq';
import { SS_SEL } from './selectors.ss';
import { AQ_SEL } from './selectors.aq';
import { PPAP_SEL } from './selectors.ppap';
import { PPR_SEL } from './selectors.ppr';
import { MOC_SEL } from './selectors.moc';

export const SEL = {
  ...SHARED_SEL,
  ...DQ_SEL,
  ...PQ_SEL,
  ...SS_SEL,
  ...AQ_SEL,
  ...PPAP_SEL,
  ...PPR_SEL,
  ...MOC_SEL,
} as const;
