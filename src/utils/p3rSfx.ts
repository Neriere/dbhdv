export type P3rSfxKind = 'hover' | 'switch' | 'open' | 'close' | 'key';

const SFX_STORAGE_KEY = 'dofus_p3r_sfx_enabled_v1';

let audioCtx: AudioContext | null = null;
let lastHoverAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isP3rSfxEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(SFX_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setP3rSfxEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SFX_STORAGE_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent('dofus_sfx_updated', { detail: enabled }));
  } catch {
    // Ignore storage write error
  }
}

export function playP3rSfx(kind: P3rSfxKind): void {
  if (!isP3rSfxEnabled()) return;
  if (kind === 'hover') {
    const now = Date.now();
    if (now - lastHoverAt < 55) return;
    lastHoverAt = now;
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const t0 = ctx.currentTime;
    const tone = (
      f1: number,
      f2: number,
      dur: number,
      wave: OscillatorType,
      vol: number,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1, t0 + delay);
      osc.frequency.exponentialRampToValueAtTime(f2, t0 + delay + dur);
      gain.gain.setValueAtTime(0.0001, t0 + delay);
      gain.gain.linearRampToValueAtTime(vol, t0 + delay + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + delay);
      osc.stop(t0 + delay + dur + 0.01);
    };

    if (kind === 'hover') {
      tone(1220, 1620, 0.04, 'sine', 0.025);
    } else if (kind === 'switch') {
      tone(900, 1360, 0.055, 'sine', 0.045);
      tone(1360, 1820, 0.07, 'triangle', 0.028, 0.035);
    } else if (kind === 'open') {
      tone(680, 1360, 0.07, 'sine', 0.052);
      tone(1020, 2040, 0.09, 'sine', 0.036, 0.05);
    } else if (kind === 'close') {
      tone(740, 320, 0.08, 'sine', 0.045);
    } else if (kind === 'key') {
      tone(1060 + Math.random() * 140, 620, 0.025, 'sine', 0.026);
    }
  } catch {
    // Ignore audio context errors (e.g., autoplay policy)
  }
}
