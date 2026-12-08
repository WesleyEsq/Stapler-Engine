import type { PauseMenuLayout, SaveSlotData, UserSettings } from '../types/contracts';
import type { I18nStore } from '../dialogue/I18nStore';
import { renderSaveSlotList, renderSettingsPanel } from './MenuSubviews';

export interface PauseMenuCallbacks {
  onResume: () => void;
  onSaveSlot: (slotId: number | 'autosave') => Promise<void>;
  onLoadSlot: (slotId: number | 'autosave') => Promise<void>;
  onEraseSlot: (slotId: number | 'autosave') => Promise<void>;
  onSettingsChanged: (settings: UserSettings) => void;
  onExit?: () => void;
}

export interface PauseMenuViewOptions {
  parent: HTMLElement;
  i18n: I18nStore;
  supportedLocales: readonly string[];
  slotIds: ReadonlyArray<number | 'autosave'>;
  subtitleKey?: string;
  layout?: PauseMenuLayout;
  hasTitleScreen?: boolean;
  callbacks: PauseMenuCallbacks;
}

type HierarchicalSubView = 'root' | 'saves' | 'settings' | 'exit';

/**
 * HTML/CSS Pause Menu overlay supporting two declarative layouts:
 * - `'tabs'` (default): visual-novel-friendly single panel with Save/Load & Settings tabs.
 * - `'hierarchical'`: classic 2-level game pause menu (Resume, Save/Load, Settings, Exit
 *   -> dedicated Level 2 submenus with Back / Esc navigation).
 */
export class PauseMenuView {
  readonly element: HTMLDivElement;

  private readonly i18n: I18nStore;
  private readonly supportedLocales: readonly string[];
  private readonly slotIds: ReadonlyArray<number | 'autosave'>;
  private readonly subtitleKey?: string;
  private readonly layout: PauseMenuLayout;
  private readonly hasTitleScreen: boolean;
  private readonly callbacks: PauseMenuCallbacks;

  private readonly panelEl: HTMLDivElement;
  private currentSettings: UserSettings | null = null;
  private currentSaves = new Map<number | 'autosave', SaveSlotData>();
  private statusSummary: string | null = null;
  private activeTab: 'saves' | 'settings' = 'saves';
  private activeSubView: HierarchicalSubView = 'root';

  constructor(options: PauseMenuViewOptions) {
    this.i18n = options.i18n;
    this.supportedLocales = options.supportedLocales;
    this.slotIds = options.slotIds;
    this.subtitleKey = options.subtitleKey;
    this.layout = options.layout ?? 'tabs';
    this.hasTitleScreen = options.hasTitleScreen ?? false;
    this.callbacks = options.callbacks;

    this.element = document.createElement('div');
    this.element.className = 'stapler-pause-backdrop';
    this.element.hidden = true;

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'stapler-pause-panel';
    this.panelEl.dataset.testid = 'pause-panel';
    this.panelEl.dataset.layout = this.layout;
    this.element.appendChild(this.panelEl);
    options.parent.appendChild(this.element);

    this.element.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
  }

  open(
    settings: UserSettings,
    saves: Map<number | 'autosave', SaveSlotData>,
    statusSummary?: string | null,
  ): void {
    this.currentSettings = { ...settings };
    this.currentSaves = new Map(saves);
    this.statusSummary = statusSummary ?? null;
    this.activeSubView = 'root';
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
    this.activeSubView = 'root';
  }

  isOpen(): boolean {
    return !this.element.hidden;
  }

  /**
   * In `'hierarchical'` mode, returns from a Level 2 submenu back to the Level 1
   * pause menu and returns `true`. Returns `false` when already at root (so `Esc` resumes).
   */
  handleBack(): boolean {
    if (this.layout === 'hierarchical' && this.activeSubView !== 'root') {
      this.activeSubView = 'root';
      this.render();
      return true;
    }
    return false;
  }

  render(): void {
    if (!this.currentSettings) return;
    const t = (key: string, fallback: string): string => this.i18n.getUi(key, fallback);

    this.panelEl.innerHTML = '';
    this.panelEl.classList.toggle(
      'is-compact',
      this.layout === 'hierarchical' && this.activeSubView === 'root',
    );

    if (this.layout === 'hierarchical') {
      this.renderHierarchical(t);
    } else {
      this.renderTabs(t);
    }
  }

