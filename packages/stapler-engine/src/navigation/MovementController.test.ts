import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaperSprite } from '../render/PaperSprite';
import { InteractionSystem } from './InteractionSystem';
import { MovementController } from './MovementController';
import { NavGrid } from './NavGrid';

class FakeEventTarget {
  readonly listeners = new Map<string, Set<(e: unknown) => void>>();
  readonly style = { cursor: '' };

  addEventListener(type: string, fn: (e: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (e: unknown) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  dispatch(type: string, event: Record<string, unknown>): void {
    for (const fn of Array.from(this.listeners.get(type) ?? [])) {
      fn(event);
    }
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: 800, height: 600 };
  }
}

function createHarness(
  options: {
    controlMode?: 'point_and_click' | 'direct_action';
    onFloorClick?: (tile: { col: number; row: number; x: number; z: number }) => boolean;
    onFloorHover?: (tile: { col: number; row: number; x: number; z: number } | null) => void;
  } = {},
) {
  const fakeWindow = new FakeEventTarget();
  const fakeDom = new FakeEventTarget();
  vi.stubGlobal('window', fakeWindow);

  const grid = new NavGrid(10, 10);
  const floorGeo = new THREE.PlaneGeometry(10, 10);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(5, 0, 5);
  const floorMesh = new THREE.Mesh(floorGeo, new THREE.MeshBasicMaterial());
  floorMesh.updateMatrixWorld(true);

  // Camera centered directly above (5, 5) looking straight down at the floor
  const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100);
  camera.position.set(5, 10, 5);
  camera.up.set(0, 0, -1);
  camera.lookAt(5, 0, 5);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const sprite = new PaperSprite({
    texture: new THREE.Texture(),
    worldHeight: 2.0,
    columns: 4,
    rows: 4,
    animations: {
      idle: { row: 0, frames: 1, fps: 1, loop: true },
      walk_front: { row: 1, frames: 4, fps: 8, loop: true },
      idle_back: { row: 2, frames: 1, fps: 1, loop: true },
      walk_back: { row: 3, frames: 4, fps: 8, loop: true },
    },
  });
  sprite.setPosition(2, 5);

  const onTriggerFired = vi.fn();
  const onNearestChanged = vi.fn();
  const onPathChanged = vi.fn();
  const interactions = new InteractionSystem({ onTriggerFired });

  const controller = new MovementController({
    domElement: fakeDom as unknown as HTMLElement,
    camera,
    floorMesh,
    sprite,
    navGrid: grid,
    interactions,
    moveSpeed: 4.0,
    agentRadius: 0.28,
    controlMode: options.controlMode,
    onPathChanged,
    onNearestChanged,
    onFloorHover: options.onFloorHover,
    onFloorClick: options.onFloorClick,
  });

  return {
    fakeWindow,
    fakeDom,
    grid,
    camera,
    floorMesh,
    sprite,
    interactions,
    controller,
    onTriggerFired,
    onNearestChanged,
    onPathChanged,
  };
}

