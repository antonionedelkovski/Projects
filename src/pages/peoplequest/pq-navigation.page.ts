import { type Page } from '@playwright/test';
import { SidebarComponent } from '../components/sidebar.component';
import { ENV } from '@config/env';
import { waitForPQReady, waitForNetworkIdle, dismissWhatsNewModal } from '@helpers/waits';

/**
 * PeopleQuest navigation helper — maps sidebar links to PQ modules.
 * Uses SidebarComponent under the hood for resilient text-matching.
 *
 * PQ sidebar uses expandable sub-menus (e.g. Jobs → All Jobs),
 * so most navigation methods use navigateToSubMenu rather than navigateTo.
 */
export class PQNavigationPage {
  readonly page: Page;
  readonly sidebar: SidebarComponent;

  constructor(page: Page) {
    this.page = page;
    this.sidebar = new SidebarComponent(page);
  }

  async navigateToDashboard() {
    await this.page.goto(ENV.pqDashboardPath, { waitUntil: 'domcontentloaded' });
    await waitForPQReady(this.page);
  }

  async navigateToJobs() {
    await this.sidebar.navigateToSubMenu('Jobs', 'All Jobs');
    await waitForPQReady(this.page);
  }

  async navigateToPeople() {
    await this.sidebar.navigateToSubMenu('Personnel Profiles', 'All Personnel Profiles');
    await waitForPQReady(this.page);
  }

  async navigateToTrainingRecords() {
    await this.sidebar.navigateToSubMenu('Training Records', 'All Training Records');
    await waitForPQReady(this.page);
  }

  async navigateToCourses() {
    await this.sidebar.navigateTo('Courses');
    await waitForPQReady(this.page);
  }

  async navigateToTests() {
    await this.sidebar.navigateTo('Tests');
    await waitForPQReady(this.page);
  }

  async navigateToReports() {
    await this.sidebar.navigateTo('Reports');
    await waitForPQReady(this.page);
  }

  async navigateToTrainingEffectiveness() {
    // Try multiple possible link texts — sidebar text may vary across environments.
    // "Training Effectiveness" may be a top-level link OR nested under a sub-menu.
    const variants = ['Training Effectiveness', 'Effectiveness', 'Training effectiveness'];

    // Strategy 1: direct top-level link
    for (const text of variants) {
      try {
        if (await this.sidebar.hasLink(text)) {
          await this.sidebar.navigateTo(text);
          await waitForPQReady(this.page);
          return;
        }
      } catch { continue; }
    }

    // Strategy 2: sub-menu under Reports or Training Records
    const parentCandidates = ['Reports', 'Training Records'];
    for (const parent of parentCandidates) {
      for (const text of variants) {
        try {
          await this.sidebar.navigateToSubMenu(parent, text);
          await waitForPQReady(this.page);
          return;
        } catch { continue; }
      }
    }

    // Last resort fallback — will throw if none match
    await this.sidebar.navigateTo('Training Effectiveness');
    await waitForPQReady(this.page);
  }

  async navigateToCompetenceEvaluation() {
    // Try multiple possible link texts — sidebar text may vary across environments
    const variants = ['Evaluation of Competence', 'Competence Evaluation', 'Evaluation'];
    for (const text of variants) {
      try {
        await this.sidebar.navigateTo(text);
        await waitForPQReady(this.page);
        return;
      } catch {
        continue;
      }
    }
    // Last resort fallback — will throw if none match
    await this.sidebar.navigateTo('Evaluation');
    await waitForPQReady(this.page);
  }

  async navigateToOrganizationChart() {
    const variants = ['Organization Chart', 'Org Chart', 'Organization'];
    for (const text of variants) {
      try {
        if (await this.sidebar.hasLink(text)) {
          await this.sidebar.navigateTo(text);
          await waitForPQReady(this.page);
          return;
        }
      } catch { continue; }
    }
    await this.sidebar.navigateToSubMenu('Personnel Profiles', 'Organization Chart').catch(() => {});
    await waitForPQReady(this.page);
  }

  async navigateToCourseSchedules() {
    try {
      await this.sidebar.navigateToSubMenu('Courses', 'Course Schedules');
    } catch {
      await this.sidebar.navigateToSubMenu('Courses', 'Schedules').catch(() => {});
    }
    await waitForPQReady(this.page);
  }

  async navigateToCourseCategories() {
    try {
      await this.sidebar.navigateToSubMenu('System Controls', 'Course Categories');
    } catch {
      await this.sidebar.navigateToSubMenu('Courses', 'Categories').catch(() => {});
    }
    await waitForPQReady(this.page);
  }

  async navigateToTestGroups() {
    try {
      await this.sidebar.navigateToSubMenu('Tests', 'Test Groups');
    } catch {
      await this.sidebar.navigateToSubMenu('System Controls', 'Test Groups').catch(() => {});
    }
    await waitForPQReady(this.page);
  }

  async navigateToSystemControls(subItem: string) {
    // Ensure we're on a PQ page first so the PQ sidebar is visible
    const onPQ = this.page.url().includes('/peoplequest/');
    if (!onPQ) {
      await this.navigateToDashboard();
    }

    // Attempt 1: PQ sidebar
    const hasLink = await this.sidebar.hasLink('System Controls');
    if (hasLink) {
      await this.sidebar.navigateToSubMenu('System Controls', subItem);
    } else {
      // PQ sidebar doesn't have "System Controls" — navigate to PQ dashboard
      // and try again (sidebar may not have loaded yet on first check)
      await this.navigateToDashboard();
      const hasLinkRetry = await this.sidebar.hasLink('System Controls');
      if (hasLinkRetry) {
        await this.sidebar.navigateToSubMenu('System Controls', subItem);
      } else {
        // Fallback: SS dashboard (only works for SS-specific system controls)
        await this.page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
        await waitForNetworkIdle(this.page, 5_000);
        await dismissWhatsNewModal(this.page);
        const ssSidebar = new SidebarComponent(this.page);
        await ssSidebar.navigateToSubMenu('System Controls', subItem);
      }
    }
    await waitForPQReady(this.page);
  }

  /** Navigate using sub-menu (parent -> child). */
  async navigateToSubItem(parentText: string, childText: string) {
    await this.sidebar.navigateToSubMenu(parentText, childText);
    await waitForPQReady(this.page);
  }

  /** Get all visible sidebar link texts. */
  async getSidebarLinks(): Promise<string[]> {
    return this.sidebar.getLinkTexts();
  }
}
