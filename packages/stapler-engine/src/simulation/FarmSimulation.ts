import type {
  CropDefinition,
  DaySettlementItem,
  DaySettlementReport,
  FarmToolKind,
  MarketPriceEntry,
  SimulationConfig,
  SimulationSnapshot,
} from '../types/contracts';
import { FarmGrid, type FarmPlotMutationReason, type ZoneRectResult } from './FarmGrid';
import { MarketBoard } from './MarketBoard';

export type PlotActionReason =
  | FarmPlotMutationReason
  | 'low_stamina'
  | 'no_seeds'
  | 'run_ended';

export interface PlotActionResult {
  ok: boolean;
  action?: Exclude<FarmToolKind, 'smart' | 'zone'> | 'clear_weed';
  reason?: PlotActionReason;
  itemId?: string;
  quantity?: number;
  staminaSpent?: number;
}

export interface PurchaseResult {
  ok: boolean;
  reason?: 'unknown_crop' | 'invalid_quantity' | 'insufficient_funds' | 'run_ended';
  cost: number;
}

/**
 * Pure Node-testable farming economy, stamina, inventory, day timer, sell-box,
 * and monthly foreclosure auction simulation driven by `SimulationConfig`.
 */
export class FarmSimulation {
  readonly config: SimulationConfig;
  readonly grid: FarmGrid;
  readonly market: MarketBoard;

  private day = 1;
  private month = 1;
  private dayElapsedSeconds = 0;
  private money = 0;
  private stamina = 0;
  private monthEarnings = 0;
  private currentQuota = 0;
  private totalSoldCount = 0;
  private weedsCleared = 0;
  private firstSaleCompleted = false;
  private runStatus: 'playing' | 'auction_lost' = 'playing';
  private activeTool: FarmToolKind = 'smart';
  private activeCropId = '';
  private inventory = new Map<string, number>();
  private sellBox = new Map<string, number>();
  private lastReport: DaySettlementReport | null = null;

