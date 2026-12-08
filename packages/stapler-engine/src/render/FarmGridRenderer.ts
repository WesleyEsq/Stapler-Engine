import * as THREE from 'three';
import type { AssetManager } from '../core/AssetManager';
import type {
  CropDefinition,
  CropStageKind,
  FarmToolKind,
  ObstacleDefinition,
  SpriteAnimationSpec,
} from '../types/contracts';
import type { PropLoader } from './PropLoader';
import type { SvgTextureLoader } from './SvgTextureLoader';
import type { FarmGrid } from '../simulation/FarmGrid';
import { plotKey } from '../simulation/FarmGrid';

export interface FarmGridRendererOptions {
  assets: AssetManager;
  svgLoader: SvgTextureLoader;
  propLoader?: PropLoader;
  sprites: Record<string, SpriteAnimationSpec>;
  crops: Record<string, CropDefinition>;
  obstacles?: Record<string, ObstacleDefinition>;
  weedSpriteId?: string;
}

interface PlotVisual {
  soilMesh: THREE.Mesh;
  cropMesh: THREE.Mesh | null;
  cropTexture: THREE.Texture | null;
  stageIndex: number;
  isMature: boolean;
}

interface WeedVisual {
  mesh: THREE.Mesh;
  phase: number;
  variant: number;
}

interface ObstacleVisual {
  holder: THREE.Group;
  modelRoot: THREE.Object3D;
  baseScale: number;
  barGroup: THREE.Group;
  fillMesh: THREE.Mesh;
  obstacleId: string;
  hp: number;
  maxHp: number;
  hitTimer: number;
}

const STAGE_FRAME_INDEX: Record<CropStageKind, number> = {
  empty: -1,
  seed: 0,
  sprout: 1,
  growing: 2,
  mature: 3,
};

const DEFAULT_STAGE_COLORS: [string, string, string, string] = [
  '#c8b17b',
  '#8bcf58',
  '#56a83c',
  '#f0cf7b',
];

/**
 * Renders 3D farmable soil tiles, standing pixel-art or fallback crop cutouts
 * (with synchronized shadow depth silhouettes), and a hover/target tile reticle.
 * All geometries, materials, and cloned textures register under `'scene'` scope
 * in `AssetManager` for deterministic cleanup on room transitions.
 */
export class FarmGridRenderer {
  readonly group = new THREE.Group();

  private readonly assets: AssetManager;
  private readonly svgLoader: SvgTextureLoader;
  private readonly propLoader?: PropLoader;
  private readonly sprites: Record<string, SpriteAnimationSpec>;
  private readonly crops: Record<string, CropDefinition>;
  private readonly obstacleDefs: Record<string, ObstacleDefinition>;
  private readonly weedSpriteId?: string;

  private readonly soilGeo: THREE.PlaneGeometry;
  private readonly untilledMat: THREE.MeshStandardMaterial;
  private readonly tilledMat: THREE.MeshStandardMaterial;
  private readonly wateredMat: THREE.MeshStandardMaterial;
  private readonly hoverReticle: THREE.Mesh;
  private readonly cropGeo: THREE.PlaneGeometry;
  private readonly weedGeo: THREE.PlaneGeometry;
  private readonly hpBarFrameGeo: THREE.PlaneGeometry;
  private readonly hpBarBgGeo: THREE.PlaneGeometry;
  private readonly hpBarFillGeo: THREE.PlaneGeometry;
  private readonly hpBarFrameMat: THREE.MeshBasicMaterial;
  private readonly hpBarBgMat: THREE.MeshBasicMaterial;
  private readonly hpBarFillHighMat: THREE.MeshBasicMaterial;
  private readonly hpBarFillMidMat: THREE.MeshBasicMaterial;
  private readonly hpBarFillLowMat: THREE.MeshBasicMaterial;
  private readonly zonePreviewGroup = new THREE.Group();
  private readonly zonePreviewPool: THREE.Mesh[] = [];
  private readonly zoneValidMat: THREE.MeshBasicMaterial;
  private readonly zoneInvalidMat: THREE.MeshBasicMaterial;
  private readonly zoneRemoveMat: THREE.MeshBasicMaterial;