  private renderHierarchical(t: (k: string, f: string) => string): void {
    if (this.activeSubView === 'root') {
      const header = document.createElement('div');
      header.className = 'stapler-pause-header is-centered';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'stapler-pause-title-wrap';

      const title = document.createElement('h2');
      title.dataset.testid = 'pause-title';
      title.textContent = t('pause_title', 'Paused');
      titleWrap.appendChild(title);

      if (this.subtitleKey) {
        const subText = t(this.subtitleKey, '');
        if (subText.length > 0) {
          const sub = document.createElement('div');
          sub.className = 'stapler-pause-subtitle';
          sub.textContent = subText;
          titleWrap.appendChild(sub);
        }
      }

      header.appendChild(titleWrap);
      this.panelEl.appendChild(header);

      if (this.statusSummary) {
        const ledgerStrip = document.createElement('div');
        ledgerStrip.className = 'stapler-pause-ledger';
        ledgerStrip.dataset.testid = 'pause-ledger-summary';
        ledgerStrip.textContent = this.statusSummary;
        this.panelEl.appendChild(ledgerStrip);
      }

      const stack = document.createElement('div');
      stack.className = 'stapler-menu-stack';

      const resumeBtn = document.createElement('button');
      resumeBtn.type = 'button';
      resumeBtn.dataset.testid = 'pause-resume';
      resumeBtn.className = 'stapler-btn stapler-btn-primary stapler-menu-item';
      resumeBtn.textContent = t('pause_resume', 'Resume');
      resumeBtn.onclick = () => this.callbacks.onResume();

      const savesBtn = document.createElement('button');
      savesBtn.type = 'button';
      savesBtn.dataset.testid = 'pause-tab-saves';
      savesBtn.className = 'stapler-btn stapler-menu-item';
      savesBtn.textContent = t('pause_tab_saves', 'Save / Load');
      savesBtn.onclick = () => {
        this.activeSubView = 'saves';
        this.render();
      };

      const settingsBtn = document.createElement('button');
      settingsBtn.type = 'button';
      settingsBtn.dataset.testid = 'pause-tab-settings';
      settingsBtn.className = 'stapler-btn stapler-menu-item';
      settingsBtn.textContent = t('pause_tab_settings', 'Settings');
      settingsBtn.onclick = () => {
        this.activeSubView = 'settings';
        this.render();
      };

      stack.append(resumeBtn, savesBtn, settingsBtn);

      if (this.callbacks.onExit) {
        const exitBtn = document.createElement('button');
        exitBtn.type = 'button';
        exitBtn.dataset.testid = 'pause-exit';
        exitBtn.className = 'stapler-btn stapler-btn-danger stapler-menu-item';
        exitBtn.textContent = this.hasTitleScreen
          ? t('pause_exit_title_btn', 'Exit to Title')
          : t('pause_exit', 'Exit');
        exitBtn.onclick = () => {
          this.activeSubView = 'exit';
          this.render();
        };
        stack.appendChild(exitBtn);
      }

      this.panelEl.appendChild(stack);
      return;
    }

    // Level 2 Submenu Header with Back button
    const subTitle =
      this.activeSubView === 'saves'
        ? t('pause_tab_saves', 'Save / Load')
        : this.activeSubView === 'settings'
          ? t('pause_tab_settings', 'Settings')
          : t('pause_exit_heading', 'Return to Title');

    const header = document.createElement('div');
    header.className = 'stapler-pause-header';

    const h2 = document.createElement('h2');
    h2.dataset.testid = 'pause-title';
    h2.textContent = subTitle;

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.dataset.testid = 'pause-back';
    backBtn.className = 'stapler-btn';
    backBtn.textContent = `← ${t('pause_back', 'Back')}`;
    backBtn.onclick = () => {
      this.activeSubView = 'root';
      this.render();
    };

    header.append(h2, backBtn);
    this.panelEl.appendChild(header);

    const body = document.createElement('div');
    body.className = 'stapler-pause-body';

    if (this.activeSubView === 'saves') {
      renderSaveSlotList({
        container: body,
        i18n: this.i18n,
        slotIds: this.slotIds,
        saves: this.currentSaves,
        allowSave: true,
        onSaveSlot: this.callbacks.onSaveSlot,
        onLoadSlot: this.callbacks.onLoadSlot,
        onEraseSlot: this.callbacks.onEraseSlot,
      });
    } else if (this.activeSubView === 'settings') {
      renderSettingsPanel({
        container: body,
        i18n: this.i18n,
        supportedLocales: this.supportedLocales,
        settings: this.currentSettings!,
        onSettingsChanged: this.callbacks.onSettingsChanged,
        onRequestRerender: () => this.render(),
      });
    } else if (this.activeSubView === 'exit') {
      const msg = document.createElement('div');
      msg.className = 'stapler-pause-confirm-msg';
      msg.textContent = this.hasTitleScreen
        ? t(
            'pause_exit_confirm_msg',
            'Return to the Title Screen? Any unsaved progress will be lost.',
          )
        : t('pause_exit_reset_msg', 'Restart the game from the beginning?');

      const actions = document.createElement('div');
      actions.className = 'stapler-pause-confirm-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'stapler-btn';
      cancelBtn.textContent = t('pause_back', 'Back');
      cancelBtn.onclick = () => {
        this.activeSubView = 'root';
        this.render();
      };

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.dataset.testid = 'pause-exit-confirm';
      confirmBtn.className = 'stapler-btn stapler-btn-danger';
      confirmBtn.textContent = t('pause_exit_confirm_btn', 'Confirm Exit');
      confirmBtn.onclick = () => {
        this.callbacks.onExit?.();
      };

      actions.append(cancelBtn, confirmBtn);
      body.append(msg, actions);
    }

    this.panelEl.appendChild(body);
  }

