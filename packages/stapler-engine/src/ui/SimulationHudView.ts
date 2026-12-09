import type { I18nStore } from '../dialogue/I18nStore';
import { HudIdleTracker } from './HudIdleTracker';
import type {
  CropDefinition,
  DaySettlementReport,
  FarmToolKind,
  InventorySlot,
  ItemDefinition,
  MarketPriceEntry,
  SimHudClockPlacement,
  SimHudLayout,
  UiHudIconsConfig,
  UiSpritesConfig,
} from '../types/contracts';

export type SimModalKind = 'inventory' | 'market' | 'sell_box' | 'settlement' | 'calendar' | null;

export interface SimulationHudSnapshot {
  month: number;
  day: number;
  daysPerMonth: number;
  dayProgress: number;
  dayDurationSeconds: number;
  dayElapsedSeconds: number;
  money: number;
  quotaEnabled: boolean;
  currentQuota: number;
  stamina: number;
  maxStamina: number;
  health?: number;
  maxHealth?: number;
  activeTool: FarmToolKind;
  activeCropId: string;
  crops: Record<string, CropDefinition>;
  inventory: Record<string, number>;
  slots?: Array<InventorySlot | null>;
  hotbarSlots?: number;
  activeSlotIndex?: number;
  zoneMode?: boolean;
  items?: Record<string, ItemDefinition>;
  heldItem?: InventorySlot | null;
  inventoryRevision?: number;
  sellBox: Record<string, number>;
  marketEntries: MarketPriceEntry[];
  sellBoxEstimatedPayout: number;
  firstSaleCompleted: boolean;
  totalSoldCount: number;
  runStatus: 'playing' | 'auction_lost';
  clockPaused: boolean;
  smartToolEnabled?: boolean;
  zoningEnabled: boolean;
  zonedPlotCount: number;
}

export interface SimulationHudCallbacks {
  onSelectTool: (tool: FarmToolKind) => void;
  onSelectSlot?: (slotIndex: number) => void;
  onToggleZoneMode?: () => void;
  onClickInventorySlot?: (slotIndex: number, button: 'left' | 'right') => void;
  onCancelHeldItem?: () => void;
  onSelectCrop?: (cropId: string) => void;
  onBuySeeds: (cropId: string, quantity: number) => void;
  onDepositSellBox: (itemId: string, quantity: number) => void;
  onWithdrawSellBox: (itemId: string, quantity: number) => void;
  onEndDay: () => void;
  onTogglePause: () => void;
  onNewRun: () => void;
  onModalChanged?: (openModal: SimModalKind) => void;
}

export interface SimulationHudViewOptions {
  parent: HTMLElement;
  i18n: I18nStore;
  layout?: SimHudLayout;
  clockPlacement?: SimHudClockPlacement;
  idleClockDelaySec?: number;
  showBarValues?: boolean;
  showUtilityDock?: boolean;
  sprites?: UiSpritesConfig;
  callbacks: SimulationHudCallbacks;
}

/** Crisp 16x16 inline pixel-art SVG icons (`shape-rendering="crispEdges"`). */
const PIXEL_ICONS: Record<string, string> = {
  smart:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="7" y="1" width="2" height="4" fill="#ffe066"/>' +
    '<rect x="7" y="11" width="2" height="4" fill="#ffe066"/>' +
    '<rect x="1" y="7" width="4" height="2" fill="#ffe066"/>' +
    '<rect x="11" y="7" width="4" height="2" fill="#ffe066"/>' +
    '<rect x="5" y="5" width="6" height="6" fill="#fff3b0"/>' +
    '<rect x="7" y="7" width="2" height="2" fill="#f59f00"/>' +
    '<rect x="3" y="3" width="2" height="2" fill="#ffd43b"/>' +
    '<rect x="11" y="11" width="2" height="2" fill="#ffd43b"/>' +
    '</svg>',
  hoe:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="9" y="2" width="5" height="2" fill="#adb5bd"/>' +
    '<rect x="12" y="4" width="2" height="3" fill="#868e96"/>' +
    '<rect x="8" y="4" width="2" height="2" fill="#a0693b"/>' +
    '<rect x="6" y="6" width="2" height="2" fill="#8c5830"/>' +
    '<rect x="4" y="8" width="2" height="2" fill="#a0693b"/>' +
    '<rect x="2" y="10" width="2" height="2" fill="#8c5830"/>' +
    '<rect x="1" y="12" width="2" height="2" fill="#6f4322"/>' +
    '</svg>',
  seed:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="4" y="3" width="8" height="2" fill="#c28e52"/>' +
    '<rect x="3" y="5" width="10" height="8" fill="#d9a76a"/>' +
    '<rect x="4" y="13" width="8" height="1" fill="#9c6b36"/>' +
    '<rect x="5" y="5" width="6" height="1" fill="#8c5830"/>' +
    '<rect x="7" y="7" width="2" height="4" fill="#5c9e38"/>' +
    '<rect x="5" y="8" width="2" height="2" fill="#7ec850"/>' +
    '<rect x="9" y="7" width="2" height="2" fill="#7ec850"/>' +
    '</svg>',
  water:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="4" y="6" width="7" height="6" fill="#4dabf7"/>' +
    '<rect x="5" y="4" width="5" height="2" fill="#339af0"/>' +
    '<rect x="11" y="7" width="2" height="3" fill="#339af0"/>' +
    '<rect x="2" y="7" width="2" height="2" fill="#74c0fc"/>' +
    '<rect x="1" y="6" width="2" height="2" fill="#a5d8ff"/>' +
    '<rect x="1" y="10" width="1" height="2" fill="#a5d8ff"/>' +
    '<rect x="2" y="12" width="1" height="2" fill="#74c0fc"/>' +
    '</svg>',
  harvest:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="6" y="2" width="5" height="2" fill="#ced4da"/>' +
    '<rect x="4" y="4" width="3" height="2" fill="#adb5bd"/>' +
    '<rect x="10" y="4" width="2" height="3" fill="#ced4da"/>' +
    '<rect x="9" y="7" width="2" height="2" fill="#868e96"/>' +
    '<rect x="7" y="9" width="2" height="2" fill="#a0693b"/>' +
    '<rect x="5" y="11" width="2" height="2" fill="#8c5830"/>' +
    '<rect x="3" y="13" width="2" height="2" fill="#6f4322"/>' +
    '</svg>',
  zone:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="2" y="2" width="12" height="12" fill="#4f8a3c"/>' +
    '<rect x="3" y="3" width="4" height="4" fill="#a9e34b"/>' +
    '<rect x="9" y="3" width="4" height="4" fill="#8ce99a"/>' +
    '<rect x="3" y="9" width="4" height="4" fill="#8ce99a"/>' +
    '<rect x="9" y="9" width="4" height="4" fill="#a9e34b"/>' +
    '<rect x="1" y="1" width="3" height="1" fill="#fff3b0"/>' +
    '<rect x="1" y="1" width="1" height="3" fill="#fff3b0"/>' +
    '<rect x="12" y="1" width="3" height="1" fill="#fff3b0"/>' +
    '<rect x="14" y="1" width="1" height="3" fill="#fff3b0"/>' +
    '<rect x="1" y="14" width="3" height="1" fill="#fff3b0"/>' +
    '<rect x="1" y="12" width="1" height="3" fill="#fff3b0"/>' +
    '<rect x="12" y="14" width="3" height="1" fill="#fff3b0"/>' +
    '<rect x="14" y="12" width="1" height="3" fill="#fff3b0"/>' +
    '</svg>',
  inventory:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="5" y="2" width="6" height="2" fill="#8c5830"/>' +
    '<rect x="3" y="4" width="10" height="9" fill="#b5743e"/>' +
    '<rect x="4" y="13" width="8" height="1" fill="#7a4922"/>' +
    '<rect x="3" y="6" width="10" height="2" fill="#8c5830"/>' +
    '<rect x="7" y="6" width="2" height="3" fill="#ffd43b"/>' +
    '</svg>',
  market:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="5" y="2" width="6" height="12" fill="#ffd43b"/>' +
    '<rect x="3" y="4" width="10" height="8" fill="#fcc419"/>' +
    '<rect x="5" y="4" width="6" height="8" fill="#ffe066"/>' +
    '<rect x="7" y="5" width="2" height="6" fill="#d97b29"/>' +
    '</svg>',
  pause:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="4" y="3" width="3" height="10" fill="currentColor"/>' +
    '<rect x="9" y="3" width="3" height="10" fill="currentColor"/>' +
    '</svg>',
  dots:
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="2" y="7" width="3" height="3" fill="currentColor"/>' +
    '<rect x="7" y="7" width="3" height="3" fill="currentColor"/>' +
    '<rect x="12" y="7" width="3" height="3" fill="currentColor"/>' +
    '</svg>',
};

function renderClockPhaseIconSvg(phase: 'morning' | 'afternoon' | 'dusk'): string {
  if (phase === 'dusk') {
    return (
      '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="5" y="1" width="6" height="1" fill="#7a4c2d"/>' +
      '<rect x="3" y="2" width="2" height="2" fill="#7a4c2d"/>' +
      '<rect x="1" y="4" width="2" height="6" fill="#7a4c2d"/>' +
      '<rect x="2" y="10" width="2" height="2" fill="#7a4c2d"/>' +
      '<rect x="4" y="12" width="7" height="2" fill="#7a4c2d"/>' +
      '<rect x="5" y="2" width="5" height="2" fill="#e67700"/>' +
      '<rect x="3" y="4" width="4" height="2" fill="#ffd43b"/>' +
      '<rect x="2" y="6" width="3" height="4" fill="#ffd43b"/>' +
      '<rect x="3" y="10" width="4" height="2" fill="#ffd43b"/>' +
      '<rect x="5" y="12" width="6" height="1" fill="#e67700"/>' +
      '<rect x="9" y="10" width="3" height="2" fill="#ffd43b"/>' +
      '<rect x="11" y="4" width="2" height="2" fill="#7a4c2d"/>' +
      '<rect x="11" y="4" width="1" height="1" fill="#fff3b0"/>' +
      '</svg>'
    );
  }
  const core = phase === 'morning' ? '#ffe066' : '#ffd43b';
  const rim = phase === 'morning' ? '#e87917' : '#d97706';
  const outline = '#8c5830';
  return (
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    `<rect x="7" y="1" width="2" height="2" fill="${outline}"/>` +
    `<rect x="7" y="13" width="2" height="2" fill="${outline}"/>` +
    `<rect x="1" y="7" width="2" height="2" fill="${outline}"/>` +
    `<rect x="13" y="7" width="2" height="2" fill="${outline}"/>` +
    `<rect x="3" y="3" width="2" height="2" fill="${outline}"/>` +
    `<rect x="11" y="3" width="2" height="2" fill="${outline}"/>` +
    `<rect x="3" y="11" width="2" height="2" fill="${outline}"/>` +
    `<rect x="11" y="11" width="2" height="2" fill="${outline}"/>` +
    `<rect x="5" y="4" width="6" height="8" fill="${outline}"/>` +
    `<rect x="4" y="5" width="8" height="6" fill="${outline}"/>` +
    `<rect x="5" y="5" width="6" height="6" fill="${rim}"/>` +
    `<rect x="6" y="6" width="4" height="4" fill="${core}"/>` +
    '<rect x="6" y="6" width="2" height="2" fill="#fff9db"/>' +
    '</svg>'
  );
}

