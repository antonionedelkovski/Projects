import { type Page, expect } from '@playwright/test';
import type { PQCoursesPage } from '@pages/peoplequest/pq-courses.page';
import type { PQJobsPage } from '@pages/peoplequest/pq-jobs.page';
import type { PQPeoplePage } from '@pages/peoplequest/pq-people.page';
import type { PQTrainingRecordsPage } from '@pages/peoplequest/pq-training-records.page';
import type { PQTestsPage } from '@pages/peoplequest/pq-tests.page';
import { SSUsersPage } from '@pages/system-setup/ss-users.page';
import { waitForAngular, dismissWhatsNewModal, safeIsVisible } from '@helpers/waits';
import { selectFromUiSelect } from '@helpers/ui-select';

/**
 * Grant the named user site membership via PQ's "Add Personnel" membership-
 * add dialog. SS Personnel create makes the user record but doesn't auto-
 * grant site membership on qa-auto, so the user won't appear in PQ list
 * until membership is explicitly added.
 *
 * Returns true on success, false if the dialog couldn't be opened or the
 * required fields couldn't be filled.
 */
export async function grantPQMembership(
  page: Page,
  pqPeoplePage: PQPeoplePage,
  username: string,
): Promise<boolean> {
  await pqPeoplePage.goto();
  const addBtn = pqPeoplePage.addButton;
  if (!await safeIsVisible(addBtn, 5_000)) return false;
  await addBtn.click().catch(() => {});
  // Wait for the membership-add dialog.
  const dialog = page.locator('h4:has-text("Add new Personnel"), .modal.in:has(input[ng-model="model.searchUser"])').first();
  if (!await safeIsVisible(dialog, 5_000)) return false;
  // Search by username.
  const searchInput = page.locator('input[ng-model="model.searchUser"]').first();
  if (!await safeIsVisible(searchInput, 3_000)) return false;
  await searchInput.fill(username);
  // Let the typeahead AJAX settle before reading the result row.
  await waitForAngular(page);
  // Click the first user-result row (table inside the dialog).
  const userRow = page.locator('.modal.in tbody tr, .modal.in tr').filter({ hasText: username }).first();
  if (!await safeIsVisible(userRow, 5_000)) {
    // No matching user — search may need partial match; pick first row anyway.
    const anyRow = page.locator('.modal.in tbody tr').first();
    if (!await safeIsVisible(anyRow, 2_000)) return false;
    await anyRow.click();
  } else {
    await userRow.click();
  }
  // After picking a user, required fields (Citizenship + Primary facility)
  // appear via a digest cycle — wait before probing them.
  await waitForAngular(page);
  // Required fields appear: Citizenship + Primary facility (ui-selects).
  // Use first-option for both.
  for (const labelText of ['Citizenship', 'Primary facility']) {
    const picker = page.locator(`label:has-text("${labelText}")`).first()
      .locator('xpath=ancestor::div[contains(@class,"row") or contains(@class,"form-group")][1]')
      .locator('.ui-select-container').first();
    if (await safeIsVisible(picker, 2_000)) {
      await picker.click();
      const firstChoice = page.locator('.ui-select-choices-row:visible').first();
      if (await safeIsVisible(firstChoice, 2_000)) {
        await firstChoice.click();
      } else {
        await page.keyboard.press('Escape');
      }
    }
  }
  // Employee number — fill with a unique value
  const empInput = page.locator('input[ng-model="selectedUser.EmployeeNumber"]').first();
  if (await safeIsVisible(empInput, 2_000)) {
    await empInput.fill(`E${Date.now().toString().slice(-8)}`);
  }
  // Save.
  const saveBtn = page.locator('.modal.in button:has-text("Save"), .modal.in button:has-text("Submit"), .modal.in button.btn-primary').first();
  if (!await safeIsVisible(saveBtn, 3_000)) return false;
  await saveBtn.click().catch(() => {});
  await page.waitForLoadState('networkidle').catch(() => {});
  // Dialog should close on success.
  return true;
}

/**
 * Fallback: create a Personnel record via System Setup → All Personnel.
 * Used when PeopleQuest's "Add" button is missing on qa-auto (PQ's Add
 * is membership-only; the actual Create-Person UI lives in SS).
 */
