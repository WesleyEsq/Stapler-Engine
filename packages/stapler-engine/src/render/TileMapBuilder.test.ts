import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  TileMapBuilder,
  buildFloorEdgeOverhangGeometry,
  createEdgeOverhangMaskTexture,
  parseTiledMap,
  wallSegmentToAabbs,
} from './TileMapBuilder';

function createSampleLShapedTmj() {
  // 4x3 L-shaped map: top-right 2x1 cells (col 2,3 row 0) are void (GID 0)
  const floorData = [
    1, 1, 0, 0,
    1, 1, 1, 1,
    1, 1, 1, 1,
  ];
  // Block tile (1, 1) via collision layer
  const collisionData = [
    0, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 0,
  ];

  return {
    width: 4,
    height: 3,
    tilewidth: 32,
    tileheight: 32,
    properties: [
      { name: 'wallNorth', type: 'float', value: 3.5 },
      { name: 'wallSouth', type: 'float', value: 0 },
      { name: 'wallEast', type: 'float', value: 3.5 },
      { name: 'wallWest', type: 'float', value: 3.5 },
    ],
    layers: [
      { name: 'floor', type: 'tilelayer', data: floorData },
      { name: 'collision', type: 'tilelayer', data: collisionData },
      {
        name: 'interior_walls',
        type: 'objectgroup',
        objects: [
          {
            id: 1,
            name: 'partition_a',
            x: 64, // col 2.0
            y: 32, // row 1.0
            width: 6, // ~0.1875 tiles thick
            height: 32, // 1.0 tile long
            properties: [{ name: 'height', type: 'float', value: 2.5 }],
          },
        ],
      },
      {
        name: 'objects',
        type: 'objectgroup',
        objects: [
          {
            id: 10,
            name: 'spawn_entry',
            type: 'spawn',
            x: 16,
            y: 48,
            properties: [{ name: 'facing', type: 'string', value: 'right' }],
          },
          {
            id: 11,
            name: 'exit_zone',
            type: 'trigger',
            x: 96,
            y: 64,
            width: 32,
            height: 32,
            properties: [
              { name: 'triggerMode', type: 'string', value: 'enter' },
              { name: 'targetEnv', type: 'string', value: 'hallway' },
              { name: 'targetSpawnId', type: 'string', value: 'from_room' },
              { name: 'oneShot', type: 'bool', value: true },
            ],
          },
          {
            id: 12,
            name: 'ada_patrol',
            type: 'patrol',
            x: 32,
            y: 64,
            polyline: [
              { x: 0, y: 0 },
              { x: 64, y: 0 },
            ],
          },
          {
            id: 13,
            name: 'ada',
            type: 'npc',
            x: 32,
            y: 64,
            properties: [
              { name: 'spriteId', type: 'string', value: 'ada' },
              { name: 'patrolPath', type: 'string', value: 'ada_patrol' },
              { name: 'patrolMode', type: 'string', value: 'pingpong' },
              { name: 'moveSpeed', type: 'float', value: 2.0 },
            ],
          },
        ],
      },
    ],
  };
}

