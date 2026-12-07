import fs from 'node:fs';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Lunar } from 'lunar-javascript';
import { getWidgetConfigValidator, getWidgetManifest } from './core/widget-loader.js';

const dataDir = process.env.DATA_DIR || path.resolve('data');
const file = path.join(dataDir, 'data.json');
const backupDir = path.join(dataDir, 'backups');
let queue = Promise.resolve();
const cleanString = (value, max = 1000) => String(value ?? '').trim().slice(0, max);
const uid = () => crypto.randomUUID();
const BASE_THEME_IDS = ['fresh', 'chalk', 'glass', 'glass-night', 'immersive', 'immersive-vivid', 'dark', 'macos'];
// `color` stays accepted only so legacy inputs and backups can be migrated.
const THEME_IDS = [...BASE_THEME_IDS, 'color'];
// Atmosphere capabilities mirror src/themes.ts and the shipped CSS coverage.
const ATMOSPHERE_SUPPORT = {
  fresh: ['tide', 'mural'],
  glass: ['tide', 'mural'],
  immersive: ['tide', 'mural'],
  'immersive-vivid': ['tide', 'mural'],
  macos: ['tide', 'mural'],
};
// Old standalone atmosphere themes; keep in sync with src/themes.ts.
const LEGACY_THEME_MAP = {
  tide: { theme: 'immersive', atmosphere: 'tide' },
  mural: { theme: 'immersive', atmosphere: 'mural' },
  'fresh-mural': { theme: 'fresh', atmosphere: 'mural' },
  'glass-tide': { theme: 'glass', atmosphere: 'tide' },
  'glass-mural': { theme: 'glass', atmosphere: 'mural' },
  'immersive-vivid-mural': { theme: 'immersive-vivid', atmosphere: 'mural' },
};
const LEGACY_THEME_ORDER = ['tide', 'mural', 'fresh-mural', 'glass-tide', 'glass-mural', 'immersive-vivid-mural'];
const resolveTheme = (rawTheme) => {
  if (rawTheme && LEGACY_THEME_MAP[rawTheme]) return { ...LEGACY_THEME_MAP[rawTheme], legacy: true };
  const theme = rawTheme === 'color' ? 'fresh' : BASE_THEME_IDS.includes(rawTheme) ? rawTheme : 'fresh';
  return { theme, atmosphere: 'none', legacy: false };
};
// Base keys win; legacy variant keys fill gaps, except the variant the user is
// currently on, which wins so the visible theme does not change on upgrade.
// Keys outside BASE_THEME_IDS are marketplace scene ids: pass them through so
// per-theme choices survive round trips even before the store learns the id.
const mergeLegacyThemeKeys = (record, activeLegacy) => {
  const source = record && typeof record === 'object' && !Array.isArray(record) ? record : {};
  const merged = {};
  for (const theme of BASE_THEME_IDS) if (source[theme] !== undefined) merged[theme] = source[theme];
  if (source.color !== undefined) merged.color = source.color;
  for (const [theme, value] of Object.entries(source)) {
    if (merged[theme] === undefined && !LEGACY_THEME_MAP[theme] && theme !== 'color' && /^[a-zA-Z][a-zA-Z0-9-]{0,47}$/.test(theme)) merged[theme] = value;
  }
  const active = activeLegacy ? LEGACY_THEME_MAP[activeLegacy] : undefined;
  if (active && source[activeLegacy] !== undefined) merged[active.theme] = source[activeLegacy];
  for (const legacy of LEGACY_THEME_ORDER) {
    const mapping = LEGACY_THEME_MAP[legacy];
    if (source[legacy] !== undefined && merged[mapping.theme] === undefined) merged[mapping.theme] = source[legacy];
  }
  return merged;
};
const cleanAtmospheres = (value, resolved) => {
  const result = {};
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [theme, atmosphere] of Object.entries(value)) {
      const supported = ATMOSPHERE_SUPPORT[theme];
      if (supported && (atmosphere === 'tide' || atmosphere === 'mural') && supported.includes(atmosphere)) result[theme] = atmosphere;
    }
  }
  if (resolved.legacy) result[resolved.theme] = resolved.atmosphere;
  return result;
};
const THEME_PALETTES = {
  fresh: ['#7dab8d', '#e4c78f', '#b8d7cc'],
  color: ['#87a5da', '#b5a3d5', '#e5b8c5'],
  chalk: ['#1d2b26', '#e9d98f', '#93b8d8'],
  glass: ['#f4c4a4', '#c9b6f5', '#9ce0e8'],
  immersive: ['#eef1f8', '#68789f', '#cbd4ea'],
  dark: ['#0b0b0b', '#737373', '#d9d9d9'],
};
const LEGACY_THEME_COLORS = new Map(Object.entries(THEME_PALETTES).flatMap(([theme, colors]) => colors.map((color) => [color, theme])));
const colorLuminance = (color) => {
  const hex = color.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return 1;
  const channel = (value) => { const normalized = value / 255; return normalized <= .03928 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4; };
  return .2126 * channel(Number.parseInt(hex.slice(0, 2), 16)) + .7152 * channel(Number.parseInt(hex.slice(2, 4), 16)) + .0722 * channel(Number.parseInt(hex.slice(4, 6), 16));
};
const legacyThemeForColor = (color) => {
  const exact = LEGACY_THEME_COLORS.get(color.toLowerCase());
  if (exact) return exact === 'color' ? 'fresh' : exact;
  return colorLuminance(color) < .16 ? 'dark' : 'fresh';
};
const cleanThemeColors = (value, legacyColor, activeLegacy) => {
  const source = mergeLegacyThemeKeys(value, activeLegacy);
  const result = {};
  for (const theme of THEME_IDS) {
    const color = source[theme];
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) result[theme] = color;
  }
  if (!Object.keys(result).length && typeof legacyColor === 'string' && /^#[0-9a-f]{6}$/i.test(legacyColor)) {
    result[legacyThemeForColor(legacyColor)] = legacyColor;
  }
  if (result.color) {
    if (!result.fresh) result.fresh = result.color;
    delete result.color;
  }
  return result;
};
const cleanAccents = (value, activeLegacy) => {
  const source = mergeLegacyThemeKeys(value, activeLegacy);
  const result = {};
  for (const theme of [...BASE_THEME_IDS, ...Object.keys(source).filter((theme) => !BASE_THEME_IDS.includes(theme) && theme !== 'color' && !LEGACY_THEME_MAP[theme])]) {
    const color = source[theme];
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) result[theme] = color;
  }
  if (!result.fresh && typeof source.color === 'string' && /^#[0-9a-f]{6}$/i.test(source.color)) result.fresh = source.color;
  return result;
};
// Per-theme page paint: background and text colour are chosen independently.
const cleanPaints = (value, activeLegacy) => {
  const source = mergeLegacyThemeKeys(value, activeLegacy);
  const result = {};
  const hex = /^#[0-9a-f]{6}$/i;
  const themeIds = [...BASE_THEME_IDS, ...Object.keys(source).filter((theme) => !BASE_THEME_IDS.includes(theme) && theme !== 'color' && !LEGACY_THEME_MAP[theme])];
  for (const theme of themeIds) {
    const entry = source[theme];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const paint = {};
    if (typeof entry.background === 'string' && hex.test(entry.background)) paint.background = entry.background;
    if (typeof entry.text === 'string' && hex.test(entry.text)) paint.text = entry.text;
    if (Object.keys(paint).length) result[theme] = paint;
  }
  return result;
};
// Mural background selections reference library ids; the image bytes live in DATA_DIR.
// A missing id means the daily Bing image for that theme.
const cleanMuralWallpapers = (value, activeLegacy) => {
  const source = mergeLegacyThemeKeys(value, activeLegacy);
  const result = {};
  for (const theme of BASE_THEME_IDS) {
    const id = source[theme];
    if (typeof id === 'string' && id !== 'daily' && /^[a-z0-9-]{1,48}$/i.test(id)) result[theme] = id;
  }
  return result;
};
const themeColorFields = (themeColors, legacyColor, activeLegacy) => {
  const cleaned = cleanThemeColors(themeColors, legacyColor, activeLegacy);
  return Object.keys(cleaned).length ? { themeColors: cleaned } : {};
};
// Desktop pet settings. `enabled` only appears when the user turned the feature
// off, matching the autoBackup convention so old data gains no new key.
const PET_SIZES = [56, 80, 112, 152, 200];
// The first release shipped three sizes (64/96/132); map them onto the five-step
// scale so an existing pet keeps a sensible size instead of falling back to the
// default and looking like the setting was lost.
const PET_SIZE_MIGRATION = { 64: 56, 96: 80, 132: 152 };
const cleanPet = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const slug = typeof value.slug === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(value.slug) ? value.slug : '';
  const pet = {};
  if (value.enabled === false) pet.enabled = false;
  if (slug) pet.slug = slug;
  const raw = Number(value.size);
  const size = PET_SIZES.includes(raw) ? raw : PET_SIZE_MIGRATION[raw];
  if (size) pet.size = size;
  if (value.mode === 'wander') pet.mode = 'wander';
  if (['slow', 'normal', 'fast'].includes(value.pace)) pet.pace = value.pace;
  return Object.keys(pet).length ? pet : undefined;
};

