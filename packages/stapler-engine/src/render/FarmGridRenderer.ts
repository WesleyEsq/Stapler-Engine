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
}

interface PlotVisual {
  soilMesh: THREE.Mesh;
  cropMesh: THREE.Mesh | null;
  cropTexture: THREE.Texture | null;
  stageIndex: number;
  isMature: boolean;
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

  private readonly soilGeo: THREE.PlaneGeometry;
  private readonly untilledMat: THREE.MeshStandardMaterial;
  private readonly tilledMat: THREE.MeshStandardMaterial;
  private readonly wateredMat: THREE.MeshStandardMaterial;
  private readonly hoverReticle: THREE.Mesh;
  private readonly cropGeo: THREE.PlaneGeometry;

  private readonly plots = new Map<string, PlotVisual>();
  private readonly cropBaseTextures = new Map<string, THREE.Texture>();
  private bobClock = 0;

  constructor(options: FarmGridRendererOptions) {
    this.assets = options.assets;
    this.svgLoader = options.svgLoader;
    this.sprites = options.sprites;
    this.crops = options.crops;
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
      new THREE.Mesh(this.cropGeo, this.wateredMat),
      'scene',
    );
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
  }

  setHoveredTile(col: number | null, row: number | null): void {
    if (col === null || row === null) {
      this.hoverReticle.visible = false;
      return;
    }
    this.hoverReticle.position.set(col + 0.5, 0.025, row + 0.5);
    this.hoverReticle.visible = true;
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
  }
}