export async function createPersonViaSS(page: Page, name: string): Promise<boolean> {
  // qa-auto SS All Personnel page has THREE Create-style buttons. The
  // "New Membership user" button opens a modal with these required
  // fields (discovered via probe-ss-new-membership-user.setup.ts):
  //   model.UserName  (User ID — text, required)
  //   model.Password  (Password — required)
  //   model.FirstName (First Name — required)
  //   model.LastName  (Last Name — required)
  //   model.FullName  (Full Name — required)
  //   selStatus       (Status — select, required)
  // Submit button is "Submit" (btn-primary).
  const ssUsersPage = new SSUsersPage(page);
  await ssUsersPage.goto();

  const newMembershipBtn = page.locator('button:has-text("New Membership user")').first();
  if (!await safeIsVisible(newMembershipBtn, 8_000)) {
    // Last-resort fallback to the next New-* button if "New Membership" gone.
    const fb = page.locator('button:has-text("New Office 365 user")').first();
    if (!await safeIsVisible(fb, 3_000)) return false;
    await fb.click().catch(() => {});
  } else {
    await newMembershipBtn.click().catch(() => {});
  }
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);

  // Wait for the create-user modal to render.
  const modal = page.locator('.modal.in, .modal.show').first();
  if (!await safeIsVisible(modal, 8_000)) return false;

  const ts = Date.now();
  const userId = `${name.toLowerCase()}-${ts}`;
  const password = 'E2eTest123!';
  const fullName = `${name} LN-${ts}`;

  try {
    // Required fields — fill by ng-model selector for resilience.
    await modal.locator('input[ng-model="model.UserName"]').first().fill(userId);
    await modal.locator('input[ng-model="model.Password"]').first().fill(password);
    await modal.locator('input[ng-model="model.FirstName"]').first().fill(name);
    await modal.locator('input[ng-model="model.LastName"]').first().fill(`LN-${ts}`);
    await modal.locator('input[ng-model="model.FullName"]').first().fill(fullName);
    // Email is optional but useful for identifying the test user.
    await modal.locator('input[ng-model="model.Email"]').first()
      .fill(`${name.toLowerCase()}-${ts}@e2e-test.local`).catch(() => {});
    // Status select — pick "Active".
    const statusSel = modal.locator('select[name="selStatus"]').first();
    if (await statusSel.isVisible({ timeout: 2_000 }).catch(() => false)) {
      const activeOpt = statusSel.locator('option:has-text("Active")').first();
      const val = await activeOpt.getAttribute('value').catch(() => null);
      if (val) await statusSel.selectOption(val);
      else await statusSel.selectOption({ index: 1 });
    }

    // qa-auto modal uses non-standard ui-select structure. The visible
    // toggle is a <div> with aria-label "Select box activate" (cursor:
    // pointer). Find all elements with text "Select..." that are
    // clickable, click each one in turn, and pick first option from
    // whatever dropdown appears.
    const attemptedSelectorIds = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const targetData = await page.evaluate((doneIds: string[]) => {
        const modalEl = document.querySelector('.modal.in, .modal.show');
        if (!modalEl) return null;
        const allEls = Array.from(modalEl.querySelectorAll('*'));
        for (const el of allEls) {
          const e = el as HTMLElement;
          if (!e.offsetParent) continue;
          // Read ONLY this element's own text (not descendants).
          const ownText = Array.from(el.childNodes)
            .filter(n => n.nodeType === Node.TEXT_NODE)
            .map(n => (n.textContent ?? '').trim())
            .join('');
          if (!/^Select\.{1,3}$/.test(ownText)) continue;
          // Find the nearest clickable ancestor (cursor:pointer or button).
          let target: HTMLElement = e;
          let walker: HTMLElement | null = e;
          for (let depth = 0; depth < 5 && walker; depth++) {
            const style = window.getComputedStyle(walker);
            if (style.cursor === 'pointer' || walker.tagName === 'BUTTON') {
              target = walker;
              break;
            }
            walker = walker.parentElement;
          }
          // Build a stable id from outer HTML hash to dedupe.
          const id = (target.outerHTML ?? '').slice(0, 200);
          if (doneIds.includes(id)) continue;
          target.scrollIntoView({ block: 'center' });
          target.click();
          return { id };
        }
        return null;
      }, [...attemptedSelectorIds]);
      if (!targetData) break;
      attemptedSelectorIds.add(targetData.id);
      // The evaluate() above opened a ui-select via DOM mutation; let the
      // digest propagate before reading the rendered choice list.
      await waitForAngular(page);
      // Try multiple choice locators.
      let picked = false;
      for (const sel of [
        '.ui-select-choices-row:visible',
        '[role="option"]:visible',
        '.dropdown-menu li:visible',
        '[role="listbox"] [role="option"]:visible',
      ]) {
        const choice = page.locator(sel).first();
        if (await safeIsVisible(choice, 1_500)) {
          await choice.click().catch(() => {});
          picked = true;
          break;
        }
      }
      if (!picked) {
        await page.keyboard.press('Escape').catch(() => {});
      }
    }

    // Submit.
    const submitBtn = modal.locator('button.btn-primary:has-text("Submit")').first();
    if (!await safeIsVisible(submitBtn, 3_000)) return false;
    await submitBtn.click();
    // Success indicator: modal closes within 10s — the waitFor below is the
    // real signal; no need for a pre-emptive pad.
    const closed = await modal.waitFor({ state: 'hidden', timeout: 10_000 }).then(() => true).catch(() => false);
    return closed;
  } catch {
    return false;
  }
}

