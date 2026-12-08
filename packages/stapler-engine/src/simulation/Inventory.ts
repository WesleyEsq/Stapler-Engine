import type {
  InventoryConfig,
  InventorySlot,
  ItemDefinition,
} from '../types/contracts';

export interface InventoryAddResult {
  added: number;
  overflow: number;
}

export interface InventoryOptions {
  config?: InventoryConfig;
  items?: Record<string, ItemDefinition>;
}

const DEFAULT_TOTAL_SLOTS = 32;
const DEFAULT_HOTBAR_SLOTS = 8;
const DEFAULT_MAX_STACK = 99;

/**
 * Pure Node-testable fixed-slot inventory (e.g. 32 slots = 4 rows × 8 columns)
 * where row 0 (`0..hotbarSlots - 1`) doubles as the active hotbar.
 */
export class Inventory {
  readonly totalSlots: number;
  readonly hotbarSlots: number;
  readonly defaultMaxStack: number;

  private items: Record<string, ItemDefinition>;
  private slots: Array<InventorySlot | null>;
  private activeSlotIndex = 0;
  private heldItem: InventorySlot | null = null;
  private revision = 0;

  constructor(options: InventoryOptions = {}) {
    const total = Math.max(1, Math.floor(options.config?.slots ?? DEFAULT_TOTAL_SLOTS));
    const hotbar = Math.max(
      1,
      Math.min(total, Math.floor(options.config?.hotbarSlots ?? DEFAULT_HOTBAR_SLOTS)),
    );
    this.totalSlots = total;
    this.hotbarSlots = hotbar;
    this.defaultMaxStack = Math.max(
      1,
      Math.floor(options.config?.defaultMaxStack ?? DEFAULT_MAX_STACK),
    );
    this.items = { ...(options.items ?? {}) };
    this.slots = new Array<InventorySlot | null>(this.totalSlots).fill(null);
  }

  setItemsCatalog(items: Record<string, ItemDefinition>): void {
    this.items = { ...items };
    this.revision += 1;
  }

  getItemsCatalog(): Record<string, ItemDefinition> {
    return this.items;
  }

  getItemDef(itemId: string): ItemDefinition | undefined {
    return this.items[itemId];
  }

  getMaxStack(itemId: string): number {
    const def = this.items[itemId];
    if (def?.maxStack !== undefined) {
      return Math.max(1, Math.floor(def.maxStack));
    }
    if (def?.category === 'tool' || def?.category === 'weapon') {
      return 1;
    }
    return this.defaultMaxStack;
  }

  getRevision(): number {
    return this.revision;
  }

  clear(): void {
    this.slots.fill(null);
    this.heldItem = null;
    this.activeSlotIndex = 0;
    this.revision += 1;
  }

  getActiveSlotIndex(): number {
    return this.activeSlotIndex;
  }