function validUrl(value) {
  try {
    const parsed = new URL(String(value));
    return ['http:', 'https:'].includes(parsed.protocol) && parsed.hostname.length > 0;
  } catch { return false; }
}

export function validateData(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.groups) || !Array.isArray(input.links) || !Array.isArray(input.widgets)) throw new Error('配置格式不正确');
  if (input.groups.length > 100 || input.links.length > 5000 || input.widgets.length > 100) throw new Error('项目数量超出限制');
  const pref = input.preferences || {};
  const rawTheme = pref.theme;
  const resolved = resolveTheme(rawTheme);
  const theme = resolved.theme;
  const activeLegacy = rawTheme && LEGACY_THEME_MAP[rawTheme] ? rawTheme : undefined;
  const accents = cleanAccents(pref.accents, activeLegacy);
  if (rawTheme === 'color' && !accents.fresh) accents.fresh = '#87a5da';
  const paints = cleanPaints(pref.paints, activeLegacy);
  const muralWallpapers = cleanMuralWallpapers(pref.muralWallpapers, activeLegacy);
  const atmospheres = cleanAtmospheres(pref.atmospheres, resolved);
  // macOS used to treat a picked wallpaper as an opt-in; keep that intent.
  if (!atmospheres.macos && theme === 'macos' && pref.muralWallpapers && typeof pref.muralWallpapers.macos === 'string' && pref.muralWallpapers.macos.length) {
    atmospheres.macos = 'mural';
  }
  const groupIds = new Set();
  const groups = input.groups.map((group) => {
    if (!cleanString(group.name, 60) || !['service', 'bookmark'].includes(group.kind)) throw new Error('分组名称或类型无效');
    const id = cleanString(group.id, 80) || `group-${uid()}`;
    if (groupIds.has(id)) throw new Error('分组 ID 重复');
    groupIds.add(id);
    // Uploaded group logos are served as `/api/icons/<uuid>.<ext>` (51 chars
    // for a PNG), so the old 40-char cap truncated the path and the logo broke
    // after the next data save. Keep the same allowance as link icons.
    return { id, name: cleanString(group.name, 60), description: cleanString(group.description, 180), icon: cleanString(group.icon, 500) || 'Folder', color: /^#[0-9a-f]{6}$/i.test(group.color) ? group.color : '#87a78f', kind: group.kind, ...(['detailed', 'compact', 'icons'].includes(group.cardStyle) ? { cardStyle: group.cardStyle } : {}), ...(group.hidden === true ? { hidden: true } : {}) };
  });
  const linkIds = new Set();
  const links = input.links.map((link) => {
    // Accept both models. New data sends `url` + optional `lanUrl`; legacy data
    // sent the LAN address as `url` and the public domain as `publicUrl`.
    const legacyPublic = cleanString(link.publicUrl, 2000);
    const lanUrl = cleanString(link.lanUrl, 2000);
    const url = cleanString(link.url, 2000);
    if (!cleanString(link.name, 120) || !validUrl(url) || !groupIds.has(link.groupId)) throw new Error(`项目“${cleanString(link.name, 60) || '未命名'}”的名称、网址或分组无效`);
    const id = cleanString(link.id, 80) || `link-${uid()}`;
    if (linkIds.has(id)) throw new Error('项目 ID 重复');
    linkIds.add(id);
    // A legacy record has publicUrl and no lanUrl: the public domain is the
    // default address, the old `url` becomes the LAN override.
    const migrated = legacyPublic && validUrl(legacyPublic) && !lanUrl && legacyPublic !== url
      ? { url: legacyPublic, lanUrl: validUrl(url) ? url : undefined }
      : { url, lanUrl: lanUrl && validUrl(lanUrl) && lanUrl !== url ? lanUrl : undefined };
    return { id, groupId: link.groupId, name: cleanString(link.name, 120), url: migrated.url, ...(migrated.lanUrl ? { lanUrl: migrated.lanUrl } : {}), ...(link.networkMode === 'lan' && migrated.lanUrl ? { networkMode: 'lan' } : link.networkMode === 'public' ? { networkMode: 'public' } : {}), ...(link.preferredNetwork === 'global' ? { preferredNetwork: 'global' } : link.preferredNetwork === 'public' ? { preferredNetwork: 'public' } : { preferredNetwork: 'lan' }), description: cleanString(link.description, 240), icon: cleanString(link.icon, 500), abbr: cleanString(link.abbr, 12), ...themeColorFields(link.themeColors, link.color, activeLegacy), ...(['1x1','1x2','2x1','2x2','2x4','4x4','1xfull'].includes(link.cardSize) ? { cardSize: link.cardSize } : { cardSize: link.cardSize === 'small' ? '1x1' : link.cardSize === 'large' ? '2x4' : '2x1' }), ...(link.container ? { container: cleanString(link.container, 100) } : {}), favorite: !!link.favorite, pinned: !!link.pinned };
  });
  const widgetTypes = ['weather', 'countdown', 'nas', 'notes', 'favorites', 'quote', 'clock', 'sticky', 'checklist', 'shortcuts', 'rss', 'quickSearch', 'recent', 'health', 'music', 'downloader', 'dailyMedia', 'magpie', 'calculator', 'muyu', 'anniversary', 'whatToEat', 'habits', 'hotList', 'dailyEnglish', 'holiday', 'pomodoro', 'offWork', 'vault', 'mail', 'disk'];
  const sizes = ['1x1', '1x2', '2x1', '2x2', '2x4', '4x4', '1xfull'];
  // Metric ids the disk widget understands; anything else in a saved layout is
  // dropped rather than handed to the renderer.
  const diskMetricIds = ['life', 'eol', 'written', 'writtenToday', 'capacity', 'model', 'writeRate', 'temperature', 'kind', 'trend'];
  const legacySizes = { small: '1x1', medium: '2x1', large: '4x4', wide: '1xfull' };
  const widgetIds = new Set();
  // Structured widget config (arrays/objects such as calculator history or pomodoro timer)
  // is kept as a sanitized deep copy with bounded size.
  const cleanConfigValue = (value, depth = 0, bounds = {}) => {
    const maxStringLength = bounds.maxStringLength ?? 600;
    const maxDepth = bounds.maxDepth ?? 4;
    const maxKeys = bounds.maxKeys ?? 60;
    const maxArrayItems = bounds.maxArrayItems ?? 64;
    if (['string', 'number', 'boolean'].includes(typeof value)) return typeof value === 'string' ? cleanString(value, maxStringLength) : value;
    if (depth >= maxDepth) return undefined;
    if (Array.isArray(value)) return value.slice(0, maxArrayItems).map((item) => cleanConfigValue(item, depth + 1, bounds)).filter((item) => item !== undefined);
    if (value && typeof value === 'object') {
      const result = {};
      for (const [key, item] of Object.entries(value).slice(0, maxKeys)) {
        const cleaned = cleanConfigValue(item, depth + 1, bounds);
        if (cleaned !== undefined) result[cleanString(key, 50)] = cleaned;
      }
      return Object.keys(result).length ? result : undefined;
    }
    return undefined;
  };
  const widgetTypePattern = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
  const widgets = input.widgets.map((widget) => {
    // Built-in types keep their whitelist. A well-formed type this build does
    // not know (disabled or third-party widget) is preserved instead of throwing
    // away the user's layout; malformed types are still refused.
    const known = widgetTypes.includes(widget.type);
    if (!known && !(typeof widget.type === 'string' && widgetTypePattern.test(widget.type))) throw new Error('不支持的组件类型');
    const id = cleanString(widget.id, 80) || `widget-${uid()}`;
    if (widgetIds.has(id)) throw new Error('组件 ID 重复');
    widgetIds.add(id);
    const limits = getWidgetManifest(widget.type)?.storage?.configLimits || {};
    // Manifest limits can only tighten the host ceilings from the spec.
    const bounds = {
      maxStringLength: 600,
      maxDepth: Math.min(4, Number.isFinite(limits.maxDepth) ? Math.max(1, limits.maxDepth) : 4),
      maxKeys: Math.min(60, Number.isFinite(limits.maxKeys) ? Math.max(1, limits.maxKeys) : 60),
      maxArrayItems: Math.min(64, Number.isFinite(limits.maxArrayItems) ? Math.max(0, limits.maxArrayItems) : 64),
    };
    const topKeys = Math.min(40, Number.isFinite(limits.maxKeys) ? Math.max(1, limits.maxKeys) : 40);
    let source = widget.config;
    const validator = getWidgetConfigValidator(widget.type);
    if (validator) {
      const validated = validator(source && typeof source === 'object' && !Array.isArray(source) ? source : {});
      source = validated && typeof validated === 'object' && !Array.isArray(validated) ? validated : {};
    }
    const config = {};
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      for (const [key, value] of Object.entries(source).slice(0, topKeys)) {
        const cleaned = cleanConfigValue(value, 0, bounds);
        if (cleaned !== undefined) config[cleanString(key, 50)] = cleaned;
      }
    }
    if (widget.type === 'nas' && widget.config?.nasLayouts && typeof widget.config.nasLayouts === 'object' && !Array.isArray(widget.config.nasLayouts)) {
      const layouts = {};
      for (const size of sizes) {
        const source = widget.config.nasLayouts[size];
        if (!Array.isArray(source)) continue;
        const items = source.slice(0, 24).filter((item) => item && typeof item.id === 'string' && typeof item.metric === 'string' && [1, 2, 3, 4].includes(item.span) && ['standard', 'detailed', 'chart'].includes(item.detail)).map((item) => ({ id: cleanString(item.id, 80), metric: cleanString(item.metric, 50), span: item.span, detail: item.detail }));
        if (items.length) layouts[size] = items;
      }
      if (Object.keys(layouts).length) config.nasLayouts = layouts;
    }
    if (widget.type === 'magpie' && widget.config?.magpieLayouts && typeof widget.config.magpieLayouts === 'object' && !Array.isArray(widget.config.magpieLayouts)) {
      const layouts = {};
      for (const size of sizes) {
        const source = widget.config.magpieLayouts[size];
        if (!Array.isArray(source)) continue;
        const items = source.slice(0, 24).filter((item) => item && typeof item.id === 'string' && typeof item.metric === 'string' && [1, 2, 3, 4].includes(item.span) && ['standard', 'detailed', 'chart'].includes(item.detail)).map((item) => ({ id: cleanString(item.id, 80), metric: cleanString(item.metric, 50), span: item.span, detail: item.detail }));
        if (items.length) layouts[size] = items;
      }
      if (Object.keys(layouts).length) config.magpieLayouts = layouts;
    }
    // The disk widget remembers a metric selection per size, so resizing never
    // destroys a layout that was tuned on a bigger card.
    if (widget.type === 'disk' && widget.config?.diskMetrics && typeof widget.config.diskMetrics === 'object' && !Array.isArray(widget.config.diskMetrics)) {
      const memory = {};
      for (const size of sizes) {
        const source = widget.config.diskMetrics[size];
        if (!Array.isArray(source)) continue;
        const ids = source.slice(0, 24).filter((id) => typeof id === 'string' && diskMetricIds.includes(id));
        if (ids.length) memory[size] = [...new Set(ids)];
      }
      if (Object.keys(memory).length) config.diskMetrics = memory;
    }
    const size = sizes.includes(widget.size) ? widget.size : legacySizes[widget.size] || '2x1';
    return { id, type: widget.type, size, ...themeColorFields(widget.themeColors, widget.color, activeLegacy), config };
  });
  // Per-widget state for modular widgets. Only written when the caller supplied
  // it, so existing data gains no new top-level key.
  const widgetStates = {};
  let stateBytes = 0;
  if (input.widgetStates && typeof input.widgetStates === 'object' && !Array.isArray(input.widgetStates)) {
    for (const [id, state] of Object.entries(input.widgetStates).slice(0, 100)) {
      if (id.length > 80 || (!widgetIds.has(id) && !widgetTypePattern.test(id))) continue;
      if (!state || typeof state !== 'object' || Array.isArray(state)) continue;
      if (Buffer.byteLength(JSON.stringify(state)) > 64 * 1024) throw Object.assign(new Error('组件状态超过 64 KiB 上限'), { status: 400, code: 'STATE_TOO_LARGE' });
      const cleaned = cleanConfigValue(state, 0, { maxStringLength: 2000, maxDepth: 4, maxKeys: 60, maxArrayItems: 64 });
      if (cleaned === undefined) continue;
      const bytes = Buffer.byteLength(JSON.stringify(cleaned));
      if (bytes > 64 * 1024) throw Object.assign(new Error('组件状态超过 64 KiB 上限'), { status: 400, code: 'STATE_TOO_LARGE' });
      stateBytes += bytes;
      if (stateBytes > 1024 * 1024) throw Object.assign(new Error('组件状态总量超过 1 MiB 上限'), { status: 400, code: 'STATE_TOO_LARGE' });
      widgetStates[id] = cleaned;
    }
  }
  const countdowns = Array.isArray(pref.countdowns) ? pref.countdowns.slice(0, 100).filter((date) => cleanString(date.label, 80) && /^\d{4}-\d{2}-\d{2}$/.test(date.date) && !Number.isNaN(new Date(`${date.date}T00:00:00`).getTime())).map((date) => ({ id: cleanString(date.id, 80) || `date-${uid()}`, label: cleanString(date.label, 80), date: date.date, ...(date.annual ? { annual: true } : {}), ...(date.calendar === 'lunar' ? { calendar: 'lunar' } : {}) })) : [];
  const validCalendarDate = (date) => {
    if (date.calendar !== 'lunar') return true;
    const [year, month, day] = date.date.split('-').map(Number);
    if (month < 1 || month > 12 || day < 1 || day > 30 || (!date.annual && (year < 1900 || year > 2100))) return false;
    try { const lunar = Lunar.fromYmd(date.annual ? 2000 : year, month, day); return lunar.getMonth() === month && lunar.getDay() === day; } catch { return false; }
  };
  const validCountdowns = Array.isArray(pref.countdowns) ? pref.countdowns.slice(0, 100).filter((date) => cleanString(date.label, 80) && /^\d{4}-\d{2}-\d{2}$/.test(date.date) && !Number.isNaN(new Date(`${date.date}T00:00:00`).getTime()) && validCalendarDate(date)).map((date) => ({ id: cleanString(date.id, 80) || `date-${uid()}`, label: cleanString(date.label, 80), date: date.date, ...(date.annual ? { annual: true } : {}), ...(date.calendar === 'lunar' ? { calendar: 'lunar' } : {}) })) : [];
  const fontScaleValue = Number(pref.fontScale);
  const fontScale = Number.isInteger(fontScaleValue) && fontScaleValue >= 1 && fontScaleValue <= 6 ? fontScaleValue : 4;
  const todos = Array.isArray(input.todos) ? input.todos.slice(0, 1000).map((todo) => ({ id: cleanString(todo.id, 80) || `todo-${uid()}`, text: cleanString(todo.text, 500), done: !!todo.done })).filter((todo) => todo.text) : [];
  const recent = Array.isArray(input.recent) ? input.recent.filter((item) => linkIds.has(item.id) && !Number.isNaN(Date.parse(item.visitedAt))).slice(0, 30).map((item) => ({ id: item.id, visitedAt: item.visitedAt })) : [];
  const builtinEngines = ['bing', 'baidu', 'google'];
  const searchEngines = Array.isArray(pref.searchEngines) ? pref.searchEngines.slice(0, 10).filter((engine) => engine && cleanString(engine.name, 30) && /^https?:\/\/\S+$/i.test(cleanString(engine.url, 500))).map((engine) => ({ id: cleanString(engine.id, 80) || `engine-${uid()}`, name: cleanString(engine.name, 30), url: cleanString(engine.url, 500) })) : [];
  const searchEngine = builtinEngines.includes(pref.searchEngine) || searchEngines.some((engine) => engine.id === pref.searchEngine) ? pref.searchEngine : 'bing';
  // 习惯养成 / 纪念日 / 今天吃什么 / 电子木鱼 / 番茄钟 的业务数据；缺省即从未使用。
  const habits = Array.isArray(input.habits) ? input.habits.slice(0, 50).filter((habit) => cleanString(habit.name, 24)).map((habit) => ({ id: cleanString(habit.id, 80) || `habit-${uid()}`, name: cleanString(habit.name, 24), emoji: cleanString(habit.emoji, 8) || '🎯', target: Math.min(999, Math.max(1, Math.round(Number(habit.target) || 1))), unit: cleanString(habit.unit, 6), daily: habit.daily !== false, createdAt: cleanString(habit.createdAt, 40) })) : [];
  const habitLog = {};
  if (input.habitLog && typeof input.habitLog === 'object' && !Array.isArray(input.habitLog)) {
    for (const [habitId, days] of Object.entries(input.habitLog).slice(0, 50)) {
      if (!days || typeof days !== 'object' || Array.isArray(days)) continue;
      const entries = Object.entries(days).filter(([day]) => /^\d{4}-\d{2}-\d{2}$/.test(day)).slice(0, 500).map(([day, count]) => [day, Math.min(9999, Math.max(0, Math.round(Number(count) || 0)))]);
      if (entries.length) habitLog[cleanString(habitId, 80)] = Object.fromEntries(entries);
    }
  }
  const anniversaries = Array.isArray(input.anniversaries) ? input.anniversaries.slice(0, 100).filter((item) => cleanString(item.name, 40) && /^\d{4}-\d{2}-\d{2}$/.test(item.date || '')).map((item) => ({ id: cleanString(item.id, 80) || `memo-${uid()}`, name: cleanString(item.name, 40), date: item.date, kind: item.kind === 'countdown' ? 'countdown' : 'countup', calendar: item.calendar === 'lunar' ? 'lunar' : 'solar', ...(item.annual && item.kind === 'countdown' ? { annual: true } : {}), ...(item.category ? { category: cleanString(item.category, 12) } : {}), emoji: cleanString(item.emoji, 8) || '❤️' })) : [];
  let foodMenu;
  if (input.foodMenu && typeof input.foodMenu === 'object') {
    const categories = Array.isArray(input.foodMenu.categories) ? input.foodMenu.categories.slice(0, 24).map((category) => ({ id: cleanString(category.id, 24), name: cleanString(category.name, 12), dishes: Array.isArray(category.dishes) ? category.dishes.slice(0, 400).map((dish) => cleanString(dish, 40)).filter(Boolean) : [] })).filter((category) => category.id && category.name) : [];
    const history = Array.isArray(input.foodMenu.history) ? input.foodMenu.history.slice(0, 300).filter((item) => cleanString(item.name, 40)).map((item) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? item.date : '', name: cleanString(item.name, 40), at: cleanString(item.at, 40) })) : [];
    if (categories.length || history.length) foodMenu = { categories, history };
  }
  const muyu = input.muyu && typeof input.muyu === 'object' ? { merit: Math.min(1e12, Math.max(0, Math.round(Number(input.muyu.merit) || 0))), date: /^\d{4}-\d{2}-\d{2}$/.test(input.muyu.date || '') ? input.muyu.date : '', today: Math.min(999999, Math.max(0, Math.round(Number(input.muyu.today) || 0))), milestone: Math.min(1e12, Math.max(0, Math.round(Number(input.muyu.milestone) || 0))) } : undefined;
  const pomodoroStat = input.pomodoro && typeof input.pomodoro === 'object' ? { date: /^\d{4}-\d{2}-\d{2}$/.test(input.pomodoro.date || '') ? input.pomodoro.date : '', completed: Math.min(999, Math.max(0, Math.round(Number(input.pomodoro.completed) || 0))), minutes: Math.min(99999, Math.max(0, Math.round(Number(input.pomodoro.minutes) || 0))) } : undefined;
  // Desktop pet: which pet is shown, how big, and whether it wanders. The
  // position lives in localStorage because it differs per screen, so it never
  // reaches this file. Missing means the feature is on with the default pet.
  const pet = cleanPet(pref.pet);
  return {
    version: 1, revision: Number.isSafeInteger(input.revision) && input.revision >= 0 ? input.revision : 0, groups, links, widgets,
    ...(Object.keys(widgetStates).length ? { widgetStates } : {}),
    preferences: {
      name: cleanString(pref.name, 60) || '朋友', title: cleanString(pref.title, 80) || '我的导航', mode: pref.mode === 'minimal' ? 'minimal' : 'workspace',
      weatherCity: cleanString(pref.weatherCity, 100) || '顺德', countdowns,
      fontScale,
      searchEngine,
      ...(searchEngines.length ? { searchEngines } : {}),
      minimalIds: Array.isArray(pref.minimalIds) ? pref.minimalIds.filter((id) => linkIds.has(id)).slice(0, 8) : [],
      // Built-in sidebar sections the user chose to hide. A fixed whitelist, so
      // an unknown id can never accumulate in the saved data.
      ...(Array.isArray(pref.hiddenSpaces) && pref.hiddenSpaces.filter((id) => ['music-space', 'favorites', 'service-health'].includes(id)).length
        ? { hiddenSpaces: [...new Set(pref.hiddenSpaces.filter((id) => ['music-space', 'favorites', 'service-health'].includes(id)))] }
        : {}),
      dockIds: Array.isArray(pref.dockIds) ? [...new Set(pref.dockIds.filter((id) => typeof id === 'string' && linkIds.has(id)))].slice(0, 12) : [],
      theme, appearance: pref.appearance === 'dark' ? 'dark' : 'light', ...(Object.keys(atmospheres).length ? { atmospheres } : {}), sidebarCollapsed: !!pref.sidebarCollapsed, ...(Object.keys(accents).length ? { accents } : {}),
      ...(Object.keys(paints).length ? { paints } : {}),
      ...(Object.keys(muralWallpapers).length ? { muralWallpapers } : {}),
      // 自动备份默认开启：只有显式 false 才落盘，省得老数据多出一个字段。
      ...(pref.autoBackup === false ? { autoBackup: false } : {}),
      networkMode: pref.networkMode === 'public' ? 'public' : 'lan', cardStyle: ['detailed', 'compact', 'icons'].includes(pref.cardStyle) ? pref.cardStyle : 'detailed', welcomeModule: ['summary', 'shortcuts', 'clock'].includes(pref.welcomeModule) ? pref.welcomeModule : 'summary',
      ...(pet ? { pet } : {}),
    },
    note: cleanString(input.note, 10000), todos, recent,
    stickyNotes: Array.isArray(input.stickyNotes) ? input.stickyNotes.slice(0, 200).filter((note) => cleanString(note.text, 2000)).map((note) => ({ id: cleanString(note.id, 80) || `sticky-${uid()}`, text: cleanString(note.text, 2000), color: ['yellow', 'blue', 'pink', 'green', 'purple'].includes(note.color) ? note.color : 'yellow' })) : [],
    checklist: Array.isArray(input.checklist) ? input.checklist.slice(0, 1000).filter((todo) => cleanString(todo.text, 500)).map((todo) => ({ id: cleanString(todo.id, 80) || `check-${uid()}`, text: cleanString(todo.text, 500), done: !!todo.done })) : [],
    ...(habits.length ? { habits } : {}),
    ...(Object.keys(habitLog).length ? { habitLog } : {}),
    ...(anniversaries.length ? { anniversaries } : {}),
    ...(foodMenu ? { foodMenu } : {}),
    ...(muyu ? { muyu } : {}),
    ...(pomodoroStat ? { pomodoro: pomodoroStat } : {}),
  };
}

