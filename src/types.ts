import type { WidgetSize } from './widgets/sizes';
export type { WidgetSize };

export type Group = {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  kind: 'service' | 'bookmark';
  cardStyle?: 'detailed' | 'compact' | 'icons';
  // Temporarily kept out of the sidebar and every navigator. The group and its
  // links stay in the data untouched, so unhiding restores them exactly.
  hidden?: boolean;
};

// The built-in entries above the group lists in the sidebar.
export type SpaceId = 'music-space' | 'favorites' | 'service-health';

export type LinkItem = {
  id: string;
  groupId: string;
  name: string;
  // Primary address: whatever the site is reachable at by default, LAN IP or
  // public domain alike. Every link must have one.
  url: string;
  // Optional LAN-only override, used when the global switch prefers 内网.
  lanUrl?: string;
  // Legacy: the old model stored the LAN address in `url` and the public domain
  // here. Migration swaps them into url/lanUrl; kept only so old data parses.
  publicUrl?: string;
  preferredNetwork?: 'lan' | 'public' | 'global';
  networkMode?: 'auto' | 'lan' | 'public';
  description: string;
  icon: string;
  abbr: string;
  cardSize?: WidgetSize;
  color?: string;
  themeColors?: ThemeColorMap;
  container?: string;
  favorite: boolean;
  pinned: boolean;
};

// Built-in types keep autocomplete; `(string & {})` lets a modular widget ship
// its own id (or a legacy alias) without touching this union.
export type KnownWidgetType = 'weather' | 'countdown' | 'nas' | 'notes' | 'favorites' | 'quote' | 'clock' | 'sticky' | 'checklist' | 'shortcuts' | 'rss' | 'quickSearch' | 'recent' | 'health' | 'music' | 'downloader' | 'dailyMedia' | 'magpie' | 'calculator' | 'muyu' | 'anniversary' | 'whatToEat' | 'habits' | 'hotList' | 'dailyEnglish' | 'holiday' | 'pomodoro' | 'offWork' | 'vault' | 'mail' | 'disk';
export type WidgetType = KnownWidgetType | (string & {});
export type WidgetConfig = Record<string, string | number | boolean | Record<string, unknown> | unknown[]>;
export type WidgetInstance = {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  color?: string;
  themeColors?: ThemeColorMap;
  config: WidgetConfig;
};
export type Countdown = { id: string; label: string; date: string; annual?: boolean; calendar?: 'solar' | 'lunar' };
export type Todo = { id: string; text: string; done: boolean };
export type Habit = { id: string; name: string; emoji: string; target: number; unit?: string; daily: boolean; createdAt: string };
// habitLog[habitId][dateISO] = completed count on that day.
export type HabitLog = Record<string, Record<string, number>>;
export type Anniversary = { id: string; name: string; date: string; kind: 'countdown' | 'countup'; calendar: 'solar' | 'lunar'; annual?: boolean; category?: string; emoji?: string };
export type FoodCategory = { id: string; name: string; dishes: string[] };
// foodMenu.history picks are keyed by local date so today's draws can be recalled.
export type FoodMenu = { categories: FoodCategory[]; history: { date: string; name: string; at: string }[] };
export type MuyuStat = { merit: number; date: string; today: number; milestone: number };
export type PomodoroStat = { date: string; completed: number; minutes: number };
export type ThemeSkin = 'fresh' | 'color' | 'dark' | 'chalk' | 'glass' | 'glass-night' | 'immersive' | 'macos';
export type ThemeAtmosphere = 'none' | 'tide' | 'mural';
// Base themes only; atmosphere is a per-theme setting stored in preferences.
// Keep registry extensible: a scene theme must not change saved link/widget data.
export type ThemeId = 'fresh' | 'chalk' | 'glass' | 'glass-night' | 'immersive' | 'immersive-vivid' | 'dark' | 'macos' | (string & {});
export type ThemeColorMap = Partial<Record<ThemeId, string>>;
export type ThemeAccentMap = Partial<Record<ThemeId, string>>;
/** Per-theme user-chosen page background and text colour, independent of each other. */
export type ThemePaintMap = Partial<Record<ThemeId, { background?: string; text?: string }>>;
export type Preferences = {
  name: string;
  title: string;
  mode: 'workspace' | 'minimal';
  weatherCity: string;
  countdowns: Countdown[];
  searchEngine: 'bing' | 'baidu' | 'google' | (string & {});
  // User-defined search engines beyond the built-ins (id/name/url template).
  searchEngines?: { id: string; name: string; url: string }[];
  minimalIds: string[];
  // Ordered persistent Dock applications, independent from pinned/minimal links.
  dockIds: string[];
  // Sidebar sections the user chose to keep out of the nav. Groups carry their
  // own `hidden` flag; these are the built-in entries.
  hiddenSpaces?: SpaceId[];
  theme: ThemeId;
  // Global light/dark appearance applied on top of whichever theme is active.
  appearance?: 'light' | 'dark';
  // Atmosphere chosen for each base theme; missing means 'none'.
  atmospheres?: Partial<Record<ThemeId, ThemeAtmosphere>>;
  fontScale?: number;
  accents?: ThemeAccentMap;
  // Per-theme page background / text colour picked by the user.
  paints?: ThemePaintMap;
  // Selected wallpaper-library item per mural theme.
  muralWallpapers?: Partial<Record<ThemeId, string>>;
  // Automatic snapshots on ordinary saves. Missing means on; only false disables.
  autoBackup?: boolean;
  sidebarCollapsed: boolean;
  networkMode: 'lan' | 'public';
  cardStyle: 'detailed' | 'compact' | 'icons';
  welcomeModule: 'summary' | 'shortcuts' | 'clock';
  // Desktop pet. `enabled: false` is the only way it turns off; a missing object
  // means on with the default pet. Position is per-screen, so it lives in
  // localStorage rather than here.
  pet?: { enabled?: boolean; slug?: string; size?: 56 | 80 | 112 | 152 | 200; mode?: 'corner' | 'wander'; pace?: 'slow' | 'normal' | 'fast' };
};
export type AppData = {
  version: 1;
  revision?: number;
  groups: Group[];
  links: LinkItem[];
  widgets: WidgetInstance[];
  preferences: Preferences;
  note: string;
  todos: Todo[];
  recent: { id: string; visitedAt: string }[];
  stickyNotes: { id: string; text: string; color: 'yellow' | 'blue' | 'pink' | 'green' | 'purple' }[];
  checklist: Todo[];
  // Optional fields are created lazily by their widgets; missing means never used yet.
  habits?: Habit[];
  habitLog?: HabitLog;
  anniversaries?: Anniversary[];
  foodMenu?: FoodMenu;
  muyu?: MuyuStat;
  pomodoro?: PomodoroStat;
  // Modular widget instance state, keyed by widget id. Separate from `config`
  // so transient UI state survives reloads without polluting user settings.
  widgetStates?: Record<string, Record<string, unknown>>;
};