describe('TileMapBuilder & parseTiledMap', () => {
  it('enforces engine maxDimension and maxTiles budgets', () => {
    const oversized = {
      width: 65,
      height: 10,
      layers: [{ name: 'floor', type: 'tilelayer', data: new Array(650).fill(1) }],
    };
    expect(() => parseTiledMap(oversized)).toThrow(/exceeds engine tile budget/);

    const tooManyTiles = {
      width: 50,
      height: 50,
      layers: [{ name: 'floor', type: 'tilelayer', data: new Array(2500).fill(1) }],
    };
    expect(() => parseTiledMap(tooManyTiles, { maxTiles: 1000 })).toThrow(
      /exceeds engine tile budget/,
    );
  });

  it('skips void GID=0 floor tiles in merged geometry and marks them blocked in NavGrid', () => {
    const parsed = parseTiledMap(createSampleLShapedTmj());
    const built = TileMapBuilder.build(parsed);

    // 10 non-empty floor tiles out of 12 total => 40 vertices, 60 indices
    const posAttr = built.floorMesh.geometry.getAttribute('position');
    const indexAttr = built.floorMesh.geometry.getIndex();
    expect(posAttr.count).toBe(10 * 4);
    expect(indexAttr?.count).toBe(10 * 6);

    // Void cells (2,0) & (3,0) + collision cell (1,1) are blocked; (0,0) is walkable
    expect(built.navGrid.isTileBlocked(2, 0)).toBe(true);
    expect(built.navGrid.isTileBlocked(3, 0)).toBe(true);
    expect(built.navGrid.isTileBlocked(1, 1)).toBe(true);
    expect(built.navGrid.isTileWalkable(0, 0)).toBe(true);
  });

  it('builds border walls (omitting height 0) and registers interior_walls as AABB colliders', () => {
    const parsed = parseTiledMap(createSampleLShapedTmj());
    const built = TileMapBuilder.build(parsed);

    // 3 border walls (north, east, west; south=0 omitted) + 1 interior wall = 4 wall meshes
    expect(built.wallGroup.children).toHaveLength(4);
    expect(built.navGrid.getStaticBoxes()).toHaveLength(1);
    expect(built.navGrid.isBlockedAt(2.09, 1.5, 0.25, { ignoreCircles: true })).toBe(true);
  });

  it('parses spawns, enter triggers, patrol polylines, and NPC definitions in world tile units', () => {
    const parsed = parseTiledMap(createSampleLShapedTmj());

    expect(parsed.spawns.spawn_entry).toEqual({
      id: 'spawn_entry',
      x: 0.5,
      z: 1.5,
      facing: 'right',
    });

    expect(parsed.triggers).toHaveLength(1);
    expect(parsed.triggers[0]).toMatchObject({
      id: 'exit_zone',
      triggerMode: 'enter',
      targetEnv: 'hallway',
      targetSpawnId: 'from_room',
      oneShot: true,
      bounds: { minX: 3, maxX: 4, minZ: 2, maxZ: 3 },
    });

    expect(parsed.patrolPaths.ada_patrol).toEqual([
      { x: 1, z: 2 },
      { x: 3, z: 2 },
    ]);

    expect(parsed.npcs).toHaveLength(1);
    expect(parsed.npcs[0]).toMatchObject({
      id: 'ada',
      patrolPath: 'ada_patrol',
      patrolMode: 'pingpong',
      moveSpeed: 2.0,
    });
  });

  it('builds primitive box, plane, and sphere objects and registers blocking colliders', () => {
    const map = createSampleLShapedTmj();
    const objectsLayer = map.layers.find((l) => l.name === 'objects')! as {
      name: string;
      type: string;
      objects: Array<Record<string, unknown>>;
    };
    objectsLayer.objects.push(
      {
        id: 20,
        name: 'desk_box',
        type: 'primitive',
        x: 32,
        y: 0,
        width: 32,
        height: 16,
        properties: [
          { name: 'shape', type: 'string', value: 'box' },
          { name: 'heightY', type: 'float', value: 0.9 },
          { name: 'elevationY', type: 'float', value: 0 },
          { name: 'color', type: 'string', value: '#8b6f56' },
          { name: 'blocksMovement', type: 'bool', value: true },
        ],
      },
      {
        id: 21,
        name: 'rug_plane',
        type: 'primitive',
        x: 0,
        y: 32,
        width: 32,
        height: 32,
        properties: [
          { name: 'shape', type: 'string', value: 'plane' },
          { name: 'elevationY', type: 'float', value: 0.015 },
          { name: 'color', type: 'string', value: '#c47b5a' },
        ],
      },
      {
        id: 22,
        name: 'lamp_bulb',
        type: 'primitive',
        x: 32,
        y: 0,
        width: 12.8,
        height: 12.8,
        properties: [
          { name: 'shape', type: 'string', value: 'sphere' },
          { name: 'elevationY', type: 'float', value: 0.9 },
          { name: 'color', type: 'string', value: '#ffcf87' },
          { name: 'emissive', type: 'string', value: '#ff9d5c' },
          { name: 'emissiveIntensity', type: 'float', value: 1.5 },
        ],
      },
    );

    const parsed = parseTiledMap(map);
    expect(parsed.primitives).toHaveLength(3);

    const built = TileMapBuilder.build(parsed);
    expect(built.primitiveGroup.children).toHaveLength(3);

    const deskMesh = built.primitiveGroup.getObjectByName('desk_box')!;
    expect(deskMesh.position.x).toBeCloseTo(1.5, 4);
    expect(deskMesh.position.y).toBeCloseTo(0.45, 4);
    expect(deskMesh.position.z).toBeCloseTo(0.25, 4);

    const rugMesh = built.primitiveGroup.getObjectByName('rug_plane')!;
    expect(rugMesh.position.y).toBeCloseTo(0.015, 4);
    expect(rugMesh.rotation.x).toBeCloseTo(-Math.PI / 2, 4);

    const bulbMesh = built.primitiveGroup.getObjectByName('lamp_bulb')!;
    expect(bulbMesh.position.y).toBeCloseTo(1.1, 4);
    expect(bulbMesh.castShadow).toBe(false);

    // Blocking desk AABB covers x=[1..2], z=[0..0.5]
    expect(built.navGrid.isBlockedAt(1.5, 0.25, 0.2, { ignoreCircles: true })).toBe(true);
    // Non-blocking rug leaves (0.5, 1.5) walkable
    expect(built.navGrid.isBlockedAt(0.5, 1.5, 0.2, { ignoreCircles: true })).toBe(false);
  });

  it('masks Tiled flip bits, builds diagonal polyline wall AABB chains, maps floorAtlas UVs, and parses prop/sprite/light objects', () => {
    // Upper flip/rotation bit (0x80000000) combined with GID 2
    const flippedGid = (0x80000000 | 2) >>> 0;
    const raw = {
      width: 3,
      height: 2,
      tilewidth: 32,
      tileheight: 32,
      layers: [
        { name: 'floor', type: 'tilelayer', data: [1, flippedGid, 3, 4, 0, 1] },
        {
          name: 'interior_walls',
          type: 'objectgroup',
          objects: [
            {
              id: 50,
              name: 'diag_wall',
              x: 0,
              y: 0,
              polyline: [
                { x: 0, y: 0 },
                { x: 64, y: 32 },
              ],
              properties: [
                { name: 'height', type: 'float', value: 2.0 },
                { name: 'thickness', type: 'float', value: 0.2 },
              ],
            },
          ],
        },
        {
          name: 'objects',
          type: 'objectgroup',
          objects: [
            {
              id: 60,
              name: 'desk_glb',
              type: 'prop_glb',
              x: 32,
              y: 0,
              width: 32,
              height: 16,
              properties: [
                { name: 'modelUrl', type: 'string', value: '/models/desk.glb' },
                { name: 'scale', type: 'float', value: 1.5 },
              ],
            },
            {
              id: 61,
              name: 'ghost_glb',
              type: 'prop_glb',
              x: 0,
              y: 0,
              width: 32,
              height: 32,
              properties: [
                { name: 'modelUrl', type: 'string', value: '/models/fog.glb' },
                { name: 'collider', type: 'string', value: 'none' },
              ],
            },
            {
              id: 62,
              name: 'lamp',
              type: 'light',
              x: 48,
              y: 16,
              properties: [
                { name: 'lightType', type: 'string', value: 'point' },
                { name: 'intensity', type: 'float', value: 6 },
                { name: 'heightY', type: 'float', value: 2.5 },
              ],
            },
          ],
        },
      ],
    };

    const parsed = parseTiledMap(raw);
    expect(parsed.floorGids[1]).toBe(2); // Flip bit masked out cleanly
    expect(parsed.props).toHaveLength(2);
    expect(parsed.props[0]?.collider).toEqual({ id: 'prop:desk_glb', minX: 1, maxX: 2, minZ: 0, maxZ: 0.5 });
    expect(parsed.props[1]?.collider).toBeUndefined();
    expect(parsed.lights).toHaveLength(1);
    expect(parsed.lights[0]).toMatchObject({ type: 'point', intensity: 6, position: [1.5, 2.5, 0.5] });

    // Diagonal polyline splits into a chain of overlapping AABBs
    expect(parsed.interiorWalls).toHaveLength(1);
    const diagBoxes = wallSegmentToAabbs(parsed.interiorWalls[0]!);
    expect(diagBoxes.length).toBeGreaterThan(2);

    // Building with a 2x2 tileset atlas assigns tile-atlas UVs cleanly
    const built = TileMapBuilder.build(parsed, {
      floorAtlas: { texture: new THREE.Texture(), columns: 2, rows: 2, firstGid: 1 },
    });
    const uvs = built.floorMesh.geometry.getAttribute('uv');
    // Tile 0 (GID 1 -> col 0, row 0): u in [0, 0.5], v in [0.5, 1.0]
    expect(uvs.getX(0)).toBeCloseTo(0, 5);
    expect(uvs.getY(0)).toBeCloseTo(1, 5);
    expect(uvs.getX(2)).toBeCloseTo(0.5, 5);
    expect(uvs.getY(2)).toBeCloseTo(0.5, 5);
    // Tile 1 (GID 2 -> col 1, row 0): u in [0.5, 1.0]
    expect(uvs.getX(4)).toBeCloseTo(0.5, 5);
    expect(uvs.getX(6)).toBeCloseTo(1.0, 5);

    // Missing or wrong-length floor layer fails clearly
    expect(() => parseTiledMap({ width: 2, height: 2, layers: [] })).toThrow(/missing required "floor"/);
    expect(() =>
      parseTiledMap({ width: 2, height: 2, layers: [{ name: 'floor', type: 'tilelayer', data: [1] }] }),
    ).toThrow(/does not match map size/);
  });

  it('generates dual-UV cardinal edge strips and inner 90-degree corner tufts for floor edgeOverhangs', () => {
    // 4x4 grid with an L-shaped stone road (GID 4) surrounded by grass (GID 1)
    // Row 0: 1, 1, 1, 1
    // Row 1: 1, 4, 4, 1
    // Row 2: 1, 4, 1, 1   <- (1,1) has inner SE grass corner at (2,2)!
    // Row 3: 1, 1, 1, 1
    const floorGids = new Uint32Array([
      1, 1, 1, 1,
      1, 4, 4, 1,
      1, 4, 1, 1,
      1, 1, 1, 1,
    ]);
    const raw = {
      width: 4,
      height: 4,
      tilewidth: 32,
      tileheight: 32,
      layers: [{ name: 'floor', type: 'tilelayer', data: Array.from(floorGids) }],
    };
    const parsed = parseTiledMap(raw);
    const rule = { fromGids: [1], overGids: [4], depth: 0.25, style: 'scalloped' as const };

    // Tile (1,1): N + W cardinal + SE inner diagonal corner = 3 quads
    // Tile (2,1): N + E + S cardinal = 3 quads
    // Tile (1,2): W + E + S cardinal = 3 quads
    // Total = 9 overhang quads
    const { geometry, quadCount } = buildFloorEdgeOverhangGeometry(
      parsed,
      { columns: 4, rows: 1, firstGid: 1, atlasWidth: 256, atlasHeight: 64, tilePaddingPx: 4 },
      rule,
    );
    expect(quadCount).toBe(9);
    expect(geometry.getAttribute('uv').count).toBe(36);
    expect(geometry.getAttribute('uv1').count).toBe(36);
    geometry.dispose();

    const maskTex = createEdgeOverhangMaskTexture('scalloped');
    expect(maskTex.channel).toBe(1);
    expect(maskTex.image.width).toBe(256);
    expect(maskTex.image.height).toBe(128);
    maskTex.dispose();

    const built = TileMapBuilder.build(parsed, {
      floorAtlas: {
        texture: new THREE.Texture(),
        columns: 4,
        rows: 1,
        firstGid: 1,
        edgeOverhangs: [rule],
      },
    });
    expect(built.floorOverhangGroup).toBeDefined();
    expect(built.floorOverhangGroup?.children).toHaveLength(1);
    const mesh = built.floorOverhangGroup!.children[0] as THREE.Mesh;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect(mat.alphaMap?.channel).toBe(1);
    expect(mat.alphaTest).toBeCloseTo(0.45, 5);
  });
});
