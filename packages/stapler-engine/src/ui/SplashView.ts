import type { SplashConfig } from '../types/contracts';
import type { I18nStore } from '../dialogue/I18nStore';
import { SplashSequencer } from './SplashSequencer';

export interface SplashViewOptions {
  parent: HTMLElement;
  i18n: I18nStore;
  config: SplashConfig;
  onUnlockRequested?: () => void;
  onCompleted?: () => void;
}

/**
 * Full-screen declarative boot splash overlay supporting sequential engine/studio
 * slides, background preload gating, click/key audio unlock, and smooth slide-up/fade exit.
 */
export class SplashView {
  readonly element: HTMLDivElement;

  private readonly i18n: I18nStore;
  private readonly config: SplashConfig;
  private readonly sequencer: SplashSequencer;
  private readonly onUnlockRequested?: () => void;
  private readonly onCompleted?: () => void;

  private readonly cardEl: HTMLDivElement;
  private readonly logoEl: HTMLImageElement;
  private readonly textWrapEl: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly promptEl: HTMLDivElement;
  private readonly loaderSpinnerEl: HTMLSpanElement;
  private readonly promptTextEl: HTMLSpanElement;

  private lastRenderedSlide = -1;
  private lastPromptKey = '';

  constructor(options: SplashViewOptions) {
    this.i18n = options.i18n;
    this.config = options.config;
    this.sequencer = new SplashSequencer(options.config);
    this.onUnlockRequested = options.onUnlockRequested;
    this.onCompleted = options.onCompleted;

    const exitKind = options.config.exitTransition ?? 'slide_up';
    const exitMs = Math.max(50, options.config.exitDurationMs ?? 520);

    this.element = document.createElement('div');
    const isInteractive = (options.config.requireClickToContinue ?? true) || (options.config.skippable ?? true);
    this.element.className = `stapler-splash-overlay is-exit-${exitKind} ${isInteractive ? 'is-interactive' : ''}`.trim();
    this.element.dataset.testid = 'splash-screen';
    this.element.style.setProperty('--stapler-splash-exit-ms', `${exitMs}ms`);
    this.element.hidden = true;

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'stapler-splash-card';

    this.logoEl = document.createElement('img');
    this.logoEl.className = 'stapler-splash-logo';
    this.logoEl.alt = '';
    this.logoEl.draggable = false;
    this.logoEl.hidden = true;

    this.textWrapEl = document.createElement('div');
    this.textWrapEl.className = 'stapler-splash-text';

    this.titleEl = document.createElement('h1');
    this.titleEl.className = 'stapler-splash-title';
    this.titleEl.hidden = true;

    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'stapler-splash-subtitle';
    this.subtitleEl.hidden = true;

    this.textWrapEl.append(this.titleEl, this.subtitleEl);
    this.cardEl.append(this.logoEl, this.textWrapEl);

    this.promptEl = document.createElement('div');
    this.promptEl.className = 'stapler-splash-prompt';
    this.promptEl.dataset.testid = 'splash-prompt';

    this.loaderSpinnerEl = document.createElement('span');
    this.loaderSpinnerEl.className = 'stapler-splash-spinner';
    this.loaderSpinnerEl.hidden = true;

    this.promptTextEl = document.createElement('span');
    this.promptEl.append(this.loaderSpinnerEl, this.promptTextEl);

    this.element.append(this.cardEl, this.promptEl);
    options.parent.appendChild(this.element);

    this.element.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.handleUserInput();
    });
  }

  open(): void {
    this.sequencer.start();
    this.lastRenderedSlide = -1;
    this.lastPromptKey = '';
    this.element.classList.remove('is-exiting');
    this.element.hidden = false;
    this.renderSlide();
    this.renderPrompt();
  }

  setReady(ready: boolean): void {
    this.sequencer.setReady(ready);
    if (!this.element.hidden) {
      this.renderPrompt();
    }
  }

  isActive(): boolean {
    const phase = this.sequencer.getPhase();
    return phase === 'showing' || phase === 'exiting';
  }

  isShowing(): boolean {
    return this.sequencer.getPhase() === 'showing';
  }

  update(dt: number): void {
    if (this.element.hidden) return;
    const prevPhase = this.sequencer.getPhase();
    const changed = this.sequencer.update(dt);
    if (!changed) return;

    const nextPhase = this.sequencer.getPhase();
    if (nextPhase === 'showing') {
      this.renderSlide();
      this.renderPrompt();
    } else if (prevPhase === 'showing' && nextPhase === 'exiting') {
      this.element.classList.add('is-exiting');
    } else if (nextPhase === 'done') {
      this.element.hidden = true;
      this.element.classList.remove('is-exiting');
      this.onCompleted?.();
    }
  }

  handleKeyDown(): boolean {
    if (!this.isShowing()) return false;
    this.handleUserInput();
    return true;
  }

  private handleUserInput(): void {
    const result = this.sequencer.handleUserInput();
    if (result.action === 'advance_slide') {
      this.renderSlide();
      this.renderPrompt();
    } else if (result.action === 'start_exit') {
      this.onUnlockRequested?.();
      this.element.classList.add('is-exiting');
    }
  }

  private renderSlide(): void {
    const idx = this.sequencer.getSlideIndex();
    if (idx === this.lastRenderedSlide) return;
    this.lastRenderedSlide = idx;

    const slide = this.sequencer.getCurrentSlide();
    const layout = slide.layout ?? 'vertical';
    this.element.style.background = slide.backgroundColor ?? '#000000';
    this.element.style.color = slide.textColor ?? '#ffffff';
    this.element.style.setProperty('--stapler-splash-accent', slide.accentColor ?? '#ff8430');
    this.cardEl.className = `stapler-splash-card is-layout-${layout}`;

    if (slide.logoUrl) {
      this.logoEl.src = slide.logoUrl;
      this.logoEl.style.height =
        slide.logoHeight ??
        (layout === 'horizontal' ? 'clamp(124px, 22vh, 200px)' : 'clamp(96px, 18vh, 168px)');
      this.logoEl.hidden = false;
    } else {
      this.logoEl.hidden = true;
    }

    const title = slide.titleKey
      ? this.i18n.getUi(slide.titleKey, slide.title ?? '')
      : (slide.title ?? '');
    if (title) {
      this.titleEl.textContent = title;
      this.titleEl.hidden = false;
    } else {
      this.titleEl.hidden = true;
    }

    const subtitle = slide.subtitleKey
      ? this.i18n.getUi(slide.subtitleKey, slide.subtitle ?? '')
      : (slide.subtitle ?? '');
    if (subtitle) {
      this.subtitleEl.textContent = subtitle;
      this.subtitleEl.hidden = false;
    } else {
      this.subtitleEl.hidden = true;
    }

    this.textWrapEl.hidden = this.titleEl.hidden && this.subtitleEl.hidden;

    // Re-trigger subtle entrance animation when switching slides
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add('is-entering');
  }

  private renderPrompt(): void {
    const ready = this.sequencer.isReady();
    const isFinal = this.sequencer.isOnFinalSlide();
    const requiresClick = this.config.requireClickToContinue ?? true;

    let text = '';
    let stateClass = '';
    let showSpinner = false;

    if (!requiresClick) {
      const loadingFallback = this.config.promptText ?? 'Loading...';
      text = this.config.promptKey ? this.i18n.getUi(this.config.promptKey, loadingFallback) : loadingFallback;
      stateClass = 'is-loading';
      showSpinner = true;
    } else if (!ready) {
      text = this.i18n.getUi('loading_prefix', 'Loading...');
      stateClass = 'is-loading';
      showSpinner = true;
    } else if (isFinal) {
      const fallback = this.config.promptText ?? 'Click or press any key to continue';
      text = this.config.promptKey ? this.i18n.getUi(this.config.promptKey, fallback) : fallback;
      stateClass = 'is-ready';
    }

    const key = `${text}|${stateClass}|${showSpinner}`;
    if (key === this.lastPromptKey) return;
    this.lastPromptKey = key;

    this.loaderSpinnerEl.hidden = !showSpinner;
    this.promptTextEl.textContent = text;
    this.promptEl.className = `stapler-splash-prompt ${stateClass}`.trim();
    this.promptEl.hidden = text.length === 0;
  }
}
