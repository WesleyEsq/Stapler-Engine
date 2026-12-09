import type {
  ControlMode,
  CropDefinition,
  DaySettlementItem,
  DaySettlementReport,
  FarmToolKind,
  InventorySlot,
  ItemDefinition,
  MarketPriceEntry,
  SimulationConfig,
  SimulationSnapshot,
  Vec2,
} from '../types/contracts';
import { FarmGrid, type FarmPlotMutationReason, type ZoneRectResult } from './FarmGrid';
import { Inventory } from './Inventory';
import { MarketBoard } from './MarketBoard';

export const DIRECT_ACTION_TILE_REACH = 2.15;
export const POINT_AND_CLICK_TILE_REACH = 1.85;

/** Returns the maximum tile-interaction distance (world tiles) for a control mode. */
export function getTileActionReach(controlMode?: ControlMode): number {
  return controlMode === 'direct_action'
    ? DIRECT_ACTION_TILE_REACH
    : POINT_AND_CLICK_TILE_REACH;
}

/** Returns true when `(col, row)`'s center `(col + 0.5, row + 0.5)` is within `reach` of `playerPos`. */
export function isTileWithinReach(
  col: number,
  row: number,
  playerPos: Vec2,
  reach: number,
): boolean {
  return Math.hypot(col + 0.5 - playerPos.x, row + 0.5 - playerPos.z) <= reach;
}

/**
 * Determines whether the hover reticle should highlight `(col, row)`.
 * In `direct_action` mode, only targetable tiles within player reach can be selected.
 */
export function canHoverTargetTile(
  grid: FarmGrid,
  col: number,
  row: number,
  playerPos: Vec2 | null,
  controlMode?: ControlMode,
): boolean {
  const canTargetTile =
    grid.isFarmable(col, row) || grid.hasWeed(col, row) || grid.hasObstacle(col, row);
  if (!canTargetTile) return false;
  if (controlMode !== 'direct_action') return true;
  if (!playerPos) return false;
  return isTileWithinReach(col, row, playerPos, getTileActionReach(controlMode));
}

export type PlotActionReason =
  | FarmPlotMutationReason
  | 'low_stamina'
  | 'no_seeds'
  | 'inventory_full'
  | 'wrong_tool'
  | 'run_ended';

export interface PlotActionResult {
  ok: boolean;
  action?: Exclude<FarmToolKind, 'smart' | 'zone'> | 'clear_weed' | 'hit_obstacle' | 'break_obstacle';
  reason?: PlotActionReason;
  itemId?: string;
  quantity?: number;
  staminaSpent?: number;
  obstacleId?: string;
  hp?: number;
  maxHp?: number;
  requiredTool?: 'pickaxe' | 'hoe' | 'harvest';
}

export interface PurchaseResult {
  ok: boolean;
  reason?:
    | 'unknown_crop'
    | 'invalid_quantity'
    | 'insufficient_funds'
    | 'inventory_full'
    | 'run_ended';
  cost: number;
}

function buildItemsCatalog(config: SimulationConfig): Record<string, ItemDefinition> {
  const catalog: Record<string, ItemDefinition> = { ...(config.items ?? {}) };
  for (const crop of Object.values(config.crops)) {
    if (!catalog[crop.seedItemId]) {
      catalog[crop.seedItemId] = {
        id: crop.seedItemId,
        nameKey: crop.seedNameKey,
        category: 'seed',
        cropId: crop.id,
      };
    }
    if (!catalog[crop.produceItemId]) {
      catalog[crop.produceItemId] = {
        id: crop.produceItemId,
        nameKey: crop.nameKey,
        category: 'produce',
      };
    }
  }
  return catalog;
}

/**
 * Pure Node-testable farming economy, stamina, inventory, day timer, sell-box,
 * and monthly foreclosure auction simulation driven by `SimulationConfig`.
 */
export class FarmSimulation {
  readonly config: SimulationConfig;
  readonly grid: FarmGrid;
  readonly market: MarketBoard;
  readonly bag: Inventory;

