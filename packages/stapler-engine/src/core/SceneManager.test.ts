import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameManifest } from '../types/contracts';
import { AssetManager } from './AssetManager';
import { SceneManager } from './SceneManager';
import { PaperSprite } from '../render/PaperSprite';
import type { PropLoader } from '../render/PropLoader';
import type { SvgTextureLoader } from '../render/SvgTextureLoader';

function createFakeDomElement(): HTMLElement {
  return {
    style: { cursor: '' },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  } as unknown as HTMLElement;
}

function createRoomTmj(options: { spawnInsideZone?: boolean; withNpcAndProp?: boolean } = {}) {
  const objects: Array<Record<string, unknown>> = [
    {
      id: 1,
      name: 'spawn_entry',
      type: 'spawn',
      x: options.spawnInsideZone ? 48 : 32,
      y: options.spawnInsideZone ? 48 : 64,
      properties: [{ name: 'facing', type: 'string', value: 'back' }],
    },
    {
      id: 2,
      name: 'exit_zone',
      type: 'trigger',
      x: 32,
      y: 32,
      width: 32,
      height: 32,
      properties: [
        { name: 'triggerMode', type: 'string', value: 'enter' },
        { name: 'targetEnv', type: 'string', value: 'room_b' },
      ],
    },
    {
      id: 3,
      name: 'door_btn',
      type: 'trigger',
      x: 96,
      y: 32,
      width: 32,
      height: 32,
      properties: [
        { name: 'triggerMode', type: 'string', value: 'interact' },
        { name: 'scriptId', type: 'string', value: 'door_script' },
      ],
    },
  ];

  if (options.withNpcAndProp) {
    objects.push(
      {
        id: 4,
        name: 'patrol_a',
        type: 'patrol',
        x: 64,
        y: 96,
        polyline: [
          { x: 0, y: 0 },
          { x: 64, y: 0 },
        ],
      },
      {
        id: 5,
        name: 'guard',
        type: 'npc',
        x: 64,
        y: 96,
        properties: [
          { name: 'spriteId', type: 'string', value: 'npc_guard' },
          { name: 'scriptId', type: 'string', value: 'guard_talk' },
          { name: 'patrolPath', type: 'string', value: 'patrol_a' },
          { name: 'patrolMode', type: 'string', value: 'loop' },
          { name: 'solidRadius', type: 'float', value: 0.3 },
        ],
      },
      {
        id: 6,
        name: 'crate',
        type: 'prop_glb',
        x: 128,
        y: 64,
        properties: [{ name: 'modelUrl', type: 'string', value: '/models/crate.glb' }],
      },
      {
        id: 7,
        name: 'plant_decor',
        type: 'sprite_2d',
        x: 160,
        y: 32,
        properties: [{ name: 'spriteId', type: 'string', value: 'decor_plant' }],
      },
    );
  }

  return {
    width: 6,
    height: 5,
    tilewidth: 32,
    tileheight: 32,
    layers: [
      { name: 'floor', type: 'tilelayer', data: new Array(30).fill(1) },
      { name: 'collision', type: 'tilelayer', data: new Array(30).fill(0) },
      { name: 'objects', type: 'objectgroup', objects },
    ],
  };
}

function createTestManifest(): GameManifest {
  return {
    gameId: 'scene_mgr_test',
    defaultLocale: 'en',
    supportedLocales: ['en'],
    initialEnvironmentId: 'room_a',
    playerSpriteId: 'hero',
    maxConcurrentSfx: 4,
    sprites: {
      hero: {
        id: 'hero',
        svgUrl: '/sprites/hero.svg',
        renderWidth: 256,
        renderHeight: 256,
        worldHeight: 2.0,
        columns: 2,
        rows: 2,
        animations: {
          idle: { row: 0, frames: 1, fps: 1, loop: true },
          idle_back: { row: 1, frames: 1, fps: 1, loop: true },
        },
      },
      npc_guard: {
        id: 'npc_guard',
        pngUrl: '/sprites/guard.png',
        renderWidth: 256,
        renderHeight: 256,
        worldHeight: 2.0,
      },
      decor_plant: {
        id: 'decor_plant',
        svgUrl: '/sprites/plant.svg',
        renderWidth: 128,
        renderHeight: 128,
        worldHeight: 1.2,
      },
    },
    audio: {},
    environments: {
      room_a: {
        id: 'room_a',
        titleKey: 'env_room_a',
        mapUrl: '/maps/room_a.tmj',
        dynamicLighting: true,
        lights: [{ type: 'directional', color: '#ffffff', intensity: 1.2, castShadow: true }],
        camera: {
          fov: 38,
          offset: [0, 6, 8],
          lookAtOffset: [0, 0.8, 0],
          followPlayer: true,
        },
      },
      room_b: {
        id: 'room_b',
        titleKey: 'env_room_b',
        mapUrl: '/maps/room_b.tmj',
        dynamicLighting: false,
        lights: [],
        camera: {
          fov: 40,
          offset: [0, 7, 9],
          lookAtOffset: [0, 0.8, 0],
          followPlayer: false,
        },
      },
      broken_no_map: {
        id: 'broken_no_map',
        titleKey: 'env_broken',
      },
    },
  };
}

