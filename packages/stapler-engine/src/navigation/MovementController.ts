import * as THREE from 'three';
import type { ControlMode, Vec2 } from '../types/contracts';
import type { PaperSprite } from '../render/PaperSprite';
import type { NavGrid } from './NavGrid';
import { Pathfinder } from './Pathfinder';
import {
  getTargetPos,
  type InteractableTarget,
  type InteractionSystem,
} from './InteractionSystem';

export interface MovementControllerOptions {
  domElement: HTMLElement;
  camera: THREE.Camera;
  floorMesh: THREE.Mesh;
  sprite: PaperSprite;
  navGrid: NavGrid;
  interactions: InteractionSystem;
  moveSpeed?: number;
  agentRadius?: number;
  /** Movement/action scheme (`'point_and_click'` default vs `'direct_action'`). */
  controlMode?: ControlMode;
  /** Called whenever the active click-to-move path changes (for DebugOverlay). */
  onPathChanged?: (waypoints: readonly Vec2[]) => void;
  /** Called whenever the hovered interactable under the pointer changes. */
  onHoverChanged?: (target: InteractableTarget | null) => void;
  /** Called whenever the nearest Spacebar-range interactable changes. */
  onNearestChanged?: (target: InteractableTarget | null) => void;
  /** Optional floor-tile hover callback `(col, row, x, z)` when not hovering an interactable. */
  onFloorHover?: (tile: { col: number; row: number; x: number; z: number } | null) => void;
  /** Optional raw floor pointer-down hook supporting left/right drag tools (runs before interactables). */
  onFloorPointerDown?: (
    tile: { col: number; row: number; x: number; z: number },
    button: number,
    playerPos: Vec2,
  ) => boolean;
  /** Optional floor pointer-up hook paired with `onFloorPointerDown`. */
  onFloorPointerUp?: (
    tile: { col: number; row: number; x: number; z: number } | null,
    button: number,
  ) => void;
  /** Optional floor-tile click hook; return `true` if handled instead of standard walk-to-tile. */
  onFloorClick?: (
    tile: { col: number; row: number; x: number; z: number },
    playerPos: Vec2,
  ) => boolean;
  /** Optional Spacebar fallback when no interactable target is in range; return `true` if handled. */
  onSpaceFallback?: (playerPos: Vec2, facingVec: Vec2) => boolean;
}

/**
 * Milestone 2 hybrid movement & interaction controller:
 * - WASD / Arrow keys: smooth float movement with separate X/Z NavGrid + AABB + NPC sliding.
 * - Point-and-click: 8-way A* with radius-aware string-pulling; clicking an interactable
 *   walks into its `interactionRadius` and activates it on arrival.
 * - Spacebar: interacts with the nearest interactable within range (with facing bias).
 * - Pointer hover cursor & proximity callbacks for UI cues.
 */
export class MovementController {
  readonly clickMarker: THREE.Mesh;

  private readonly domElement: HTMLElement;
  private readonly camera: THREE.Camera;
  private readonly floorMesh: THREE.Mesh;
  private readonly sprite: PaperSprite;
  private readonly navGrid: NavGrid;
  private readonly interactions: InteractionSystem;
  private readonly moveSpeed: number;
  private readonly agentRadius: number;
  private readonly controlMode: ControlMode;
  private readonly onPathChanged?: (waypoints: readonly Vec2[]) => void;
  private readonly onHoverChanged?: (target: InteractableTarget | null) => void;
  private readonly onNearestChanged?: (target: InteractableTarget | null) => void;
  private readonly onFloorHover?: (tile: { col: number; row: number; x: number; z: number } | null) => void;
  private readonly onFloorPointerDown?: (
    tile: { col: number; row: number; x: number; z: number },
    button: number,
    playerPos: Vec2,
  ) => boolean;
  private readonly onFloorPointerUp?: (
    tile: { col: number; row: number; x: number; z: number } | null,
    button: number,
  ) => void;
  private readonly onFloorClick?: (
    tile: { col: number; row: number; x: number; z: number },
    playerPos: Vec2,
  ) => boolean;
  private readonly onSpaceFallback?: (playerPos: Vec2, facingVec: Vec2) => boolean;

  private readonly keysDown = new Set<string>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private waypoints: Vec2[] = [];
  private pendingInteractable: InteractableTarget | null = null;
  private pendingArrivalCallback: (() => void) | null = null;
  private hoveredInteractable: InteractableTarget | null = null;
  private nearestInteractable: InteractableTarget | null = null;
  private lastFacingVec: Vec2 = { x: 1, z: 0 };
  private markerPulse = 0;
  private enabled = true;
  private interactCooldown = 0;
  private lastPointerClient: { x: number; y: number } | null = null;
  private lastHoverEvalPos: {
    px: number;
    pz: number;
    cx: number;
    cy: number;
    cz: number;
  } | null = null;

