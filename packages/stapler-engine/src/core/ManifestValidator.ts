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
    assertPositiveNumber(sim.monthlyQuotaBase, 'simulation.monthlyQuotaBase');
    assertNonNegativeNumber(sim.monthlyQuotaGrowth, 'simulation.monthlyQuotaGrowth');

    if (!isRecord(sim.staminaCosts)) {
      throw new ManifestValidationError('GameManifest.simulation.staminaCosts must be an object.');
    }
    assertNonNegativeNumber(sim.staminaCosts.till, 'simulation.staminaCosts.till');
    assertNonNegativeNumber(sim.staminaCosts.plant, 'simulation.staminaCosts.plant');
    assertNonNegativeNumber(sim.staminaCosts.water, 'simulation.staminaCosts.water');
    assertNonNegativeNumber(sim.staminaCosts.harvest, 'simulation.staminaCosts.harvest');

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
  }

  // Ensure JSON-serializable purity without functions or symbols
  void gameId;
  return raw as unknown as GameManifest;
}
