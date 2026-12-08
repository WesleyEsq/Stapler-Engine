import type {
  CropDefinition,
  CropStageKind,
  FarmPlotState,
  FarmToolKind,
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

/**
 * Pure grid state for farmable tiles: tilling, planting, watering, harvesting,
 * and overnight crop growth on watered plots.
 */
export class FarmGrid {
  private readonly crops: Record<string, CropDefinition>;
  private readonly farmableKeys = new Set<string>();
  private readonly plots = new Map<string, FarmPlotState>();
  private readonly weeds = new Map<string, WeedTileState>();
  private weedsInitialized = false;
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
   * when reloading or re-entering the same farm layout.
   */
  bindLayout(width: number, height: number, farmableTiles: Uint8Array): void {
    this.width = width;
    this.height = height;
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
  ): Exclude<FarmToolKind, 'smart'> | null {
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

  clear(): void {
    for (const plot of this.plots.values()) {
      plot.soil = 'untilled';
      plot.watered = false;
      plot.cropId = null;
      plot.growthDays = 0;
    }
    this.weeds.clear();
    this.weedsInitialized = false;
  }

  toSnapshot(): FarmPlotState[] {
    return Array.from(this.plots.values()).map((p) => ({ ...p }));
  }

  toWeedSnapshot(): WeedTileState[] {
    return this.getAllWeeds();
  }

  loadSnapshot(
    savedPlots: readonly FarmPlotState[],
    savedWeeds?: readonly WeedTileState[],
  ): void {
    this.clear();
    for (const p of savedPlots) {
      const key = plotKey(p.col, p.row);
      this.plots.set(key, {
        col: p.col,
        row: p.row,
        soil: p.soil === 'tilled' ? 'tilled' : 'untilled',
        watered: Boolean(p.watered),
        cropId: p.cropId && this.crops[p.cropId] ? p.cropId : null,
        growthDays: Math.max(0, Math.floor(p.growthDays)),
      });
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
  }
}
