import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachViewportDragGuard } from './ViewportManager';

interface FakeStyle {
  userSelect?: string;
  touchAction?: string;
  props: Map<string, string>;
  setProperty(name: string, value: string): void;
}

class FakeElement {
  draggable = true;
  readonly tagName: string;
  isContentEditable = false;
  scrollHeight = 100;
  clientHeight = 100;
  scrollWidth = 100;
  clientWidth = 100;
  clientLeft = 0;
  clientTop = 0;
  readonly listeners = new Map<string, Set<(e: unknown) => void>>();
  readonly style: FakeStyle = {
    props: new Map(),
    setProperty: (name: string, value: string) => {
      this.style.props.set(name, value);
    },
  };

  constructor(tagName = 'DIV') {
    this.tagName = tagName;
  }

  addEventListener(type: string, fn: (e: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (e: unknown) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  dispatch(type: string, event: Record<string, unknown>): void {
    for (const fn of Array.from(this.listeners.get(type) ?? [])) {
      fn(event);
    }
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight };
  }
}

describe('attachViewportDragGuard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('applies non-draggable and non-selectable styles to container and canvas', () => {
    const container = new FakeElement('DIV');
    const canvas = new FakeElement('CANVAS');

    const detach = attachViewportDragGuard(
      container as unknown as HTMLElement,
      canvas as unknown as HTMLElement,
    );

    expect(container.draggable).toBe(false);
    expect(container.style.userSelect).toBe('none');
    expect(container.style.props.get('-webkit-user-select')).toBe('none');
    expect(container.style.props.get('-webkit-user-drag')).toBe('none');
    expect(container.style.props.get('-webkit-touch-callout')).toBe('none');
    expect(container.style.touchAction).toBeUndefined();

    expect(canvas.draggable).toBe(false);
    expect(canvas.style.userSelect).toBe('none');
    expect(canvas.style.touchAction).toBe('none');
    expect(canvas.style.props.get('-webkit-user-drag')).toBe('none');

    detach();
  });

  it('prevents dragstart, selectstart, and mousedown defaults on canvas and HUD elements while clearing stray selections', () => {
    const container = new FakeElement('DIV');
    const canvas = new FakeElement('CANVAS');
    const hudButton = new FakeElement('BUTTON');

    const removeAllRanges = vi.fn();
    vi.stubGlobal('window', {
      getSelection: () => ({ isCollapsed: false, removeAllRanges }),
    });

    const detach = attachViewportDragGuard(
      container as unknown as HTMLElement,
      canvas as unknown as HTMLElement,
    );

    const dragPrevent = vi.fn();
    container.dispatch('dragstart', { target: canvas, preventDefault: dragPrevent });
    expect(dragPrevent).toHaveBeenCalledTimes(1);

    const selectPrevent = vi.fn();
    container.dispatch('selectstart', { target: hudButton, preventDefault: selectPrevent });
    expect(selectPrevent).toHaveBeenCalledTimes(1);

    const canvasMouseDownPrevent = vi.fn();
    container.dispatch('mousedown', { target: canvas, preventDefault: canvasMouseDownPrevent });
    expect(canvasMouseDownPrevent).toHaveBeenCalledTimes(1);
    expect(removeAllRanges).toHaveBeenCalledTimes(1);

    const hudMouseDownPrevent = vi.fn();
    container.dispatch('mousedown', { target: hudButton, preventDefault: hudMouseDownPrevent });
    expect(hudMouseDownPrevent).toHaveBeenCalledTimes(1);
    expect(removeAllRanges).toHaveBeenCalledTimes(2);

    detach();
    expect(container.listeners.get('dragstart')?.size ?? 0).toBe(0);
    expect(container.listeners.get('selectstart')?.size ?? 0).toBe(0);
    expect(container.listeners.get('mousedown')?.size ?? 0).toBe(0);
  });

  it('preserves default interaction for native form inputs, selects, and modal scrollbars', () => {
    const container = new FakeElement('DIV');
    const canvas = new FakeElement('CANVAS');
    const slider = new FakeElement('INPUT');
    const select = new FakeElement('SELECT');
    const modal = new FakeElement('DIV');
    modal.scrollHeight = 400;
    modal.clientHeight = 200;
    modal.clientWidth = 200;

    const detach = attachViewportDragGuard(
      container as unknown as HTMLElement,
      canvas as unknown as HTMLElement,
    );

    const selectInputPrevent = vi.fn();
    container.dispatch('selectstart', { target: slider, preventDefault: selectInputPrevent });
    expect(selectInputPrevent).not.toHaveBeenCalled();

    const sliderMouseDownPrevent = vi.fn();
    container.dispatch('mousedown', { target: slider, preventDefault: sliderMouseDownPrevent });
    expect(sliderMouseDownPrevent).not.toHaveBeenCalled();

    const selectMouseDownPrevent = vi.fn();
    container.dispatch('mousedown', { target: select, preventDefault: selectMouseDownPrevent });
    expect(selectMouseDownPrevent).not.toHaveBeenCalled();

    // Clicking on the vertical scrollbar gutter (clientX >= clientWidth) is preserved
    const scrollbarMouseDownPrevent = vi.fn();
    container.dispatch('mousedown', {
      target: modal,
      clientX: 205,
      clientY: 50,
      preventDefault: scrollbarMouseDownPrevent,
    });
    expect(scrollbarMouseDownPrevent).not.toHaveBeenCalled();

    // Clicking inside the modal body (not the scrollbar) still prevents accidental drag/selection
    const modalBodyMouseDownPrevent = vi.fn();
    container.dispatch('mousedown', {
      target: modal,
      clientX: 100,
      clientY: 50,
      preventDefault: modalBodyMouseDownPrevent,
    });
    expect(modalBodyMouseDownPrevent).toHaveBeenCalledTimes(1);

    detach();
  });
});
