import { describe, expect, it } from 'vitest';
import { HudIdleTracker } from './HudIdleTracker';

describe('HudIdleTracker', () => {
  it('becomes idle-visible only after elapsed idle time reaches delaySeconds', () => {
    const tracker = new HudIdleTracker(1.5);
    expect(tracker.isIdleVisible()).toBe(false);
    expect(tracker.getIdleSeconds()).toBe(0);

    expect(tracker.update(0.75)).toBe(false);
    expect(tracker.isIdleVisible()).toBe(false);

    expect(tracker.update(0.74)).toBe(false);
    expect(tracker.isIdleVisible()).toBe(false);

    expect(tracker.update(0.02)).toBe(true);
    expect(tracker.isIdleVisible()).toBe(true);

    // Subsequent ticks while already visible do not re-trigger a transition
    expect(tracker.update(1.0)).toBe(false);
    expect(tracker.isIdleVisible()).toBe(true);
  });

  it('resets immediately when player activity is reported and ignores invalid dt', () => {
    const tracker = new HudIdleTracker(1.2);
    expect(tracker.update(-1)).toBe(false);
    expect(tracker.update(Number.NaN)).toBe(false);
    expect(tracker.getIdleSeconds()).toBe(0);

    expect(tracker.update(1.25)).toBe(true);
    expect(tracker.isIdleVisible()).toBe(true);

    expect(tracker.notifyActivity()).toBe(true);
    expect(tracker.isIdleVisible()).toBe(false);
    expect(tracker.getIdleSeconds()).toBe(0);

    // Repeating notifyActivity when already active is a no-op
    expect(tracker.notifyActivity()).toBe(false);
  });

  it('falls back to 1.5s when configured with a non-positive delay', () => {
    const tracker = new HudIdleTracker(0);
    expect(tracker.delaySeconds).toBe(1.5);
  });
});
