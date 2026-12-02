/**
 * ARISE: SYSTEM AUDIO ENGINE
 * Uses Web Audio API to synthesize "System" sounds without external assets.
 */

export const SYSTEM_SOUND_STORAGE_KEY = "arise_system_sounds";
const SOUND_PREFERENCE_EVENT = "arise:sound-preference";
let sessionPreference: boolean | undefined;

export function getSystemSoundsEnabled(): boolean {
  if (sessionPreference !== undefined) return sessionPreference;
  if (typeof window === "undefined") return true;
  try { return window.localStorage.getItem(SYSTEM_SOUND_STORAGE_KEY) !== "false"; }
  catch { return true; }
}

export function setSystemSoundsEnabled(enabled: boolean) {
  sessionPreference = enabled;
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(SYSTEM_SOUND_STORAGE_KEY, String(enabled)); } catch { /* In-memory setting still works. */ }
  systemAudio?.refreshPreference();
  window.dispatchEvent(new Event(SOUND_PREFERENCE_EVENT));
}

export function subscribeSystemSounds(listener: () => void) {
  const changed = () => listener();
  const stored = (event: StorageEvent) => {
    if (event.key !== SYSTEM_SOUND_STORAGE_KEY && event.key !== null) return;
    sessionPreference = undefined;
    systemAudio?.refreshPreference();
    listener();
  };
  window.addEventListener(SOUND_PREFERENCE_EVENT, changed);
  window.addEventListener("storage", stored);
  return () => {
    window.removeEventListener(SOUND_PREFERENCE_EVENT, changed);
    window.removeEventListener("storage", stored);
  };
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private initialized = false;

  private init(): boolean {
    if (this.initialized) return true;
    const Context = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return false;
    try { this.ctx = new Context(); } catch { return false; }
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    this.masterGain.gain.value = 0.3; // System volume 30%
    this.initialized = true;
    return true;
  }

  /** Apply mute immediately to sounds that are already playing. */
  refreshPreference() {
    if (this.masterGain) this.masterGain.gain.value = getSystemSoundsEnabled() ? 0.3 : 0;
  }

  private beep(freq: number, type: OscillatorType, duration: number, volume = 1) {
    if (!getSystemSoundsEnabled() || !this.init() || !this.ctx || !this.masterGain) return;
    this.refreshPreference();
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, this.ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  // SOUND PRESETS

  /** Standard UI click */
  playClick() {
    this.beep(800, "sine", 0.1, 0.5);
  }

  /** A short, low strike for each logged hit */
  playHit() {
    this.beep(220, "square", 0.08, 0.35);
  }

  /** Heavier two-note blow when the prescribed target is complete */
  playFinisher() {
    this.beep(110, "sawtooth", 0.25, 0.5);
    setTimeout(() => this.beep(330, "triangle", 0.3, 0.5), 90);
  }

  /** Error or rejection sound */
  playError() {
    this.beep(150, "sawtooth", 0.3, 0.4);
    setTimeout(() => this.beep(100, "sawtooth", 0.4, 0.4), 100);
  }

  /** Success or level up sound */
  playSuccess() {
    const sequence = [440, 554.37, 659.25, 880]; // A4, C#5, E5, A5
    sequence.forEach((freq, i) => {
      setTimeout(() => this.beep(freq, "sine", 0.4, 0.6), i * 100);
    });
  }

  /** A short milestone accent; synthesized locally, with no game audio files. */
  playLevelUp() {
    [523.25, 783.99, 1046.5].forEach((freq, index) => {
      setTimeout(() => this.beep(freq, "triangle", 0.3, 0.4), index * 90);
    });
  }

  /** Rank up (Majestic) */
  playRankUp() {
    const sequence = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5]; // C4 major sequence
    sequence.forEach((freq, i) => {
      setTimeout(() => this.beep(freq, "triangle", 0.6, 0.8), i * 80);
    });
  }

  /** Mana usage / magic effect */
  playMana() {
    this.beep(1200, "sine", 0.8, 0.3);
    // Add frequency sweep for "magic" feel
  }

  /** Dungeon entry sound */
  playDungeon() {
    this.beep(60, "sine", 1.0, 1.0);
    setTimeout(() => this.beep(120, "sine", 0.5, 0.8), 200);
  }
}

export const systemAudio = typeof window !== "undefined" ? new AudioEngine() : null;
