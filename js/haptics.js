// Android-only reward feedback. The preference belongs to this phone, never to a farm save.
import { LocalStorageAdapter } from './storage/localStorageAdapter.js';

const PRIORITY = { light: 1, success: 2, celebrate: 3 };

export class GameHaptics {
  constructor() {
    const cap = globalThis.Capacitor;
    this.plugin = cap?.getPlatform?.() === 'android' && typeof cap.Plugins?.GameHaptics?.play === 'function' ? cap.Plugins.GameHaptics : null;
    this.storage = this.available ? new LocalStorageAdapter() : null;
    this.enabled = this.storage?.get('vibration') !== '0';
    this.pending = null;
    this.queuedAt = 0;
    this.timer = null;
    this.last = -Infinity;
  }

  get available() {
    return this.plugin !== null;
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    this.storage?.set('vibration', this.enabled ? '1' : '0');
    if (!this.enabled) this.cancel();
  }

  play(type = 'success') {
    if (!this.available || !this.enabled || document.hidden || !PRIORITY[type] || performance.now() - this.last < 700) return;
    if (!this.pending || PRIORITY[type] > PRIORITY[this.pending]) this.pending = type;
    // A purchase can complete a quest and earn stickers in the same frame: one effect, the strongest.
    if (this.timer === null) {
      this.queuedAt = performance.now();
      this.timer = setTimeout(() => this.flush(), 50);
    }
  }

  flush() {
    const type = this.pending;
    const expired = performance.now() - this.queuedAt > 250;
    this.cancel();
    if (!type || expired || !this.available || !this.enabled || document.hidden) return;
    this.last = performance.now();
    try {
      Promise.resolve(this.plugin.play({ type })).catch((error) => this.failed(error));
    } catch (error) {
      this.failed(error);
    }
  }

  failed(error) {
    this.plugin = null; // Feedback failure must never interrupt a lesson or the game loop.
    console.warn('Vibration unavailable', error);
  }

  cancel() {
    clearTimeout(this.timer);
    this.timer = this.pending = null;
  }
}
