/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

const srcTsModules = import.meta.glob<string>('./**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const publicAssets = import.meta.glob<string>('../public/assets/**/*', {
  query: '?url',
  import: 'default',
  eager: true,
});

import {
  Pathfinder,
  TileMapBuilder,
  parseTiledMap,
  validateGameManifest,
  type LocaleBundle,
} from '@stapler/engine';
import rawManifest from '../game.manifest.json';
import audioRecipe from '../audio.recipe.json';
import modelsRecipe from '../models.recipe.json';
import spritesRecipe from '../sprites.recipe.json';
import uiRecipe from '../ui.recipe.json';
import farmMeadowRaw from '../public/assets/maps/farm_meadow.tmj?raw';
import enLocaleRaw from '../public/assets/locales/en.json?raw';

const FORTRESS_MANIFEST = validateGameManifest(rawManifest);

describe('Fortress Meadow content integrity & portability gate', () => {
  it('validates manifest, locales, farm_meadow.tmj, shadow caster budget, and all disk assets', () => {
    const parsed = parseTiledMap(JSON.parse(farmMeadowRaw), FORTRESS_MANIFEST.engineConfig);
    const envCfg = FORTRESS_MANIFEST.environments.farm_meadow!;
    expect(envCfg).toBeDefined();

    // <= 2 shadow-casting lights per environment
    const shadowCount = [...(envCfg.lights ?? []), ...parsed.lights].filter((l) => l.castShadow).length;
    expect(shadowCount).toBeLessThanOrEqual(2);

    // Cozy rules, direct-action controls, pixel-art UI, and live Title Screen
    expect(FORTRESS_MANIFEST.simulation?.enableMonthlyQuota).toBe(false);
    expect(FORTRESS_MANIFEST.simulation?.dayDurationSeconds).toBeGreaterThanOrEqual(480);
    expect(FORTRESS_MANIFEST.controlMode).toBe('direct_action');
    expect(FORTRESS_MANIFEST.uiTheme?.pixelArtUi).toBe(true);
    expect(FORTRESS_MANIFEST.uiTheme?.pauseMenuLayout).toBe('hierarchical');
    expect(FORTRESS_MANIFEST.uiTheme?.simHudLayout).toBe('bottom_hotbar');
    expect(FORTRESS_MANIFEST.uiTheme?.simHudClockPlacement).toBe('bottom_left');
    expect(FORTRESS_MANIFEST.uiTheme?.simHudShowBarValues).toBe(false);
    expect(FORTRESS_MANIFEST.titleScreen?.backdrop).toBe('scene');
    expect(FORTRESS_MANIFEST.titleScreen?.sceneEnvironmentId).toBe('farm_meadow');
    expect(FORTRESS_MANIFEST.titleScreen?.pressToStart).toBe(true);
    expect(FORTRESS_MANIFEST.titleScreen?.bgmId).toBe('bgm_title');
    expect(FORTRESS_MANIFEST.splash?.slides.length).toBeGreaterThanOrEqual(1);
    expect(FORTRESS_MANIFEST.splash?.requireClickToContinue).toBe(false);
    expect(FORTRESS_MANIFEST.splash?.slides[0]?.durationSec).toBe(3);
    expect(publicAssets['../public/assets/ui/stapler.svg']).toBeDefined();

    // Wide 64x52 meadow (expanded North, West, East forest borders) with 8 starter farmable plots (4x2)
    expect(parsed.width).toBe(64);
    expect(parsed.height).toBe(52);
    expect(parsed.farmableTiles).toBeDefined();
    let farmableCount = 0;
    for (let i = 0; i < (parsed.farmableTiles?.length ?? 0); i += 1) {
      if ((parsed.farmableTiles![i] ?? 0) > 0) farmableCount += 1;
    }
    expect(farmableCount).toBe(8);
    expect(FORTRESS_MANIFEST.simulation?.zoning?.enabled).toBe(true);

    // Deterministic authored weed groves present on meadow layer
    expect(parsed.initialWeeds).toBeDefined();
    let weedCount = 0;
    for (let i = 0; i < (parsed.initialWeeds?.length ?? 0); i += 1) {
      if ((parsed.initialWeeds![i] ?? 0) > 0) weedCount += 1;
    }
    expect(weedCount).toBeGreaterThanOrEqual(150);
    expect(FORTRESS_MANIFEST.simulation?.weedSpriteId).toBe('weeds');
    expect(FORTRESS_MANIFEST.sprites.weeds?.columns).toBe(6);

    // Destructible 3D obstacles layer & palette integrity
    expect(parsed.initialObstacles).toBeDefined();
    let obsCount = 0;
    for (let i = 0; i < (parsed.initialObstacles?.length ?? 0); i += 1) {
      if ((parsed.initialObstacles![i] ?? 0) > 0) obsCount += 1;
    }
    expect(obsCount).toBeGreaterThanOrEqual(40);
    const palette = FORTRESS_MANIFEST.simulation?.obstaclePalette ?? [];
    expect(palette).toContain('log_pile');
    expect(palette.length).toBeGreaterThanOrEqual(6);
    for (const obsId of palette) {
      const def = FORTRESS_MANIFEST.simulation?.obstacles?.[obsId];
      expect(def, `Missing obstacle definition ${obsId}`).toBeDefined();
      const assetKey = `../public${def!.modelUrl}`;
      expect(publicAssets[assetKey], `Missing obstacle GLB ${assetKey}`).toBeDefined();
    }

    // All non-forest props inside the clearing have explicit collision bounds (no ghost clearing props)
    const clearingProps = parsed.props.filter((p) => !p.name.startsWith('forest_tree_'));
    expect(clearingProps.length).toBeGreaterThanOrEqual(6);
    for (const prop of clearingProps) {
      expect(prop.blocksMovement, `Prop "${prop.name}" should block movement`).toBe(true);
      expect(prop.collider, `Prop "${prop.name}" should define rectangular collider bounds`).toBeDefined();
    }

    // Converted accent obstacles + log_pile obstacles exist at expected tiles
    for (const [col, row] of [
      [18, 21],
      [19, 21],
      [25, 22],
      [28, 21],
      [36, 21],
      [44, 21],
      [18, 34],
      [18, 40],
      [45, 34],
      [44, 37],
      [45, 40],
      [46, 29],
    ] as const) {
      expect(parsed.initialObstacles![row * parsed.width + col]).toBeGreaterThan(0);
    }

    // Pickaxe occupies starter slot 3 and seeds sit in slot 4
    const slots = FORTRESS_MANIFEST.simulation?.startingSlots ?? [];
    expect(slots.find((s) => s.slot === 3)?.itemId).toBe('tool_pickaxe');
    expect(slots.find((s) => s.slot === 4)?.itemId).toBe('onion_seed');

    // Check A* pathfinding from spawn_farm to farmable plots, sell_box, barn sleep trigger, and east road
    const built = TileMapBuilder.build(parsed);
    const spawn = parsed.spawns.spawn_farm!;
    expect(spawn).toBeDefined();

    const plotPath = Pathfinder.findPath(built.navGrid, spawn, { x: 30.5, z: 30.5 }, { agentRadius: 0.28 });
    expect(plotPath.length).toBeGreaterThanOrEqual(1);

    // Unobstructed straight line-of-sight across the wide open clearing
    const farCornerPath = Pathfinder.findPath(built.navGrid, { x: 19.5, z: 41.5 }, { x: 43.5, z: 23.5 }, { agentRadius: 0.28 });
    expect(farCornerPath.length).toBe(1);

    const eastRoadPath = Pathfinder.findPath(built.navGrid, spawn, { x: 50.5, z: 31.5 }, { agentRadius: 0.28 });
    expect(eastRoadPath.length).toBeGreaterThanOrEqual(1);
    // Widened east exit corridor keeps open grass shoulders flush with the tree borders (rows 29..34)
    for (let col = 46; col <= 51; col += 1) {
      for (let row = 29; row <= 34; row += 1) {
        expect(built.navGrid.isTileBlocked(col, row)).toBe(false);
      }
      expect(built.navGrid.isTileBlocked(col, 28)).toBe(true);
      expect(built.navGrid.isTileBlocked(col, 35)).toBe(true);
    }

    // Forest perimeter blocks walking out to the map edges
    expect(built.navGrid.isTileBlocked(2, 2)).toBe(true);
    expect(built.navGrid.isTileBlocked(61, 49)).toBe(true);
    expect(built.navGrid.isBlockedAt(18.6, 24.4, 0.25, { ignoreCircles: true })).toBe(true);
    expect(built.navGrid.isBlockedAt(18.6, 25.6, 0.25, { ignoreCircles: true })).toBe(true);

    const sellTrig = parsed.triggers.find((t) => t.action === 'sell_box');
    expect(sellTrig).toBeDefined();
    const sellPath = Pathfinder.findPath(
      built.navGrid,
      spawn,
      { x: sellTrig!.x + 1.0, z: sellTrig!.z + 0.8 },
      { agentRadius: 0.28 },
    );
    expect(sellPath.length).toBeGreaterThanOrEqual(1);

    const sleepTrig = parsed.triggers.find((t) => t.action === 'sleep');
    expect(sleepTrig).toBeDefined();
    const sleepPath = Pathfinder.findPath(
      built.navGrid,
      spawn,
      { x: sleepTrig!.x, z: sleepTrig!.z + 0.8 },
      { agentRadius: 0.28 },
    );
    expect(sleepPath.length).toBeGreaterThanOrEqual(1);

    // Verify all referenced manifest & Tiled assets either exist on disk (first-party committed assets)
    // or match an expected gitignored third-party output declared in *.recipe.json (so CI passes without
    // redistributing third-party binaries while still catching typos and broken references).
    const assetKeys = new Set(
      Object.keys(publicAssets).map((k) => k.replace(/^\.\.\/public/, '')),
    );
    const externalRecipeAssetUrls = new Set<string>();
    for (const track of audioRecipe.tracks) {
      for (const fmt of audioRecipe.formats) {
        externalRecipeAssetUrls.add(`${audioRecipe.publicUrlPrefix}/${track.id}.${fmt}`);
      }
    }
    const modelUrlPrefix = `/${modelsRecipe.outDir.replace(/^public\/?/, '')}`;
    for (const model of modelsRecipe.models) {
      externalRecipeAssetUrls.add(`${modelUrlPrefix}/${model.id}.glb`);
    }
    for (const spr of spritesRecipe.sprites) {
      externalRecipeAssetUrls.add(`${spritesRecipe.publicUrlPrefix}/${spr.id}.png`);
    }
    for (const uiAsset of uiRecipe.assets) {
      externalRecipeAssetUrls.add(uiAsset.publicUrl);
    }

    const assertAssetExists = (url?: string): void => {
      if (!url) return;
      if (externalRecipeAssetUrls.has(url)) return;
      expect(assetKeys.has(url), `Missing committed asset on disk: ${url}`).toBe(true);
    };

    for (const spr of Object.values(FORTRESS_MANIFEST.sprites)) {
      assertAssetExists(spr.pngUrl);
      assertAssetExists(spr.svgUrl);
    }
    for (const track of Object.values(FORTRESS_MANIFEST.audio)) {
      assertAssetExists(track.opus);
      assertAssetExists(track.ogg);
      assertAssetExists(track.mp3);
      assertAssetExists(track.wav);
    }
    for (const env of Object.values(FORTRESS_MANIFEST.environments)) {
      assertAssetExists(env.mapUrl);
      assertAssetExists(env.floorTileset?.url);
    }
    for (const prop of parsed.props) {
      assertAssetExists(prop.modelUrl);
    }
    for (const ff of FORTRESS_MANIFEST.uiTheme?.fontFaces ?? []) {
      assertAssetExists(ff.url);
    }
    const uiSprites = FORTRESS_MANIFEST.uiTheme?.sprites;
    if (uiSprites) {
      assertAssetExists(uiSprites.panel?.url);
      assertAssetExists(uiSprites.card?.url);
      assertAssetExists(uiSprites.button?.url);
      assertAssetExists(uiSprites.buttonPressed?.url);
      assertAssetExists(uiSprites.buttonPrimary?.url);
      assertAssetExists(uiSprites.slot?.url);
      assertAssetExists(uiSprites.slotActive?.url);
      assertAssetExists(uiSprites.dialogueBox?.url);
      assertAssetExists(uiSprites.hudDialFrame?.url);
      assertAssetExists(uiSprites.coinIconUrl);
      assertAssetExists(uiSprites.staminaGauge?.url);
      assertAssetExists(uiSprites.staminaBar?.track.url);
      assertAssetExists(uiSprites.staminaBar?.fill.url);
      assertAssetExists(uiSprites.staminaBar?.iconUrl);
      assertAssetExists(uiSprites.healthBar?.track.url);
      assertAssetExists(uiSprites.healthBar?.fill.url);
      assertAssetExists(uiSprites.healthBar?.iconUrl);
      assertAssetExists(uiSprites.cursor?.url);
      for (const iconUrl of Object.values(uiSprites.hudIcons ?? {})) {
        assertAssetExists(iconUrl);
      }
    }
    expect(FORTRESS_MANIFEST.simulation?.inventory?.slots).toBe(32);
    expect(FORTRESS_MANIFEST.simulation?.inventory?.hotbarSlots).toBe(8);
    for (const item of Object.values(FORTRESS_MANIFEST.simulation?.items ?? {})) {
      assertAssetExists(item.iconUrl);
    }

    // Locale key coverage for environment title, triggers, title screen, credits & items
    const enLocale = JSON.parse(enLocaleRaw) as LocaleBundle;
    for (const item of Object.values(FORTRESS_MANIFEST.simulation?.items ?? {})) {
      expect(enLocale.ui?.[item.nameKey], `Missing item nameKey ${item.nameKey}`).toBeDefined();
      if (item.descriptionKey) {
        expect(enLocale.ui?.[item.descriptionKey], `Missing item descriptionKey ${item.descriptionKey}`).toBeDefined();
      }
    }
    expect(enLocale.environments?.[envCfg.titleKey]).toBeDefined();
    if (FORTRESS_MANIFEST.titleScreen) {
      expect(enLocale.ui?.[FORTRESS_MANIFEST.titleScreen.titleKey]).toBeDefined();
      if (FORTRESS_MANIFEST.titleScreen.subtitleKey) {
        expect(enLocale.ui?.[FORTRESS_MANIFEST.titleScreen.subtitleKey]).toBeDefined();
      }
      for (const credit of FORTRESS_MANIFEST.titleScreen.credits ?? []) {
        if (credit.categoryKey) {
          expect(enLocale.ui?.[credit.categoryKey], `Missing credit category key ${credit.categoryKey}`).toBeDefined();
        }
        expect(enLocale.ui?.[credit.roleKey], `Missing credit key ${credit.roleKey}`).toBeDefined();
      }
    }
    for (const trig of parsed.triggers) {
      if (trig.label) {
        expect(enLocale.ui?.[trig.label], `Missing UI key ${trig.label}`).toBeDefined();
      }
    }
  });

  it('keeps the game package 100% declarative and portable (zero Three.js, onSceneBuilt, or custom CSS)', () => {
    expect(FORTRESS_MANIFEST.uiTheme?.customCssClass).toBeUndefined();

    for (const [filePath, source] of Object.entries(srcTsModules)) {
      if (filePath.endsWith('.test.ts')) continue;
      expect(source).not.toMatch(/from\s+['"]three['"]/);
      expect(source).not.toMatch(/\bTHREE\./);
      expect(source).not.toContain('onSceneBuilt');
    }
  });
});
