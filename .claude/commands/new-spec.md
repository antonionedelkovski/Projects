---
description: Scaffold a new Playwright spec file following project conventions.
argument-hint: <module> <slug> (e.g. docuquest dq-bulk-actions)
allowed-tools: Read, Glob, Write, Bash
---

# /new-spec — Scaffold a new test file

Args: `$ARGUMENTS` — expected `<module> <slug>` where:
- `module` ∈ `docuquest | peoplequest | system-setup | auditquest | ppapquest | integration`
- `slug` is the file's kebab-case name without `.spec.ts` (e.g. `dq-bulk-actions`).

If either is missing or invalid, ask the user.

## Steps

1. Confirm target path `tests/<module>/<slug>.spec.ts` does not already exist (Glob). If it exists, stop and ask.
2. Glob one existing spec under `tests/<module>/` to copy its import header style verbatim (avoids drift).
3. Ask the user (single `AskUserQuestion`) for:
   - **Tag level**: `@critical` / `@regression` / `@smoke` / `@e2e`
   - **Suite mode**: `parallel` (default) or `serial`
   - **Creates data?**: yes (adds `afterAll` cleanup stub) / no
4. Write the file using the template below, substituting `{{...}}` placeholders.
5. Run `npm run number-tests` (Bash) to auto-number the new tests.
6. Run `npm run typecheck` (Bash). Report any errors back to the user. Do not try to fix them yet — the file is a scaffold.

## Template

```ts
import { expect, test } from '@fixtures/index';
import { TIMEOUTS } from '@config/timeouts';
{{#if module === 'docuquest'}}
import { DashboardPage } from '@pages/docuquest/dashboard.page';
{{/if}}
{{#if creates_data}}
import { ApiClient } from '@helpers/api-client';
import { ENV } from '@config/env';
{{/if}}

test.describe('{{tag}} {{Human-readable suite title}}', () => {
  {{#if serial}}
  test.describe.configure({ mode: 'serial', retries: 0 });
  {{/if}}

  {{#if creates_data}}
  const createdIds: string[] = [];

  test.afterAll(async ({ playwright }) => {
    if (createdIds.length === 0) return;
    const ctx = await playwright.request.newContext({
      baseURL: ENV.baseUrl,
      storageState: '.auth/user.json',
    });
    const client = new ApiClient(ctx, ENV.baseUrl);
    for (const id of createdIds) {
      await client.deleteDocument(id).catch(() => {});
    }
    await ctx.dispose();
  });
  {{/if}}

  test('1. <short imperative description>', async ({ page }) => {
    test.setTimeout(TIMEOUTS.standard);
    await test.step('Arrange', async () => {
      // TODO
    });
    await test.step('Act', async () => {
      // TODO
    });
    await test.step('Assert', async () => {
      // TODO
    });
  });
});
```

## Rules

- Use single quotes, trailing commas.
- Don't import from `@playwright/test` in test files (types only — keep them out of the scaffold unless requested).
- Don't add helper functions in the scaffold — let the user grow them.
- Don't pre-populate page object imports for modules the user didn't pick.
