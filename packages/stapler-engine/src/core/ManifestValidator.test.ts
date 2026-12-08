import { describe, expect, it } from 'vitest';
import { ManifestValidationError, validateGameManifest } from './ManifestValidator';

function createValidManifest() {
  return {
    gameId: 'test_game',
    defaultLocale: 'en',
    supportedLocales: ['en', 'es'],
    initialEnvironmentId: 'intro_vn',
    playerSpriteId: 'hero',
    maxConcurrentSfx: 8,
    environments: {
      intro_vn: {
        id: 'intro_vn',
        titleKey: 'env_intro',
        kind: 'vn',
        entryScriptId: 'intro_script',
      },
      room: {
        id: 'room',
        titleKey: 'env_room',
        mapUrl: '/assets/maps/room.tmj',
        camera: {
          fov: 38,
          offset: [0, 7, 10],
          lookAtOffset: [0, 0.8, 0],
          followPlayer: true,
        },
      },
    },
    sprites: {
      hero: {
        id: 'hero',
        svgUrl: '/assets/sprites/hero.svg',
        renderWidth: 256,
        renderHeight: 256,
        worldHeight: 2.0,
      },
    },
    audio: {},
  };
}

describe('validateGameManifest', () => {
  it('accepts a valid pure-JSON manifest', () => {
    const manifest = validateGameManifest(createValidManifest());
    expect(manifest.gameId).toBe('test_game');
    expect(manifest.initialEnvironmentId).toBe('intro_vn');
  });

  it('rejects missing initialEnvironmentId or missing playerSpriteId', () => {
    const badEnv = createValidManifest();
    badEnv.initialEnvironmentId = 'nonexistent';
    expect(() => validateGameManifest(badEnv)).toThrow(ManifestValidationError);

    const badSprite = createValidManifest();
    badSprite.playerSpriteId = 'missing_hero';
    expect(() => validateGameManifest(badSprite)).toThrow(ManifestValidationError);
  });

  it('rejects VN environments without entryScriptId and explore environments without mapUrl/camera', () => {
    const badVn = createValidManifest();
    delete (badVn.environments.intro_vn as Record<string, unknown>).entryScriptId;
    expect(() => validateGameManifest(badVn)).toThrow(ManifestValidationError);

    const badExplore = createValidManifest();
    delete (badExplore.environments.room as Record<string, unknown>).mapUrl;
    expect(() => validateGameManifest(badExplore)).toThrow(ManifestValidationError);

    const badCam = createValidManifest();
    badCam.environments.room.camera.fov = 0;
    expect(() => validateGameManifest(badCam)).toThrow(ManifestValidationError);
  });

  it('rejects non-object roots, locale mismatches, mismatched keys, and invalid sprite/audio specs', () => {
    expect(() => validateGameManifest(null)).toThrow(ManifestValidationError);
    expect(() => validateGameManifest([])).toThrow(ManifestValidationError);

    const badLocale = createValidManifest();
    badLocale.supportedLocales = ['es'];
    expect(() => validateGameManifest(badLocale)).toThrow(/defaultLocale/);

    const badEnvId = createValidManifest();
    badEnvId.environments.room.id = 'wrong_id';
    expect(() => validateGameManifest(badEnvId)).toThrow(/must match its key/);

    const badSfxCap = createValidManifest();
    badSfxCap.maxConcurrentSfx = 0;
    expect(() => validateGameManifest(badSfxCap)).toThrow(/maxConcurrentSfx/);

    // Sprite with pngUrl only is accepted; sprite missing both svgUrl and pngUrl fails
    const pngSprite = createValidManifest();
    (pngSprite.sprites.hero as Record<string, unknown>).svgUrl = undefined;
    (pngSprite.sprites.hero as Record<string, unknown>).pngUrl = '/assets/sprites/hero.png';
    expect(validateGameManifest(pngSprite).sprites.hero?.pngUrl).toBe('/assets/sprites/hero.png');

    const emptySprite = createValidManifest();
    delete (emptySprite.sprites.hero as Record<string, unknown>).svgUrl;
    expect(() => validateGameManifest(emptySprite)).toThrow(/svgUrl or pngUrl/);

    // Optional pixelArt and groundOffset validation
    const pixelSprite = createValidManifest();
    (pixelSprite.sprites.hero as Record<string, unknown>).pixelArt = true;
    (pixelSprite.sprites.hero as Record<string, unknown>).groundOffset = 0;
    const validatedPixel = validateGameManifest(pixelSprite);
    expect(validatedPixel.sprites.hero?.pixelArt).toBe(true);
    expect(validatedPixel.sprites.hero?.groundOffset).toBe(0);

    const badPixelArt = createValidManifest();
    (badPixelArt.sprites.hero as Record<string, unknown>).pixelArt = 'yes';
    expect(() => validateGameManifest(badPixelArt)).toThrow(/pixelArt/);

    const badGroundOffset = createValidManifest();
    (badGroundOffset.sprites.hero as Record<string, unknown>).groundOffset = Number.NaN;
    expect(() => validateGameManifest(badGroundOffset)).toThrow(/groundOffset/);

    // Optional pauseBgmId and simulation validation
    const simManifest = createValidManifest() as Record<string, unknown>;
    (simManifest.audio as Record<string, unknown>).bgm_pause = { kind: 'bgm', opus: '/p.opus' };
    simManifest.pauseBgmId = 'bgm_pause';
    simManifest.simulation = {
      dayDurationSeconds: 120,
      daysPerMonth: 7,
      startingMoney: 100,
      maxStamina: 100,
      startingStamina: 100,
      monthlyQuotaBase: 150,
      monthlyQuotaGrowth: 100,
      staminaCosts: { till: 6, plant: 3, water: 4, harvest: 4 },
      startingInventory: { onion_seed: 6 },
      crops: {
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
      },
    };
    expect(validateGameManifest(simManifest).pauseBgmId).toBe('bgm_pause');

    const badPauseBgm = createValidManifest() as Record<string, unknown>;
    badPauseBgm.pauseBgmId = 'missing_bgm';
    expect(() => validateGameManifest(badPauseBgm)).toThrow(/pauseBgmId/);

    const badSimPrices = structuredClone(simManifest) as Record<string, unknown>;
    ((badSimPrices.simulation as Record<string, unknown>).crops as Record<string, Record<string, unknown>>).onion!.minSellPrice = 50;
    expect(() => validateGameManifest(badSimPrices)).toThrow(/minSellPrice <= baseSellPrice/);

    // Cozy simulation with monthly quotas disabled omits monthlyQuotaBase/Growth cleanly
    const cozySimManifest = structuredClone(simManifest) as Record<string, unknown>;
    const cozySim = cozySimManifest.simulation as Record<string, unknown>;
    cozySim.enableMonthlyQuota = false;
    delete cozySim.monthlyQuotaBase;
    delete cozySim.monthlyQuotaGrowth;
    expect(validateGameManifest(cozySimManifest).simulation?.enableMonthlyQuota).toBe(false);

    const badQuotaFlag = structuredClone(cozySimManifest) as Record<string, unknown>;
    (badQuotaFlag.simulation as Record<string, unknown>).enableMonthlyQuota = 'no';
    expect(() => validateGameManifest(badQuotaFlag)).toThrow(/enableMonthlyQuota/);

    // Control mode, declarative pixel-art UI theme, and Title Screen validation
    const titledManifest = structuredClone(cozySimManifest) as Record<string, unknown>;
    titledManifest.controlMode = 'direct_action';
    titledManifest.uiTheme = {
      pixelArtUi: true,
      pauseMenuLayout: 'hierarchical',
      simHudLayout: 'top_icons',
      fontFaces: [{ family: 'PixelBody', url: '/assets/fonts/body.ttf' }],
      sprites: {
        panel: { url: '/assets/ui/panel.png', slice: [4, 4, 4, 4], scale: 3 },
        coinIconUrl: '/assets/ui/coin.png',
        staminaGauge: {
          url: '/assets/ui/stamina.png',
          frames: 37,
          frameWidth: 16,
          frameHeight: 16,
        },
        cursor: { url: '/assets/ui/cursor.png', hotspot: [4, 2] },
      },
    };
    titledManifest.titleScreen = {
      backdrop: 'scene',
      sceneEnvironmentId: 'room',
      cameraFocus: [5, 5],
      titleKey: 'title_game',
      bgmId: 'bgm_pause',
      credits: [{ roleKey: 'role_art', name: 'Artist' }],
    };
    const validatedTitled = validateGameManifest(titledManifest);
    expect(validatedTitled.controlMode).toBe('direct_action');
    expect(validatedTitled.titleScreen?.backdrop).toBe('scene');
    expect(validatedTitled.uiTheme?.pauseMenuLayout).toBe('hierarchical');
    expect(validatedTitled.uiTheme?.sprites?.panel?.url).toBe('/assets/ui/panel.png');

    const badSlice = structuredClone(titledManifest) as Record<string, unknown>;
    ((badSlice.uiTheme as Record<string, unknown>).sprites as Record<string, unknown>).panel = {
      url: '/assets/ui/panel.png',
      slice: [-1, 4, 4, 4],
    };
    expect(() => validateGameManifest(badSlice)).toThrow(/uiTheme\.sprites\.panel\.slice/);

    const badControl = structuredClone(titledManifest) as Record<string, unknown>;
    badControl.controlMode = 'twin_stick';
    expect(() => validateGameManifest(badControl)).toThrow(/controlMode/);

    const badTitleEnv = structuredClone(titledManifest) as Record<string, unknown>;
    (badTitleEnv.titleScreen as Record<string, unknown>).sceneEnvironmentId = 'missing_env';
    expect(() => validateGameManifest(badTitleEnv)).toThrow(/sceneEnvironmentId/);

    const badPauseLayout = structuredClone(titledManifest) as Record<string, unknown>;
    (badPauseLayout.uiTheme as Record<string, unknown>).pauseMenuLayout = 'radial';
    expect(() => validateGameManifest(badPauseLayout)).toThrow(/pauseMenuLayout/);

    // Audio entries require valid kind and at least one format URL
    const validOgg = createValidManifest();
    (validOgg.audio as Record<string, unknown>).bgm_main = { kind: 'bgm', ogg: '/audio/main.ogg' };
    expect(validateGameManifest(validOgg).audio.bgm_main?.ogg).toBe('/audio/main.ogg');

    const emptyAudio = createValidManifest();
    (emptyAudio.audio as Record<string, unknown>).click = { kind: 'sfx' };
    expect(() => validateGameManifest(emptyAudio)).toThrow(/at least one audio URL/);

    const badAudioKind = createValidManifest();
    (badAudioKind.audio as Record<string, unknown>).bad = { kind: 'ambient', ogg: '/a.ogg' };
    expect(() => validateGameManifest(badAudioKind)).toThrow(/kind must be/);
  });
});
