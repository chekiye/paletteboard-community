import type { AppData, LinkItem, ThemeAccentMap, ThemeAtmosphere, ThemeColorMap, ThemeId, ThemeSkin } from './types';

export type ThemeOption = {
  id: ThemeId;
  name: string;
  description: string;
  colors: string[];
  themeColor: string;
  skin: ThemeSkin;
  // Atmosphere modes this base theme supports; the choice lives in preferences.
  atmospheres: ThemeAtmosphere[];
  accentable?: boolean;
  defaultAccent?: string;
  accentPresets?: string[];
  preview?: string;
  category: '经典布局' | '沉浸场景' | '效率导航';
  layout: 'classic' | 'macos' | 'scene';
  navigation: string;
  capabilities: string[];
};

const SOFT_PRESETS = ['#7dab8d', '#87a5da', '#c6a26c', '#c992a5', '#6cafaf', '#a78bd6'];
const IMMERSIVE_PRESETS = ['#68789f', '#6f8f8a', '#7d7aa8', '#6f7787', '#8a7a6f'];
const VIVID_PRESETS = ['#e07a5f', '#87a5da', '#7dab8d', '#c6a26c', '#a78bd6'];

// Atmosphere support follows the existing CSS coverage: tide attunes the glass
// and immersive skins; mural has a veil for glass, immersive, fresh and macOS.
const ATMOSPHERES_BY_SKIN: Record<ThemeSkin, ThemeAtmosphere[]> = {
  immersive: ['none', 'tide', 'mural'],
  glass: ['none', 'tide', 'mural'],
  fresh: ['none', 'tide', 'mural'],
  macos: ['none', 'tide', 'mural'],
  chalk: ['none'],
  dark: ['none'],
  'glass-night': ['none'],
  color: ['none'],
};

export const themes: ThemeOption[] = [
  { id: 'fresh', name: '柔光', description: '一套骨架，随主色调千变万化', colors: ['#7dab8d', '#87a5da', '#c992a5'], themeColor: '#f6f8f5', skin: 'fresh', atmospheres: ATMOSPHERES_BY_SKIN.fresh, accentable: true, defaultAccent: '#7dab8d', accentPresets: SOFT_PRESETS, category: '经典布局', layout: 'classic', navigation: '侧栏分组 · 工作台组件 · 网址卡片', capabilities: ['主色调', '潮汐与壁画', '组件工作区'] },
  { id: 'chalk', name: '粉笔黑板', description: '黑板、便签与手写温度', colors: ['#1d2b26', '#e9d98f', '#93b8d8'], themeColor: '#1d2b26', skin: 'chalk', atmospheres: ATMOSPHERES_BY_SKIN.chalk, category: '经典布局', layout: 'classic', navigation: '熟悉的分组导航，换成手写黑板', capabilities: ['深色阅读', '组件工作区'] },
  { id: 'glass', name: '液态玻璃', description: '流动色彩与透明玻璃', colors: ['#f4c4a4', '#c9b6f5', '#9ce0e8'], themeColor: '#f7efe9', skin: 'glass', atmospheres: ATMOSPHERES_BY_SKIN.glass, category: '沉浸场景', layout: 'classic', navigation: '经典工作台 · 流动玻璃质感', capabilities: ['潮汐与壁画', '组件工作区'] },
  { id: 'glass-night', name: '玻璃·夜幕', description: '深夜极光与烟熏玻璃', colors: ['#070a13', '#748cff', '#48c9c0'], themeColor: '#070a13', skin: 'glass-night', atmospheres: ATMOSPHERES_BY_SKIN['glass-night'], preview: 'glass-night', category: '沉浸场景', layout: 'classic', navigation: '经典工作台 · 深夜极光', capabilities: ['独立夜幕', '组件工作区'] },
  { id: 'immersive', name: '无界沉浸', description: '没有边界，只有时间', colors: ['#eef1f8', '#68789f', '#cbd4ea'], themeColor: '#eef1f8', skin: 'immersive', atmospheres: ATMOSPHERES_BY_SKIN.immersive, accentable: true, defaultAccent: '#68789f', accentPresets: IMMERSIVE_PRESETS, category: '沉浸场景', layout: 'classic', navigation: '去掉边界的工作台 · 完整导航', capabilities: ['主色调', '潮汐与壁画', '组件工作区'] },
  { id: 'immersive-vivid', name: '无界多彩', description: '没有边界，色彩自由', colors: ['#eef1f8', '#e07a5f', '#87a5da'], themeColor: '#eef1f8', skin: 'immersive', atmospheres: ATMOSPHERES_BY_SKIN.immersive, accentable: true, defaultAccent: '#e07a5f', accentPresets: VIVID_PRESETS, preview: 'immersive-vivid', category: '沉浸场景', layout: 'classic', navigation: '自由色彩的无界工作台', capabilities: ['主色调', '潮汐与壁画', '组件工作区'] },
  { id: 'dark', name: '黑白夜间', description: '纯黑、灰阶与柔白', colors: ['#0b0b0b', '#737373', '#d9d9d9'], themeColor: '#0b0b0b', skin: 'dark', atmospheres: ATMOSPHERES_BY_SKIN.dark, category: '效率导航', layout: 'classic', navigation: '黑白灰 · 无干扰网址导航', capabilities: ['单色夜间', '组件工作区'] },
  { id: 'macos', name: 'macOS 桌面', description: '把常用应用，放进你的 Dock', colors: ['#7c83d9', '#dba6bd', '#8ec9dc'], themeColor: '#b8c5e8', skin: 'macos', atmospheres: ATMOSPHERES_BY_SKIN.macos, preview: 'macos', category: '沉浸场景', layout: 'macos', navigation: '桌面 · Dock · 启动台 · 专注模式', capabilities: ['自定义 Dock', '启动台搜索', '潮汐与壁纸'] },
];

