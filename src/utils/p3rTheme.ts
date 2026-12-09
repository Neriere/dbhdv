import { DofusTheme } from '../types';

export interface P3rThemePreset {
  value: Exclude<DofusTheme, 'p3r_custom'>;
  label: string;
  hex: string;
}

export const P3R_THEME_PRESETS: P3rThemePreset[] = [
  { value: 'p3r_azul', label: 'Azul', hex: '#00bbff' },
  { value: 'p3r_rojo', label: 'Rojo', hex: '#e6283e' },
  { value: 'p3r_naranjo', label: 'Naranjo', hex: '#ff7a1a' },
  { value: 'p3r_amarillo', label: 'Amarillo', hex: '#f5c400' },
  { value: 'p3r_mono', label: 'B/N', hex: '#e8edf5' },
];

const CUSTOM_HEX_STORAGE_KEY = 'dofus_p3r_custom_hex_v1';
const DEFAULT_CUSTOM_HEX = '#00bbff';

function normalizeHex(hex: string): string {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const [r, g, b] = clean.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return DEFAULT_CUSTOM_HEX;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const full = normalizeHex(hex).slice(1);
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;

  h /= 6;
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function getStoredCustomThemeColor(): string {
  if (typeof window === 'undefined') return DEFAULT_CUSTOM_HEX;
  try {
    const saved = localStorage.getItem(CUSTOM_HEX_STORAGE_KEY);
    return saved ? normalizeHex(saved) : DEFAULT_CUSTOM_HEX;
  } catch {
    return DEFAULT_CUSTOM_HEX;
  }
}

export function setStoredCustomThemeColor(hex: string): string {
  const normalized = normalizeHex(hex);
  if (typeof window === 'undefined') return normalized;
  try {
    localStorage.setItem(CUSTOM_HEX_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage write error
  }
  return normalized;
}

export function normalizeThemeValue(raw: string | null | undefined): DofusTheme {
  if (
    raw === 'p3r_azul' ||
    raw === 'p3r_rojo' ||
    raw === 'p3r_naranjo' ||
    raw === 'p3r_amarillo' ||
    raw === 'p3r_mono' ||
    raw === 'p3r_custom'
  ) {
    return raw;
  }
  if (raw === 'brakmar') return 'p3r_rojo';
  if (raw === 'bonta' || raw === 'calm' || raw === 'pandala') return 'p3r_azul';
  return 'p3r_azul';
}

export function applyP3rThemeToRoot(theme: DofusTheme, customHex?: string): void {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  const style = root.style;

  // Superficies de lectura neutras en grafito/obsidiana para legibilidad sin fatiga
  style.setProperty('--bg-main', '#0c0e14');
  style.setProperty('--bg-surface', '#13161e');
  style.setProperty('--bg-card', '#1b1f2b');
  style.setProperty('--bg-card-hover', '#232938');
  style.setProperty('--bg-input', '#0a0c11');
  style.setProperty('--border-subtle', '#282f40');
  style.setProperty('--border-normal', '#3d465c');

  if (theme === 'p3r_mono') {
    style.setProperty('--c-abyss', '#0b0d13');
    style.setProperty('--c-deep', '#1a1e28');
    style.setProperty('--c-mid', '#242a38');
    style.setProperty('--c-accent', '#f4f7fc');
    style.setProperty('--c-bright', '#ffffff');
    style.setProperty('--c-ink-on-accent', '#090b10');
    style.setProperty('--c-glow', 'rgba(244, 247, 252, 0.30)');
    style.setProperty('--c-tint', 'rgba(244, 247, 252, 0.14)');
    style.setProperty('--c-plane-1', 'rgba(244, 247, 252, 0.12)');
    style.setProperty('--c-plane-2', 'rgba(244, 247, 252, 0.05)');
  } else {
    const preset = P3R_THEME_PRESETS.find((p) => p.value === theme);
    const hex = normalizeHex(
      theme === 'p3r_custom'
        ? customHex || getStoredCustomThemeColor()
        : preset?.hex || DEFAULT_CUSTOM_HEX
    );
    const { r, g, b } = hexToRgb(hex);
    const { h, s, l } = rgbToHsl(r, g, b);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    style.setProperty('--c-abyss', '#0b0d13');
    style.setProperty('--c-deep', `color-mix(in srgb, ${hex} 16%, #0d1018)`);
    style.setProperty('--c-mid', `color-mix(in srgb, ${hex} 26%, #111520)`);
    style.setProperty('--c-accent', hex);
    style.setProperty('--c-bright', `hsl(${h}, 95%, ${Math.min(82, Math.max(66, l + 16))}%)`);
    style.setProperty('--c-ink-on-accent', lum > 0.56 ? '#090b10' : '#ffffff');
    style.setProperty('--c-glow', `rgba(${r}, ${g}, ${b}, 0.38)`);
    style.setProperty('--c-tint', `rgba(${r}, ${g}, ${b}, 0.16)`);
    style.setProperty('--c-plane-1', `rgba(${r}, ${g}, ${b}, 0.22)`);
    style.setProperty('--c-plane-2', `rgba(${r}, ${g}, ${b}, 0.10)`);
  }

  style.setProperty('--text-primary', '#ffffff');
  style.setProperty('--text-secondary', '#dce2ee');
  style.setProperty('--text-muted', '#9aa6bd');
  style.setProperty('--c-surface-inv', '#ffffff');
  style.setProperty('--c-ink-inv', '#090b10');
  style.setProperty('--c-kama', '#ffd166');
  style.setProperty('--profit', '#34d399');
  style.setProperty('--loss', '#fb7185');
  style.setProperty('--border-top-card', 'var(--c-accent)');
  style.setProperty('--border-focus', 'var(--c-bright)');
  style.setProperty('--accent', 'var(--c-accent)');
  style.setProperty('--accent-hover', 'var(--c-bright)');
  style.setProperty('--accent-glow', 'var(--c-tint)');

  root.setAttribute('data-theme', theme);
}