  private itemsCatalog: Record<string, ItemDefinition>;
  private day = 1;
  private month = 1;
  private dayElapsedSeconds = 0;
  private money = 0;
  private stamina = 0;
  private health = 100;
  private monthEarnings = 0;
  private currentQuota = 0;
  private totalSoldCount = 0;
  private weedsCleared = 0;
  private obstaclesCleared = 0;
  private firstSaleCompleted = false;
  private runStatus: 'playing' | 'auction_lost' = 'playing';
  private activeTool: FarmToolKind = 'smart';
  private activeCropId = '';
  private zoneMode = false;
  private sellBox = new Map<string, number>();
  private lastReport: DaySettlementReport | null = null;

  constructor(config: SimulationConfig) {
    this.config = config;
    this.itemsCatalog = buildItemsCatalog(config);
    this.bag = new Inventory({
      config: config.inventory,
      items: this.itemsCatalog,
    });
    this.grid = new FarmGrid(config.crops);
    this.market = new MarketBoard(config.crops, config.rngSeed ?? 1337);
    this.reset();
  }

  reset(): void {
    this.day = 1;
    this.month = 1;
    this.dayElapsedSeconds = 0;
    this.money = this.config.startingMoney;
    this.stamina = Math.min(this.config.maxStamina, this.config.startingStamina);
    const maxHp = this.getMaxHealth();
    this.health = Math.max(0, Math.min(maxHp, this.config.startingHealth ?? maxHp));
    this.monthEarnings = 0;
    this.currentQuota = this.isQuotaEnabled() ? (this.config.monthlyQuotaBase ?? 0) : 0;
    this.totalSoldCount = 0;
    this.weedsCleared = 0;
    this.obstaclesCleared = 0;
    this.firstSaleCompleted = false;
    this.runStatus = 'playing';
    this.activeTool = this.getDefaultTool();
    this.zoneMode = false;
    const firstCrop = Object.keys(this.config.crops)[0] ?? '';
    this.activeCropId =
      this.config.defaultCropId && this.config.crops[this.config.defaultCropId]
        ? this.config.defaultCropId
        : firstCrop;
    this.itemsCatalog = buildItemsCatalog(this.config);
    this.bag.setItemsCatalog(this.itemsCatalog);
    this.bag.clear();
    if (this.config.startingSlots && this.config.startingSlots.length > 0) {
      for (const entry of this.config.startingSlots) {
        if (entry.quantity <= 0) continue;
        if (entry.slot !== undefined) {
          this.bag.setSlot(entry.slot, { itemId: entry.itemId, quantity: entry.quantity });
        } else {
          this.bag.addItem(entry.itemId, entry.quantity);
        }
      }
    } else {
      for (const [itemId, qty] of Object.entries(this.config.startingInventory ?? {})) {
        if (qty > 0) this.bag.addItem(itemId, Math.floor(qty));
      }
    }
    this.sellBox.clear();
    this.lastReport = null;
    this.grid.clear(this.isZoningEnabled());
    this.market.loadState(this.config.rngSeed ?? 1337, {});
    this.market.rollPrices();
  }

  usesSlottedHotbar(): boolean {
    return Boolean(this.config.items || this.config.startingSlots || this.config.inventory);
  }

  isSmartToolEnabled(): boolean {
    return this.config.enableSmartTool !== false;
  }

  getDefaultTool(): FarmToolKind {
    return this.isSmartToolEnabled() ? 'smart' : 'hoe';
  }

  isZoningEnabled(): boolean {
    return this.config.zoning?.enabled === true;
  }

  bindFarmableGrid(width: number, height: number, farmableTiles: Uint8Array): void {
    this.grid.bindLayout(width, height, farmableTiles, this.isZoningEnabled());
  }

  bindZoneableMask(width: number, height: number, zoneableTiles: Uint8Array): void {
    this.grid.bindZoneableMask(width, height, zoneableTiles);
  }

  applyZoneRect(
    col0: number,
    row0: number,
    col1: number,
    row1: number,
    mode: 'add' | 'remove',
  ): ZoneRectResult {
    if (!this.isZoningEnabled() || this.runStatus !== 'playing') {
      return { changed: 0, skippedCrops: 0, skippedBlocked: 0, capped: false };
    }
    return this.grid.applyZoneRect(
      col0,
      row0,
      col1,
      row1,
      mode,
      this.config.zoning?.maxZonedTiles,
    );
  }