// Older data stored the LAN address in `url` and the public domain in
// `publicUrl`. The UI now treats `url` as the default address and `lanUrl` as the
// optional LAN override, so swap them on read. Returning the same object when
// nothing needs moving keeps this a no-op for already-migrated data.
export function migrateLinkAddresses(data) {
  if (!data || !Array.isArray(data.links)) return data;
  let changed = false;
  const links = data.links.map((link) => {
    if (!link || !link.publicUrl) return link;
    if (link.lanUrl) {
      // Already migrated; drop the stale legacy field.
      changed = true;
      const { publicUrl, ...rest } = link;
      return rest;
    }
    const lan = link.url;
    changed = true;
    const { publicUrl, ...rest } = link;
    return { ...rest, url: link.publicUrl, ...(lan && lan !== link.publicUrl ? { lanUrl: lan } : {}) };
  });
  return changed ? { ...data, links } : data;
}

export async function readData() {
  return migrateLinkAddresses(JSON.parse(await readFile(file, 'utf8')));
}

// Turn the raw permission errors a bind mount produces into something the user
// can act on. The usual cause is a host-owned ./data directory combined with a
// container user that does not match it.
const explainPermission = (error) => {
  if (!['EACCES', 'EPERM', 'EROFS'].includes(error?.code)) return error;
  const hint = new Error(`数据目录不可写（${error.code}）：${dataDir}。请确认该目录对容器用户可写——compose 里设置 PUID/PGID 与宿主机目录属主一致，或执行 chown -R 1000:1000 ${dataDir}`);
  hint.code = error.code;
  hint.status = 500;
  return hint;
};

