import { describe, expect, it } from 'vitest';
import { FarmGrid } from './FarmGrid';
import { MarketBoard } from './MarketBoard';
import { FarmSimulation } from './FarmSimulation';
import type { CropDefinition, SimulationConfig } from '../types/contracts';

const TEST_CROPS: Record<string, CropDefinition> = {
  onion: {
    id: 'onion',
    nameKey: 'crop_onion',
    seedItemId: 'onion_seed',
    seedNameKey: 'seed_onion',
    produceItemId: 'onion_produce',
    seedCost: 10,
    minSellPrice: 18,
    baseSellPrice: 28,
    maxSellPrice: 44,
    growthDays: 2,
    harvestYield: 1,
  },
};

function createTestSimConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return {
    dayDurationSeconds: 60,
    daysPerMonth: 4,
    startingMoney: 100,
    maxStamina: 40,
    startingStamina: 40,
    monthlyQuotaBase: 120,
    monthlyQuotaGrowth: 80,
    staminaCosts: { till: 6, plant: 3, water: 4, harvest: 4 },
    startingInventory: { onion_seed: 3 },
    defaultCropId: 'onion',
    rngSeed: 9001,
    mvpGoalSales: 1,
    crops: TEST_CROPS,
    ...overrides,
  };
}

describe('FarmGrid', () => {
  it('tills, plants, waters, grows only watered crops overnight, and harvests', () => {
    const mask = new Uint8Array(4 * 4);
    mask[1 * 4 + 1] = 1; // (1,1)
    mask[1 * 4 + 2] = 1; // (2,1)
    const grid = new FarmGrid(TEST_CROPS, 4, 4, mask);

    expect(grid.isFarmable(0, 0)).toBe(false);
    expect(grid.isFarmable(1, 1)).toBe(true);
    expect(grid.resolveSmartAction(1, 1, true)).toBe('hoe');

    expect(grid.till(1, 1).ok).toBe(true);
    expect(grid.resolveSmartAction(1, 1, true)).toBe('seed');
    expect(grid.plant(1, 1, 'onion').ok).toBe(true);
    expect(grid.resolveSmartAction(1, 1, true)).toBe('water');
    expect(grid.water(1, 1).ok).toBe(true);

    // Second plot planted but NOT watered
    expect(grid.till(2, 1).ok).toBe(true);
    expect(grid.plant(2, 1, 'onion').ok).toBe(true);

    expect(grid.advanceDay()).toBe(1);
    expect(grid.getPlot(1, 1)?.growthDays).toBe(1);
    expect(grid.getPlot(1, 1)?.watered).toBe(false);
    expect(grid.getCropStage(grid.getPlot(1, 1)!)).toBe('growing');
    expect(grid.getPlot(2, 1)?.growthDays).toBe(0);

    // Water (1,1) on day 2 -> reaches maturity
    expect(grid.water(1, 1).ok).toBe(true);
    expect(grid.advanceDay()).toBe(1);
    expect(grid.isMature(grid.getPlot(1, 1)!)).toBe(true);
    expect(grid.resolveSmartAction(1, 1, true)).toBe('harvest');

    const harvested = grid.harvest(1, 1);
    expect(harvested.ok).toBe(true);
    expect(harvested.cropId).toBe('onion');
    expect(harvested.harvestYield).toBe(1);
    expect(grid.getPlot(1, 1)?.cropId).toBeNull();
  });
});

describe('MarketBoard', () => {
  it('rolls deterministic prices bounded within [minSellPrice, maxSellPrice]', () => {
    const a = new MarketBoard(TEST_CROPS, 42);
    const b = new MarketBoard(TEST_CROPS, 42);

    for (let i = 0; i < 15; i += 1) {
      const pa = a.rollPrices().onion!;
      const pb = b.rollPrices().onion!;
      expect(pa.price).toBe(pb.price);
      expect(pa.price).toBeGreaterThanOrEqual(TEST_CROPS.onion!.minSellPrice);
      expect(pa.price).toBeLessThanOrEqual(TEST_CROPS.onion!.maxSellPrice);
    }
  });
});