  bindInitialWeeds(width: number, height: number, initialWeeds: Uint8Array): void {
    this.grid.bindInitialWeeds(width, height, initialWeeds);
  }

  bindInitialObstacles(width: number, height: number, initialObstacles: Uint8Array): void {
    this.grid.bindInitialObstacles(
      width,
      height,
      initialObstacles,
      this.config.obstaclePalette ?? [],
      this.config.obstacles ?? {},
    );
  }

  getWeedsCleared(): number {
    return this.weedsCleared;
  }

  getObstaclesCleared(): number {
    return this.obstaclesCleared;
  }

  isTileWalkBlocked(col: number, row: number): boolean {
    return this.grid.isTileWalkBlocked(col, row);
  }

  getDay(): number {
    return this.day;
  }

  getMonth(): number {
    return this.month;
  }

  getDaysRemainingInMonth(): number {
    return Math.max(0, this.config.daysPerMonth - this.day + 1);
  }

  getDayElapsedSeconds(): number {
    return this.dayElapsedSeconds;
  }

  getDayProgress(): number {
    return Math.max(0, Math.min(1, this.dayElapsedSeconds / this.config.dayDurationSeconds));
  }

  getMoney(): number {
    return this.money;
  }

  getStamina(): number {
    return this.stamina;
  }

  getMaxStamina(): number {
    return this.config.maxStamina;
  }

  getHealth(): number {
    return this.health;
  }

  getMaxHealth(): number {
    return this.config.maxHealth ?? 100;
  }

  heal(amount: number): number {
    if (amount <= 0) return this.health;
    this.health = Math.min(this.getMaxHealth(), this.health + Math.floor(amount));
    return this.health;
  }

  takeDamage(amount: number): number {
    if (amount <= 0) return this.health;
    this.health = Math.max(0, this.health - Math.floor(amount));
    return this.health;
  }

  isQuotaEnabled(): boolean {
    if (typeof this.config.enableMonthlyQuota === 'boolean') {
      return this.config.enableMonthlyQuota;
    }
    return (this.config.monthlyQuotaBase ?? 0) > 0;
  }

  getCurrentQuota(): number {
    return this.currentQuota;
  }

  getMonthEarnings(): number {
    return this.monthEarnings;
  }

  getTotalSoldCount(): number {
    return this.totalSoldCount;
  }

  hasCompletedFirstSale(): boolean {
    return this.firstSaleCompleted;
  }

  getRunStatus(): 'playing' | 'auction_lost' {
    return this.runStatus;
  }

  isZoneMode(): boolean {
    return this.zoneMode || (!this.usesSlottedHotbar() && this.activeTool === 'zone');
  }

  setZoneMode(enabled: boolean): void {
    if (!this.isZoningEnabled()) {
      this.zoneMode = false;
      return;
    }
    this.zoneMode = enabled;
    if (!this.usesSlottedHotbar()) {
      this.activeTool = enabled ? 'zone' : this.getDefaultTool();
    }
  }

  toggleZoneMode(): boolean {
    this.setZoneMode(!this.isZoneMode());
    return this.isZoneMode();
  }

  getActiveTool(): FarmToolKind {
    if (this.zoneMode) return 'zone';
    if (this.usesSlottedHotbar()) {
      const def = this.bag.getActiveItemDef();
      if (def?.category === 'tool' && def.toolKind) return def.toolKind;
      if (def?.category === 'seed') return 'seed';
    }
    return this.activeTool;
  }

  setActiveTool(tool: FarmToolKind): void {
    if (tool === 'zone') {
      this.setZoneMode(true);
      return;
    }
    this.zoneMode = false;
    if (tool === 'smart' && !this.isSmartToolEnabled()) {
      this.activeTool = 'hoe';
      return;
    }
    this.activeTool = tool;
    if (this.usesSlottedHotbar()) {
      const idx = this.bag.getSlots().findIndex((s) => {
        if (!s) return false;
        const def = this.itemsCatalog[s.itemId];
        return def?.category === 'tool' && def.toolKind === this.activeTool;
      });
      if (idx >= 0 && idx < this.bag.hotbarSlots) {
        this.bag.setActiveSlotIndex(idx);
      }
    }
  }