const BACKUP_INTERVAL_MS = 30 * 60 * 1000;
const BACKUP_LIMIT = 5;

// Newest first. Ordering on the recorded mtime (not the file name) stays
// correct when several snapshots land in the same millisecond.
async function listBackupEntries() {
  const names = await readdir(backupDir).catch((error) => { if (error.code === 'ENOENT') return []; throw error; });
  const entries = [];
  for (const name of names) {
    if (!/^[\w:.-]+\.json$/.test(name)) continue;
    try {
      const info = await stat(path.join(backupDir, name));
      if (info.isFile()) entries.push({ name, mtimeMs: info.mtimeMs, size: info.size });
    } catch { /* removed while we looked */ }
  }
  return entries.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));
}

// Snapshots are throttled: ordinary saves keep at most one per 30 minutes. The
// check reads the newest snapshot's mtime from disk, so a restart cannot bypass
// it. Forced snapshots (restore, import, startup migration) always run.
async function backup({ force = false } = {}) {
  try {
    // Only snapshot data that can actually be read back.
    const content = await readFile(file, 'utf8');
    if (!force) {
      // Ordinary saves honour the 自动备份 switch stored in the config being
      // replaced. Missing or unreadable preferences mean the default (on).
      let autoBackup;
      try { autoBackup = JSON.parse(content)?.preferences?.autoBackup; } catch { /* unreadable content keeps the default */ }
      if (autoBackup === false) return;
      const [latest] = await listBackupEntries();
      if (latest && Date.now() - latest.mtimeMs < BACKUP_INTERVAL_MS) return;
    }
    await mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replaceAll(':', '-');
    let saved = false;
    for (let attempt = 0; attempt < 5 && !saved; attempt += 1) {
      const name = attempt === 0 ? `${stamp}.json` : `${stamp}-${attempt}.json`;
      try {
        await writeFile(path.join(backupDir, name), content, { flag: 'wx' });
        saved = true;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        // Another write already snapshotted this millisecond. Identical content
        // means the snapshot exists; otherwise fall through to a numbered suffix.
        const existing = await readFile(path.join(backupDir, name), 'utf8').catch(() => null);
        if (existing === content) saved = true;
      }
    }
    // Losing a same-millisecond race must never fail the save itself.
    if (!saved) return;
    const entries = await listBackupEntries();
    await Promise.all(entries.slice(BACKUP_LIMIT).map((entry) => unlink(path.join(backupDir, entry.name)).catch(() => {})));
  } catch (error) {
    // A missing backup or a read-only data mount must never block the write
    // itself: the caller already holds the new content in memory.
    if (error.code === 'ENOENT' || error.code === 'EACCES' || error.code === 'EPERM' || error.code === 'EROFS') return;
    throw error;
  }
}

