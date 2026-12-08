import type {
  CropDefinition,
  CropStageKind,
  FarmPlotState,
  FarmToolKind,
  ObstacleDefinition,
  ObstacleTileState,
  WeedTileState,
} from '../types/contracts';

export type FarmPlotMutationReason =
  | 'not_farmable'
  | 'already_tilled'
  | 'not_tilled'
  | 'already_planted'
  | 'empty_plot'
  | 'already_watered'
  | 'not_mature'
  | 'unknown_crop'
  | 'no_weed'
  | 'nothing_to_do';

export interface FarmPlotMutationResult {
  ok: boolean;
  reason?: FarmPlotMutationReason;
  cropId?: string;
  harvestYield?: number;
}

export function plotKey(col: number, row: number): string {
  return `${col},${row}`;
}

export interface ZoneRectResult {
  changed: number;
  skippedCrops: number;
  skippedBlocked: number;
  capped: boolean;
}

/**
 * Pure grid state for farmable tiles: dynamic land zoning, tilling, planting,
 * watering, harvesting, clearable weeds, and overnight crop growth.
 */
export class FarmGrid {
  private readonly crops: Record<string, CropDefinition>;
  private readonly farmableKeys = new Set<string>();
  private readonly zoneableKeys = new Set<string>();
  private readonly plots = new Map<string, FarmPlotState>();
  private readonly weeds = new Map<string, WeedTileState>();
  private readonly obstacles = new Map<string, ObstacleTileState>();
  private plotsInitialized = false;
  private weedsInitialized = false;
  private obstaclesInitialized = false;
  private width = 0;
  private height = 0;

  constructor(
    crops: Record<string, CropDefinition>,
    width = 0,
    height = 0,
    farmableTiles?: Uint8Array,
  ) {
    this.crops = crops;
    if (width > 0 && height > 0 && farmableTiles) {
      this.bindLayout(width, height, farmableTiles);
    }
  }

  getWidth(): number {
    return this.width;
  }

  getHeight(): number {
    return this.height;
  }