  private readonly plots = new Map<string, PlotVisual>();
  private readonly weeds = new Map<string, WeedVisual>();
  private readonly obstacles = new Map<string, ObstacleVisual>();
  private readonly obstaclePrototypes = new Map<string, { root: THREE.Group; topY: number }>();
  private readonly cropBaseTextures = new Map<string, THREE.Texture>();
  private readonly weedVariantMaterials = new Map<
    number,
    { mat: THREE.MeshStandardMaterial; depthMat: THREE.MeshDepthMaterial }
  >();
  private weedBaseTexture: THREE.Texture | null = null;
  private hoveredKey: string | null = null;
  private activeTool: FarmToolKind | null = null;
  private bobClock = 0;

  constructor(options: FarmGridRendererOptions) {
    this.assets = options.assets;
    this.svgLoader = options.svgLoader;
    this.propLoader = options.propLoader;
    this.sprites = options.sprites;
    this.crops = options.crops;
    this.obstacleDefs = options.obstacles ?? {};
    this.weedSpriteId = options.weedSpriteId;
    this.group.name = 'stapler_farm_grid';

    this.soilGeo = new THREE.PlaneGeometry(0.92, 0.92);
    this.soilGeo.rotateX(-Math.PI / 2);

    this.untilledMat = new THREE.MeshStandardMaterial({
      color: '#798d52',
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.35,
    });
    this.tilledMat = new THREE.MeshStandardMaterial({
      color: '#6e4a2c',
      roughness: 0.95,
      metalness: 0.0,
    });
    this.wateredMat = new THREE.MeshStandardMaterial({
      color: '#3d2616',
      roughness: 0.78,
      metalness: 0.04,
    });

    const reticleGeo = new THREE.RingGeometry(0.36, 0.46, 4);
    reticleGeo.rotateZ(Math.PI / 4);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: '#ffe082',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.hoverReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.hoverReticle.position.y = 0.025;
    this.hoverReticle.visible = false;
    this.group.add(this.hoverReticle);

    this.cropGeo = new THREE.PlaneGeometry(0.95, 0.95);
    this.weedGeo = new THREE.PlaneGeometry(0.88, 0.88);
    // Anchor weeds at bottom edge so gentle breeze sway pivots cleanly from the roots
    this.weedGeo.translate(0, 0.44, 0);

    this.hpBarFrameGeo = new THREE.PlaneGeometry(0.88, 0.18);
    this.hpBarBgGeo = new THREE.PlaneGeometry(0.8, 0.12);
    this.hpBarFillGeo = new THREE.PlaneGeometry(0.76, 0.09);
    this.hpBarFrameMat = new THREE.MeshBasicMaterial({
      color: '#fff6dc',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.hpBarBgMat = new THREE.MeshBasicMaterial({
      color: '#2d1e14',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.hpBarFillHighMat = new THREE.MeshBasicMaterial({
      color: '#ffd84d',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.hpBarFillMidMat = new THREE.MeshBasicMaterial({
      color: '#ff8b2b',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.hpBarFillLowMat = new THREE.MeshBasicMaterial({
      color: '#ff4444',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.zonePreviewGroup.name = 'stapler_zone_preview';
    this.zoneValidMat = new THREE.MeshBasicMaterial({
      color: '#5cd65c',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.zoneInvalidMat = new THREE.MeshBasicMaterial({
      color: '#e8534a',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.zoneRemoveMat = new THREE.MeshBasicMaterial({
      color: '#f0943a',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.group.add(this.zonePreviewGroup);

    this.assets.registerObject3D(this.group, 'scene');
    // Ensure shared materials/geometries even if no plots exist yet are tracked
    this.assets.registerObject3D(
      new THREE.Mesh(this.soilGeo, this.untilledMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.cropGeo, this.tilledMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.hpBarFrameGeo, this.hpBarFrameMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.hpBarBgGeo, this.hpBarBgMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.hpBarFillGeo, this.hpBarFillHighMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.hpBarFillGeo, this.hpBarFillMidMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.hpBarFillGeo, this.hpBarFillLowMat),
      'scene',
    );
    this.assets.registerObject3D(
      new THREE.Mesh(this.weedGeo, this.wateredMat),
      'scene',
    );
    this.assets.registerObject3D(new THREE.Mesh(this.soilGeo, this.zoneValidMat), 'scene');
    this.assets.registerObject3D(new THREE.Mesh(this.soilGeo, this.zoneInvalidMat), 'scene');
    this.assets.registerObject3D(new THREE.Mesh(this.soilGeo, this.zoneRemoveMat), 'scene');
  }

  async preloadCropTextures(): Promise<void> {
    for (const crop of Object.values(this.crops)) {
      if (!crop.stageSpriteId) continue;
      const spec = this.sprites[crop.stageSpriteId];
      const url = spec?.pngUrl ?? spec?.svgUrl;
      if (!spec || !url) continue;
      try {
        const tex = await this.svgLoader.load(url, {
          width: spec.renderWidth,
          height: spec.renderHeight,
          scope: 'scene',
          pixelArt: spec.pixelArt ?? true,
        });
        this.cropBaseTextures.set(crop.id, tex);
      } catch (err) {
        console.warn(`[FarmGridRenderer] Failed to load stage sprite "${url}":`, err);
      }
    }

    if (this.weedSpriteId) {
      const spec = this.sprites[this.weedSpriteId];
      const url = spec?.pngUrl ?? spec?.svgUrl;
      if (spec && url) {
        try {
          this.weedBaseTexture = await this.svgLoader.load(url, {
            width: spec.renderWidth,
            height: spec.renderHeight,
            scope: 'scene',
            pixelArt: spec.pixelArt ?? true,
          });
        } catch (err) {
          console.warn(`[FarmGridRenderer] Failed to load weed sprite "${url}":`, err);
        }
      }
    }
  }

  /** Preloads 3D `.glb` prototypes for breakable farm obstacles. */
  async preloadObstacleModels(): Promise<void> {
    if (!this.propLoader) return;
    await Promise.all(
      Object.values(this.obstacleDefs).map(async (def) => {
        if (!def.modelUrl) return;
        try {
          const proto = await this.propLoader!.loadPrototype(def.modelUrl, 'scene');
          proto.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(proto);
          const topY = Number.isFinite(box.max.y) ? Math.max(0.45, box.max.y) : 0.9;
          this.obstaclePrototypes.set(def.id, { root: proto, topY });
        } catch (err) {
          console.warn(`[FarmGridRenderer] Failed to load obstacle model "${def.modelUrl}":`, err);
        }
      }),
    );
  }

  sync(grid: FarmGrid): void {
    const allPlots = grid.getAllPlots();
    const activeKeys = new Set<string>();

    for (const plot of allPlots) {
      const key = plotKey(plot.col, plot.row);
      activeKeys.add(key);

      let visual = this.plots.get(key);
      if (!visual) {
        const soilMesh = new THREE.Mesh(this.soilGeo, this.untilledMat);
        soilMesh.position.set(plot.col + 0.5, 0.015, plot.row + 0.5);
        soilMesh.receiveShadow = true;
        soilMesh.name = `farm_plot_${plot.col}_${plot.row}`;
        this.group.add(soilMesh);

        visual = {
          soilMesh,
          cropMesh: null,
          cropTexture: null,
          stageIndex: -1,
          isMature: false,
        };
        this.plots.set(key, visual);
      }

      visual.soilMesh.visible = true;
      if (plot.soil === 'untilled') {
        visual.soilMesh.material = this.untilledMat;
      } else if (plot.watered) {
        visual.soilMesh.material = this.wateredMat;
      } else {
        visual.soilMesh.material = this.tilledMat;
      }

      const stage = grid.getCropStage(plot);
      const frameIdx = STAGE_FRAME_INDEX[stage];
      if (!plot.cropId || frameIdx < 0) {
        if (visual.cropMesh) {
          visual.cropMesh.visible = false;
        }
        visual.stageIndex = -1;
        visual.isMature = false;
        continue;
      }

      visual.isMature = stage === 'mature';
      const cropDef = this.crops[plot.cropId];
      const baseTex = this.cropBaseTextures.get(plot.cropId);

      if (!visual.cropMesh) {
        if (baseTex && cropDef?.stageSpriteId) {
          const spec = this.sprites[cropDef.stageSpriteId];
          const cols = Math.max(1, spec?.columns ?? 4);
          const rows = Math.max(1, spec?.rows ?? 1);
          const tex = baseTex.clone();
          tex.needsUpdate = true;
          tex.repeat.set(1 / cols, 1 / rows);
          this.assets.cacheTexture(
            `farm_crop:${plot.col},${plot.row}:${plot.cropId}`,
            tex,
            'scene',
          );

          const mat = new THREE.MeshStandardMaterial({
            map: tex,
            alphaTest: 0.5,
            transparent: false,
            side: THREE.DoubleSide,
            roughness: 0.85,
            metalness: 0.0,
          });
          const depthMat = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: tex,
            alphaTest: 0.5,
            side: THREE.DoubleSide,
          });
          const mesh = new THREE.Mesh(this.cropGeo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.customDepthMaterial = depthMat;
          mesh.position.set(plot.col + 0.5, 0.48, plot.row + 0.5);
          this.group.add(mesh);
          this.assets.registerObject3D(mesh, 'scene');

          visual.cropMesh = mesh;
          visual.cropTexture = tex;
        } else {
          const fallbackGeo = new THREE.BoxGeometry(0.45, 0.5, 0.45);
          const mat = new THREE.MeshStandardMaterial({
            color: (cropDef?.stageColors ?? DEFAULT_STAGE_COLORS)[frameIdx] ?? '#8bcf58',
            roughness: 0.85,
          });
          const mesh = new THREE.Mesh(fallbackGeo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.position.set(plot.col + 0.5, 0.25, plot.row + 0.5);
          this.group.add(mesh);
          this.assets.registerObject3D(mesh, 'scene');
          visual.cropMesh = mesh;
          visual.cropTexture = null;
        }
      }

      if (visual.cropMesh) {
        visual.cropMesh.visible = true;
        if (visual.cropTexture && cropDef?.stageSpriteId) {
          const spec = this.sprites[cropDef.stageSpriteId];
          const cols = Math.max(1, spec?.columns ?? 4);
          visual.cropTexture.offset.set(frameIdx / cols, 0);
        } else if (visual.cropMesh.material instanceof THREE.MeshStandardMaterial) {
          const color = (cropDef?.stageColors ?? DEFAULT_STAGE_COLORS)[frameIdx] ?? '#8bcf58';
          visual.cropMesh.material.color.set(color);
        }
      }
      visual.stageIndex = frameIdx;
    }

    for (const [key, visual] of this.plots.entries()) {
      if (!activeKeys.has(key)) {
        visual.soilMesh.visible = false;
        if (visual.cropMesh) visual.cropMesh.visible = false;
      }
    }

    this.syncWeeds(grid);
    this.syncObstacles(grid);
  }

  private getWeedVariantMaterial(variant: number): {
    mat: THREE.MeshStandardMaterial;
    depthMat: THREE.MeshDepthMaterial;
  } | null {
    if (!this.weedBaseTexture || !this.weedSpriteId) return null;
    const spec = this.sprites[this.weedSpriteId];
    const cols = Math.max(1, spec?.columns ?? 4);
    const rows = Math.max(1, spec?.rows ?? 1);
    const frameIdx = Math.max(0, (variant - 1) % cols);

    const existing = this.weedVariantMaterials.get(frameIdx);
    if (existing) return existing;

    const tex = this.weedBaseTexture.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1 / cols, 1 / rows);
    tex.offset.set(frameIdx / cols, 0);
    this.assets.cacheTexture(`farm_weed_var:${this.weedSpriteId}:${frameIdx}`, tex, 'scene');

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0.0,
    });
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    const pair = { mat, depthMat };
    this.weedVariantMaterials.set(frameIdx, pair);
    return pair;
  }

  private syncWeeds(grid: FarmGrid): void {
    const activeWeedKeys = new Set<string>();
    const spec = this.weedSpriteId ? this.sprites[this.weedSpriteId] : undefined;
    const baseHeight = spec?.worldHeight ?? 0.9;

    for (const w of grid.getAllWeeds()) {
      const key = plotKey(w.col, w.row);
      activeWeedKeys.add(key);

      let visual = this.weeds.get(key);
      if (!visual) {
        const pair = this.getWeedVariantMaterial(w.variant);
        let mesh: THREE.Mesh;
        if (pair) {
          mesh = new THREE.Mesh(this.weedGeo, pair.mat);
          mesh.customDepthMaterial = pair.depthMat;
        } else {
          const fallbackGeo = new THREE.ConeGeometry(0.26, 0.55, 5);
          fallbackGeo.translate(0, 0.275, 0);
          mesh = new THREE.Mesh(
            fallbackGeo,
            new THREE.MeshStandardMaterial({ color: '#4f8c3a', roughness: 0.9 }),
          );
        }

        // Deterministic sub-tile jitter & gentle scale variation so clumps feel organic
        const hash = (((w.col * 73856093) ^ (w.row * 19349663)) >>> 0) / 4294967296;
        const hash2 = (((w.col * 83492791) ^ (w.row * 2971215073)) >>> 0) / 4294967296;
        const ox = (hash - 0.5) * 0.26;
        const oz = (hash2 - 0.5) * 0.26;
        const scale = (baseHeight / 0.88) * (0.86 + hash * 0.26);

        mesh.position.set(w.col + 0.5 + ox, 0.02, w.row + 0.5 + oz);
        mesh.scale.set(scale, scale, scale);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.name = `farm_weed_${w.col}_${w.row}`;
        this.group.add(mesh);
        this.assets.registerObject3D(mesh, 'scene');

        visual = { mesh, phase: hash * Math.PI * 2, variant: w.variant };
        this.weeds.set(key, visual);
      }

      visual.mesh.visible = true;
    }

    for (const [key, visual] of this.weeds.entries()) {
      if (!activeWeedKeys.has(key)) {
        visual.mesh.visible = false;
      }
    }
  }

  private syncObstacles(grid: FarmGrid): void {
    const activeKeys = new Set<string>();
    for (const obs of grid.getAllObstacles()) {
      const key = plotKey(obs.col, obs.row);
      activeKeys.add(key);

      let visual = this.obstacles.get(key);
      if (!visual || visual.obstacleId !== obs.obstacleId) {
        if (visual) {
          this.group.remove(visual.holder);
        }
        const def = this.obstacleDefs[obs.obstacleId];
        const protoEntry = this.obstaclePrototypes.get(obs.obstacleId);
        const hash = (((obs.col * 73856093) ^ (obs.row * 19349663)) >>> 0) / 4294967296;
        const hash2 = (((obs.col * 83492791) ^ (obs.row * 2971215073)) >>> 0) / 4294967296;
        const baseScale = (def?.scale ?? 1) * (0.94 + hash2 * 0.14);

        const holder = new THREE.Group();
        holder.name = `farm_obstacle_${obs.col}_${obs.row}`;
        holder.position.set(obs.col + 0.5, 0, obs.row + 0.5);

        let modelRoot: THREE.Object3D;
        if (protoEntry) {
          const cloned = protoEntry.root.clone(true);
          cloned.traverse((node) => {
            if (node instanceof THREE.Mesh) {
              node.castShadow = true;
              node.receiveShadow = true;
            }
          });
          modelRoot = cloned;
        } else {
          const fallbackGeo = new THREE.DodecahedronGeometry(0.42, 0);
          fallbackGeo.translate(0, 0.36, 0);
          modelRoot = new THREE.Mesh(
            fallbackGeo,
            new THREE.MeshStandardMaterial({ color: '#6b757d', roughness: 0.9 }),
          );
          modelRoot.castShadow = true;
          modelRoot.receiveShadow = true;
        }
        modelRoot.rotation.y = Math.floor(hash * 6) * (Math.PI / 3);
        modelRoot.scale.set(baseScale, baseScale, baseScale);
        holder.add(modelRoot);

        const topY = (protoEntry?.topY ?? 0.9) * baseScale;
        const barGroup = new THREE.Group();
        barGroup.position.set(0, Math.max(0.75, topY + 0.24), 0.08);
        barGroup.rotation.x = -0.5;
        const frameMesh = new THREE.Mesh(this.hpBarFrameGeo, this.hpBarFrameMat);
        frameMesh.renderOrder = 9;
        const bgMesh = new THREE.Mesh(this.hpBarBgGeo, this.hpBarBgMat);
        bgMesh.position.z = 0.003;
        bgMesh.renderOrder = 10;
        const fillMesh = new THREE.Mesh(this.hpBarFillGeo, this.hpBarFillHighMat);
        fillMesh.position.z = 0.006;
        fillMesh.renderOrder = 11;
        barGroup.add(frameMesh);
        barGroup.add(bgMesh);
        barGroup.add(fillMesh);
        holder.add(barGroup);

        this.group.add(holder);
        this.assets.registerObject3D(holder, 'scene');

        visual = {
          holder,
          modelRoot,
          baseScale,
          barGroup,
          fillMesh,
          obstacleId: obs.obstacleId,
          hp: obs.hp,
          maxHp: obs.maxHp,
          hitTimer: 0,
        };
        this.obstacles.set(key, visual);
      }

      visual.holder.visible = true;
      visual.hp = obs.hp;
      visual.maxHp = Math.max(1, obs.maxHp);
      const ratio = Math.max(0.05, Math.min(1, visual.hp / visual.maxHp));
      visual.fillMesh.scale.x = ratio;
      visual.fillMesh.position.x = -0.38 * (1 - ratio);
      visual.fillMesh.material =
        ratio > 0.6
          ? this.hpBarFillHighMat
          : ratio > 0.3
            ? this.hpBarFillMidMat
            : this.hpBarFillLowMat;
    }

    for (const [key, visual] of this.obstacles.entries()) {
      if (!activeKeys.has(key)) {
        visual.holder.visible = false;
      }
    }
    this.refreshObstacleBarVisibility();
  }

  private refreshObstacleBarVisibility(): void {
    const showHoverBar = this.activeTool === 'pickaxe';
    for (const [key, visual] of this.obstacles.entries()) {
      if (!visual.holder.visible) {
        visual.barGroup.visible = false;
        continue;
      }
      const damaged = visual.hp < visual.maxHp;
      const hoveredPickaxe = showHoverBar && this.hoveredKey === key;
      visual.barGroup.visible = damaged || hoveredPickaxe;
    }
  }

  setActiveTool(tool: FarmToolKind | null): void {
    if (this.activeTool === tool) return;
    this.activeTool = tool;
    this.refreshObstacleBarVisibility();
  }

  triggerObstacleHit(col: number, row: number): void {
    const visual = this.obstacles.get(plotKey(col, row));
    if (visual && visual.holder.visible) {
      visual.hitTimer = 0.2;
    }
  }

  setHoveredTile(col: number | null, row: number | null): void {
    if (col === null || row === null) {
      this.hoverReticle.visible = false;
      this.hoveredKey = null;
      this.refreshObstacleBarVisibility();
      return;
    }
    this.hoverReticle.position.set(col + 0.5, 0.025, row + 0.5);
    this.hoverReticle.visible = true;
    this.hoveredKey = plotKey(col, row);
    this.refreshObstacleBarVisibility();
  }

  /**
   * Renders a pooled green/red/amber tile preview rectangle while dragging
   * or hovering in Zone Mode. Pass `rect = null` to hide the preview cleanly.
   */
  setZonePreview(
    rect: { col0: number; row0: number; col1: number; row1: number } | null,
    mode: 'add' | 'remove',
    grid: FarmGrid,
  ): void {
    if (!rect) {
      for (const m of this.zonePreviewPool) m.visible = false;
      return;
    }

    const minC = Math.min(Math.floor(rect.col0), Math.floor(rect.col1));
    const maxC = Math.max(Math.floor(rect.col0), Math.floor(rect.col1));
    const minR = Math.min(Math.floor(rect.row0), Math.floor(rect.row1));
    const maxR = Math.max(Math.floor(rect.row0), Math.floor(rect.row1));

    let used = 0;
    for (let r = minR; r <= maxR; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        let mesh = this.zonePreviewPool[used];
        if (!mesh) {
          mesh = new THREE.Mesh(this.soilGeo, this.zoneValidMat);
          this.zonePreviewGroup.add(mesh);
          this.zonePreviewPool.push(mesh);
        }

        if (mode === 'add') {
          const valid = grid.isZoneable(c, r) && !grid.hasWeed(c, r) && !grid.hasObstacle(c, r);
          mesh.material = valid ? this.zoneValidMat : this.zoneInvalidMat;
        } else {
          const plot = grid.getPlot(c, r);
          if (plot && !plot.cropId) {
            mesh.material = this.zoneRemoveMat;
          } else if (plot?.cropId) {
            mesh.material = this.zoneInvalidMat;
          } else {
            mesh.visible = false;
            continue;
          }
        }

        mesh.position.set(c + 0.5, 0.032, r + 0.5);
        mesh.visible = true;
        used += 1;
      }
    }

    for (let i = used; i < this.zonePreviewPool.length; i += 1) {
      this.zonePreviewPool[i]!.visible = false;
    }
  }

  update(dt: number): void {
    this.bobClock += dt * 4.0;
    for (const visual of this.plots.values()) {
      if (!visual.cropMesh || !visual.cropMesh.visible) continue;
      if (visual.isMature) {
        const bob = Math.sin(this.bobClock) * 0.04;
        visual.cropMesh.position.y = (visual.cropTexture ? 0.48 : 0.25) + Math.max(0, bob);
      } else {
        visual.cropMesh.position.y = visual.cropTexture ? 0.48 : 0.25;
      }
    }

    const swayTime = this.bobClock * 0.55;
    for (const visual of this.weeds.values()) {
      if (!visual.mesh.visible) continue;
      visual.mesh.rotation.z = Math.sin(swayTime + visual.phase) * 0.055;
    }

    for (const visual of this.obstacles.values()) {
      if (!visual.holder.visible || visual.hitTimer <= 0) continue;
      visual.hitTimer = Math.max(0, visual.hitTimer - dt);
      if (visual.hitTimer <= 0) {
        visual.modelRoot.rotation.z = 0;
        visual.modelRoot.scale.set(visual.baseScale, visual.baseScale, visual.baseScale);
      } else {
        const decay = visual.hitTimer / 0.2;
        visual.modelRoot.rotation.z = Math.sin(visual.hitTimer * 50) * 0.14 * decay;
        visual.modelRoot.scale.set(
          visual.baseScale * (1 + 0.08 * decay),
          visual.baseScale * (1 - 0.12 * decay),
          visual.baseScale * (1 + 0.08 * decay),
        );
      }
    }
  }
}
