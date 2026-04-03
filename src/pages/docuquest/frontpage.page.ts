import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { getTextContents, getAttributes } from '@helpers/locator-utils';
import { BasePage } from '../base.page';
import { AdvancedSearchComponent } from '../components/advanced-search.component';

/**
 * Frontpage Page Object.
 *
 * Represents the public-facing frontpage / bulletin board that users see
 * before navigating to the dashboard. Contains document links, simple search,
 * and access to advanced search.
 */
export class FrontpagePage extends BasePage {
  readonly expectedUrlPattern = /front|home|bulletin/i;
  readonly expectedHeading = /.*/;

  readonly bulletinBoard: Locator;
  readonly documentLinks: Locator;
  readonly searchInput: Locator;
  readonly searchButton: Locator;
  readonly searchResults: Locator;
  readonly advancedSearch: AdvancedSearchComponent;

  constructor(page: Page) {
    super(page);

    this.bulletinBoard = page.locator(SEL.frontpageBulletinBoard).first();
    this.documentLinks = page.locator(SEL.frontpageLinks);
    this.searchInput = page.locator(SEL.frontpageSearchInput).first();
    this.searchButton = page.locator(SEL.frontpageSearchButton).first();
    this.searchResults = page.locator(SEL.frontpageSearchResults).first();
    this.advancedSearch = new AdvancedSearchComponent(page);
  }

  async goto(path?: string) {
    const target = path ?? '/';
    await this.page.goto(target, { waitUntil: 'domcontentloaded' });
  }

  async expectLoaded() {
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Type a query into the frontpage search and submit. */
  async search(query: string) {
    await this.searchInput.waitFor({ state: 'visible', timeout: 10_000 });
    await this.searchInput.clear();
    await this.searchInput.fill(query);
    await this.searchButton.click();
    await this.page.waitForLoadState('networkidle');
  }

  /** Get all visible document link texts. */
  async getDocumentLinkTexts(): Promise<string[]> {
    return getTextContents(this.documentLinks);
  }

  /** Get all visible document link hrefs. */
  async getDocumentLinkHrefs(): Promise<string[]> {
    return getAttributes(this.documentLinks, 'href');
  }

  /** Click the first document link and return the navigated URL. */
  async clickFirstDocumentLink(): Promise<string> {
    await this.documentLinks.first().click();
    await this.page.waitForLoadState('domcontentloaded');
    return this.page.url();
  }
}
