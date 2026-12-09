import { describe, expect, it } from 'vitest';
import { FarmGrid } from './FarmGrid';
import { MarketBoard } from './MarketBoard';
import {
  DIRECT_ACTION_TILE_REACH,
  FarmSimulation,
  POINT_AND_CLICK_TILE_REACH,
  canHoverTargetTile,
  getTileActionReach,
  isTileWithinReach,
} from './FarmSimulation';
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

    // Clearable weeds cost stamina when configured and reject when stamina is low
    const weedCostSim = new FarmSimulation(
      createTestSimConfig({
        enableMonthlyQuota: false,
        startingStamina: 3,
        staminaCosts: { till: 3, plant: 1, water: 2, harvest: 2, clearWeed: 2 },
      }),
    );
    weedCostSim.bindFarmableGrid(4, 4, farmMask);
    weedCostSim.bindInitialWeeds(4, 4, weedMask);
    expect(weedCostSim.performPlotAction(3, 0, 'hoe')).toMatchObject({
      ok: true,
      action: 'clear_weed',
      staminaSpent: 2,
    });
    expect(weedCostSim.getStamina()).toBe(1);
    expect(weedCostSim.performPlotAction(1, 1, 'hoe')).toEqual({
      ok: false,
      reason: 'low_stamina',
    });

    // Save & reload preserves cleared weeds without re-spawning from initialWeeds
    const snap = sim.toSnapshot();
    const restored = new FarmSimulation(createTestSimConfig({ enableMonthlyQuota: false }));
    restored.bindFarmableGrid(4, 4, farmMask);
    restored.loadSnapshot(snap);
    restored.bindInitialWeeds(4, 4, weedMask);
    expect(restored.grid.getWeedCount()).toBe(0);
    expect(restored.getWeedsCleared()).toBe(2);
  });

  it('supports dynamic farm land zoning add/remove, crop protection, maxZonedTiles cap, and save/load roundtrip', () => {
    const sim = new FarmSimulation(
      createTestSimConfig({
        enableMonthlyQuota: false,
        zoning: { enabled: true, allowedFloorGids: [1], maxZonedTiles: 4 },
      }),
    );
    expect(sim.isZoningEnabled()).toBe(true);

    // Starter layout: single tile at (0,0)
    const starterMask = new Uint8Array(4 * 4);
    starterMask[0 * 4 + 0] = 1;
    // Zoneable mask: row 0 cols 0..3 and row 1 cols 0..1; (3,3) is NOT zoneable (e.g. road/obstacle)
    const zoneableMask = new Uint8Array(4 * 4);
    zoneableMask[0 * 4 + 0] = 1;
    zoneableMask[0 * 4 + 1] = 1;
    zoneableMask[0 * 4 + 2] = 1;
    zoneableMask[0 * 4 + 3] = 1;
    zoneableMask[1 * 4 + 0] = 1;
    zoneableMask[1 * 4 + 1] = 1;

    sim.bindFarmableGrid(4, 4, starterMask);
    sim.bindZoneableMask(4, 4, zoneableMask);
    expect(sim.grid.getZonedCount()).toBe(1);

    // Drag-add across non-zoneable (3,3) -> 0 changed
    const blockedRes = sim.applyZoneRect(3, 3, 3, 3, 'add');
    expect(blockedRes.changed).toBe(0);
    expect(sim.grid.isFarmable(3, 3)).toBe(false);

    // Drag-add (0,0)..(3,1) -> starter (0,0) already zoned; maxZonedTiles=4 allows 3 more -> capped
    const addRes = sim.applyZoneRect(0, 0, 3, 1, 'add');
    expect(addRes.changed).toBe(3);
    expect(addRes.capped).toBe(true);
    expect(sim.grid.getZonedCount()).toBe(4);
    expect(sim.grid.isFarmable(1, 0)).toBe(true);
    expect(sim.grid.isFarmable(2, 0)).toBe(true);
    expect(sim.grid.isFarmable(3, 0)).toBe(true);

    // Till & plant on (1,0), leave (0,0) and (2,0) empty
    expect(sim.performPlotAction(1, 0, 'hoe').ok).toBe(true);
    expect(sim.performPlotAction(1, 0, 'seed').ok).toBe(true);
    expect(sim.performPlotAction(2, 0, 'hoe').ok).toBe(true);

    // Right-drag remove across (0,0)..(2,0): removes starter (0,0) & tilled empty (2,0), skips planted (1,0)
    const removeRes = sim.applyZoneRect(0, 0, 2, 0, 'remove');
    expect(removeRes.changed).toBe(2);
    expect(removeRes.skippedCrops).toBe(1);
    expect(sim.grid.isFarmable(0, 0)).toBe(false);
    expect(sim.grid.isFarmable(1, 0)).toBe(true);
    expect(sim.grid.isFarmable(2, 0)).toBe(false);
    expect(sim.grid.isFarmable(3, 0)).toBe(true);
    expect(sim.grid.getZonedCount()).toBe(2);

    // Save & reload preserves custom zones and does NOT re-add removed starter (0,0)
    const snap = sim.toSnapshot();
    const restored = new FarmSimulation(
      createTestSimConfig({
        enableMonthlyQuota: false,
        zoning: { enabled: true, allowedFloorGids: [1], maxZonedTiles: 4 },
      }),
    );
    restored.loadSnapshot(snap);
    restored.bindFarmableGrid(4, 4, starterMask);
    restored.bindZoneableMask(4, 4, zoneableMask);
    expect(restored.grid.getZonedCount()).toBe(2);
    expect(restored.grid.isFarmable(0, 0)).toBe(false);
    expect(restored.grid.isFarmable(1, 0)).toBe(true);
    expect(restored.grid.getPlot(1, 0)?.cropId).toBe('onion');
    expect(restored.grid.isFarmable(3, 0)).toBe(true);
  });

  it('defaults to hoe and rejects smart tool when enableSmartTool is false', () => {
    const sim = new FarmSimulation(createTestSimConfig({ enableSmartTool: false }));
    expect(sim.isSmartToolEnabled()).toBe(false);
    expect(sim.getDefaultTool()).toBe('hoe');
    expect(sim.getActiveTool()).toBe('hoe');

    sim.setActiveTool('water');
    expect(sim.getActiveTool()).toBe('water');
    sim.setActiveTool('smart');
    expect(sim.getActiveTool()).toBe('hoe');

    // Loading a legacy snapshot that saved activeTool='smart' normalizes to 'hoe'
    const legacySnap = { ...sim.toSnapshot(), activeTool: 'smart' as const };
    sim.loadSnapshot(legacySnap);
    expect(sim.getActiveTool()).toBe('hoe');
  });

  it('supports 32-slot tools-as-items, direct seed planting from active slot, bag-full guards, and slot roundtrip', () => {
    const multiCrops: Record<string, CropDefinition> = {
      ...TEST_CROPS,
      tomato: {
        id: 'tomato',
        nameKey: 'crop_tomato',
        seedItemId: 'tomato_seed',
        seedNameKey: 'seed_tomato',
        produceItemId: 'tomato_produce',
        seedCost: 15,
        minSellPrice: 25,
        baseSellPrice: 35,
        maxSellPrice: 50,
        growthDays: 2,
        harvestYield: 1,
      },
    };

    const sim = new FarmSimulation(
      createTestSimConfig({
        enableSmartTool: false,
        enableMonthlyQuota: false,
        zoning: { enabled: true, allowedFloorGids: [1] },
        inventory: { slots: 32, hotbarSlots: 8, defaultMaxStack: 99 },
        crops: multiCrops,
        items: {
          tool_hoe: { id: 'tool_hoe', nameKey: 'tool_hoe', category: 'tool', toolKind: 'hoe', locked: true },
          tool_water: { id: 'tool_water', nameKey: 'tool_water', category: 'tool', toolKind: 'water', locked: true },
          tool_harvest: { id: 'tool_harvest', nameKey: 'tool_harvest', category: 'tool', toolKind: 'harvest', locked: true },
          onion_seed: { id: 'onion_seed', nameKey: 'seed_onion', category: 'seed', cropId: 'onion' },
          onion_produce: { id: 'onion_produce', nameKey: 'crop_onion', category: 'produce' },
          tomato_seed: { id: 'tomato_seed', nameKey: 'seed_tomato', category: 'seed', cropId: 'tomato' },
          tomato_produce: { id: 'tomato_produce', nameKey: 'crop_tomato', category: 'produce' },
        },
        startingSlots: [
          { slot: 0, itemId: 'tool_hoe', quantity: 1 },
          { slot: 1, itemId: 'tool_water', quantity: 1 },
          { slot: 2, itemId: 'tool_harvest', quantity: 1 },
          { slot: 3, itemId: 'onion_seed', quantity: 1 },
          { slot: 4, itemId: 'tomato_seed', quantity: 2 },
        ],
      }),
    );

    const mask = new Uint8Array(4 * 4);
    mask[0] = 1; // (0,0)
    mask[1] = 1; // (1,0)
    sim.bindFarmableGrid(4, 4, mask);

    // Slot 0 = Hoe
    expect(sim.getActiveSlotIndex()).toBe(0);
    expect(sim.performPlotAction(0, 0).action).toBe('hoe');
    expect(sim.performPlotAction(1, 0).action).toBe('hoe');

    // Slot 3 = Onion Seed x1 -> plants onion and empties slot 3
    expect(sim.setActiveSlotIndex(3)).toBe(true);
    const plantOnion = sim.performPlotAction(0, 0);
    expect(plantOnion.ok).toBe(true);
    expect(plantOnion.action).toBe('seed');
    expect(plantOnion.itemId).toBe('onion_seed');
    expect(sim.grid.getPlot(0, 0)?.cropId).toBe('onion');
    expect(sim.bag.getSlot(3)).toBeNull();

    // Selecting empty slot 3 does nothing
    expect(sim.performPlotAction(1, 0)).toEqual({ ok: false, reason: 'nothing_to_do' });

    // Slot 4 = Tomato Seed x2 -> directly plants tomato without any modal crop switcher
    expect(sim.setActiveSlotIndex(4)).toBe(true);
    const plantTomato = sim.performPlotAction(1, 0);
    expect(plantTomato.ok).toBe(true);
    expect(plantTomato.itemId).toBe('tomato_seed');
    expect(sim.grid.getPlot(1, 0)?.cropId).toBe('tomato');
    expect(sim.bag.getSlot(4)).toEqual({ itemId: 'tomato_seed', quantity: 1 });

    // Zone mode toggles independently of hotbar slots and exits when selecting a slot
    expect(sim.toggleZoneMode()).toBe(true);
    expect(sim.isZoneMode()).toBe(true);
    expect(sim.getActiveTool()).toBe('zone');
    sim.setActiveSlotIndex(1); // Water
    expect(sim.isZoneMode()).toBe(false);
    expect(sim.performPlotAction(0, 0).action).toBe('water');
    expect(sim.performPlotAction(1, 0).action).toBe('water');

    // Grow to maturity
    sim.endDay();
    sim.performPlotAction(0, 0);
    sim.performPlotAction(1, 0);
    sim.endDay();

    // Fill every empty bag slot with tomato_seed stacks to test inventory_full protection
    for (let i = 0; i < 32; i += 1) {
      if (!sim.bag.getSlot(i)) {
        sim.bag.setSlot(i, { itemId: 'tomato_seed', quantity: 99 });
      }
    }
    expect(sim.buySeeds('onion', 1).reason).toBe('inventory_full');

    sim.setActiveSlotIndex(2); // Harvest sickle
    expect(sim.performPlotAction(0, 0)).toEqual({ ok: false, reason: 'inventory_full' });
    expect(sim.grid.getPlot(0, 0)?.cropId).toBe('onion'); // Crop preserved on full bag

    // Clear slot 10 and harvest succeeds
    sim.bag.setSlot(10, null);
    expect(sim.performPlotAction(0, 0).action).toBe('harvest');
    expect(sim.bag.getSlot(10)).toEqual({ itemId: 'onion_produce', quantity: 1 });

    // Save/load preserves exact slot layout & active slot index
    const snap = sim.toSnapshot();
    const restored = new FarmSimulation(sim.config);
    restored.bindFarmableGrid(4, 4, mask);
    restored.loadSnapshot(snap);
    expect(restored.getActiveSlotIndex()).toBe(2);
    expect(restored.bag.getSlot(10)).toEqual({ itemId: 'onion_produce', quantity: 1 });
    expect(restored.bag.getSlot(4)).toEqual({ itemId: 'tomato_seed', quantity: 1 });
  });

  it('tracks health damage, healing, end-of-day refill, and snapshot roundtrip', () => {
    const sim = new FarmSimulation(
      createTestSimConfig({ enableMonthlyQuota: false, maxHealth: 100, startingHealth: 80 }),
    );
    expect(sim.getMaxHealth()).toBe(100);
    expect(sim.getHealth()).toBe(80);

    expect(sim.takeDamage(35)).toBe(45);
    expect(sim.heal(15)).toBe(60);
    expect(sim.heal(999)).toBe(100);
    expect(sim.takeDamage(250)).toBe(0);

    sim.heal(55);
    const snap = sim.toSnapshot();
    const restored = new FarmSimulation(createTestSimConfig({ enableMonthlyQuota: false }));
    restored.loadSnapshot(snap);
    expect(restored.getHealth()).toBe(55);

    sim.endDay();
    expect(sim.getHealth()).toBe(100);
  });

  it('blocks walking/zoning on weeds & obstacles and supports Pickaxe durability breaking and snapshot roundtrip', () => {
    const cfg = createTestSimConfig({
      enableMonthlyQuota: false,
      zoning: { enabled: true, allowedFloorGids: [1] },
      inventory: { slots: 32, hotbarSlots: 8, defaultMaxStack: 99 },
      obstaclePalette: ['bush_01', 'rock_01'],
      obstacles: {
        bush_01: {
          id: 'bush_01',
          nameKey: 'obs_bush',
          modelUrl: '/assets/models/bush_01.glb',
          maxHp: 30,
          damagePerHit: 10,
          staminaCost: 2,
          requiredTool: 'pickaxe',
        },
        rock_01: {
          id: 'rock_01',
          nameKey: 'obs_rock',
          modelUrl: '/assets/models/rock_01.glb',
          maxHp: 20,
          damagePerHit: 10,
          staminaCost: 3,
          requiredTool: 'pickaxe',
        },
      },
      items: {
        tool_hoe: { id: 'tool_hoe', nameKey: 'tool_hoe', category: 'tool', toolKind: 'hoe', locked: true },
        tool_pickaxe: { id: 'tool_pickaxe', nameKey: 'tool_pickaxe', category: 'tool', toolKind: 'pickaxe', locked: true },
        onion_seed: { id: 'onion_seed', nameKey: 'seed_onion', category: 'seed', cropId: 'onion' },
      },
      startingSlots: [
        { slot: 0, itemId: 'tool_hoe', quantity: 1 },
        { slot: 1, itemId: 'tool_pickaxe', quantity: 1 },
        { slot: 2, itemId: 'onion_seed', quantity: 4 },
      ],
    });

    const sim = new FarmSimulation(cfg);
    const zoneable = new Uint8Array(16).fill(1);
    sim.bindZoneableMask(4, 4, zoneable);

    // Weed at (1, 1), rock_01 at (2, 1), bush_01 at (3, 1)
    const weeds = new Uint8Array(16);
    weeds[1 * 4 + 1] = 2;
    sim.bindInitialWeeds(4, 4, weeds);

    const obstacles = new Uint8Array(16);
    obstacles[1 * 4 + 2] = 2; // rock_01 (20 HP)
    obstacles[1 * 4 + 3] = 1; // bush_01 (30 HP)
    sim.bindInitialObstacles(4, 4, obstacles);

    // Weeds are walkable, whereas 3D obstacles block walking
    expect(sim.isTileWalkBlocked(0, 1)).toBe(false);
    expect(sim.isTileWalkBlocked(1, 1)).toBe(false);
    expect(sim.isTileWalkBlocked(2, 1)).toBe(true);

    // Zoning row 1 skips weed & obstacle tiles
    const zRes = sim.applyZoneRect(0, 1, 3, 1, 'add');
    expect(zRes.changed).toBe(1);
    expect(zRes.skippedBlocked).toBe(3);
    expect(sim.grid.isFarmable(0, 1)).toBe(true);
    expect(sim.grid.isFarmable(1, 1)).toBe(false);
    expect(sim.grid.isFarmable(2, 1)).toBe(false);

    // Clear weed with Hoe -> unblocks walking and allows zoning
    sim.setActiveSlotIndex(0);
    expect(sim.performPlotAction(1, 1).action).toBe('clear_weed');
    expect(sim.isTileWalkBlocked(1, 1)).toBe(false);
    expect(sim.applyZoneRect(1, 1, 1, 1, 'add').changed).toBe(1);

    // Wrong tool (Hoe & Seeds) on rock returns wrong_tool without damaging or spending seeds
    const wrongHoe = sim.performPlotAction(2, 1);
    expect(wrongHoe.ok).toBe(false);
    expect(wrongHoe.reason).toBe('wrong_tool');
    expect(wrongHoe.requiredTool).toBe('pickaxe');

    sim.setActiveSlotIndex(2);
    expect(sim.performPlotAction(2, 1).reason).toBe('wrong_tool');
    expect(sim.bag.getSlot(2)?.quantity).toBe(4);

    // Switch to Pickaxe (slot 1): 1st hit damages bush_01 (30 -> 20 HP), stays walk-blocked
    sim.setActiveSlotIndex(1);
    const staminaBefore = sim.getStamina();
    const hit1 = sim.performPlotAction(3, 1);
    expect(hit1.ok).toBe(true);
    expect(hit1.action).toBe('hit_obstacle');
    expect(hit1.hp).toBe(20);
    expect(hit1.maxHp).toBe(30);
    expect(sim.getStamina()).toBe(staminaBefore - 2);
    expect(sim.isTileWalkBlocked(3, 1)).toBe(true);

    // Snapshot preserves partially damaged obstacles and obstaclesCleared count
    const hitRock = sim.performPlotAction(2, 1);
    expect(hitRock.hp).toBe(10);
    const breakRock = sim.performPlotAction(2, 1);
    expect(breakRock.ok).toBe(true);
    expect(breakRock.action).toBe('break_obstacle');
    expect(breakRock.hp).toBe(0);
    expect(sim.getObstaclesCleared()).toBe(1);
    expect(sim.isTileWalkBlocked(2, 1)).toBe(false);
    expect(sim.applyZoneRect(2, 1, 2, 1, 'add').changed).toBe(1);

    const snap = sim.toSnapshot();
    const restored = new FarmSimulation(cfg);
    restored.bindZoneableMask(4, 4, zoneable);
    restored.loadSnapshot(snap);
    expect(restored.getObstaclesCleared()).toBe(1);
    expect(restored.isTileWalkBlocked(2, 1)).toBe(false);
    expect(restored.isTileWalkBlocked(3, 1)).toBe(true);
    expect(restored.grid.getObstacle(3, 1)?.hp).toBe(20);
  });

  it('limits hover reticle targetability to player reach in direct_action mode while allowing full-map hover in point_and_click', () => {
    const sim = new FarmSimulation(
      createTestSimConfig({
        enableMonthlyQuota: false,
        obstaclePalette: ['rock_01'],
        obstacles: {
          rock_01: {
            id: 'rock_01',
            nameKey: 'obs_rock',
            modelUrl: '/assets/models/rock_01.glb',
            maxHp: 40,
            damagePerHit: 10,
            staminaCost: 3,
            requiredTool: 'pickaxe',
          },
        },
      }),
    );

    const farmable = new Uint8Array(100);
    farmable[2 * 10 + 2] = 1;
    sim.bindFarmableGrid(10, 10, farmable);

    const weeds = new Uint8Array(100);
    weeds[8 * 10 + 8] = 1;
    sim.bindInitialWeeds(10, 10, weeds);

    const obstacles = new Uint8Array(100);
    obstacles[2 * 10 + 3] = 1;
    sim.bindInitialObstacles(10, 10, obstacles);

    const playerPos = { x: 2.5, z: 2.5 };

    expect(getTileActionReach('direct_action')).toBe(DIRECT_ACTION_TILE_REACH);
    expect(getTileActionReach('point_and_click')).toBe(POINT_AND_CLICK_TILE_REACH);

    // Within reach in direct_action (own tile & adjacent obstacle)
    expect(isTileWithinReach(2, 2, playerPos, DIRECT_ACTION_TILE_REACH)).toBe(true);
    expect(canHoverTargetTile(sim.grid, 2, 2, playerPos, 'direct_action')).toBe(true);
    expect(canHoverTargetTile(sim.grid, 3, 2, playerPos, 'direct_action')).toBe(true);

    // Out of reach in direct_action (far-away weed cannot be highlighted)
    expect(isTileWithinReach(8, 8, playerPos, DIRECT_ACTION_TILE_REACH)).toBe(false);
    expect(canHoverTargetTile(sim.grid, 8, 8, playerPos, 'direct_action')).toBe(false);

    // Non-targetable empty grass tile within reach cannot be highlighted either
    expect(canHoverTargetTile(sim.grid, 2, 3, playerPos, 'direct_action')).toBe(false);

    // In point_and_click mode, far-away targetable tiles remain hoverable (click walks to them)
    expect(canHoverTargetTile(sim.grid, 8, 8, playerPos, 'point_and_click')).toBe(true);

    // Missing player position blocks direct_action hover safely
    expect(canHoverTargetTile(sim.grid, 2, 2, null, 'direct_action')).toBe(false);
  });
});
