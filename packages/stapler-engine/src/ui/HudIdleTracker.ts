/**
 * Pure Node-testable idle-timer state machine for Animal Crossing-style HUD
 * elements (such as a bottom-left clock that glides into view when the player
 * stops moving or acting, and hides immediately on player activity).
 */
export class HudIdleTracker {
  readonly delaySeconds: number;
  private idleSeconds = 0;
  private visible = false;

  constructor(delaySeconds = 1.5) {
    this.delaySeconds =
      Number.isFinite(delaySeconds) && delaySeconds > 0 ? delaySeconds : 1.5;
  }

  /** Marks active player input/movement, resetting idle time and hiding the idle element. */
  notifyActivity(): boolean {
    const changed = this.visible || this.idleSeconds !== 0;
    this.idleSeconds = 0;
    this.visible = false;
    return changed;
  }

  /** Advances idle time by `dt` seconds; returns `true` when visibility transitions. */
  update(dt: number): boolean {
    if (!Number.isFinite(dt) || dt <= 0) {
      return false;
    }
    this.idleSeconds += dt;
    if (!this.visible && this.idleSeconds >= this.delaySeconds) {
      this.visible = true;
      return true;
    }
    return false;
  }

  isIdleVisible(): boolean {
    return this.visible;
  }

  getIdleSeconds(): number {
    return this.idleSeconds;
  }
}