  setActiveSlotIndex(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.hotbarSlots) {
      return false;
    }
    if (this.activeSlotIndex !== index) {
      this.activeSlotIndex = index;
      this.revision += 1;
    }
    return true;
  }

  cycleHotbarSlot(delta: number): number {
    const step = delta >= 0 ? 1 : -1;
    const next = (this.activeSlotIndex + step + this.hotbarSlots) % this.hotbarSlots;
    this.setActiveSlotIndex(next);
    return next;
  }

  getSlot(index: number): InventorySlot | null {
    if (!Number.isInteger(index) || index < 0 || index >= this.totalSlots) {
      return null;
    }
    const slot = this.slots[index];
    return slot ? { ...slot } : null;
  }

  getSlots(): Array<InventorySlot | null> {
    return this.slots.map((s) => (s ? { ...s } : null));
  }

  getActiveSlot(): InventorySlot | null {
    return this.getSlot(this.activeSlotIndex);
  }

  getActiveItemDef(): ItemDefinition | undefined {
    const slot = this.slots[this.activeSlotIndex];
    return slot ? this.items[slot.itemId] : undefined;
  }

  getHeldItem(): InventorySlot | null {
    return this.heldItem ? { ...this.heldItem } : null;
  }

  getTotalCount(itemId: string): number {
    let total = 0;
    for (const slot of this.slots) {
      if (slot && slot.itemId === itemId) {
        total += slot.quantity;
      }
    }
    return total;
  }

  toCountMap(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const slot of this.slots) {
      if (!slot || slot.quantity <= 0) continue;
      out[slot.itemId] = (out[slot.itemId] ?? 0) + slot.quantity;
    }
    return out;
  }

  canAddItem(itemId: string, quantity: number): boolean {
    const qty = Math.floor(quantity);
    if (qty <= 0) return true;
    const maxStack = this.getMaxStack(itemId);
    let capacity = 0;
    for (const slot of this.slots) {
      if (!slot) {
        capacity += maxStack;
      } else if (slot.itemId === itemId && slot.quantity < maxStack) {
        capacity += maxStack - slot.quantity;
      }
      if (capacity >= qty) return true;
    }
    return false;
  }

  addItem(itemId: string, quantity: number): InventoryAddResult {
    let remaining = Math.floor(quantity);
    if (remaining <= 0) return { added: 0, overflow: 0 };

    const maxStack = this.getMaxStack(itemId);
    let added = 0;

    // 1. Top up existing partial stacks first
    for (let i = 0; i < this.totalSlots && remaining > 0; i += 1) {
      const slot = this.slots[i];
      if (slot && slot.itemId === itemId && slot.quantity < maxStack) {
        const space = maxStack - slot.quantity;
        const delta = Math.min(space, remaining);
        slot.quantity += delta;
        remaining -= delta;
        added += delta;
      }
    }

    // 2. Fill empty slots in order
    for (let i = 0; i < this.totalSlots && remaining > 0; i += 1) {
      if (!this.slots[i]) {
        const delta = Math.min(maxStack, remaining);
        this.slots[i] = { itemId, quantity: delta };
        remaining -= delta;
        added += delta;
      }
    }

    if (added > 0) {
      this.revision += 1;
    }
    return { added, overflow: remaining };
  }

  setSlot(index: number, slot: InventorySlot | null): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.totalSlots) {
      return false;
    }
    if (!slot || slot.quantity <= 0) {
      this.slots[index] = null;
    } else {
      const maxStack = this.getMaxStack(slot.itemId);
      this.slots[index] = {
        itemId: slot.itemId,
        quantity: Math.min(maxStack, Math.floor(slot.quantity)),
      };
    }
    this.revision += 1;
    return true;
  }

  consumeFromSlot(index: number, quantity = 1): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.totalSlots) {
      return false;
    }
    const qty = Math.floor(quantity);
    if (qty <= 0) return false;
    const slot = this.slots[index];
    if (!slot || slot.quantity < qty) return false;

    const next = slot.quantity - qty;
    if (next > 0) {
      slot.quantity = next;
    } else {
      this.slots[index] = null;
    }
    this.revision += 1;
    return true;
  }

  /**
   * Removes up to `quantity` of `itemId`, scanning from backpack tail down to
   * hotbar so hotbar stacks remain intact as long as possible.
   */
  removeItem(itemId: string, quantity: number): number {
    let remaining = Math.floor(quantity);
    if (remaining <= 0) return 0;
    let removed = 0;

    for (let i = this.totalSlots - 1; i >= 0 && remaining > 0; i -= 1) {
      const slot = this.slots[i];
      if (!slot || slot.itemId !== itemId) continue;
      const take = Math.min(slot.quantity, remaining);
      slot.quantity -= take;
      remaining -= take;
      removed += take;
      if (slot.quantity <= 0) {
        this.slots[i] = null;
      }
    }

    if (removed > 0) {
      this.revision += 1;
    }
    return removed;
  }

  findFirstSlotWithItem(itemId: string): number {
    for (let i = 0; i < this.totalSlots; i += 1) {
      if (this.slots[i]?.itemId === itemId) return i;
    }
    return -1;
  }

  /**
   * Standard RPG/farming slot interaction:
   * - Left click: pick up stack, place stack, merge matching stack up to maxStack, or swap.
   * - Right click: pick up half (rounded up) when empty-handed, or place 1 when holding.
   */
  clickSlot(index: number, button: 'left' | 'right' = 'left'): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.totalSlots) {
      return false;
    }
    const slot = this.slots[index];
    const held = this.heldItem;

    if (button === 'left') {
      if (!held) {
        if (!slot) return false;
        this.heldItem = slot;
        this.slots[index] = null;
        this.revision += 1;
        return true;
      }

      if (!slot) {
        this.slots[index] = held;
        this.heldItem = null;
        this.revision += 1;
        return true;
      }

      const maxStack = this.getMaxStack(held.itemId);
      if (slot.itemId === held.itemId && maxStack > 1 && slot.quantity < maxStack) {
        const space = maxStack - slot.quantity;
        const move = Math.min(space, held.quantity);
        slot.quantity += move;
        held.quantity -= move;
        if (held.quantity <= 0) {
          this.heldItem = null;
        }
        this.revision += 1;
        return true;
      }

      this.slots[index] = held;
      this.heldItem = slot;
      this.revision += 1;
      return true;
    }

    // Right click
    if (!held) {
      if (!slot) return false;
      if (slot.quantity <= 1) {
        this.heldItem = slot;
        this.slots[index] = null;
      } else {
        const take = Math.ceil(slot.quantity / 2);
        slot.quantity -= take;
        this.heldItem = { itemId: slot.itemId, quantity: take };
      }
      this.revision += 1;
      return true;
    }

    if (!slot) {
      this.slots[index] = { itemId: held.itemId, quantity: 1 };
      held.quantity -= 1;
      if (held.quantity <= 0) {
        this.heldItem = null;
      }
      this.revision += 1;
      return true;
    }

    const maxStack = this.getMaxStack(held.itemId);
    if (slot.itemId === held.itemId) {
      if (slot.quantity >= maxStack) return false;
      slot.quantity += 1;
      held.quantity -= 1;
      if (held.quantity <= 0) {
        this.heldItem = null;
      }
      this.revision += 1;
      return true;
    }

    this.slots[index] = held;
    this.heldItem = slot;
    this.revision += 1;
    return true;
  }

  moveOrSwapSlot(fromIndex: number, toIndex: number): boolean {
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.totalSlots ||
      toIndex >= this.totalSlots ||
      fromIndex === toIndex
    ) {
      return false;
    }
    const fromSlot = this.slots[fromIndex];
    const toSlot = this.slots[toIndex];
    if (!fromSlot && !toSlot) return false;

    if (fromSlot && toSlot && fromSlot.itemId === toSlot.itemId) {
      const maxStack = this.getMaxStack(toSlot.itemId);
      if (toSlot.quantity < maxStack) {
        const move = Math.min(maxStack - toSlot.quantity, fromSlot.quantity);
        toSlot.quantity += move;
        fromSlot.quantity -= move;
        if (fromSlot.quantity <= 0) {
          this.slots[fromIndex] = null;
        }
        this.revision += 1;
        return true;
      }
    }

    this.slots[fromIndex] = toSlot ?? null;
    this.slots[toIndex] = fromSlot ?? null;
    this.revision += 1;
    return true;
  }

  returnHeldItem(): boolean {
    if (!this.heldItem) return true;
    const held = this.heldItem;
    const res = this.addItem(held.itemId, held.quantity);
    if (res.overflow > 0) {
      this.heldItem = { itemId: held.itemId, quantity: res.overflow };
      this.revision += 1;
      return false;
    }
    this.heldItem = null;
    this.revision += 1;
    return true;
  }

  toSnapshotSlots(): Array<InventorySlot | null> {
    return this.getSlots();
  }

  loadSnapshot(
    savedSlots?: readonly (InventorySlot | null)[],
    activeSlotIndex?: number,
    legacyMap?: Record<string, number>,
  ): void {
    this.clear();

    if (Array.isArray(savedSlots) && savedSlots.length > 0) {
      const limit = Math.min(this.totalSlots, savedSlots.length);
      for (let i = 0; i < limit; i += 1) {
        const entry = savedSlots[i];
        if (entry && typeof entry.itemId === 'string' && entry.quantity > 0) {
          const maxStack = this.getMaxStack(entry.itemId);
          this.slots[i] = {
            itemId: entry.itemId,
            quantity: Math.min(maxStack, Math.floor(entry.quantity)),
          };
        }
      }
    } else if (legacyMap) {
      for (const [itemId, qty] of Object.entries(legacyMap)) {
        if (qty > 0) {
          this.addItem(itemId, Math.floor(qty));
        }
      }
    }

    if (
      typeof activeSlotIndex === 'number' &&
      Number.isInteger(activeSlotIndex) &&
      activeSlotIndex >= 0 &&
      activeSlotIndex < this.hotbarSlots
    ) {
      this.activeSlotIndex = activeSlotIndex;
    } else {
      this.activeSlotIndex = 0;
    }
    this.revision += 1;
  }
}
