import { describe, expect, it } from 'vitest';
import { Inventory } from './Inventory';
import type { ItemDefinition } from '../types/contracts';

const TEST_ITEMS: Record<string, ItemDefinition> = {
  tool_hoe: {
    id: 'tool_hoe',
    nameKey: 'item_hoe',
    category: 'tool',
    toolKind: 'hoe',
    locked: true,
  },
  onion_seed: {
    id: 'onion_seed',
    nameKey: 'seed_onion',
    category: 'seed',
    cropId: 'onion',
    maxStack: 99,
  },
  tomato_seed: {
    id: 'tomato_seed',
    nameKey: 'seed_tomato',
    category: 'seed',
    cropId: 'tomato',
    maxStack: 10,
  },
};

describe('Inventory', () => {
  it('defaults to 32 slots (8 hotbar) and handles stacking, overflow, and removal', () => {
    const bag = new Inventory({ items: TEST_ITEMS });
    expect(bag.totalSlots).toBe(32);
    expect(bag.hotbarSlots).toBe(8);

    // Tools default to maxStack=1 even if maxStack is omitted
    expect(bag.getMaxStack('tool_hoe')).toBe(1);
    expect(bag.getMaxStack('onion_seed')).toBe(99);
    expect(bag.getMaxStack('tomato_seed')).toBe(10);

    expect(bag.addItem('tool_hoe', 1)).toEqual({ added: 1, overflow: 0 });
    expect(bag.addItem('tomato_seed', 14)).toEqual({ added: 14, overflow: 0 });

    // Slot 0 = tool_hoe, Slot 1 = tomato_seed x10, Slot 2 = tomato_seed x4
    expect(bag.getSlot(0)).toEqual({ itemId: 'tool_hoe', quantity: 1 });
    expect(bag.getSlot(1)).toEqual({ itemId: 'tomato_seed', quantity: 10 });
    expect(bag.getSlot(2)).toEqual({ itemId: 'tomato_seed', quantity: 4 });
    expect(bag.getTotalCount('tomato_seed')).toBe(14);

    // Adding 8 more tops up slot 2 (6) and puts 2 into slot 3
    expect(bag.addItem('tomato_seed', 8)).toEqual({ added: 8, overflow: 0 });
    expect(bag.getSlot(2)).toEqual({ itemId: 'tomato_seed', quantity: 10 });
    expect(bag.getSlot(3)).toEqual({ itemId: 'tomato_seed', quantity: 2 });

    // removeItem scans from backpack tail down to preserve earlier stacks
    expect(bag.removeItem('tomato_seed', 5)).toBe(5);
    expect(bag.getSlot(3)).toBeNull();
    expect(bag.getSlot(2)).toEqual({ itemId: 'tomato_seed', quantity: 7 });
    expect(bag.getSlot(1)).toEqual({ itemId: 'tomato_seed', quantity: 10 });
  });

  it('rejects overflow cleanly when all slots are occupied', () => {
    const bag = new Inventory({
      config: { slots: 4, hotbarSlots: 2, defaultMaxStack: 5 },
      items: TEST_ITEMS,
    });

    // Item without explicit maxStack uses defaultMaxStack=5 => 4 * 5 = 20 max
    expect(bag.canAddItem('plain_item', 20)).toBe(true);
    expect(bag.canAddItem('plain_item', 21)).toBe(false);

    // Fill with 18 plain_item (slots 0..2 have 5, slot 3 has 3)
    expect(bag.addItem('plain_item', 18)).toEqual({ added: 18, overflow: 0 });
    expect(bag.canAddItem('tomato_seed', 1)).toBe(false);
    expect(bag.canAddItem('plain_item', 2)).toBe(true);
    expect(bag.addItem('plain_item', 5)).toEqual({ added: 2, overflow: 3 });
  });

  it('supports left-click pick/place/merge/swap, right-click split/place-one, and returnHeldItem', () => {
    const bag = new Inventory({ items: TEST_ITEMS });
    bag.setSlot(0, { itemId: 'tool_hoe', quantity: 1 });
    bag.setSlot(1, { itemId: 'onion_seed', quantity: 11 });
    bag.setSlot(8, { itemId: 'tomato_seed', quantity: 4 });

    // Right-click picks up half rounded up (6 of 11)
    expect(bag.clickSlot(1, 'right')).toBe(true);
    expect(bag.getSlot(1)).toEqual({ itemId: 'onion_seed', quantity: 5 });
    expect(bag.getHeldItem()).toEqual({ itemId: 'onion_seed', quantity: 6 });

    // Right-click on empty slot 2 places 1
    expect(bag.clickSlot(2, 'right')).toBe(true);
    expect(bag.getSlot(2)).toEqual({ itemId: 'onion_seed', quantity: 1 });
    expect(bag.getHeldItem()).toEqual({ itemId: 'onion_seed', quantity: 5 });

    // Left-click on slot 1 merges 5 back into 5 => 10
    expect(bag.clickSlot(1, 'left')).toBe(true);
    expect(bag.getSlot(1)).toEqual({ itemId: 'onion_seed', quantity: 10 });
    expect(bag.getHeldItem()).toBeNull();

    // Left-click slot 0 (tool_hoe), then swap with slot 8 (tomato_seed)
    expect(bag.clickSlot(0, 'left')).toBe(true);
    expect(bag.clickSlot(8, 'left')).toBe(true);
    expect(bag.getSlot(8)).toEqual({ itemId: 'tool_hoe', quantity: 1 });
    expect(bag.getHeldItem()).toEqual({ itemId: 'tomato_seed', quantity: 4 });

    // returnHeldItem puts held item safely back in bag
    expect(bag.returnHeldItem()).toBe(true);
    expect(bag.getHeldItem()).toBeNull();
    expect(bag.getSlot(0)).toEqual({ itemId: 'tomato_seed', quantity: 4 });
  });

  it('cycles hotbar slots and migrates legacy count maps on loadSnapshot', () => {
    const bag = new Inventory({
      config: { slots: 32, hotbarSlots: 8, defaultMaxStack: 99 },
      items: TEST_ITEMS,
    });

    bag.loadSnapshot(undefined, 3, { tool_hoe: 1, onion_seed: 12 });
    expect(bag.getActiveSlotIndex()).toBe(3);
    expect(bag.getSlot(0)).toEqual({ itemId: 'tool_hoe', quantity: 1 });
    expect(bag.getSlot(1)).toEqual({ itemId: 'onion_seed', quantity: 12 });

    bag.setActiveSlotIndex(7);
    expect(bag.cycleHotbarSlot(1)).toBe(0);
    expect(bag.cycleHotbarSlot(-1)).toBe(7);
  });
});
