import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { BaseModalComponent } from './base-modal.component';

export class ModalComponent extends BaseModalComponent {
  readonly root: Locator;

  constructor(page: Page) {
    super(page);
    this.root = page.locator(SEL.modal).first();
  }
}