/**
 * Reusable HTML/CSS overlay for farming/economy simulation supporting two layouts:
 * - `'classic'`: top-left numeric timer & status card + bottom text hotbar.
 * - `'top_icons'`: top-left visual daylight clock & compact stats + top-center
 *   pixel-art icon toolbar, plus Inventory, Market, Sell Box, and Settlement modals.
 */
export class SimulationHudView {
  readonly element: HTMLDivElement;

  private readonly i18n: I18nStore;
  private readonly layout: SimHudLayout;
  private readonly clockPlacement: SimHudClockPlacement;
  private readonly showBarValues: boolean;
  private readonly showUtilityDock: boolean;
  private readonly sprites?: UiSpritesConfig;
  private readonly callbacks: SimulationHudCallbacks;
  private readonly idleTracker: HudIdleTracker;

  private readonly topLeftEl: HTMLDivElement;
  private readonly bottomLeftEl: HTMLDivElement;
  private readonly statusCardEl: HTMLDivElement;
  private readonly topRightEl: HTMLDivElement;
  private readonly vitalsCardEl: HTMLDivElement;
  private readonly leftSidebarEl: HTMLDivElement;
  private readonly hotbarWrapEl: HTMLDivElement;
  private readonly activeItemTagEl: HTMLDivElement;
  private readonly hotbarEl: HTMLDivElement;
  private readonly utilityBarEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly floatingLayerEl: HTMLDivElement;
  private readonly modalBackdropEl: HTMLDivElement;
  private readonly modalPanelEl: HTMLDivElement;
  private readonly heldCursorEl: HTMLDivElement;