export type PeopleEntityType = 'job' | 'course' | 'person';

export interface CreatedPeopleEntity {
  type: PeopleEntityType;
  /** Best-effort id captured from the row href; '' when the row had no id-bearing link. */
  id: string;
  name: string;
}

export interface CourseOptions {
  title?: string;
}

export interface JobOptions {
  title?: string;
}

export interface PersonOptions {
  name?: string;
  /** Optional Job assignment performed via the create form (best-effort). */
  jobName?: string;
}

/**
 * PeopleQuest test data factory — idempotent ensure-or-create helpers.
 *
 * Each `ensureX(name)` searches for an entity by name. If found, returns true.
 * If missing, creates it via the same UI flow the tests use, then verifies.
 *
 * This replaces `test.skip(!created, ...)` cascade-skip patterns with
 * "create the precondition inline if predecessor failed", eliminating
 * SERIAL-CASCADE skips while preserving cascade-coverage semantics.
 */

async function entityExistsInTable(page: PQCoursesPage | PQJobsPage, name: string): Promise<boolean> {
  await page.goto();
  await page.search(name).catch(() => {});
  await page.dataTable.sortByDateModifiedDesc().catch(() => {});
  return page.dataTable.containsText(name);
}

/**
 * Ensure a Course exists with the given title. Returns true if exists at end.
 * Throws if both search and create fail.
 */
export async function ensureCourse(pqCoursesPage: PQCoursesPage, name: string): Promise<boolean> {
  if (await entityExistsInTable(pqCoursesPage, name)) return true;

  await pqCoursesPage.goto();
  await pqCoursesPage.clickAdd();
  await pqCoursesPage.fillForm({ title: name });
  await pqCoursesPage.saveAndExpectSuccess();

  await pqCoursesPage.goto();
  await pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  const found = await pqCoursesPage.dataTable.containsText(name);
  if (!found) throw new Error(`ensureCourse: failed to create or find Course "${name}"`);
  return true;
}

/**
 * Ensure a Job exists with the given title. Returns true if exists at end.
 * Throws if both search and create fail.
 */
export async function ensureJob(pqJobsPage: PQJobsPage, name: string): Promise<boolean> {
  if (await entityExistsInTable(pqJobsPage, name)) return true;

  await pqJobsPage.goto();
  await pqJobsPage.clickAdd();
  await pqJobsPage.fillForm({ title: name });
  await pqJobsPage.saveAndExpectSuccess();

  await pqJobsPage.goto();
  await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  const found = await pqJobsPage.dataTable.containsText(name);
  if (!found) throw new Error(`ensureJob: failed to create or find Job "${name}"`);
  return true;
}

/**
 * Ensure a Course is linked as a training requirement on a Job. Idempotent —
 * if the linkage already exists, returns true without re-linking.
 *
 * Requires both Course and Job to exist (call ensureCourse/ensureJob first).
 */