// Trim the snapshot directory down to the retention limit. Run once at startup
// so a directory left with more snapshots (an older limit, or a downgrade) is
// brought back in line without waiting for the next write.
export async function trimBackups() {
  try {
    const entries = await listBackupEntries();
    await Promise.all(entries.slice(BACKUP_LIMIT).map((entry) => unlink(path.join(backupDir, entry.name)).catch(() => {})));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EACCES' || error.code === 'EPERM' || error.code === 'EROFS') return;
    throw error;
  }
}

const conflict = () => Object.assign(new Error('配置已在另一个页面更新，请刷新后再保存'), { code: 'REVISION_CONFLICT' });
const enqueue = (task) => {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
};
const saveSnapshot = async (clean, { forceBackup = false } = {}) => {
  await mkdir(dataDir, { recursive: true }).catch((error) => { throw explainPermission(error); });
  await backup({ force: forceBackup });
  const temp = path.join(dataDir, `.data-${process.pid}-${uid()}.tmp`);
  await writeFile(temp, JSON.stringify(clean, null, 2), { mode: 0o600 }).catch((error) => { throw explainPermission(error); });
  await rename(temp, file).catch((error) => { throw explainPermission(error); });
  return clean;
};

export function backupData(options = {}) {
  return backup(options);
}

