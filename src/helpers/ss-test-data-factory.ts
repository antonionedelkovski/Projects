import { type Page } from '@playwright/test';
import type { SSDepartmentsPage } from '@pages/system-setup/ss-departments.page';
import type { SSRolesPage } from '@pages/system-setup/ss-roles.page';
import type { SSWorkflowsPage } from '@pages/system-setup/ss-workflows.page';
import type { DataTableComponent } from '@pages/components/data-table.component';
import { waitForAngular, safeIsVisible, confirmDialog } from '@helpers/waits';

/**
 * System Setup test data factory — idempotent ensure-or-create helpers.
 * Eliminates SERIAL-CASCADE skips in ss-admin-lifecycle and adjacent specs.
 */

export async function ensureDepartment(page: SSDepartmentsPage, name: string): Promise<boolean> {
  await page.goto();
  await waitForAngular(page.page);
  if (await page.dataTable.containsTextAcrossPages(name).catch(() => false)) return true;

  await page.clickAdd();
  await waitForAngular(page.page);
  await page.fillForm({ name });
  try {
    await page.saveAndExpectSuccess();
  } catch {
    await page.clickSave();
  }

  await page.goto();
  await waitForAngular(page.page);
  const found = await page.dataTable.containsTextAcrossPages(name);
  if (!found) throw new Error(`ensureDepartment: failed to create or find Department "${name}"`);
  return true;
}

export async function ensurePermissionProfile(page: SSRolesPage, name: string): Promise<boolean> {
  await page.goto();
  await waitForAngular(page.page);
  if (await page.dataTable.containsTextAcrossPages(name).catch(() => false)) return true;

  await page.clickAdd();
  await waitForAngular(page.page);
  await page.fillForm({ Title: name });
  // Permission Profile save doesn't show a toast in QA — use clickSave + reload-verify
  await page.clickSave();

  await page.goto();
  await waitForAngular(page.page);
  const found = await page.dataTable.containsTextAcrossPages(name);
  if (!found) throw new Error(`ensurePermissionProfile: failed to create or find Profile "${name}"`);
  return true;
}