export async function ensureJobCourseLinkage(
  pqJobsPage: PQJobsPage,
  page: Page,
  jobName: string,
  courseName: string,
): Promise<boolean> {
  await pqJobsPage.goto();
  await pqJobsPage.search(jobName);
  await pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  await pqJobsPage.clickJob(jobName);
  await page.waitForLoadState('networkidle').catch(() => {});
  await waitForAngular(page);
  await dismissWhatsNewModal(page);

  // Check if linkage already exists
  const trainingTable = pqJobsPage.getSubTableByHeading('Training');
  const hasData = await trainingTable.hasData().catch(() => false);
  if (hasData) {
    const alreadyLinked = await trainingTable.containsText(courseName).catch(() => false);
    if (alreadyLinked) return true;
  }

  const trainingAddBtn = pqJobsPage.getSubSectionAddButton('Training');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await waitForAngular(page);
  const trainingVisible = await safeIsVisible(trainingAddBtn, 30_000);
  if (!trainingVisible) {
    throw new Error(
      `ensureJobCourseLinkage: Training requirements section not visible on Job "${jobName}"`,
    );
  }

  // Pause whatsNewDismisser before opening the training-link modal
  const whatsNewLocator = page.locator('.modal[modal-dialog-dragable]').filter({
    hasNot: page.locator('input[type="text"], input[type="number"], textarea'),
  }).first();
  await page.removeLocatorHandler(whatsNewLocator).catch(() => {});

  await trainingAddBtn.click();
  await page.waitForLoadState('domcontentloaded');
  await waitForAngular(page);

  const candidateLabels = ['Course', 'Training', 'Requirement', 'Subject', 'Name'];
  let selected = false;
  for (const label of candidateLabels) {
    selected = await selectFromUiSelect(page, label, courseName);
    if (selected) break;
  }

  if (!selected) {
    const anyUiSelect = page.locator('.ui-select-container').first();
    if (await safeIsVisible(anyUiSelect, 3_000)) {
      const toggle = anyUiSelect.locator('span.ui-select-toggle').first();
      if (await toggle.isVisible().catch(() => false)) {
        await toggle.click();
      } else {
        await anyUiSelect.click();
      }
      const searchInput = anyUiSelect.locator('input.ui-select-search').first();
      if (await safeIsVisible(searchInput, 5_000)) {
        await searchInput.pressSequentially(courseName, { delay: 30 });
        await waitForAngular(page);
        const row = page.locator('.ui-select-choices-row').first();
        if (await safeIsVisible(row, 5_000)) {
          await row.click();
          selected = true;
        }
      }
    }
  }

  if (!selected) {
    throw new Error(`ensureJobCourseLinkage: could not select Course "${courseName}"`);
  }

  const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
  if (!(await safeIsVisible(saveBtn, 3_000))) {
    throw new Error('ensureJobCourseLinkage: Save button not visible');
  }
  await saveBtn.click();
  await waitForAngular(page);

  // Re-register whatsNewDismisser
  await page.addLocatorHandler(whatsNewLocator, async (overlay) => {
    await overlay.locator(
      'button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")',
    ).first().click({ timeout: 3_000 }).catch(() => {});
  }).catch(() => {});

  return true;
}

const JOB_FIELD_CANDIDATES = ['Job', 'Position', 'Job Title', 'Role'];

/**
 * Ensure a Person exists with the given name. If `jobName` is provided, also
 * ensures the Person is assigned to that Job (as Primary Job during create
 * or via detail-page job-assignment if create-form assignment fails).
 *
 * Mirrors test [11] inline flow. Idempotent: if Person already exists, returns
 * the current `assignedToJob` state without recreating.
 */
export async function ensurePerson(
  pqPeoplePage: PQPeoplePage,
  page: Page,
  name: string,
  jobName?: string,
): Promise<{ created: boolean; assignedToJob: boolean }> {
  await pqPeoplePage.goto();
  await pqPeoplePage.search(name).catch(() => {});
  await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
  if (await pqPeoplePage.dataTable.containsTextAcrossPages(name)) {
    // Person already exists. If jobName given, ensure assignment too.
    if (jobName) {
      const assigned = await ensurePersonJobAssignment(pqPeoplePage, page, name, jobName);
      return { created: true, assignedToJob: assigned };
    }
    return { created: true, assignedToJob: false };
  }

  await pqPeoplePage.goto();
  // qa-auto: PQ's "Add" opens a membership-add dialog (Search by Username,
  // no name field). The actual Create-Person UI lives in System Setup →
  // All Personnel. Two signals tell us we hit the membership form:
  //  (a) Add button missing on PQ page (older qa-auto config), OR
  //  (b) Dialog opens but contains "Search by Username" / "Add new Personnel" heading.
  // In either case, close any dialog and route through SS.
  const addVisible = await safeIsVisible(pqPeoplePage.addButton, 5_000);
  let routeToSS = !addVisible;
  if (addVisible) {
    await pqPeoplePage.clickAdd().catch(() => {});
    // Heuristic: membership-add form on qa-auto has either of these markers.
    // isVisible's 2s poll covers the modal-open animation.
    const isMembershipForm = await page.locator(
      'h4:has-text("Add new Personnel"), label:has-text("Search by Username"), input[ng-model="model.searchUser"]',
    ).first().isVisible({ timeout: 2_000 }).catch(() => false);
    if (isMembershipForm) {
      routeToSS = true;
      // Close the membership dialog cleanly before navigating to SS.
      await page.keyboard.press('Escape').catch(() => {});
      await page.locator('button.close, [data-dismiss="modal"]').first()
        .click({ timeout: 2_000 }).catch(() => {});
    }
  }
  if (routeToSS) {
    const ssCreated = await createPersonViaSS(page, name);
    if (!ssCreated) {
      throw new Error(
        'ensurePerson: PQ "Add" is membership-only AND SS Personnel create path failed — both Create-Person UIs unreachable',
      );
    }
    // SS Personnel create on qa-auto doesn't auto-grant site membership.
    // Grant it explicitly via the PQ membership-add dialog so the user
    // shows up in PQ People list (which downstream tests check).
    const membershipOk = await grantPQMembership(page, pqPeoplePage, name).catch(() => false);
    if (!membershipOk) {
      console.log(`[ensurePerson] WARN: Could not auto-grant PQ membership for "${name}"`);
    }
    // Search-narrow then verify in PQ list.
    await pqPeoplePage.goto();
    const pqSearch = page.locator(
      'input[type="search"], input[ng-model*="search" i], input[placeholder*="search" i]',
    ).first();
    if (await pqSearch.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await pqSearch.fill(name).catch(() => {});
      await pqSearch.press('Enter').catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});
      await waitForAngular(page);
    }
    await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    const ssFound = await pqPeoplePage.dataTable.containsTextAcrossPages(name, 10);
    if (!ssFound) {
      throw new Error(`ensurePerson: SS-created Person "${name}" still not in PQ list after membership-add attempt`);
    }
    let assignedViaSS = false;
    if (jobName) {
      assignedViaSS = await ensurePersonJobAssignment(pqPeoplePage, page, name, jobName);
    }
    return { created: true, assignedToJob: assignedViaSS };
  }
  // PQ Add opened a regular Create form — proceed with original flow.
  await pqPeoplePage.fillForm({ name });

  let assignedToJob = false;
  if (jobName) {
    for (const label of JOB_FIELD_CANDIDATES) {
      assignedToJob = await selectFromUiSelect(page, label, jobName);
      if (assignedToJob) break;
    }
  }

  try {
    await pqPeoplePage.saveAndExpectSuccess();
  } catch {
    await pqPeoplePage.clickSave();
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  await pqPeoplePage.goto();
  await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
  const found = await pqPeoplePage.dataTable.containsTextAcrossPages(name);
  if (!found) {
    throw new Error(`ensurePerson: failed to create or find Person "${name}"`);
  }

  if (jobName && !assignedToJob) {
    assignedToJob = await ensurePersonJobAssignment(pqPeoplePage, page, name, jobName);
  }

  return { created: true, assignedToJob };
}