describe('SceneManager', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads room entities, registers prop footprint AABBs, seeds spawn inside enter zone, and disposes scene resources on transition', async () => {
    const maps: Record<string, unknown> = {
      '/maps/room_a.tmj': createRoomTmj({ spawnInsideZone: true, withNpcAndProp: true }),
      '/maps/room_b.tmj': createRoomTmj({ spawnInsideZone: false, withNpcAndProp: false }),
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: url in maps,
        status: url in maps ? 200 : 404,
        json: async () => maps[url],
      })),
    );

    const assets = new AssetManager();
    const persistentTex = new THREE.Texture();
    const persistentDisposeSpy = vi.spyOn(persistentTex, 'dispose');
    assets.cacheTexture('hero_persistent', persistentTex, 'persistent');

    const playerSprite = new PaperSprite({
      texture: persistentTex,
      worldHeight: 2.0,
      columns: 2,
      rows: 2,
      animations: {
        idle: { row: 0, frames: 1, fps: 1, loop: true },
        idle_back: { row: 1, frames: 1, fps: 1, loop: true },
      },
    });
    const threeScene = new THREE.Scene();
    threeScene.add(playerSprite.root);
    assets.registerObject3D(playerSprite.root, 'persistent');

    const sceneTextures: THREE.Texture[] = [];
    const svgLoader = {
      load: vi.fn(async (url: string, opts: { scope?: 'scene' | 'persistent' }) => {
        const tex = new THREE.Texture();
        sceneTextures.push(tex);
        assets.cacheTexture(`tex:${url}`, tex, opts.scope ?? 'scene');
        return tex;
      }),
    } as unknown as SvgTextureLoader;

    const clearScopeSpy = vi.fn();
    const propLoader = {
      spawn: vi.fn(async (modelUrl: string) => {
        const root = new THREE.Group();
        root.name = modelUrl;
        root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
        return {
          root,
          footprint: { id: 'prop:crate', minX: 3.5, maxX: 4.5, minZ: 1.5, maxZ: 2.5 },
        };
      }),
      clearScope: clearScopeSpy,
    } as unknown as PropLoader;

    const triggerFired = vi.fn();
    const manager = new SceneManager({
      threeScene,
      domElement: createFakeDomElement(),
      manifest: createTestManifest(),
      assets,
      svgLoader,
      propLoader,
      playerSprite,
      onTriggerFired: triggerFired,
    });

    // Load room_a with spawn_entry sitting inside exit_zone (facing: back)
    const runtimeA = await manager.loadEnvironment('room_a', { spawnId: 'spawn_entry' });
    expect(runtimeA.environmentId).toBe('room_a');
    expect(runtimeA.npcSprites).toHaveLength(1);
    expect(runtimeA.decorSprites).toHaveLength(1);
    expect(playerSprite.getPosition()).toEqual({ x: 1.5, z: 1.5 });
    expect(playerSprite.getFacing()).toBe('back');
    expect(playerSprite.getCurrentAnimation()).toBe('idle_back');

    // Prop footprint without explicit Tiled collider is added to NavGrid automatically
    expect(runtimeA.builtMap.navGrid.isBlockedAt(4.0, 2.0, 0.25, { ignoreCircles: true })).toBe(true);

    // Spawning inside exit_zone must NOT immediately fire the enter trigger
    expect(runtimeA.interactions.updatePlayerPosition(1.5, 1.5)).toHaveLength(0);
    expect(triggerFired).not.toHaveBeenCalled();

    // pngUrl on npc_guard took precedence over svgUrl
    expect(svgLoader.load).toHaveBeenCalledWith('/sprites/guard.png', expect.anything());

    // Transition to room_b with explicit saved coordinates; room_a scene resources must dispose
    const roomATexSpies = sceneTextures.map((t) => vi.spyOn(t, 'dispose'));
    const runtimeB = await manager.loadEnvironment('room_b', {
      position: { x: 3.25, z: 2.75 },
      facing: 'left',
    });

    expect(clearScopeSpy).toHaveBeenCalledWith('scene');
    for (const spy of roomATexSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
    expect(persistentDisposeSpy).not.toHaveBeenCalled();
    expect(assets.getTexture('hero_persistent')).toBe(persistentTex);

    // Explicit save coordinates override spawnId and flat lighting applies to playerSprite
    expect(runtimeB.environmentId).toBe('room_b');
    expect(playerSprite.getPosition()).toEqual({ x: 3.25, z: 2.75 });
    expect(playerSprite.getFacing()).toBe('left');
    expect(playerSprite.material.emissiveIntensity).toBeGreaterThan(0);

    // Unload removes all scene objects leaving only persistent playerSprite in threeScene
    const disposedCount = manager.unloadCurrent();
    expect(disposedCount).toBeGreaterThan(0);
    expect(manager.getActive()).toBeNull();
    expect(threeScene.children).toEqual([playerSprite.root]);
  });

  it('rejects unknown environments or explore environments missing mapUrl', async () => {
    const assets = new AssetManager();
    const playerSprite = new PaperSprite({ texture: new THREE.Texture(), worldHeight: 2.0 });
    const manager = new SceneManager({
      threeScene: new THREE.Scene(),
      domElement: createFakeDomElement(),
      manifest: createTestManifest(),
      assets,
      svgLoader: {} as SvgTextureLoader,
      propLoader: { clearScope: vi.fn() } as unknown as PropLoader,
      playerSprite,
      onTriggerFired: vi.fn(),
    });

    await expect(manager.loadEnvironment('nonexistent')).rejects.toThrow(/Unknown environment/);
    await expect(manager.loadEnvironment('broken_no_map')).rejects.toThrow(/missing required mapUrl/);
  });
});
