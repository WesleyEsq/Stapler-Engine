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

    // 24 farmable onion plots (6x4)
    expect(parsed.farmableTiles).toBeDefined();
    let farmableCount = 0;
    for (let i = 0; i < (parsed.farmableTiles?.length ?? 0); i += 1) {
      if ((parsed.farmableTiles![i] ?? 0) > 0) farmableCount += 1;
    }
    expect(farmableCount).toBe(24);

    // Check A* pathfinding from spawn_farm to a farmable tile, sell_box, and barn sleep trigger
    const built = TileMapBuilder.build(parsed);
    const spawn = parsed.spawns.spawn_farm!;
    expect(spawn).toBeDefined();

    const plotPath = Pathfinder.findPath(built.navGrid, spawn, { x: 8.5, z: 9.5 }, { agentRadius: 0.28 });
    expect(plotPath.length).toBeGreaterThanOrEqual(1);

    const farCornerPath = Pathfinder.findPath(built.navGrid, { x: 4.5, z: 7.2 }, { x: 11.5, z: 11.5 }, { agentRadius: 0.28 });
    expect(farCornerPath.length).toBeGreaterThanOrEqual(2);

    const sellTrig = parsed.triggers.find((t) => t.action === 'sell_box');
    expect(sellTrig).toBeDefined();
    const sellPath = Pathfinder.findPath(
      built.navGrid,
      spawn,
      { x: sellTrig!.x - 1.0, z: sellTrig!.z },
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

    // Verify all referenced manifest & Tiled assets exist on disk under public/assets/
    const assetKeys = new Set(
      Object.keys(publicAssets).map((k) => k.replace(/^\.\.\/public/, '')),
    );
    const assertAssetExists = (url?: string): void => {
      if (!url) return;
      expect(assetKeys.has(url), `Missing asset on disk: ${url}`).toBe(true);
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

    // Locale key coverage for environment title & triggers
    const enLocale = JSON.parse(enLocaleRaw) as LocaleBundle;
    expect(enLocale.environments?.[envCfg.titleKey]).toBeDefined();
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
