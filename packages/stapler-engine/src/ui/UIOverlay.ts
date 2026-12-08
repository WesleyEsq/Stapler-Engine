import type { CgAssetSpec, EngineMode, TitleScreenConfig, UiThemeConfig } from '../types/contracts';
import type { I18nStore } from '../dialogue/I18nStore';
import { DevHudView, type DevHudCallbacks } from './DevHudView';
import { DialogueView } from './DialogueView';
import { LoadingView } from './LoadingView';
import { PauseMenuView, type PauseMenuCallbacks } from './PauseMenuView';
import {
  SimulationHudView,
  type SimulationHudCallbacks,
} from './SimulationHudView';
import { TitleScreenView, type TitleScreenCallbacks } from './TitleScreenView';

export interface UIOverlayOptions {
  container: HTMLElement;
  i18n: I18nStore;
  supportedLocales: readonly string[];
  slotIds: ReadonlyArray<number | 'autosave'>;
  portraits?: Record<string, Record<string, string>>;
  cgs?: Record<string, string | CgAssetSpec>;
  theme?: UiThemeConfig;
  titleScreen?: {
    config: TitleScreenConfig;
    callbacks: TitleScreenCallbacks;
  };
  devHud?: {
    title?: string;
    subtitle?: string;
    callbacks: DevHudCallbacks;
  };
  simulationCallbacks?: SimulationHudCallbacks;
  onDialogueAdvance: () => void;
  pauseCallbacks: PauseMenuCallbacks;
}

const STYLE_TAG_ID = 'stapler-engine-ui-styles';

/**
 * Root HTML/CSS overlay manager mounted over the WebGL canvas, hosting
 * `DialogueView`, `PauseMenuView`, `LoadingView`, optional `DevHudView`, and
 * the proximity prompt.
 */
export class UIOverlay {
  readonly root: HTMLDivElement;
  readonly devHud: DevHudView | null;
  readonly simulationHud: SimulationHudView | null;
  readonly titleScreen: TitleScreenView | null;
  readonly dialogue: DialogueView;
  readonly pauseMenu: PauseMenuView;
  readonly loading: LoadingView;
  private readonly promptEl: HTMLDivElement;

  constructor(options: UIOverlayOptions) {
    ensureDefaultStyles();

    this.root = document.createElement('div');
    this.root.className = 'stapler-ui-root';
    this.root.dataset.engineMode = 'BOOT';
    this.root.dataset.environment = '';
    if (options.theme) {
      this.applyTheme(options.theme);
    }
    options.container.appendChild(this.root);

    this.devHud = options.devHud
      ? new DevHudView({
          parent: this.root,
          title: options.devHud.title,
          subtitle: options.devHud.subtitle,
          callbacks: options.devHud.callbacks,
        })
      : null;

    this.promptEl = document.createElement('div');
    this.promptEl.className = 'stapler-interact-prompt';
    this.promptEl.hidden = true;
    this.root.appendChild(this.promptEl);

    this.dialogue = new DialogueView({
      parent: this.root,
      i18n: options.i18n,
      portraits: options.portraits,
      cgs: options.cgs,
      theme: options.theme,
      portraitDefaultFacing: options.theme?.portraitDefaultFacing,
      cgDefaultFit: options.theme?.cgDefaultFit,
      onAdvanceRequested: options.onDialogueAdvance,
    });

    this.pauseMenu = new PauseMenuView({
      parent: this.root,
      i18n: options.i18n,
      supportedLocales: options.supportedLocales,
      slotIds: options.slotIds,
      subtitleKey: options.theme?.pauseSubtitleKey,
      layout: options.theme?.pauseMenuLayout,
      hasTitleScreen: Boolean(options.titleScreen),
      callbacks: options.pauseCallbacks,
    });

    this.simulationHud = options.simulationCallbacks
      ? new SimulationHudView({
          parent: this.root,
          i18n: options.i18n,
          layout: options.theme?.simHudLayout,
          callbacks: options.simulationCallbacks,
        })
      : null;

    this.titleScreen = options.titleScreen
      ? new TitleScreenView({
          parent: this.root,
          i18n: options.i18n,
          config: options.titleScreen.config,
          supportedLocales: options.supportedLocales,
          slotIds: options.slotIds,
          callbacks: options.titleScreen.callbacks,
        })
      : null;

    this.loading = new LoadingView(this.root);
  }

