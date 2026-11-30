import type { EngineFrameStats } from '../core/EngineApp';

export interface DevHudCallbacks {
  onTogglePause: () => void;
  onToggleLighting: () => boolean;
  onToggleCameraFollow: () => boolean;
  onToggleCameraLight: () => boolean;
  onToggleDebug: () => boolean;
}

export interface DevHudViewOptions {
  parent: HTMLElement;
  title?: string;
  subtitle?: string;
  callbacks: DevHudCallbacks;
}

export interface DevHudSyncState {
  dynamicLighting: boolean;
  followPlayer: boolean;
  cameraLight: boolean;
  debugVisible: boolean;
}

/**
 * Optional engine-owned developer HUD showing live coordinates/FPS and
 * quick toggles for pause, lighting, camera follow, camera light, and debug overlay.
 */
export class DevHudView {
  readonly element: HTMLDivElement;

  private readonly btnPause: HTMLButtonElement;
  private readonly btnLighting: HTMLButtonElement;
  private readonly btnCamera: HTMLButtonElement;
  private readonly btnCamLight: HTMLButtonElement;
  private readonly btnDebug: HTMLButtonElement;
  private readonly statsEl: HTMLDivElement;

  constructor(options: DevHudViewOptions) {
    this.element = document.createElement('div');
    this.element.className = 'stapler-dev-hud';

    const card = document.createElement('div');
    card.className = 'stapler-dev-hud-card';

    const titleEl = document.createElement('div');
    titleEl.className = 'stapler-dev-hud-title';
    titleEl.textContent = options.title ?? 'Stapler Engine — Dev HUD';

    const subEl = document.createElement('div');
    subEl.className = 'stapler-dev-hud-sub';
    subEl.textContent =
      options.subtitle ??
      'WASD / Click to explore · Space/Click to interact · Esc for Pause / Save / Language';

    const controls = document.createElement('div');
    controls.className = 'stapler-dev-hud-controls';

    const makeBtn = (label: string, onClick: () => void): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      controls.appendChild(btn);
      return btn;
    };

    this.btnPause = makeBtn('Pause (Esc)', () => options.callbacks.onTogglePause());
    this.btnLighting = makeBtn('Lighting: Dynamic', () => {
      const dynamic = options.callbacks.onToggleLighting();
      this.btnLighting.textContent = `Lighting: ${dynamic ? 'Dynamic' : 'Flat'}`;
    });
    this.btnCamera = makeBtn('Camera: Follow', () => {
      const follow = options.callbacks.onToggleCameraFollow();
      this.btnCamera.textContent = `Camera: ${follow ? 'Follow' : 'Fixed'}`;
    });
    this.btnCamLight = makeBtn('Cam Light: Off', () => {
      const on = options.callbacks.onToggleCameraLight();
      this.btnCamLight.textContent = `Cam Light: ${on ? 'On' : 'Off'}`;
    });
    this.btnDebug = makeBtn('Debug: Off', () => {
      const on = options.callbacks.onToggleDebug();
      this.btnDebug.textContent = `Debug: ${on ? 'On' : 'Off'}`;
    });

    this.statsEl = document.createElement('div');
    this.statsEl.className = 'stapler-dev-hud-stats';
    this.statsEl.textContent = 'Booting...';

    card.append(titleEl, subEl, controls, this.statsEl);
    this.element.appendChild(card);
    options.parent.appendChild(this.element);
  }

  syncState(state: DevHudSyncState): void {
    this.btnLighting.textContent = `Lighting: ${state.dynamicLighting ? 'Dynamic' : 'Flat'}`;
    this.btnCamera.textContent = `Camera: ${state.followPlayer ? 'Follow' : 'Fixed'}`;
    this.btnCamLight.textContent = `Cam Light: ${state.cameraLight ? 'On' : 'Off'}`;
    this.btnDebug.textContent = `Debug: ${state.debugVisible ? 'On' : 'Off'}`;
  }

  updateStats(stats: EngineFrameStats): void {
    this.statsEl.textContent = `${stats.environmentId} [${stats.mode}] | (${stats.x.toFixed(2)}, ${stats.z.toFixed(2)}) facing:${stats.facing} | ${stats.fps} FPS`;
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
  }
}