export type WeatherForecastDay = { date: string; high: number; low: number; description: string; code?: number; sunrise?: string; sunset?: string; uv?: number; precipitation?: number; wind?: number };
export type WeatherHour = { time: string; temp: number; description: string; code: number; precipitation: number };
export type Weather = {
  temp: number;
  description: string;
  high: number;
  low: number;
  feelsLike: number;
  humidity: number;
  city: string;
  updatedAt?: string;
  // True when the upstream fetch failed and the server served the last known
  // reading instead of blanking the card.
  stale?: boolean;
  forecast?: WeatherForecastDay[];
  pressure?: number;
  windSpeed?: number;
  windDirection?: string;
  visibility?: number;
  uv?: number;
  sunrise?: string;
  sunset?: string;
  hourly?: WeatherHour[];
  provider?: string;
};
export type NasStats = {
  cpu: number | null;
  load1: number | null;
  uptime: number | null;
  memoryUsed: number;
  memoryTotal: number;
  storageUsed: number;
  storageTotal: number;
  runningContainers: number | null;
};
export type ServiceStatus = Record<string, { status: 'running' | 'stopped' | 'unknown'; name: string }>;
export type LinkHealthEntry = {
  status: 'online' | 'slow' | 'offline';
  ok: boolean;
  latency: number | null;
  code: number | null;
  checkedAt: string;
  error?: string;
};
export type LinkHealth = Record<string, LinkHealthEntry>;
export type HealthResponse = { updatedAt: string; results: LinkHealth };
export type WallpaperItem = { id: string; name: string; type: string; size: number; createdAt: string; url: string };