export function themeAtmospheres(id: ThemeId | string | undefined): ThemeAtmosphere[] {
  const theme = themes.find((item) => item.id === id);
  return theme ? theme.atmospheres : ['none'];
}

export function themeAtmosphere(theme: ThemeOption | undefined, atmospheres: Partial<Record<ThemeId, ThemeAtmosphere>> | undefined): ThemeAtmosphere {
  if (!theme) return 'none';
  const chosen = atmospheres?.[theme.id] ?? 'none';
  return theme.atmospheres.includes(chosen) ? chosen : 'none';
}

export function themeColorFor(id: ThemeId | string | undefined): string {
  return themes.find((theme) => theme.id === id)?.themeColor || '#f6f8f5';
}

export function themeOption(id: ThemeId | string | undefined): ThemeOption | undefined {
  return themes.find((theme) => theme.id === id);
}

// Card accents are stored per theme so a color chosen in one skin never leaks into another.
export function themeCardColor(item: { themeColors?: ThemeColorMap }, theme: ThemeId): string | undefined {
  return item.themeColors?.[theme];
}

export function withThemeColor(current: ThemeColorMap | undefined, theme: ThemeId, color: string | undefined): ThemeColorMap | undefined {
  const next: ThemeColorMap = { ...(current || {}) };
  if (color && /^#[0-9a-f]{6}$/i.test(color)) next[theme] = color;
  else delete next[theme];
  return Object.keys(next).length ? next : undefined;
}

export function themeAccentFor(theme: ThemeOption, accents: ThemeAccentMap | undefined): string {
  return accents?.[theme.id] || theme.defaultAccent || '';
}

// ---------- accent palette generation ----------
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function hexToHsl(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(value)) return [210, 20, 50];
  const r = Number.parseInt(value.slice(0, 2), 16) / 255;
  const g = Number.parseInt(value.slice(2, 4), 16) / 255;
  const b = Number.parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness * 100];
  const delta = max - min;
  const saturation = lightness > .5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === r) hue = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
  else if (max === g) hue = ((b - r) / delta + 2) / 6;
  else hue = ((r - g) / delta + 4) / 6;
  return [hue * 360, saturation * 100, lightness * 100];
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const h = ((hue % 360) + 360) % 360;
  const s = clamp(saturation, 0, 100) / 100;
  const l = clamp(lightness, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - chroma / 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(color * 255).toString(16).padStart(2, '0');
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

export const accentVariableNames = [
  '--accent', '--accent-strong', '--accent-soft', '--accent-faint',
  '--card-border', '--card-surface', '--widget-title', '--text',
  '--dialog-text', '--dialog-muted', '--dialog-bg',
  '--immersive-accent', '--immersive-accent-strong',
  '--imm-main', '--imm-page', '--imm-page-2', '--imm-page-3',
  '--imm-ink', '--imm-muted', '--imm-secondary', '--imm-secondary-strong',
  '--imm-secondary-soft', '--imm-secondary-faint', '--imm-card', '--imm-line', '--imm-surface',
  '--paint-bg', '--paint-ink', '--button-text',
  '--surface-soft', '--hover', '--border', '--read-ink', '--read-body', '--read-muted',
  '--soft-accent', '--soft-accent-strong', '--soft-accent-soft', '--soft-accent-faint',
  '--soft-accent-2', '--soft-accent-2-soft', '--soft-accent-2-faint',
  '--soft-accent-3', '--soft-accent-3-soft', '--soft-accent-3-faint',
  '--soft-ink', '--soft-muted', '--soft-line', '--soft-surface',
  '--soft-page', '--soft-page-2', '--soft-white',
];

/** Builds a coherent light palette from one primary color. */
function softPalette(primary: string): Record<string, string> {
  const [hue, saturation, lightness] = hexToHsl(primary);
  const s = clamp(saturation, 30, 68);
  const l = clamp(lightness, 38, 60);
  const accent = hslToHex(hue, s, l);
  const strong = hslToHex(hue, clamp(s + 4, 30, 72), Math.max(24, l - 18));
  const soft = hslToHex(hue, s * .55, 89);
  const faint = hslToHex(hue, s * .36, 94);
  const secondHue = hue + 34;
  const thirdHue = hue - 36;
  const accent2 = hslToHex(secondHue, s * .9, clamp(l + 4, 40, 62));
  const accent2Soft = hslToHex(secondHue, s * .5, 93);
  const accent2Faint = hslToHex(secondHue, s * .35, 95);
  const accent3 = hslToHex(thirdHue, s * .85, clamp(l + 2, 38, 60));
  const accent3Soft = hslToHex(thirdHue, s * .45, 94);
  const accent3Faint = hslToHex(thirdHue, s * .3, 96);
  const ink = hslToHex(hue, 14, 22);
  const muted = hslToHex(hue, 8, 48);
  const line = hslToHex(hue, 16, 89);
  const surface = hslToHex(hue, 26, 98);
  const page = hslToHex(hue, 40, 93);
  const page2 = hslToHex(secondHue, 32, 94);
  return {
    '--accent': accent,
    '--accent-strong': strong,
    '--accent-soft': soft,
    '--accent-faint': faint,
    '--card-border': line,
    '--card-surface': surface,
    '--widget-title': muted,
    '--text': ink,
    '--dialog-text': ink,
    '--dialog-muted': muted,
    '--dialog-bg': surface,
    '--soft-accent': accent,
    '--soft-accent-strong': strong,
    '--soft-accent-soft': soft,
    '--soft-accent-faint': faint,
    '--soft-accent-2': accent2,
    '--soft-accent-2-soft': accent2Soft,
    '--soft-accent-2-faint': accent2Faint,
    '--soft-accent-3': accent3,
    '--soft-accent-3-soft': accent3Soft,
    '--soft-accent-3-faint': accent3Faint,
    '--soft-ink': ink,
    '--soft-muted': muted,
    '--soft-line': line,
    '--soft-surface': surface,
    '--soft-page': page,
    '--soft-page-2': page2,
    '--soft-white': '#ffffff',
  };
}

/** Immersive: main color paints the page; text/buttons/cards share the same hue family. */
function immersivePalette(primary: string): Record<string, string> {
  const [hue, saturation, lightness] = hexToHsl(primary);
  // 黑白（无彩色）输入必须保持灰阶：一旦按有彩色推色相/饱和度，纯黑会被算成棕色。
  const achromatic = saturation < 8;
  const mainS = achromatic ? 0 : clamp(saturation, 32, 65);
  const mainL = achromatic ? clamp(lightness, 10, 88) : clamp(lightness, 40, 64);
  // 文字与背景同色相：之前 +34° 的偏移会让蓝灰变成紫色，和用户选的颜色对不上。
  const secondaryHue = hue;
  const secondaryS = achromatic ? 0 : clamp(saturation * .8, 28, 60);
  const secondaryL = achromatic ? clamp(lightness + 6, 30, 52) : clamp(lightness, 38, 56);
  const secondary = hslToHex(secondaryHue, secondaryS, secondaryL);
  const strong = achromatic
    ? hslToHex(0, 0, clamp(secondaryL - 18, 12, 38))
    : hslToHex(secondaryHue, clamp(secondaryS + 4, 28, 64), Math.max(28, secondaryL - 16));
  const secondarySoft = hslToHex(secondaryHue, secondaryS * .5, achromatic ? 92 : 91);
  const secondaryFaint = hslToHex(secondaryHue, secondaryS * .32, achromatic ? 96 : 96);
  const muted = hslToHex(secondaryHue, achromatic ? 0 : 12, achromatic ? 46 : 50);
  const line = hslToHex(secondaryHue, achromatic ? 0 : 18, achromatic ? 88 : 90);
  const surface = hslToHex(secondaryHue, achromatic ? 0 : 26, achromatic ? 98 : 98);
  const page = hslToHex(hue, mainS * .55, achromatic ? clamp(mainL + 46, 88, 96) : 91);
  const page2 = hslToHex(secondaryHue, mainS * .4, achromatic ? clamp(mainL + 50, 90, 97) : 93);
  const page3 = hslToHex(hue, mainS * .35, achromatic ? clamp(mainL + 52, 91, 97) : 94);
  const card = hslToHex(secondaryHue, secondaryS * .35, achromatic ? 97 : 96);
  return {
    '--accent': secondary,
    '--accent-strong': strong,
    '--accent-soft': secondarySoft,
    '--accent-faint': secondaryFaint,
    // 无界 = 没有边框。
    // --card-border 必须和 theme-immersive.css 的声明一致：JS 写到 :root 的
    // 内联样式优先级高于主题规则，之前返回实色 line，于是选过主色调之后每张
    // 内部磁贴都重新长出了边框。
    //
    // --card-surface 则必须保持实色：弹窗（mail-editor / vault-editor /
    // service-row …）用它当不透明底，改成 transparent 会让对话框透空。
    // 内部磁贴的「白底块」问题不在这里修，而是在 theme-immersive.css 里把
    // --surface-soft 改成混向 transparent（见那边的注释）。
    '--card-border': 'transparent',
    '--card-surface': surface,
    '--widget-title': muted,
    '--text': strong,
    '--dialog-text': strong,
    '--dialog-muted': muted,
    '--dialog-bg': surface,
    '--immersive-accent': secondary,
    '--immersive-accent-strong': strong,
    '--imm-main': hslToHex(hue, mainS, mainL),
    '--imm-page': page,
    '--imm-page-2': page2,
    '--imm-page-3': page3,
    '--imm-ink': strong,
    '--imm-muted': muted,
    '--imm-secondary': secondary,
    '--imm-secondary-strong': strong,
    '--imm-secondary-soft': secondarySoft,
    '--imm-secondary-faint': secondaryFaint,
    '--imm-card': card,
    '--imm-line': line,
    '--imm-surface': surface,
  };
}

/** True when the chosen accent has no hue (black, white, or any grey). */
export function isNeutralAccent(color: string | undefined): boolean {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return false;
  return hexToHsl(color)[1] < 8;
}

const INK_ON_LIGHT = '#0a0d0c';
const INK_ON_DARK = '#ffffff';

/**
 * Ink for text sitting on a solid accent fill. Only the dark theme declared
 * --button-text, so every light skin fell back to white — pale accents like the
 * fresh green or the glass-night periwinkle landed near 2.4:1. Deriving the ink
 * from the accent itself keeps custom colours readable too.
 */
export function buttonInkFor(color: string | undefined): string | undefined {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return undefined;
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= .03928 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => {
    const value = hex.replace('#', '');
    return .2126 * channel(Number.parseInt(value.slice(0, 2), 16))
      + .7152 * channel(Number.parseInt(value.slice(2, 4), 16))
      + .0722 * channel(Number.parseInt(value.slice(4, 6), 16));
  };
  const ratio = (a: number, b: number) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  const accent = luminance(color);
  const onLight = ratio(accent, luminance(INK_ON_LIGHT));
  const onDark = ratio(accent, luminance(INK_ON_DARK));
  return onLight >= onDark ? INK_ON_LIGHT : INK_ON_DARK;
}

/**
 * Page background / text colour chosen independently of the accent.
 * Only the two colours are user-controlled; every other role is derived so
 * cards, borders and muted text keep enough contrast on the new surface.
 */
export function paintVarsFor(background: string | undefined, text: string | undefined): Record<string, string> {
  const valid = (value: string | undefined): value is string => !!value && /^#[0-9a-f]{6}$/i.test(value);
  if (!valid(background) && !valid(text)) return {};
  const vars: Record<string, string> = {};
  if (valid(background)) {
    const [hue, saturation, lightness] = hexToHsl(background);
    const dark = lightness < 50;
    const tint = clamp(saturation, 0, 42);
    vars['--paint-bg'] = background;
    vars['--card-surface'] = hslToHex(hue, tint * .5, dark ? clamp(lightness + 8, 8, 34) : clamp(lightness + 3, 94, 100));
    vars['--surface-soft'] = hslToHex(hue, tint * .4, dark ? clamp(lightness + 13, 12, 40) : clamp(lightness - 3, 90, 99));
    vars['--card-border'] = hslToHex(hue, tint * .45, dark ? clamp(lightness + 20, 20, 48) : clamp(lightness - 10, 74, 92));
    vars['--border'] = vars['--card-border'];
    vars['--hover'] = hslToHex(hue, tint * .4, dark ? clamp(lightness + 17, 16, 44) : clamp(lightness - 5, 86, 97));
    // A background on its own must still produce readable text: pick an ink with
    // enough contrast instead of leaving the theme's original (now invisible) colour.
    if (!valid(text)) {
      const autoInk = dark ? hslToHex(hue, tint * .35, 93) : hslToHex(hue, clamp(saturation, 0, 26), 18);
      const [inkHue, inkS, inkL] = hexToHsl(autoInk);
      const inkTint = clamp(inkS, 0, 30);
      const step = dark ? 12 : -12;
      vars['--paint-ink'] = autoInk;
      vars['--text'] = autoInk;
      vars['--dialog-text'] = autoInk;
      vars['--read-ink'] = autoInk;
      vars['--widget-title'] = hslToHex(inkHue, inkTint, clamp(inkL - step, 22, 84));
      vars['--read-body'] = hslToHex(inkHue, inkTint, clamp(inkL - step * .6, 18, 88));
      vars['--read-muted'] = hslToHex(inkHue, inkTint, clamp(inkL - step * 1.5, 30, 78));
      vars['--dialog-muted'] = vars['--read-muted'];
    }
  }
  if (valid(text)) {
    const [hue, saturation, lightness] = hexToHsl(text);
    const tint = clamp(saturation, 0, 30);
    vars['--paint-ink'] = text;
    vars['--text'] = text;
    vars['--dialog-text'] = text;
    vars['--read-ink'] = text;
    vars['--widget-title'] = hslToHex(hue, tint, clamp(lightness + (lightness > 50 ? -22 : 26), 22, 84));
    vars['--read-body'] = hslToHex(hue, tint, clamp(lightness + (lightness > 50 ? -14 : 18), 18, 88));
    vars['--read-muted'] = hslToHex(hue, tint, clamp(lightness + (lightness > 50 ? -30 : 34), 30, 78));
    vars['--dialog-muted'] = vars['--read-muted'];
  }
  return vars;
}

export function accentVarsFor(theme: ThemeOption | undefined, accent: string | undefined, custom = true): Record<string, string> {
  if (!theme?.accentable) return {};
  if (theme.skin === 'immersive' && !custom) return {};
  const primary = accent || theme.defaultAccent;
  if (!primary || !/^#[0-9a-f]{6}$/i.test(primary)) return {};
  if (theme.skin === 'fresh') return softPalette(primary);
  if (theme.skin === 'immersive') return immersivePalette(primary);
  return {};
}

// ---------- legacy migration ----------
const paletteTheme = new Map<string, ThemeId>();
for (const theme of themes) {
  for (const color of theme.colors) {
    if (!paletteTheme.has(color.toLowerCase())) paletteTheme.set(color.toLowerCase(), theme.id);
  }
}

const colorLuminance = (color: string): number => {
  const hex = color.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return 1;
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= .03928 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
  };
  return .2126 * channel(Number.parseInt(hex.slice(0, 2), 16)) + .7152 * channel(Number.parseInt(hex.slice(2, 4), 16)) + .0722 * channel(Number.parseInt(hex.slice(4, 6), 16));
};

function legacyThemeForColor(color: string): ThemeId {
  const exact = paletteTheme.get(color.toLowerCase());
  if (exact) return exact;
  return colorLuminance(color) < .16 ? 'dark' : 'fresh';
}

// Old atmosphere variants became settings on their base theme. Keep the map
// in sync with server/store.js so client and server migrations agree.
const LEGACY_THEME_MAP: Record<string, { theme: ThemeId; atmosphere: ThemeAtmosphere }> = {
  tide: { theme: 'immersive', atmosphere: 'tide' },
  mural: { theme: 'immersive', atmosphere: 'mural' },
  'fresh-mural': { theme: 'fresh', atmosphere: 'mural' },
  'glass-tide': { theme: 'glass', atmosphere: 'tide' },
  'glass-mural': { theme: 'glass', atmosphere: 'mural' },
  'immersive-vivid-mural': { theme: 'immersive-vivid', atmosphere: 'mural' },
};
const LEGACY_THEME_ORDER = ['tide', 'mural', 'fresh-mural', 'glass-tide', 'glass-mural', 'immersive-vivid-mural'];

// Base keys win; legacy variant keys only fill gaps. The variant currently
// selected by the user overrides its base key so nothing visible changes.
function mergeLegacyThemeKeys<T>(record: Partial<Record<string, T>> | undefined, activeLegacy: string | undefined): Record<string, T> {
  const source = record || {};
  const merged: Record<string, T> = {};
  for (const theme of themes) {
    const value = source[theme.id];
    if (value !== undefined) merged[theme.id] = value;
  }
  const active = activeLegacy ? LEGACY_THEME_MAP[activeLegacy] : undefined;
  if (active && activeLegacy) {
    const value = source[activeLegacy];
    if (value !== undefined) merged[active.theme] = value;
  }
  for (const legacy of LEGACY_THEME_ORDER) {
    const mapping = LEGACY_THEME_MAP[legacy];
    const value = source[legacy];
    if (value !== undefined && merged[mapping.theme] === undefined) merged[mapping.theme] = value;
  }
  return merged;
}

function resolveTheme(rawTheme: string | undefined): { theme: ThemeId; atmosphere: ThemeAtmosphere; legacy: boolean } {
  if (rawTheme && LEGACY_THEME_MAP[rawTheme]) return { ...LEGACY_THEME_MAP[rawTheme], legacy: true };
  const known = themes.find((theme) => theme.id === rawTheme);
  return { theme: known ? known.id : 'fresh', atmosphere: 'none', legacy: false };
}

export function migrateThemeData(data: AppData): AppData {
  let changed = false;
  const rawTheme = data.preferences.theme as string | undefined;
  const resolved = resolveTheme(rawTheme);
  const preferences = { ...data.preferences };

  const activeLegacy = rawTheme && LEGACY_THEME_MAP[rawTheme] ? rawTheme : undefined;
  const accents: Record<string, string> = { ...mergeLegacyThemeKeys(preferences.accents as Partial<Record<string, string>> | undefined, activeLegacy) };
  if (rawTheme === 'color' && !accents.fresh) { accents.fresh = '#87a5da'; changed = true; }
  if (accents.color) {
    if (!accents.fresh) accents.fresh = accents.color;
    delete accents.color;
    changed = true;
  }
  if (Object.keys(accents).length) preferences.accents = accents as ThemeAccentMap;
  else delete preferences.accents;

  const atmospheres: Partial<Record<ThemeId, ThemeAtmosphere>> = {};
  if (preferences.atmospheres && typeof preferences.atmospheres === 'object') {
    for (const theme of themes) {
      const chosen = preferences.atmospheres[theme.id];
      if ((chosen === 'tide' || chosen === 'mural') && theme.atmospheres.includes(chosen)) atmospheres[theme.id] = chosen;
    }
  }
  if (resolved.legacy) atmospheres[resolved.theme] = resolved.atmosphere;

  const rawWallpapers = data.preferences.muralWallpapers;
  const macosWallpaper = rawWallpapers?.macos;
  if (rawTheme === 'macos' && typeof macosWallpaper === 'string' && macosWallpaper.length && !atmospheres.macos) atmospheres.macos = 'mural';
  const wallpapers: Record<string, string> = { ...mergeLegacyThemeKeys(rawWallpapers as Partial<Record<string, string>> | undefined, activeLegacy) };
  for (const [theme, value] of Object.entries(wallpapers)) if (value === 'daily') delete wallpapers[theme];
  if (Object.keys(wallpapers).length) preferences.muralWallpapers = wallpapers as Partial<Record<ThemeId, string>>;
  else delete preferences.muralWallpapers;

  if (resolved.theme !== preferences.theme) { preferences.theme = resolved.theme; changed = true; }
  if (Object.keys(atmospheres).length) preferences.atmospheres = atmospheres;
  else if (preferences.atmospheres) delete preferences.atmospheres;
  if (resolved.legacy || rawTheme === 'color' || JSON.stringify(wallpapers) !== JSON.stringify(rawWallpapers || {})) changed = true;
  if (preferences.atmospheres && JSON.stringify(atmospheres) !== JSON.stringify(data.preferences.atmospheres || {})) changed = true;

  const migrate = <T extends { color?: string; themeColors?: ThemeColorMap }>(item: T): T => {
    let next = item;
    const source = item.themeColors as Partial<Record<string, string>> | undefined;
    const merged = mergeLegacyThemeKeys(source, activeLegacy);
    if (source && JSON.stringify(merged) !== JSON.stringify(source)) {
      next = { ...next, themeColors: merged as ThemeColorMap } as T;
      changed = true;
    }
    const themeColors = next.themeColors as Record<string, string> | undefined;
    if (themeColors?.color) {
      const cleaned: Record<string, string> = { ...themeColors };
      if (!cleaned.fresh) cleaned.fresh = cleaned.color;
      delete cleaned.color;
      next = { ...next, themeColors: cleaned as ThemeColorMap };
      changed = true;
    }
    if (next.color && /^#[0-9a-f]{6}$/i.test(next.color) && !Object.keys(next.themeColors || {}).length) {
      changed = true;
      return { ...next, themeColors: { [legacyThemeForColor(next.color)]: next.color }, color: undefined } as T;
    }
    if (next.color !== undefined) {
      changed = true;
      return { ...next, color: undefined } as T;
    }
    return next;
  };
  const links = data.links.map(migrate);
  const widgets = data.widgets.map(migrate);
  return changed ? { ...data, preferences, links, widgets } : data;
}

// `url` is the default address and always wins unless a LAN override exists and
// the caller explicitly prefers the LAN path. Links without a LAN override
// therefore behave identically under both modes, which is what a plain public
// site (taobao.com, a blog) needs.
export function activeUrl(link: LinkItem, globalMode: 'lan' | 'public' = 'lan'): string {
  if (!link.lanUrl) return link.url;
  if (link.networkMode === 'lan') return link.lanUrl;
  if (link.networkMode === 'public') return link.url;
  return globalMode === 'lan' ? link.lanUrl : link.url;
}

export function networkLabel(link: LinkItem, globalMode: 'lan' | 'public' = 'lan'): string {
  if (!link.lanUrl) return '默认地址';
  if (link.networkMode === 'lan') return '内网优先';
  if (link.networkMode === 'public') return '默认优先';
  return globalMode === 'lan' ? '内网' : '默认';
}