  constructor(options: MovementControllerOptions) {
    this.domElement = options.domElement;
    this.camera = options.camera;
    this.floorMesh = options.floorMesh;
    this.sprite = options.sprite;
    this.navGrid = options.navGrid;
    this.interactions = options.interactions;
    this.moveSpeed = options.moveSpeed ?? 4.4;
    this.agentRadius = options.agentRadius ?? 0.28;
    this.controlMode = options.controlMode ?? 'point_and_click';
    this.onPathChanged = options.onPathChanged;
    this.onHoverChanged = options.onHoverChanged;
    this.onNearestChanged = options.onNearestChanged;
    this.onFloorHover = options.onFloorHover;
    this.onFloorPointerDown = options.onFloorPointerDown;
    this.onFloorPointerUp = options.onFloorPointerUp;
    this.onFloorClick = options.onFloorClick;
    this.onSpaceFallback = options.onSpaceFallback;

    const ringGeo = new THREE.RingGeometry(0.16, 0.24, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6b4a,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.clickMarker = new THREE.Mesh(ringGeo, ringMat);
    this.clickMarker.position.y = 0.025;
    this.clickMarker.visible = false;

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('pointerup', this.onPointerUp);
    }
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerleave', this.onPointerLeave);
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  setEnabled(
    enabled: boolean,
    options: { interactCooldownSec?: number; snapToIdle?: boolean } = {},
  ): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keysDown.clear();
      this.cancelPath();
      this.setHovered(null);
      this.onFloorHover?.(null);
      this.lastHoverEvalPos = null;
      this.sprite.setMoving(false);
      if (options.snapToIdle ?? true) {
        this.playIdleAnimation();
      }
    } else if (options.interactCooldownSec && options.interactCooldownSec > 0) {
      this.interactCooldown = Math.max(this.interactCooldown, options.interactCooldownSec);
      this.refreshHover();
    }
  }

  cancelPath(): void {
    this.waypoints = [];
    this.pendingInteractable = null;
    this.pendingArrivalCallback = null;
    this.clickMarker.visible = false;
    this.onPathChanged?.([]);
  }

  /**
   * Finds a walkable path near `targetPos` (within `arrivalRadius`), walks there,
   * and executes `callback` upon arrival. Returns `false` if unreachable.
   */
  walkToAndExecute(targetPos: Vec2, arrivalRadius: number, callback: () => void): boolean {
    const pos = this.sprite.getPosition();
    if (Math.hypot(targetPos.x - pos.x, targetPos.z - pos.z) <= arrivalRadius) {
      this.cancelPath();
      callback();
      return true;
    }

    const approach = this.interactions.findApproachPoint(
      this.navGrid,
      pos,
      { id: '__tile_target', kind: 'prop', x: targetPos.x, z: targetPos.z, interactionRadius: arrivalRadius },
      this.agentRadius,
    );
    const goal = approach ?? targetPos;
    const path = Pathfinder.findPath(this.navGrid, pos, goal, {
      agentRadius: this.agentRadius,
      smooth: true,
    });
    if (path.length === 0) return false;

    this.waypoints = path;
    this.pendingInteractable = null;
    this.pendingArrivalCallback = callback;
    const end = path[path.length - 1]!;
    this.clickMarker.position.set(end.x, 0.025, end.z);
    this.clickMarker.visible = true;
    this.markerPulse = 0;
    this.onPathChanged?.([pos, ...path]);
    return true;
  }

  getNearestInteractable(): InteractableTarget | null {
    return this.nearestInteractable;
  }

  getLastFacingVec(): Vec2 {
    return { ...this.lastFacingVec };
  }

  /** Returns `true` when the player is actively moving via keyboard or click-path. */
  isMoving(): boolean {
    if (!this.enabled) return false;
    if (this.waypoints.length > 0) return true;
    return (
      this.keysDown.has('KeyW') ||
      this.keysDown.has('KeyA') ||
      this.keysDown.has('KeyS') ||
      this.keysDown.has('KeyD') ||
      this.keysDown.has('ArrowUp') ||
      this.keysDown.has('ArrowDown') ||
      this.keysDown.has('ArrowLeft') ||
      this.keysDown.has('ArrowRight')
    );
  }

  faceToward(targetX: number, targetZ: number): void {
    const pos = this.sprite.getPosition();
    const dx = targetX - pos.x;
    const dz = targetZ - pos.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    this.lastFacingVec = { x: dx / len, z: dz / len };
    this.updateSpriteFacing(dx / len, dz / len);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const code = e.code;

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.keysDown.add(code);
      this.cancelPath();
      return;
    }

    if (code === 'Space' && !e.repeat) {
      if (this.interactCooldown > 0) return;
      const pos = this.sprite.getPosition();
      const target = this.interactions.findNearestInteractable(
        pos.x,
        pos.z,
        this.lastFacingVec.x,
        this.lastFacingVec.z,
      );
      if (target) {
        e.preventDefault();
        this.cancelPath();
        this.interactions.activateInteractable(target);
      } else if (this.onSpaceFallback?.(pos, this.lastFacingVec)) {
        e.preventDefault();
        this.cancelPath();
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
      this.lastPointerClient = { x: e.clientX, y: e.clientY };
    }
    if (!this.enabled) return;
    if (this.lastPointerClient) {
      this.evaluateHoverAt(this.lastPointerClient.x, this.lastPointerClient.y);
    } else {
      const target = this.raycastInteractable(e);
      this.setHovered(target);
      if (target) {
        this.onFloorHover?.(null);
        return;
      }
      if (this.onFloorHover) {
        this.onFloorHover(this.raycastFloor(e));
      }
    }
  };

  private readonly onPointerLeave = (): void => {
    this.lastPointerClient = null;
    this.lastHoverEvalPos = null;
    this.setHovered(null);
    this.onFloorHover?.(null);
  };

  /** Re-evaluates pointer hover under the last known cursor coordinates. */
  refreshHover(): void {
    if (!this.enabled || !this.lastPointerClient) return;
    this.evaluateHoverAt(this.lastPointerClient.x, this.lastPointerClient.y);
  }

  /** Re-evaluates pointer hover only when player or camera moved since last evaluation. */
  refreshHoverIfMoved(): void {
    if (!this.enabled || !this.lastPointerClient) return;
    const pos = this.sprite.getPosition();
    const cam = this.camera.position;
    const prev = this.lastHoverEvalPos;
    if (
      prev &&
      Math.abs(pos.x - prev.px) < 1e-4 &&
      Math.abs(pos.z - prev.pz) < 1e-4 &&
      Math.abs(cam.x - prev.cx) < 1e-4 &&
      Math.abs(cam.y - prev.cy) < 1e-4 &&
      Math.abs(cam.z - prev.cz) < 1e-4
    ) {
      return;
    }
    this.evaluateHoverAt(this.lastPointerClient.x, this.lastPointerClient.y);
  }

  private evaluateHoverAt(clientX: number, clientY: number): void {
    const pos = this.sprite.getPosition();
    const cam = this.camera.position;
    this.lastHoverEvalPos = { px: pos.x, pz: pos.z, cx: cam.x, cy: cam.y, cz: cam.z };

    this.updatePointerNdcFromClient(clientX, clientY);
    const target = this.raycastInteractableFromCurrentNdc();
    this.setHovered(target);
    if (target) {
      this.onFloorHover?.(null);
      return;
    }
    if (this.onFloorHover) {
      this.onFloorHover(this.raycastFloorFromCurrentNdc());
    }
  }

  private suppressNextContextMenu = false;

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.suppressNextContextMenu) {
      e.preventDefault();
      this.suppressNextContextMenu = false;
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.onFloorPointerUp) return;
    if (e.button !== 0 && e.button !== 2) return;
    const hit = this.raycastFloor(e);
    this.onFloorPointerUp(hit, e.button);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled || (e.button !== 0 && e.button !== 2)) return;

    const pos = this.sprite.getPosition();

    if (this.onFloorPointerDown) {
      const hitTile = this.raycastFloor(e);
      if (hitTile && this.onFloorPointerDown(hitTile, e.button, pos)) {
        if (e.button === 2) {
          this.suppressNextContextMenu = true;
        }
        return;
      }
    }

    if (e.button !== 0) return;

    // 1. Check clickable interactables first
    const clickedTarget = this.raycastInteractable(e);
    if (clickedTarget) {
      const tPos = getTargetPos(clickedTarget);
      const dist = Math.hypot(tPos.x - pos.x, tPos.z - pos.z);
      if (dist <= clickedTarget.interactionRadius) {
        this.cancelPath();
        this.interactions.activateInteractable(clickedTarget);
        return;
      }

      if (this.controlMode === 'direct_action') {
        return;
      }

      const approach = this.interactions.findApproachPoint(
        this.navGrid,
        pos,
        clickedTarget,
        this.agentRadius,
      );
      if (!approach) return;

      const path = Pathfinder.findPath(this.navGrid, pos, approach, {
        agentRadius: this.agentRadius,
        smooth: true,
      });
      if (path.length > 0) {
        this.waypoints = path;
        this.pendingInteractable = clickedTarget;
        const end = path[path.length - 1]!;
        this.clickMarker.position.set(end.x, 0.025, end.z);
        this.clickMarker.visible = true;
        this.markerPulse = 0;
        this.onPathChanged?.([pos, ...path]);
      }
      return;
    }

    // 2. Otherwise raycast against floor plane
    const hitTile = this.raycastFloor(e);
    if (!hitTile) return;

    if (this.onFloorClick?.(hitTile, pos)) {
      return;
    }

    if (this.controlMode === 'direct_action') {
      return;
    }

    const path = Pathfinder.findPath(
      this.navGrid,
      pos,
      { x: hitTile.x, z: hitTile.z },
      { agentRadius: this.agentRadius, smooth: true },
    );
    if (path.length === 0) return;

    this.waypoints = path;
    this.pendingInteractable = null;
    const end = path[path.length - 1]!;
    this.clickMarker.position.set(end.x, 0.025, end.z);
    this.clickMarker.visible = true;
    this.markerPulse = 0;
    this.onPathChanged?.([pos, ...path]);
  };

  update(dt: number): void {
    const pos = this.sprite.getPosition();

    if (this.interactCooldown > 0) {
      this.interactCooldown = Math.max(0, this.interactCooldown - dt);
    }

    if (!this.enabled) {
      this.sprite.setMoving(false);
      this.playIdleAnimation();
      return;
    }

    let dx = 0;
    let dz = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) dx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) dx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) dz -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) dz += 1;

    if (dx !== 0 || dz !== 0) {
      const len = Math.hypot(dx, dz);
      const dirX = dx / len;
      const dirZ = dz / len;
      const next = this.navGrid.moveWithSlide(
        pos.x,
        pos.z,
        dirX * this.moveSpeed * dt,
        dirZ * this.moveSpeed * dt,
        this.agentRadius,
      );
      const moved = Math.hypot(next.x - pos.x, next.z - pos.z) > 1e-4;
      this.sprite.setPosition(next.x, next.z);
      this.lastFacingVec = { x: dirX, z: dirZ };
      this.updateSpriteFacing(dirX, dirZ);
      this.applyMovementAnimation(moved, dirZ);
      this.afterPositionUpdate(next.x, next.z);
      return;
    }

    if (this.waypoints.length > 0) {
      // If approaching a moving interactable and already within range, trigger immediately
      if (this.pendingInteractable) {
        const tPos = getTargetPos(this.pendingInteractable);
        if (Math.hypot(tPos.x - pos.x, tPos.z - pos.z) <= this.pendingInteractable.interactionRadius) {
          const toActivate = this.pendingInteractable;
          this.cancelPath();
          this.sprite.setMoving(false);
          this.playIdleAnimation();
          this.interactions.activateInteractable(toActivate);
          this.afterPositionUpdate(pos.x, pos.z);
          return;
        }
      }

      const target = this.waypoints[0]!;
      const toX = target.x - pos.x;
      const toZ = target.z - pos.z;
      const dist = Math.hypot(toX, toZ);
      const step = this.moveSpeed * dt;

      if (dist <= step || dist < 0.04) {
        const next = this.navGrid.moveWithSlide(pos.x, pos.z, toX, toZ, this.agentRadius);
        this.sprite.setPosition(next.x, next.z);
        this.waypoints.shift();
        this.onPathChanged?.(this.waypoints.length > 0 ? [next, ...this.waypoints] : []);

        if (this.waypoints.length === 0) {
          const toActivate = this.pendingInteractable;
          const arrivalCb = this.pendingArrivalCallback;
          this.pendingInteractable = null;
          this.pendingArrivalCallback = null;
          this.clickMarker.visible = false;
          this.sprite.setMoving(false);
          this.playIdleAnimation();
          if (toActivate) {
            const tPos = getTargetPos(toActivate);
            if (Math.hypot(tPos.x - next.x, tPos.z - next.z) <= toActivate.interactionRadius + 0.35) {
              this.interactions.activateInteractable(toActivate);
            }
          } else if (arrivalCb) {
            arrivalCb();
          }
        }
        this.afterPositionUpdate(next.x, next.z);
        return;
      }

      const dirX = toX / dist;
      const dirZ = toZ / dist;
      const next = this.navGrid.moveWithSlide(
        pos.x,
        pos.z,
        dirX * step,
        dirZ * step,
        this.agentRadius,
      );
      const movedDist = Math.hypot(next.x - pos.x, next.z - pos.z);

      // If blocked (e.g. an NPC stepped into our path), stop cleanly rather than jittering
      if (movedDist < step * 0.08) {
        this.cancelPath();
        this.sprite.setMoving(false);
        this.playIdleAnimation();
        this.afterPositionUpdate(pos.x, pos.z);
        return;
      }

      this.sprite.setPosition(next.x, next.z);
      this.lastFacingVec = { x: dirX, z: dirZ };
      this.updateSpriteFacing(dirX, dirZ);
      this.applyMovementAnimation(true, dirZ);

      this.markerPulse += dt * 6;
      const s = 1 + Math.sin(this.markerPulse) * 0.14;
      this.clickMarker.scale.set(s, s, s);

      this.afterPositionUpdate(next.x, next.z);
      return;
    }

    this.sprite.setMoving(false);
    this.playIdleAnimation();
    this.afterPositionUpdate(pos.x, pos.z);
  }

  private playIdleAnimation(): void {
    if (this.sprite.isPlayingOneShot()) return;
    if (this.sprite.getFacing() === 'back' && this.sprite.hasAnimation('idle_back')) {
      this.sprite.playAnimation('idle_back');
    } else {
      this.sprite.playAnimation('idle');
    }
  }

  private updateSpriteFacing(dirX: number, dirZ: number): void {
    if (Math.abs(dirX) >= Math.abs(dirZ) && Math.abs(dirX) > 0.04) {
      this.sprite.setFacing(dirX > 0 ? 'right' : 'left');
    } else if (Math.abs(dirZ) > 0.04) {
      if (Math.abs(dirX) > 0.08) {
        this.sprite.setFacingRight(dirX > 0);
      }
      this.sprite.setFacing(dirZ < 0 ? 'back' : 'front');
    }
  }

  private applyMovementAnimation(moving: boolean, dirZ: number): void {
    this.sprite.setMoving(moving);
    if (this.sprite.isPlayingOneShot()) return;
    if (!moving) {
      this.playIdleAnimation();
      return;
    }
    if (dirZ < -0.5 && this.sprite.hasAnimation('walk_back')) {
      this.sprite.playAnimation('walk_back');
    } else if (this.sprite.hasAnimation('walk_front')) {
      this.sprite.playAnimation('walk_front');
    } else if (this.sprite.hasAnimation('walk')) {
      this.sprite.playAnimation('walk');
    }
  }

  private afterPositionUpdate(x: number, z: number): void {
    this.interactions.updatePlayerPosition(x, z);

    const nearest = this.interactions.findNearestInteractable(
      x,
      z,
      this.lastFacingVec.x,
      this.lastFacingVec.z,
    );
    if (nearest?.id !== this.nearestInteractable?.id) {
      this.nearestInteractable = nearest;
      this.onNearestChanged?.(nearest);
    }
  }

  private setHovered(target: InteractableTarget | null): void {
    if (target?.id === this.hoveredInteractable?.id) return;
    this.hoveredInteractable = target;
    this.domElement.style.cursor = target ? 'pointer' : 'crosshair';
    this.onHoverChanged?.(target);
  }

  private raycastFloor(e: PointerEvent): { col: number; row: number; x: number; z: number } | null {
    this.updatePointerNdc(e);
    return this.raycastFloorFromCurrentNdc();
  }

  private raycastFloorFromCurrentNdc(): { col: number; row: number; x: number; z: number } | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.floorMesh, false);
    const hit = hits[0];
    if (!hit) return null;
    return {
      col: Math.floor(hit.point.x),
      row: Math.floor(hit.point.z),
      x: hit.point.x,
      z: hit.point.z,
    };
  }

  private raycastInteractable(e: PointerEvent): InteractableTarget | null {
    this.updatePointerNdc(e);
    return this.raycastInteractableFromCurrentNdc();
  }

  private raycastInteractableFromCurrentNdc(): InteractableTarget | null {
    const hitboxes = this.interactions.getHitboxObjects();
    if (hitboxes.length === 0) return null;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(hitboxes, true);
    for (const hit of hits) {
      const target = this.interactions.findInteractableByObject(hit.object);
      if (target) return target;
    }
    return null;
  }

  private updatePointerNdc(e: PointerEvent): void {
    this.updatePointerNdcFromClient(e.clientX, e.clientY);
  }

  private updatePointerNdcFromClient(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('pointerup', this.onPointerUp);
    }
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerleave', this.onPointerLeave);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.domElement.style.cursor = '';
  }
}
