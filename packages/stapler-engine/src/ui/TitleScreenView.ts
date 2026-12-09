import type { SaveSlotData, TitleScreenConfig, UserSettings } from '../types/contracts';
import type { I18nStore } from '../dialogue/I18nStore';
import { renderSaveSlotList, renderSettingsPanel } from './MenuSubviews';

export type TitleSubView = 'press_start' | 'root' | 'load' | 'settings' | 'credits';

const MODIFIER_KEY_CODES = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'ContextMenu',
  'Fn',
  'FnLock',
]);

/** Returns `true` when `code` represents a non-modifier key valid for press-to-start activation. */
export function isPressToStartKeyCode(code: string): boolean {
  return code.length > 0 && !MODIFIER_KEY_CODES.has(code);
}

export interface TitleScreenCallbacks {
  onPressStart?: () => void;
  onContinue: () => Promise<void>;
  onNewGame: () => Promise<void>;
  onLoadSlot: (slotId: number | 'autosave') => Promise<void>;
  onEraseSlot: (slotId: number | 'autosave') => Promise<void>;
  onSettingsChanged: (settings: UserSettings) => void;
}

export interface TitleScreenViewOptions {
  parent: HTMLElement;
  i18n: I18nStore;
  config: TitleScreenConfig;
  supportedLocales: readonly string[];
  slotIds: ReadonlyArray<number | 'autosave'>;
  callbacks: TitleScreenCallbacks;
}

/**
 * Reusable declarative Title Screen overlay supporting live 3D scene,
 * illustrated image, or solid-color backdrops, full keyboard/pointer navigation,
 * and shared Level 2 Load, Settings, and Credits submenus.
 */
export class TitleScreenView {
  readonly element: HTMLDivElement;

  private readonly i18n: I18nStore;
  private readonly config: TitleScreenConfig;
  private readonly supportedLocales: readonly string[];
  private readonly slotIds: ReadonlyArray<number | 'autosave'>;
  private readonly callbacks: TitleScreenCallbacks;

  private readonly backdropEl: HTMLDivElement;
  private readonly contentEl: HTMLDivElement;
  private readonly heroEl: HTMLDivElement;
  private readonly logoImgEl: HTMLImageElement | null = null;
  private readonly headingEl: HTMLHeadingElement | null = null;
  private readonly subtitleEl: HTMLDivElement | null = null;
  private readonly panelEl: HTMLDivElement;
  private readonly pressStartEl: HTMLButtonElement;
  private readonly footerEl: HTMLDivElement | null = null;
  private currentSettings: UserSettings | null = null;
  private currentSaves = new Map<number | 'autosave', SaveSlotData>();
  private activeView: TitleSubView = 'root';
  private revealRootFromPressStart = false;
  private focusedIndex = 0;
  private rootButtons: HTMLButtonElement[] = [];

