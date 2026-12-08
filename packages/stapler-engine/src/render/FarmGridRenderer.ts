import * as THREE from 'three';
import type { AssetManager } from '../core/AssetManager';
import type { CropDefinition, CropStageKind, SpriteAnimationSpec } from '../types/contracts';
import type { SvgTextureLoader } from './SvgTextureLoader';
import type { FarmGrid } from '../simulation/FarmGrid';
import { plotKey } from '../simulation/FarmGrid';

export interface FarmGridRendererOptions {
  assets: AssetManager;
  svgLoader: SvgTextureLoader;
  sprites: Record<string, SpriteAnimationSpec>;
  crops: Record<string, CropDefinition>;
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
  private readonly sprites: Record<string, SpriteAnimationSpec>;
  private readonly crops: Record<string, CropDefinition>;
  private readonly weedSpriteId?: string;

  private readonly soilGeo: THREE.PlaneGeometry;
  private readonly untilledMat: THREE.MeshStandardMaterial;
  private readonly tilledMat: THREE.MeshStandardMaterial;
  private readonly wateredMat: THREE.MeshStandardMaterial;
  private readonly hoverReticle: THREE.Mesh;
  private readonly cropGeo: THREE.PlaneGeometry;
  private readonly weedGeo: THREE.PlaneGeometry;
  private readonly zonePreviewGroup = new THREE.Group();
  private readonly zonePreviewPool: THREE.Mesh[] = [];
  private readonly zoneValidMat: THREE.MeshBasicMaterial;
  private readonly zoneInvalidMat: THREE.MeshBasicMaterial;
  private readonly zoneRemoveMat: THREE.MeshBasicMaterial;

  private readonly plots = new Map<string, PlotVisual>();
  private readonly weeds = new Map<string, WeedVisual>();
  private readonly cropBaseTextures = new Map<string, THREE.Texture>();
  private readonly weedVariantMaterials = new Map<
    number,
    { mat: THREE.MeshStandardMaterial; depthMat: THREE.MeshDepthMaterial }
  >();
  private weedBaseTexture: THREE.Texture | null = null;
  private bobClock = 0;

  constructor(options: FarmGridRendererOptions) {
    this.assets = options.assets;
    this.svgLoader = options.svgLoader;
    this.sprites = options.sprites;
    this.crops = options.crops;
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

  setHoveredTile(col: number | null, row: number | null): void {
    if (col === null || row === null) {
      this.hoverReticle.visible = false;
      return;
    }
    this.hoverReticle.position.set(col + 0.5, 0.025, row + 0.5);
    this.hoverReticle.visible = true;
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
          const valid = grid.isZoneable(c, r);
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
  }
}