  /**
   * Binds a map's `farmable` tile mask while preserving existing plot states
   * when reloading or re-entering the same farm layout. When `preserveDynamicZones`
   * is true and zones were already initialized (e.g. from a save or gameplay),
   * existing designated plots are preserved instead of overwritten.
   */
  bindLayout(
    width: number,
    height: number,
    farmableTiles: Uint8Array,
    preserveDynamicZones = false,
  ): void {
    this.width = width;
    this.height = height;
    if (preserveDynamicZones && this.plotsInitialized) {
      return;
    }
    this.farmableKeys.clear();

    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        if ((farmableTiles[row * width + col] ?? 0) !== 0) {
          const key = plotKey(col, row);
          this.farmableKeys.add(key);
          if (!this.plots.has(key)) {
            this.plots.set(key, {
              col,
              row,
              soil: 'untilled',
              watered: false,
              cropId: null,
              growthDays: 0,
            });
          }
        }
      }
    }
    this.plotsInitialized = true;
  }

  /** Binds the mask of tiles eligible to be zoned as arable farmland. */
  bindZoneableMask(width: number, height: number, zoneableTiles: Uint8Array): void {
    this.width = width;
    this.height = height;
    this.zoneableKeys.clear();
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        if ((zoneableTiles[row * width + col] ?? 0) !== 0) {
          this.zoneableKeys.add(plotKey(col, row));
        }
      }
    }
  }

  isZoneable(col: number, row: number): boolean {
    if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
    return this.zoneableKeys.has(plotKey(col, row));
  }

  getZonedCount(): number {
    return this.farmableKeys.size;
  }

  designatePlot(col: number, row: number, maxPlots?: number): boolean {
    if (!this.isZoneable(col, row)) return false;
    const key = plotKey(col, row);
    if (this.farmableKeys.has(key)) return false;
    if (this.weeds.has(key) || this.obstacles.has(key)) return false;
    if (maxPlots !== undefined && this.farmableKeys.size >= maxPlots) return false;
    this.farmableKeys.add(key);
    this.plots.set(key, {
      col,
      row,
      soil: 'untilled',
      watered: false,
      cropId: null,
      growthDays: 0,
    });
    this.plotsInitialized = true;
    return true;
  }

  undesignatePlot(col: number, row: number): 'removed' | 'has_crop' | 'noop' {
    const key = plotKey(col, row);
    if (!this.farmableKeys.has(key)) return 'noop';
    const plot = this.plots.get(key);
    if (plot?.cropId) return 'has_crop';
    this.farmableKeys.delete(key);
    this.plots.delete(key);
    this.plotsInitialized = true;
    return 'removed';
  }

  applyZoneRect(
    col0: number,
    row0: number,
    col1: number,
    row1: number,
    mode: 'add' | 'remove',
    maxPlots?: number,
  ): ZoneRectResult {
    const minC = Math.min(Math.floor(col0), Math.floor(col1));
    const maxC = Math.max(Math.floor(col0), Math.floor(col1));
    const minR = Math.min(Math.floor(row0), Math.floor(row1));
    const maxR = Math.max(Math.floor(row0), Math.floor(row1));

    let changed = 0;
    let skippedCrops = 0;
    let skippedBlocked = 0;
    let capped = false;

    for (let r = minR; r <= maxR; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        if (mode === 'add') {
          if (this.hasWeed(c, r) || this.hasObstacle(c, r)) {
            if (this.isZoneable(c, r) && !this.farmableKeys.has(plotKey(c, r))) {
              skippedBlocked += 1;
            }
            continue;
          }
          if (maxPlots !== undefined && this.farmableKeys.size >= maxPlots) {
            if (this.isZoneable(c, r) && !this.farmableKeys.has(plotKey(c, r))) {
              capped = true;
            }
            continue;
          }
          if (this.designatePlot(c, r, maxPlots)) {
            changed += 1;
          }
        } else {
          const res = this.undesignatePlot(c, r);
          if (res === 'removed') {
            changed += 1;
          } else if (res === 'has_crop') {
            skippedCrops += 1;
          }
        }
      }
    }

    return { changed, skippedCrops, skippedBlocked, capped };
  }

  isFarmable(col: number, row: number): boolean {
    if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
    return this.farmableKeys.has(plotKey(col, row));
  }

  /**
   * Seeds initial weeds from a Tiled `weeds` layer once per run (preserving
   * cleared state when re-entering or loading a saved snapshot).
   */
  bindInitialWeeds(width: number, height: number, initialWeeds: Uint8Array, force = false): void {
    if (this.weedsInitialized && !force) return;
    this.weeds.clear();
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const variant = initialWeeds[row * width + col] ?? 0;
        if (variant > 0) {
          this.weeds.set(plotKey(col, row), { col, row, variant });
        }
      }
    }
    this.weedsInitialized = true;
  }

  hasWeed(col: number, row: number): boolean {
    if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
    return this.weeds.has(plotKey(col, row));
  }

  getWeed(col: number, row: number): WeedTileState | null {
    const w = this.weeds.get(plotKey(col, row));
    return w ? { ...w } : null;
  }

  getAllWeeds(): WeedTileState[] {
    return Array.from(this.weeds.values()).map((w) => ({ ...w }));
  }

  getWeedCount(): number {
    return this.weeds.size;
  }

  clearWeed(col: number, row: number): FarmPlotMutationResult {
    const key = plotKey(col, row);
    if (!this.weeds.has(key)) {
      return { ok: false, reason: 'no_weed' };
    }
    this.weeds.delete(key);
    return { ok: true };
  }

  /**
   * Seeds initial destructible 3D obstacles from a Tiled `obstacles` layer once
   * per run using `obstaclePalette` (1-indexed -> obstacleId).
   */
  bindInitialObstacles(
    width: number,
    height: number,
    initialObstacles: Uint8Array,
    obstaclePalette: readonly string[],
    defs: Record<string, ObstacleDefinition>,
    force = false,
  ): void {
    if (this.obstaclesInitialized && !force) return;
    this.obstacles.clear();
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const index = initialObstacles[row * width + col] ?? 0;
        if (index <= 0) continue;
        const obstacleId = obstaclePalette[index - 1];
        const def = obstacleId ? defs[obstacleId] : undefined;
        if (!obstacleId || !def) continue;
        const maxHp = Math.max(1, Math.floor(def.maxHp));
        this.obstacles.set(plotKey(col, row), {
          col,
          row,
          obstacleId,
          hp: maxHp,
          maxHp,
        });
      }
    }
    this.obstaclesInitialized = true;
  }

  hasObstacle(col: number, row: number): boolean {
    if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
    return this.obstacles.has(plotKey(col, row));
  }

  getObstacle(col: number, row: number): ObstacleTileState | null {
    const o = this.obstacles.get(plotKey(col, row));
    return o ? { ...o } : null;
  }

  getAllObstacles(): ObstacleTileState[] {
    return Array.from(this.obstacles.values()).map((o) => ({ ...o }));
  }

  getObstacleCount(): number {
    return this.obstacles.size;
  }

  /** Applies damage to an obstacle tile; deletes it and returns `broken: true` at 0 HP. */
  damageObstacle(
    col: number,
    row: number,
    damage: number,
  ): { ok: true; broken: boolean; state: ObstacleTileState } | { ok: false } {
    const key = plotKey(col, row);
    const existing = this.obstacles.get(key);
    if (!existing) return { ok: false };
    const nextHp = Math.max(0, existing.hp - Math.max(1, Math.floor(damage)));
    const nextState: ObstacleTileState = { ...existing, hp: nextHp };
    if (nextHp <= 0) {
      this.obstacles.delete(key);
      return { ok: true, broken: true, state: nextState };
    }
    this.obstacles.set(key, nextState);
    return { ok: true, broken: false, state: nextState };
  }

  isTileWalkBlocked(col: number, row: number): boolean {
    return this.hasObstacle(col, row);
  }

  getPlot(col: number, row: number): FarmPlotState | null {
    const key = plotKey(col, row);
    if (!this.farmableKeys.has(key)) return null;
    return this.plots.get(key) ?? null;
  }

  getAllPlots(): FarmPlotState[] {
    const list: FarmPlotState[] = [];
    for (const key of this.farmableKeys) {
      const plot = this.plots.get(key);
      if (plot) list.push({ ...plot });
    }
    return list;
  }

  getCropStage(plot: Pick<FarmPlotState, 'cropId' | 'growthDays'>): CropStageKind {
    if (!plot.cropId) return 'empty';
    const def = this.crops[plot.cropId];
    if (!def) return 'empty';
    if (plot.growthDays >= def.growthDays) return 'mature';
    if (plot.growthDays <= 0) return 'seed';
    const progress = plot.growthDays / def.growthDays;
    return progress >= 0.5 ? 'growing' : 'sprout';
  }

  isMature(plot: Pick<FarmPlotState, 'cropId' | 'growthDays'>): boolean {
    return this.getCropStage(plot) === 'mature';
  }

  /**
   * Resolves the intuitive next action for the `'smart'` tool based on plot state.
   */
  resolveSmartAction(
    col: number,
    row: number,
    hasSeeds: boolean,
  ): Exclude<FarmToolKind, 'smart' | 'zone'> | null {
    const plot = this.getPlot(col, row);
    if (!plot) return null;
    if (plot.soil === 'untilled') return 'hoe';
    if (!plot.cropId) return hasSeeds ? 'seed' : null;
    if (this.isMature(plot)) return 'harvest';
    if (!plot.watered) return 'water';
    return null;
  }

  till(col: number, row: number): FarmPlotMutationResult {
    const plot = this.getPlot(col, row);
    if (!plot) return { ok: false, reason: 'not_farmable' };
    if (plot.soil === 'tilled') return { ok: false, reason: 'already_tilled' };
    plot.soil = 'tilled';
    return { ok: true };
  }

  plant(col: number, row: number, cropId: string): FarmPlotMutationResult {
    const plot = this.getPlot(col, row);
    if (!plot) return { ok: false, reason: 'not_farmable' };
    if (!this.crops[cropId]) return { ok: false, reason: 'unknown_crop' };
    if (plot.soil !== 'tilled') return { ok: false, reason: 'not_tilled' };
    if (plot.cropId !== null) return { ok: false, reason: 'already_planted' };
    plot.cropId = cropId;
    plot.growthDays = 0;
    return { ok: true, cropId };
  }

  water(col: number, row: number): FarmPlotMutationResult {
    const plot = this.getPlot(col, row);
    if (!plot) return { ok: false, reason: 'not_farmable' };
    if (plot.soil !== 'tilled') return { ok: false, reason: 'not_tilled' };
    if (plot.watered) return { ok: false, reason: 'already_watered' };
    plot.watered = true;
    return { ok: true };
  }

  harvest(col: number, row: number): FarmPlotMutationResult {
    const plot = this.getPlot(col, row);
    if (!plot) return { ok: false, reason: 'not_farmable' };
    if (!plot.cropId) return { ok: false, reason: 'empty_plot' };
    const def = this.crops[plot.cropId];
    if (!def) return { ok: false, reason: 'unknown_crop' };
    if (plot.growthDays < def.growthDays) return { ok: false, reason: 'not_mature' };

    const harvestedCropId = plot.cropId;
    plot.cropId = null;
    plot.growthDays = 0;
    return { ok: true, cropId: harvestedCropId, harvestYield: def.harvestYield };
  }

  /**
   * Advances overnight crop growth for every planted plot that was watered,
   * then resets watered state for the new morning. Returns count of crops grown.
   */
  advanceDay(): number {
    let grownCount = 0;
    for (const plot of this.plots.values()) {
      if (plot.cropId && plot.watered) {
        const def = this.crops[plot.cropId];
        if (def && plot.growthDays < def.growthDays) {
          plot.growthDays += 1;
          grownCount += 1;
        }
      }
      plot.watered = false;
    }
    return grownCount;
  }

  clear(clearZonedKeys = false): void {
    if (clearZonedKeys) {
      this.farmableKeys.clear();
      this.plots.clear();
      this.plotsInitialized = false;
    } else {
      for (const plot of this.plots.values()) {
        plot.soil = 'untilled';
        plot.watered = false;
        plot.cropId = null;
        plot.growthDays = 0;
      }
    }
    this.weeds.clear();
    this.weedsInitialized = false;
    this.obstacles.clear();
    this.obstaclesInitialized = false;
  }

  toSnapshot(): FarmPlotState[] {
    return this.getAllPlots();
  }

  toWeedSnapshot(): WeedTileState[] {
    return this.getAllWeeds();
  }

  toObstacleSnapshot(): ObstacleTileState[] {
    return this.getAllObstacles();
  }

  loadSnapshot(
    savedPlots: readonly FarmPlotState[],
    savedWeeds?: readonly WeedTileState[],
    restoreDynamicZones = false,
    savedObstacles?: readonly ObstacleTileState[],
  ): void {
    this.clear(restoreDynamicZones);
    for (const p of savedPlots) {
      const key = plotKey(p.col, p.row);
      if (restoreDynamicZones) {
        this.farmableKeys.add(key);
      }
      this.plots.set(key, {
        col: p.col,
        row: p.row,
        soil: p.soil === 'tilled' ? 'tilled' : 'untilled',
        watered: Boolean(p.watered),
        cropId: p.cropId && this.crops[p.cropId] ? p.cropId : null,
        growthDays: Math.max(0, Math.floor(p.growthDays)),
      });
    }
    if (restoreDynamicZones) {
      this.plotsInitialized = true;
    }
    if (savedWeeds !== undefined) {
      this.weeds.clear();
      for (const w of savedWeeds) {
        if (Number.isInteger(w.col) && Number.isInteger(w.row) && w.variant > 0) {
          this.weeds.set(plotKey(w.col, w.row), {
            col: w.col,
            row: w.row,
            variant: Math.floor(w.variant),
          });
        }
      }
      this.weedsInitialized = true;
    }
    if (savedObstacles !== undefined) {
      this.obstacles.clear();
      for (const o of savedObstacles) {
        if (Number.isInteger(o.col) && Number.isInteger(o.row) && o.hp > 0 && o.maxHp > 0 && o.obstacleId) {
          this.obstacles.set(plotKey(o.col, o.row), {
            col: o.col,
            row: o.row,
            obstacleId: o.obstacleId,
            hp: Math.floor(o.hp),
            maxHp: Math.floor(o.maxHp),
          });
        }
      }
      this.obstaclesInitialized = true;
    }
  }
}
