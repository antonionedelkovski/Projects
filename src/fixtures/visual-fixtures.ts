import { test as base } from '@fixtures/index';
import { VisualTestHelper } from '@helpers/visual-test-helper';

/**
 * Visual regression test fixtures.
 *
 * Extends the main test fixtures with a `visualHelper` for page stabilization
 * and dynamic-content masking. All existing auto-fixtures (auth, angularReady,
 * whatsNewDismisser) remain active.
 */
export const test = base.extend<{ visualHelper: VisualTestHelper }>({
  visualHelper: async ({ page }, use) => {
    await use(new VisualTestHelper(page));
  },
});

export { expect } from '@fixtures/index';
