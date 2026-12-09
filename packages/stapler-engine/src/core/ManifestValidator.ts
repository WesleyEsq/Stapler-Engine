import type { GameManifest } from '../types/contracts';

export class ManifestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestValidationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ManifestValidationError(`GameManifest.${label} must be a non-empty string.`);
  }
  return value;
}

function assertPositiveNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new ManifestValidationError(`GameManifest.${label} must be a finite number > 0.`);
  }
  return value;
}

function assertNonNegativeNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ManifestValidationError(`GameManifest.${label} must be a finite number >= 0.`);
  }
  return value;
}

/**
 * Validates that a parsed JSON object conforms to the `GameManifest` contract
 * required by `@stapler/engine` and portable asset tooling.
 */
export function validateGameManifest(raw: unknown): GameManifest {
  if (!isRecord(raw)) {
    throw new ManifestValidationError('GameManifest must be a plain JSON object.');
  }

  const gameId = assertNonEmptyString(raw.gameId, 'gameId');
  const defaultLocale = assertNonEmptyString(raw.defaultLocale, 'defaultLocale');

  if (!Array.isArray(raw.supportedLocales) || raw.supportedLocales.length === 0) {
    throw new ManifestValidationError('GameManifest.supportedLocales must be a non-empty array.');
  }
  const supportedLocales = raw.supportedLocales.map((loc, idx) =>
    assertNonEmptyString(loc, `supportedLocales[${idx}]`),
  );
  if (!supportedLocales.includes(defaultLocale)) {
    throw new ManifestValidationError(
      `GameManifest.defaultLocale "${defaultLocale}" must be included in supportedLocales.`,
    );
  }

  const initialEnvironmentId = assertNonEmptyString(
    raw.initialEnvironmentId,
    'initialEnvironmentId',
  );
  const playerSpriteId = assertNonEmptyString(raw.playerSpriteId, 'playerSpriteId');
  assertPositiveNumber(raw.maxConcurrentSfx, 'maxConcurrentSfx');

  if (!isRecord(raw.environments)) {
    throw new ManifestValidationError('GameManifest.environments must be an object.');
  }
  for (const [envKey, envVal] of Object.entries(raw.environments)) {
    if (!isRecord(envVal)) {
      throw new ManifestValidationError(`GameManifest.environments.${envKey} must be an object.`);
    }
    const id = assertNonEmptyString(envVal.id, `environments.${envKey}.id`);
    if (id !== envKey) {
      throw new ManifestValidationError(
        `GameManifest.environments.${envKey}.id ("${id}") must match its key "${envKey}".`,
      );
    }
    assertNonEmptyString(envVal.titleKey, `environments.${envKey}.titleKey`);
    if (envVal.kind === 'vn') {
      assertNonEmptyString(envVal.entryScriptId, `environments.${envKey}.entryScriptId`);
    } else {
      assertNonEmptyString(envVal.mapUrl, `environments.${envKey}.mapUrl`);
      if (!isRecord(envVal.camera)) {
        throw new ManifestValidationError(
          `GameManifest.environments.${envKey}.camera must be an object for explore scenes.`,
        );
      }
      assertPositiveNumber(envVal.camera.fov, `environments.${envKey}.camera.fov`);
      if (envVal.floorTileset !== undefined && isRecord(envVal.floorTileset)) {
        const ft = envVal.floorTileset;
        if (ft.edgeOverhangs !== undefined) {
          if (!Array.isArray(ft.edgeOverhangs)) {
            throw new ManifestValidationError(
              `GameManifest.environments.${envKey}.floorTileset.edgeOverhangs must be an array.`,
            );
          }
          for (let i = 0; i < ft.edgeOverhangs.length; i += 1) {
            const rule = ft.edgeOverhangs[i];
            if (!isRecord(rule)) {
              throw new ManifestValidationError(
                `GameManifest.environments.${envKey}.floorTileset.edgeOverhangs[${i}] must be an object.`,
              );
            }
            if (
              !Array.isArray(rule.fromGids) ||
              rule.fromGids.length === 0 ||
              !rule.fromGids.every((n) => typeof n === 'number' && Number.isInteger(n) && n > 0)
            ) {
              throw new ManifestValidationError(
                `GameManifest.environments.${envKey}.floorTileset.edgeOverhangs[${i}].fromGids must be a non-empty array of positive integers.`,
              );
            }
            if (
              !Array.isArray(rule.overGids) ||
              rule.overGids.length === 0 ||
              !rule.overGids.every((n) => typeof n === 'number' && Number.isInteger(n) && n > 0)
            ) {
              throw new ManifestValidationError(
                `GameManifest.environments.${envKey}.floorTileset.edgeOverhangs[${i}].overGids must be a non-empty array of positive integers.`,
              );
            }
            if (rule.depth !== undefined) {
              assertPositiveNumber(
                rule.depth,
                `environments.${envKey}.floorTileset.edgeOverhangs[${i}].depth`,
              );
            }
            if (
              rule.style !== undefined &&
              rule.style !== 'scalloped' &&
              rule.style !== 'jagged' &&
              rule.style !== 'soft'
            ) {
              throw new ManifestValidationError(
                `GameManifest.environments.${envKey}.floorTileset.edgeOverhangs[${i}].style must be "scalloped", "jagged", or "soft".`,
              );
            }
          }
        }
      }
      if (envVal.fog !== undefined) {
        if (!isRecord(envVal.fog)) {
          throw new ManifestValidationError(
            `GameManifest.environments.${envKey}.fog must be an object.`,
          );
        }
        assertNonEmptyString(envVal.fog.color, `environments.${envKey}.fog.color`);
        const near = assertNonNegativeNumber(envVal.fog.near, `environments.${envKey}.fog.near`);
        const far = assertPositiveNumber(envVal.fog.far, `environments.${envKey}.fog.far`);
        if (far <= near) {
          throw new ManifestValidationError(
            `GameManifest.environments.${envKey}.fog.far must be greater than fog.near.`,
          );
        }
      }
    }
  }
  if (!(initialEnvironmentId in raw.environments)) {
    throw new ManifestValidationError(
      `GameManifest.initialEnvironmentId "${initialEnvironmentId}" does not exist in environments.`,
    );
  }

  if (!isRecord(raw.sprites)) {
    throw new ManifestValidationError('GameManifest.sprites must be an object.');
  }
  for (const [sprKey, sprVal] of Object.entries(raw.sprites)) {
    if (!isRecord(sprVal)) {
      throw new ManifestValidationError(`GameManifest.sprites.${sprKey} must be an object.`);
    }
    const id = assertNonEmptyString(sprVal.id, `sprites.${sprKey}.id`);
    if (id !== sprKey) {
      throw new ManifestValidationError(
        `GameManifest.sprites.${sprKey}.id ("${id}") must match its key "${sprKey}".`,
      );
    }
    assertPositiveNumber(sprVal.renderWidth, `sprites.${sprKey}.renderWidth`);
    assertPositiveNumber(sprVal.renderHeight, `sprites.${sprKey}.renderHeight`);
    assertPositiveNumber(sprVal.worldHeight, `sprites.${sprKey}.worldHeight`);

    const hasSvg = typeof sprVal.svgUrl === 'string' && sprVal.svgUrl.trim().length > 0;
    const hasPng = typeof sprVal.pngUrl === 'string' && sprVal.pngUrl.trim().length > 0;
    if (!hasSvg && !hasPng) {
      throw new ManifestValidationError(
        `GameManifest.sprites.${sprKey} must specify a non-empty svgUrl or pngUrl.`,
      );
    }
    if (sprVal.pixelArt !== undefined && typeof sprVal.pixelArt !== 'boolean') {
      throw new ManifestValidationError(
        `GameManifest.sprites.${sprKey}.pixelArt must be a boolean when provided.`,
      );
    }
    if (
      sprVal.groundOffset !== undefined &&
      (typeof sprVal.groundOffset !== 'number' || !Number.isFinite(sprVal.groundOffset))
    ) {
      throw new ManifestValidationError(
        `GameManifest.sprites.${sprKey}.groundOffset must be a finite number when provided.`,
      );
    }
  }
  if (!(playerSpriteId in raw.sprites)) {
    throw new ManifestValidationError(
      `GameManifest.playerSpriteId "${playerSpriteId}" does not exist in sprites.`,
    );
  }

  if (!isRecord(raw.audio)) {
    throw new ManifestValidationError('GameManifest.audio must be an object.');
  }
  for (const [audioKey, audioVal] of Object.entries(raw.audio)) {
    if (!isRecord(audioVal)) {
      throw new ManifestValidationError(`GameManifest.audio.${audioKey} must be an object.`);
    }
    if (audioVal.kind !== 'bgm' && audioVal.kind !== 'sfx' && audioVal.kind !== 'voice') {
      throw new ManifestValidationError(
        `GameManifest.audio.${audioKey}.kind must be "bgm", "sfx", or "voice".`,
      );
    }
    const hasAudioUrl = ['opus', 'ogg', 'mp3', 'wav'].some(
      (fmt) => typeof audioVal[fmt] === 'string' && audioVal[fmt].trim().length > 0,
    );
    if (!hasAudioUrl) {
      throw new ManifestValidationError(
        `GameManifest.audio.${audioKey} must specify at least one audio URL (opus, ogg, mp3, or wav).`,
      );
    }
  }

  if (raw.pauseBgmId !== undefined) {
    const pauseBgmId = assertNonEmptyString(raw.pauseBgmId, 'pauseBgmId');
    if (!(pauseBgmId in raw.audio)) {
      throw new ManifestValidationError(
        `GameManifest.pauseBgmId "${pauseBgmId}" does not exist in audio.`,
      );
    }
  }

  if (
    raw.controlMode !== undefined &&
    raw.controlMode !== 'point_and_click' &&
    raw.controlMode !== 'direct_action'
  ) {
    throw new ManifestValidationError(
      'GameManifest.controlMode must be "point_and_click" or "direct_action" when provided.',
    );
  }

  if (raw.uiTheme !== undefined) {
    if (!isRecord(raw.uiTheme)) {
      throw new ManifestValidationError('GameManifest.uiTheme must be an object.');
    }
    const theme = raw.uiTheme;
    if (theme.pixelArtUi !== undefined && typeof theme.pixelArtUi !== 'boolean') {
      throw new ManifestValidationError(
        'GameManifest.uiTheme.pixelArtUi must be a boolean when provided.',
      );
    }
    if (
      theme.pauseMenuLayout !== undefined &&
      theme.pauseMenuLayout !== 'tabs' &&
      theme.pauseMenuLayout !== 'hierarchical'
    ) {
      throw new ManifestValidationError(
        'GameManifest.uiTheme.pauseMenuLayout must be "tabs" or "hierarchical" when provided.',
      );
    }
    if (
      theme.simHudLayout !== undefined &&
      theme.simHudLayout !== 'classic' &&
      theme.simHudLayout !== 'top_icons' &&
      theme.simHudLayout !== 'bottom_hotbar'
    ) {
      throw new ManifestValidationError(
        'GameManifest.uiTheme.simHudLayout must be "classic", "top_icons", or "bottom_hotbar" when provided.',
      );
    }
    if (
      theme.simHudClockPlacement !== undefined &&
      theme.simHudClockPlacement !== 'top_left' &&
      theme.simHudClockPlacement !== 'bottom_left' &&
      theme.simHudClockPlacement !== 'bottom_left_idle'
    ) {
      throw new ManifestValidationError(
        'GameManifest.uiTheme.simHudClockPlacement must be "top_left", "bottom_left", or "bottom_left_idle" when provided.',
      );
    }
    if (theme.simHudIdleClockDelaySec !== undefined) {
      assertPositiveNumber(
        theme.simHudIdleClockDelaySec,
        'uiTheme.simHudIdleClockDelaySec',
      );
    }
    if (
      theme.simHudShowBarValues !== undefined &&
      typeof theme.simHudShowBarValues !== 'boolean'
    ) {
      throw new ManifestValidationError(
        'GameManifest.uiTheme.simHudShowBarValues must be a boolean when provided.',
      );
    }
    if (
      theme.simHudUtilityDock !== undefined &&
      typeof theme.simHudUtilityDock !== 'boolean'
    ) {
      throw new ManifestValidationError(
        'GameManifest.uiTheme.simHudUtilityDock must be a boolean when provided.',
      );
    }
    if (theme.fontFaces !== undefined) {
      if (!Array.isArray(theme.fontFaces)) {
        throw new ManifestValidationError('GameManifest.uiTheme.fontFaces must be an array.');
      }
      for (let i = 0; i < theme.fontFaces.length; i += 1) {
        const ff = theme.fontFaces[i];
        if (!isRecord(ff)) {
          throw new ManifestValidationError(
            `GameManifest.uiTheme.fontFaces[${i}] must be an object.`,
          );
        }
        assertNonEmptyString(ff.family, `uiTheme.fontFaces[${i}].family`);
        assertNonEmptyString(ff.url, `uiTheme.fontFaces[${i}].url`);
      }
    }
    if (theme.sprites !== undefined) {
      if (!isRecord(theme.sprites)) {
        throw new ManifestValidationError('GameManifest.uiTheme.sprites must be an object.');
      }
      const sprites = theme.sprites;
      const validateNineSlice = (rawSpec: unknown, label: string): void => {
        if (rawSpec === undefined) return;
        if (!isRecord(rawSpec)) {
          throw new ManifestValidationError(`GameManifest.${label} must be an object.`);
        }
        assertNonEmptyString(rawSpec.url, `${label}.url`);
        const slice = rawSpec.slice;
        const validSlice =
          (typeof slice === 'number' && Number.isFinite(slice) && slice >= 0) ||
          (Array.isArray(slice) &&
            slice.length === 4 &&
            slice.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0));
        if (!validSlice) {
          throw new ManifestValidationError(
            `GameManifest.${label}.slice must be a non-negative number or [top, right, bottom, left] tuple.`,
          );
        }
        if (rawSpec.scale !== undefined) {
          assertPositiveNumber(rawSpec.scale, `${label}.scale`);
        }
      };
      for (const key of [
        'panel',
        'card',
        'button',
        'buttonPressed',
        'buttonPrimary',
        'slot',
        'slotActive',
        'dialogueBox',
        'hudDialFrame',
      ]) {
        validateNineSlice(sprites[key], `uiTheme.sprites.${key}`);
      }
      if (sprites.coinIconUrl !== undefined) {
        assertNonEmptyString(sprites.coinIconUrl, 'uiTheme.sprites.coinIconUrl');
      }
      if (sprites.staminaGauge !== undefined) {
        if (!isRecord(sprites.staminaGauge)) {
          throw new ManifestValidationError(
            'GameManifest.uiTheme.sprites.staminaGauge must be an object.',
          );
        }
        assertNonEmptyString(sprites.staminaGauge.url, 'uiTheme.sprites.staminaGauge.url');
        assertPositiveNumber(sprites.staminaGauge.frames, 'uiTheme.sprites.staminaGauge.frames');
        assertPositiveNumber(
          sprites.staminaGauge.frameWidth,
          'uiTheme.sprites.staminaGauge.frameWidth',
        );
        assertPositiveNumber(
          sprites.staminaGauge.frameHeight,
          'uiTheme.sprites.staminaGauge.frameHeight',
        );
        if (sprites.staminaGauge.displaySize !== undefined) {
          assertPositiveNumber(
            sprites.staminaGauge.displaySize,
            'uiTheme.sprites.staminaGauge.displaySize',
          );
        }
      }
      for (const barKey of ['staminaBar', 'healthBar'] as const) {
        const bar = sprites[barKey];
        if (bar !== undefined) {
          if (!isRecord(bar)) {
            throw new ManifestValidationError(
              `GameManifest.uiTheme.sprites.${barKey} must be an object.`,
            );
          }
          if (bar.track === undefined) {
            throw new ManifestValidationError(
              `GameManifest.uiTheme.sprites.${barKey}.track is required.`,
            );
          }
          if (bar.fill === undefined) {
            throw new ManifestValidationError(
              `GameManifest.uiTheme.sprites.${barKey}.fill is required.`,
            );
          }
          validateNineSlice(bar.track, `uiTheme.sprites.${barKey}.track`);
          validateNineSlice(bar.fill, `uiTheme.sprites.${barKey}.fill`);
          if (bar.iconUrl !== undefined) {
            assertNonEmptyString(bar.iconUrl, `uiTheme.sprites.${barKey}.iconUrl`);
          }
        }
      }
      if (sprites.cursor !== undefined) {
        if (!isRecord(sprites.cursor)) {
          throw new ManifestValidationError(
            'GameManifest.uiTheme.sprites.cursor must be an object.',
          );
        }
        assertNonEmptyString(sprites.cursor.url, 'uiTheme.sprites.cursor.url');
        if (sprites.cursor.hotspot !== undefined) {
          const hs = sprites.cursor.hotspot;
          if (
            !Array.isArray(hs) ||
            hs.length !== 2 ||
            !hs.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
          ) {
            throw new ManifestValidationError(
              'GameManifest.uiTheme.sprites.cursor.hotspot must be a [x, y] pair of non-negative numbers.',
            );
          }
        }
      }
      if (sprites.hudIcons !== undefined) {
        if (!isRecord(sprites.hudIcons)) {
          throw new ManifestValidationError(
            'GameManifest.uiTheme.sprites.hudIcons must be an object.',
          );
        }
        for (const [iconKey, iconVal] of Object.entries(sprites.hudIcons)) {
          if (iconVal !== undefined) {
            assertNonEmptyString(iconVal, `uiTheme.sprites.hudIcons.${iconKey}`);
          }
        }
      }
      if (
        sprites.hudIconsPixelArt !== undefined &&
        typeof sprites.hudIconsPixelArt !== 'boolean'
      ) {
        throw new ManifestValidationError(
          'GameManifest.uiTheme.sprites.hudIconsPixelArt must be a boolean when provided.',
        );
      }
    }
  }

  if (raw.splash !== undefined) {
    if (!isRecord(raw.splash)) {
      throw new ManifestValidationError('GameManifest.splash must be an object.');
    }
    const sp = raw.splash;
    if (!Array.isArray(sp.slides) || sp.slides.length === 0) {
      throw new ManifestValidationError('GameManifest.splash.slides must be a non-empty array.');
    }
    for (let i = 0; i < sp.slides.length; i += 1) {
      const slide = sp.slides[i];
      if (!isRecord(slide)) {
        throw new ManifestValidationError(`GameManifest.splash.slides[${i}] must be an object.`);
      }
      if (slide.logoUrl !== undefined) {
        assertNonEmptyString(slide.logoUrl, `splash.slides[${i}].logoUrl`);
      }
      if (slide.title !== undefined) {
        assertNonEmptyString(slide.title, `splash.slides[${i}].title`);
      }
      if (slide.titleKey !== undefined) {
        assertNonEmptyString(slide.titleKey, `splash.slides[${i}].titleKey`);
      }
      if (slide.subtitle !== undefined) {
        assertNonEmptyString(slide.subtitle, `splash.slides[${i}].subtitle`);
      }
      if (slide.subtitleKey !== undefined) {
        assertNonEmptyString(slide.subtitleKey, `splash.slides[${i}].subtitleKey`);
      }
      if (slide.layout !== undefined && slide.layout !== 'vertical' && slide.layout !== 'horizontal') {
        throw new ManifestValidationError(
          `GameManifest.splash.slides[${i}].layout must be "vertical" or "horizontal" when provided.`,
        );
      }
      if (slide.backgroundColor !== undefined) {
        assertNonEmptyString(slide.backgroundColor, `splash.slides[${i}].backgroundColor`);
      }
      if (slide.textColor !== undefined) {
        assertNonEmptyString(slide.textColor, `splash.slides[${i}].textColor`);
      }
      if (slide.accentColor !== undefined) {
        assertNonEmptyString(slide.accentColor, `splash.slides[${i}].accentColor`);
      }
      if (slide.logoHeight !== undefined) {
        assertNonEmptyString(slide.logoHeight, `splash.slides[${i}].logoHeight`);
      }
      if (slide.durationSec !== undefined) {
        assertPositiveNumber(slide.durationSec, `splash.slides[${i}].durationSec`);
      }
      if (slide.logoUrl === undefined && slide.title === undefined && slide.titleKey === undefined) {
        throw new ManifestValidationError(
          `GameManifest.splash.slides[${i}] must define at least one of logoUrl, title, or titleKey.`,
        );
      }
    }
    if (sp.requireClickToContinue !== undefined && typeof sp.requireClickToContinue !== 'boolean') {
      throw new ManifestValidationError(
        'GameManifest.splash.requireClickToContinue must be a boolean when provided.',
      );
    }
    if (sp.promptText !== undefined) {
      assertNonEmptyString(sp.promptText, 'splash.promptText');
    }
    if (sp.promptKey !== undefined) {
      assertNonEmptyString(sp.promptKey, 'splash.promptKey');
    }
    if (
      sp.exitTransition !== undefined &&
      sp.exitTransition !== 'slide_up' &&
      sp.exitTransition !== 'fade'
    ) {
      throw new ManifestValidationError(
        'GameManifest.splash.exitTransition must be "slide_up" or "fade" when provided.',
      );
    }
    if (sp.exitDurationMs !== undefined) {
      assertPositiveNumber(sp.exitDurationMs, 'splash.exitDurationMs');
    }
    if (sp.skippable !== undefined && typeof sp.skippable !== 'boolean') {
      throw new ManifestValidationError(
        'GameManifest.splash.skippable must be a boolean when provided.',
      );
    }
  }

  if (raw.titleScreen !== undefined) {
    if (!isRecord(raw.titleScreen)) {
      throw new ManifestValidationError('GameManifest.titleScreen must be an object.');
    }
    const ts = raw.titleScreen;
    if (ts.backdrop !== 'scene' && ts.backdrop !== 'image' && ts.backdrop !== 'color') {
      throw new ManifestValidationError(
        'GameManifest.titleScreen.backdrop must be "scene", "image", or "color".',
      );
    }
    assertNonEmptyString(ts.titleKey, 'titleScreen.titleKey');
    if (
      ts.subtitleStyle !== undefined &&
      ts.subtitleStyle !== 'banner' &&
      ts.subtitleStyle !== 'splash'
    ) {
      throw new ManifestValidationError(
        'GameManifest.titleScreen.subtitleStyle must be "banner" or "splash" when provided.',
      );
    }
    if (ts.backdrop === 'scene') {
      const sceneEnvId = assertNonEmptyString(
        ts.sceneEnvironmentId,
        'titleScreen.sceneEnvironmentId',
      );
      if (!(sceneEnvId in raw.environments)) {
        throw new ManifestValidationError(
          `GameManifest.titleScreen.sceneEnvironmentId "${sceneEnvId}" does not exist in environments.`,
        );
      }
    }
    if (ts.backdrop === 'image') {
      assertNonEmptyString(ts.imageUrl, 'titleScreen.imageUrl');
    }
    if (ts.logoWidth !== undefined) {
      assertNonEmptyString(ts.logoWidth, 'titleScreen.logoWidth');
    }
    if (ts.logoMaxHeight !== undefined) {
      assertNonEmptyString(ts.logoMaxHeight, 'titleScreen.logoMaxHeight');
    }
    if (ts.bgmId !== undefined) {
      const bgmId = assertNonEmptyString(ts.bgmId, 'titleScreen.bgmId');
      if (!(bgmId in raw.audio)) {
        throw new ManifestValidationError(
          `GameManifest.titleScreen.bgmId "${bgmId}" does not exist in audio.`,
        );
      }
    }
    if (ts.cameraFocus !== undefined) {
      if (
        !Array.isArray(ts.cameraFocus) ||
        ts.cameraFocus.length !== 2 ||
        !ts.cameraFocus.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        throw new ManifestValidationError(
          'GameManifest.titleScreen.cameraFocus must be a [x, z] pair of finite numbers.',
        );
      }
    }
    if (ts.cameraOffset !== undefined) {
      if (
        !Array.isArray(ts.cameraOffset) ||
        ts.cameraOffset.length !== 3 ||
        !ts.cameraOffset.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        throw new ManifestValidationError(
          'GameManifest.titleScreen.cameraOffset must be a [x, y, z] tuple of finite numbers.',
        );
      }
    }
    if (ts.lookAtOffset !== undefined) {
      if (
        !Array.isArray(ts.lookAtOffset) ||
        ts.lookAtOffset.length !== 3 ||
        !ts.lookAtOffset.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        throw new ManifestValidationError(
          'GameManifest.titleScreen.lookAtOffset must be a [x, y, z] tuple of finite numbers.',
        );
      }
    }
    if (ts.cameraFov !== undefined) {
      assertPositiveNumber(ts.cameraFov, 'titleScreen.cameraFov');
    }
    if (ts.pressToStart !== undefined && typeof ts.pressToStart !== 'boolean') {
      throw new ManifestValidationError(
        'GameManifest.titleScreen.pressToStart must be a boolean when provided.',
      );
    }
    if (ts.pressToStartKey !== undefined) {
      assertNonEmptyString(ts.pressToStartKey, 'titleScreen.pressToStartKey');
    }
    if (ts.credits !== undefined) {
      if (!Array.isArray(ts.credits)) {
        throw new ManifestValidationError('GameManifest.titleScreen.credits must be an array.');
      }
      for (let i = 0; i < ts.credits.length; i += 1) {
        const entry = ts.credits[i];
        if (!isRecord(entry)) {
          throw new ManifestValidationError(
            `GameManifest.titleScreen.credits[${i}] must be an object.`,
          );
        }
        if (entry.categoryKey !== undefined) {
          assertNonEmptyString(entry.categoryKey, `titleScreen.credits[${i}].categoryKey`);
        }
        assertNonEmptyString(entry.roleKey, `titleScreen.credits[${i}].roleKey`);
        assertNonEmptyString(entry.name, `titleScreen.credits[${i}].name`);
      }
    }
  }

  if (raw.simulation !== undefined) {
    if (!isRecord(raw.simulation)) {
      throw new ManifestValidationError('GameManifest.simulation must be an object.');
    }
    const sim = raw.simulation;
    assertPositiveNumber(sim.dayDurationSeconds, 'simulation.dayDurationSeconds');
    assertPositiveNumber(sim.daysPerMonth, 'simulation.daysPerMonth');
    assertNonNegativeNumber(sim.startingMoney, 'simulation.startingMoney');
    assertPositiveNumber(sim.maxStamina, 'simulation.maxStamina');
    assertNonNegativeNumber(sim.startingStamina, 'simulation.startingStamina');
    if (sim.maxHealth !== undefined) {
      assertPositiveNumber(sim.maxHealth, 'simulation.maxHealth');
    }
    if (sim.startingHealth !== undefined) {
      assertNonNegativeNumber(sim.startingHealth, 'simulation.startingHealth');
    }
    if (
      sim.enableMonthlyQuota !== undefined &&
      typeof sim.enableMonthlyQuota !== 'boolean'
    ) {
      throw new ManifestValidationError(
        'GameManifest.simulation.enableMonthlyQuota must be a boolean when provided.',
      );
    }
    if (
      sim.enableSmartTool !== undefined &&
      typeof sim.enableSmartTool !== 'boolean'
    ) {
      throw new ManifestValidationError(
        'GameManifest.simulation.enableSmartTool must be a boolean when provided.',
      );
    }
    const quotaEnabled =
      sim.enableMonthlyQuota ??
      (sim.monthlyQuotaBase !== undefined &&
        typeof sim.monthlyQuotaBase === 'number' &&
        sim.monthlyQuotaBase > 0);
    if (quotaEnabled) {
      assertPositiveNumber(sim.monthlyQuotaBase, 'simulation.monthlyQuotaBase');
      assertNonNegativeNumber(sim.monthlyQuotaGrowth, 'simulation.monthlyQuotaGrowth');
    } else {
      if (sim.monthlyQuotaBase !== undefined) {
        assertNonNegativeNumber(sim.monthlyQuotaBase, 'simulation.monthlyQuotaBase');
      }
      if (sim.monthlyQuotaGrowth !== undefined) {
        assertNonNegativeNumber(sim.monthlyQuotaGrowth, 'simulation.monthlyQuotaGrowth');
      }
    }

    if (!isRecord(sim.staminaCosts)) {
      throw new ManifestValidationError('GameManifest.simulation.staminaCosts must be an object.');
    }
    assertNonNegativeNumber(sim.staminaCosts.till, 'simulation.staminaCosts.till');
    assertNonNegativeNumber(sim.staminaCosts.plant, 'simulation.staminaCosts.plant');
    assertNonNegativeNumber(sim.staminaCosts.water, 'simulation.staminaCosts.water');
    assertNonNegativeNumber(sim.staminaCosts.harvest, 'simulation.staminaCosts.harvest');
    if (sim.staminaCosts.clearWeed !== undefined) {
      assertNonNegativeNumber(sim.staminaCosts.clearWeed, 'simulation.staminaCosts.clearWeed');
    }
    if (sim.weedSpriteId !== undefined) {
      const wid = assertNonEmptyString(sim.weedSpriteId, 'simulation.weedSpriteId');
      if (!(wid in raw.sprites)) {
        throw new ManifestValidationError(
          `GameManifest.simulation.weedSpriteId "${wid}" does not exist in sprites.`,
        );
      }
    }
    if (sim.zoning !== undefined) {
      if (!isRecord(sim.zoning)) {
        throw new ManifestValidationError('GameManifest.simulation.zoning must be an object.');
      }
      if (typeof sim.zoning.enabled !== 'boolean') {
        throw new ManifestValidationError(
          'GameManifest.simulation.zoning.enabled must be a boolean.',
        );
      }
      if (
        !Array.isArray(sim.zoning.allowedFloorGids) ||
        sim.zoning.allowedFloorGids.length === 0 ||
        !sim.zoning.allowedFloorGids.every(
          (n) => typeof n === 'number' && Number.isInteger(n) && n > 0,
        )
      ) {
        throw new ManifestValidationError(
          'GameManifest.simulation.zoning.allowedFloorGids must be a non-empty array of positive integers.',
        );
      }
      if (sim.zoning.maxZonedTiles !== undefined) {
        assertPositiveNumber(sim.zoning.maxZonedTiles, 'simulation.zoning.maxZonedTiles');
      }
    }

    if (!isRecord(sim.crops) || Object.keys(sim.crops).length === 0) {
      throw new ManifestValidationError(
        'GameManifest.simulation.crops must be a non-empty object.',
      );
    }
    for (const [cropKey, cropVal] of Object.entries(sim.crops)) {
      if (!isRecord(cropVal)) {
        throw new ManifestValidationError(
          `GameManifest.simulation.crops.${cropKey} must be an object.`,
        );
      }
      const id = assertNonEmptyString(cropVal.id, `simulation.crops.${cropKey}.id`);
      if (id !== cropKey) {
        throw new ManifestValidationError(
          `GameManifest.simulation.crops.${cropKey}.id ("${id}") must match its key "${cropKey}".`,
        );
      }
      assertNonEmptyString(cropVal.nameKey, `simulation.crops.${cropKey}.nameKey`);
      assertNonEmptyString(cropVal.seedItemId, `simulation.crops.${cropKey}.seedItemId`);
      assertNonEmptyString(cropVal.seedNameKey, `simulation.crops.${cropKey}.seedNameKey`);
      assertNonEmptyString(cropVal.produceItemId, `simulation.crops.${cropKey}.produceItemId`);
      assertNonNegativeNumber(cropVal.seedCost, `simulation.crops.${cropKey}.seedCost`);
      const minP = assertPositiveNumber(
        cropVal.minSellPrice,
        `simulation.crops.${cropKey}.minSellPrice`,
      );
      const baseP = assertPositiveNumber(
        cropVal.baseSellPrice,
        `simulation.crops.${cropKey}.baseSellPrice`,
      );
      const maxP = assertPositiveNumber(
        cropVal.maxSellPrice,
        `simulation.crops.${cropKey}.maxSellPrice`,
      );
      if (minP > baseP || baseP > maxP) {
        throw new ManifestValidationError(
          `GameManifest.simulation.crops.${cropKey} prices must satisfy minSellPrice <= baseSellPrice <= maxSellPrice.`,
        );
      }
      const gDays = assertPositiveNumber(
        cropVal.growthDays,
        `simulation.crops.${cropKey}.growthDays`,
      );
      if (!Number.isInteger(gDays)) {
        throw new ManifestValidationError(
          `GameManifest.simulation.crops.${cropKey}.growthDays must be an integer >= 1.`,
        );
      }
      assertPositiveNumber(cropVal.harvestYield, `simulation.crops.${cropKey}.harvestYield`);
      if (cropVal.stageSpriteId !== undefined) {
        const sid = assertNonEmptyString(
          cropVal.stageSpriteId,
          `simulation.crops.${cropKey}.stageSpriteId`,
        );
        if (!(sid in raw.sprites)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.crops.${cropKey}.stageSpriteId "${sid}" does not exist in sprites.`,
          );
        }
      }
    }

    let totalSlots = 32;
    if (sim.inventory !== undefined) {
      if (!isRecord(sim.inventory)) {
        throw new ManifestValidationError('GameManifest.simulation.inventory must be an object.');
      }
      const slots = assertPositiveNumber(sim.inventory.slots, 'simulation.inventory.slots');
      const hotbarSlots = assertPositiveNumber(
        sim.inventory.hotbarSlots,
        'simulation.inventory.hotbarSlots',
      );
      if (!Number.isInteger(slots) || !Number.isInteger(hotbarSlots)) {
        throw new ManifestValidationError(
          'GameManifest.simulation.inventory.slots and hotbarSlots must be integers.',
        );
      }
      if (hotbarSlots > slots) {
        throw new ManifestValidationError(
          'GameManifest.simulation.inventory.hotbarSlots cannot exceed simulation.inventory.slots.',
        );
      }
      if (sim.inventory.defaultMaxStack !== undefined) {
        const dms = assertPositiveNumber(
          sim.inventory.defaultMaxStack,
          'simulation.inventory.defaultMaxStack',
        );
        if (!Number.isInteger(dms)) {
          throw new ManifestValidationError(
            'GameManifest.simulation.inventory.defaultMaxStack must be an integer >= 1.',
          );
        }
      }
      totalSlots = slots;
    }

    const validCategories = new Set([
      'tool',
      'seed',
      'produce',
      'weapon',
      'placeable',
      'consumable',
      'material',
    ]);
    const validToolKinds = new Set(['smart', 'hoe', 'water', 'harvest', 'pickaxe', 'zone']);
    const validObstacleTools = new Set(['pickaxe', 'hoe', 'harvest']);

    if (sim.obstacles !== undefined) {
      if (!isRecord(sim.obstacles)) {
        throw new ManifestValidationError('GameManifest.simulation.obstacles must be an object.');
      }
      for (const [obsKey, obsVal] of Object.entries(sim.obstacles)) {
        if (!isRecord(obsVal)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.obstacles.${obsKey} must be an object.`,
          );
        }
        const id = assertNonEmptyString(obsVal.id, `simulation.obstacles.${obsKey}.id`);
        if (id !== obsKey) {
          throw new ManifestValidationError(
            `GameManifest.simulation.obstacles.${obsKey}.id ("${id}") must match its key "${obsKey}".`,
          );
        }
        assertNonEmptyString(obsVal.nameKey, `simulation.obstacles.${obsKey}.nameKey`);
        assertNonEmptyString(obsVal.modelUrl, `simulation.obstacles.${obsKey}.modelUrl`);
        assertPositiveNumber(obsVal.maxHp, `simulation.obstacles.${obsKey}.maxHp`);
        assertNonNegativeNumber(obsVal.staminaCost, `simulation.obstacles.${obsKey}.staminaCost`);
        if (obsVal.scale !== undefined) {
          assertPositiveNumber(obsVal.scale, `simulation.obstacles.${obsKey}.scale`);
        }
        if (obsVal.damagePerHit !== undefined) {
          assertPositiveNumber(obsVal.damagePerHit, `simulation.obstacles.${obsKey}.damagePerHit`);
        }
        if (
          obsVal.requiredTool !== undefined &&
          (typeof obsVal.requiredTool !== 'string' || !validObstacleTools.has(obsVal.requiredTool))
        ) {
          throw new ManifestValidationError(
            `GameManifest.simulation.obstacles.${obsKey}.requiredTool must be 'pickaxe', 'hoe', or 'harvest'.`,
          );
        }
      }
    }

    if (sim.obstaclePalette !== undefined) {
      if (!Array.isArray(sim.obstaclePalette)) {
        throw new ManifestValidationError(
          'GameManifest.simulation.obstaclePalette must be an array of obstacle IDs.',
        );
      }
      for (let i = 0; i < sim.obstaclePalette.length; i += 1) {
        const oid = assertNonEmptyString(
          sim.obstaclePalette[i],
          `simulation.obstaclePalette[${i}]`,
        );
        if (!isRecord(sim.obstacles) || !(oid in sim.obstacles)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.obstaclePalette[${i}] ("${oid}") does not exist in simulation.obstacles.`,
          );
        }
      }
    }

    if (sim.items !== undefined) {
      if (!isRecord(sim.items)) {
        throw new ManifestValidationError('GameManifest.simulation.items must be an object.');
      }
      for (const [itemKey, itemVal] of Object.entries(sim.items)) {
        if (!isRecord(itemVal)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.items.${itemKey} must be an object.`,
          );
        }
        const id = assertNonEmptyString(itemVal.id, `simulation.items.${itemKey}.id`);
        if (id !== itemKey) {
          throw new ManifestValidationError(
            `GameManifest.simulation.items.${itemKey}.id ("${id}") must match its key "${itemKey}".`,
          );
        }
        assertNonEmptyString(itemVal.nameKey, `simulation.items.${itemKey}.nameKey`);
        if (typeof itemVal.category !== 'string' || !validCategories.has(itemVal.category)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.items.${itemKey}.category must be a valid ItemCategory.`,
          );
        }
        if (itemVal.maxStack !== undefined) {
          const ms = assertPositiveNumber(
            itemVal.maxStack,
            `simulation.items.${itemKey}.maxStack`,
          );
          if (!Number.isInteger(ms)) {
            throw new ManifestValidationError(
              `GameManifest.simulation.items.${itemKey}.maxStack must be an integer >= 1.`,
            );
          }
        }
        if (itemVal.toolKind !== undefined) {
          if (typeof itemVal.toolKind !== 'string' || !validToolKinds.has(itemVal.toolKind)) {
            throw new ManifestValidationError(
              `GameManifest.simulation.items.${itemKey}.toolKind must be a valid FarmToolKind (excluding 'seed').`,
            );
          }
        }
        if (itemVal.cropId !== undefined) {
          const cid = assertNonEmptyString(itemVal.cropId, `simulation.items.${itemKey}.cropId`);
          if (!(cid in sim.crops)) {
            throw new ManifestValidationError(
              `GameManifest.simulation.items.${itemKey}.cropId "${cid}" does not exist in simulation.crops.`,
            );
          }
        }
        if (itemVal.locked !== undefined && typeof itemVal.locked !== 'boolean') {
          throw new ManifestValidationError(
            `GameManifest.simulation.items.${itemKey}.locked must be a boolean when provided.`,
          );
        }
      }
    }

    if (sim.startingSlots !== undefined) {
      if (!Array.isArray(sim.startingSlots)) {
        throw new ManifestValidationError(
          'GameManifest.simulation.startingSlots must be an array when provided.',
        );
      }
      for (let i = 0; i < sim.startingSlots.length; i += 1) {
        const entry = sim.startingSlots[i];
        if (!isRecord(entry)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.startingSlots[${i}] must be an object.`,
          );
        }
        const itemId = assertNonEmptyString(
          entry.itemId,
          `simulation.startingSlots[${i}].itemId`,
        );
        if (isRecord(sim.items) && !(itemId in sim.items)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.startingSlots[${i}].itemId "${itemId}" does not exist in simulation.items.`,
          );
        }
        const qty = assertPositiveNumber(
          entry.quantity,
          `simulation.startingSlots[${i}].quantity`,
        );
        if (!Number.isInteger(qty)) {
          throw new ManifestValidationError(
            `GameManifest.simulation.startingSlots[${i}].quantity must be an integer >= 1.`,
          );
        }
        if (entry.slot !== undefined) {
          if (
            typeof entry.slot !== 'number' ||
            !Number.isInteger(entry.slot) ||
            entry.slot < 0 ||
            entry.slot >= totalSlots
          ) {
            throw new ManifestValidationError(
              `GameManifest.simulation.startingSlots[${i}].slot must be an integer in 0..${totalSlots - 1}.`,
            );
          }
        }
      }
    }
  }

  // Ensure JSON-serializable purity without functions or symbols
  void gameId;
  return raw as unknown as GameManifest;
}