export function writeData(input, { forceBackup = false } = {}) {
  const clean = validateData(input);
  return enqueue(async () => {
    const current = await readData().catch((error) => { if (error.code === 'ENOENT') return null; throw explainPermission(error); });
    if (current && Number(clean.revision || 0) < Number(current.revision || 0)) throw conflict();
    clean.revision = Number(current?.revision || 0) + 1;
    return saveSnapshot(clean, { forceBackup });
  });
}

const widgetIndex = (data, id) => {
  const index = data.widgets.findIndex((widget) => widget.id === id);
  if (index < 0) throw Object.assign(new Error('组件不存在'), { status: 404, code: 'WIDGET_NOT_FOUND' });
  return index;
};

// A well-formed type this build does not ship is preserved by validateData, but
// it has no module contract to validate a config/state patch against. The spec
// requires the incremental routes to reject it; hide/remove/export stay open.
const assertPatchable = (data, index) => {
  const widget = data.widgets[index];
  if (!getWidgetManifest(widget.type)) throw Object.assign(new Error('该组件类型暂不支持增量更新'), { status: 409, code: 'UNSUPPORTED_WIDGET' });
};

const readCurrent = async () => {
  const current = await readData().catch((error) => { if (error.code === 'ENOENT') return null; throw explainPermission(error); });
  if (!current) throw Object.assign(new Error('配置不存在'), { status: 404 });
  return current;
};

