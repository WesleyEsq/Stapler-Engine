import * as THREE from 'three';

export interface ViewportOptions {
  container: HTMLElement;
  maxDpr?: number;
  baseWidth?: number;
  baseHeight?: number;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA']);
const INTERACTIVE_NATIVE_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'LABEL']);

function getTargetTagName(target: EventTarget | null): string | null {
  if (!target || typeof target !== 'object') return null;
  const tag = (target as { tagName?: unknown }).tagName;
  return typeof tag === 'string' ? tag.toUpperCase() : null;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const tag = getTargetTagName(target);
  if (tag && EDITABLE_TAGS.has(tag)) return true;
  return Boolean((target as { isContentEditable?: unknown } | null)?.isContentEditable);
}

function isNativeInteractiveTarget(target: EventTarget | null): boolean {
  const tag = getTargetTagName(target);
  if (tag && INTERACTIVE_NATIVE_TAGS.has(tag)) return true;
  return Boolean((target as { isContentEditable?: unknown } | null)?.isContentEditable);
}

function isScrollbarTarget(e: MouseEvent): boolean {
  const target = e.target as {
    scrollHeight?: number;
    clientHeight?: number;
    scrollWidth?: number;
    clientWidth?: number;
    clientLeft?: number;
    clientTop?: number;
    getBoundingClientRect?: () => { left: number; top: number };
  } | null;
  if (!target || typeof target.getBoundingClientRect !== 'function') return false;
  const rect = target.getBoundingClientRect();
  const hasVScroll =
    (target.scrollHeight ?? 0) > (target.clientHeight ?? 0) &&
    e.clientX - rect.left >= (target.clientLeft ?? 0) + (target.clientWidth ?? 0);
  const hasHScroll =
    (target.scrollWidth ?? 0) > (target.clientWidth ?? 0) &&
    e.clientY - rect.top >= (target.clientTop ?? 0) + (target.clientHeight ?? 0);
  return hasVScroll || hasHScroll;
}

function clearNonEditableSelection(): void {
  if (typeof window === 'undefined' || typeof window.getSelection !== 'function') return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return;
  if (typeof document !== 'undefined' && isEditableTarget(document.activeElement)) return;
  sel.removeAllRanges();
}

function applyNonDraggableStyles(el: HTMLElement, options: { touchActionNone?: boolean } = {}): void {
  el.draggable = false;
  el.style.userSelect = 'none';
  el.style.setProperty?.('-webkit-user-select', 'none');
  el.style.setProperty?.('-webkit-user-drag', 'none');
  el.style.setProperty?.('-webkit-touch-callout', 'none');
  if (options.touchActionNone) {
    el.style.touchAction = 'none';
  }
}

/**
 * Prevents browsers from initiating native drag-and-drop ghost frames or
 * text/DOM selection when players click rapidly or drag across the game viewport.
 */
export function attachViewportDragGuard(
  container: HTMLElement,
  canvas: HTMLElement,
): () => void {
  applyNonDraggableStyles(container);
  applyNonDraggableStyles(canvas, { touchActionNone: true });

  const onDragStart = (e: Event): void => {
    e.preventDefault();
  };

  const onSelectStart = (e: Event): void => {
    if (isEditableTarget(e.target)) return;
    e.preventDefault();
  };

  const onMouseDown = (e: Event): void => {
    const mouseEvent = e as MouseEvent;
    if (mouseEvent.target === canvas) {
      mouseEvent.preventDefault();
      clearNonEditableSelection();
      return;
    }
    if (isNativeInteractiveTarget(mouseEvent.target) || isScrollbarTarget(mouseEvent)) {
      return;
    }
    mouseEvent.preventDefault();
    clearNonEditableSelection();
  };

  container.addEventListener('dragstart', onDragStart);
  container.addEventListener('selectstart', onSelectStart);
  container.addEventListener('mousedown', onMouseDown);

  return () => {
    container.removeEventListener('dragstart', onDragStart);
    container.removeEventListener('selectstart', onSelectStart);
    container.removeEventListener('mousedown', onMouseDown);
  };
}

/**
 * Manages responsive sizing of the WebGL canvas, camera aspect ratio,
 * and a normalized CSS `--ui-scale` custom property for the HTML overlay.
 */
export class ViewportManager {
  readonly renderer: THREE.WebGLRenderer;
  private readonly container: HTMLElement;
  private readonly maxDpr: number;
  private readonly baseWidth: number;
  private readonly baseHeight: number;
  private readonly observer: ResizeObserver;
  private readonly detachDragGuard: () => void;
  private camera: THREE.PerspectiveCamera | null = null;

  constructor(options: ViewportOptions) {
    this.container = options.container;
    this.maxDpr = options.maxDpr ?? 2;
    this.baseWidth = options.baseWidth ?? 1280;
    this.baseHeight = options.baseHeight ?? 720;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.detachDragGuard = attachViewportDragGuard(this.container, this.renderer.domElement);
    this.container.appendChild(this.renderer.domElement);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.container);
    this.resize();
  }

  attachCamera(camera: THREE.PerspectiveCamera): void {
    this.camera = camera;
    this.resize();
  }

  resize(): void {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    if (this.camera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    const rawScale = Math.min(width / this.baseWidth, height / this.baseHeight);
    const uiScale = Math.max(0.75, Math.min(1.35, rawScale));
    this.container.style.setProperty('--ui-scale', uiScale.toFixed(4));
  }

  getSize(): { width: number; height: number } {
    const rect = this.container.getBoundingClientRect();
    return {
      width: Math.max(1, Math.floor(rect.width)),
      height: Math.max(1, Math.floor(rect.height)),
    };
  }

  dispose(): void {
    this.detachDragGuard();
    this.observer.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
