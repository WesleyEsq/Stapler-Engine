import { describe, expect, it } from 'vitest';
import { SplashSequencer } from './SplashSequencer';

describe('SplashSequencer', () => {
  it('gates final slide dismissal behind readiness and advances through slide_up exit timing', () => {
    const seq = new SplashSequencer({
      slides: [
        {
          logoUrl: '/assets/ui/stapler.svg',
          title: 'Stapler Engine',
          backgroundColor: '#000000',
          textColor: '#ffffff',
        },
      ],
      requireClickToContinue: true,
      exitTransition: 'slide_up',
      exitDurationMs: 500,
    });

    expect(seq.getPhase()).toBe('idle');
    seq.start();
    expect(seq.getPhase()).toBe('showing');
    expect(seq.isOnFinalSlide()).toBe(true);
    expect(seq.canContinue()).toBe(false);

    // Input before assets finish loading does not dismiss splash
    expect(seq.handleUserInput()).toEqual({ action: 'none' });
    expect(seq.getPhase()).toBe('showing');

    // Once ready, input triggers exit and completes after exitDurationMs
    seq.setReady(true);
    expect(seq.canContinue()).toBe(true);
    expect(seq.handleUserInput()).toEqual({ action: 'start_exit' });
    expect(seq.getPhase()).toBe('exiting');

    // Duplicate input during exit is ignored
    expect(seq.handleUserInput()).toEqual({ action: 'none' });

    expect(seq.update(0.25)).toBe(false);
    expect(seq.getPhase()).toBe('exiting');
    expect(seq.update(0.25)).toBe(true);
    expect(seq.getPhase()).toBe('done');
  });

  it('supports multi-slide auto-advance, skipping intermediate slides, and auto-exit when requireClickToContinue is false', () => {
    const skippable = new SplashSequencer({
      slides: [
        { title: 'Engine', durationSec: 1.5 },
        { title: 'Studio', durationSec: 1.0 },
      ],
      requireClickToContinue: false,
      skippable: true,
      exitDurationMs: 200,
    });

    skippable.start();
    expect(skippable.getSlideIndex()).toBe(0);
    expect(skippable.isOnFinalSlide()).toBe(false);

    // Skipping intermediate slide moves immediately to slide 1
    expect(skippable.handleUserInput()).toEqual({ action: 'advance_slide' });
    expect(skippable.getSlideIndex()).toBe(1);
    expect(skippable.isOnFinalSlide()).toBe(true);

    // Final slide waits until ready before auto-exiting
    expect(skippable.update(1.2)).toBe(false);
    expect(skippable.getPhase()).toBe('showing');

    skippable.setReady(true);
    expect(skippable.update(0.1)).toBe(true);
    expect(skippable.getPhase()).toBe('exiting');
    expect(skippable.update(0.25)).toBe(true);
    expect(skippable.getPhase()).toBe('done');

    // Non-skippable intermediate slide ignores input until timer elapses
    const nonSkippable = new SplashSequencer({
      slides: [{ title: 'Engine', durationSec: 1.0 }, { title: 'Studio', durationSec: 3.0 }],
      requireClickToContinue: false,
      skippable: false,
    });
    nonSkippable.start();
    expect(nonSkippable.handleUserInput()).toEqual({ action: 'none' });
    expect(nonSkippable.update(1.0)).toBe(true);
    expect(nonSkippable.getSlideIndex()).toBe(1);

    // Non-skippable timed final slide ignores early click and waits for full 3s minimum + ready
    nonSkippable.setReady(true);
    expect(nonSkippable.handleUserInput()).toEqual({ action: 'none' });
    expect(nonSkippable.update(2.0)).toBe(false);
    expect(nonSkippable.getPhase()).toBe('showing');
    expect(nonSkippable.update(1.0)).toBe(true);
    expect(nonSkippable.getPhase()).toBe('exiting');
  });
});