  constructor(config: SimulationConfig) {
    this.config = config;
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
    this.monthEarnings = 0;
    this.currentQuota = this.isQuotaEnabled() ? (this.config.monthlyQuotaBase ?? 0) : 0;
    this.totalSoldCount = 0;
    this.weedsCleared = 0;
    this.firstSaleCompleted = false;
    this.runStatus = 'playing';
    this.activeTool = 'smart';
    const firstCrop = Object.keys(this.config.crops)[0] ?? '';
    this.activeCropId =
      this.config.defaultCropId && this.config.crops[this.config.defaultCropId]
        ? this.config.defaultCropId
        : firstCrop;
    this.inventory.clear();
    for (const [itemId, qty] of Object.entries(this.config.startingInventory ?? {})) {
      if (qty > 0) this.inventory.set(itemId, Math.floor(qty));
    }
    this.sellBox.clear();
    this.lastReport = null;
    this.grid.clear(this.isZoningEnabled());
    this.market.loadState(this.config.rngSeed ?? 1337, {});
    this.market.rollPrices();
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
      return { changed: 0, skippedCrops: 0, capped: false };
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

  getWeedsCleared(): number {
    return this.weedsCleared;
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

  getActiveTool(): FarmToolKind {
    return this.activeTool;
  }

  setActiveTool(tool: FarmToolKind): void {
    this.activeTool = tool;
  }

  getActiveCropId(): string {
    return this.activeCropId;
  }

  setActiveCropId(cropId: string): void {
    if (this.config.crops[cropId]) {
      this.activeCropId = cropId;
    }
  }

  getActiveCrop(): CropDefinition | undefined {
    return this.config.crops[this.activeCropId];
  }

  getLastReport(): DaySettlementReport | null {
    return this.lastReport;
  }

  getItemCount(itemId: string): number {
    return this.inventory.get(itemId) ?? 0;
  }

  getInventoryMap(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.inventory.entries()) {
      if (v > 0) out[k] = v;
    }
    return out;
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

    const requested = toolOverride ?? this.activeTool;
    if (requested === 'zone') {
      return { ok: false, reason: 'nothing_to_do' };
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
        this.addInventoryItem(crop.seedItemId, -1);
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
        const cost = this.config.staminaCosts.harvest;
        if (this.stamina < cost) return { ok: false, reason: 'low_stamina' };
        const res = this.grid.harvest(col, row);
        if (!res.ok || !res.cropId) return { ok: false, reason: res.reason };
        const harvestedDef = this.config.crops[res.cropId];
        if (!harvestedDef) return { ok: false, reason: 'unknown_crop' };
        const qty = res.harvestYield ?? harvestedDef.harvestYield;
        this.stamina -= cost;
        this.addInventoryItem(harvestedDef.produceItemId, qty);
        return {
          ok: true,
          action: 'harvest',
          itemId: harvestedDef.produceItemId,
          quantity: qty,
          staminaSpent: cost,
        };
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
    this.money -= cost;
    this.addInventoryItem(crop.seedItemId, quantity);
    return { ok: true, cost };
  }

  depositToSellBox(itemId: string, quantity = 1): boolean {
    if (this.runStatus !== 'playing') return false;
    if (!this.findCropByProduce(itemId)) return false;
    const held = this.getItemCount(itemId);
    const amount = Math.min(held, Math.max(0, Math.floor(quantity)));
    if (amount <= 0) return false;
    this.addInventoryItem(itemId, -amount);
    this.sellBox.set(itemId, (this.sellBox.get(itemId) ?? 0) + amount);
    return true;
  }

  withdrawFromSellBox(itemId: string, quantity = 1): boolean {
    if (this.runStatus !== 'playing') return false;
    const boxed = this.getSellBoxCount(itemId);
    const amount = Math.min(boxed, Math.max(0, Math.floor(quantity)));
    if (amount <= 0) return false;
    const remaining = boxed - amount;
    if (remaining > 0) {
      this.sellBox.set(itemId, remaining);
    } else {
      this.sellBox.delete(itemId);
    }
    this.addInventoryItem(itemId, amount);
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
      monthEarnings: this.monthEarnings,
      currentQuota: this.currentQuota,
      totalSoldCount: this.totalSoldCount,
      firstSaleCompleted: this.firstSaleCompleted,
      runStatus: this.runStatus,
      activeTool: this.activeTool,
      activeCropId: this.activeCropId,
      inventory: this.getInventoryMap(),
      sellBox: this.getSellBoxMap(),
      plots: this.grid.toSnapshot(),
      weeds: this.grid.toWeedSnapshot(),
      weedsCleared: this.weedsCleared,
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
    this.monthEarnings = Math.max(0, snap.monthEarnings);
    this.currentQuota = this.isQuotaEnabled() ? Math.max(0, snap.currentQuota) : 0;
    this.totalSoldCount = Math.max(0, snap.totalSoldCount);
    this.firstSaleCompleted = Boolean(snap.firstSaleCompleted);
    this.runStatus =
      this.isQuotaEnabled() && snap.runStatus === 'auction_lost' ? 'auction_lost' : 'playing';
    this.activeTool = snap.activeTool ?? 'smart';
    if (snap.activeCropId && this.config.crops[snap.activeCropId]) {
      this.activeCropId = snap.activeCropId;
    }

    this.inventory.clear();
    for (const [k, v] of Object.entries(snap.inventory ?? {})) {
      if (v > 0) this.inventory.set(k, Math.floor(v));
    }
    this.sellBox.clear();
    for (const [k, v] of Object.entries(snap.sellBox ?? {})) {
      if (v > 0) this.sellBox.set(k, Math.floor(v));
    }

    this.grid.loadSnapshot(snap.plots ?? [], snap.weeds, this.isZoningEnabled());
    this.weedsCleared = Math.max(0, Math.floor(snap.weedsCleared ?? 0));
    this.market.loadState(snap.marketRngState ?? 1337, snap.marketPrices ?? {});
    this.lastReport = null;
  }

  private addInventoryItem(itemId: string, delta: number): void {
    const next = (this.inventory.get(itemId) ?? 0) + delta;
    if (next > 0) {
      this.inventory.set(itemId, next);
    } else {
      this.inventory.delete(itemId);
    }
  }
}