  applyTheme(theme: UiThemeConfig): void {
    if (theme.customCssClass) {
      for (const cls of theme.customCssClass.split(/\s+/).filter(Boolean)) {
        this.root.classList.add(cls);
      }
    }
    if (theme.pixelArtUi) {
      this.root.dataset.pixelArt = 'true';
    } else {
      delete this.root.dataset.pixelArt;
    }
    const setVar = (name: string, val: string | number | undefined): void => {
      if (val !== undefined) {
        this.root.style.setProperty(name, String(val));
      }
    };
    setVar('--stapler-font-family', theme.fontFamily);
    setVar('--stapler-title-font', theme.titleFontFamily);
    setVar('--stapler-speaker-font', theme.speakerFontFamily);
    setVar('--stapler-text-scale', theme.dialogueTextScale);
    setVar('--stapler-box-max-width', theme.dialogueMaxWidth);
    setVar('--stapler-box-min-height', theme.dialogueMinHeight);
    setVar('--stapler-box-bg', theme.boxBackground);
    setVar('--stapler-box-text', theme.boxTextColor);
    setVar('--stapler-box-border', theme.boxBorderColor);
    setVar('--stapler-box-border-width', theme.boxBorderWidth);
    setVar('--stapler-box-border-style', theme.boxBorderStyle);
    setVar('--stapler-box-radius', theme.boxRadius);
    setVar('--stapler-box-shadow', theme.boxShadow);
    setVar('--stapler-speaker-bg', theme.speakerBackground);
    setVar('--stapler-speaker-text', theme.speakerTextColor);
    setVar('--stapler-speaker-border', theme.speakerBorderColor);
    setVar('--stapler-speaker-shadow', theme.speakerShadow);
    setVar('--stapler-hint-color', theme.hintColor);
    setVar('--stapler-accent', theme.accentColor);
    setVar('--stapler-portrait-height', theme.portraitHeight);
    setVar('--stapler-portrait-overlap', theme.portraitOverlap);
    setVar('--stapler-portrait-inactive-brightness', theme.portraitInactiveBrightness);
    setVar('--stapler-cg-backdrop', theme.cgBackdropColor);
    if (theme.cgTransitionMs !== undefined) {
      setVar('--stapler-cg-transition-ms', `${theme.cgTransitionMs}ms`);
    }
    setVar('--stapler-pause-backdrop', theme.pauseBackdrop);
    setVar('--stapler-pause-bg', theme.pausePanelBackground);
    setVar('--stapler-pause-text', theme.pausePanelTextColor);
    setVar('--stapler-pause-border', theme.pausePanelBorderColor);
    setVar('--stapler-pause-border-width', theme.pausePanelBorderWidth);
    setVar('--stapler-pause-radius', theme.pausePanelRadius);
    setVar('--stapler-pause-shadow', theme.pausePanelShadow);
    setVar('--stapler-pause-card-bg', theme.pauseCardBackground);
    setVar('--stapler-pause-card-border', theme.pauseCardBorderColor);
    setVar('--stapler-pause-muted', theme.pauseMutedTextColor);
    setVar('--stapler-pause-primary-bg', theme.pausePrimaryBackground);
    setVar('--stapler-pause-primary-text', theme.pausePrimaryTextColor);
  }

  setEngineState(mode: EngineMode, environmentId: string): void {
    this.root.dataset.engineMode = mode;
    this.root.dataset.environment = environmentId;
  }

  setInteractPrompt(text: string | null): void {
    if (text) {
      this.promptEl.textContent = text;
      this.promptEl.hidden = false;
    } else {
      this.promptEl.hidden = true;
    }
  }

  dispose(): void {
    this.simulationHud?.dispose();
    this.root.remove();
  }
}

function ensureDefaultStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_TAG_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_TAG_ID;
  style.textContent = `
.stapler-ui-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  font-family: var(--stapler-font-family, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
  /* Uses rem + gentle vw so browser zoom (Ctrl + / -) scales UI naturally instead of fighting viewport width */
  font-size: clamp(1rem, 0.9rem + 0.3vw, 1.35rem);
}

.stapler-ui-root [hidden] {
  display: none !important;
}

.stapler-interact-prompt {
  position: absolute;
  left: 50%;
  bottom: calc(26px * var(--ui-scale, 1));
  transform: translateX(-50%);
  background: rgba(22, 25, 35, 0.92);
  border: 1px solid rgba(116, 208, 255, 0.55);
  color: #f3f7ff;
  padding: 0.45em 1.1em;
  border-radius: 999px;
  font-weight: 600;
  font-size: 0.92em;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
}

.stapler-dialogue-layer {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: clamp(14px, 2.2vh, 28px) clamp(14px, 2.4vw, 32px);
  background: linear-gradient(to top, rgba(16, 18, 26, 0.52), transparent 48%);
}

.stapler-dialogue-layer.has-cg {
  background: transparent;
}

.stapler-cg-stage {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background: var(--stapler-cg-backdrop, #0f1118);
  opacity: 0;
  transition: opacity var(--stapler-cg-transition-ms, 360ms) ease;
}

.stapler-cg-stage.is-active {
  opacity: 1;
}

.stapler-cg-stage.is-cut,
.stapler-cg-stage.is-cut .stapler-cg-img {
  transition: none !important;
}

.stapler-cg-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center center;
  opacity: 0;
  transition: opacity var(--stapler-cg-transition-ms, 360ms) ease;
  pointer-events: none;
}

.stapler-cg-img[data-fit='cover'] {
  object-fit: cover;
}

.stapler-cg-img.is-visible {
  opacity: 1;
}

.stapler-portrait-stage {
  position: relative;
  width: min(var(--stapler-box-max-width, 980px), 96%);
  height: var(--stapler-portrait-height, clamp(250px, 48vh, 480px));
  margin: 0 auto calc(-1 * var(--stapler-portrait-overlap, 48px));
  pointer-events: none;
  z-index: 1;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.stapler-dialogue-layer.is-ui-hidden .stapler-portrait-stage,
.stapler-dialogue-layer.is-ui-hidden .stapler-dialogue-box {
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
}

.stapler-portrait-slot {
  position: absolute;
  bottom: 0;
  height: 100%;
  max-width: 44%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  transform-origin: bottom center;
  transition: transform 0.2s ease, filter 0.2s ease, opacity 0.2s ease;
}

.stapler-portrait-slot-left {
  left: 2%;
}

.stapler-portrait-slot-center {
  left: 50%;
  transform: translateX(-50%);
}

.stapler-portrait-slot-right {
  right: 2%;
}

.stapler-portrait-slot.is-inactive {
  z-index: 1;
  opacity: 0.92;
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.35))
    brightness(var(--stapler-portrait-inactive-brightness, 0.45))
    saturate(0.65);
  transform: scale(0.93) translateY(10px);
}

.stapler-portrait-slot-center.is-inactive {
  transform: translateX(-50%) scale(0.93) translateY(10px);
}

.stapler-portrait-slot.is-speaking {
  z-index: 2;
  opacity: 1;
  filter: drop-shadow(0 14px 28px rgba(0, 0, 0, 0.55)) brightness(1.02);
  transform: scale(1.03) translateY(-6px);
}

.stapler-portrait-slot-center.is-speaking {
  transform: translateX(-50%) scale(1.03) translateY(-6px);
}

.stapler-portrait-img {
  display: block;
  height: 100%;
  width: auto;
  max-width: 100%;
  object-fit: contain;
  object-position: bottom center;
  transition: transform 0.16s ease;
}

.stapler-portrait-img[data-flip='true'] {
  transform: scaleX(-1);
}

.stapler-portrait-img.is-pose-swapped {
  animation: stapler-pose-pop 0.18s ease-out;
}

.stapler-portrait-img[data-flip='true'].is-pose-swapped {
  animation: stapler-pose-pop-flip 0.18s ease-out;
}

@keyframes stapler-pose-pop {
  0% { transform: translateY(5px) scale(0.985); }
  100% { transform: translateY(0) scale(1); }
}

@keyframes stapler-pose-pop-flip {
  0% { transform: scaleX(-1) translateY(5px) scale(0.985); }
  100% { transform: scaleX(-1) translateY(0) scale(1); }
}

.stapler-dialogue-box {
  position: relative;
  z-index: 3;
  width: min(var(--stapler-box-max-width, 980px), 96%);
  margin: 0 auto;
  min-height: var(--stapler-box-min-height, 9.2em);
  font-family: var(--stapler-box-font, inherit);
  font-style: var(--stapler-box-font-style, normal);
  font-size: calc(clamp(1.08rem, 0.95rem + 0.38vw, 1.48rem) * var(--stapler-text-scale, 1));
  background-color: var(--stapler-box-bg, rgba(250, 246, 238, 0.97));
  color: var(--stapler-box-text, #1d2028);
  border: var(--stapler-box-border-width, 3px) var(--stapler-box-border-style, solid) var(--stapler-box-border, #232630);
  border-radius: var(--stapler-box-radius, 14px);
  padding: 1.15em 1.5em 1.75em;
  box-shadow: var(--stapler-box-shadow, 0 14px 36px rgba(0, 0, 0, 0.45));
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.stapler-dialogue-box[data-speaker-layout='floating-tab'] {
  padding: 1.55em 1.75em 1.9em;
  margin-top: 0.7em;
}

.stapler-dialogue-box[data-pattern='dots'] {
  background-image: radial-gradient(rgba(25, 27, 34, 0.065) 1px, transparent 1px);
  background-size: 14px 14px;
}

.stapler-dialogue-box[data-pattern='scanlines'] {
  background-image: repeating-linear-gradient(
    to bottom,
    rgba(255, 255, 255, 0.03) 0px,
    rgba(255, 255, 255, 0.03) 1px,
    transparent 1px,
    transparent 4px
  );
}

.stapler-dialogue-box[data-corner-staple='true']::after {
  content: '';
  position: absolute;
  top: 12px;
  right: 16px;
  width: 26px;
  height: 4px;
  border-radius: 2px;
  background: var(--stapler-box-border, #191b22);
  opacity: 0.25;
  transform: rotate(-16deg);
  pointer-events: none;
}

.stapler-dialogue-speaker {
  display: inline-block;
  font-family: var(--stapler-speaker-font, inherit);
  background: var(--stapler-speaker-bg, #232630);
  color: var(--stapler-speaker-text, #faf6ee);
  border: 2px solid var(--stapler-speaker-border, transparent);
  box-shadow: var(--stapler-speaker-shadow, none);
  font-weight: 700;
  padding: 0.24em 0.9em;
  border-radius: 8px;
  margin-bottom: 0.55em;
  font-size: 0.9em;
  letter-spacing: 0.02em;
}

.stapler-dialogue-box[data-speaker-uppercase='true'] .stapler-dialogue-speaker {
  text-transform: uppercase;
  letter-spacing: 0.04em;
  font-size: 0.88em;
}

.stapler-dialogue-box[data-speaker-layout='floating-tab'] .stapler-dialogue-speaker {
  position: absolute;
  top: 0;
  left: 1.4em;
  transform: translateY(-56%);
  margin-bottom: 0;
  border-radius: 6px;
  padding: 0.26em 1.05em;
  transition: left 0.16s ease, right 0.16s ease, transform 0.16s ease;
}

.stapler-dialogue-box[data-speaker-layout='floating-tab'][data-speaker-slot='right'] .stapler-dialogue-speaker {
  left: auto;
  right: 1.4em;
}

.stapler-dialogue-box[data-speaker-layout='floating-tab'][data-speaker-slot='center'] .stapler-dialogue-speaker {
  left: 50%;
  transform: translate(-50%, -56%);
}

.stapler-dialogue-text {
  line-height: 1.56;
  font-size: 1em;
  min-height: 3.1em;
}

.stapler-dialogue-hint {
  position: absolute;
  right: 1.2em;
  bottom: 0.65em;
  font-size: 0.72em;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--stapler-hint-color, #656a79);
  transition: opacity 0.15s ease;
}

.stapler-pause-backdrop {
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: auto;
  background: var(--stapler-pause-backdrop, rgba(16, 18, 26, 0.72));
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.stapler-pause-panel {
  width: min(640px, 94vw);
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  background: var(--stapler-pause-bg, #1f222d);
  color: var(--stapler-pause-text, #f4f1ea);
  border: var(--stapler-pause-border-width, 1px) solid var(--stapler-pause-border, rgba(255, 255, 255, 0.16));
  border-radius: var(--stapler-pause-radius, 14px);
  padding: 18px 20px;
  gap: 14px;
  box-shadow: var(--stapler-pause-shadow, 0 20px 50px rgba(0, 0, 0, 0.55));
}

.stapler-pause-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stapler-pause-header h2 {
  margin: 0;
}

.stapler-pause-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stapler-pause-subtitle {
  font-size: 0.8em;
  color: var(--stapler-pause-muted, #b7bdcc);
}

.stapler-pause-ledger {
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.05));
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.12));
  border-radius: 9px;
  padding: 8px 12px;
  font-size: 0.85em;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.stapler-pause-tabs {
  display: flex;
  gap: 8px;
  border-bottom: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.12));
  padding-bottom: 10px;
}

.stapler-tab {
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.08));
  color: var(--stapler-pause-muted, #cfd3df);
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 6px 14px;
  font-weight: 600;
  cursor: pointer;
}

.stapler-tab.is-active {
  background: color-mix(in srgb, var(--stapler-accent, #ff864f) 24%, transparent);
  border-color: var(--stapler-accent, rgba(255, 134, 79, 0.65));
  color: var(--stapler-pause-text, #fff4ec);
}

.stapler-pause-body {
  overflow-y: auto;
  padding-right: 4px;
}

.stapler-save-list,
.stapler-settings-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stapler-save-row,
.stapler-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.05));
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.08));
  border-radius: 9px;
  padding: 9px 12px;
}

.stapler-save-slot-name { font-weight: 700; font-size: 0.95em; }
.stapler-save-detail { font-size: 0.8em; color: var(--stapler-pause-muted, #b7bdcc); }
.stapler-save-actions,
.stapler-audio-control { display: flex; align-items: center; gap: 6px; }

.stapler-btn {
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.11));
  color: var(--stapler-pause-text, #f7f5f0);
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.2));
  border-radius: 7px;
  padding: 5px 11px;
  font-size: 0.85em;
  font-weight: 600;
  cursor: pointer;
}

.stapler-btn:hover:not(:disabled) { filter: brightness(1.1); }
.stapler-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.stapler-btn-primary {
  background: var(--stapler-pause-primary-bg, #e87245);
  border-color: var(--stapler-accent, #f38c63);
  color: var(--stapler-pause-primary-text, #fff);
}
.stapler-btn-primary:hover:not(:disabled) { filter: brightness(1.08); }
.stapler-btn-danger { border-color: rgba(220, 80, 70, 0.55); color: #e25f5f; }

.stapler-select {
  background: var(--stapler-pause-card-bg, #2b2f3d);
  color: var(--stapler-pause-text, #f5f5f5);
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.22));
  border-radius: 7px;
  padding: 5px 10px;
}

/* Simulation HUD & Modals */
.stapler-sim-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
}

.stapler-sim-status {
  position: absolute;
  top: 14px;
  left: 14px;
  pointer-events: auto;
  width: min(310px, 88vw);
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: 12px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
}

.stapler-sim-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.stapler-sim-small {
  font-size: 0.78em;
  color: var(--stapler-pause-muted, #c9c3b8);
}

.stapler-sim-badge {
  font-weight: 700;
  font-size: 0.88em;
}

.stapler-sim-clock {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  font-size: 0.86em;
}

.stapler-sim-clock.is-dusk {
  color: #e67e22;
}

.stapler-sim-money {
  font-weight: 800;
  font-size: 1.05em;
  color: var(--stapler-accent, #f2a93b);
}

.stapler-sim-quota {
  font-size: 0.8em;
  color: var(--stapler-pause-muted, #cfc8bc);
}

.stapler-sim-bag {
  font-size: 0.78em;
  padding-top: 2px;
  border-top: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.12));
}

.stapler-sim-bar-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.22);
  overflow: hidden;
}

.stapler-sim-bar-fill {
  height: 100%;
  transition: width 0.15s ease;
}

.stapler-sim-bar-fill.is-day { background: #64b5f6; }
.stapler-sim-bar-fill.is-dusk { background: #ef8334; }
.stapler-sim-bar-fill.is-stamina { background: #6bbf59; }

.stapler-sim-hotbar {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  pointer-events: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  max-width: 96vw;
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: 12px;
  padding: 7px 10px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.38);
}

.stapler-sim-tool-btn,
.stapler-sim-action-btn {
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.08));
  color: var(--stapler-pause-text, #f4efe6);
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.18));
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 0.78em;
  font-weight: 700;
  cursor: pointer;
}

.stapler-sim-tool-btn.is-active,
.stapler-sim-action-btn.is-active {
  background: var(--stapler-pause-primary-bg, #d97a38);
  color: var(--stapler-pause-primary-text, #fff);
  border-color: var(--stapler-accent, #f2a93b);
}

.stapler-sim-sep {
  width: 1px;
  height: 22px;
  background: var(--stapler-pause-card-border, rgba(255, 255, 255, 0.2));
  margin: 0 2px;
}

.stapler-sim-toast {
  position: absolute;
  left: 50%;
  bottom: 72px;
  transform: translateX(-50%);
  background: var(--stapler-pause-bg, rgba(24, 24, 28, 0.94));
  color: var(--stapler-pause-text, #fff);
  border: 1px solid var(--stapler-accent, #f2a93b);
  border-radius: 999px;
  padding: 5px 14px;
  font-size: 0.82em;
  font-weight: 700;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
}

.stapler-sim-modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 8;
  pointer-events: auto;
  background: var(--stapler-pause-backdrop, rgba(16, 18, 26, 0.65));
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.stapler-sim-modal {
  width: min(560px, 94vw);
  max-height: 84vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--stapler-pause-bg, #1f222d);
  color: var(--stapler-pause-text, #f4f1ea);
  border: var(--stapler-pause-border-width, 2px) solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: var(--stapler-pause-radius, 14px);
  padding: 18px 20px;
  box-shadow: var(--stapler-pause-shadow, 0 20px 50px rgba(0, 0, 0, 0.55));
}

.stapler-sim-modal-sub {
  font-size: 0.84em;
  color: var(--stapler-pause-muted, #c5c9d4);
}

.stapler-sim-modal-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stapler-sim-modal-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.06));
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.14));
  border-radius: 9px;
  padding: 10px 12px;
}

.stapler-sim-modal-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stapler-sim-modal-name {
  font-weight: 700;
  font-size: 0.94em;
}

.stapler-sim-modal-detail {
  font-size: 0.8em;
  color: var(--stapler-pause-muted, #b7bdcc);
}

.stapler-sim-modal-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.stapler-sim-modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-weight: 700;
  font-size: 0.88em;
  padding-top: 6px;
  border-top: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.14));
}

.stapler-sim-mvp-banner {
  background: color-mix(in srgb, #53a64b 22%, var(--stapler-pause-card-bg, transparent));
  border: 2px solid #53a64b;
  border-radius: 9px;
  padding: 10px 12px;
  font-weight: 800;
  font-size: 0.92em;
  text-align: center;
}

.stapler-loading-overlay {
  position: absolute;
  inset: 0;
  z-index: 15;
  pointer-events: auto;
  background: #171922;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #f3efe6;
}

.stapler-dev-hud {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  padding: 16px;
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
}

.stapler-dev-hud-card {
  pointer-events: auto;
  background: rgba(24, 26, 34, 0.84);
  backdrop-filter: blur(8px);
  color: #f3f1ec;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 360px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
}

.stapler-dev-hud-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.stapler-dev-hud-sub {
  font-size: 12px;
  color: #c5c9d4;
}

.stapler-dev-hud-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stapler-dev-hud-controls button {
  background: rgba(255, 255, 255, 0.1);
  color: #f5f5f5;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 7px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.stapler-dev-hud-controls button:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.4);
}

.stapler-dev-hud-stats {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: #9ee0b8;
}

.stapler-loading-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.stapler-loading-spinner {
  width: 34px;
  height: 34px;
  border: 3px solid rgba(255, 255, 255, 0.18);
  border-top-color: #f08354;
  border-radius: 50%;
  animation: stapler-spin 0.85s linear infinite;
}

@keyframes stapler-spin {
  to { transform: rotate(360deg); }
}

/* --- Hierarchical Menu Stack & Confirmations --- */
.stapler-pause-panel.is-compact {
  width: min(340px, 90vw);
}

.stapler-pause-header.is-centered {
  justify-content: center;
  text-align: center;
}

.stapler-menu-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stapler-menu-item {
  position: relative;
  width: 100%;
  padding: 10px 26px;
  font-size: 0.92em;
  font-weight: 800;
  text-align: center;
  letter-spacing: 0.03em;
}

.stapler-menu-item.is-focused {
  outline: none;
  border-color: var(--stapler-accent, #d97b29);
  filter: brightness(1.04);
}

.stapler-menu-item.is-focused::before,
.stapler-menu-item.is-focused::after {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  font-size: 0.72em;
  color: var(--stapler-accent, #d97b29);
  pointer-events: none;
}

.stapler-menu-item.is-focused::before {
  content: '▶';
  left: 10px;
}

.stapler-menu-item.is-focused::after {
  content: '◀';
  right: 10px;
}

.stapler-menu-item.stapler-btn-primary.is-focused::before,
.stapler-menu-item.stapler-btn-primary.is-focused::after {
  color: #ffe885;
}

.stapler-pause-confirm-msg {
  font-size: 0.9em;
  line-height: 1.45;
  padding: 10px 12px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.06));
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.14));
  border-radius: 8px;
}

.stapler-pause-confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

/* --- Title Screen Overlay --- */
.stapler-title-overlay {
  position: absolute;
  inset: 0;
  z-index: 12;
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stapler-title-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    ellipse at center,
    rgba(22, 18, 12, 0.12) 0%,
    rgba(16, 13, 9, 0.56) 100%
  );
}

.stapler-title-bg-img {
  width: 100%;
  height: 100%;
  display: block;
}

.stapler-title-content {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: clamp(22px, 5vh, 56px) 20px clamp(16px, 3vh, 28px);
  box-sizing: border-box;
}

.stapler-title-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  max-width: 92vw;
  margin-top: clamp(4px, 1.5vh, 16px);
}

.stapler-title-logo {
  max-width: min(560px, 88vw);
  max-height: 180px;
  object-fit: contain;
}

.stapler-title-logo.is-pixel-art {
  image-rendering: pixelated;
}

.stapler-title-heading {
  margin: 0;
  font-family: var(--stapler-title-font, 'Trebuchet MS', 'Verdana', system-ui, sans-serif);
  font-size: clamp(2.9rem, 7.2vw, 5.4rem);
  line-height: 1.0;
  font-weight: 900;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #fff8e7;
  text-shadow:
    -3px -3px 0 #3b2412,
    3px -3px 0 #3b2412,
    -3px 3px 0 #3b2412,
    3px 3px 0 #3b2412,
    0 6px 0 #26160a,
    0 14px 28px rgba(0, 0, 0, 0.55);
}

.stapler-title-subtitle {
  font-size: 0.92em;
  font-weight: 700;
  color: #f6ecd8;
  background: rgba(34, 22, 12, 0.68);
  border: 1px solid rgba(255, 232, 190, 0.35);
  padding: 5px 14px;
  border-radius: 6px;
}

.stapler-title-subtitle.is-splash {
  align-self: flex-end;
  margin-top: -14px;
  margin-right: clamp(-14px, 0.8vw, 8px);
  background: transparent;
  border: none;
  padding: 2px 6px;
  font-family: var(--stapler-title-font, 'Trebuchet MS', 'Verdana', system-ui, sans-serif);
  font-size: clamp(1rem, 2.0vw, 1.42rem);
  font-weight: 900;
  letter-spacing: 0.01em;
  color: #ffe44d;
  text-shadow:
    2px 2px 0 #3b2412,
    -2px -2px 0 #3b2412,
    2px -2px 0 #3b2412,
    -2px 2px 0 #3b2412,
    0 5px 12px rgba(0, 0, 0, 0.5);
  transform-origin: center;
  animation: stapler-splash-pulse 1.5s ease-in-out infinite;
}

@keyframes stapler-splash-pulse {
  0%, 100% { transform: rotate(-6deg) scale(1); }
  50% { transform: rotate(-6deg) scale(1.07); }
}

.stapler-title-panel {
  width: min(320px, 90vw);
  max-height: 62vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: var(--stapler-pause-border-width, 2px) solid var(--stapler-pause-border, rgba(255, 255, 255, 0.25));
  border-radius: var(--stapler-pause-radius, 12px);
  padding: 16px 18px;
  box-shadow: var(--stapler-pause-shadow, 0 18px 44px rgba(0, 0, 0, 0.52));
}

.stapler-title-panel.is-subview {
  width: min(540px, 92vw);
}

.stapler-credits-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stapler-credits-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 9px 12px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.06));
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.14));
  border-radius: 6px;
}

.stapler-credits-name {
  font-size: 0.94em;
  font-weight: 800;
  text-align: left;
}

.stapler-credits-role {
  font-size: 0.8em;
  color: var(--stapler-pause-muted, #b7bdcc);
  font-weight: 600;
  text-align: left;
}

.stapler-title-footer {
  font-size: 0.74em;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: rgba(255, 248, 232, 0.85);
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.75);
}

/* --- Top-Icons Simulation HUD Layout --- */
.stapler-sim-hud.is-layout-top_icons .stapler-sim-status {
  top: 12px;
  left: 12px;
  padding: 7px 10px;
  min-width: 224px;
}

.stapler-sim-clock-card {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stapler-sim-dial-box {
  width: 58px;
  height: 36px;
  flex-shrink: 0;
  background: #2f1f12;
  border: 2px solid var(--stapler-pause-border, #7a4e28);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.stapler-sim-dial-svg {
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}

.stapler-sim-clock-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stapler-sim-phase {
  font-size: 0.74em;
  font-weight: 800;
  color: var(--stapler-pause-muted, #735538);
  text-transform: uppercase;
}

.stapler-sim-phase.is-dusk {
  color: #c75b12;
}

.stapler-sim-stam-inline {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 104px;
}

.stapler-sim-stam-inline .stapler-sim-bar-track {
  flex: 1;
  min-width: 46px;
}

.stapler-sim-hud.is-layout-top_icons .stapler-sim-hotbar {
  top: 12px;
  bottom: auto;
  left: auto;
  right: 12px;
  transform: none;
  padding: 6px 8px;
  gap: 5px;
}

.stapler-sim-hud.is-layout-top_icons .stapler-sim-toast {
  top: 86px;
  bottom: auto;
}

.stapler-sim-icon-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 52px;
  padding: 5px 6px 4px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.08));
  color: var(--stapler-pause-text, #3b2818);
  border: 2px solid var(--stapler-pause-card-border, rgba(122, 78, 40, 0.55));
  cursor: pointer;
  font-family: inherit;
}

.stapler-sim-icon-btn.is-active {
  background: var(--stapler-pause-primary-bg, #4d8a3f);
  color: var(--stapler-pause-primary-text, #fffdf7);
  border-color: var(--stapler-accent, #d97b29);
}

.stapler-sim-icon-art {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stapler-sim-icon-art svg {
  width: 24px;
  height: 24px;
  image-rendering: pixelated;
}

.stapler-sim-icon-label {
  font-size: 0.62em;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.02em;
}

.stapler-sim-icon-key {
  position: absolute;
  top: 2px;
  left: 3px;
  font-size: 0.54em;
  font-weight: 800;
  opacity: 0.72;
  line-height: 1;
}

.stapler-sim-icon-badge {
  position: absolute;
  top: 2px;
  right: 3px;
  font-size: 0.58em;
  font-weight: 900;
  padding: 1px 3px;
  background: rgba(34, 22, 12, 0.85);
  color: #fff6dc;
  line-height: 1;
}

/* --- Declarative Pixel-Art UI Mode (uiTheme.pixelArtUi: true) --- */
.stapler-ui-root[data-pixel-art='true'] {
  font-family: var(--stapler-font-family, 'Courier New', ui-monospace, monospace);
  image-rendering: pixelated;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-pause-panel,
.stapler-ui-root[data-pixel-art='true'] .stapler-title-panel,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-status,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-hotbar,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-modal {
  border-radius: 0;
  border-width: 3px;
  border-style: solid;
  box-shadow:
    inset 0 0 0 2px var(--stapler-pause-card-border, #b89563),
    0 0 0 3px #2b1a0e,
    6px 6px 0 0 rgba(20, 12, 6, 0.62);
}

.stapler-ui-root[data-pixel-art='true'] .stapler-btn,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-icon-btn,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-tool-btn,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-action-btn,
.stapler-ui-root[data-pixel-art='true'] .stapler-select {
  border-radius: 0;
  border-width: 2px;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.35),
    inset 0 -2px 0 rgba(0, 0, 0, 0.22),
    3px 3px 0 0 rgba(26, 16, 8, 0.48);
  transition: transform 0.05s steps(2);
}

.stapler-ui-root[data-pixel-art='true'] .stapler-pause-panel,
.stapler-ui-root[data-pixel-art='true'] .stapler-title-panel {
  background-image:
    linear-gradient(var(--stapler-pause-border, #7a4e28), var(--stapler-pause-border, #7a4e28)),
    linear-gradient(var(--stapler-pause-border, #7a4e28), var(--stapler-pause-border, #7a4e28)),
    linear-gradient(var(--stapler-pause-border, #7a4e28), var(--stapler-pause-border, #7a4e28)),
    linear-gradient(var(--stapler-pause-border, #7a4e28), var(--stapler-pause-border, #7a4e28));
  background-size: 5px 5px;
  background-repeat: no-repeat;
  background-position:
    top 5px left 5px,
    top 5px right 5px,
    bottom 5px left 5px,
    bottom 5px right 5px;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-btn:disabled {
  opacity: 1;
  background: color-mix(in srgb, var(--stapler-pause-card-bg, #ead8b6) 76%, #7a5c3c);
  color: var(--stapler-pause-muted, #735538);
  border-color: var(--stapler-pause-card-border, #b89563);
  box-shadow: inset 0 2px 0 rgba(0, 0, 0, 0.14);
  cursor: default;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-btn:active:not(:disabled),
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-icon-btn:active {
  transform: translate(2px, 2px);
  box-shadow:
    inset 0 2px 0 rgba(0, 0, 0, 0.22),
    1px 1px 0 0 rgba(26, 16, 8, 0.45);
}

.stapler-ui-root[data-pixel-art='true'] .stapler-save-row,
.stapler-ui-root[data-pixel-art='true'] .stapler-setting-row,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-modal-row,
.stapler-ui-root[data-pixel-art='true'] .stapler-credits-row,
.stapler-ui-root[data-pixel-art='true'] .stapler-pause-confirm-msg,
.stapler-ui-root[data-pixel-art='true'] .stapler-pause-ledger,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-bar-track,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-toast,
.stapler-ui-root[data-pixel-art='true'] .stapler-interact-prompt,
.stapler-ui-root[data-pixel-art='true'] .stapler-title-subtitle {
  border-radius: 0;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-interact-prompt,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-toast {
  background: var(--stapler-pause-bg, #f6ecd8);
  color: var(--stapler-pause-text, #3b2818);
  border: 3px solid var(--stapler-pause-border, #7a4e28);
  box-shadow:
    0 0 0 2px #2b1a0e,
    4px 4px 0 0 rgba(20, 12, 6, 0.55);
}
`;
  document.head.appendChild(style);
}