  private renderTabs(t: (k: string, f: string) => string): void {
    // Header + Resume
    const header = document.createElement('div');
    header.className = 'stapler-pause-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'stapler-pause-title-wrap';

    const title = document.createElement('h2');
    title.dataset.testid = 'pause-title';
    title.textContent = t('pause_title', 'Paused');
    titleWrap.appendChild(title);

    if (this.subtitleKey) {
      const sub = document.createElement('div');
      sub.className = 'stapler-pause-subtitle';
      sub.textContent = t(this.subtitleKey, '');
      if (sub.textContent.length > 0) {
        titleWrap.appendChild(sub);
      }
    }

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.dataset.testid = 'pause-resume';
    resumeBtn.className = 'stapler-btn stapler-btn-primary';
    resumeBtn.textContent = t('pause_resume', 'Resume');
    resumeBtn.onclick = () => this.callbacks.onResume();

    header.append(titleWrap, resumeBtn);
    this.panelEl.appendChild(header);

    if (this.statusSummary) {
      const ledgerStrip = document.createElement('div');
      ledgerStrip.className = 'stapler-pause-ledger';
      ledgerStrip.dataset.testid = 'pause-ledger-summary';
      ledgerStrip.textContent = this.statusSummary;
      this.panelEl.appendChild(ledgerStrip);
    }

    // Tabs (Save / Load vs Settings)
    const tabs = document.createElement('div');
    tabs.className = 'stapler-pause-tabs';

    const savesTabBtn = document.createElement('button');
    savesTabBtn.type = 'button';
    savesTabBtn.dataset.testid = 'pause-tab-saves';
    savesTabBtn.className = `stapler-tab ${this.activeTab === 'saves' ? 'is-active' : ''}`;
    savesTabBtn.textContent = t('pause_tab_saves', 'Save / Load');
    savesTabBtn.onclick = () => {
      this.activeTab = 'saves';
      this.render();
    };

    const settingsTabBtn = document.createElement('button');
    settingsTabBtn.type = 'button';
    settingsTabBtn.dataset.testid = 'pause-tab-settings';
    settingsTabBtn.className = `stapler-tab ${this.activeTab === 'settings' ? 'is-active' : ''}`;
    settingsTabBtn.textContent = t('pause_tab_settings', 'Settings');
    settingsTabBtn.onclick = () => {
      this.activeTab = 'settings';
      this.render();
    };

    tabs.append(savesTabBtn, settingsTabBtn);
    this.panelEl.appendChild(tabs);

    // Tab Content
    const body = document.createElement('div');
    body.className = 'stapler-pause-body';

    if (this.activeTab === 'saves') {
      renderSaveSlotList({
        container: body,
        i18n: this.i18n,
        slotIds: this.slotIds,
        saves: this.currentSaves,
        allowSave: true,
        onSaveSlot: this.callbacks.onSaveSlot,
        onLoadSlot: this.callbacks.onLoadSlot,
        onEraseSlot: this.callbacks.onEraseSlot,
      });
    } else {
      renderSettingsPanel({
        container: body,
        i18n: this.i18n,
        supportedLocales: this.supportedLocales,
        settings: this.currentSettings!,
        onSettingsChanged: this.callbacks.onSettingsChanged,
        onRequestRerender: () => this.render(),
      });
    }

    this.panelEl.appendChild(body);
  }
}
