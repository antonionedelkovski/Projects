import { type Page } from '@playwright/test';
import { SidebarComponent } from '../components/sidebar.component';
import { ENV } from '@config/env';

/**
 * System Setup navigation helper — maps sidebar sub-menu links to SS modules.
 * Uses SidebarComponent.navigateToSubMenu() for modules nested under
 * "System Controls" and "Settings" parent items.
 *
 * Items like Customers, Suppliers, Work Orders are 3-level sidebar items
 * (System Controls → Parent → Leaf) and use navigateToSubSubMenu().
 */
export class SSNavigationPage {
  readonly page: Page;
  readonly sidebar: SidebarComponent;

  constructor(page: Page) {
    this.page = page;
    this.sidebar = new SidebarComponent(page);
  }

  async navigateToDashboard() {
    await this.page.goto(ENV.ssDashboardPath, { waitUntil: 'domcontentloaded' });
  }

  // ═══════════ SYSTEM CONTROLS — direct links ═══════════

  async navigateToDepartments() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Departments');
  }

  async navigateToPermissionProfiles() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Permission profiles');
  }

  async navigateToSites() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Sites');
  }

  async navigateToProcesses() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Processes');
  }

  async navigateToAreas() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Areas');
  }

  async navigateToEngineeringChangeNumbers() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Engineering change numbers');
  }

  async navigateToModels() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Models');
  }

  async navigateToLocations() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Locations');
  }

  async navigateToPrograms() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Programs');
  }

  async navigateToContacts() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Contacts');
  }

  async navigateToCurrencies() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Currencies');
  }

  async navigateToGlobalChangeProcesses() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Global Change Processes');
  }

  async navigateToPartClassifications() {
    await this.sidebar.navigateToSubMenu('System Controls', 'Part Classifications');
  }

  // ═══════════ SYSTEM CONTROLS — 3-level sidebar items ═══════════
  // These items are expandable sub-parents under System Controls
  // with their own child sub-menus.

  async navigateToCustomers() {
    await this.sidebar.navigateToSubSubMenu('System Controls', 'Customers', 'Customers');
  }

  async navigateToSuppliers() {
    await this.sidebar.navigateToSubSubMenu('System Controls', 'Suppliers', 'Suppliers');
  }

  async navigateToWorkOrders() {
    await this.sidebar.navigateToSubSubMenu('System Controls', 'Work Orders', 'Work Orders');
  }

  async navigateToPersonnel() {
    await this.sidebar.navigateToSubSubMenu('System Controls', 'Personnel', 'Personnel');
  }

  // ═══════════ SETTINGS ═══════════

  async navigateToModulesSequencing() {
    await this.sidebar.navigateToSubMenu('Settings', 'Modules Sequencing');
  }

  async navigateToBusinessCalendar() {
    await this.sidebar.navigateToSubMenu('Settings', 'Business Calendar');
  }

  async navigateToFileTypes() {
    await this.sidebar.navigateToSubMenu('Settings', 'File types');
  }

  async navigateToSelfProvisioning() {
    await this.sidebar.navigateToSubMenu('Settings', 'Self Provisioning');
  }

  async navigateToOrganizationalUnits() {
    await this.sidebar.navigateToSubMenu('Settings', 'Organizational units');
  }

  async navigateToGlobalSettings() {
    await this.sidebar.navigateToSubMenu('Settings', 'Global settings');
  }

  async navigateToSiteSettings() {
    await this.sidebar.navigateToSubMenu('Settings', 'Site settings');
  }

  // ═══════════ FACILITY SYSTEM CONTROLS ═══════════

  async navigateToBusinessSplit() {
    await this.sidebar.navigateToSubMenu('Facility System Controls', 'Business split');
  }

  async navigateToOperations() {
    await this.sidebar.navigateToSubMenu('Facility System Controls', 'Operations');
  }

  // ═══════════ GENERIC HELPERS ═══════════

  /** Navigate using sub-menu (parent → child). */
  async navigateToSubItem(parentText: string, childText: string) {
    await this.sidebar.navigateToSubMenu(parentText, childText);
  }

  /** Navigate using 3-level sub-menu (parent → mid → leaf). */
  async navigateToSubSubItem(parentText: string, midText: string, leafText: string) {
    await this.sidebar.navigateToSubSubMenu(parentText, midText, leafText);
  }

  /** Get all visible sidebar link texts. */
  async getSidebarLinks(): Promise<string[]> {
    return this.sidebar.getLinkTexts();
  }
}
