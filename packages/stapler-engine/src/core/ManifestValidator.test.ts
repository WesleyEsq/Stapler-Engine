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
  });
});