  private snapshot: SimulationHudSnapshot | null = null;
  private activeModal: SimModalKind = null;
  private lastReport: DaySettlementReport | null = null;
  private lastStatusKey = '';
  private lastVitalsKey = '';
  private lastHotbarKey = '';
  private lastModalKey = '';
  private lastActiveTagKey = '';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private activeTagTimer: ReturnType<typeof setTimeout> | null = null;
  private activeTagHideTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly floatTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(options: SimulationHudViewOptions) {
    this.i18n = options.i18n;
    this.layout = options.layout ?? 'classic';
    this.clockPlacement = options.clockPlacement ?? 'top_left';
    this.showBarValues = options.showBarValues ?? this.layout !== 'bottom_hotbar';
    this.showUtilityDock = options.showUtilityDock !== false;
    this.sprites = options.sprites;
    this.callbacks = options.callbacks;
    this.idleTracker = new HudIdleTracker(options.idleClockDelaySec ?? 1.5);

    this.element = document.createElement('div');
    this.element.className = `stapler-sim-hud is-layout-${this.layout} is-clock-${this.clockPlacement}`;
    this.element.dataset.layout = this.layout;
    this.element.dataset.clockPlacement = this.clockPlacement;
    options.parent.appendChild(this.element);

    this.topLeftEl = document.createElement('div');
    this.topLeftEl.className = 'stapler-sim-top-left';

    this.bottomLeftEl = document.createElement('div');
    this.bottomLeftEl.className = 'stapler-sim-bottom-left';
    this.bottomLeftEl.dataset.testid = 'sim-idle-clock';

    this.statusCardEl = document.createElement('div');
    this.statusCardEl.className = 'stapler-sim-status';
    this.statusCardEl.dataset.testid = 'sim-status';

    this.topRightEl = document.createElement('div');
    this.topRightEl.className = 'stapler-sim-top-right';

    this.vitalsCardEl = document.createElement('div');
    this.vitalsCardEl.className = 'stapler-sim-vitals';
    this.vitalsCardEl.dataset.testid = 'sim-vitals';
    this.vitalsCardEl.hidden = this.layout === 'classic';
    if (this.isBottomLeftClock()) {
      this.topLeftEl.append(this.vitalsCardEl);
      this.bottomLeftEl.append(this.statusCardEl);
      if (this.clockPlacement === 'bottom_left') {
        this.bottomLeftEl.classList.add('is-idle-visible');
      } else {
        this.bottomLeftEl.setAttribute('aria-hidden', 'true');
      }
    } else {
      this.topLeftEl.append(this.statusCardEl, this.vitalsCardEl);
      this.bottomLeftEl.hidden = true;
    }

    this.leftSidebarEl = document.createElement('div');
    this.leftSidebarEl.className = 'stapler-sim-left-sidebar';
    this.leftSidebarEl.dataset.testid = 'sim-left-sidebar';
    this.leftSidebarEl.hidden =
      this.layout === 'classic' ||
      this.layout === 'bottom_hotbar' ||
      this.isBottomLeftClock();

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'stapler-sim-toast';
    this.toastEl.hidden = true;

    this.floatingLayerEl = document.createElement('div');
    this.floatingLayerEl.className = 'stapler-sim-float-layer';

    this.hotbarWrapEl = document.createElement('div');
    this.hotbarWrapEl.className = 'stapler-sim-hotbar-wrap';

    this.activeItemTagEl = document.createElement('div');
    this.activeItemTagEl.className = 'stapler-sim-active-item';
    this.activeItemTagEl.hidden = true;

    this.hotbarEl = document.createElement('div');
    this.hotbarEl.className = 'stapler-sim-hotbar';
    this.hotbarEl.dataset.testid = 'sim-hotbar';
    this.hotbarWrapEl.append(this.activeItemTagEl, this.hotbarEl);

    this.utilityBarEl = document.createElement('div');
    this.utilityBarEl.className = 'stapler-sim-utility-bar';
    this.utilityBarEl.dataset.testid = 'sim-utility-bar';
    this.utilityBarEl.hidden = this.layout !== 'bottom_hotbar' || !this.showUtilityDock;
    this.topRightEl.append(this.utilityBarEl);

    this.modalBackdropEl = document.createElement('div');
    this.modalBackdropEl.className = 'stapler-sim-modal-backdrop';
    this.modalBackdropEl.hidden = true;

    this.modalPanelEl = document.createElement('div');
    this.modalPanelEl.className = 'stapler-sim-modal';
    this.modalPanelEl.dataset.testid = 'sim-modal';

    this.heldCursorEl = document.createElement('div');
    this.heldCursorEl.className = 'stapler-inv-held-cursor';
    this.heldCursorEl.hidden = true;

    this.modalBackdropEl.append(this.modalPanelEl, this.heldCursorEl);

    this.modalBackdropEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.modalBackdropEl && this.activeModal !== 'settlement') {
        this.closeModals();
      }
    });
    this.modalBackdropEl.addEventListener('pointermove', (e) => {
      if (!this.heldCursorEl.hidden) {
        this.heldCursorEl.style.left = `${e.clientX}px`;
        this.heldCursorEl.style.top = `${e.clientY}px`;
      }
    });
    this.hotbarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.utilityBarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.vitalsCardEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.statusCardEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.bottomLeftEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.leftSidebarEl.addEventListener('pointerdown', (e) => e.stopPropagation());

    this.element.append(
      this.topLeftEl,
      this.bottomLeftEl,
      this.leftSidebarEl,
      this.topRightEl,
      this.floatingLayerEl,
      this.toastEl,
      this.hotbarWrapEl,
      this.modalBackdropEl,
    );
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
    if (!visible) {
      this.idleTracker.notifyActivity();
      this.syncIdleClockVisibility();
      this.closeModals();
    }
  }

  private isBottomLeftClock(): boolean {
    return this.clockPlacement === 'bottom_left' || this.clockPlacement === 'bottom_left_idle';
  }

  /** Resets the Animal Crossing-style idle clock timer on player movement/actions. */
  notifyPlayerActivity(): void {
    if (this.clockPlacement !== 'bottom_left_idle') return;
    if (this.idleTracker.notifyActivity()) {
      this.syncIdleClockVisibility();
    }
  }

  /** Advances the idle timer so the bottom-left clock glides in after inactivity. */
  tickIdle(dt: number): void {
    if (this.clockPlacement !== 'bottom_left_idle') return;
    if (this.activeModal !== null) return;
    if (this.idleTracker.update(dt)) {
      this.syncIdleClockVisibility();
    }
  }

  private syncIdleClockVisibility(): void {
    if (this.clockPlacement !== 'bottom_left_idle') return;
    const show = this.idleTracker.isIdleVisible() && this.activeModal === null;
    this.bottomLeftEl.classList.toggle('is-idle-visible', show);
    this.bottomLeftEl.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  getActiveModal(): SimModalKind {
    return this.activeModal;
  }

  isModalOpen(): boolean {
    return this.activeModal !== null;
  }

  isBlockingGameplay(): boolean {
    return this.activeModal !== null;
  }

  openInventoryModal(): void {
    const next = this.activeModal === 'inventory' ? null : 'inventory';
    if (next === null && this.activeModal === 'inventory') {
      this.callbacks.onCancelHeldItem?.();
    }
    this.activeModal = next;
    this.lastModalKey = '';
    this.syncModalVisibility();
    this.renderModal();
  }

  openMarketModal(): void {
    if (this.activeModal === 'inventory') {
      this.callbacks.onCancelHeldItem?.();
    }
    this.activeModal = this.activeModal === 'market' ? null : 'market';
    this.lastModalKey = '';
    this.syncModalVisibility();
    this.renderModal();
  }

  openSellBoxModal(): void {
    if (this.activeModal === 'inventory') {
      this.callbacks.onCancelHeldItem?.();
    }
    this.activeModal = 'sell_box';
    this.lastModalKey = '';
    this.syncModalVisibility();
    this.renderModal();
  }

  openCalendarModal(): void {
    if (this.activeModal === 'inventory') {
      this.callbacks.onCancelHeldItem?.();
    }
    this.activeModal = this.activeModal === 'calendar' ? null : 'calendar';
    this.lastModalKey = '';
    this.syncModalVisibility();
    this.renderModal();
  }

  openSettlementModal(report: DaySettlementReport): void {
    if (this.activeModal === 'inventory') {
      this.callbacks.onCancelHeldItem?.();
    }
    this.lastReport = report;
    this.activeModal = 'settlement';
    this.lastModalKey = '';
    this.syncModalVisibility();
    this.renderModal();
  }

  closeModals(): void {
    if (this.activeModal === null) return;
    const wasInventory = this.activeModal === 'inventory';
    this.activeModal = null;
    this.lastModalKey = '';
    this.heldCursorEl.hidden = true;
    if (wasInventory) {
      this.callbacks.onCancelHeldItem?.();
    }
    this.syncModalVisibility();
  }

  showToast(message: string): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    this.toastTimer = setTimeout(() => {
      this.toastEl.hidden = true;
      this.toastTimer = null;
    }, 2400);
  }

  /**
   * Displays a brief floating pixel-art callout anchored directly at a projected
   * screen coordinate (e.g. rising out of a clicked rock, bush, or crop tile).
   */
  showFloatingMessage(
    message: string,
    screenX: number,
    screenY: number,
    tone: 'info' | 'warn' | 'good' = 'info',
  ): void {
    const rect = this.element.getBoundingClientRect();
    const width = rect.width || window.innerWidth || 800;
    const height = rect.height || window.innerHeight || 600;
    const x = Math.max(115, Math.min(width - 115, screenX));
    let y = Math.max(46, Math.min(height - 148, screenY));

    // Replace duplicate identical callout or stagger slightly above nearby callouts
    const existing = Array.from(this.floatingLayerEl.children) as HTMLDivElement[];
    for (const node of existing) {
      if (node.dataset.msg === message) {
        node.remove();
        continue;
      }
      const nx = Number(node.dataset.x ?? 0);
      const ny = Number(node.dataset.y ?? 0);
      if (Math.abs(nx - x) < 90 && Math.abs(ny - y) < 28) {
        y = Math.max(46, y - 28);
      }
    }

    const el = document.createElement('div');
    el.className = `stapler-sim-float-msg is-${tone}`;
    el.textContent = message;
    el.dataset.msg = message;
    el.dataset.x = String(x);
    el.dataset.y = String(y);
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    this.floatingLayerEl.appendChild(el);

    const timer = setTimeout(() => {
      el.remove();
      this.floatTimers.delete(timer);
    }, 1550);
    this.floatTimers.add(timer);
  }

  private flashActiveItemTag(text: string | null, key: string): void {
    if (key === this.lastActiveTagKey) {
      if (text !== null && !this.activeItemTagEl.hidden) {
        this.activeItemTagEl.textContent = text;
      }
      return;
    }
    this.lastActiveTagKey = key;
    if (this.activeTagTimer !== null) {
      clearTimeout(this.activeTagTimer);
      this.activeTagTimer = null;
    }
    if (this.activeTagHideTimer !== null) {
      clearTimeout(this.activeTagHideTimer);
      this.activeTagHideTimer = null;
    }
    if (text === null) {
      this.activeItemTagEl.classList.remove('is-fading');
      this.activeItemTagEl.hidden = true;
      return;
    }
    this.activeItemTagEl.textContent = text;
    this.activeItemTagEl.classList.remove('is-fading');
    this.activeItemTagEl.hidden = false;
    this.activeTagTimer = setTimeout(() => {
      this.activeTagTimer = null;
      this.activeItemTagEl.classList.add('is-fading');
      this.activeTagHideTimer = setTimeout(() => {
        this.activeTagHideTimer = null;
        this.activeItemTagEl.hidden = true;
        this.activeItemTagEl.classList.remove('is-fading');
      }, 280);
    }, 2000);
  }

  update(snapshot: SimulationHudSnapshot): void {
    this.snapshot = snapshot;
    this.renderStatus(snapshot);
    this.renderHotbar(snapshot);
    if (this.activeModal !== null) {
      this.renderModal();
    }
  }

  dispose(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.activeTagTimer !== null) {
      clearTimeout(this.activeTagTimer);
      this.activeTagTimer = null;
    }
    if (this.activeTagHideTimer !== null) {
      clearTimeout(this.activeTagHideTimer);
      this.activeTagHideTimer = null;
    }
    for (const timer of this.floatTimers) {
      clearTimeout(timer);
    }
    this.floatTimers.clear();
    this.element.remove();
  }

  private syncModalVisibility(): void {
    this.modalBackdropEl.hidden = this.activeModal === null;
    this.syncIdleClockVisibility();
    this.callbacks.onModalChanged?.(this.activeModal);
  }

  private t(key: string, fallback: string): string {
    return this.i18n.getUi(key, fallback);
  }

  private renderStatus(snap: SimulationHudSnapshot): void {
    if (this.layout === 'top_icons' || this.layout === 'bottom_hotbar') {
      this.renderCompactClockStatus(snap);
      return;
    }

    const remainingSec = Math.max(
      0,
      Math.ceil(snap.dayDurationSeconds - snap.dayElapsedSeconds),
    );
    const mins = Math.floor(remainingSec / 60);
    const secs = (remainingSec % 60).toString().padStart(2, '0');
    const pct = Math.round(snap.dayProgress * 100);
    const isDusk = snap.dayProgress >= 0.75;
    const daysLeft = Math.max(0, snap.daysPerMonth - snap.day + 1);
    const staminaPct = Math.round(
      (snap.stamina / Math.max(1, snap.maxStamina)) * 100,
    );

    const activeCrop = snap.crops[snap.activeCropId];
    const produceCount = activeCrop ? (snap.inventory[activeCrop.produceItemId] ?? 0) : 0;
    const boxedCount = activeCrop ? (snap.sellBox[activeCrop.produceItemId] ?? 0) : 0;
    const seedCount = activeCrop ? (snap.inventory[activeCrop.seedItemId] ?? 0) : 0;

    this.statusCardEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'stapler-sim-row';

    const calBadge = document.createElement('span');
    calBadge.className = 'stapler-sim-badge';
    calBadge.dataset.testid = 'sim-calendar';
    calBadge.textContent = `${this.t('hud_month', 'Month')} ${snap.month} · ${this.t('hud_day', 'Day')} ${snap.day}/${snap.daysPerMonth}`;

    const clockLabel = document.createElement('span');
    clockLabel.className = `stapler-sim-clock ${isDusk ? 'is-dusk' : ''}`;
    clockLabel.dataset.testid = 'sim-clock';
    clockLabel.textContent = snap.clockPaused
      ? `${this.t('hud_paused_clock', 'Paused')} (${mins}:${secs})`
      : `${mins}:${secs}`;

    topRow.append(calBadge, clockLabel);

    const clockBar = document.createElement('div');
    clockBar.className = 'stapler-sim-bar-track';
    const clockFill = document.createElement('div');
    clockFill.className = `stapler-sim-bar-fill ${isDusk ? 'is-dusk' : 'is-day'}`;
    clockFill.style.width = `${pct}%`;
    clockBar.appendChild(clockFill);

    const econRow = document.createElement('div');
    econRow.className = 'stapler-sim-row';
    const moneyEl = document.createElement('span');
    moneyEl.className = 'stapler-sim-money';
    moneyEl.dataset.testid = 'sim-money';
    moneyEl.textContent = `${snap.money}g`;
    econRow.append(moneyEl);

    if (snap.quotaEnabled) {
      const quotaEl = document.createElement('span');
      quotaEl.className = 'stapler-sim-quota';
      quotaEl.dataset.testid = 'sim-quota';
      quotaEl.textContent = `${this.t('hud_quota', 'Quota')}: ${snap.currentQuota}g (${daysLeft}d)`;
      econRow.append(quotaEl);
    }

    const stamLabel = document.createElement('div');
    stamLabel.className = 'stapler-sim-row stapler-sim-small';
    stamLabel.innerHTML = `<span>${this.t('hud_stamina', 'Stamina')}</span><span data-testid="sim-stamina">${snap.stamina}/${snap.maxStamina}</span>`;

    const stamBar = document.createElement('div');
    stamBar.className = 'stapler-sim-bar-track';
    const stamFill = document.createElement('div');
    stamFill.className = 'stapler-sim-bar-fill is-stamina';
    stamFill.style.width = `${staminaPct}%`;
    stamBar.appendChild(stamFill);

    const bagRow = document.createElement('div');
    bagRow.className = 'stapler-sim-bag';
    bagRow.dataset.testid = 'sim-bag';
    const cropLabel = activeCrop
      ? this.t(activeCrop.nameKey, activeCrop.id)
      : 'Crop';
    bagRow.textContent = `${this.t('hud_seeds', 'Seeds')}: ${seedCount} · ${cropLabel}: ${produceCount} · ${this.t('hud_sellbox', 'Sell Box')}: ${boxedCount}`;

    this.statusCardEl.append(topRow, clockBar, econRow, stamLabel, stamBar, bagRow);
  }

  private splitDayClockTime(dayProgress: number): { hm: string; period: 'AM' | 'PM' } {
    const clamped = Math.max(0, Math.min(1, dayProgress));
    // Maps full daylight arc across 6:00 AM -> 10:00 PM in 10-minute increments
    const stepMins = Math.floor((clamped * 16 * 60) / 10) * 10;
    const totalMins = 6 * 60 + Math.min(16 * 60, stepMins);
    const h24 = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { hm: `${h12}:${String(mins).padStart(2, '0')}`, period };
  }

  private formatDayClockTime(dayProgress: number): string {
    const { hm, period } = this.splitDayClockTime(dayProgress);
    return `${hm} ${period}`;
  }

  private renderCompactClockStatus(snap: SimulationHudSnapshot): void {
    this.renderVitalsCard(snap);

    const { hm, period } = this.splitDayClockTime(snap.dayProgress);
    const timeText = `${hm} ${period}`;
    const zoneActive = Boolean(snap.zoneMode) || snap.activeTool === 'zone';
    const calOpen = this.activeModal === 'calendar';
    const isDusk = snap.dayProgress >= 0.72;
    const isAfternoon = snap.dayProgress >= 0.42 && !isDusk;
    const phaseKind: 'morning' | 'afternoon' | 'dusk' = isDusk
      ? 'dusk'
      : isAfternoon
        ? 'afternoon'
        : 'morning';
    const phaseLabel = isDusk
      ? this.t('clock_dusk', 'Dusk')
      : isAfternoon
        ? this.t('clock_afternoon', 'Afternoon')
        : this.t('clock_morning', 'Morning');

    const statusKey = `${this.clockPlacement}|${snap.month}|${snap.day}|${timeText}|${phaseKind}|${snap.clockPaused}|${snap.zoningEnabled}|${zoneActive}|${calOpen}`;
    if (statusKey === this.lastStatusKey) {
      return;
    }
    this.lastStatusKey = statusKey;

    this.statusCardEl.innerHTML = '';
    this.statusCardEl.classList.add('is-layered');

    const clockBtn = document.createElement('button');
    clockBtn.type = 'button';
    clockBtn.className = `stapler-sim-clock-btn ${calOpen ? 'is-active' : ''} ${snap.clockPaused ? 'is-paused' : ''}`.trim();
    clockBtn.dataset.testid = 'sim-calendar-btn';
    clockBtn.title = this.t('calendar_open_hint', 'Open Calendar');
    clockBtn.setAttribute('aria-label', this.t('calendar_open_hint', 'Open Calendar'));
    clockBtn.onclick = () => this.openCalendarModal();

    const mainPlaque = document.createElement('div');
    if (this.clockPlacement === 'bottom_left') {
      // Simplified always-visible time-only clock plaque (clicking opens the Calendar modal)
      mainPlaque.className = `stapler-sim-status-main is-simple-clock is-${phaseKind}`;

      const topRow = document.createElement('div');
      topRow.className = 'stapler-sim-ac-time-row';

      const phaseIcon = document.createElement('span');
      phaseIcon.className = 'stapler-sim-ac-icon';
      phaseIcon.innerHTML = renderClockPhaseIconSvg(phaseKind);

      const timeDisplay = document.createElement('div');
      timeDisplay.className = 'stapler-sim-ac-time';
      timeDisplay.dataset.testid = 'sim-clock';

      const hmEl = document.createElement('span');
      hmEl.className = 'stapler-sim-ac-hm';
      hmEl.textContent = hm;

      const periodEl = document.createElement('span');
      periodEl.className = 'stapler-sim-ac-period';
      periodEl.textContent = period;

      timeDisplay.append(hmEl, periodEl);
      topRow.append(phaseIcon, timeDisplay);
      clockBtn.append(topRow);
    } else if (this.clockPlacement === 'bottom_left_idle') {
      mainPlaque.className = `stapler-sim-status-main is-ac-clock is-${phaseKind}`;

      const topRow = document.createElement('div');
      topRow.className = 'stapler-sim-ac-time-row';

      const phaseIcon = document.createElement('span');
      phaseIcon.className = 'stapler-sim-ac-icon';
      phaseIcon.innerHTML = renderClockPhaseIconSvg(phaseKind);

      const timeDisplay = document.createElement('div');
      timeDisplay.className = 'stapler-sim-ac-time';
      timeDisplay.dataset.testid = 'sim-clock';

      const hmEl = document.createElement('span');
      hmEl.className = 'stapler-sim-ac-hm';
      hmEl.textContent = hm;

      const periodEl = document.createElement('span');
      periodEl.className = 'stapler-sim-ac-period';
      periodEl.textContent = period;

      timeDisplay.append(hmEl, periodEl);
      topRow.append(phaseIcon, timeDisplay);

      const divider = document.createElement('div');
      divider.className = 'stapler-sim-ac-divider';

      const bottomRow = document.createElement('div');
      bottomRow.className = 'stapler-sim-ac-date-row';

      const dateEl = document.createElement('span');
      dateEl.className = 'stapler-sim-ac-date';
      dateEl.dataset.testid = 'sim-calendar';
      dateEl.textContent = `${this.t('hud_month_short', 'M')}${snap.month} · ${this.t('hud_day_short', 'D')}${snap.day}`;

      const phaseEl = document.createElement('span');
      phaseEl.className = `stapler-sim-ac-phase is-${phaseKind}`;
      phaseEl.textContent = phaseLabel;

      bottomRow.append(dateEl, phaseEl);
      clockBtn.append(topRow, divider, bottomRow);
    } else {
      // Dedicated Big Clock plaque (clickable -> Calendar modal)
      mainPlaque.className = 'stapler-sim-status-main is-big-clock';

      const timeDisplay = document.createElement('div');
      timeDisplay.className = 'stapler-sim-big-time';
      timeDisplay.dataset.testid = 'sim-clock';

      const hmEl = document.createElement('span');
      hmEl.className = 'stapler-sim-big-hm';
      hmEl.textContent = hm;

      const periodEl = document.createElement('span');
      periodEl.className = 'stapler-sim-big-period';
      periodEl.textContent = period;

      timeDisplay.append(hmEl, periodEl);

      const dateEl = document.createElement('span');
      dateEl.className = 'stapler-sim-big-date';
      dateEl.dataset.testid = 'sim-calendar';
      dateEl.textContent = `${this.t('hud_month_short', 'M')}${snap.month} · ${this.t('hud_day_short', 'D')}${snap.day}`;

      clockBtn.append(timeDisplay, dateEl);
    }

    mainPlaque.appendChild(clockBtn);
    this.statusCardEl.appendChild(mainPlaque);

    this.renderLeftSidebar(snap, zoneActive);
  }

  private buildZoneToggleButton(zoneActive: boolean, variant: 'sidebar' | 'hotbar'): HTMLButtonElement {
    const zoneBtn = document.createElement('button');
    zoneBtn.type = 'button';
    zoneBtn.dataset.testid = 'tool-zone';
    const baseCls =
      variant === 'hotbar'
        ? 'stapler-sim-icon-btn stapler-sim-zone-slot-btn'
        : 'stapler-sim-sidebar-btn';
    zoneBtn.className = `${baseCls} ${zoneActive ? 'is-active' : ''}`.trim();
    zoneBtn.title = `${this.t('tool_zone', 'Zone')} [Z]`;
    zoneBtn.setAttribute('aria-label', `${this.t('tool_zone', 'Zone')} [Z]`);

    const keyTag = document.createElement('span');
    keyTag.className =
      variant === 'hotbar' ? 'stapler-sim-icon-key' : 'stapler-sim-sidebar-key';
    keyTag.textContent = 'Z';

    const iconWrap = document.createElement('span');
    iconWrap.className =
      variant === 'hotbar' ? 'stapler-sim-icon-art' : 'stapler-sim-sidebar-icon';
    const customZoneUrl = this.sprites?.hudIcons?.zone;
    if (customZoneUrl) {
      const img = document.createElement('img');
      img.className =
        variant === 'hotbar'
          ? `stapler-sim-icon-img ${this.sprites?.hudIconsPixelArt !== false ? 'is-pixel-art' : ''}`
          : this.sprites?.hudIconsPixelArt !== false
            ? 'is-pixel-art'
            : '';
      img.src = customZoneUrl;
      img.alt = '';
      img.draggable = false;
      iconWrap.appendChild(img);
    } else {
      iconWrap.innerHTML = PIXEL_ICONS.zone ?? '';
    }

    zoneBtn.append(keyTag, iconWrap);
    zoneBtn.onclick = () => {
      if (this.callbacks.onToggleZoneMode) {
        this.callbacks.onToggleZoneMode();
      } else {
        this.callbacks.onSelectTool(zoneActive ? 'hoe' : 'zone');
      }
    };
    return zoneBtn;
  }

  private renderLeftSidebar(snap: SimulationHudSnapshot, zoneActive: boolean): void {
    this.leftSidebarEl.innerHTML = '';
    const dockZoneInHotbar =
      this.layout === 'bottom_hotbar' || this.isBottomLeftClock();
    if (!snap.zoningEnabled || dockZoneInHotbar) {
      this.leftSidebarEl.hidden = true;
      return;
    }
    this.leftSidebarEl.hidden = false;
    this.leftSidebarEl.appendChild(this.buildZoneToggleButton(zoneActive, 'sidebar'));
  }

  private renderVitalsCard(snap: SimulationHudSnapshot): void {
    const hp = snap.health ?? 100;
    const maxHp = snap.maxHealth ?? 100;
    const vitalsKey = `${hp}|${maxHp}|${snap.stamina}|${snap.maxStamina}|${snap.money}|${snap.quotaEnabled}|${snap.currentQuota}|${snap.day}|${snap.daysPerMonth}`;
    if (vitalsKey === this.lastVitalsKey) {
      return;
    }
    this.lastVitalsKey = vitalsKey;

    this.vitalsCardEl.hidden = false;
    this.vitalsCardEl.innerHTML = '';

    // Row 3: Gold counter inside a crisp Sprout parchment panel beneath Stamina
    const goldRow = document.createElement('div');
    goldRow.className = 'stapler-sim-gold-row';

    const goldTray = document.createElement('div');
    goldTray.className = 'stapler-sim-gold-tray';

    const moneyEl = document.createElement('span');
    moneyEl.className = 'stapler-sim-money';
    moneyEl.dataset.testid = 'sim-money';
    if (this.sprites?.coinIconUrl) {
      const coinImg = document.createElement('img');
      coinImg.className = 'stapler-sim-coin-icon';
      coinImg.src = this.sprites.coinIconUrl;
      coinImg.alt = '';
      coinImg.draggable = false;
      moneyEl.append(coinImg, document.createTextNode(`${snap.money}g`));
    } else {
      moneyEl.textContent = `${snap.money}g`;
    }
    goldTray.appendChild(moneyEl);

    if (snap.quotaEnabled) {
      const daysLeft = Math.max(0, snap.daysPerMonth - snap.day + 1);
      const quotaEl = document.createElement('span');
      quotaEl.className = 'stapler-sim-quota';
      quotaEl.dataset.testid = 'sim-quota';
      quotaEl.textContent = `· ${this.t('hud_quota', 'Quota')}: ${snap.currentQuota}g (${daysLeft}d)`;
      goldTray.appendChild(quotaEl);
    }
    goldRow.appendChild(goldTray);

    this.vitalsCardEl.append(
      this.buildResourceBarRow({
        kind: 'health',
        label: this.t('hud_health', 'Health'),
        value: hp,
        max: maxHp,
        spec: this.sprites?.healthBar,
        testId: 'sim-health',
      }),
      this.buildResourceBarRow({
        kind: 'stamina',
        label: this.t('hud_stamina', 'Stamina'),
        value: snap.stamina,
        max: snap.maxStamina,
        spec: this.sprites?.staminaBar,
        gauge: this.sprites?.staminaGauge,
        testId: 'sim-stamina',
      }),
      goldRow,
    );
  }

  private buildResourceBarRow(opts: {
    kind: 'health' | 'stamina';
    label: string;
    value: number;
    max: number;
    spec?: import('../types/contracts').UiStaminaBarSpec;
    gauge?: import('../types/contracts').UiStaminaGaugeSpec;
    testId: string;
  }): HTMLDivElement {
    const ratio = Math.max(0, Math.min(1, opts.value / Math.max(1, opts.max)));
    const pct = Math.round(ratio * 100);
    const stateClass =
      pct === 0 ? 'is-empty' : pct <= 20 ? 'is-critical' : pct <= 40 ? 'is-low' : '';

    const row = document.createElement('div');
    row.className = `stapler-sim-stam-row is-${opts.kind} ${stateClass}`.trim();

    const valText = document.createElement('span');
    valText.className = `stapler-sim-stam-val ${stateClass}`.trim();
    valText.textContent = `${opts.value}/${opts.max}`;

    if (opts.spec) {
      if (opts.spec.iconUrl) {
        const iconImg = document.createElement('img');
        iconImg.className = `stapler-sim-stam-icon is-${opts.kind}`;
        iconImg.src = opts.spec.iconUrl;
        iconImg.alt = '';
        iconImg.draggable = false;
        row.appendChild(iconImg);
      }
      const track = document.createElement('div');
      track.className = `stapler-sim-stamina-bar is-${opts.kind}`;
      track.dataset.testid = opts.testId;
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-valuenow', String(opts.value));
      track.setAttribute('aria-valuemax', String(opts.max));
      track.setAttribute('aria-label', opts.label);

      const fillClip = document.createElement('div');
      fillClip.className = 'stapler-sim-stamina-fill-clip';
      const fill = document.createElement('div');
      fill.className = `stapler-sim-stamina-fill is-${opts.kind} ${stateClass}`.trim();
      fill.style.width = `${pct}%`;
      fillClip.appendChild(fill);
      track.appendChild(fillClip);
      row.append(track);
      if (this.showBarValues) {
        row.append(valText);
      }
    } else if (opts.gauge && opts.gauge.frames > 0) {
      const frameIdx = Math.round(ratio * (opts.gauge.frames - 1));
      const size = opts.gauge.displaySize ?? 28;
      const wheel = document.createElement('span');
      wheel.className = 'stapler-sim-stamina-wheel';
      wheel.dataset.testid = opts.testId;
      wheel.setAttribute('aria-hidden', 'true');
      wheel.style.width = `${size}px`;
      wheel.style.height = `${size}px`;
      wheel.style.backgroundImage = `url("${opts.gauge.url}")`;
      wheel.style.backgroundSize = `${opts.gauge.frames * size}px ${size}px`;
      wheel.style.backgroundPosition = `-${frameIdx * size}px 0px`;
      row.append(wheel);
      if (this.showBarValues) {
        row.append(valText);
      }
    } else {
      const bar = document.createElement('div');
      bar.className = 'stapler-sim-bar-track';
      bar.dataset.testid = opts.testId;
      const fill = document.createElement('div');
      fill.className = `stapler-sim-bar-fill is-${opts.kind}`;
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);
      row.append(bar);
      if (this.showBarValues) {
        row.append(valText);
      }
    }

    return row;
  }

  private renderHotbar(snap: SimulationHudSnapshot): void {
    if (snap.slots) {
      this.renderSlottedHotbar(snap);
      return;
    }

    const activeCrop = snap.crops[snap.activeCropId];
    const seedCount = activeCrop ? (snap.inventory[activeCrop.seedItemId] ?? 0) : 0;
    const totalItems = Object.values(snap.inventory).reduce((sum, n) => sum + Math.max(0, n), 0);
    const smartEnabled = snap.smartToolEnabled !== false;
    const hotbarKey = `${this.layout}|${this.showUtilityDock}|${smartEnabled}|${snap.activeTool}|${seedCount}|${totalItems}|${snap.zoningEnabled}|${snap.zonedPlotCount}|${this.activeModal ?? 'none'}`;
    if (hotbarKey === this.lastHotbarKey) {
      return;
    }
    this.lastHotbarKey = hotbarKey;

    this.activeItemTagEl.hidden = true;
    this.hotbarEl.innerHTML = '';
    this.utilityBarEl.innerHTML = '';
    this.utilityBarEl.hidden = this.layout !== 'bottom_hotbar' || !this.showUtilityDock;

    if (this.layout === 'top_icons' || this.layout === 'bottom_hotbar') {
      this.renderIconBars(snap, seedCount, totalItems, this.layout === 'bottom_hotbar');
      return;
    }

    const tools: Array<{ id: FarmToolKind; key: string; label: string }> = [];
    let keyIdx = 1;
    if (smartEnabled) {
      tools.push({ id: 'smart', key: String(keyIdx++), label: this.t('tool_smart', 'Smart') });
    }
    tools.push(
      { id: 'hoe', key: String(keyIdx++), label: this.t('tool_hoe', 'Hoe') },
      { id: 'seed', key: String(keyIdx++), label: `${this.t('tool_seed', 'Seeds')} (${seedCount})` },
      { id: 'water', key: String(keyIdx++), label: this.t('tool_water', 'Water') },
      { id: 'harvest', key: String(keyIdx++), label: this.t('tool_harvest', 'Harvest') },
    );
    if (snap.zoningEnabled) {
      tools.push({ id: 'zone', key: String(keyIdx++), label: this.t('tool_zone', 'Zone') });
    }

    for (const tool of tools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = `tool-${tool.id}`;
      btn.className = `stapler-sim-tool-btn ${snap.activeTool === tool.id ? 'is-active' : ''}`;
      btn.textContent = `[${tool.key}] ${tool.label}`;
      btn.onclick = () => this.callbacks.onSelectTool(tool.id);
      this.hotbarEl.appendChild(btn);
    }

    const sep = document.createElement('div');
    sep.className = 'stapler-sim-sep';
    this.hotbarEl.appendChild(sep);

    const invBtn = document.createElement('button');
    invBtn.type = 'button';
    invBtn.dataset.testid = 'btn-inventory';
    invBtn.className = `stapler-sim-action-btn ${this.activeModal === 'inventory' ? 'is-active' : ''}`;
    invBtn.textContent = `[I] ${this.t('hud_inventory', 'Bag')} (${totalItems})`;
    invBtn.onclick = () => this.openInventoryModal();

    const marketBtn = document.createElement('button');
    marketBtn.type = 'button';
    marketBtn.dataset.testid = 'btn-market';
    marketBtn.className = `stapler-sim-action-btn ${this.activeModal === 'market' ? 'is-active' : ''}`;
    marketBtn.textContent = `[M] ${this.t('hud_market', 'Market')}`;
    marketBtn.onclick = () => this.openMarketModal();

    const endDayBtn = document.createElement('button');
    endDayBtn.type = 'button';
    endDayBtn.dataset.testid = 'btn-end-day';
    endDayBtn.className = 'stapler-sim-action-btn';
    endDayBtn.textContent = this.t('hud_end_day', 'End Day');
    endDayBtn.onclick = () => this.callbacks.onEndDay();

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.dataset.testid = 'btn-pause';
    pauseBtn.className = 'stapler-sim-action-btn';
    pauseBtn.textContent = `[Esc] ${this.t('hud_pause', 'Pause')}`;
    pauseBtn.onclick = () => this.callbacks.onTogglePause();

    this.hotbarEl.append(invBtn, marketBtn, endDayBtn, pauseBtn);
  }

  private renderIconBars(
    snap: SimulationHudSnapshot,
    seedCount: number,
    totalItems: number,
    splitUtilityDock: boolean,
  ): void {
    const pixelArtIcons = this.sprites?.hudIconsPixelArt !== false;
    const addIconBtn = (
      target: HTMLElement,
      opts: {
        testId: string;
        iconKey: keyof UiHudIconsConfig;
        hotkey: string;
        title: string;
        active?: boolean;
        badge?: string;
        onClick: () => void;
      },
    ): void => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = opts.testId;
      btn.className = `stapler-sim-icon-btn ${opts.active ? 'is-active' : ''}`;
      btn.title = `${opts.title} [${opts.hotkey}]`;
      btn.setAttribute('aria-label', opts.title);

      const keyTag = document.createElement('span');
      keyTag.className = 'stapler-sim-icon-key';
      keyTag.textContent = opts.hotkey;

      const iconSpan = document.createElement('span');
      iconSpan.className = 'stapler-sim-icon-art';
      const customUrl = this.sprites?.hudIcons?.[opts.iconKey];
      if (customUrl) {
        const img = document.createElement('img');
        img.className = `stapler-sim-icon-img ${pixelArtIcons ? 'is-pixel-art' : ''}`;
        img.src = customUrl;
        img.alt = '';
        img.draggable = false;
        iconSpan.appendChild(img);
      } else {
        iconSpan.innerHTML = PIXEL_ICONS[opts.iconKey] ?? '';
      }

      btn.append(keyTag, iconSpan);
      if (!splitUtilityDock) {
        const labelSpan = document.createElement('span');
        labelSpan.className = 'stapler-sim-icon-label';
        labelSpan.textContent = opts.title;
        btn.appendChild(labelSpan);
      }

      if (opts.badge !== undefined) {
        const badgeEl = document.createElement('span');
        badgeEl.className = 'stapler-sim-icon-badge';
        badgeEl.textContent = opts.badge;
        btn.appendChild(badgeEl);
      }

      btn.onclick = opts.onClick;
      target.appendChild(btn);
    };

    const smartEnabled = snap.smartToolEnabled !== false;
    const tools: Array<{ id: FarmToolKind; key: string; label: string; badge?: string }> = [];
    let keyIdx = 1;
    if (smartEnabled) {
      tools.push({ id: 'smart', key: String(keyIdx++), label: this.t('tool_smart', 'Auto') });
    }
    tools.push(
      { id: 'hoe', key: String(keyIdx++), label: this.t('tool_hoe', 'Hoe') },
      { id: 'seed', key: String(keyIdx++), label: this.t('tool_seed', 'Seeds'), badge: String(seedCount) },
      { id: 'water', key: String(keyIdx++), label: this.t('tool_water', 'Water') },
      { id: 'harvest', key: String(keyIdx++), label: this.t('tool_harvest', 'Harvest') },
    );
    if (snap.zoningEnabled) {
      tools.push({ id: 'zone', key: 'Z', label: this.t('tool_zone', 'Zone') });
    }

    for (const tool of tools) {
      addIconBtn(this.hotbarEl, {
        testId: `tool-${tool.id}`,
        iconKey: tool.id,
        hotkey: tool.key,
        title: tool.label,
        active: snap.activeTool === tool.id,
        badge: tool.badge,
        onClick: () => this.callbacks.onSelectTool(tool.id),
      });
    }

    if (splitUtilityDock && !this.showUtilityDock) {
      return;
    }

    const utilityTarget = splitUtilityDock ? this.utilityBarEl : this.hotbarEl;
    if (!splitUtilityDock) {
      const sep = document.createElement('div');
      sep.className = 'stapler-sim-sep';
      this.hotbarEl.appendChild(sep);
    }

    addIconBtn(utilityTarget, {
      testId: 'btn-inventory',
      iconKey: 'inventory',
      hotkey: 'I',
      title: this.t('hud_inventory', 'Bag'),
      active: this.activeModal === 'inventory',
      badge: String(totalItems),
      onClick: () => this.openInventoryModal(),
    });

    addIconBtn(utilityTarget, {
      testId: 'btn-market',
      iconKey: 'market',
      hotkey: 'M',
      title: this.t('hud_market', 'Market'),
      active: this.activeModal === 'market',
      onClick: () => this.openMarketModal(),
    });

    addIconBtn(utilityTarget, {
      testId: 'btn-pause',
      iconKey: 'pause',
      hotkey: 'Esc',
      title: this.t('hud_pause', 'Pause'),
      onClick: () => this.callbacks.onTogglePause(),
    });
  }

  private renderSlottedHotbar(snap: SimulationHudSnapshot): void {
    const slots = snap.slots ?? [];
    const hotbarCount = Math.max(1, Math.min(slots.length || 8, snap.hotbarSlots ?? 8));
    const activeIdx = snap.activeSlotIndex ?? 0;
    const zoneActive = Boolean(snap.zoneMode) || snap.activeTool === 'zone';

    const sliceSig = Array.from({ length: hotbarCount }, (_, i) => {
      const s = slots[i];
      return s ? `${s.itemId}:${s.quantity}` : '_';
    }).join(',');
    const hotbarKey = `slotted|${this.layout}|${this.clockPlacement}|${snap.zoningEnabled}|${this.showUtilityDock}|${activeIdx}|${zoneActive}|${this.activeModal ?? 'none'}|${sliceSig}`;
    if (hotbarKey === this.lastHotbarKey) {
      return;
    }
    this.lastHotbarKey = hotbarKey;

    this.hotbarEl.innerHTML = '';
    this.utilityBarEl.innerHTML = '';
    this.utilityBarEl.hidden = this.layout !== 'bottom_hotbar' || !this.showUtilityDock;

    const dockZoneInHotbar =
      snap.zoningEnabled &&
      (this.layout === 'bottom_hotbar' || this.isBottomLeftClock());
    if (dockZoneInHotbar) {
      const zoneBtn = this.buildZoneToggleButton(zoneActive, 'hotbar');
      const leftSep = document.createElement('div');
      leftSep.className = 'stapler-sim-sep';
      this.hotbarEl.append(zoneBtn, leftSep);
    }

    for (let i = 0; i < hotbarCount; i += 1) {
      const slot = slots[i] ?? null;
      const def = slot ? snap.items?.[slot.itemId] : undefined;
      const isActive = !zoneActive && activeIdx === i;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = `hotbar-slot-${i}`;
      btn.className = `stapler-sim-icon-btn ${isActive ? 'is-active' : ''} ${slot ? 'has-item' : 'is-empty'}`.trim();

      const keyTag = document.createElement('span');
      keyTag.className = 'stapler-sim-icon-key';
      keyTag.textContent = String(i + 1);

      const iconSpan = document.createElement('span');
      iconSpan.className = 'stapler-sim-icon-art';

      if (slot) {
        const info = this.describeItem(snap, slot.itemId, slot.quantity);
        btn.title = `${info.name} [${i + 1}]`;
        btn.setAttribute('aria-label', info.name);
        this.renderItemGraphic(iconSpan, slot.itemId, snap.items, snap.crops);
        btn.append(keyTag, iconSpan);

        const showQty =
          slot.quantity > 1 ||
          (def !== undefined && def.category !== 'tool' && def.category !== 'weapon');
        if (showQty) {
          const badgeEl = document.createElement('span');
          badgeEl.className = 'stapler-sim-icon-badge';
          badgeEl.textContent = String(slot.quantity);
          btn.appendChild(badgeEl);
        }
      } else {
        btn.title = `${this.t('hotbar_empty_slot', 'Empty Slot')} [${i + 1}]`;
        btn.setAttribute('aria-label', btn.title);
        btn.append(keyTag, iconSpan);
      }

      btn.onclick = () => this.callbacks.onSelectSlot?.(i);
      this.hotbarEl.appendChild(btn);
    }

    const sep = document.createElement('div');
    sep.className = 'stapler-sim-sep';
    this.hotbarEl.appendChild(sep);

    const dotsBtn = document.createElement('button');
    dotsBtn.type = 'button';
    dotsBtn.dataset.testid = 'btn-inventory';
    dotsBtn.className = `stapler-sim-icon-btn stapler-sim-dots-btn ${this.activeModal === 'inventory' ? 'is-active' : ''}`.trim();
    dotsBtn.title = `${this.t('hud_inventory', 'Bag')} [I]`;
    dotsBtn.setAttribute('aria-label', this.t('hud_inventory', 'Bag'));

    const dotsKey = document.createElement('span');
    dotsKey.className = 'stapler-sim-icon-key';
    dotsKey.textContent = 'I';

    const dotsArt = document.createElement('span');
    dotsArt.className = 'stapler-sim-icon-art';
    dotsArt.innerHTML = PIXEL_ICONS.dots ?? '';
    dotsBtn.append(dotsKey, dotsArt);
    dotsBtn.onclick = () => this.openInventoryModal();
    this.hotbarEl.appendChild(dotsBtn);

    if (zoneActive) {
      this.flashActiveItemTag(`${this.t('tool_zone', 'Zone')} [Z]`, 'zone');
    } else {
      const heldSlot = slots[activeIdx] ?? null;
      if (heldSlot) {
        const info = this.describeItem(snap, heldSlot.itemId, heldSlot.quantity);
        const label =
          heldSlot.quantity > 1 ? `${info.name} × ${heldSlot.quantity}` : info.name;
        this.flashActiveItemTag(label, `${activeIdx}:${heldSlot.itemId}`);
      } else {
        this.flashActiveItemTag(null, `empty:${activeIdx}`);
      }
    }
  }

  private renderItemGraphic(
    target: HTMLElement,
    itemId: string,
    items?: Record<string, ItemDefinition>,
    crops?: Record<string, CropDefinition>,
  ): void {
    const pixelArtIcons = this.sprites?.hudIconsPixelArt !== false;
    const def = items?.[itemId];
    let iconUrl = def?.iconUrl;
    let fallbackKey: keyof UiHudIconsConfig | undefined;

    if (def?.category === 'tool' && def.toolKind) {
      fallbackKey = def.toolKind;
      iconUrl = iconUrl ?? this.sprites?.hudIcons?.[def.toolKind];
    } else if (def?.category === 'seed' || Object.values(crops ?? {}).some((c) => c.seedItemId === itemId)) {
      fallbackKey = 'seed';
      iconUrl = iconUrl ?? this.sprites?.hudIcons?.seed;
    }

    if (iconUrl) {
      const img = document.createElement('img');
      img.className = `stapler-sim-icon-img ${pixelArtIcons ? 'is-pixel-art' : ''}`;
      img.src = iconUrl;
      img.alt = '';
      img.draggable = false;
      target.appendChild(img);
    } else if (fallbackKey && PIXEL_ICONS[fallbackKey]) {
      target.innerHTML = PIXEL_ICONS[fallbackKey] ?? '';
    } else {
      const badge = document.createElement('span');
      badge.className = 'stapler-sim-icon-fallback';
      badge.textContent = itemId.slice(0, 3).toUpperCase();
      target.appendChild(badge);
    }
  }

  private describeItem(
    snap: SimulationHudSnapshot,
    itemId: string,
    quantity: number,
  ): { name: string; detail: string } {
    const def = snap.items?.[itemId];
    const crops = Object.values(snap.crops);
    const seedCrop =
      (def?.cropId ? snap.crops[def.cropId] : undefined) ??
      crops.find((c) => c.seedItemId === itemId);
    const prodCrop = crops.find((c) => c.produceItemId === itemId);

    const name = def?.nameKey
      ? this.t(def.nameKey, itemId)
      : seedCrop
        ? this.t(seedCrop.seedNameKey, itemId)
        : prodCrop
          ? this.t(prodCrop.nameKey, itemId)
          : itemId;

    if (def?.category === 'tool') {
      const desc = def.descriptionKey ? this.t(def.descriptionKey, '') : '';
      return {
        name,
        detail: desc || this.t('inventory_cat_tool', 'Tool'),
      };
    }
    if (seedCrop) {
      return {
        name,
        detail: `${this.t('inventory_cat_seed', 'Seed')} · ${seedCrop.growthDays}d · ×${quantity}`,
      };
    }
    if (prodCrop) {
      const price =
        snap.marketEntries.find((m) => m.cropId === prodCrop.id)?.price ??
        prodCrop.baseSellPrice;
      return {
        name,
        detail: `${this.t('inventory_cat_produce', 'Produce')} · ${price}g ${this.t('sellbox_each', 'each')} · ×${quantity}`,
      };
    }
    return {
      name,
      detail: `${this.t('inventory_cat_item', 'Supply')} · ×${quantity}`,
    };
  }

  private updateHeldCursor(snap: SimulationHudSnapshot): void {
    const held = snap.heldItem;
    if (!held || this.activeModal !== 'inventory') {
      this.heldCursorEl.hidden = true;
      this.heldCursorEl.innerHTML = '';
      return;
    }
    this.heldCursorEl.innerHTML = '';
    const iconSpan = document.createElement('span');
    iconSpan.className = 'stapler-sim-icon-art';
    this.renderItemGraphic(iconSpan, held.itemId, snap.items, snap.crops);
    this.heldCursorEl.appendChild(iconSpan);
    if (held.quantity > 1) {
      const qtyEl = document.createElement('span');
      qtyEl.className = 'stapler-sim-icon-badge';
      qtyEl.textContent = String(held.quantity);
      this.heldCursorEl.appendChild(qtyEl);
    }
    this.heldCursorEl.hidden = false;
  }

  private renderModal(): void {
    const snap = this.snapshot;
    if (!snap || this.activeModal === null) return;

    const modalKey =
      this.activeModal === 'inventory'
        ? `inv|${snap.inventoryRevision ?? 0}|${snap.money}|${snap.activeSlotIndex ?? 0}|${snap.heldItem ? `${snap.heldItem.itemId}:${snap.heldItem.quantity}` : 'none'}`
        : this.activeModal === 'settlement'
          ? `settle|${this.lastReport?.dayCompleted ?? 0}|${snap.runStatus}`
          : this.activeModal === 'calendar'
            ? `cal|${snap.month}|${snap.day}|${snap.daysPerMonth}|${this.formatDayClockTime(snap.dayProgress)}|${snap.quotaEnabled}|${snap.currentQuota}`
            : `${this.activeModal}|${snap.day}|${snap.money}|${snap.inventoryRevision ?? 0}|${snap.sellBoxEstimatedPayout}`;

    if (modalKey === this.lastModalKey) {
      this.updateHeldCursor(snap);
      return;
    }
    this.lastModalKey = modalKey;

    this.modalPanelEl.classList.toggle(
      'is-inventory-grid',
      this.activeModal === 'inventory' && Boolean(snap.slots),
    );
    this.modalPanelEl.innerHTML = '';
    if (this.activeModal === 'inventory') {
      this.renderInventoryModal(snap);
      this.updateHeldCursor(snap);
    } else if (this.activeModal === 'market') {
      this.renderMarketModal(snap);
    } else if (this.activeModal === 'sell_box') {
      this.renderSellBoxModal(snap);
    } else if (this.activeModal === 'calendar') {
      this.renderCalendarModal(snap);
    } else if (this.activeModal === 'settlement' && this.lastReport) {
      this.renderSettlementModal(snap, this.lastReport);
    }
  }

  private renderInventoryModal(snap: SimulationHudSnapshot): void {
    if (snap.slots) {
      this.renderSlottedInventoryModal(snap);
      return;
    }

    const header = this.buildModalHeader(
      this.t('inventory_title', 'Homestead Bag'),
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const subtitle = document.createElement('div');
    subtitle.className = 'stapler-sim-modal-sub';
    subtitle.textContent = this.t(
      'inventory_sub',
      'Seeds, harvested crops, and supplies currently carried.',
    );
    this.modalPanelEl.appendChild(subtitle);

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    const entries = Object.entries(snap.inventory).filter(([, qty]) => qty > 0);
    if (entries.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'stapler-sim-modal-row';
      emptyRow.textContent = this.t(
        'inventory_empty',
        'Your bag is empty. Visit the Market [M] to stock up on seeds.',
      );
      list.appendChild(emptyRow);
    } else {
      const crops = Object.values(snap.crops);
      for (const [itemId, qty] of entries) {
        const seedCrop = crops.find((c) => c.seedItemId === itemId);
        const prodCrop = crops.find((c) => c.produceItemId === itemId);

        const row = document.createElement('div');
        row.className = 'stapler-sim-modal-row';
        row.dataset.testid = `inventory-item-${itemId}`;

        const info = document.createElement('div');
        info.className = 'stapler-sim-modal-info';

        const nameEl = document.createElement('div');
        nameEl.className = 'stapler-sim-modal-name';
        const displayName = seedCrop
          ? this.t(seedCrop.seedNameKey, itemId)
          : prodCrop
            ? this.t(prodCrop.nameKey, itemId)
            : itemId;
        nameEl.textContent = `${displayName} × ${qty}`;

        const detailEl = document.createElement('div');
        detailEl.className = 'stapler-sim-modal-detail';
        if (seedCrop) {
          detailEl.textContent = `${this.t('inventory_cat_seed', 'Seed')} · ${seedCrop.growthDays}d`;
        } else if (prodCrop) {
          const price =
            snap.marketEntries.find((m) => m.cropId === prodCrop.id)?.price ??
            prodCrop.baseSellPrice;
          detailEl.textContent = `${this.t('inventory_cat_produce', 'Produce')} · ${price}g ${this.t('sellbox_each', 'each')}`;
        } else {
          detailEl.textContent = this.t('inventory_cat_item', 'Supply');
        }
        info.append(nameEl, detailEl);

        const actions = document.createElement('div');
        actions.className = 'stapler-sim-modal-actions';

        if (seedCrop) {
          const equipBtn = document.createElement('button');
          equipBtn.type = 'button';
          equipBtn.className = 'stapler-btn stapler-btn-primary';
          equipBtn.textContent = this.t('inventory_equip', 'Select Seed');
          equipBtn.onclick = () => {
            this.callbacks.onSelectCrop?.(seedCrop.id);
            this.callbacks.onSelectTool('seed');
            this.closeModals();
          };
          actions.appendChild(equipBtn);
        }

        row.append(info, actions);
        list.appendChild(row);
      }
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';
    footer.textContent = `${this.t('settle_balance', 'Gold Balance')}: ${snap.money}g`;

    this.modalPanelEl.append(list, footer);
  }

  private renderSlottedInventoryModal(snap: SimulationHudSnapshot): void {
    const slots = snap.slots ?? [];
    const hotbarCount = Math.max(1, Math.min(slots.length || 8, snap.hotbarSlots ?? 8));
    const activeIdx = snap.activeSlotIndex ?? 0;

    const header = this.buildModalHeader(
      this.t('inventory_title', 'Homestead Bag'),
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const subtitle = document.createElement('div');
    subtitle.className = 'stapler-sim-modal-sub';
    subtitle.textContent = this.t(
      'inventory_grid_sub',
      'Left-click to pick up or swap · Right-click to split · Row 1 is your Hotbar [1–8].',
    );
    this.modalPanelEl.appendChild(subtitle);

    const inspectorEl = document.createElement('div');
    inspectorEl.className = 'stapler-inv-inspector';
    const defaultInspectText = snap.heldItem
      ? (() => {
          const info = this.describeItem(snap, snap.heldItem.itemId, snap.heldItem.quantity);
          return `${info.name} — ${info.detail}`;
        })()
      : this.t('inventory_hover_hint', 'Hover an item to inspect.');
    inspectorEl.textContent = defaultInspectText;

    const buildGridSection = (labelText: string, start: number, end: number, isHotbar: boolean): void => {
      const sectionLabel = document.createElement('div');
      sectionLabel.className = 'stapler-inv-section-label';
      sectionLabel.textContent = labelText;

      const gridEl = document.createElement('div');
      gridEl.className = `stapler-inv-grid ${isHotbar ? 'is-hotbar-row' : ''}`.trim();

      for (let idx = start; idx < end; idx += 1) {
        const slot = slots[idx] ?? null;
        const def = slot ? snap.items?.[slot.itemId] : undefined;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.testid = `inv-slot-${idx}`;
        cell.className = `stapler-inv-slot ${isHotbar && idx === activeIdx ? 'is-active' : ''} ${slot ? 'has-item' : 'is-empty'}`.trim();

        if (isHotbar) {
          const keyTag = document.createElement('span');
          keyTag.className = 'stapler-inv-slot-key';
          keyTag.textContent = String(idx + 1);
          cell.appendChild(keyTag);
        }

        if (slot) {
          const iconSpan = document.createElement('span');
          iconSpan.className = 'stapler-inv-slot-art';
          this.renderItemGraphic(iconSpan, slot.itemId, snap.items, snap.crops);
          cell.appendChild(iconSpan);

          const showQty =
            slot.quantity > 1 ||
            (def !== undefined && def.category !== 'tool' && def.category !== 'weapon');
          if (showQty) {
            const qtyEl = document.createElement('span');
            qtyEl.className = 'stapler-inv-slot-qty';
            qtyEl.textContent = String(slot.quantity);
            cell.appendChild(qtyEl);
          }

          const info = this.describeItem(snap, slot.itemId, slot.quantity);
          cell.title = `${info.name} — ${info.detail}`;
          cell.onpointerenter = () => {
            inspectorEl.textContent = `${info.name} — ${info.detail}`;
          };
        } else {
          cell.onpointerenter = () => {
            inspectorEl.textContent = defaultInspectText;
          };
        }

        cell.oncontextmenu = (e) => {
          e.preventDefault();
        };
        cell.onpointerdown = (e) => {
          e.stopPropagation();
          if (e.button === 0) {
            this.callbacks.onClickInventorySlot?.(idx, 'left');
          } else if (e.button === 2) {
            e.preventDefault();
            this.callbacks.onClickInventorySlot?.(idx, 'right');
          }
        };

        gridEl.appendChild(cell);
      }

      this.modalPanelEl.append(sectionLabel, gridEl);
    };

    buildGridSection(this.t('inventory_hotbar_label', 'Hotbar [1–8]'), 0, hotbarCount, true);
    buildGridSection(this.t('inventory_backpack_label', 'Backpack'), hotbarCount, slots.length, false);

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';
    const balanceEl = document.createElement('span');
    balanceEl.textContent = `${this.t('settle_balance', 'Gold Balance')}: ${snap.money}g`;
    footer.append(inspectorEl, balanceEl);

    this.modalPanelEl.append(footer);
  }

  private renderMarketModal(snap: SimulationHudSnapshot): void {
    const header = this.buildModalHeader(
      this.t('market_title', 'Market Board'),
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const subtitle = document.createElement('div');
    subtitle.className = 'stapler-sim-modal-sub';
    subtitle.textContent = `${this.t('hud_day', 'Day')} ${snap.day} · ${this.t('market_sub', 'Prices randomize daily. Buy seeds or inspect Sell Box rates.')}`;
    this.modalPanelEl.appendChild(subtitle);

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    for (const entry of snap.marketEntries) {
      const crop = snap.crops[entry.cropId];
      if (!crop) continue;

      const row = document.createElement('div');
      row.className = 'stapler-sim-modal-row';

      const info = document.createElement('div');
      info.className = 'stapler-sim-modal-info';
      const arrow =
        entry.trend === 'up'
          ? `▲ +${entry.delta}g`
          : entry.trend === 'down'
            ? `▼ ${entry.delta}g`
            : '— 0g';

      const nameEl = document.createElement('div');
      nameEl.className = 'stapler-sim-modal-name';
      nameEl.textContent = `${this.t(crop.nameKey, crop.id)} — ${entry.price}g (${arrow})`;

      const rangeEl = document.createElement('div');
      rangeEl.className = 'stapler-sim-modal-detail';
      const heldSeeds = snap.inventory[crop.seedItemId] ?? 0;
      const heldProduce = snap.inventory[crop.produceItemId] ?? 0;
      rangeEl.textContent = `${this.t('market_range', 'Range')}: ${crop.minSellPrice}g–${crop.maxSellPrice}g · ${this.t('hud_seeds', 'Seeds')}: ${heldSeeds} · ${this.t('market_held', 'In Bag')}: ${heldProduce}`;
      info.append(nameEl, rangeEl);

      const actions = document.createElement('div');
      actions.className = 'stapler-sim-modal-actions';

      const buy1 = document.createElement('button');
      buy1.type = 'button';
      buy1.dataset.testid = `buy-seed-1-${crop.id}`;
      buy1.className = 'stapler-btn stapler-btn-primary';
      buy1.disabled = snap.money < crop.seedCost;
      buy1.textContent = `+1 ${this.t('market_seed_btn', 'Seed')} (${crop.seedCost}g)`;
      buy1.onclick = () => this.callbacks.onBuySeeds(crop.id, 1);

      const buy5 = document.createElement('button');
      buy5.type = 'button';
      buy5.dataset.testid = `buy-seed-5-${crop.id}`;
      buy5.className = 'stapler-btn';
      buy5.disabled = snap.money < crop.seedCost * 5;
      buy5.textContent = `+5 (${crop.seedCost * 5}g)`;
      buy5.onclick = () => this.callbacks.onBuySeeds(crop.id, 5);

      actions.append(buy1, buy5);
      row.append(info, actions);
      list.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';
    footer.textContent = `${this.t('sellbox_est', 'Estimated Sell Box payout tonight')}: ${snap.sellBoxEstimatedPayout}g`;

    this.modalPanelEl.append(list, footer);
  }

  private renderSellBoxModal(snap: SimulationHudSnapshot): void {
    const header = this.buildModalHeader(
      this.t('sellbox_title', 'Shipping Sell Box'),
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const sub = document.createElement('div');
    sub.className = 'stapler-sim-modal-sub';
    sub.textContent = this.t(
      'sellbox_sub',
      'Items inside the Sell Box ship automatically at the end of the day at today’s market price.',
    );
    this.modalPanelEl.appendChild(sub);

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    for (const crop of Object.values(snap.crops)) {
      const held = snap.inventory[crop.produceItemId] ?? 0;
      const boxed = snap.sellBox[crop.produceItemId] ?? 0;
      const price =
        snap.marketEntries.find((m) => m.cropId === crop.id)?.price ??
        crop.baseSellPrice;

      const row = document.createElement('div');
      row.className = 'stapler-sim-modal-row';

      const info = document.createElement('div');
      info.className = 'stapler-sim-modal-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'stapler-sim-modal-name';
      nameEl.textContent = `${this.t(crop.nameKey, crop.id)} · ${price}g ${this.t('sellbox_each', 'each')}`;

      const detailEl = document.createElement('div');
      detailEl.className = 'stapler-sim-modal-detail';
      detailEl.textContent = `${this.t('market_held', 'In Bag')}: ${held} · ${this.t('hud_sellbox', 'Sell Box')}: ${boxed} (${boxed * price}g)`;
      info.append(nameEl, detailEl);

      const actions = document.createElement('div');
      actions.className = 'stapler-sim-modal-actions';

      const dep1 = document.createElement('button');
      dep1.type = 'button';
      dep1.dataset.testid = `sellbox-deposit-1-${crop.id}`;
      dep1.className = 'stapler-btn stapler-btn-primary';
      dep1.disabled = held <= 0;
      dep1.textContent = this.t('sellbox_deposit_1', 'Put 1');
      dep1.onclick = () => this.callbacks.onDepositSellBox(crop.produceItemId, 1);

      const depAll = document.createElement('button');
      depAll.type = 'button';
      depAll.dataset.testid = `sellbox-deposit-all-${crop.id}`;
      depAll.className = 'stapler-btn';
      depAll.disabled = held <= 0;
      depAll.textContent = this.t('sellbox_deposit_all', 'Put All');
      depAll.onclick = () => this.callbacks.onDepositSellBox(crop.produceItemId, held);

      const take1 = document.createElement('button');
      take1.type = 'button';
      take1.dataset.testid = `sellbox-withdraw-1-${crop.id}`;
      take1.className = 'stapler-btn';
      take1.disabled = boxed <= 0;
      take1.textContent = this.t('sellbox_take_1', 'Take 1');
      take1.onclick = () => this.callbacks.onWithdrawSellBox(crop.produceItemId, 1);

      actions.append(dep1, depAll, take1);
      row.append(info, actions);
      list.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';
    footer.textContent = `${this.t('sellbox_est', 'Estimated Sell Box payout tonight')}: ${snap.sellBoxEstimatedPayout}g`;

    this.modalPanelEl.append(list, footer);
  }

  private renderSettlementModal(
    snap: SimulationHudSnapshot,
    report: DaySettlementReport,
  ): void {
    const titleText =
      report.monthEnded && report.quotaEnabled
        ? report.quotaPassed
          ? this.t('settle_month_cleared', 'Monthly Quota Paid!')
          : this.t('settle_auction_lost', 'Farm Sold at Auction')
        : `${this.t('settle_day_complete', 'Day Complete')} — ${this.t('hud_month', 'Month')} ${report.monthCompleted} · ${this.t('hud_day', 'Day')} ${report.dayCompleted}`;

    const header = document.createElement('div');
    header.className = 'stapler-pause-header';
    const h2 = document.createElement('h2');
    h2.textContent = titleText;
    header.appendChild(h2);
    this.modalPanelEl.appendChild(header);

    if (report.justReachedMvpGoal) {
      const mvpBanner = document.createElement('div');
      mvpBanner.className = 'stapler-sim-mvp-banner';
      mvpBanner.dataset.testid = 'mvp-goal-banner';
      mvpBanner.textContent = this.t(
        'mvp_goal_banner',
        'First Harvest Sold!',
      );
      this.modalPanelEl.appendChild(mvpBanner);
    }

    const list = document.createElement('div');
    list.className = 'stapler-sim-modal-list';

    if (report.soldItems.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'stapler-sim-modal-row';
      emptyRow.textContent = this.t('settle_none_sold', 'No crops were shipped in the Sell Box tonight.');
      list.appendChild(emptyRow);
    } else {
      for (const item of report.soldItems) {
        const crop = snap.crops[item.cropId];
        const cropName = crop ? this.t(crop.nameKey, crop.id) : item.cropId;
        const row = document.createElement('div');
        row.className = 'stapler-sim-modal-row';
        row.textContent = `${cropName} × ${item.quantity} @ ${item.unitPrice}g = +${item.subtotal}g`;
        list.appendChild(row);
      }
    }

    const summary = document.createElement('div');
    summary.className = 'stapler-sim-modal-row';
    summary.textContent = `${this.t('settle_crops_grown', 'Crops grown overnight')}: ${report.cropsGrown} · ${this.t('settle_balance', 'Cash Balance')}: ${report.moneyAfter}g`;
    list.appendChild(summary);

    if (report.monthEnded && report.quotaEnabled) {
      const quotaRow = document.createElement('div');
      quotaRow.className = 'stapler-sim-modal-row';
      quotaRow.textContent = report.quotaPassed
        ? `${this.t('settle_paid_quota', 'Paid Monthly Bank Quota')}: -${report.quotaPaid}g · ${this.t('settle_next_quota', 'Next Month Quota')}: ${report.nextQuota}g`
        : this.t(
            'settle_failed_quota',
            'You did not have enough gold to cover the bank’s monthly deadline. Your homestead was auctioned.',
          );
      list.appendChild(quotaRow);
    }

    const footer = document.createElement('div');
    footer.className = 'stapler-sim-modal-footer';

    if (snap.runStatus === 'auction_lost') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.dataset.testid = 'sim-new-run';
      retryBtn.className = 'stapler-btn stapler-btn-primary';
      retryBtn.textContent = this.t('settle_new_run', 'Start New Run');
      retryBtn.onclick = () => {
        this.closeModals();
        this.callbacks.onNewRun();
      };
      footer.appendChild(retryBtn);
    } else {
      const contBtn = document.createElement('button');
      contBtn.type = 'button';
      contBtn.dataset.testid = 'sim-continue-day';
      contBtn.className = 'stapler-btn stapler-btn-primary';
      contBtn.textContent = report.justReachedMvpGoal
        ? this.t('settle_continue_farming', 'Continue Farming')
        : this.t('settle_next_morning', 'Start Next Day');
      contBtn.onclick = () => this.closeModals();
      footer.appendChild(contBtn);
    }

    this.modalPanelEl.append(list, footer);
  }

  private renderCalendarModal(snap: SimulationHudSnapshot): void {
    const monthLabel = `${this.t('calendar_month', 'Month')} ${snap.month}`;
    const header = this.buildModalHeader(
      `${this.t('calendar_title', 'Calendar')} · ${monthLabel}`,
      () => this.closeModals(),
    );
    this.modalPanelEl.appendChild(header);

    const isDusk = snap.dayProgress >= 0.72;
    const isAfternoon = snap.dayProgress >= 0.42 && !isDusk;
    const phaseLabel = isDusk
      ? this.t('clock_dusk', 'Dusk')
      : isAfternoon
        ? this.t('clock_afternoon', 'Afternoon')
        : this.t('clock_morning', 'Morning');

    const sub = document.createElement('p');
    sub.className = 'stapler-sim-modal-sub';
    sub.textContent = `${this.t('hud_day', 'Day')} ${snap.day}/${snap.daysPerMonth} · ${this.formatDayClockTime(snap.dayProgress)} (${phaseLabel})`;
    this.modalPanelEl.appendChild(sub);

    const grid = document.createElement('div');
    grid.className = 'stapler-sim-calendar-grid';
    grid.dataset.testid = 'calendar-grid';

    for (let d = 1; d <= snap.daysPerMonth; d += 1) {
      const cell = document.createElement('div');
      const isToday = d === snap.day;
      const isPast = d < snap.day;
      const isQuotaDay = snap.quotaEnabled && d === snap.daysPerMonth;
      cell.className = `stapler-sim-cal-day ${isToday ? 'is-today' : ''} ${isPast ? 'is-past' : ''} ${isQuotaDay ? 'is-event' : ''}`.trim();

      const numEl = document.createElement('span');
      numEl.className = 'stapler-sim-cal-num';
      numEl.textContent = `${this.t('hud_day_short', 'D')}${d}`;

      const tagEl = document.createElement('span');
      tagEl.className = 'stapler-sim-cal-tag';
      if (isToday) {
        tagEl.textContent = this.t('calendar_today', 'Today');
      } else if (isPast) {
        tagEl.textContent = '✓';
      } else if (isQuotaDay) {
        tagEl.textContent = `${snap.currentQuota}g`;
      } else {
        tagEl.textContent = '·';
      }

      cell.append(numEl, tagEl);
      grid.appendChild(cell);
    }

    this.modalPanelEl.appendChild(grid);
  }

  private buildModalHeader(titleText: string, onClose: () => void): HTMLDivElement {
    const header = document.createElement('div');
    header.className = 'stapler-pause-header';
    const h2 = document.createElement('h2');
    h2.textContent = titleText;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'stapler-btn';
    closeBtn.textContent = this.t('modal_close', 'Close');
    closeBtn.onclick = onClose;
    header.append(h2, closeBtn);
    return header;
  }
}