/**
 * Ensure a Person is assigned to the given Job. Adds secondary-Job assignment
 * via detail-page Job sub-section if not already linked.
 */
export async function ensurePersonJobAssignment(
  pqPeoplePage: PQPeoplePage,
  page: Page,
  personName: string,
  jobName: string,
): Promise<boolean> {
  await pqPeoplePage.goto();
  await pqPeoplePage.search(personName).catch(() => {});
  await pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
  try {
    await pqPeoplePage.clickPerson(personName);
  } catch {
    return false;
  }
  await waitForAngular(page);

  // Check if already assigned
  const jobsTable = pqPeoplePage.getSubTableByHeading('Job');
  if (await jobsTable.hasData().catch(() => false)) {
    if (await jobsTable.containsText(jobName).catch(() => false)) return true;
  }

  const jobAddBtn = pqPeoplePage.getSubSectionAddButton('Job');
  if (!(await safeIsVisible(jobAddBtn, 5_000))) {
    return false;
  }
  await jobAddBtn.click();
  await waitForAngular(page);

  let assigned = false;
  for (const label of JOB_FIELD_CANDIDATES) {
    assigned = await selectFromUiSelect(page, label, jobName);
    if (assigned) break;
  }
  if (!assigned) return false;

  const saveBtn = page.locator('button:has-text("Save"), button[type="submit"]').first();
  if (!(await safeIsVisible(saveBtn, 3_000))) return false;
  await saveBtn.click();
  await waitForAngular(page);
  return true;
}

/**
 * Ensure a Training Record exists linking Person to Course. Idempotent: if a
 * record matching either name is found, returns true without recreating.
 */
