import { type Page, type Locator } from '@playwright/test';
import { SEL } from '@helpers/selectors';
import { waitForAngular, safeIsVisible } from '@helpers/waits';

/**
 * PPAPQuest "New PPAP" wizard — 4-step modal form.
 *
 * Steps:
 *   1. PPAP DETAILS — Title, Facility, Level, Reason, Due date, Classification, Type, Family, Supplier
 *   2. PPAP DETAILS (continued) — additional detail fields
 *   3. PPAP TEAM — Program Manager, Buyer, Owner, Co-Owner, Quality Manager, Coordinators
 *   4. REQUIREMENTS — requirements checklist per level
 *
 * IMPORTANT: This wizard has NO Next/Previous buttons.
 * Navigation is via clickable step indicator dots/labels at the top of the modal.
 */
export class PPAPWizardComponent {
  readonly page: Page;
  readonly modal: Locator;
  readonly saveButton: Locator;
  readonly closeButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.modal = page.locator(SEL.ppapWizardModal).first();
    this.saveButton = this.modal.locator(SEL.ppapSaveButton).first();
    this.closeButton = this.modal.locator('[aria-label="Close"], button.close, .btn-close, button:has-text("Close")').first();
  }

  /** Check if the wizard modal is open. */
  async isVisible(): Promise<boolean> {
    return safeIsVisible(this.modal, 5_000);
  }

  /** Extract current step info from the wizard. */
  async getCurrentStep(): Promise<string> {
    const indicator = this.modal.locator(':text("Wizard progress"), :text("Step"), :text("/")').first();
    if (await safeIsVisible(indicator, 3_000)) {
      return (await indicator.textContent())?.trim() ?? '';
    }
    // Fallback: return active step text
    const activeStep = await this.page.evaluate(() => {
      const modal = document.querySelector('.modal.in, .modal.show, ngb-modal-window');
      if (!modal) return '';
      const active = modal.querySelector('.active, .current, [class*="active"]');
      return active?.textContent?.trim() ?? '';
    });
    return activeStep;
  }

  /** Fill Step 1: PPAP Details. */
  async fillStep1(data: {
    title?: string;
    facility?: string;
    level?: string;
    reason?: string;
    dueDate?: string;
    classification?: string;
    type?: string;
    family?: string;
    supplier?: string;
  }) {
    // Wait for wizard content to render
    await this.modal.locator('input, select, ng-select').first().waitFor({ state: 'visible', timeout: 10_000 });

    if (data.title) {
      // Use multiple fallback strategies — name*="title" can match hidden inputs
      let titleInput = this.modal.getByLabel(/^Title/i).first();
      if (!(await safeIsVisible(titleInput, 3_000))) {
        titleInput = this.modal.locator('input#title, input[name="Title"], input[name="title"]').first();
      }
      if (!(await safeIsVisible(titleInput, 2_000))) {
        // Fallback: first non-readonly, non-disabled text input
        titleInput = this.modal.locator('input[type="text"]:not([readonly]):not([disabled])').first();
      }
      await titleInput.scrollIntoViewIfNeeded();
      await titleInput.fill(data.title);
    }

    if (data.facility) {
      await this.selectDropdown('Facility', data.facility);
    }

    if (data.level) {
      await this.selectDropdown('Level', data.level);
    }

    if (data.reason) {
      await this.selectDropdown('Reason', data.reason);
    }

    if (data.dueDate) {
      // Due date uses a custom datepicker — may be text input, not input[type="date"]
      const dateInput = this.modal.getByLabel(/due date/i).first();
      if (await safeIsVisible(dateInput, 2_000)) {
        await dateInput.scrollIntoViewIfNeeded();
        await dateInput.fill(data.dueDate);
      } else {
        // Fallback: find by proximity to "Due date" label
        const altInput = this.modal.locator('input[type="date"], input[name*="date" i], input[placeholder*="date" i]').first();
        if (await safeIsVisible(altInput, 2_000)) {
          await altInput.fill(data.dueDate);
        }
      }
    }

    if (data.classification) {
      const radio = this.modal.locator(`label:has-text("${data.classification}"), input[value*="${data.classification}" i]`).first();
      await radio.click();
    }

    if (data.type) {
      const radio = this.modal.locator(`label:has-text("${data.type}"), input[value*="${data.type}" i]`).first();
      await radio.click();
    }

    if (data.family) {
      await this.selectDropdown('Family', data.family);
    }

    if (data.supplier) {
      await this.selectDropdown('Supplier', data.supplier);
    }

    await waitForAngular(this.page);
  }

  /** Fill Step 2: Additional PPAP Details. */
  async fillStep2(data: Record<string, string>) {
    for (const [key, value] of Object.entries(data)) {
      const input = this.modal.locator(`input[name*="${key}" i], textarea[name*="${key}" i], select[name*="${key}" i]`).first();
      if (await safeIsVisible(input, 2_000)) {
        const tagName = await input.evaluate(el => el.tagName.toLowerCase());
        if (tagName === 'select') {
          await input.selectOption({ label: value });
        } else {
          await input.fill(value);
        }
      }
    }
    await waitForAngular(this.page);
  }

  /** Fill Step 3: PPAP Team. */
  async fillStep3(data: {
    programManager?: string;
    buyer?: string;
    owner?: string;
    coOwner?: string;
    qualityManager?: string;
    coordinators?: string;
  }) {
    if (data.programManager) await this.selectDropdown('Program Manager', data.programManager);
    if (data.buyer) await this.selectDropdown('Buyer', data.buyer);
    if (data.owner) await this.selectDropdown('Owner', data.owner);
    if (data.coOwner) await this.selectDropdown('Co-Owner', data.coOwner);
    if (data.qualityManager) await this.selectDropdown('Quality Manager', data.qualityManager);
    if (data.coordinators) await this.selectDropdown('Coordinator', data.coordinators);

    await waitForAngular(this.page);
  }

  /** Fill Step 4: Requirements (select checkboxes). */
  async fillStep4(requirementNames?: string[]) {
    if (requirementNames) {
      for (const name of requirementNames) {
        const checkbox = this.modal.locator(`label:has-text("${name}") input[type="checkbox"], tr:has-text("${name}") input[type="checkbox"]`).first();
        if (await safeIsVisible(checkbox, 2_000)) {
          await checkbox.check();
        }
      }
    }
    await waitForAngular(this.page);
  }

  /**
   * Navigate to the next wizard step by clicking the step indicator.
   *
   * PPAPQuest wizard uses clickable step dots/labels at the top — there are
   * NO explicit Next/Previous buttons. The step indicators are labeled:
   *   PPAP DETAILS | PPAP DETAILS | PPAP TEAM | REQUIREMENTS
   */
  async clickNext() {
    // Strategy 1: Look for an explicit Next/Continue button (scroll to bottom first)
    await this.scrollModalBody();
    const nextBtn = this.modal.locator(
      'button:has-text("Next"), a:has-text("Next"), button:has-text("Continue"), a:has-text("Continue")',
    ).first();
    if (await safeIsVisible(nextBtn, 2_000)) {
      await nextBtn.click();
      await waitForAngular(this.page);
      await waitForAngular(this.page);
      return;
    }

    // Strategy 2: Click the next step indicator via DOM evaluation
    await this.navigateToStepByOffset(1);
  }

  /** Navigate to the previous wizard step by clicking the step indicator. */
  async clickPrevious() {
    // Strategy 1: Look for an explicit Previous/Back button
    await this.scrollModalBody();
    const prevBtn = this.modal.locator(
      'button:has-text("Previous"), a:has-text("Previous"), button:has-text("Back"), a:has-text("Back")',
    ).first();
    if (await safeIsVisible(prevBtn, 2_000)) {
      await prevBtn.click();
      await waitForAngular(this.page);
      await waitForAngular(this.page);
      return;
    }

    // Strategy 2: Click the previous step indicator
    await this.navigateToStepByOffset(-1);
  }

  /** Click Save to submit the wizard. */
  async clickSave() {
    await this.scrollModalBody();
    const saveBtn = this.modal.locator(SEL.ppapSaveButton).first();
    await saveBtn.scrollIntoViewIfNeeded().catch(() => {});
    await saveBtn.click();
    await this.page.waitForLoadState('domcontentloaded');
    await waitForAngular(this.page);
  }

  /** Dismiss the wizard modal + handle "Discard changes?" confirmation. */
  async dismiss() {
    await this.closeButton.click();
    // Handle "Discard changes?" confirmation
    const discardBtn = this.page.locator('button:has-text("Discard"), button:has-text("Yes"), button:has-text("OK")').first();
    if (await safeIsVisible(discardBtn, 3_000)) {
      await discardBtn.click();
    }
    await this.modal.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
  }

  /** Extract visible validation error messages. */
  async getValidationErrors(): Promise<string[]> {
    const errors = this.modal.locator(SEL.ppapWizardErrors);
    const count = await errors.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await errors.nth(i).textContent();
      if (text?.trim()) texts.push(text.trim());
    }
    return texts;
  }

  /**
   * Navigate to a wizard step by clicking step indicators (offset from current).
   * offset=1 for next, offset=-1 for previous.
   */
  private async navigateToStepByOffset(offset: number) {
    const result = await this.page.evaluate((dir) => {
      const modal = document.querySelector('.modal.in, .modal.show, ngb-modal-window');
      if (!modal) return { clicked: false, debug: 'no modal found' };

      // Capture modal structure for debugging
      const modalTag = modal.tagName.toLowerCase();
      const modalClass = modal.className?.toString().slice(0, 100) || '';

      // Find all step indicator elements — try various common selectors
      const selectors = [
        '[class*="step"]:not([class*="stepper-content"]):not([class*="step-content"])',
        '.wizard-nav li',
        '.nav-item',
        '[class*="wizard-step"]',
        'ul.nav li',
        '.nav-tabs li',
        '[role="tablist"] [role="tab"]',
        '.mat-horizontal-stepper-header',
        'mat-step-header',
      ];

      let steps: Element[] = [];
      let matchedSelector = '';
      for (const sel of selectors) {
        const found = modal.querySelectorAll(sel);
        if (found.length >= 2 && found.length <= 8) {
          steps = Array.from(found);
          matchedSelector = `${sel} (${found.length} matches)`;
          break;
        }
      }

      if (steps.length < 2) {
        // Last resort: find elements containing step label text
        const allEls = modal.querySelectorAll('li, a, span, div');
        const stepEls: Element[] = [];
        const seen = new Set<Element>();
        for (const el of allEls) {
          const text = el.textContent?.trim() ?? '';
          if (/^(PPAP DETAILS|PPAP TEAM|REQUIREMENTS)$/i.test(text) && !seen.has(el)) {
            stepEls.push(el);
            seen.add(el);
          }
        }
        if (stepEls.length >= 2) {
          steps = stepEls;
          matchedSelector = `text-match (${stepEls.length} matches)`;
        }
      }

      if (steps.length < 2) {
        // Dump what we can see inside the modal for debugging
        const navEls = modal.querySelectorAll('nav, ul, [role="tablist"]');
        const navInfo = Array.from(navEls).map(el =>
          `<${el.tagName.toLowerCase()} class="${(el.className?.toString() || '').slice(0, 60)}">`
        ).join(', ');
        return { clicked: false, debug: `modal=${modalTag}.${modalClass.slice(0,50)}, steps=0, navEls=[${navInfo}]` };
      }

      // Find the currently active step
      let activeIdx = -1;
      for (let i = 0; i < steps.length; i++) {
        const cls = steps[i].className || '';
        if (cls.includes('active') || cls.includes('current') || cls.includes('selected')) {
          activeIdx = i;
          break;
        }
      }

      // If no active class found, assume first step
      if (activeIdx === -1) activeIdx = 0;

      const targetIdx = activeIdx + dir;
      if (targetIdx >= 0 && targetIdx < steps.length) {
        // Click the target step — try the <a> inside first, then the element itself
        const link = steps[targetIdx].querySelector('a');
        if (link) {
          link.click();
        } else {
          (steps[targetIdx] as HTMLElement).click();
        }
        const stepInfo = steps.map((s, idx) => `[${idx}]${s.tagName}.${(s.className?.toString()||'').slice(0,30)}${idx===activeIdx?'(ACTIVE)':''}`).join(', ');
        return { clicked: true, debug: `selector=${matchedSelector}, active=${activeIdx}, target=${targetIdx}, steps=[${stepInfo}]` };
      }
      const stepInfo = steps.map((s, idx) => `[${idx}]${s.tagName}.${(s.className?.toString()||'').slice(0,30)}${idx===activeIdx?'(ACTIVE)':''}`).join(', ');
      return { clicked: false, debug: `selector=${matchedSelector}, active=${activeIdx}, outOfBounds target=${activeIdx+dir}, steps=[${stepInfo}]` };
    }, offset);

    console.log(`[ppap-wizard] navigateToStepByOffset(${offset}): ${JSON.stringify(result)}`);

    if (result.clicked) {
      await waitForAngular(this.page);
      await waitForAngular(this.page);
      return;
    }

    // Strategy 3: Click step labels by known text
    const stepTexts = ['PPAP DETAILS', 'PPAP DETAILS', 'PPAP TEAM', 'REQUIREMENTS'];
    // Determine current step by checking which step text is active
    for (let i = 0; i < stepTexts.length; i++) {
      const step = this.modal.locator(`text="${stepTexts[i]}"`).nth(i);
      if (await safeIsVisible(step, 1_000)) {
        const parent = step.locator('..');
        const cls = await parent.getAttribute('class').catch(() => '') ?? '';
        if (cls.includes('active') || cls.includes('current')) {
          const targetIdx = i + offset;
          if (targetIdx >= 0 && targetIdx < stepTexts.length) {
            const targetStep = this.modal.locator(`text="${stepTexts[targetIdx]}"`).nth(
              // Handle duplicate "PPAP DETAILS" — nth(0) for step 1, nth(1) for step 2
              stepTexts.slice(0, targetIdx).filter(t => t === stepTexts[targetIdx]).length,
            );
            await targetStep.click();
            await waitForAngular(this.page);
            await waitForAngular(this.page);
            return;
          }
        }
      }
    }

    console.log('[ppap-wizard] Could not find step navigation — wizard may not support step indicators');
  }

  /** Scroll modal body to bottom to reveal any buttons below the fold. */
  private async scrollModalBody() {
    await this.modal.evaluate(el => {
      const scrollable = el.querySelector('.modal-body') || el.querySelector('.modal-content') || el;
      scrollable.scrollTo(0, scrollable.scrollHeight);
    }).catch(() => {});
    await waitForAngular(this.page);
  }

  /** Helper: select an option from a dropdown/combobox near a label. */
  private async selectDropdown(label: string, value: string) {
    // Strategy 1: ng-select / ngb-typeahead (modern UI)
    const ngSelect = this.modal.locator(`ng-select:near(:text("${label}")), [class*="ng-select"]:near(:text("${label}"))`).first();
    if (await safeIsVisible(ngSelect, 2_000)) {
      await ngSelect.click();
      const option = this.page.locator(SEL.ppapWizardDropdownOption).filter({ hasText: value }).first();
      if (await safeIsVisible(option, 3_000)) {
        await option.click();
        return;
      }
      // Type to filter
      const input = ngSelect.locator('input').first();
      if (await safeIsVisible(input, 1_000)) {
        await input.fill(value);
        await waitForAngular(this.page);
        const filteredOption = this.page.locator(SEL.ppapWizardDropdownOption).first();
        if (await safeIsVisible(filteredOption, 2_000)) {
          await filteredOption.click();
          return;
        }
      }
    }

    // Strategy 2: standard <select>
    const select = this.modal.locator(`select:near(:text("${label}"))`).first();
    if (await safeIsVisible(select, 2_000)) {
      await select.selectOption({ label: value });
      return;
    }

    // Strategy 3: labeled input with datalist
    const input = this.modal.locator(`label:has-text("${label}") + select, label:has-text("${label}") ~ select`).first();
    if (await safeIsVisible(input, 2_000)) {
      await input.selectOption({ label: value });
    }
  }
}
