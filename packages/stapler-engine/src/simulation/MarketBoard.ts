import type { CropDefinition, MarketPriceEntry } from '../types/contracts';

/**
 * Deterministic seeded daily crop market board using Mulberry32 PRNG.
 * Rolls randomized prices per crop within `[minSellPrice, maxSellPrice]`
 * and records deltas against the previous day for UI trend indicators.
 */
export class MarketBoard {
  private readonly crops: Record<string, CropDefinition>;
  private rngState: number;
  private prices: Record<string, MarketPriceEntry> = {};

  constructor(crops: Record<string, CropDefinition>, seed = 1337) {
    this.crops = crops;
    this.rngState = seed >>> 0 || 1;
    this.initializeStartingPrices();
  }

  private nextRandom(): number {
    // Mulberry32 deterministic 32-bit PRNG
    let t = (this.rngState = (this.rngState + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private initializeStartingPrices(): void {
    this.prices = {};
    for (const crop of Object.values(this.crops)) {
      this.prices[crop.id] = {
        cropId: crop.id,
        price: crop.baseSellPrice,
        previousPrice: crop.baseSellPrice,
        delta: 0,
        trend: 'flat',
      };
    }
    this.rollPrices();
  }

  rollPrices(): Record<string, MarketPriceEntry> {
    for (const crop of Object.values(this.crops)) {
      const prev = this.prices[crop.id]?.price ?? crop.baseSellPrice;
      const min = crop.minSellPrice;
      const max = crop.maxSellPrice;
      // Blend two uniform draws for a natural bell around mid-range while allowing spikes
      const u = (this.nextRandom() + this.nextRandom()) * 0.5;
      const rawPrice = Math.round(min + u * (max - min));
      const price = Math.max(min, Math.min(max, rawPrice));
      const delta = price - prev;
      const trend: MarketPriceEntry['trend'] =
        delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

      this.prices[crop.id] = {
        cropId: crop.id,
        price,
        previousPrice: prev,
        delta,
        trend,
      };
    }
    return this.getPricesMap();
  }

  getPrice(cropId: string): number {
    return this.prices[cropId]?.price ?? this.crops[cropId]?.baseSellPrice ?? 0;
  }

  getEntry(cropId: string): MarketPriceEntry | undefined {
    const entry = this.prices[cropId];
    return entry ? { ...entry } : undefined;
  }

  getEntries(): MarketPriceEntry[] {
    return Object.values(this.prices).map((e) => ({ ...e }));
  }

  getPricesMap(): Record<string, MarketPriceEntry> {
    const out: Record<string, MarketPriceEntry> = {};
    for (const [k, v] of Object.entries(this.prices)) {
      out[k] = { ...v };
    }
    return out;
  }

  getRngState(): number {
    return this.rngState;
  }

  loadState(rngState: number, prices: Record<string, MarketPriceEntry>): void {
    this.rngState = rngState >>> 0 || 1;
    this.prices = {};
    for (const crop of Object.values(this.crops)) {
      const saved = prices[crop.id];
      if (saved) {
        this.prices[crop.id] = { ...saved };
      } else {
        this.prices[crop.id] = {
          cropId: crop.id,
          price: crop.baseSellPrice,
          previousPrice: crop.baseSellPrice,
          delta: 0,
          trend: 'flat',
        };
      }
    }
  }
}
