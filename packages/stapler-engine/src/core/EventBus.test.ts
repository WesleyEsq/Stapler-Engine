import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './EventBus';

describe('EventBus', () => {
  it('delivers typed payloads and supports unsubscribe via returned disposer and off()', () => {
    const bus = new EventBus();
    const seenA: string[] = [];
    const seenB: string[] = [];

    const listenerA = (evt: { scriptId: string }) => seenA.push(evt.scriptId);
    const listenerB = (evt: { scriptId: string }) => seenB.push(evt.scriptId);

    const disposeA = bus.on('dialogue:started', listenerA);
    bus.on('dialogue:started', listenerB);

    bus.emit('dialogue:started', { scriptId: 'intro' });
    disposeA();
    bus.emit('dialogue:started', { scriptId: 'hallway' });
    bus.off('dialogue:started', listenerB);
    bus.emit('dialogue:started', { scriptId: 'ending' });

    expect(seenA).toEqual(['intro']);
    expect(seenB).toEqual(['intro', 'hallway']);
  });

  it('invokes once() listeners exactly once and allows cancelling before first emit', () => {
    const bus = new EventBus();
    const fired = vi.fn();
    const cancelled = vi.fn();

    bus.once('scene:loaded', fired);
    const cancel = bus.once('scene:loaded', cancelled);
    cancel();

    bus.emit('scene:loaded', { environmentId: 'room_a' });
    bus.emit('scene:loaded', { environmentId: 'room_b' });

    expect(fired).toHaveBeenCalledTimes(1);
    expect(fired).toHaveBeenCalledWith({ environmentId: 'room_a' });
    expect(cancelled).not.toHaveBeenCalled();
  });

  it('safely snapshots listeners during emit when a subscriber unsubscribes mid-dispatch and clears cleanly', () => {
    const bus = new EventBus();
    const order: string[] = [];

    const offFirst = bus.on('save:completed', () => {
      order.push('first');
      offFirst();
    });
    bus.on('save:completed', () => {
      order.push('second');
    });

    bus.emit('save:completed', { slotId: 1 });
    bus.emit('save:completed', { slotId: 2 });
    expect(order).toEqual(['first', 'second', 'second']);

    bus.clear();
    bus.emit('save:completed', { slotId: 3 });
    expect(order).toEqual(['first', 'second', 'second']);
  });
});
