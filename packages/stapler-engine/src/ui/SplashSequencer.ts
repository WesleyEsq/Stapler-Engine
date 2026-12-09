import type { SplashConfig, SplashSlideConfig } from '../types/contracts';

export type SplashPhase = 'idle' | 'showing' | 'exiting' | 'done';

export interface SplashInputResult {
  action: 'none' | 'advance_slide' | 'start_exit';
}

const DEFAULT_INTERMEDIATE_DURATION_SEC = 2.0;
const DEFAULT_AUTO_FINAL_DURATION_SEC = 1.8;
const DEFAULT_EXIT_DURATION_MS = 520;

/**
 * Pure Node-testable state machine governing multi-slide boot splash sequences,
 * background readiness gating, optional click-to-continue audio unlock, and exit timing.
 */
export class SplashSequencer {
  private readonly config: SplashConfig;
  private readonly requireClickToContinue: boolean;
  private readonly skippable: boolean;
  private readonly exitDurationMs: number;

  private phase: SplashPhase = 'idle';
  private slideIndex = 0;
  private elapsedInSlideSec = 0;
  private exitElapsedMs = 0;
  private ready = false;

  constructor(config: SplashConfig) {
    if (!config.slides || config.slides.length === 0) {
      throw new Error('SplashSequencer requires at least one splash slide.');
    }
    this.config = config;
    this.requireClickToContinue = config.requireClickToContinue ?? true;
    this.skippable = config.skippable ?? true;
    this.exitDurationMs = Math.max(50, config.exitDurationMs ?? DEFAULT_EXIT_DURATION_MS);
  }

  start(): void {
    this.phase = 'showing';
    this.slideIndex = 0;
    this.elapsedInSlideSec = 0;
    this.exitElapsedMs = 0;
  }

  setReady(ready: boolean): void {
    this.ready = ready;
  }

  isReady(): boolean {
    return this.ready;
  }

  getPhase(): SplashPhase {
    return this.phase;
  }

  getSlideIndex(): number {
    return this.slideIndex;
  }

  getSlideCount(): number {
    return this.config.slides.length;
  }

  getCurrentSlide(): SplashSlideConfig {
    return this.config.slides[this.slideIndex]!;
  }

  isOnFinalSlide(): boolean {
    return this.slideIndex >= this.config.slides.length - 1;
  }

  canContinue(): boolean {
    return this.phase === 'showing' && this.isOnFinalSlide() && this.ready;
  }

  /**
   * Advances slide timers and exit transition progress.
   * Returns `true` when the active slide index or phase changed.
   */
  update(dtSec: number): boolean {
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    if (this.phase === 'showing') {
      this.elapsedInSlideSec += dt;
      const slide = this.getCurrentSlide();

      if (!this.isOnFinalSlide()) {
        const dur = slide.durationSec ?? DEFAULT_INTERMEDIATE_DURATION_SEC;
        if (this.elapsedInSlideSec >= dur) {
          this.slideIndex += 1;
          this.elapsedInSlideSec = 0;
          return true;
        }
        return false;
      }

      if (!this.requireClickToContinue && this.ready) {
        const dur = slide.durationSec ?? DEFAULT_AUTO_FINAL_DURATION_SEC;
        if (this.elapsedInSlideSec >= dur) {
          this.phase = 'exiting';
          this.exitElapsedMs = 0;
          return true;
        }
      }
      return false;
    }

    if (this.phase === 'exiting') {
      this.exitElapsedMs += dt * 1000;
      if (this.exitElapsedMs >= this.exitDurationMs) {
        this.phase = 'done';
        return true;
      }
    }

    return false;
  }

  /**
   * Handles a pointer click or key press while the splash is visible.
   * Skips intermediate slides when `skippable`, or begins exit on the final slide once ready.
   */
  handleUserInput(): SplashInputResult {
    if (this.phase !== 'showing') {
      return { action: 'none' };
    }

    if (!this.isOnFinalSlide()) {
      if (!this.skippable) {
        return { action: 'none' };
      }
      this.slideIndex += 1;
      this.elapsedInSlideSec = 0;
      return { action: 'advance_slide' };
    }

    if (!this.ready) {
      return { action: 'none' };
    }

    if (!this.requireClickToContinue && !this.skippable) {
      return { action: 'none' };
    }

    this.phase = 'exiting';
    this.exitElapsedMs = 0;
    return { action: 'start_exit' };
  }
}