describe('MovementController', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('moves with WASD, updates walk_back/idle_back animations, fires enter zones, and cancels click paths on keyboard input', () => {
    const h = createHarness();
    h.interactions.registerZone({
      id: 'north_zone',
      bounds: { minX: 1, maxX: 3, minZ: 3, maxZ: 4 },
      oneShot: true,
      scriptId: 'zone_script',
    });

    // Click center of screen -> raycasts floor center (5, 5)
    h.fakeDom.dispatch('pointerdown', { button: 0, clientX: 400, clientY: 300 });
    expect(h.controller.clickMarker.visible).toBe(true);
    expect(h.onPathChanged).toHaveBeenCalled();

    // Pressing KeyW immediately cancels click path and moves north (-Z)
    h.fakeWindow.dispatch('keydown', { code: 'KeyW', repeat: false, preventDefault: vi.fn() });
    expect(h.controller.clickMarker.visible).toBe(false);

    for (let i = 0; i < 8; i += 1) {
      h.controller.update(0.05);
    }
    expect(h.sprite.getPosition().z).toBeLessThan(3.6);
    expect(h.sprite.getFacing()).toBe('back');
    expect(h.sprite.getCurrentAnimation()).toBe('walk_back');
    expect(h.onTriggerFired).toHaveBeenCalledWith(expect.objectContaining({ id: 'north_zone' }));

    // Releasing KeyW settles into idle_back
    h.fakeWindow.dispatch('keyup', { code: 'KeyW' });
    h.controller.update(0.05);
    expect(h.sprite.getCurrentAnimation()).toBe('idle_back');

    h.controller.dispose();
  });

  it('walks to a clicked interactable hitbox and activates it on arrival', () => {
    const h = createHarness();
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, 1.4));
    hitbox.position.set(5, 1, 5);
    hitbox.updateMatrixWorld(true);

    h.interactions.registerInteractable({
      id: 'terminal',
      kind: 'trigger',
      x: 5,
      z: 5,
      interactionRadius: 1.25,
      hitbox,
      scriptId: 'terminal_script',
    });

    // Player starts at (2, 5); click center (5, 5) hits terminal hitbox
    h.fakeDom.dispatch('pointerdown', { button: 0, clientX: 400, clientY: 300 });
    expect(h.onTriggerFired).not.toHaveBeenCalled();

    // Step forward at 4.0 tiles/sec until within interactionRadius (1.25)
    for (let i = 0; i < 20; i += 1) {
      h.controller.update(0.05);
    }

    expect(h.onTriggerFired).toHaveBeenCalledTimes(1);
    expect(h.onTriggerFired).toHaveBeenCalledWith(expect.objectContaining({ id: 'terminal' }));
    expect(h.controller.clickMarker.visible).toBe(false);
    h.controller.dispose();
  });

  it('respects interactCooldownSec, ignores repeat Spacebar presses, disables cleanly, and detaches listeners on dispose()', () => {
    const h = createHarness();
    h.interactions.registerInteractable({
      id: 'desk',
      kind: 'trigger',
      x: 2.8,
      z: 5,
      interactionRadius: 1.3,
      scriptId: 'desk_script',
    });

    // Apply post-dialogue cooldown so pressing Space immediately after dialogue does not re-trigger
    h.controller.setEnabled(false);
    h.controller.setEnabled(true, { interactCooldownSec: 0.25 });

    const preventDefault = vi.fn();
    h.fakeWindow.dispatch('keydown', { code: 'Space', repeat: false, preventDefault });
    expect(h.onTriggerFired).not.toHaveBeenCalled();

    // Advance past cooldown; key repeat is still ignored
    h.controller.update(0.3);
    h.fakeWindow.dispatch('keydown', { code: 'Space', repeat: true, preventDefault });
    expect(h.onTriggerFired).not.toHaveBeenCalled();

    // Fresh Space press activates nearest interactable
    h.fakeWindow.dispatch('keydown', { code: 'Space', repeat: false, preventDefault });
    expect(h.onTriggerFired).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    // dispose() removes all registered listeners
    h.controller.dispose();
    expect(h.fakeWindow.listeners.get('keydown')?.size ?? 0).toBe(0);
    expect(h.fakeWindow.listeners.get('keyup')?.size ?? 0).toBe(0);
    expect(h.fakeDom.listeners.get('pointerdown')?.size ?? 0).toBe(0);
    expect(h.fakeDom.listeners.get('pointermove')?.size ?? 0).toBe(0);
  });

  it('disables floor click-to-walk in direct_action mode while keeping WASD, onFloorClick, and in-range clicks active', () => {
    const onFloorClick = vi.fn(() => false);
    const h = createHarness({ controlMode: 'direct_action', onFloorClick });

    // Clicking the floor notifies onFloorClick but does NOT initiate click-to-walk
    h.fakeDom.dispatch('pointerdown', { button: 0, clientX: 400, clientY: 300 });
    expect(onFloorClick).toHaveBeenCalledTimes(1);
    expect(h.controller.clickMarker.visible).toBe(false);
    expect(h.onPathChanged).not.toHaveBeenCalled();

    // Clicking an out-of-range interactable does not auto-walk; clicking in-range activates it
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, 1.4));
    hitbox.position.set(5, 1, 5);
    hitbox.updateMatrixWorld(true);
    h.interactions.registerInteractable({
      id: 'sell_box',
      kind: 'trigger',
      x: 5,
      z: 5,
      interactionRadius: 1.5,
      hitbox,
      action: 'sell_box',
    });

    h.fakeDom.dispatch('pointerdown', { button: 0, clientX: 400, clientY: 300 });
    expect(h.onTriggerFired).not.toHaveBeenCalled();
    expect(h.controller.clickMarker.visible).toBe(false);

    h.sprite.setPosition(4.2, 5);
    h.fakeDom.dispatch('pointerdown', { button: 0, clientX: 400, clientY: 300 });
    expect(h.onTriggerFired).toHaveBeenCalledWith(expect.objectContaining({ id: 'sell_box' }));

    h.controller.dispose();
  });

  it('refreshes floor hover when player/camera moves and clears hover on pointerleave or disable', () => {
    const onFloorHover = vi.fn();
    const h = createHarness({ controlMode: 'direct_action', onFloorHover });

    h.fakeDom.dispatch('pointermove', { clientX: 400, clientY: 300 });
    expect(onFloorHover).toHaveBeenCalledTimes(1);
    expect(onFloorHover).toHaveBeenLastCalledWith(
      expect.objectContaining({ col: 5, row: 5 }),
    );

    // No movement -> refreshHoverIfMoved is a no-op
    h.controller.refreshHoverIfMoved();
    expect(onFloorHover).toHaveBeenCalledTimes(1);

    // Player moves -> refreshHoverIfMoved re-evaluates hover under the stationary pointer
    h.sprite.setPosition(4.5, 5);
    h.controller.refreshHoverIfMoved();
    expect(onFloorHover).toHaveBeenCalledTimes(2);

    // Disabling controller clears active hover
    h.controller.setEnabled(false);
    expect(onFloorHover).toHaveBeenLastCalledWith(null);

    // Re-enabling and hovering then leaving clears active hover
    h.controller.setEnabled(true);
    h.fakeDom.dispatch('pointermove', { clientX: 400, clientY: 300 });
    h.fakeDom.dispatch('pointerleave', {});
    expect(onFloorHover).toHaveBeenLastCalledWith(null);

    h.controller.dispose();
    expect(h.fakeDom.listeners.get('pointerleave')?.size ?? 0).toBe(0);
  });
});
