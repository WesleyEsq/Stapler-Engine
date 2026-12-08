import type { SaveSlotData, UserSettings } from '../types/contracts';
import type { I18nStore } from '../dialogue/I18nStore';

export interface SaveSlotListOptions {
  container: HTMLElement;
  i18n: I18nStore;
  slotIds: ReadonlyArray<number | 'autosave'>;
  saves: Map<number | 'autosave', SaveSlotData>;
  allowSave: boolean;
  onSaveSlot?: (slotId: number | 'autosave') => Promise<void>;
  onLoadSlot: (slotId: number | 'autosave') => Promise<void>;
  onEraseSlot: (slotId: number | 'autosave') => Promise<void>;
}

/**
 * Renders the shared Save / Load / Erase slot list used by both `PauseMenuView`
 * and `TitleScreenView`.
 */
export function renderSaveSlotList(opts: SaveSlotListOptions): void {
  const { container, i18n, slotIds, saves, allowSave, onSaveSlot, onLoadSlot, onEraseSlot } = opts;
  const t = (key: string, fallback: string): string => i18n.getUi(key, fallback);

  const list = document.createElement('div');
  list.className = 'stapler-save-list';

  for (const slotId of slotIds) {
    const data = saves.get(slotId);
    const row = document.createElement('div');
    row.className = 'stapler-save-row';

    const meta = document.createElement('div');
    meta.className = 'stapler-save-meta';

    const slotTitle = document.createElement('div');
    slotTitle.className = 'stapler-save-slot-name';
    slotTitle.textContent =
      slotId === 'autosave'
        ? t('save_autosave', 'Autosave')
        : `${t('save_slot', 'Slot')} ${slotId}`;

    const detail = document.createElement('div');
    detail.className = 'stapler-save-detail';
    if (data) {
      const roomName = i18n.getEnvironmentTitle(data.environmentTitleKey);
      const mins = Math.floor(data.playtimeSeconds / 60);
      const secs = Math.floor(data.playtimeSeconds % 60)
        .toString()
        .padStart(2, '0');
      const dateStr = new Date(data.savedAt).toLocaleString();
      detail.textContent = `${roomName} · ${mins}:${secs} · ${dateStr}`;
    } else {
      detail.textContent = t('save_empty', 'Empty');
    }

    meta.append(slotTitle, detail);

    const actions = document.createElement('div');
    actions.className = 'stapler-save-actions';

    if (allowSave && slotId !== 'autosave' && onSaveSlot) {
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.dataset.testid = `save-slot-${slotId}-save`;
      saveBtn.className = 'stapler-btn';
      saveBtn.textContent = t('save_btn', 'Save');
      saveBtn.onclick = () => void onSaveSlot(slotId);
      actions.appendChild(saveBtn);
    }

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.dataset.testid = `save-slot-${slotId}-load`;
    loadBtn.className = 'stapler-btn';
    loadBtn.textContent = t('load_btn', 'Load');
    loadBtn.disabled = !data;
    loadBtn.onclick = () => void onLoadSlot(slotId);

    const eraseBtn = document.createElement('button');
    eraseBtn.type = 'button';
    eraseBtn.dataset.testid = `save-slot-${slotId}-erase`;
    eraseBtn.className = 'stapler-btn stapler-btn-danger';
    eraseBtn.textContent = t('erase_btn', 'Erase');
    eraseBtn.disabled = !data;
    eraseBtn.onclick = () => void onEraseSlot(slotId);

    actions.append(loadBtn, eraseBtn);
    row.append(meta, actions);
    list.appendChild(row);
  }

  container.appendChild(list);
}

export interface SettingsPanelOptions {
  container: HTMLElement;
  i18n: I18nStore;
  supportedLocales: readonly string[];
  settings: UserSettings;
  onSettingsChanged: (next: UserSettings) => void;
  onRequestRerender: () => void;
}

/**
 * Renders the shared Language & Audio (BGM/SFX/Voice) settings list used by
 * both `PauseMenuView` and `TitleScreenView`.
 */
export function renderSettingsPanel(opts: SettingsPanelOptions): void {
  const { container, i18n, supportedLocales, settings, onSettingsChanged, onRequestRerender } = opts;
  const t = (key: string, fallback: string): string => i18n.getUi(key, fallback);

  const grid = document.createElement('div');
  grid.className = 'stapler-settings-list';

  // Language selector
  const langRow = document.createElement('div');
  langRow.className = 'stapler-setting-row';
  const langLabel = document.createElement('label');
  langLabel.textContent = t('settings_language', 'Language');
  const langSelect = document.createElement('select');
  langSelect.dataset.testid = 'pause-language-select';
  langSelect.className = 'stapler-select';
  for (const loc of supportedLocales) {
    const opt = document.createElement('option');
    opt.value = loc;
    opt.textContent = loc.toUpperCase();
    opt.selected = settings.language === loc;
    langSelect.appendChild(opt);
  }
  langSelect.onchange = () => {
    settings.language = langSelect.value;
    onSettingsChanged({ ...settings });
    onRequestRerender();
  };
  langRow.append(langLabel, langSelect);
  grid.appendChild(langRow);

  // Volume + mute sliders
  const addAudioRow = (
    labelKey: string,
    fallback: string,
    volKey: 'bgmVolume' | 'sfxVolume' | 'voiceVolume',
    muteKey: 'bgmMuted' | 'sfxMuted' | 'voiceMuted',
  ): void => {
    const row = document.createElement('div');
    row.className = 'stapler-setting-row';

    const label = document.createElement('label');
    label.textContent = t(labelKey, fallback);

    const controls = document.createElement('div');
    controls.className = 'stapler-audio-control';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = String(Math.round(settings[volKey] * 100));
    slider.disabled = settings[muteKey];
    slider.oninput = () => {
      settings[volKey] = Number(slider.value) / 100;
      onSettingsChanged({ ...settings });
    };

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'stapler-btn';
    muteBtn.textContent = settings[muteKey]
      ? t('settings_unmute', 'Unmute')
      : t('settings_mute', 'Mute');
    muteBtn.onclick = () => {
      settings[muteKey] = !settings[muteKey];
      onSettingsChanged({ ...settings });
      onRequestRerender();
    };

    controls.append(slider, muteBtn);
    row.append(label, controls);
    grid.appendChild(row);
  };

  addAudioRow('settings_bgm', 'Music (BGM)', 'bgmVolume', 'bgmMuted');
  addAudioRow('settings_sfx', 'Sound Effects (SFX)', 'sfxVolume', 'sfxMuted');
  addAudioRow('settings_voice', 'Voice', 'voiceVolume', 'voiceMuted');

  container.appendChild(grid);
}