  getActiveCropId(): string {
    if (this.usesSlottedHotbar()) {
      const slot = this.bag.getActiveSlot();
      const def = slot ? this.itemsCatalog[slot.itemId] : undefined;
      if (def?.category === 'seed') {
        return def.cropId ?? this.findCropBySeed(slot!.itemId)?.id ?? this.activeCropId;
      }
    }
    return this.activeCropId;
  }

  setActiveCropId(cropId: string): void {
    if (this.config.crops[cropId]) {
      this.activeCropId = cropId;
    }
  }

  getActiveCrop(): CropDefinition | undefined {
    return this.config.crops[this.getActiveCropId()];
  }

  getActiveSlotIndex(): number {
    return this.bag.getActiveSlotIndex();
  }

  setActiveSlotIndex(index: number): boolean {
    this.zoneMode = false;
    return this.bag.setActiveSlotIndex(index);
  }

  cycleHotbarSlot(delta: number): number {
    this.zoneMode = false;
    return this.bag.cycleHotbarSlot(delta);
  }

  getInventorySlots(): Array<InventorySlot | null> {
    return this.bag.getSlots();
  }

  getHotbarSlotsCount(): number {
    return this.bag.hotbarSlots;
  }

  getHeldItem(): InventorySlot | null {
    return this.bag.getHeldItem();
  }

  getInventoryRevision(): number {
    return this.bag.getRevision();
  }

  getItemsCatalog(): Record<string, ItemDefinition> {
    return { ...this.itemsCatalog };
  }

  clickInventorySlot(index: number, button: 'left' | 'right' = 'left'): boolean {
    if (this.runStatus !== 'playing') return false;
    return this.bag.clickSlot(index, button);
  }

  moveInventorySlot(fromIndex: number, toIndex: number): boolean {
    if (this.runStatus !== 'playing') return false;
    return this.bag.moveOrSwapSlot(fromIndex, toIndex);
  }

  returnHeldItem(): boolean {
    return this.bag.returnHeldItem();
  }

  getLastReport(): DaySettlementReport | null {
    return this.lastReport;
  }

  getItemCount(itemId: string): number {
    return this.bag.getTotalCount(itemId);
  }

  getInventoryMap(): Record<string, number> {
    return this.bag.toCountMap();
  }

  getSellBoxCount(itemId: string): number {
    return this.sellBox.get(itemId) ?? 0;
  }

