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
      simHudLayout: 'bottom_hotbar',
      simHudClockPlacement: 'bottom_left',
      simHudIdleClockDelaySec: 1.5,
      simHudShowBarValues: false,
      simHudUtilityDock: false,
      fontFaces: [{ family: 'PixelBody', url: '/assets/fonts/body.ttf' }],
      sprites: {
        panel: { url: '/assets/ui/panel.png', slice: [4, 4, 4, 4], scale: 3 },
        hudDialFrame: { url: '/assets/ui/dial_frame.png', slice: [7, 7, 7, 7], scale: 2 },
        coinIconUrl: '/assets/ui/coin.png',
        staminaGauge: {
          url: '/assets/ui/stamina.png',
          frames: 37,
          frameWidth: 16,
          frameHeight: 16,
        },
        staminaBar: {
          track: { url: '/assets/ui/bar_track.png', slice: [3, 3, 4, 3], scale: 2 },
          fill: { url: '/assets/ui/bar_fill.png', slice: [2, 3, 2, 3], scale: 2 },
          iconUrl: '/assets/ui/icon_stamina.png',
        },
        cursor: { url: '/assets/ui/cursor.png', hotspot: [4, 2] },
        hudIconsPixelArt: true,
        hudIcons: {
          hoe: '/assets/ui/icon_hoe.png',
          water: '/assets/ui/icon_water.png',
        },
      },
    };
    titledManifest.titleScreen = {
      backdrop: 'scene',
      sceneEnvironmentId: 'room',
      cameraFocus: [5, 5],
      titleKey: 'title_game',
      pressToStart: true,
      pressToStartKey: 'title_press_start',
      bgmId: 'bgm_pause',
      credits: [{ categoryKey: 'cat_art', roleKey: 'role_art', name: 'Artist' }],
    };
    const validatedTitled = validateGameManifest(titledManifest);
    expect(validatedTitled.controlMode).toBe('direct_action');
    expect(validatedTitled.titleScreen?.backdrop).toBe('scene');
    expect(validatedTitled.titleScreen?.pressToStart).toBe(true);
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

    const badPressToStart = structuredClone(titledManifest) as Record<string, unknown>;
    (badPressToStart.titleScreen as Record<string, unknown>).pressToStart = 'yes';
    expect(() => validateGameManifest(badPressToStart)).toThrow(/pressToStart/);

    const badPauseLayout = structuredClone(titledManifest) as Record<string, unknown>;
    (badPauseLayout.uiTheme as Record<string, unknown>).pauseMenuLayout = 'radial';
    expect(() => validateGameManifest(badPauseLayout)).toThrow(/pauseMenuLayout/);

    const badSmartFlag = structuredClone(titledManifest) as Record<string, unknown>;
    (badSmartFlag.simulation as Record<string, unknown>).enableSmartTool = 'false';
    expect(() => validateGameManifest(badSmartFlag)).toThrow(/enableSmartTool/);

    const badUtilityDock = structuredClone(titledManifest) as Record<string, unknown>;
    (badUtilityDock.uiTheme as Record<string, unknown>).simHudUtilityDock = 'none';
    expect(() => validateGameManifest(badUtilityDock)).toThrow(/simHudUtilityDock/);

    const badClockPlacement = structuredClone(titledManifest) as Record<string, unknown>;
    (badClockPlacement.uiTheme as Record<string, unknown>).simHudClockPlacement = 'center';
    expect(() => validateGameManifest(badClockPlacement)).toThrow(/simHudClockPlacement/);

    const badIdleDelay = structuredClone(titledManifest) as Record<string, unknown>;
    (badIdleDelay.uiTheme as Record<string, unknown>).simHudIdleClockDelaySec = -1;
    expect(() => validateGameManifest(badIdleDelay)).toThrow(/simHudIdleClockDelaySec/);

    const badShowBarValues = structuredClone(titledManifest) as Record<string, unknown>;
    (badShowBarValues.uiTheme as Record<string, unknown>).simHudShowBarValues = 'false';
    expect(() => validateGameManifest(badShowBarValues)).toThrow(/simHudShowBarValues/);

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

    // Slotted inventory, items catalog, and startingSlots validation
    const slottedManifest = structuredClone(titledManifest) as Record<string, unknown>;
    const slottedSim = slottedManifest.simulation as Record<string, unknown>;
    slottedSim.inventory = { slots: 32, hotbarSlots: 8, defaultMaxStack: 99 };
    slottedSim.items = {
      tool_hoe: { id: 'tool_hoe', nameKey: 'tool_hoe', category: 'tool', toolKind: 'hoe', locked: true },
      onion_seed: { id: 'onion_seed', nameKey: 'seed_onion', category: 'seed', cropId: 'onion' },
    };
    slottedSim.startingSlots = [
      { slot: 0, itemId: 'tool_hoe', quantity: 1 },
      { slot: 3, itemId: 'onion_seed', quantity: 6 },
    ];
    expect(validateGameManifest(slottedManifest).simulation?.inventory?.slots).toBe(32);

    const badSlotBounds = structuredClone(slottedManifest) as Record<string, unknown>;
    ((badSlotBounds.simulation as Record<string, unknown>).startingSlots as Array<Record<string, unknown>>)[0]!.slot = 32;
    expect(() => validateGameManifest(badSlotBounds)).toThrow(/startingSlots\[0\]\.slot/);

    const badItemCrop = structuredClone(slottedManifest) as Record<string, unknown>;
    (((badItemCrop.simulation as Record<string, unknown>).items as Record<string, Record<string, unknown>>).onion_seed)!.cropId = 'ghost_crop';
    expect(() => validateGameManifest(badItemCrop)).toThrow(/cropId "ghost_crop"/);

    // Pickaxe tool and destructible obstacle definitions + palette validation
    const obsManifest = structuredClone(slottedManifest) as Record<string, unknown>;
    const obsSim = obsManifest.simulation as Record<string, unknown>;
    (obsSim.items as Record<string, unknown>).tool_pickaxe = {
      id: 'tool_pickaxe',
      nameKey: 'tool_pickaxe',
      category: 'tool',
      toolKind: 'pickaxe',
      locked: true,
    };
    obsSim.obstaclePalette = ['bush_01'];
    obsSim.obstacles = {
      bush_01: {
        id: 'bush_01',
        nameKey: 'obs_bush',
        modelUrl: '/assets/models/bush_01.glb',
        maxHp: 30,
        damagePerHit: 10,
        staminaCost: 2,
        requiredTool: 'pickaxe',
      },
    };
    expect(validateGameManifest(obsManifest).simulation?.obstaclePalette).toEqual(['bush_01']);

    const badPaletteManifest = structuredClone(obsManifest) as Record<string, unknown>;
    (badPaletteManifest.simulation as Record<string, unknown>).obstaclePalette = ['missing_rock'];
    expect(() => validateGameManifest(badPaletteManifest)).toThrow(/missing_rock/);

    // Optional boot splash sequence validation
    const splashManifest = structuredClone(obsManifest) as Record<string, unknown>;
    splashManifest.splash = {
      slides: [
        { logoUrl: '/assets/ui/stapler.svg', title: 'Stapler Engine', durationSec: 1.5 },
        { title: 'Studio Name' },
      ],
      requireClickToContinue: true,
      promptText: 'Click or press any key to continue',
      exitTransition: 'slide_up',
      exitDurationMs: 520,
      skippable: true,
    };
    expect(validateGameManifest(splashManifest).splash?.slides).toHaveLength(2);

    const emptySlides = structuredClone(splashManifest) as Record<string, unknown>;
    (emptySlides.splash as Record<string, unknown>).slides = [];
    expect(() => validateGameManifest(emptySlides)).toThrow(/splash\.slides/);

    const emptySlideContent = structuredClone(splashManifest) as Record<string, unknown>;
    (emptySlideContent.splash as Record<string, unknown>).slides = [{ backgroundColor: '#000' }];
    expect(() => validateGameManifest(emptySlideContent)).toThrow(/logoUrl, title, or titleKey/);

    const badExitTransition = structuredClone(splashManifest) as Record<string, unknown>;
    (badExitTransition.splash as Record<string, unknown>).exitTransition = 'spin';
    expect(() => validateGameManifest(badExitTransition)).toThrow(/exitTransition/);
  });
});
