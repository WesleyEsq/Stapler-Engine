import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './EventBus';
import { GameState } from './GameState';

describe('GameState', () => {
  it('tracks flag existence, overwrites values, and emits flag:changed events', () => {
    const bus = new EventBus();
    const onFlag = vi.fn();
    bus.on('flag:changed', onFlag);

    const state = new GameState(bus);
    expect(state.hasFlag('opened_door')).toBe(false);
    expect(state.getFlag('opened_door')).toBeUndefined();

    state.setFlag('opened_door', true);
    state.setFlag('visit_count', 3);
    state.setFlag('day_phase', 'evening');

    expect(state.hasFlag('opened_door')).toBe(true);
    expect(state.getFlag('opened_door')).toBe(true);
    expect(state.getFlag('visit_count')).toBe(3);
    expect(state.getFlag('day_phase')).toBe('evening');
    expect(onFlag).toHaveBeenCalledTimes(3);
  });

  it('clears stale flags on loadFlags(), ignores non-positive playtime deltas, and isolates snapshots', () => {
    const state = new GameState();
    state.environmentId = 'room_a';
    state.environmentTitleKey = 'env_room_a';
    state.setPlayerState(2.5, 4.0, 'back');
    state.setFlag('stale_flag', true);
    state.addPlaytime(15);
    state.addPlaytime(0);
    state.addPlaytime(-10);

    expect(state.playtimeSeconds).toBe(15);

    // Mutating returned snapshot must not corrupt live GameState
    const snap = state.toSaveSlotData(1, '2026-11-30T12:00:00.000Z');
    snap.flags.stale_flag = false;
    snap.flags.injected = 'bad';
    expect(state.getFlag('stale_flag')).toBe(true);
    expect(state.hasFlag('injected')).toBe(false);

    // Loading a save with a different flag set must wipe old stale flags
    state.loadFlags({ fresh_flag: 42 });
    expect(state.hasFlag('stale_flag')).toBe(false);
    expect(state.getFlag('fresh_flag')).toBe(42);
  });

  it('resets coordinates, environment metadata, playtime, and flags back to initial defaults', () => {
    const state = new GameState();
    state.environmentId = 'room_b';
    state.environmentTitleKey = 'env_room_b';
    state.setPlayerState(7, 8, 'right');
    state.addPlaytime(90);
    state.setFlag('completed', true);

    state.reset();

    expect(state.environmentId).toBe('');
    expect(state.environmentTitleKey).toBe('');
    expect(state.playerX).toBe(0);
    expect(state.playerZ).toBe(0);
    expect(state.playerFacing).toBe('front');
    expect(state.playtimeSeconds).toBe(0);
    expect(state.getAllFlags()).toEqual({});
  });
});
