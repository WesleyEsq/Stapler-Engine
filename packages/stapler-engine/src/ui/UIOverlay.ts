import type {
  CgAssetSpec,
  EngineMode,
  SplashConfig,
  TitleScreenConfig,
  UiFontFaceConfig,
  UiNineSliceSpec,
  UiThemeConfig,
} from '../types/contracts';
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
import { SplashView } from './SplashView';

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
  splash?: {
    config: SplashConfig;
    onUnlockRequested?: () => void;
    onCompleted?: () => void;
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
const FONT_STYLE_TAG_ID = 'stapler-engine-ui-fonts';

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
  readonly splash: SplashView | null;
  readonly dialogue: DialogueView;
  readonly pauseMenu: PauseMenuView;
  readonly loading: LoadingView;
  private readonly container: HTMLElement;
  private readonly promptEl: HTMLDivElement;

  constructor(options: UIOverlayOptions) {
    ensureDefaultStyles();
    this.container = options.container;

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
          clockPlacement: options.theme?.simHudClockPlacement,
          idleClockDelaySec: options.theme?.simHudIdleClockDelaySec,
          showBarValues: options.theme?.simHudShowBarValues,
          showUtilityDock: options.theme?.simHudUtilityDock !== false,
          sprites: options.theme?.sprites,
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

    this.splash = options.splash
      ? new SplashView({
          parent: this.root,
          i18n: options.i18n,
          config: options.splash.config,
          onUnlockRequested: options.splash.onUnlockRequested,
          onCompleted: options.splash.onCompleted,
        })
      : null;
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

    if (theme.fontFaces && theme.fontFaces.length > 0) {
      ensureThemeFonts(theme.fontFaces);
    }

    const applyNineSlice = (
      token: string,
      dataAttr: string,
      spec: UiNineSliceSpec | undefined,
    ): void => {
      if (!spec) {
        delete this.root.dataset[dataAttr];
        return;
      }
      const [t, r, b, l] = Array.isArray(spec.slice)
        ? spec.slice
        : [spec.slice, spec.slice, spec.slice, spec.slice];
      const scale = spec.scale ?? 3;
      this.root.dataset[dataAttr] = 'true';
      setVar(`--stapler-9s-${token}-src`, `url("${spec.url}")`);
      setVar(`--stapler-9s-${token}-slice`, `${t} ${r} ${b} ${l} fill`);
      setVar(
        `--stapler-9s-${token}-width`,
        `${Math.round(t * scale)}px ${Math.round(r * scale)}px ${Math.round(b * scale)}px ${Math.round(l * scale)}px`,
      );
    };

    const sprites = theme.sprites;
    applyNineSlice('panel', 'spritePanel', sprites?.panel);
    applyNineSlice('card', 'spriteCard', sprites?.card);
    applyNineSlice('btn', 'spriteButton', sprites?.button);
    applyNineSlice('btn-pressed', 'spriteButtonPressed', sprites?.buttonPressed);
    applyNineSlice('btn-primary', 'spriteButtonPrimary', sprites?.buttonPrimary);
    applyNineSlice('slot', 'spriteSlot', sprites?.slot);
    applyNineSlice('slot-active', 'spriteSlotActive', sprites?.slotActive);
    applyNineSlice('dialogue', 'spriteDialogueBox', sprites?.dialogueBox);
    applyNineSlice('hud-dial', 'spriteHudDial', sprites?.hudDialFrame);
    applyNineSlice('stamina-track', 'spriteStaminaTrack', sprites?.staminaBar?.track);
    applyNineSlice('stamina-fill', 'spriteStaminaFill', sprites?.staminaBar?.fill);
    applyNineSlice('health-track', 'spriteHealthTrack', sprites?.healthBar?.track);
    applyNineSlice('health-fill', 'spriteHealthFill', sprites?.healthBar?.fill);

    if (sprites?.cursor) {
      const [hx, hy] = sprites.cursor.hotspot ?? [0, 0];
      const cursorAuto = `url("${sprites.cursor.url}") ${hx} ${hy}, auto`;
      const cursorPointer = `url("${sprites.cursor.url}") ${hx} ${hy}, pointer`;
      this.container.style.cursor = cursorAuto;
      this.root.dataset.spriteCursor = 'true';
      setVar('--stapler-cursor-auto', cursorAuto);
      setVar('--stapler-cursor-pointer', cursorPointer);
    } else {
      this.container.style.cursor = '';
      delete this.root.dataset.spriteCursor;
    }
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
    this.container.style.cursor = '';
    this.simulationHud?.dispose();
    this.root.remove();
  }
}

function inferFontFormat(url: string): string {
  const lower = url.toLowerCase();
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.woff')) return 'woff';
  if (lower.endsWith('.otf')) return 'opentype';
  return 'truetype';
}

