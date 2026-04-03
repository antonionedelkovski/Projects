import { type Page, type Locator, expect } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { safeIsVisible } from '@helpers/waits';
import { BaseModalComponent } from './base-modal.component';

/**
 * QR Code Modal component.
 *
 * Represents the modal that appears when clicking the QR Code button
 * on the document toolbar. Contains QR image, version options, and download.
 */
export class QrCodeModalComponent extends BaseModalComponent {
  readonly root: Locator;
  readonly button: Locator;
  readonly image: Locator;
  readonly currentVersionOption: Locator;
  readonly permalinkOption: Locator;
  readonly downloadButton: Locator;

  constructor(page: Page) {
    super(page);
    this.root = page.locator(SEL.qrCodeModal).first();
    this.button = page.locator(SEL.qrCodeButton).first();
    this.image = page.locator(SEL.qrCodeImage).first();
    this.currentVersionOption = page.locator(SEL.qrCodeCurrentVersion).first();
    this.permalinkOption = page.locator(SEL.qrCodePermalink).first();
    this.downloadButton = page.locator(SEL.qrCodeDownload).first();
  }

  /** Check if the QR code button is visible in the toolbar. */
  async isButtonVisible(): Promise<boolean> {
    return safeIsVisible(this.button, 5_000);
  }

  /** Open the QR code modal by clicking the button. */
  async open() {
    await this.button.click();
    await this.expectVisible();
  }

  /** Check if the modal is currently visible. */
  async isModalVisible(): Promise<boolean> {
    return safeIsVisible(this.root, 3_000);
  }

  /** Get the QR image src attribute. */
  async getImageSrc(): Promise<string> {
    return (await this.image.getAttribute('src')) ?? '';
  }

  /** Check if the current version option is present. */
  async hasCurrentVersionOption(): Promise<boolean> {
    return safeIsVisible(this.currentVersionOption, 3_000);
  }

  /** Check if the permalink option is present. */
  async hasPermalinkOption(): Promise<boolean> {
    return safeIsVisible(this.permalinkOption, 3_000);
  }

  /** Click the download button. Returns a download promise. */
  async clickDownload() {
    const downloadPromise = this.page.waitForEvent('download', { timeout: 10_000 });
    await this.downloadButton.click();
    return downloadPromise;
  }

  /** Override base dismiss to also wait for modal to close. */
  override async dismiss() {
    await super.dismiss();
    await expect(this.root).not.toBeVisible({ timeout: 5_000 });
  }
}