const assertRevision = (current, expectedRevision) => {
  if (expectedRevision !== undefined && expectedRevision !== null && Number(expectedRevision) !== Number(current.revision || 0)) throw conflict();
};

const patchId = (widgetId) => {
  const id = cleanString(widgetId, 80);
  if (!id) throw new Error('组件 ID 无效');
  return id;
};

const limitError = (message) => Object.assign(new Error(message), { status: 400, code: 'CONFIG_LIMIT' });

// PATCH is strict: it must reject an over-limit payload instead of silently
// truncating it. Full PUT keeps truncating for old clients (spec §8.9).
const assertPatchValueLimits = (value, { maxString, maxDepth, maxKeys, maxArrayItems, keyLimit }) => {
  const visit = (item, depth) => {
    if (typeof item === 'string') {
      if (item.length > maxString) throw limitError(`配置文本超过 ${maxString} 字符上限`);
      return;
    }
    if (depth > maxDepth) throw limitError(`配置层级超过 ${maxDepth} 层上限`);
    if (Array.isArray(item)) {
      if (item.length > maxArrayItems) throw limitError(`配置数组超过 ${maxArrayItems} 项上限`);
      for (const child of item) visit(child, depth + 1);
      return;
    }
    if (item && typeof item === 'object') {
      const entries = Object.entries(item);
      if (entries.length > maxKeys) throw limitError(`配置对象超过 ${maxKeys} 个键上限`);
      for (const [key, child] of entries) {
        if (key.length > keyLimit) throw limitError(`配置键名超过 ${keyLimit} 字符上限`);
        visit(child, depth + 1);
      }
    }
  };
  visit(value, 0);
};

const assertConfigPatchLimits = (config, limits = {}) => {
  if (Object.keys(config).length > 40) throw limitError('组件配置顶层超过 40 个键上限');
  assertPatchValueLimits(config, {
    maxString: 600,
    maxDepth: Math.min(4, Number.isFinite(limits.maxDepth) ? Math.max(1, limits.maxDepth) : 4),
    maxKeys: Math.min(60, Number.isFinite(limits.maxKeys) ? Math.max(1, limits.maxKeys) : 60),
    maxArrayItems: Math.min(64, Number.isFinite(limits.maxArrayItems) ? Math.max(0, limits.maxArrayItems) : 64),
    keyLimit: 50,
  });
  if (Number.isFinite(limits.maxBytes) && Buffer.byteLength(JSON.stringify(config)) > limits.maxBytes) {
    throw limitError(`组件配置超过 ${limits.maxBytes} 字节上限`);
  }
};

const assertStatePatchLimits = (state) => {
  assertPatchValueLimits(state, { maxString: 2000, maxDepth: 4, maxKeys: 60, maxArrayItems: 64, keyLimit: 60 });
  if (Buffer.byteLength(JSON.stringify(state)) > 64 * 1024) throw limitError('组件状态超过 64 KiB 上限');
};