describe('FarmSimulation', () => {
  it('runs the full Onion MVP loop from planting through Sell Box payout and save/load roundtrip', () => {
    const sim = new FarmSimulation(createTestSimConfig());
    const mask = new Uint8Array(4 * 4);
    mask[1 * 4 + 1] = 1;
    sim.bindFarmableGrid(4, 4, mask);

    // Smart-action sequence on day 1: hoe -> seed -> water
    expect(sim.performPlotAction(1, 1).action).toBe('hoe');
    expect(sim.performPlotAction(1, 1).action).toBe('seed');
    expect(sim.performPlotAction(1, 1).action).toBe('water');
    expect(sim.getStamina()).toBe(40 - (6 + 3 + 4));
    expect(sim.getItemCount('onion_seed')).toBe(2);

    // Clock auto-advances day when duration expires
    const day1Report = sim.tickClock(60, false);
    expect(day1Report).not.toBeNull();
    expect(day1Report?.cropsGrown).toBe(1);
    expect(sim.getDay()).toBe(2);
    expect(sim.getStamina()).toBe(40);

    // Day 2: water again -> sleep
    expect(sim.performPlotAction(1, 1).action).toBe('water');
    const day2Report = sim.endDay();
    expect(day2Report.cropsGrown).toBe(1);
    expect(sim.getDay()).toBe(3);

    // Day 3: harvest & deposit into Sell Box
    const harvestRes = sim.performPlotAction(1, 1);
    expect(harvestRes.ok).toBe(true);
    expect(harvestRes.action).toBe('harvest');
    expect(sim.getItemCount('onion_produce')).toBe(1);

    // Save snapshot before shipping, then test round-trip
    const snap = sim.toSnapshot();
    expect(sim.depositToSellBox('onion_produce', 1)).toBe(true);
    expect(sim.getSellBoxCount('onion_produce')).toBe(1);

    const expectedPrice = sim.market.getPrice('onion');
    const day3Report = sim.endDay();
    expect(day3Report.totalEarned).toBe(expectedPrice);
    expect(day3Report.justReachedMvpGoal).toBe(true);
    expect(sim.hasCompletedFirstSale()).toBe(true);
    expect(sim.getMoney()).toBe(100 + expectedPrice);

    // Restore pre-deposit snapshot into a fresh simulation
    const restored = new FarmSimulation(createTestSimConfig());
    restored.bindFarmableGrid(4, 4, mask);
    restored.loadSnapshot(snap);
    expect(restored.getItemCount('onion_produce')).toBe(1);
    expect(restored.getDay()).toBe(3);
  });

  it('enforces stamina, seed buying, and monthly auction pass/fail', () => {
    const sim = new FarmSimulation(
      createTestSimConfig({
        startingMoney: 20,
        startingStamina: 6,
        daysPerMonth: 2,
        monthlyQuotaBase: 50,
      }),
    );
    const mask = new Uint8Array(4 * 4);
    mask[0] = 1;
    mask[1] = 1;
    sim.bindFarmableGrid(4, 4, mask);

    // First till succeeds, second fails with low_stamina
    expect(sim.performPlotAction(0, 0, 'hoe').ok).toBe(true);
    expect(sim.performPlotAction(1, 0, 'hoe').reason).toBe('low_stamina');

    // Buy 2 seeds (20g), 3rd fails
    expect(sim.buySeeds('onion', 2).ok).toBe(true);
    expect(sim.getMoney()).toBe(0);
    expect(sim.buySeeds('onion', 1).reason).toBe('insufficient_funds');

    // End day 1 & day 2 with 0g -> loses monthly auction
    sim.endDay();
    const monthEnd = sim.endDay();
    expect(monthEnd.monthEnded).toBe(true);
    expect(monthEnd.quotaEnabled).toBe(true);
    expect(monthEnd.quotaPassed).toBe(false);
    expect(sim.getRunStatus()).toBe('auction_lost');
  });

  it('advances months peacefully without deductions or auction loss when monthly quotas are disabled', () => {
    const sim = new FarmSimulation(
      createTestSimConfig({
        startingMoney: 15,
        daysPerMonth: 2,
        enableMonthlyQuota: false,
        monthlyQuotaBase: undefined,
        monthlyQuotaGrowth: undefined,
      }),
    );

    expect(sim.isQuotaEnabled()).toBe(false);
    expect(sim.getCurrentQuota()).toBe(0);

    sim.endDay();
    const monthEnd = sim.endDay();
    expect(monthEnd.monthEnded).toBe(true);
    expect(monthEnd.quotaEnabled).toBe(false);
    expect(monthEnd.quotaPaid).toBe(0);
    expect(monthEnd.quotaPassed).toBe(true);
    expect(sim.getMonth()).toBe(2);
    expect(sim.getDay()).toBe(1);
    expect(sim.getMoney()).toBe(15);
    expect(sim.getRunStatus()).toBe('playing');
  });

  it('mows clearable weeds on non-farmable and farmable tiles and persists cleared state in snapshots', () => {
    const sim = new FarmSimulation(createTestSimConfig({ enableMonthlyQuota: false }));
    const farmMask = new Uint8Array(4 * 4);
    farmMask[1 * 4 + 1] = 1; // (1,1) farmable
    const weedMask = new Uint8Array(4 * 4);
    weedMask[1 * 4 + 1] = 1; // weed on farmable tile
    weedMask[0 * 4 + 3] = 2; // weed on non-farmable meadow tile

    sim.bindFarmableGrid(4, 4, farmMask);
    sim.bindInitialWeeds(4, 4, weedMask);
    expect(sim.grid.getWeedCount()).toBe(2);

    // Mowing non-farmable meadow weed succeeds at 0 stamina by default
    const mowMeadow = sim.performPlotAction(3, 0, 'smart');
    expect(mowMeadow.ok).toBe(true);
    expect(mowMeadow.action).toBe('clear_weed');
    expect(sim.grid.hasWeed(3, 0)).toBe(false);
    expect(sim.getWeedsCleared()).toBe(1);

    // Smart tool clears weed on farmable plot before tilling
    const mowPlot = sim.performPlotAction(1, 1, 'smart');
    expect(mowPlot.action).toBe('clear_weed');
    expect(sim.performPlotAction(1, 1, 'smart').action).toBe('hoe');

    // Save & reload preserves cleared weeds without re-spawning from initialWeeds
    const snap = sim.toSnapshot();
    const restored = new FarmSimulation(createTestSimConfig({ enableMonthlyQuota: false }));
    restored.bindFarmableGrid(4, 4, farmMask);
    restored.loadSnapshot(snap);
    restored.bindInitialWeeds(4, 4, weedMask);
    expect(restored.grid.getWeedCount()).toBe(0);
    expect(restored.getWeedsCleared()).toBe(2);
  });
});