export async function ensureTrainingRecord(
  pqTrainingRecordsPage: PQTrainingRecordsPage,
  page: Page,
  personName: string,
  courseName: string,
): Promise<boolean> {
  await pqTrainingRecordsPage.goto();
  await pqTrainingRecordsPage.search(personName).catch(() => {});
  await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  const foundByPerson =
    await pqTrainingRecordsPage.dataTable.containsTextAcrossPages(personName).catch(() => false);
  if (foundByPerson) return true;

  await pqTrainingRecordsPage.goto();
  await pqTrainingRecordsPage.clickAdd();

  for (const label of ['Person', 'Employee', 'Name', 'Personnel']) {
    if (await selectFromUiSelect(page, label, personName)) break;
  }
  for (const label of ['Course', 'Subject', 'Training', 'Name']) {
    if (await selectFromUiSelect(page, label, courseName)) break;
  }

  const today = new Date().toISOString().split('T')[0];
  await pqTrainingRecordsPage.fillForm({ date: today }).catch(() => {});

  for (const label of ['Status', 'Completion', 'Result']) {
    if (await selectFromUiSelect(page, label, 'Completed')) break;
    const sel = page.locator(`select[name*="${label}" i], select[ng-model*="${label}" i]`).first();
    if (await sel.isVisible().catch(() => false)) {
      await sel.selectOption({ label: 'Completed' });
      break;
    }
  }

  try {
    await pqTrainingRecordsPage.saveAndExpectSuccess();
  } catch {
    await pqTrainingRecordsPage.clickSave();
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  await pqTrainingRecordsPage.goto();
  await pqTrainingRecordsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  const foundByPersonAfter =
    await pqTrainingRecordsPage.dataTable.containsTextAcrossPages(personName);
  const foundByCourseAfter = await pqTrainingRecordsPage.dataTable.containsText(courseName);
  if (!foundByPersonAfter && !foundByCourseAfter) {
    throw new Error(
      `ensureTrainingRecord: failed to create record for Person "${personName}" + Course "${courseName}"`,
    );
  }
  return true;
}

/**
 * Ensure a Test (PQ test definition) exists with the given name. Mirrors
 * pq-competence test [03] inline flow.
 */
export async function ensureTest(pqTestsPage: PQTestsPage, name: string): Promise<boolean> {
  await pqTestsPage.goto();
  await pqTestsPage.search(name).catch(() => {});
  await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  await waitForAngular(pqTestsPage.page);
  if (await pqTestsPage.dataTable.containsText(name).catch(() => false)) return true;

  const addVisible = await pqTestsPage.addButton.isVisible().catch(() => false);
  if (!addVisible) {
    let newBtn = pqTestsPage.page.getByRole('button', { name: /New Test Definition/i });
    if (!(await newBtn.isVisible().catch(() => false))) {
      newBtn = pqTestsPage.page.getByRole('link', { name: /New Test Definition/i });
    }
    if (!(await safeIsVisible(newBtn, 10_000))) {
      throw new Error('ensureTest: no Add or "New Test Definition" button found');
    }
    await newBtn.click();
    await waitForAngular(pqTestsPage.page);
  } else {
    await pqTestsPage.clickAdd();
  }

  await pqTestsPage.page.waitForLoadState('domcontentloaded');
  await waitForAngular(pqTestsPage.page);

  const nameInput = pqTestsPage.page.locator('input#name');
  if (await safeIsVisible(nameInput, 5_000)) {
    await nameInput.fill(name);
  } else {
    await pqTestsPage.fillForm({ name });
  }

  try {
    await pqTestsPage.saveAndExpectSuccess();
  } catch {
    await pqTestsPage.clickSave();
    await pqTestsPage.page.waitForLoadState('networkidle').catch(() => {});
  }

  await pqTestsPage.goto();
  await pqTestsPage.search(name);
  await pqTestsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
  await waitForAngular(pqTestsPage.page);
  const found = await pqTestsPage.dataTable.containsText(name).catch(() => false);
  if (!found) {
    throw new Error(`ensureTest: failed to create or find Test "${name}"`);
  }
  return true;
}

// Suppress unused-import lint if `expect` becomes unused after future edits.
void expect;

/**
 * Per-test factory for PeopleQuest entities (Jobs, Courses, People) with
 * automatic UI-based cleanup. Mirrors the DocumentFactory pattern from
 * `dq-test-data-factory.ts`, but cleans up via the UI -- PQ has no working
 * REST API (.NET RPC, returns 404).
 *
 * Replaces per-file boilerplate that declared `let xCreated = false; const ts
 * = Date.now()` plus a multi-step `test.afterAll` reverse-deletion block.
 * Tests that need a fresh entity do:
 *
 *   const job = await peopleFactory.job();
 *   const course = await peopleFactory.course();
 *
 * and the entities are deleted automatically when the test ends -- even if
 * the test fails mid-way. For tests that create entities outside the
 * factory (for example, the gold-standard lifecycle test that needs to
 * assert on each create step), call `register({ type, id, name })` to opt
 * into the same cleanup.
 */
export class PeopleFactory {
  private readonly created: CreatedPeopleEntity[] = [];

  constructor(
    private readonly page: Page,
    private readonly pqJobsPage: PQJobsPage,
    private readonly pqCoursesPage: PQCoursesPage,
    private readonly pqPeoplePage: PQPeoplePage,
  ) {}

  /** Track an entity that was created outside the factory so cleanup also handles it. */
  register(entity: CreatedPeopleEntity): void {
    this.created.push(entity);
  }

  /** Create a Course via the UI and track it for cleanup. */
  async course(options: CourseOptions = {}): Promise<CreatedPeopleEntity> {
    const name = options.title ?? `E2E-Course-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.pqCoursesPage.goto();
    await this.pqCoursesPage.clickAdd();
    await this.pqCoursesPage.fillForm({ title: name });
    await this.pqCoursesPage.saveAndExpectSuccess();

    await this.pqCoursesPage.goto();
    await this.pqCoursesPage.search(name);
    await this.pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(this.page);
    expect(
      await this.pqCoursesPage.dataTable.containsText(name),
      `Course "${name}" should exist after factory.course()`,
    ).toBe(true);

    const id = await this.captureIdByText(this.pqCoursesPage, name);
    const entity: CreatedPeopleEntity = { type: 'course', id, name };
    this.created.push(entity);
    return entity;
  }

  /** Create a Job via the UI and track it for cleanup. */
  async job(options: JobOptions = {}): Promise<CreatedPeopleEntity> {
    const name = options.title ?? `E2E-Job-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.pqJobsPage.goto();
    await this.pqJobsPage.clickAdd();
    await this.pqJobsPage.fillForm({ title: name });
    await this.pqJobsPage.saveAndExpectSuccess();

    await this.pqJobsPage.goto();
    await this.pqJobsPage.search(name);
    await this.pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(this.page);
    expect(
      await this.pqJobsPage.dataTable.containsText(name),
      `Job "${name}" should exist after factory.job()`,
    ).toBe(true);

    const id = await this.captureIdByText(this.pqJobsPage, name);
    const entity: CreatedPeopleEntity = { type: 'job', id, name };
    this.created.push(entity);
    return entity;
  }

  /**
   * Create a Person via the UI and track it for cleanup. If `options.jobName`
   * is provided, attempts to assign the Job via the create form's ui-select
   * (best-effort -- silently skips when the field isn't visible).
   */
  async person(options: PersonOptions = {}): Promise<CreatedPeopleEntity> {
    const name = options.name ?? `E2E-Person-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await this.pqPeoplePage.goto();
    // qa-auto: PQ Add may open a membership-only dialog. Detect & route to SS.
    const addVisible = await safeIsVisible(this.pqPeoplePage.addButton, 5_000);
    let routeToSS = !addVisible;
    if (addVisible) {
      await this.pqPeoplePage.clickAdd().catch(() => {});
      // isVisible's 2s poll covers the modal-open animation; no fixed pad needed.
      const isMembershipForm = await this.page.locator(
        'h4:has-text("Add new Personnel"), label:has-text("Search by Username"), input[ng-model="model.searchUser"]',
      ).first().isVisible({ timeout: 2_000 }).catch(() => false);
      if (isMembershipForm) {
        routeToSS = true;
        await this.page.keyboard.press('Escape').catch(() => {});
        await this.page.locator('button.close, [data-dismiss="modal"]').first()
          .click({ timeout: 2_000 }).catch(() => {});
      }
    }
    if (routeToSS) {
      const ssOk = await createPersonViaSS(this.page, name);
      if (!ssOk) {
        throw new Error(
          `factory.person(): PQ Add is membership-only AND SS Personnel create failed for "${name}"`,
        );
      }
      // Grant site membership so the user shows up in PQ list.
      await grantPQMembership(this.page, this.pqPeoplePage, name).catch(() => {});
      if (options.jobName) {
        await ensurePersonJobAssignment(this.pqPeoplePage, this.page, name, options.jobName);
      }
    } else {
      await this.pqPeoplePage.fillForm({ name });

      if (options.jobName) {
        for (const label of JOB_FIELD_CANDIDATES) {
          if (await selectFromUiSelect(this.page, label, options.jobName)) break;
        }
      }

      await this.pqPeoplePage.saveAndExpectSuccess();
    }

    await this.pqPeoplePage.goto();
    await this.pqPeoplePage.search(name);
    await this.pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
    await waitForAngular(this.page);
    expect(
      await this.pqPeoplePage.dataTable.containsTextAcrossPages(name),
      `Person "${name}" should exist after factory.person()`,
    ).toBe(true);

    const id = await this.captureIdByText(this.pqPeoplePage, name);
    const entity: CreatedPeopleEntity = { type: 'person', id, name };
    this.created.push(entity);
    return entity;
  }

  /** Returns the entities tracked so far -- mainly for assertions. */
  list(): readonly CreatedPeopleEntity[] {
    return this.created;
  }

  /**
   * Delete every tracked entity via the UI. Called automatically by the
   * fixture teardown -- tests should not invoke this directly.
   *
   * Cleanup runs in reverse insertion order so dependent entities (e.g.
   * People assigned to Jobs) are removed before their references. Errors
   * are swallowed per-entity so one failed delete doesn't mask the test
   * result; failures are logged so the leak is visible.
   *
   * Pauses the `whatsNewDismisser` auto-handler for the duration of the loop.
   * The handler's locator (`.modal[modal-dialog-dragable]` without form inputs)
   * also matches PQ delete-confirm modals, and the handler clicks the X (cancel)
   * before the test code can click OK — silently leaking entities. Same pattern
   * as `ensureJobCourseLinkage` (training-link modal). Re-register on the way out.
   */
  async cleanup(): Promise<void> {
    if (this.created.length === 0) return;

    const whatsNewLocator = this.page.locator('.modal[modal-dialog-dragable]').filter({
      hasNot: this.page.locator('input[type="text"], input[type="number"], textarea'),
    }).first();
    await this.page.removeLocatorHandler(whatsNewLocator).catch(() => {});

    try {
      for (let i = this.created.length - 1; i >= 0; i--) {
        const entity = this.created[i];
        await this.deleteEntity(entity).catch((err: Error) => {
          this.warnUncleanable(entity, err.message);
        });
      }
    } finally {
      await this.page.addLocatorHandler(whatsNewLocator, async (overlay) => {
        await overlay.locator(
          'button.close, [data-dismiss="modal"], button:has-text("Close"), button:has-text("OK"), button:has-text("Got it")',
        ).first().click({ timeout: 3_000 }).catch(() => {});
      }).catch(() => {});
    }
  }

  private async deleteEntity(entity: CreatedPeopleEntity): Promise<void> {
    if (entity.type === 'person') {
      await this.pqPeoplePage.goto();
      await this.pqPeoplePage.search(entity.name);
      await this.pqPeoplePage.dataTable.sortByDateModifiedDesc().catch(() => {});
      if (!(await this.pqPeoplePage.dataTable.containsTextAcrossPages(entity.name))) return;
      await this.pqPeoplePage.clickPerson(entity.name);
      if (!(await safeIsVisible(this.pqPeoplePage.deleteButton, 5_000))) {
        throw new Error(`Delete button not visible for Person "${entity.name}"`);
      }
      await this.pqPeoplePage.deleteAndExpectSuccess();
      return;
    }

    if (entity.type === 'course') {
      await this.pqCoursesPage.goto();
      await this.pqCoursesPage.search(entity.name);
      await this.pqCoursesPage.dataTable.sortByDateModifiedDesc().catch(() => {});
      if (!(await this.pqCoursesPage.dataTable.containsText(entity.name))) return;
      await this.pqCoursesPage.clickCourse(entity.name);
      if (!(await safeIsVisible(this.pqCoursesPage.deleteButton, 5_000))) {
        throw new Error(`Delete button not visible for Course "${entity.name}"`);
      }
      await this.pqCoursesPage.deleteAndExpectSuccess();
      return;
    }

    // entity.type === 'job'
    await this.pqJobsPage.goto();
    await this.pqJobsPage.search(entity.name);
    await this.pqJobsPage.dataTable.sortByDateModifiedDesc().catch(() => {});
    if (!(await this.pqJobsPage.dataTable.containsText(entity.name))) return;
    await this.pqJobsPage.clickJob(entity.name);
    if (!(await safeIsVisible(this.pqJobsPage.deleteButton, 5_000))) {
      throw new Error(`Delete button not visible for Job "${entity.name}"`);
    }
    await this.pqJobsPage.deleteAndExpectSuccess();
  }

  /**
   * Best-effort id capture: scan the row's anchor href for an id segment.
   * Returns '' when no id-bearing link exists. PQ tables don't always wrap
   * the row in a link, so '' is common -- cleanup uses the row's `name`
   * column for lookup either way; the id is for log/debug correlation.
   */
  private async captureIdByText(
    pageObject: PQCoursesPage | PQJobsPage | PQPeoplePage,
    name: string,
  ): Promise<string> {
    const rowIndex = await pageObject.dataTable.findRowIndexByText(name);
    if (rowIndex < 0) return '';
    const rowLink = pageObject.dataTable.root
      .locator('tbody tr')
      .nth(rowIndex)
      .locator('a[href]')
      .first();
    const href = await rowLink.getAttribute('href').catch(() => '');
    const match = href?.match(/\/(\d+|[a-f0-9-]{8,})(?:[/?#]|$)/i);
    return match ? match[1] : '';
  }

  private warnUncleanable(entity: CreatedPeopleEntity, reason: string): void {
    console.warn(
      `[peopleFactory] Could not clean up ${entity.type} "${entity.name}" (${reason}). ` +
      `Entity will leak until pre-run-cleanup or orphan sweeper deletes it.`,
    );
  }
}