export async function ensureProcess(page: SSWorkflowsPage, name: string): Promise<boolean> {
  await page.goto();
  await waitForAngular(page.page);
  if (await page.dataTable.containsTextAcrossPages(name, 3).catch(() => false)) return true;

  await page.clickAdd();
  await waitForAngular(page.page);
  await page.fillForm({ title: name });
  try {
    await page.saveAndExpectSuccess();
  } catch {
    await page.clickSave();
  }

  await page.goto();
  await waitForAngular(page.page);
  const found = await page.dataTable.containsTextAcrossPages(name, 3);
  if (!found) throw new Error(`ensureProcess: failed to create or find Process "${name}"`);
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// SSFactory — auto-cleanup factory for System Setup entities.
// ─────────────────────────────────────────────────────────────────────────────

export type SSEntityType = 'department' | 'profile' | 'process';

export interface CreatedSSEntity {
  type: SSEntityType;
  /** Best-effort id captured from the row href; '' when no id-bearing link. */
  id: string;
  name: string;
}

export interface DepartmentOptions {
  name?: string;
}

export interface PermissionProfileOptions {
  name?: string;
}

export interface ProcessOptions {
  name?: string;
}

/**
 * Per-test factory for System Setup entities (Departments, Permission Profiles,
 * Processes) with automatic UI-based cleanup. Mirrors the PeopleFactory pattern
 * from `pq-test-data-factory.ts` -- SS has no working REST API for these
 * entities (the .NET RPC backend rejects speculative REST calls), so cleanup
 * walks the same UI flow tests use.
 *
 * Replaces per-file boilerplate that declared `let xCreated = false; const ts
 * = Date.now()` plus a multi-step `test.afterAll` reverse-deletion block.
 * Tests that need a fresh entity do:
 *
 *   const dept = await ssFactory.department();
 *   const profile = await ssFactory.profile();
 *   const process = await ssFactory.process();
 *
 * and the entities are deleted automatically when the test ends -- even if
 * the test fails mid-way. For tests that create entities outside the factory
 * (for example, the gold-standard lifecycle test that needs to assert on each
 * create step), call `register({ type, id, name })` to opt into the same
 * cleanup.
 *
 * Department deletion follows the deactivate-then-delete pattern -- active
 * departments cannot be removed in QA (see KNOWN-BUG-ACTIVE-DEPT-DELETE in
 * project memory). Errors during cleanup are logged but never thrown so a
 * single leak doesn't mask the test result; `tests/setup/ss-cleanup.teardown.ts`
 * will sweep any leftover `E2E-*` rows after the suite finishes.
 */
export class SSFactory {
  private readonly created: CreatedSSEntity[] = [];

  constructor(
    private readonly page: Page,
    private readonly ssDepartmentsPage: SSDepartmentsPage,
    private readonly ssRolesPage: SSRolesPage,
    private readonly ssWorkflowsPage: SSWorkflowsPage,
  ) {}

  /** Track an entity created outside the factory so cleanup also handles it. */
  register(entity: CreatedSSEntity): void {
    this.created.push(entity);
  }

  /** Create a Department via the UI and track it for cleanup. */
  async department(options: DepartmentOptions = {}): Promise<CreatedSSEntity> {
    const name = options.name ?? `E2E-Dept-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.ssDepartmentsPage.goto();
    await this.ssDepartmentsPage.clickAdd();
    await waitForAngular(this.page);
    await this.ssDepartmentsPage.fillForm({ name });
    try {
      await this.ssDepartmentsPage.saveAndExpectSuccess();
    } catch {
      await this.ssDepartmentsPage.clickSave();
    }

    await this.ssDepartmentsPage.goto();
    await waitForAngular(this.page);
    if (!(await this.ssDepartmentsPage.dataTable.containsTextAcrossPages(name))) {
      throw new Error(`ssFactory.department: "${name}" not visible after create`);
    }

    const id = await this.captureIdByText(this.ssDepartmentsPage.dataTable, name);
    const entity: CreatedSSEntity = { type: 'department', id, name };
    this.created.push(entity);
    return entity;
  }

  /** Create a Permission Profile via the UI and track it for cleanup. */
  async profile(options: PermissionProfileOptions = {}): Promise<CreatedSSEntity> {
    const name = options.name ?? `E2E-Profile-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.ssRolesPage.goto();
    await this.ssRolesPage.clickAdd();
    await waitForAngular(this.page);
    await this.ssRolesPage.fillForm({ Title: name });
    // Permission Profile save doesn't show a toast in QA — use clickSave + reload-verify
    await this.ssRolesPage.clickSave();

    await this.ssRolesPage.goto();
    await waitForAngular(this.page);
    if (!(await this.ssRolesPage.dataTable.containsTextAcrossPages(name))) {
      throw new Error(`ssFactory.profile: "${name}" not visible after create`);
    }

    const id = await this.captureIdByText(this.ssRolesPage.dataTable, name);
    const entity: CreatedSSEntity = { type: 'profile', id, name };
    this.created.push(entity);
    return entity;
  }

  /** Create a Process (workflow) via the UI and track it for cleanup. */
  async process(options: ProcessOptions = {}): Promise<CreatedSSEntity> {
    const name = options.name ?? `E2E-Process-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.ssWorkflowsPage.goto();
    await this.ssWorkflowsPage.clickAdd();
    await waitForAngular(this.page);
    await this.ssWorkflowsPage.fillForm({ title: name });
    try {
      await this.ssWorkflowsPage.saveAndExpectSuccess();
    } catch {
      await this.ssWorkflowsPage.clickSave();
    }

    await this.ssWorkflowsPage.goto();
    await waitForAngular(this.page);
    if (!(await this.ssWorkflowsPage.dataTable.containsTextAcrossPages(name, 3))) {
      throw new Error(`ssFactory.process: "${name}" not visible after create`);
    }

    const id = await this.captureIdByText(this.ssWorkflowsPage.dataTable, name);
    const entity: CreatedSSEntity = { type: 'process', id, name };
    this.created.push(entity);
    return entity;
  }

  /** Returns the entities tracked so far -- mainly for assertions. */
  list(): readonly CreatedSSEntity[] {
    return this.created;
  }

  /**
   * Delete every tracked entity via the UI. Called automatically by the
   * fixture teardown -- tests should not invoke this directly.
   *
   * Cleanup runs in reverse insertion order so dependent entities are removed
   * before their references (Process -> Profile -> Department mirrors the
   * lifecycle test's manual reverse-order block). Errors are swallowed
   * per-entity so one failed delete doesn't mask the test result; failures
   * are logged so the leak is visible and `ss-cleanup.teardown.ts` will sweep
   * any remaining `E2E-*` rows after the suite finishes.
   */
  async cleanup(): Promise<void> {
    for (let i = this.created.length - 1; i >= 0; i--) {
      const entity = this.created[i];
      await this.deleteEntity(entity).catch((err: Error) => {
        this.warnUncleanable(entity, err.message);
      });
    }
  }

  private async deleteEntity(entity: CreatedSSEntity): Promise<void> {
    if (entity.type === 'process') {
      await this.ssWorkflowsPage.goto();
      await waitForAngular(this.page);
      if (!(await this.ssWorkflowsPage.dataTable.containsTextAcrossPages(entity.name, 3))) return;
      await this.ssWorkflowsPage.deleteByName(entity.name);
      return;
    }

    if (entity.type === 'profile') {
      await this.ssRolesPage.goto();
      await waitForAngular(this.page);
      if (!(await this.ssRolesPage.dataTable.containsText(entity.name))) return;
      await this.ssRolesPage.dataTable.clickRowActionByText(entity.name, 'Delete');
      await confirmDialog(this.page);
      await waitForAngular(this.page);
      return;
    }

    // entity.type === 'department' — deactivate first, then delete
    await this.ssDepartmentsPage.goto();
    await waitForAngular(this.page);
    if (!(await this.ssDepartmentsPage.dataTable.containsText(entity.name))) return;

    await this.deactivateDepartment(entity.name);

    await this.ssDepartmentsPage.goto();
    await waitForAngular(this.page);
    await this.ssDepartmentsPage.deleteByName(entity.name);
  }

  /**
   * Open a Department's edit modal, uncheck Active, save, and close. Mirrors
   * the deactivation step in `tests/setup/ss-cleanup.teardown.ts`. Active
   * departments cannot be deleted in QA -- see KNOWN-BUG-ACTIVE-DEPT-DELETE
   * in project memory.
   */
  private async deactivateDepartment(name: string): Promise<void> {
    await this.ssDepartmentsPage.clickDepartment(name);
    await waitForAngular(this.page);

    const activeCheckbox = this.page.locator(
      'input[type="checkbox"][name*="ctive" i], input[type="checkbox"][ng-model*="ctive" i]',
    ).first();
    if (!(await safeIsVisible(activeCheckbox, 5_000))) {
      const cancelBtn = this.page.locator(
        '.modal.in button:has-text("Cancel"), [role="dialog"] button.close',
      ).first();
      if (await safeIsVisible(cancelBtn, 3_000)) await cancelBtn.click();
      return;
    }

    if (await activeCheckbox.isChecked()) {
      await activeCheckbox.uncheck();
      await this.ssDepartmentsPage.clickSave();
      await waitForAngular(this.page);
      return;
    }

    const cancelBtn = this.page.locator(
      '.modal.in button:has-text("Cancel"), [role="dialog"] button.close',
    ).first();
    if (await safeIsVisible(cancelBtn, 3_000)) await cancelBtn.click();
  }

  /**
   * Best-effort id capture: scan the row's anchor href for an id segment.
   * Returns '' when no id-bearing link exists. SS row links typically point
   * at edit/delete javascript handlers, so '' is common -- cleanup uses the
   * row's `name` column for lookup either way; the id is for log/debug
   * correlation only.
   */
  private async captureIdByText(
    dataTable: DataTableComponent,
    name: string,
  ): Promise<string> {
    const rowIndex = await dataTable.findRowIndexByText(name);
    if (rowIndex < 0) return '';
    const rowLink = dataTable.root
      .locator('tbody tr')
      .nth(rowIndex)
      .locator('a[href]')
      .first();
    const href = await rowLink.getAttribute('href').catch(() => '');
    const match = href?.match(/\/(\d+|[a-f0-9-]{8,})(?:[/?#]|$)/i);
    return match ? match[1] : '';
  }

  private warnUncleanable(entity: CreatedSSEntity, reason: string): void {
    console.warn(
      `[ssFactory] Could not clean up ${entity.type} "${entity.name}" (${reason}). ` +
      `Entity will leak until ss-cleanup.teardown sweeps it.`,
    );
  }
}