export function patchWidgetConfig(widgetId, patch, expectedRevision) {
  const id = patchId(widgetId);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('组件配置无效');
  return enqueue(async () => {
    const current = await readCurrent();
    assertRevision(current, expectedRevision);
    const index = widgetIndex(current, id);
    assertPatchable(current, index);
    const widget = current.widgets[index];
    const merged = { ...(widget.config || {}), ...patch };
    assertConfigPatchLimits(merged, getWidgetManifest(widget.type)?.storage?.configLimits || {});
    const widgets = current.widgets.map((widget, at) => at === index ? { ...widget, config: merged } : widget);
    const clean = validateData({ ...current, widgets, revision: Number(current.revision || 0) });
    clean.revision = Number(current.revision || 0) + 1;
    return saveSnapshot(clean);
  });
}

export function patchWidgetState(widgetId, patch, expectedRevision) {
  const id = patchId(widgetId);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('组件状态无效');
  return enqueue(async () => {
    const current = await readCurrent();
    assertRevision(current, expectedRevision);
    const index = widgetIndex(current, id);
    assertPatchable(current, index);
    const states = { ...(current.widgetStates || {}) };
    const previous = states[id] && typeof states[id] === 'object' && !Array.isArray(states[id]) ? states[id] : {};
    const nextState = { ...previous, ...patch };
    assertStatePatchLimits(nextState);
    states[id] = nextState;
    const stateBytes = Object.values(states).reduce((total, value) => total + Buffer.byteLength(JSON.stringify(value)), 0);
    if (stateBytes > 1024 * 1024) throw limitError('组件状态总量超过 1 MiB 上限');
    const clean = validateData({ ...current, widgetStates: states, revision: Number(current.revision || 0) });
    clean.revision = Number(current.revision || 0) + 1;
    return saveSnapshot(clean);
  });
}

export async function listBackups() {
  await mkdir(backupDir, { recursive: true });
  const entries = await listBackupEntries();
  return entries.slice(0, BACKUP_LIMIT).map((entry) => ({ name: entry.name, size: entry.size, mtime: new Date(entry.mtimeMs).toISOString() }));
}

export async function restoreBackup(inputName) {
  const name = path.basename(String(inputName || ''));
  if (name !== String(inputName || '') || !/^[\w:.-]+\.json$/.test(name)) throw new Error('备份文件无效');
  const raw = await readFile(path.join(backupDir, name), 'utf8');
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error('备份内容无法读取'); }
  const current = await readData().catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
  parsed.revision = Number(current?.revision || 0);
  // Restoring overwrites the live config, so always snapshot it first.
  const restored = await writeData(parsed, { forceBackup: true });
  return restored;
}

export function recordVisit(id) {
  const task = queue.then(async () => {
    const current = await readData();
    if (!current.links.some((link) => link.id === id)) return null;
    const updated = {
      ...current,
      recent: [{ id, visitedAt: new Date().toISOString() }, ...current.recent.filter((item) => item.id !== id)].slice(0, 30),
    };
    const temp = path.join(dataDir, `.recent-${process.pid}-${uid()}.tmp`);
    await writeFile(temp, JSON.stringify(updated, null, 2), { mode: 0o600 });
    await rename(temp, file);
    return { revision: current.revision };
  });
  queue = task.catch(() => {});
  return task;
}

export function createDefault() {
  const groupId = `group-${uid()}`;
  return validateData({
    version: 1,
    groups: [{ id: groupId, name: '常用', kind: 'service', icon: 'LayoutGrid', color: '#87a78f' }],
    links: [{ groupId, name: '示例服务', url: 'http://192.168.1.10:8080', icon: '', pinned: true, favorite: true }],
    widgets: [{ type: 'weather', size: '1x1' }, { type: 'countdown', size: '2x1' }, { type: 'nas', size: '2x1' }, { type: 'notes', size: '2x1' }, { type: 'favorites', size: '2x1' }],
    preferences: { name: '朋友', title: '我的导航', countdowns: [{ label: '元旦', date: '2027-01-01' }], minimalIds: [], fontScale: 4 },
  });
}

export function ensureData() {
  if (fs.existsSync(file)) return Promise.resolve();
  return writeData(createDefault());
}

// Persist the legacy-address migration once at startup so the file on disk
// matches what the API serves. Without this, anything that reads data.json
// directly (a manual backup, a hand-edited file) still sees the old shape.
export async function persistLinkMigration() {
  if (!fs.existsSync(file)) return false;
  const raw = JSON.parse(await readFile(file, 'utf8'));
  const migrated = migrateLinkAddresses(raw);
  if (migrated === raw) return false;
  await backup({ force: true });
  const temp = path.join(dataDir, `.migrate-${process.pid}-${uid()}.tmp`);
  await writeFile(temp, JSON.stringify(migrated, null, 2), { mode: 0o600 });
  await rename(temp, file);
  return true;
}

// Reading data.json does not re-run the sanitizer, so a preference whose shape
// changed between releases keeps its old value until the user happens to save
// something. The pet size scale is the first case: 64/96/132 became 56/80/112/
// 152/200, and an unmigrated 132 falls outside the new list, which makes the
// pet silently disappear. Rewrite the file once at startup when that happens.
export async function persistPetMigration() {
  if (!fs.existsSync(file)) return false;
  const raw = JSON.parse(await readFile(file, 'utf8'));
  const pet = raw?.preferences?.pet;
  if (!pet || typeof pet !== 'object') return false;
  const cleaned = cleanPet(pet);
  if (JSON.stringify(cleaned) === JSON.stringify(pet)) return false;
  const next = { ...raw, preferences: { ...raw.preferences, ...(cleaned ? { pet: cleaned } : { pet: undefined }) } };
  if (!cleaned) delete next.preferences.pet;
  await backup({ force: true });
  const temp = path.join(dataDir, `.migrate-pet-${process.pid}-${uid()}.tmp`);
  await writeFile(temp, JSON.stringify(next, null, 2), { mode: 0o600 });
  await rename(temp, file);
  return true;
}