function ensureThemeFonts(fontFaces: readonly UiFontFaceConfig[]): void {
  if (typeof document === 'undefined') return;
  let style = document.getElementById(FONT_STYLE_TAG_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = FONT_STYLE_TAG_ID;
    document.head.appendChild(style);
  }
  const rules = fontFaces.map((ff) => {
    const safeFamily = ff.family.replace(/'/g, "\\'");
    const safeUrl = ff.url.replace(/"/g, '\\"');
    const fmt = inferFontFormat(ff.url);
    const weight = ff.weight ? `\n  font-weight: ${ff.weight};` : '';
    return `@font-face {\n  font-family: '${safeFamily}';\n  src: url("${safeUrl}") format('${fmt}');${weight}\n  font-display: swap;\n}`;
  });
  style.textContent = rules.join('\n');
}

function ensureDefaultStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_TAG_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_TAG_ID;
  style.textContent = `
.stapler-ui-root,
.stapler-ui-root * {
  user-select: none;
  -webkit-user-select: none;
  -webkit-user-drag: none;
  -webkit-touch-callout: none;
}

.stapler-ui-root input:not([type='range']),
.stapler-ui-root textarea {
  user-select: text;
  -webkit-user-select: text;
}

.stapler-ui-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  font-family: var(--stapler-font-family, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
  /* Uses rem + gentle vw so browser zoom (Ctrl + / -) scales UI naturally instead of fighting viewport width */
  font-size: clamp(1rem, 0.9rem + 0.3vw, 1.35rem);
}

.stapler-ui-root button,
.stapler-ui-root input,
.stapler-ui-root select,
.stapler-ui-root textarea {
  font-family: inherit;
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
  font-family: var(--stapler-speaker-font, var(--stapler-title-font, inherit));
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
  width: clamp(480px, 66vw, 720px);
  max-width: 94vw;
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

.stapler-pause-header h2,
.stapler-sim-modal h2,
.stapler-sim-modal h3 {
  margin: 0;
  font-family: var(--stapler-title-font, inherit);
  letter-spacing: 0.02em;
  line-height: 1.2;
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
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.stapler-save-list,
.stapler-settings-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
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

.stapler-sim-top-left {
  position: absolute;
  top: 14px;
  left: 14px;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  pointer-events: none;
}

.stapler-sim-bottom-left {
  position: absolute;
  bottom: 14px;
  left: 14px;
  z-index: 4;
  pointer-events: none;
  opacity: 0;
  transform: translateY(12px) scale(0.96);
  transition: opacity 0.28s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.stapler-sim-bottom-left.is-idle-visible,
.stapler-sim-hud.is-clock-bottom_left .stapler-sim-bottom-left {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

.stapler-sim-hud.is-clock-bottom_left .stapler-sim-bottom-left {
  transition: none;
}

.stapler-sim-bottom-left:not(.is-idle-visible) .stapler-sim-status-main,
.stapler-sim-bottom-left:not(.is-idle-visible) .stapler-sim-clock-btn {
  pointer-events: none;
}

.stapler-sim-status {
  position: relative;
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
  font-family: var(--stapler-title-font, inherit);
  font-weight: 800;
  font-size: 1.08em;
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
.stapler-sim-bar-fill.is-health { background: #d96b6b; }

.stapler-sim-hotbar-wrap {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  max-width: 96vw;
}

.stapler-sim-active-item {
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.25));
  border-radius: 6px;
  padding: 2px 10px;
  font-size: 0.74em;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
  opacity: 1;
  transform: translateY(0);
  transition: opacity 0.28s ease, transform 0.28s ease;
}

.stapler-sim-active-item.is-fading {
  opacity: 0;
  transform: translateY(4px);
}

.stapler-sim-hotbar {
  position: relative;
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
  width: clamp(480px, 64vw, 700px);
  max-width: 94vw;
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
  width: clamp(360px, 44vw, 480px);
  max-width: 92vw;
}

.stapler-pause-header.is-centered {
  justify-content: center;
  text-align: center;
}

.stapler-menu-stack {
  display: flex;
  flex-direction: column;
  gap: clamp(7px, 1.1vh, 14px);
}

.stapler-menu-item {
  position: relative;
  width: 100%;
  padding: clamp(8px, 1.25vh, 15px) 38px;
  font-size: 1.05em;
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
  font-size: 0.85em;
  color: var(--stapler-accent, #d97b29);
  pointer-events: none;
}

.stapler-menu-item.is-focused::before {
  content: '▶';
  left: 14px;
}

.stapler-menu-item.is-focused::after {
  content: '◀';
  right: 14px;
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

.stapler-title-overlay.is-press-start {
  cursor: pointer;
}

.stapler-title-press-start {
  margin-block: auto;
  padding: clamp(10px, 1.4vh, 14px) clamp(20px, 2.8vw, 32px);
  border-radius: 999px;
  border: 2px solid rgba(255, 240, 200, 0.52);
  background: rgba(24, 17, 11, 0.72);
  color: #fff6dc;
  font-family: var(--stapler-title-font, inherit);
  font-size: clamp(0.96rem, 1.5vw, 1.18rem);
  font-weight: 700;
  letter-spacing: 0.05em;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.75);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  cursor: pointer;
  animation: staplerPressStartPulse 1.9s ease-in-out infinite;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-title-press-start {
  border-radius: 0;
  border-width: 3px;
  border-color: #90625d;
  background: rgba(59, 36, 22, 0.88);
  color: #fff3d2;
  box-shadow: 0 6px 0 rgba(24, 14, 8, 0.48);
}

@keyframes staplerPressStartPulse {
  0%,
  100% {
    opacity: 0.78;
    transform: translateY(0) scale(1);
  }
  50% {
    opacity: 1;
    transform: translateY(-2px) scale(1.03);
  }
}

@keyframes staplerTitlePanelReveal {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.stapler-title-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(to bottom, rgba(20, 14, 8, 0.26) 0%, transparent 34%),
    radial-gradient(
      ellipse at center,
      rgba(22, 18, 12, 0.08) 0%,
      rgba(16, 13, 9, 0.52) 100%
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
  justify-content: flex-start;
  gap: clamp(10px, 1.8vh, 22px);
  padding: clamp(10px, 1.8vh, 24px) 24px clamp(52px, 6.8vh, 76px);
  box-sizing: border-box;
}

.stapler-title-hero {
  position: relative;
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: clamp(6px, 1.2vh, 14px);
  max-width: 94vw;
  margin-top: 0;
}

.stapler-title-logo {
  width: clamp(320px, 44vw, 440px);
  height: auto;
  max-width: 92vw;
  max-height: clamp(185px, 32vh, 275px);
  object-fit: contain;
  filter: drop-shadow(0 12px 24px rgba(16, 9, 4, 0.52));
}

.stapler-title-content.is-subview .stapler-title-hero {
  display: none;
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
  max-height: 80px;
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
  width: clamp(330px, 40vw, 430px);
  max-width: 92vw;
  flex: 0 1 auto;
  min-height: 0;
  margin-block: auto;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: var(--stapler-pause-border-width, 2px) solid var(--stapler-pause-border, rgba(255, 255, 255, 0.25));
  border-radius: var(--stapler-pause-radius, 12px);
  padding: clamp(10px, 1.5vh, 18px) clamp(14px, 1.8vw, 20px);
  box-shadow: var(--stapler-pause-shadow, 0 18px 44px rgba(0, 0, 0, 0.52));
}

.stapler-title-panel.is-subview {
  max-height: 100%;
}

.stapler-title-panel.is-revealing {
  animation: staplerTitlePanelReveal 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.stapler-title-panel .stapler-audio-control input[type='range'] {
  width: clamp(82px, 11vw, 124px);
}

.stapler-title-panel .stapler-save-meta {
  min-width: 0;
}

.stapler-credits-groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.stapler-credits-group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 10px 12px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.06));
  border: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.14));
  border-radius: 6px;
}

.stapler-credits-category {
  margin: 0;
  font-family: var(--stapler-title-font, inherit);
  font-size: 0.92em;
  font-weight: 800;
  letter-spacing: 0.03em;
  color: var(--stapler-pause-text, #f4efe6);
  padding-bottom: 4px;
  border-bottom: 1px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.18));
}

.stapler-credits-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stapler-credits-item {
  font-size: 0.86em;
  line-height: 1.35;
  text-align: left;
}

.stapler-credits-name {
  font-weight: 800;
}

.stapler-credits-sep {
  color: var(--stapler-pause-muted, #b7bdcc);
}

.stapler-credits-role {
  color: var(--stapler-pause-muted, #b7bdcc);
  font-weight: 600;
}

.stapler-title-footer {
  position: absolute;
  bottom: clamp(12px, 2.2vh, 24px);
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 0.8em;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: rgba(255, 248, 232, 0.88);
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.75);
}

/* --- Top-Icons & Bottom-Hotbar Simulation HUD Layouts --- */
.stapler-sim-hud.is-layout-top_icons .stapler-sim-status,
.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-status {
  width: auto;
  min-width: 0;
  padding: 0;
  background: transparent;
  border: none;
  box-shadow: none;
  gap: 0;
  align-items: flex-start;
  pointer-events: none;
}

.stapler-sim-status-main {
  pointer-events: auto;
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: 12px;
  padding: 8px 12px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
}

.stapler-sim-status-main.is-compact-square,
.stapler-sim-status-main.is-big-clock {
  padding: 10px 14px;
  min-width: 128px;
  min-height: 92px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.stapler-sim-status-main.is-ac-clock {
  padding: 6px 11px;
  min-width: 136px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.stapler-sim-status-main.is-simple-clock {
  padding: 6px 12px;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.stapler-sim-status-main.is-ac-clock .stapler-sim-clock-btn,
.stapler-sim-status-main.is-simple-clock .stapler-sim-clock-btn {
  gap: 3px;
}

.stapler-sim-ac-time-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
}

.stapler-sim-ac-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.stapler-sim-ac-icon svg {
  width: 100%;
  height: 100%;
  display: block;
  image-rendering: pixelated;
}

.stapler-sim-ac-time {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
}

.stapler-sim-ac-hm {
  font-size: 1.24em;
  font-weight: 900;
  letter-spacing: 0.01em;
}

.stapler-sim-ac-period {
  font-size: 0.62em;
  font-weight: 900;
  letter-spacing: 0.04em;
  opacity: 0.85;
}

.stapler-sim-ac-divider {
  width: 100%;
  height: 2px;
  background: rgba(144, 98, 93, 0.28);
  margin: 1px 0;
}

.stapler-sim-ac-date-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  font-size: 0.6em;
  font-weight: 800;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.stapler-sim-ac-date {
  opacity: 0.88;
}

.stapler-sim-ac-phase {
  color: var(--stapler-pause-muted, #6b4731);
  opacity: 0.95;
}

.stapler-sim-ac-phase.is-dusk {
  color: #8f2d1f;
}

.stapler-sim-clock-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  background: transparent;
  border: none;
  padding: 0;
  margin: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: center;
  transition: transform 0.12s ease, filter 0.12s ease;
}

.stapler-sim-clock-btn:hover {
  filter: brightness(1.05);
  transform: translateY(-1px);
}

.stapler-sim-clock-btn.is-paused {
  opacity: 0.75;
}

.stapler-sim-big-time {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
}

.stapler-sim-big-hm {
  font-size: 1.72em;
  font-weight: 900;
  letter-spacing: 0.02em;
}

.stapler-sim-big-period {
  font-size: 0.78em;
  font-weight: 900;
  letter-spacing: 0.04em;
  opacity: 0.88;
}

.stapler-sim-big-date {
  font-size: 0.72em;
  font-weight: 800;
  letter-spacing: 0.04em;
  opacity: 0.82;
  white-space: nowrap;
}

.stapler-sim-left-sidebar {
  position: absolute;
  top: 138px;
  left: 14px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  pointer-events: none;
  z-index: 4;
}

.stapler-sim-sidebar-btn {
  position: relative;
  pointer-events: auto;
  width: 52px;
  height: 52px;
  padding: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--stapler-pause-card-bg, rgba(36, 30, 24, 0.94));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: 10px;
  cursor: pointer;
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.3);
  transition: transform 0.1s ease, filter 0.1s ease;
}

.stapler-sim-sidebar-btn:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.stapler-sim-sidebar-btn.is-active {
  background: var(--stapler-pause-primary-bg, #689b3e);
  color: var(--stapler-pause-primary-text, #fffdf7);
  border-color: var(--stapler-accent, #d97b29);
}

.stapler-sim-sidebar-icon {
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.stapler-sim-sidebar-icon img,
.stapler-sim-sidebar-icon svg {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.stapler-sim-sidebar-icon img.is-pixel-art {
  image-rendering: pixelated;
}

.stapler-sim-sidebar-key {
  position: absolute;
  top: -6px;
  left: -6px;
  background: #3b2416;
  color: #fff6dc;
  border: 1px solid rgba(255, 232, 180, 0.45);
  padding: 2px 5px;
  font-size: 0.56em;
  font-weight: 800;
  line-height: 1;
  z-index: 1;
}

.stapler-sim-clock-card {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stapler-sim-dial-box {
  width: 96px;
  height: 68px;
  flex-shrink: 0;
  background: #2f1f12;
  border: 2px solid var(--stapler-pause-border, #7a4e28);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-sizing: border-box;
}

.stapler-sim-status-main.is-compact-square .stapler-sim-dial-box {
  width: 118px;
  height: 74px;
}

.stapler-sim-clock-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 1px 2px 0;
  font-size: 0.64em;
  font-weight: 800;
  line-height: 1.15;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  color: var(--stapler-pause-text, #f4efe6);
}

.stapler-sim-clock-strip.is-paused {
  opacity: 0.72;
}

.stapler-sim-clock-date {
  opacity: 0.92;
}

.stapler-sim-clock-time {
  font-weight: 900;
}

.stapler-sim-dial-svg {
  width: 100%;
  height: 100%;
  display: block;
  image-rendering: pixelated;
}

.stapler-sim-clock-meta {
  flex: 0 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 5px;
  padding-right: 4px;
}

.stapler-sim-clock-meta .stapler-sim-badge {
  font-size: 0.78em;
  font-weight: 800;
  white-space: nowrap;
}

.stapler-sim-cal-row {
  gap: 10px;
}

.stapler-sim-phase {
  font-size: 0.56em;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 6px;
  border: 2px solid #90625d;
  background: #f5e6c4;
  color: #5a381e;
  line-height: 1.15;
  white-space: nowrap;
}

.stapler-sim-phase.is-morning {
  background: #fff3c4;
  border-color: #a67747;
  color: #5c3a16;
}

.stapler-sim-phase.is-afternoon {
  background: #ffe09e;
  border-color: #a86b32;
  color: #5e3210;
}

.stapler-sim-phase.is-dusk {
  background: #f2c3ad;
  border-color: #8f4739;
  color: #6b2419;
}

.stapler-sim-phase.is-paused {
  background: #e4d4bd;
  border-color: #7d6658;
  color: #4f3d33;
}

.stapler-sim-stam-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

.stapler-sim-stam-icon {
  width: 24px;
  height: 23px;
  object-fit: contain;
  flex-shrink: 0;
  image-rendering: pixelated;
  display: block;
}

.stapler-sim-stamina-bar {
  position: relative;
  flex: 1;
  min-width: 112px;
  height: 22px;
  box-sizing: border-box;
  background: #4e5953;
  border: 2px solid #2b1a0e;
}

.stapler-sim-stamina-fill-clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.stapler-sim-stamina-fill {
  height: 100%;
  min-width: 0;
  background: #8cc454;
  transition: width 0.16s ease, filter 0.2s ease;
  box-sizing: border-box;
}

.stapler-sim-stamina-fill.is-health {
  background: #d97575;
}

.stapler-sim-stamina-fill.is-empty {
  opacity: 0;
}

.stapler-sim-stamina-fill.is-stamina.is-low {
  filter: hue-rotate(-36deg) saturate(1.18) brightness(1.04);
}

.stapler-sim-stamina-fill.is-stamina.is-critical {
  filter: hue-rotate(-68deg) saturate(1.35) brightness(0.98);
}

.stapler-sim-stamina-fill.is-health.is-low {
  filter: saturate(1.12);
}

.stapler-sim-stamina-fill.is-health.is-critical {
  filter: saturate(1.3) brightness(0.95);
}

.stapler-sim-stam-val {
  font-size: 0.72em;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--stapler-pause-text, #3b2416);
  white-space: nowrap;
  min-width: 56px;
  text-align: right;
}

.stapler-sim-stam-val.is-low {
  color: #9c4a12;
}

.stapler-sim-stam-val.is-critical,
.stapler-sim-stam-val.is-empty {
  color: #a12c20;
}

.stapler-sim-hang-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding-left: 10px;
  pointer-events: none;
}

.stapler-sim-hang-row.is-centered {
  width: 100%;
  justify-content: center;
  padding-left: 0;
}

.stapler-sim-hang-wrap {
  display: inline-flex;
  flex-direction: column;
  align-items: stretch;
  width: max-content;
  margin-left: 0;
  margin-top: -2px;
  pointer-events: none;
}

.stapler-sim-hang-pegs {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  width: 100%;
  padding: 0 20px;
  box-sizing: border-box;
  height: 8px;
  margin-bottom: -2px;
  position: relative;
  z-index: 0;
}

.stapler-sim-hang-peg {
  width: 8px;
  height: 100%;
  background: #c49a6c;
  border-left: 2px solid #784c3d;
  border-right: 2px solid #784c3d;
  box-shadow: inset 2px 0 0 #e3bf94;
  box-sizing: border-box;
}

.stapler-sim-gold-tray {
  pointer-events: auto;
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: var(--stapler-pause-card-bg, rgba(36, 30, 24, 0.94));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: 10px;
  padding: 4px 12px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.32);
}

.stapler-sim-hud.is-layout-top_icons .stapler-sim-money,
.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-money {
  font-size: 0.96em;
  line-height: 1.1;
  color: var(--stapler-pause-text, #3b2416);
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 0 rgba(255, 248, 224, 0.72);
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

.stapler-sim-hud.is-layout-top_icons .stapler-sim-hotbar-wrap {
  top: 12px;
  bottom: auto;
  left: auto;
  right: 12px;
  transform: none;
  align-items: flex-end;
}

.stapler-sim-hud.is-layout-top_icons .stapler-sim-hotbar {
  padding: 6px 8px;
  gap: 5px;
}

.stapler-sim-hud.is-layout-top_icons .stapler-sim-toast {
  top: 86px;
  bottom: auto;
}

.stapler-sim-zone-toggle {
  pointer-events: auto;
  margin-top: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: var(--stapler-pause-card-bg, #e8cfa6);
  color: var(--stapler-pause-text, #3b2416);
  border: 2px solid var(--stapler-pause-border, #90625d);
  border-radius: 8px;
  font-family: inherit;
  font-size: 0.74em;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.25);
}

.stapler-sim-zone-toggle.is-active {
  background: var(--stapler-pause-primary-bg, #689b3e);
  color: var(--stapler-pause-primary-text, #fffdf7);
  border-color: var(--stapler-accent, #d97b29);
}

.stapler-sim-zone-icon {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.stapler-sim-zone-icon img,
.stapler-sim-zone-icon svg {
  width: 100%;
  height: 100%;
  object-fit: contain;
  image-rendering: pixelated;
}

.stapler-sim-top-right {
  position: absolute;
  top: 14px;
  right: 14px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  pointer-events: none;
}

.stapler-sim-hud.is-layout-top_icons .stapler-sim-top-right {
  top: 94px;
}

.stapler-sim-vitals {
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 174px;
  min-width: 174px;
  padding: 0;
  background: transparent;
  border: none;
  box-shadow: none;
}

.stapler-sim-gold-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
}

.stapler-sim-money.is-floating {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #ffe88a;
  font-size: 0.96em;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  text-shadow:
    -1px -1px 0 #2b1a0e,
    1px -1px 0 #2b1a0e,
    -1px 1px 0 #2b1a0e,
    1px 1px 0 #2b1a0e,
    0 2px 0 #1e1007;
}

.stapler-sim-money.is-floating .stapler-sim-coin-icon {
  filter: drop-shadow(0 2px 0 rgba(22, 14, 8, 0.55));
}

.stapler-sim-quota.is-floating {
  color: #fff6dc;
  font-size: 0.78em;
  font-weight: 700;
  text-shadow:
    -1px -1px 0 #2b1a0e,
    1px -1px 0 #2b1a0e,
    -1px 1px 0 #2b1a0e,
    1px 1px 0 #2b1a0e;
}

.stapler-sim-calendar-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(64px, 1fr));
  gap: 8px;
  margin-top: 8px;
}

.stapler-sim-cal-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 10px 6px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.08));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-card-border, rgba(255, 255, 255, 0.18));
  border-radius: 8px;
  text-align: center;
}

.stapler-sim-cal-day.is-past {
  opacity: 0.6;
}

.stapler-sim-cal-day.is-today {
  border-color: var(--stapler-accent, #d97a38);
  background: var(--stapler-pause-primary-bg, rgba(217, 122, 56, 0.25));
  color: var(--stapler-pause-primary-text, #fff);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.2);
}

.stapler-sim-cal-day.is-event:not(.is-today) {
  border-color: var(--stapler-accent, #d97a38);
}

.stapler-sim-cal-num {
  font-size: 0.92em;
  font-weight: 900;
}

.stapler-sim-cal-tag {
  font-size: 0.72em;
  font-weight: 700;
  opacity: 0.9;
}

.stapler-sim-vitals .stapler-sim-stam-icon,
.stapler-sim-vitals .stapler-sim-stamina-bar {
  filter: drop-shadow(0 2px 0 rgba(22, 14, 8, 0.52));
}

.stapler-sim-vitals .stapler-sim-stam-val {
  color: #fff8e6;
  text-shadow:
    -1px -1px 0 #2b1a0e,
    1px -1px 0 #2b1a0e,
    -1px 1px 0 #2b1a0e,
    1px 1px 0 #2b1a0e,
    0 2px 0 #1e1007;
  min-width: 48px;
}

.stapler-sim-vitals .stapler-sim-stam-val.is-low {
  color: #ffd67a;
}

.stapler-sim-vitals .stapler-sim-stam-val.is-critical,
.stapler-sim-vitals .stapler-sim-stam-val.is-empty {
  color: #ff9c8f;
}

.stapler-sim-utility-bar {
  position: relative;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--stapler-pause-bg, rgba(28, 25, 22, 0.92));
  color: var(--stapler-pause-text, #f4efe6);
  border: 2px solid var(--stapler-pause-border, rgba(255, 255, 255, 0.2));
  border-radius: 12px;
  padding: 6px 8px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.38);
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar-wrap {
  top: auto;
  bottom: 14px;
  left: 50%;
  right: auto;
  transform: translateX(-50%);
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar {
  width: max-content;
  flex-wrap: nowrap;
  padding: 6px 8px;
  gap: 7px;
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-toast {
  top: 18px;
  bottom: auto;
}

.stapler-sim-float-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 8;
}

.stapler-sim-float-msg {
  position: absolute;
  pointer-events: none;
  white-space: nowrap;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 0.78em;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.01em;
  background: var(--stapler-pause-bg, rgba(246, 232, 200, 0.96));
  color: var(--stapler-pause-text, #3a2314);
  border: 2px solid var(--stapler-pause-border, #7a4b29);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.34);
  animation: stapler-float-up 1.5s cubic-bezier(0.22, 0.85, 0.36, 1) forwards;
}

.stapler-sim-float-msg.is-warn {
  background: #4e2219;
  color: #fff3d6;
  border-color: #d96b43;
}

.stapler-sim-float-msg.is-good {
  background: #234725;
  color: #f4ffe4;
  border-color: #7cc957;
}

@keyframes stapler-float-up {
  0% {
    opacity: 0;
    transform: translate(-50%, -75%) scale(0.88);
  }
  12% {
    opacity: 1;
    transform: translate(-50%, -108%) scale(1.02);
  }
  24% {
    opacity: 1;
    transform: translate(-50%, -118%) scale(1);
  }
  76% {
    opacity: 1;
    transform: translate(-50%, calc(-118% - 20px)) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, calc(-118% - 36px)) scale(0.96);
  }
}

.stapler-sim-icon-fallback {
  font-size: 0.68em;
  font-weight: 900;
  letter-spacing: 0.03em;
}

.stapler-sim-modal.is-inventory-grid {
  width: clamp(540px, 68vw, 660px);
}

.stapler-inv-section-label {
  font-size: 0.78em;
  font-weight: 800;
  color: var(--stapler-pause-muted, #6b4731);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-top: 2px;
}

.stapler-inv-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;
}

.stapler-inv-grid.is-hotbar-row {
  padding-bottom: 6px;
  border-bottom: 2px solid var(--stapler-pause-card-border, rgba(122, 78, 40, 0.35));
}

.stapler-inv-slot {
  position: relative;
  aspect-ratio: 1 / 1.05;
  min-height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  background: var(--stapler-pause-card-bg, rgba(255, 255, 255, 0.08));
  color: var(--stapler-pause-text, #3b2416);
  border: 2px solid var(--stapler-pause-card-border, rgba(122, 78, 40, 0.55));
  cursor: pointer;
  font-family: inherit;
}

.stapler-inv-slot.is-active {
  background: var(--stapler-pause-primary-bg, #689b3e);
  color: var(--stapler-pause-primary-text, #fffdf7);
  border-color: var(--stapler-accent, #d97b29);
}

.stapler-inv-slot-key {
  position: absolute;
  top: -5px;
  left: -5px;
  background: #3b2416;
  color: #fff6dc;
  border: 1px solid rgba(255, 232, 180, 0.45);
  padding: 1px 4px;
  font-size: 0.54em;
  font-weight: 800;
  line-height: 1;
  z-index: 1;
}

.stapler-inv-slot-art {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stapler-inv-slot-art svg {
  width: 32px;
  height: 32px;
  image-rendering: pixelated;
}

.stapler-inv-slot-qty {
  position: absolute;
  bottom: -5px;
  right: -5px;
  background: #3b2416;
  color: #ffe484;
  border: 1px solid #d9a04c;
  padding: 1px 4px;
  font-size: 0.58em;
  font-weight: 900;
  line-height: 1;
  z-index: 1;
}

.stapler-inv-inspector {
  font-size: 0.84em;
  color: var(--stapler-pause-muted, #6b4731);
  font-weight: 700;
}

.stapler-inv-held-cursor {
  position: fixed;
  pointer-events: none;
  transform: translate(-50%, -50%);
  z-index: 20;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.45));
}

.stapler-inv-held-cursor .stapler-sim-icon-art {
  width: 40px;
  height: 40px;
  margin-top: 0;
}

.stapler-inv-held-cursor .stapler-sim-icon-badge {
  top: auto;
  bottom: -2px;
  right: -2px;
  background: #3b2416;
  color: #ffe484;
  border: 1px solid #d9a04c;
  padding: 2px 5px;
  font-size: 0.6em;
  line-height: 1;
}

.stapler-sim-icon-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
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
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 6px;
}

.stapler-sim-icon-art svg {
  width: 32px;
  height: 32px;
  image-rendering: pixelated;
}

.stapler-sim-icon-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.stapler-sim-icon-img.is-pixel-art {
  image-rendering: pixelated;
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar .stapler-sim-icon-art,
.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-utility-bar .stapler-sim-icon-art {
  width: 48px;
  height: 48px;
  margin-top: 0;
}

.stapler-sim-icon-label {
  font-size: 0.72em;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-icon-label {
  font-size: 0.76em;
  margin-top: 2px;
}

.stapler-sim-icon-key {
  position: absolute;
  top: 2px;
  left: 3px;
  font-size: 0.62em;
  font-weight: 800;
  opacity: 0.78;
  line-height: 1;
}

.stapler-sim-icon-badge {
  position: absolute;
  top: 2px;
  right: 3px;
  font-size: 0.65em;
  font-weight: 900;
  padding: 1px 4px;
  background: rgba(34, 22, 12, 0.88);
  color: #fff6dc;
  line-height: 1.1;
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-icon-key {
  top: -7px;
  left: -7px;
  opacity: 1;
  background: #3b2416;
  color: #fff6dc;
  padding: 2px 5px;
  font-size: 0.56em;
  border: 1px solid rgba(255, 232, 180, 0.45);
  line-height: 1;
  z-index: 1;
}

.stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-icon-badge {
  top: auto;
  bottom: -7px;
  right: -7px;
  background: #3b2416;
  color: #ffe484;
  border: 1px solid #d9a04c;
  padding: 2px 5px;
  font-size: 0.6em;
  line-height: 1;
  z-index: 1;
}

/* --- Declarative Pixel-Art UI Mode (uiTheme.pixelArtUi: true) --- */
.stapler-ui-root[data-pixel-art='true'] {
  font-family: var(--stapler-font-family, 'Courier New', ui-monospace, monospace);
  font-size: clamp(1.12rem, 0.94rem + 0.52vmin, 1.5rem);
  image-rendering: pixelated;
  font-synthesis: none;
  -webkit-font-smoothing: none;
  font-smooth: never;
  line-height: 1.35;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-title-logo:not(.is-pixel-art) {
  image-rendering: auto;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-btn,
.stapler-ui-root[data-pixel-art='true'] .stapler-select {
  font-size: 1em;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-sim-clock {
  font-family: inherit;
  font-variant-numeric: tabular-nums;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-title-subtitle.is-banner {
  font-family: var(--stapler-title-font, inherit);
  background: rgba(44, 26, 14, 0.92);
  color: #ffe99c;
  border: 3px solid #b88a62;
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 180, 0.24),
    0 0 0 3px #221208,
    0 5px 0 rgba(20, 10, 4, 0.55);
  padding: 8px 24px;
  font-size: clamp(1.05rem, 0.88rem + 0.55vmin, 1.45rem);
  letter-spacing: 0.04em;
  text-shadow: 0 2px 0 #1e1007;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-title-footer {
  background: rgba(28, 17, 9, 0.76);
  border: 1px solid rgba(232, 207, 166, 0.3);
  padding: 5px 16px;
  color: #f4e6cc;
  font-size: 0.88em;
  letter-spacing: 0.04em;
  text-shadow: 0 1px 0 #160c05;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-menu-item {
  font-size: 1.06em;
  line-height: 1.25;
  padding: clamp(7px, 1.1vh, 12px) 20px;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-btn-danger {
  color: #a82820;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-credits-item,
.stapler-ui-root[data-pixel-art='true'] .stapler-save-detail,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-small {
  font-size: 0.86em;
  line-height: 1.35;
}

.stapler-ui-root[data-pixel-art='true'] .stapler-pause-panel,
.stapler-ui-root[data-pixel-art='true'] .stapler-title-panel,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-status:not(.is-layered),
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-status-main,
.stapler-ui-root[data-pixel-art='true'] .stapler-sim-gold-tray,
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
.stapler-ui-root[data-pixel-art='true'] .stapler-credits-group,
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

/* --- Declarative 9-Slice Sprite UI Skinning (uiTheme.sprites) --- */
.stapler-ui-root[data-sprite-cursor='true'],
.stapler-ui-root[data-sprite-cursor='true'] * {
  cursor: var(--stapler-cursor-auto, auto);
}

.stapler-ui-root[data-sprite-cursor='true'] button,
.stapler-ui-root[data-sprite-cursor='true'] select,
.stapler-ui-root[data-sprite-cursor='true'] input[type='range'],
.stapler-ui-root[data-sprite-cursor='true'] label {
  cursor: var(--stapler-cursor-pointer, pointer);
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-pause-panel,
.stapler-ui-root[data-sprite-panel='true'] .stapler-title-panel,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status:not(.is-layered),
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status-main,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-hotbar,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-utility-bar,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-modal {
  background: transparent;
  background-image: none;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: var(--stapler-9s-panel-width, 12px);
  border-image-source: var(--stapler-9s-panel-src);
  border-image-slice: var(--stapler-9s-panel-slice);
  border-image-width: var(--stapler-9s-panel-width, 12px);
  border-image-repeat: stretch;
  box-shadow: none;
  filter: drop-shadow(0 6px 0 rgba(34, 20, 12, 0.42));
  image-rendering: pixelated;
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-pause-panel,
.stapler-ui-root[data-sprite-panel='true'] .stapler-title-panel,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-modal {
  padding: clamp(10px, 1.6vh, 18px) clamp(14px, 2vw, 22px);
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status-main {
  padding: 4px 8px;
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status-main.is-compact-square,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status-main.is-big-clock {
  padding: 8px 12px;
  min-width: 146px;
  min-height: 102px;
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status-main.is-ac-clock {
  border-width: 8px;
  border-image-width: 8px;
  padding: 5px 11px;
  min-width: 144px;
  min-height: 0;
  filter: drop-shadow(0 4px 0 rgba(34, 20, 12, 0.36));
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-status-main.is-simple-clock {
  border-width: 8px;
  border-image-width: 8px;
  padding: 5px 12px;
  min-width: 0;
  min-height: 0;
  filter: drop-shadow(0 4px 0 rgba(34, 20, 12, 0.36));
}

.stapler-ui-root[data-sprite-card='true'] .stapler-sim-gold-tray {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: 6px;
  border-image-source: var(--stapler-9s-card-src);
  border-image-slice: var(--stapler-9s-card-slice);
  border-image-width: 6px;
  border-image-repeat: stretch;
  box-shadow: none;
  filter: drop-shadow(0 3px 0 rgba(34, 20, 12, 0.34));
  padding: 2px 9px 2px 5px;
  gap: 5px;
}

.stapler-ui-root[data-sprite-hud-dial='true'] .stapler-sim-dial-box {
  width: 108px;
  height: 78px;
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-width: var(--stapler-9s-hud-dial-width, 14px);
  border-image-source: var(--stapler-9s-hud-dial-src);
  border-image-slice: var(--stapler-9s-hud-dial-slice);
  border-image-width: var(--stapler-9s-hud-dial-width, 14px);
  border-image-repeat: stretch;
  overflow: visible;
  filter: drop-shadow(0 2px 0 rgba(34, 20, 12, 0.28));
}

.stapler-ui-root[data-sprite-hud-dial='true'] .stapler-sim-status-main.is-compact-square .stapler-sim-dial-box {
  width: 118px;
  height: 78px;
}

.stapler-ui-root[data-sprite-stamina-track='true'] .stapler-sim-stamina-bar {
  height: 22px;
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-width: var(--stapler-9s-stamina-track-width, 6px 6px 8px 6px);
  border-image-source: var(--stapler-9s-stamina-track-src);
  border-image-slice: var(--stapler-9s-stamina-track-slice);
  border-image-width: var(--stapler-9s-stamina-track-width, 6px 6px 8px 6px);
  border-image-repeat: stretch;
}

.stapler-ui-root[data-sprite-health-track='true'] .stapler-sim-stamina-bar.is-health {
  height: 22px;
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-width: var(--stapler-9s-health-track-width, 6px 6px 8px 6px);
  border-image-source: var(--stapler-9s-health-track-src);
  border-image-slice: var(--stapler-9s-health-track-slice);
  border-image-width: var(--stapler-9s-health-track-width, 6px 6px 8px 6px);
  border-image-repeat: stretch;
}

.stapler-ui-root[data-sprite-stamina-track='true'] .stapler-sim-stamina-fill-clip,
.stapler-ui-root[data-sprite-health-track='true'] .stapler-sim-stamina-bar.is-health .stapler-sim-stamina-fill-clip {
  inset: -2px -2px -2px -2px;
}

.stapler-ui-root[data-sprite-stamina-fill='true'] .stapler-sim-stamina-fill {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-width: var(--stapler-9s-stamina-fill-width, 4px 6px 4px 6px);
  border-image-source: var(--stapler-9s-stamina-fill-src);
  border-image-slice: var(--stapler-9s-stamina-fill-slice);
  border-image-width: var(--stapler-9s-stamina-fill-width, 4px 6px 4px 6px);
  border-image-repeat: stretch;
  image-rendering: pixelated;
}

.stapler-ui-root[data-sprite-health-fill='true'] .stapler-sim-stamina-fill.is-health {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-width: var(--stapler-9s-health-fill-width, 4px 6px 4px 6px);
  border-image-source: var(--stapler-9s-health-fill-src);
  border-image-slice: var(--stapler-9s-health-fill-slice);
  border-image-width: var(--stapler-9s-health-fill-width, 4px 6px 4px 6px);
  border-image-repeat: stretch;
  image-rendering: pixelated;
}

.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-hud.is-layout-top_icons .stapler-sim-hotbar,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar,
.stapler-ui-root[data-sprite-panel='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-utility-bar {
  padding: 2px 4px;
}

.stapler-ui-root[data-sprite-card='true'] .stapler-save-row,
.stapler-ui-root[data-sprite-card='true'] .stapler-setting-row,
.stapler-ui-root[data-sprite-card='true'] .stapler-sim-modal-row,
.stapler-ui-root[data-sprite-card='true'] .stapler-credits-group,
.stapler-ui-root[data-sprite-card='true'] .stapler-pause-confirm-msg,
.stapler-ui-root[data-sprite-card='true'] .stapler-pause-ledger {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: var(--stapler-9s-card-width, 8px);
  border-image-source: var(--stapler-9s-card-src);
  border-image-slice: var(--stapler-9s-card-slice);
  border-image-width: var(--stapler-9s-card-width, 8px);
  border-image-repeat: stretch;
  box-shadow: none;
  padding: 2px 8px;
}

.stapler-ui-root[data-sprite-card='true'] .stapler-credits-group {
  padding: 6px 10px;
}

.stapler-ui-root[data-sprite-button='true'] .stapler-btn,
.stapler-ui-root[data-sprite-button='true'] .stapler-sim-tool-btn,
.stapler-ui-root[data-sprite-button='true'] .stapler-sim-action-btn,
.stapler-ui-root[data-sprite-button='true'] .stapler-select {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: var(--stapler-9s-btn-width, 8px 8px 12px 8px);
  border-image-source: var(--stapler-9s-btn-src);
  border-image-slice: var(--stapler-9s-btn-slice);
  border-image-width: var(--stapler-9s-btn-width, 8px 8px 12px 8px);
  border-image-repeat: stretch;
  box-shadow: none;
  padding: 5px 14px 3px;
  color: var(--stapler-pause-text, #3b2818);
  text-shadow: 0 1px 0 rgba(255, 250, 235, 0.55);
  transition: transform 0.04s steps(2), filter 0.08s ease;
}

.stapler-ui-root[data-sprite-button='true'] .stapler-btn:hover:not(:disabled),
.stapler-ui-root[data-sprite-button='true'] .stapler-sim-tool-btn:hover,
.stapler-ui-root[data-sprite-button='true'] .stapler-sim-action-btn:hover {
  filter: brightness(1.06);
}

.stapler-ui-root[data-sprite-button='true'] .stapler-menu-item.is-focused {
  border-color: transparent;
  filter: brightness(1.07) drop-shadow(0 0 3px rgba(255, 224, 102, 0.5));
}

.stapler-ui-root[data-sprite-button='true'] .stapler-btn:disabled {
  background: transparent;
  box-shadow: none;
  filter: saturate(0.28) brightness(0.93);
  color: #5b4433;
  opacity: 0.72;
}

.stapler-ui-root[data-sprite-button='true'] .stapler-btn:active:not(:disabled),
.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-icon-btn:active {
  box-shadow: none;
}

.stapler-ui-root[data-sprite-button-pressed='true'] .stapler-btn:active:not(:disabled):not(.stapler-btn-primary),
.stapler-ui-root[data-sprite-button-pressed='true'] .stapler-sim-tool-btn:active:not(.is-active),
.stapler-ui-root[data-sprite-button-pressed='true'] .stapler-sim-action-btn:active:not(.is-active) {
  border-image-source: var(--stapler-9s-btn-pressed-src);
  border-image-slice: var(--stapler-9s-btn-pressed-slice);
  border-image-width: var(--stapler-9s-btn-pressed-width, 8px);
  transform: translateY(2px);
}

.stapler-ui-root[data-sprite-button-primary='true'] .stapler-btn-primary,
.stapler-ui-root[data-sprite-button-primary='true'] .stapler-sim-tool-btn.is-active,
.stapler-ui-root[data-sprite-button-primary='true'] .stapler-sim-action-btn.is-active {
  background: transparent;
  border-width: var(--stapler-9s-btn-primary-width, 8px 8px 12px 8px);
  border-image-source: var(--stapler-9s-btn-primary-src);
  border-image-slice: var(--stapler-9s-btn-primary-slice);
  border-image-width: var(--stapler-9s-btn-primary-width, 8px 8px 12px 8px);
  color: var(--stapler-pause-primary-text, #fffdf7);
  text-shadow: 0 2px 0 rgba(28, 46, 16, 0.72);
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-icon-btn,
.stapler-ui-root[data-sprite-slot='true'] .stapler-inv-slot {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: var(--stapler-9s-slot-width, 8px 8px 12px 8px);
  border-image-source: var(--stapler-9s-slot-src);
  border-image-slice: var(--stapler-9s-slot-slice);
  border-image-width: var(--stapler-9s-slot-width, 8px 8px 12px 8px);
  border-image-repeat: stretch;
  box-shadow: none;
  min-width: clamp(60px, 5.4vw, 74px);
  padding: 3px 4px;
  transition: transform 0.08s steps(2), filter 0.08s ease;
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-inv-slot {
  min-width: 0;
  padding: 2px;
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar .stapler-sim-icon-btn,
.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-utility-bar .stapler-sim-icon-btn {
  width: clamp(56px, 5.2vw, 70px);
  height: clamp(60px, 5.5vw, 74px);
  min-width: clamp(56px, 5.2vw, 70px);
  padding: 0;
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar .stapler-sim-icon-btn.stapler-sim-dots-btn,
.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar .stapler-sim-icon-btn.stapler-sim-zone-slot-btn {
  width: clamp(44px, 4vw, 52px);
  min-width: clamp(44px, 4vw, 52px);
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar .stapler-sim-icon-btn.stapler-sim-zone-slot-btn .stapler-sim-icon-art {
  width: 34px;
  height: 34px;
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-bottom_hotbar .stapler-sim-hotbar .stapler-sim-icon-btn.is-active {
  transform: translateY(-4px);
  filter: brightness(1.06) drop-shadow(0 4px 0 rgba(28, 46, 16, 0.45));
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-icon-btn:hover,
.stapler-ui-root[data-sprite-slot='true'] .stapler-inv-slot:hover {
  filter: brightness(1.06);
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-icon-btn:active,
.stapler-ui-root[data-sprite-slot='true'] .stapler-inv-slot:active {
  transform: translateY(2px);
}

.stapler-ui-root[data-sprite-slot-active='true'] .stapler-sim-icon-btn.is-active,
.stapler-ui-root[data-sprite-slot-active='true'] .stapler-inv-slot.is-active {
  background: transparent;
  border-width: var(--stapler-9s-slot-active-width, 8px 8px 12px 8px);
  border-image-source: var(--stapler-9s-slot-active-src);
  border-image-slice: var(--stapler-9s-slot-active-slice);
  border-image-width: var(--stapler-9s-slot-active-width, 8px 8px 12px 8px);
  color: var(--stapler-pause-primary-text, #fffdf7);
  text-shadow: 0 2px 0 rgba(28, 46, 16, 0.72);
}

.stapler-ui-root[data-sprite-card='true'] .stapler-sim-zone-toggle,
.stapler-ui-root[data-sprite-card='true'] .stapler-sim-sidebar-btn {
  background: transparent;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: var(--stapler-9s-card-width, 10px);
  border-image-source: var(--stapler-9s-card-src);
  border-image-slice: var(--stapler-9s-card-slice);
  border-image-width: var(--stapler-9s-card-width, 10px);
  border-image-repeat: stretch;
  box-shadow: none;
  filter: drop-shadow(0 4px 0 rgba(34, 20, 12, 0.36));
}

.stapler-ui-root[data-sprite-card='true'] .stapler-sim-zone-toggle {
  padding: 2px 8px;
}

.stapler-ui-root[data-sprite-card='true'] .stapler-sim-sidebar-btn {
  width: 54px;
  height: 54px;
  padding: 0;
}

.stapler-ui-root[data-sprite-btn-primary='true'] .stapler-sim-zone-toggle.is-active,
.stapler-ui-root[data-sprite-btn-primary='true'] .stapler-sim-sidebar-btn.is-active {
  background: transparent;
  border-width: var(--stapler-9s-btn-primary-width, 10px);
  border-image-source: var(--stapler-9s-btn-primary-src);
  border-image-slice: var(--stapler-9s-btn-primary-slice);
  border-image-width: var(--stapler-9s-btn-primary-width, 10px);
  color: var(--stapler-pause-primary-text, #fffdf7);
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-top_icons .stapler-sim-icon-key {
  top: -2px;
  left: -1px;
}

.stapler-ui-root[data-sprite-slot='true'] .stapler-sim-hud.is-layout-top_icons .stapler-sim-icon-badge {
  top: -2px;
  right: -1px;
}

.stapler-ui-root[data-sprite-dialogue-box='true'] .stapler-dialogue-box,
.stapler-ui-root[data-sprite-dialogue-box='true'] .stapler-interact-prompt,
.stapler-ui-root[data-sprite-dialogue-box='true'] .stapler-sim-toast {
  background: transparent;
  background-image: none;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  border-width: var(--stapler-9s-dialogue-width, 12px);
  border-image-source: var(--stapler-9s-dialogue-src);
  border-image-slice: var(--stapler-9s-dialogue-slice);
  border-image-width: var(--stapler-9s-dialogue-width, 12px);
  border-image-repeat: stretch;
  box-shadow: none;
  filter: drop-shadow(0 5px 0 rgba(34, 20, 12, 0.42));
}

.stapler-ui-root[data-sprite-dialogue-box='true'] .stapler-interact-prompt,
.stapler-ui-root[data-sprite-dialogue-box='true'] .stapler-sim-toast {
  padding: 2px 10px;
}

/* --- HUD Sprite Coin & Radial Stamina Wheel --- */
.stapler-sim-money {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.stapler-sim-coin-icon {
  width: 20px;
  height: 21px;
  image-rendering: pixelated;
  flex-shrink: 0;
  display: block;
}

.stapler-sim-stamina-wheel {
  display: inline-block;
  flex-shrink: 0;
  background-repeat: no-repeat;
  image-rendering: pixelated;
}

/* --- Pixel-Art Range Sliders --- */
.stapler-ui-root[data-pixel-art='true'] input[type='range'] {
  -webkit-appearance: none;
  appearance: none;
  height: 10px;
  background: #8c7369;
  border: 2px solid #594139;
  border-radius: 0;
  outline: none;
}

.stapler-ui-root[data-pixel-art='true'] input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 20px;
  background: #689b3e;
  border: 2px solid #2b4a17;
  box-shadow: inset 0 2px 0 #a6cf6b;
  cursor: pointer;
}

.stapler-ui-root[data-pixel-art='true'] input[type='range']::-moz-range-thumb {
  width: 16px;
  height: 20px;
  background: #689b3e;
  border: 2px solid #2b4a17;
  border-radius: 0;
  box-shadow: inset 0 2px 0 #a6cf6b;
  cursor: pointer;
}

/* --- Boot Splash Overlay --- */
.stapler-splash-overlay {
  position: absolute;
  inset: 0;
  z-index: 60;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #000000;
  color: #ffffff;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  cursor: default;
  overflow: hidden;
  transition:
    transform var(--stapler-splash-exit-ms, 520ms) cubic-bezier(0.22, 1, 0.36, 1),
    opacity var(--stapler-splash-exit-ms, 520ms) ease;
}

.stapler-splash-overlay.is-interactive {
  cursor: pointer;
}

.stapler-splash-overlay.is-exit-slide_up.is-exiting {
  transform: translateY(-100%);
  pointer-events: none;
}

.stapler-splash-overlay.is-exit-fade.is-exiting {
  opacity: 0;
  pointer-events: none;
}

.stapler-splash-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 24px 32px;
  text-align: center;
}

.stapler-splash-card.is-layout-horizontal {
  flex-direction: row;
  align-items: center;
  gap: clamp(20px, 3vw, 38px);
  text-align: left;
}

.stapler-splash-text {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.stapler-splash-card.is-entering {
  animation: staplerSplashFadeIn 420ms ease both;
}

.stapler-splash-logo {
  width: auto;
  max-width: min(260px, 46vw);
  object-fit: contain;
  display: block;
  flex-shrink: 0;
}

.stapler-splash-title {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: clamp(1.35rem, 2.4vw, 2rem);
  font-weight: 400;
  letter-spacing: 0.04em;
  line-height: 1.2;
}

.stapler-splash-card.is-layout-horizontal .stapler-splash-title {
  font-size: clamp(4.2rem, min(10vw, 15vh), 7.6rem);
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 0.94;
}

.stapler-splash-subtitle {
  margin: 0;
  font-size: clamp(0.88rem, 1.3vw, 1.05rem);
  font-weight: 400;
  color: var(--stapler-splash-accent, #ff8430);
}

.stapler-splash-card.is-layout-horizontal .stapler-splash-subtitle {
  margin-top: clamp(8px, 1.3vh, 14px);
  font-size: clamp(1.25rem, min(2.6vw, 3.6vh), 2.05rem);
  font-weight: 500;
  letter-spacing: 0.16em;
}

.stapler-splash-prompt {
  position: absolute;
  bottom: clamp(24px, 5.5vh, 46px);
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 0.96rem;
  font-weight: 400;
  letter-spacing: 0.04em;
  white-space: nowrap;
  opacity: 0.72;
}

.stapler-splash-prompt.is-loading {
  opacity: 0.65;
}

.stapler-splash-prompt.is-ready {
  animation: staplerSplashPulse 1.8s ease-in-out infinite;
}

.stapler-splash-spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 255, 255, 0.22);
  border-top-color: var(--stapler-splash-accent, #ff8430);
  animation: staplerSplashSpin 0.85s linear infinite;
  flex-shrink: 0;
}

@keyframes staplerSplashSpin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes staplerSplashFadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes staplerSplashPulse {
  0%,
  100% {
    opacity: 0.48;
  }
  50% {
    opacity: 0.95;
  }
}
`;
  document.head.appendChild(style);
}