  getSellBoxMap(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.sellBox.entries()) {
      if (v > 0) out[k] = v;
    }
    return out;
  }

  getMarketEntries(): MarketPriceEntry[] {
    return this.market.getEntries();
  }

  estimateSellBoxPayout(): number {
    let total = 0;
    for (const [itemId, qty] of this.sellBox.entries()) {
      if (qty <= 0) continue;
      const crop = this.findCropByProduce(itemId);
      if (crop) {
        total += this.market.getPrice(crop.id) * qty;
      }
    }
    return total;
  }

  findCropByProduce(produceItemId: string): CropDefinition | undefined {
    return Object.values(this.config.crops).find((c) => c.produceItemId === produceItemId);
  }

  findCropBySeed(seedItemId: string): CropDefinition | undefined {
    return Object.values(this.config.crops).find((c) => c.seedItemId === seedItemId);
  }

  performPlotAction(col: number, row: number, toolOverride?: FarmToolKind): PlotActionResult {
    if (this.runStatus !== 'playing') {
      return { ok: false, reason: 'run_ended' };
    }

    // Direct slot-driven dispatch when using the slotted hotbar without an explicit override
    if (toolOverride === undefined && this.usesSlottedHotbar()) {
      if (this.zoneMode) {
        return { ok: false, reason: 'nothing_to_do' };
      }
      const activeIdx = this.bag.getActiveSlotIndex();
      const slot = this.bag.getSlot(activeIdx);
      if (!slot) {
        return { ok: false, reason: 'nothing_to_do' };
      }
      const def = this.itemsCatalog[slot.itemId];
      if (!def) {
        return { ok: false, reason: 'nothing_to_do' };
      }
      if (def.category === 'tool' && def.toolKind) {
        if (def.toolKind === 'zone') {
          return { ok: false, reason: 'nothing_to_do' };
        }
        return this.executeToolAction(col, row, def.toolKind);
      }
      if (def.category === 'seed') {
        if (this.grid.hasObstacle(col, row)) {
          return this.tryHitObstacle(col, row, 'seed');
        }
        const crop =
          (def.cropId ? this.config.crops[def.cropId] : undefined) ??
          this.findCropBySeed(slot.itemId);
        if (!crop) return { ok: false, reason: 'unknown_crop' };
        if (!this.grid.isFarmable(col, row)) {
          return { ok: false, reason: 'not_farmable' };
        }
        const cost = this.config.staminaCosts.plant;
        if (this.stamina < cost) return { ok: false, reason: 'low_stamina' };
        const res = this.grid.plant(col, row, crop.id);
        if (!res.ok) return { ok: false, reason: res.reason };
        this.stamina -= cost;
        this.bag.consumeFromSlot(activeIdx, 1);
        return {
          ok: true,
          action: 'seed',
          itemId: slot.itemId,
          quantity: 1,
          staminaSpent: cost,
        };
      }
      return { ok: false, reason: 'nothing_to_do' };
    }

    const requested = toolOverride ?? this.activeTool;
    if (requested === 'zone') {
      return { ok: false, reason: 'nothing_to_do' };
    }
    return this.executeToolAction(col, row, requested);
  }

  private tryHitObstacle(
    col: number,
    row: number,
    toolUsed: Exclude<FarmToolKind, 'zone'> | 'seed',
  ): PlotActionResult {
    const obs = this.grid.getObstacle(col, row);
    if (!obs) return { ok: false, reason: 'nothing_to_do' };
    const def = this.config.obstacles?.[obs.obstacleId];
    const required = def?.requiredTool ?? 'pickaxe';
    if (toolUsed !== 'smart' && toolUsed !== required) {
      return {
        ok: false,
        reason: 'wrong_tool',
        obstacleId: obs.obstacleId,
        requiredTool: required,
        hp: obs.hp,
        maxHp: obs.maxHp,
      };
    }
    const cost = def?.staminaCost ?? 2;
    if (cost > 0 && this.stamina < cost) {
      return {
        ok: false,
        reason: 'low_stamina',
        obstacleId: obs.obstacleId,
        hp: obs.hp,
        maxHp: obs.maxHp,
      };
    }
    const damage = def?.damagePerHit ?? 10;
    const res = this.grid.damageObstacle(col, row, damage);
    if (!res.ok) return { ok: false, reason: 'nothing_to_do' };
    this.stamina -= cost;
    if (res.broken) {
      this.obstaclesCleared += 1;
    }
    return {
      ok: true,
      action: res.broken ? 'break_obstacle' : 'hit_obstacle',
      obstacleId: obs.obstacleId,
      hp: res.state.hp,
      maxHp: res.state.maxHp,
      staminaSpent: cost,
    };
  }

  private executeToolAction(
    col: number,
    row: number,
    requested: Exclude<FarmToolKind, 'zone'>,
  ): PlotActionResult {
    if (this.grid.hasObstacle(col, row)) {
      return this.tryHitObstacle(col, row, requested);
    }

    // Clearable weeds can be mowed on any meadow tile with Smart, Hoe, or Harvest (sickle)
    if (
      this.grid.hasWeed(col, row) &&
      (requested === 'smart' || requested === 'hoe' || requested === 'harvest')
    ) {
      const cost = this.config.staminaCosts.clearWeed ?? 0;
      if (cost > 0 && this.stamina < cost) {
        return { ok: false, reason: 'low_stamina' };
      }
      const res = this.grid.clearWeed(col, row);
      if (!res.ok) return { ok: false, reason: res.reason };
      this.stamina -= cost;
      this.weedsCleared += 1;
      return { ok: true, action: 'clear_weed', staminaSpent: cost };
    }

    if (!this.grid.isFarmable(col, row)) {
      return { ok: false, reason: 'not_farmable' };
    }

    const crop = this.getActiveCrop();
    const seedCount = crop ? this.getItemCount(crop.seedItemId) : 0;
    const resolved: Exclude<FarmToolKind, 'smart' | 'zone'> | null =
      requested === 'smart' ? this.grid.resolveSmartAction(col, row, seedCount > 0) : requested;

    if (!resolved) {
      const plot = this.grid.getPlot(col, row);
      if (plot && plot.soil === 'tilled' && !plot.cropId && seedCount <= 0) {
        return { ok: false, reason: 'no_seeds' };
      }
      return { ok: false, reason: 'nothing_to_do' };
    }

    switch (resolved) {
      case 'hoe': {
        const cost = this.config.staminaCosts.till;
        if (this.stamina < cost) return { ok: false, reason: 'low_stamina' };
        const res = this.grid.till(col, row);
        if (!res.ok) return { ok: false, reason: res.reason };
        this.stamina -= cost;
        return { ok: true, action: 'hoe', staminaSpent: cost };
      }
      case 'seed': {
        if (!crop) return { ok: false, reason: 'unknown_crop' };
        if (this.getItemCount(crop.seedItemId) <= 0) {
          return { ok: false, reason: 'no_seeds' };
        }
        const cost = this.config.staminaCosts.plant;
        if (this.stamina < cost) return { ok: false, reason: 'low_stamina' };
        const res = this.grid.plant(col, row, crop.id);
        if (!res.ok) return { ok: false, reason: res.reason };
        this.stamina -= cost;
        this.bag.removeItem(crop.seedItemId, 1);
        return {
          ok: true,
          action: 'seed',
          itemId: crop.seedItemId,
          quantity: 1,
          staminaSpent: cost,
        };
      }
      case 'water': {
        const cost = this.config.staminaCosts.water;
        if (this.stamina < cost) return { ok: false, reason: 'low_stamina' };
        const res = this.grid.water(col, row);
        if (!res.ok) return { ok: false, reason: res.reason };
        this.stamina -= cost;
        return { ok: true, action: 'water', staminaSpent: cost };
      }
      case 'harvest': {
        const plot = this.grid.getPlot(col, row);
        if (!plot) return { ok: false, reason: 'not_farmable' };
        if (!plot.cropId) return { ok: false, reason: 'empty_plot' };
        const harvestedDef = this.config.crops[plot.cropId];
        if (!harvestedDef) return { ok: false, reason: 'unknown_crop' };
        if (!this.grid.isMature(plot)) return { ok: false, reason: 'not_mature' };
        const qty = harvestedDef.harvestYield;
        if (!this.bag.canAddItem(harvestedDef.produceItemId, qty)) {
          return { ok: false, reason: 'inventory_full' };
        }
        const cost = this.config.staminaCosts.harvest;
        if (this.stamina < cost) return { ok: false, reason: 'low_stamina' };
        const res = this.grid.harvest(col, row);
        if (!res.ok || !res.cropId) return { ok: false, reason: res.reason };
        this.stamina -= cost;
        this.bag.addItem(harvestedDef.produceItemId, qty);
        return {
          ok: true,
          action: 'harvest',
          itemId: harvestedDef.produceItemId,
          quantity: qty,
          staminaSpent: cost,
        };
      }
      case 'pickaxe': {
        return { ok: false, reason: 'nothing_to_do' };
      }
    }
  }

  buySeeds(cropId: string, quantity = 1): PurchaseResult {
    if (this.runStatus !== 'playing') {
      return { ok: false, reason: 'run_ended', cost: 0 };
    }
    const crop = this.config.crops[cropId];
    if (!crop) return { ok: false, reason: 'unknown_crop', cost: 0 };
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return { ok: false, reason: 'invalid_quantity', cost: 0 };
    }
    const cost = crop.seedCost * quantity;
    if (this.money < cost) {
      return { ok: false, reason: 'insufficient_funds', cost };
    }
    if (!this.bag.canAddItem(crop.seedItemId, quantity)) {
      return { ok: false, reason: 'inventory_full', cost };
    }
    this.money -= cost;
    this.bag.addItem(crop.seedItemId, quantity);
    return { ok: true, cost };
  }

  depositToSellBox(itemId: string, quantity = 1): boolean {
    if (this.runStatus !== 'playing') return false;
    if (!this.findCropByProduce(itemId)) return false;
    const held = this.getItemCount(itemId);
    const amount = Math.min(held, Math.max(0, Math.floor(quantity)));
    if (amount <= 0) return false;
    const removed = this.bag.removeItem(itemId, amount);
    if (removed <= 0) return false;
    this.sellBox.set(itemId, (this.sellBox.get(itemId) ?? 0) + removed);
    return true;
  }

  withdrawFromSellBox(itemId: string, quantity = 1): boolean {
    if (this.runStatus !== 'playing') return false;
    const boxed = this.getSellBoxCount(itemId);
    const amount = Math.min(boxed, Math.max(0, Math.floor(quantity)));
    if (amount <= 0) return false;
    if (!this.bag.canAddItem(itemId, amount)) {
      return false;
    }
    const remaining = boxed - amount;
    if (remaining > 0) {
      this.sellBox.set(itemId, remaining);
    } else {
      this.sellBox.delete(itemId);
    }
    this.bag.addItem(itemId, amount);
    return true;
  }

  /**
   * Advances the workday timer while active. Returns a `DaySettlementReport`
   * if the timer reached `dayDurationSeconds` and triggered `endDay()`.
   */
  tickClock(dt: number, clockPaused: boolean): DaySettlementReport | null {
    if (clockPaused || this.runStatus !== 'playing' || dt <= 0) {
      return null;
    }
    this.dayElapsedSeconds += dt;
    if (this.dayElapsedSeconds >= this.config.dayDurationSeconds) {
      return this.endDay();
    }
    return null;
  }

  /**
   * Settles the Sell Box at today's market rates, grows watered crops,
   * refills stamina, rolls tomorrow's prices, and evaluates monthly auction.
   */
  endDay(): DaySettlementReport {
    const dayCompleted = this.day;
    const monthCompleted = this.month;

    const soldItems: DaySettlementItem[] = [];
    let totalEarned = 0;
    let soldThisNight = 0;

    for (const [itemId, qty] of this.sellBox.entries()) {
      if (qty <= 0) continue;
      const crop = this.findCropByProduce(itemId);
      if (!crop) continue;
      const unitPrice = this.market.getPrice(crop.id);
      const subtotal = unitPrice * qty;
      soldItems.push({ cropId: crop.id, itemId, quantity: qty, unitPrice, subtotal });
      totalEarned += subtotal;
      soldThisNight += qty;
    }
    this.sellBox.clear();

    this.money += totalEarned;
    this.monthEarnings += totalEarned;
    const prevTotalSold = this.totalSoldCount;
    this.totalSoldCount += soldThisNight;
    const mvpTarget = Math.max(1, this.config.mvpGoalSales ?? 1);
    const justReachedMvpGoal =
      !this.firstSaleCompleted && prevTotalSold < mvpTarget && this.totalSoldCount >= mvpTarget;
    if (this.totalSoldCount >= mvpTarget) {
      this.firstSaleCompleted = true;
    }

    const cropsGrown = this.grid.advanceDay();
    this.stamina = this.config.maxStamina;
    this.health = this.getMaxHealth();
    this.dayElapsedSeconds = 0;

    const monthEnded = this.day >= this.config.daysPerMonth;
    const quotaEnabled = this.isQuotaEnabled();
    let quotaPaid = 0;
    let quotaPassed = true;

    if (monthEnded) {
      if (!quotaEnabled) {
        this.month += 1;
        this.day = 1;
        this.monthEarnings = 0;
      } else if (this.money >= this.currentQuota) {
        quotaPaid = this.currentQuota;
        this.money -= quotaPaid;
        this.month += 1;
        this.day = 1;
        this.monthEarnings = 0;
        this.currentQuota += this.config.monthlyQuotaGrowth ?? 0;
      } else {
        quotaPassed = false;
        this.runStatus = 'auction_lost';
      }
    } else {
      this.day += 1;
    }

    this.market.rollPrices();

    const report: DaySettlementReport = {
      dayCompleted,
      monthCompleted,
      soldItems,
      totalEarned,
      cropsGrown,
      totalSoldCount: this.totalSoldCount,
      justReachedMvpGoal,
      monthEnded,
      quotaEnabled,
      quotaPaid,
      quotaPassed,
      nextMonth: this.month,
      nextDay: this.day,
      nextQuota: this.currentQuota,
      moneyAfter: this.money,
    };
    this.lastReport = report;
    return report;
  }

  toSnapshot(): SimulationSnapshot {
    return {
      day: this.day,
      month: this.month,
      dayElapsedSeconds: this.dayElapsedSeconds,
      money: this.money,
      stamina: this.stamina,
      health: this.health,
      monthEarnings: this.monthEarnings,
      currentQuota: this.currentQuota,
      totalSoldCount: this.totalSoldCount,
      firstSaleCompleted: this.firstSaleCompleted,
      runStatus: this.runStatus,
      activeTool: this.getActiveTool(),
      activeCropId: this.getActiveCropId(),
      inventory: this.getInventoryMap(),
      slots: this.bag.toSnapshotSlots(),
      activeSlotIndex: this.bag.getActiveSlotIndex(),
      zoneMode: this.zoneMode,
      sellBox: this.getSellBoxMap(),
      plots: this.grid.toSnapshot(),
      weeds: this.grid.toWeedSnapshot(),
      weedsCleared: this.weedsCleared,
      obstacles: this.grid.toObstacleSnapshot(),
      obstaclesCleared: this.obstaclesCleared,
      marketRngState: this.market.getRngState(),
      marketPrices: this.market.getPricesMap(),
    };
  }

  loadSnapshot(snap: SimulationSnapshot): void {
    this.day = Math.max(1, Math.floor(snap.day));
    this.month = Math.max(1, Math.floor(snap.month));
    this.dayElapsedSeconds = Math.max(0, snap.dayElapsedSeconds);
    this.money = Math.max(0, snap.money);
    this.stamina = Math.max(0, Math.min(this.config.maxStamina, snap.stamina));
    const maxHp = this.getMaxHealth();
    this.health =
      typeof snap.health === 'number'
        ? Math.max(0, Math.min(maxHp, snap.health))
        : maxHp;
    this.monthEarnings = Math.max(0, snap.monthEarnings);
    this.currentQuota = this.isQuotaEnabled() ? Math.max(0, snap.currentQuota) : 0;
    this.totalSoldCount = Math.max(0, snap.totalSoldCount);
    this.firstSaleCompleted = Boolean(snap.firstSaleCompleted);
    this.runStatus =
      this.isQuotaEnabled() && snap.runStatus === 'auction_lost' ? 'auction_lost' : 'playing';
    const loadedTool = snap.activeTool ?? this.getDefaultTool();
    this.activeTool =
      loadedTool === 'smart' && !this.isSmartToolEnabled() ? 'hoe' : loadedTool;
    if (snap.activeCropId && this.config.crops[snap.activeCropId]) {
      this.activeCropId = snap.activeCropId;
    }

    this.bag.loadSnapshot(snap.slots, snap.activeSlotIndex, snap.inventory);
    this.zoneMode = this.isZoningEnabled() && Boolean(snap.zoneMode);
    this.sellBox.clear();
    for (const [k, v] of Object.entries(snap.sellBox ?? {})) {
      if (v > 0) this.sellBox.set(k, Math.floor(v));
    }

    this.grid.loadSnapshot(
      snap.plots ?? [],
      snap.weeds,
      this.isZoningEnabled(),
      snap.obstacles,
    );
    this.weedsCleared = Math.max(0, Math.floor(snap.weedsCleared ?? 0));
    this.obstaclesCleared = Math.max(0, Math.floor(snap.obstaclesCleared ?? 0));
    this.market.loadState(snap.marketRngState ?? 1337, snap.marketPrices ?? {});
    this.lastReport = null;
  }
}