  constructor(options: TitleScreenViewOptions) {
    this.i18n = options.i18n;
    this.config = options.config;
    this.supportedLocales = options.supportedLocales;
    this.slotIds = options.slotIds;
    this.callbacks = options.callbacks;

    this.element = document.createElement('div');
    this.element.className = `stapler-title-overlay is-backdrop-${options.config.backdrop}`;
    this.element.dataset.testid = 'title-screen';
    this.element.hidden = true;

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'stapler-title-backdrop';
    if (options.config.backdrop === 'color' && options.config.backdropColor) {
      this.backdropEl.style.background = options.config.backdropColor;
    } else if (options.config.backdrop === 'image' && options.config.imageUrl) {
      if (options.config.backdropColor) {
        this.backdropEl.style.background = options.config.backdropColor;
      }
      const img = document.createElement('img');
      img.className = 'stapler-title-bg-img';
      img.src = options.config.imageUrl;
      img.alt = '';
      img.draggable = false;
      img.style.objectFit = options.config.imageFit === 'contain' ? 'contain' : 'cover';
      this.backdropEl.appendChild(img);
    }

    this.contentEl = document.createElement('div');
    this.contentEl.className = 'stapler-title-content';

    this.heroEl = document.createElement('div');
    this.heroEl.className = 'stapler-title-hero';
    if (this.config.logoUrl) {
      const logo = document.createElement('img');
      logo.className = `stapler-title-logo ${this.config.logoPixelArt ? 'is-pixel-art' : ''}`.trim();
      logo.src = this.config.logoUrl;
      logo.alt = '';
      logo.draggable = false;
      if (this.config.logoWidth) {
        logo.style.width = this.config.logoWidth;
      }
      if (this.config.logoMaxHeight) {
        logo.style.maxHeight = this.config.logoMaxHeight;
      }
      this.logoImgEl = logo;
      this.heroEl.appendChild(logo);
    } else {
      const h1 = document.createElement('h1');
      h1.className = 'stapler-title-heading';
      h1.dataset.testid = 'title-heading';
      this.headingEl = h1;
      this.heroEl.appendChild(h1);
    }

    if (this.config.subtitleKey) {
      const sub = document.createElement('div');
      const styleClass = this.config.subtitleStyle === 'splash' ? 'is-splash' : 'is-banner';
      sub.className = `stapler-title-subtitle ${styleClass}`;
      sub.dataset.testid = 'title-subtitle';
      this.subtitleEl = sub;
      this.heroEl.appendChild(sub);
    }

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'stapler-title-panel is-root';

    this.pressStartEl = document.createElement('button');
    this.pressStartEl.type = 'button';
    this.pressStartEl.className = 'stapler-title-press-start';
    this.pressStartEl.dataset.testid = 'title-press-start';
    this.pressStartEl.hidden = true;
    this.pressStartEl.onclick = (e) => {
      e.stopPropagation();
      if (this.activeView === 'press_start') {
        this.triggerPressStart();
      }
    };

    this.contentEl.append(this.heroEl, this.panelEl, this.pressStartEl);

    if (this.config.versionText) {
      const footer = document.createElement('div');
      footer.className = 'stapler-title-footer';
      footer.textContent = this.config.versionText;
      this.footerEl = footer;
      this.contentEl.appendChild(footer);
    }

    this.element.append(this.backdropEl, this.contentEl);
    options.parent.appendChild(this.element);

    this.element.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.activeView === 'press_start') {
        this.triggerPressStart();
      }
    });
  }

  open(
    settings: UserSettings,
    saves: Map<number | 'autosave', SaveSlotData>,
    options: { skipPressStart?: boolean } = {},
  ): void {
    this.currentSettings = { ...settings };
    this.currentSaves = new Map(saves);
    this.activeView =
      this.config.pressToStart && !options.skipPressStart ? 'press_start' : 'root';
    this.revealRootFromPressStart = false;
    this.focusedIndex = 0;
    this.element.hidden = false;
    this.render();
  }

  updateSaves(saves: Map<number | 'autosave', SaveSlotData>): void {
    this.currentSaves = new Map(saves);
    if (!this.element.hidden) {
      this.render();
    }
  }

  close(): void {
    this.element.hidden = true;
    this.activeView = 'root';
    this.revealRootFromPressStart = false;
  }

  isOpen(): boolean {
    return !this.element.hidden;
  }

  isAwaitingPressStart(): boolean {
    return this.isOpen() && this.activeView === 'press_start';
  }

  /** Steps back from a Level 2 submenu to the Title root menu. Returns `true` if handled. */
  handleBack(): boolean {
    if (this.activeView !== 'root' && this.activeView !== 'press_start') {
      this.activeView = 'root';
      this.render();
      return true;
    }
    return false;
  }

  /** Handles keyboard navigation (`ArrowUp/Down`, `W/S`, `Enter/Space`, `Escape`) while on Title Screen. */
  handleKeyDown(code: string): boolean {
    if (!this.isOpen()) return false;

    if (this.activeView === 'press_start') {
      if (isPressToStartKeyCode(code)) {
        this.triggerPressStart();
        return true;
      }
      return false;
    }

    if (code === 'Escape') {
      return this.handleBack();
    }

    if (this.activeView !== 'root' || this.rootButtons.length === 0) {
      return false;
    }

    if (code === 'ArrowDown' || code === 'KeyS') {
      this.moveFocus(1);
      return true;
    }
    if (code === 'ArrowUp' || code === 'KeyW') {
      this.moveFocus(-1);
      return true;
    }
    if (code === 'Enter' || code === 'Space') {
      const btn = this.rootButtons[this.focusedIndex];
      if (btn && !btn.disabled) {
        btn.click();
        return true;
      }
    }
    return false;
  }

  private triggerPressStart(): void {
    if (this.activeView !== 'press_start') return;
    this.callbacks.onPressStart?.();
    this.activeView = 'root';
    this.revealRootFromPressStart = true;
    this.focusedIndex = 0;
    this.render();
  }

  render(): void {
    if (!this.currentSettings) return;
    const t = (key: string, fallback: string): string => this.i18n.getUi(key, fallback);
    const isPressStart = this.activeView === 'press_start';
    const isSub = this.activeView !== 'root' && !isPressStart;

    this.element.classList.toggle('is-press-start', isPressStart);
    this.contentEl.classList.toggle('is-subview', isSub);
    this.rootButtons = [];

    if (this.logoImgEl) {
      this.logoImgEl.alt = t(this.config.titleKey, 'Game Title');
    }
    if (this.headingEl) {
      this.headingEl.textContent = t(this.config.titleKey, 'Stapler Engine');
    }
    if (this.subtitleEl && this.config.subtitleKey) {
      const subText = t(this.config.subtitleKey, '');
      this.subtitleEl.textContent = subText;
      this.subtitleEl.hidden = subText.length === 0;
    }
    if (this.footerEl && this.config.versionText) {
      this.footerEl.textContent = this.config.versionText;
    }

    const panel = this.panelEl;
    const reveal = this.revealRootFromPressStart;
    this.revealRootFromPressStart = false;

    if (isPressStart) {
      panel.hidden = true;
      panel.innerHTML = '';
      this.pressStartEl.textContent = t(
        this.config.pressToStartKey ?? 'title_press_start',
        'Click or Press Any Key to Start',
      );
      this.pressStartEl.hidden = false;
      return;
    }

    this.pressStartEl.hidden = true;
    panel.hidden = false;
    panel.className = `stapler-title-panel ${isSub ? 'is-subview' : 'is-root'} ${reveal ? 'is-revealing' : ''}`.trim();
    panel.innerHTML = '';

    if (this.activeView === 'root') {
      this.renderRootMenu(panel, t);
    } else if (this.activeView === 'load') {
      this.renderSubHeader(panel, t('title_load', 'Load Game'), t);
      const body = document.createElement('div');
      body.className = 'stapler-pause-body';
      renderSaveSlotList({
        container: body,
        i18n: this.i18n,
        slotIds: this.slotIds,
        saves: this.currentSaves,
        allowSave: false,
        onLoadSlot: this.callbacks.onLoadSlot,
        onEraseSlot: this.callbacks.onEraseSlot,
      });
      panel.appendChild(body);
    } else if (this.activeView === 'settings') {
      this.renderSubHeader(panel, t('pause_tab_settings', 'Settings'), t);
      const body = document.createElement('div');
      body.className = 'stapler-pause-body';
      renderSettingsPanel({
        container: body,
        i18n: this.i18n,
        supportedLocales: this.supportedLocales,
        settings: this.currentSettings,
        onSettingsChanged: this.callbacks.onSettingsChanged,
        onRequestRerender: () => this.render(),
      });
      panel.appendChild(body);
    } else if (this.activeView === 'credits') {
      this.renderSubHeader(panel, t('title_credits', 'Credits'), t);
      const body = document.createElement('div');
      body.className = 'stapler-pause-body';
      const groupsWrap = document.createElement('div');
      groupsWrap.className = 'stapler-credits-groups';

      const grouped = new Map<string, Array<{ name: string; role: string }>>();
      for (const entry of this.config.credits ?? []) {
        const catKey = entry.categoryKey ?? '';
        const list = grouped.get(catKey) ?? [];
        list.push({
          name: entry.name,
          role: t(entry.roleKey, entry.roleKey),
        });
        grouped.set(catKey, list);
      }

      for (const [catKey, entries] of grouped.entries()) {
        const groupEl = document.createElement('section');
        groupEl.className = 'stapler-credits-group';
        if (catKey) {
          const catTitle = document.createElement('h3');
          catTitle.className = 'stapler-credits-category';
          catTitle.textContent = t(catKey, catKey);
          groupEl.appendChild(catTitle);
        }
        const listEl = document.createElement('ul');
        listEl.className = 'stapler-credits-list';
        for (const item of entries) {
          const li = document.createElement('li');
          li.className = 'stapler-credits-item';
          const nameEl = document.createElement('span');
          nameEl.className = 'stapler-credits-name';
          nameEl.textContent = item.name;
          const sepEl = document.createElement('span');
          sepEl.className = 'stapler-credits-sep';
          sepEl.textContent = ' — ';
          const roleEl = document.createElement('span');
          roleEl.className = 'stapler-credits-role';
          roleEl.textContent = item.role;
          li.append(nameEl, sepEl, roleEl);
          listEl.appendChild(li);
        }
        groupEl.appendChild(listEl);
        groupsWrap.appendChild(groupEl);
      }

      body.appendChild(groupsWrap);
      panel.appendChild(body);
    }
  }

  private renderRootMenu(panel: HTMLElement, t: (k: string, f: string) => string): void {
    const hasSaves = this.currentSaves.size > 0;
    const menu = document.createElement('div');
    menu.className = 'stapler-menu-stack';

    const addOption = (
      label: string,
      testId: string,
      onClick: () => void,
      options: { primary?: boolean; disabled?: boolean } = {},
    ): void => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = testId;
      btn.className = `stapler-btn stapler-menu-item ${options.primary ? 'stapler-btn-primary' : ''}`;
      btn.textContent = label;
      btn.disabled = Boolean(options.disabled);
      btn.onclick = onClick;
      const idx = this.rootButtons.length;
      btn.onpointerenter = () => {
        if (!btn.disabled) {
          this.focusedIndex = idx;
          this.syncFocusClass();
        }
      };
      this.rootButtons.push(btn);
      menu.appendChild(btn);
    };

    if (hasSaves) {
      addOption(t('title_continue', 'Continue'), 'title-continue', () => void this.callbacks.onContinue(), {
        primary: true,
      });
    }
    addOption(t('title_new_game', 'New Game'), 'title-new-game', () => void this.callbacks.onNewGame(), {
      primary: !hasSaves,
    });
    addOption(
      t('title_load', 'Load Game'),
      'title-load',
      () => {
        this.activeView = 'load';
        this.render();
      },
      { disabled: !hasSaves },
    );
    addOption(t('pause_tab_settings', 'Settings'), 'title-settings', () => {
      this.activeView = 'settings';
      this.render();
    });
    if (this.config.credits && this.config.credits.length > 0) {
      addOption(t('title_credits', 'Credits'), 'title-credits', () => {
        this.activeView = 'credits';
        this.render();
      });
    }

    // Ensure focused index points to an enabled button
    if (!this.rootButtons[this.focusedIndex] || this.rootButtons[this.focusedIndex]?.disabled) {
      const firstEnabled = this.rootButtons.findIndex((b) => !b.disabled);
      this.focusedIndex = firstEnabled >= 0 ? firstEnabled : 0;
    }
    this.syncFocusClass();

    panel.appendChild(menu);
  }

  private renderSubHeader(
    panel: HTMLElement,
    heading: string,
    t: (k: string, f: string) => string,
  ): void {
    const header = document.createElement('div');
    header.className = 'stapler-pause-header';

    const h2 = document.createElement('h2');
    h2.textContent = heading;

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.dataset.testid = 'title-back';
    backBtn.className = 'stapler-btn';
    backBtn.textContent = `← ${t('pause_back', 'Back')}`;
    backBtn.onclick = () => {
      this.activeView = 'root';
      this.render();
    };

    header.append(h2, backBtn);
    panel.appendChild(header);
  }

  private moveFocus(delta: number): void {
    const total = this.rootButtons.length;
    if (total === 0) return;
    for (let step = 1; step <= total; step += 1) {
      const next = (this.focusedIndex + delta * step + total) % total;
      if (!this.rootButtons[next]?.disabled) {
        this.focusedIndex = next;
        this.syncFocusClass();
        return;
      }
    }
  }

  private syncFocusClass(): void {
    this.rootButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-focused', idx === this.focusedIndex);
    });
  }
}
