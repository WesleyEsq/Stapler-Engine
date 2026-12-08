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
    expect(FORTRESS_MANIFEST.uiTheme?.simHudLayout).toBe('top_icons');
    expect(FORTRESS_MANIFEST.titleScreen?.backdrop).toBe('scene');
    expect(FORTRESS_MANIFEST.titleScreen?.sceneEnvironmentId).toBe('farm_meadow');
    expect(FORTRESS_MANIFEST.titleScreen?.bgmId).toBe('bgm_title');

    // Wide 48x40 meadow with 8 starter farmable plots (4x2) and dynamic zoning enabled
    expect(parsed.width).toBe(48);
    expect(parsed.height).toBe(40);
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
    expect(weedCount).toBeGreaterThanOrEqual(40);
    expect(FORTRESS_MANIFEST.simulation?.weedSpriteId).toBe('weeds');

    // Check A* pathfinding from spawn_farm to farmable plots, sell_box, barn sleep trigger, and east road
    const built = TileMapBuilder.build(parsed);
    const spawn = parsed.spawns.spawn_farm!;
    expect(spawn).toBeDefined();

    const plotPath = Pathfinder.findPath(built.navGrid, spawn, { x: 22.5, z: 18.5 }, { agentRadius: 0.28 });
    expect(plotPath.length).toBeGreaterThanOrEqual(1);

    // Unobstructed straight line-of-sight across the wide open clearing
    const farCornerPath = Pathfinder.findPath(built.navGrid, { x: 11.5, z: 29.5 }, { x: 35.5, z: 11.5 }, { agentRadius: 0.28 });
    expect(farCornerPath.length).toBe(1);

    const eastRoadPath = Pathfinder.findPath(built.navGrid, spawn, { x: 42.5, z: 19.5 }, { agentRadius: 0.28 });
    expect(eastRoadPath.length).toBeGreaterThanOrEqual(1);

    // Forest perimeter blocks walking out to the map edges
    expect(built.navGrid.isTileBlocked(2, 2)).toBe(true);
    expect(built.navGrid.isTileBlocked(45, 37)).toBe(true);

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
      assertAssetExists(uiSprites.coinIconUrl);
      assertAssetExists(uiSprites.staminaGauge?.url);
      assertAssetExists(uiSprites.cursor?.url);
    }

    // Locale key coverage for environment title, triggers, title screen & credits
    const enLocale = JSON.parse(enLocaleRaw) as LocaleBundle;
    expect(enLocale.environments?.[envCfg.titleKey]).toBeDefined();
    if (FORTRESS_MANIFEST.titleScreen) {
      expect(enLocale.ui?.[FORTRESS_MANIFEST.titleScreen.titleKey]).toBeDefined();
      if (FORTRESS_MANIFEST.titleScreen.subtitleKey) {
        expect(enLocale.ui?.[FORTRESS_MANIFEST.titleScreen.subtitleKey]).toBeDefined();
      }
      for (const credit of FORTRESS_MANIFEST.titleScreen.credits ?? []) {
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
