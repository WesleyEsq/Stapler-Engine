import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nStore } from '../dialogue/I18nStore';
import { TitleScreenView, isPressToStartKeyCode } from './TitleScreenView';

class FakeDomElement {
  tagName: string;
  className = '';
  hidden = false;
  disabled = false;
  type = '';
  src = '';
  alt = '';
  draggable = true;
  textContent = '';
  innerHTML = '';
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly children: FakeDomElement[] = [];
  readonly listeners = new Map<string, Set<(e: unknown) => void>>();
  readonly classList = {
    classes: new Set<string>(),
    toggle: (cls: string, force?: boolean) => {
      const add = force !== undefined ? force : !this.classList.classes.has(cls);
      if (add) this.classList.classes.add(cls);
      else this.classList.classes.delete(cls);
    },
    add: (cls: string) => this.classList.classes.add(cls),
    remove: (cls: string) => this.classList.classes.delete(cls),
  };

  onclick: ((e: unknown) => void) | null = null;
  onpointerenter: ((e: unknown) => void) | null = null;

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  append(...nodes: FakeDomElement[]): void {
    this.children.push(...nodes);
  }

  appendChild(node: FakeDomElement): void {
    this.children.push(node);
  }

  addEventListener(type: string, fn: (e: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  dispatch(type: string, event: Record<string, unknown>): void {
    for (const fn of Array.from(this.listeners.get(type) ?? [])) {
      fn(event);
    }
  }

  click(): void {
    this.onclick?.({ stopPropagation: () => {} });
  }
}

describe('TitleScreenView pressToStart gate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('filters modifier keys while accepting regular keys for press-to-start', () => {
    expect(isPressToStartKeyCode('ShiftLeft')).toBe(false);
    expect(isPressToStartKeyCode('ControlRight')).toBe(false);
    expect(isPressToStartKeyCode('AltLeft')).toBe(false);
    expect(isPressToStartKeyCode('MetaLeft')).toBe(false);
    expect(isPressToStartKeyCode('')).toBe(false);

    expect(isPressToStartKeyCode('Space')).toBe(true);
    expect(isPressToStartKeyCode('Enter')).toBe(true);
    expect(isPressToStartKeyCode('KeyW')).toBe(true);
  });

  it('shows press-to-start first when enabled, unlocks via onPressStart on click/key, and skips on return', () => {
    vi.stubGlobal('document', {
      createElement: (tag: string) => new FakeDomElement(tag),
    });

    const parent = new FakeDomElement('DIV');
    const i18n = new I18nStore('en');
    const onPressStart = vi.fn();

    const view = new TitleScreenView({
      parent: parent as unknown as HTMLElement,
      i18n,
      config: {
        backdrop: 'color',
        titleKey: 'title_game',
        pressToStart: true,
        pressToStartKey: 'title_press_start',
      },
      supportedLocales: ['en'],
      slotIds: [1],
      callbacks: {
        onPressStart,
        onContinue: async () => {},
        onNewGame: async () => {},
        onLoadSlot: async () => {},
        onEraseSlot: async () => {},
        onSettingsChanged: () => {},
      },
    });

    const settings = {
      language: 'en',
      bgmVolume: 0.7,
      sfxVolume: 0.85,
      voiceVolume: 0.9,
      bgmMuted: false,
      sfxMuted: false,
      voiceMuted: false,
    };

    view.open(settings, new Map());
    expect(view.isOpen()).toBe(true);
    expect(view.isAwaitingPressStart()).toBe(true);

    // Modifier key does not unlock
    expect(view.handleKeyDown('ShiftLeft')).toBe(false);
    expect(view.isAwaitingPressStart()).toBe(true);
    expect(onPressStart).not.toHaveBeenCalled();

    // Clicking anywhere on title overlay fires onPressStart once and reveals root menu
    (view.element as unknown as FakeDomElement).dispatch('pointerdown', {
      stopPropagation: () => {},
    });
    expect(onPressStart).toHaveBeenCalledTimes(1);
    expect(view.isAwaitingPressStart()).toBe(false);

    // Pressing Space again now acts on root menu (does not re-fire onPressStart)
    view.open(settings, new Map(), { skipPressStart: true });
    expect(view.isAwaitingPressStart()).toBe(false);
    expect(onPressStart).toHaveBeenCalledTimes(1);

    // Non-modifier key on fresh press_start triggers onPressStart
    view.open(settings, new Map());
    expect(view.handleKeyDown('Enter')).toBe(true);
    expect(onPressStart).toHaveBeenCalledTimes(2);
    expect(view.isAwaitingPressStart()).toBe(false);
  });
});
