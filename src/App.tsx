import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Check, Leaf } from 'lucide-react';
import { deleteWallpaper, getData, getWallpaperLibrary, patchWidgetConfig as patchWidgetConfigApi, patchWidgetState as patchWidgetStateApi, saveData, uploadWallpaper } from './api';
import type { AppData, LinkHealth, ServiceStatus, SpaceId, ThemeAtmosphere, WallpaperItem, WidgetInstance, WidgetSize, WidgetType } from './types';
import SearchDialog from './components/SearchDialog';
import ShortcutsDialog from './components/ShortcutsDialog';
import MinimalPage from './components/MinimalPage';
import MacFocusPage from './components/MacFocusPage';
import { LinkCard, LinkIcon } from './components/LinkCard';
import * as LinkSlotGrid from './widgets/LinkSlotGrid';
import * as AdaptiveLinkCollection from './widgets/AdaptiveLinkCollection';
import TrackCover from './components/TrackCover';
import SongPicker from './components/SongPicker';
import { useMusic } from './music/MusicProvider';
import { parseLyrics } from './music/lyrics';
import { activeUrl } from './themes';
import { visitLink } from './api';
import { nextWidget } from './components/WidgetLibrary';
import WidgetFrame from './widgets/WidgetFrame';
import { useMediaQuery } from './useMediaQuery';
import WidgetRenderer from './core/WidgetRenderer';
import type { WidgetHostServices } from './core/sdk';
import PetOverlay from './components/PetOverlay';
import { AuthGate } from './components/AuthGate';
import MusicSpace from './components/MusicSpace';
import OnlineMusicPanel from './components/OnlineMusicPanel';
import { widgetCatalog, normalizeWidgetType, allWidgetSizes } from './widgets/registry';
import { accentVariableNames, accentVarsFor, buttonInkFor, isNeutralAccent, paintVarsFor, themeAccentFor, themeAtmosphere, themeOption, themes, themeColorFor, withThemeColor } from './themes';
import ThemeMarket from './themes/ThemeMarket';
import './themes/theme-market.css';
import ThemeErrorBoundary from './themes/ThemeErrorBoundary';
import WorkspaceShell from './themes/classic/WorkspaceShell';
import { ThemeShellProvider } from './themes/ShellContext';
import type { ThemeShellContext } from './themes/ShellContext';
import { detectNetworkMode, readNetworkPreference, resolveNetworkMode, writeNetworkPreference } from './network';
import type { NetworkPreference } from './network';
import { isManuallyLocked, MANUAL_LOCK_KEY, unlockManually } from './manual-lock';

// Topbar popovers close on an outside pointer press or Escape. The container
// holds both the trigger and the panel so pressing the trigger itself never
// counts as "outside" — otherwise the opening click would immediately close it.
// Escape is handled in the capture phase and stops there, so the zen-mode
// handler on window never sees the same key and cannot also exit zen mode.
function usePopoverDismiss<T extends HTMLElement>(open: boolean, onClose: () => void, containerRef: RefObject<T | null>) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      const node = containerRef.current;
      if (node && event.target instanceof Node && !node.contains(event.target)) closeRef.current();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeRef.current();
    };
    document.addEventListener('pointerdown', handlePointer, true);
    document.addEventListener('keydown', handleKey, true);
    return () => { document.removeEventListener('pointerdown', handlePointer, true); document.removeEventListener('keydown', handleKey, true); };
  }, [open, containerRef]);
}

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [authGate, setAuthGate] = useState<'setup' | 'login' | null>(null);
  const [selected, setSelected] = useState(() => { try { return sessionStorage.getItem('nest-selected-group') || 'workspace'; } catch { return 'workspace'; } });
  const [mode, setMode] = useState<'workspace' | 'minimal'>('workspace');
  const [zen, setZen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [launchpadOpen, setLaunchpadOpen] = useState(false);
  const [dockSettingsOpen, setDockSettingsOpen] = useState(false);
  const [fontOpen, setFontOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [manage, setManage] = useState<{ tab: 'links' | 'groups' | 'preferences' | 'music'; groupId?: string; editLinkId?: string; editGroupId?: string } | null>(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [statuses, setStatuses] = useState<ServiceStatus>({});
  const [statusesReady, setStatusesReady] = useState(false);
  const [health, setHealth] = useState<LinkHealth>({});
  const [healthReady, setHealthReady] = useState(false);
  const [healthUpdatedAt, setHealthUpdatedAt] = useState('');
  const [dragged, setDragged] = useState<string | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ data: AppData; label: string } | null>(null);
  const [networkPreference, setNetworkPreference] = useState<NetworkPreference>(() => readNetworkPreference());
  const [detectedNetwork, setDetectedNetwork] = useState(() => detectNetworkMode());
  const [wallpapers, setWallpapers] = useState<WallpaperItem[]>([]);
  const networkMode = resolveNetworkMode(networkPreference, detectedNetwork);
  const appearance = data?.preferences.appearance === 'dark' ? 'dark' : 'light';
  const isMac = themeOption(data?.preferences.theme)?.skin === 'macos';
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  // Per-instance sequence guards so a slower PATCH response cannot overwrite a
  // newer click that is already in flight.
  const configSequence = useRef<Map<string, number>>(new Map());
  const stateSequence = useRef<Map<string, number>>(new Map());
  // Serializes config/state PATCHes so each request uses the revision returned
  // by the previous one instead of racing on the same revision.
  const patchQueue = useRef<Promise<unknown>>(Promise.resolve());
  const networkControlRef = useRef<HTMLDivElement>(null);
  const themeControlRef = useRef<HTMLDivElement>(null);
  const fontControlRef = useRef<HTMLDivElement>(null);
  const latestData = useRef<AppData | null>(null);
  // Read by the storage listener, which only has to know whether this tab is
  // sitting at the login screen.
  const gateRef = useRef(authGate);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ids that were offline at the previous health poll, so the pet only reacts to
  // the transition rather than to a service that has been down all along.
  const offlineRef = useRef<Set<string>>(new Set());
  useEffect(() => { latestData.current = data; }, [data]);
  useEffect(() => { gateRef.current = authGate; }, [authGate]);
  const flushSave = useCallback(() => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    const next = latestData.current;
    if (!next) return;
    saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
      const current = latestData.current;
      if (!current) return;
      try {
        const saved = await saveData(current);
        const newest = latestData.current;
        if (newest) {
          const synced = { ...newest, revision: saved.revision };
          latestData.current = synced;
          setData(synced);
        }
        setSaveFailed(false); setConflict(false); setSavedAt(new Date().toISOString());
        try { localStorage.removeItem('nest-data-draft'); localStorage.removeItem('nest-note-draft'); } catch { /* Optional local recovery. */ }
      } catch (reason) { setSaveFailed(true); if (reason instanceof Error && reason.message.includes('另一个页面')) setConflict(true); setToast(reason instanceof Error ? reason.message : '保存失败，请稍后重试'); }
    });
  }, []);

  useEffect(() => {
    // A manual lock outranks password-free access: this browser asked to stay
    // closed, so it gets the login screen before any data is touched. The mark
    // is read up front; it must not depend on what the server answers.
    const manuallyLocked = isManuallyLocked();
    // Check the gate before touching /api/data: an unauthenticated fetch would
    // otherwise surface a generic load error instead of the login screen.
    fetch('/api/auth/status').then((response) => response.json()).then((status) => {
      if (!status.configured) { setAuthGate('setup'); setDraftReady(true); return; }
      if (manuallyLocked) { setAuthGate('login'); setDraftReady(true); return; }
      return getData().then((result) => { setData(result); setMode(result.preferences.mode); })
        .catch((reason) => {
          if (reason instanceof Error && reason.message === 'UNAUTHORIZED') {
            // When password-free access is on, a 401 means the vault (not the
            // dashboard) needs a session. Load the data via the trusted path
            // instead of throwing the whole page back to the gate.
            const trusted = status.globalNoAuth || (status.lanNoAuth && status.lanRequest);
            if (trusted) return getData().then((result) => { setData(result); setMode(result.preferences.mode); }).catch(() => setAuthGate('login'));
            setAuthGate('login');
          } else setError(reason.message);
        });
    }).catch(() => setError('无法连接服务，请稍后重试')).finally(() => setDraftReady(true));
  }, []);
  // Locking in one tab locks every tab of this browser at once, and unlocking
  // in one lets the others in: the mark is shared storage, so a tab only has
  // to reload to pick up the new state.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== MANUAL_LOCK_KEY) return;
      if (event.newValue === null && gateRef.current !== 'login') return;
      window.location.reload();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    if (!draftReady || !data) return;
    try { localStorage.setItem('nest-data-draft', JSON.stringify(data)); localStorage.setItem('nest-note-draft', data.note); } catch { /* A full or disabled local store is not fatal. */ }
  }, [data, draftReady]);
  useEffect(() => {
    if (!data) return;
    const activeTheme = themes.find((theme) => theme.id === data.preferences.theme) || themes[0];
    const atmosphere = themeAtmosphere(activeTheme, data.preferences.atmospheres);
    // Glass has a complete dark skin already; reuse it instead of a new layer.
    const skin = appearance === 'dark' && activeTheme.skin === 'glass' ? 'glass-night' : activeTheme.skin;
    document.documentElement.dataset.theme = activeTheme.id;
    document.documentElement.dataset.skin = skin;
    document.documentElement.dataset.appearance = appearance;
    document.documentElement.dataset.atmosphere = atmosphere;
    document.title = `${data.preferences.title || '我的导航'} · 个人工作台`;
    const color = themeColorFor(activeTheme.id);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    // The login screen renders before data loads, so it reads this cache to
    // match the theme the user last chose.
    try { localStorage.setItem('nest-theme', JSON.stringify({ theme: activeTheme.id, skin, appearance, atmosphere })); } catch { /* Optional. */ }
  }, [data?.preferences.theme, data?.preferences.atmospheres, appearance, data?.preferences.title]);
  useEffect(() => {
    const value = data?.preferences.fontScale;
    document.documentElement.dataset.fontScale = String(value && value >= 1 && value <= 6 ? value : 4);
  }, [data?.preferences.fontScale]);
  useEffect(() => {
    if (!data) return;
    const activeTheme = themeOption(data.preferences.theme);
    const custom = !!(activeTheme && data.preferences.accents?.[activeTheme.id]);
    const accent = activeTheme?.accentable ? themeAccentFor(activeTheme, data.preferences.accents) : '';
    const vars = accentVarsFor(activeTheme, accent || undefined, custom);
    const paint = activeTheme ? data.preferences.paints?.[activeTheme.id] : undefined;
    const paintVars = paintVarsFor(paint?.background, paint?.text);
    const root = document.documentElement;
    for (const name of accentVariableNames) root.style.removeProperty(name);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    // Paints are applied after the palette so a user colour always wins.
    for (const [name, value] of Object.entries(paintVars)) root.style.setProperty(name, value);
    // Filled buttons need ink that contrasts with the *resolved* accent. Reading
    // it back covers skins whose accent lives in CSS (chalk, glass, macos, dark)
    // as well as palette-derived ones, so no light skin falls back to white text.
    const resolvedAccent = getComputedStyle(root).getPropertyValue('--accent').trim();
    const buttonInk = buttonInkFor(resolvedAccent);
    if (buttonInk) root.style.setProperty('--button-text', buttonInk);
    root.dataset.accent = Object.keys(vars).length ? (custom ? 'custom' : 'default') : 'off';
    // A neutral accent (black/white) must also neutralise the per-type rainbow tints.
    if (custom && isNeutralAccent(accent)) root.dataset.accentNeutral = '1';
    else delete root.dataset.accentNeutral;
    if (paint?.background) root.dataset.paintBg = '1';
    else delete root.dataset.paintBg;
    // paintVarsFor derives an ink when only a background is chosen, so the text
    // rules must switch on for either paint (it exposes --paint-ink in both cases).
    if (paint?.text || paintVars['--paint-ink']) root.dataset.paintInk = '1';
    else delete root.dataset.paintInk;
  }, [data?.preferences.theme, data?.preferences.accents, data?.preferences.paints]);
  useEffect(() => {
    const applyDaylight = () => {
      const hour = new Date().getHours();
      document.documentElement.dataset.daylight = hour >= 5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night';
    };
    applyDaylight();
    const timer = setInterval(applyDaylight, 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    getWallpaperLibrary().then((list) => { if (active) setWallpapers(list); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!themeOpen) return;
    let active = true;
    getWallpaperLibrary().then((list) => { if (active) setWallpapers(list); }).catch(() => {});
    return () => { active = false; };
  }, [themeOpen]);
  useEffect(() => {
    const activeTheme = data ? themeOption(data.preferences.theme) : undefined;
    const atmosphere = themeAtmosphere(activeTheme, data?.preferences.atmospheres);
    const root = document.documentElement;
    if (!activeTheme || atmosphere !== 'mural') {
      delete root.dataset.wallpaper;
      root.style.removeProperty('--mural-image');
      return;
    }
    const wallpaperId = data?.preferences.muralWallpapers?.[activeTheme.id];
    const url = wallpaperId ? `/api/wallpapers/${encodeURIComponent(wallpaperId)}` : '/api/wallpaper';
    root.style.setProperty('--mural-image', `url("${url}")`);
    delete root.dataset.wallpaper;
    let active = true;
    const image = new Image();
    image.onload = () => { if (active) root.dataset.wallpaper = 'on'; };
    image.onerror = () => { if (active) delete root.dataset.wallpaper; };
    image.src = url;
    return () => { active = false; image.onload = null; image.onerror = null; };
  }, [data?.preferences.theme, data?.preferences.atmospheres, data?.preferences.muralWallpapers]);
  useEffect(() => {
    if (isMac) setMobileOpen(false);
    else setLaunchpadOpen(false);
  }, [isMac]);
  useEffect(() => { try { sessionStorage.setItem('nest-selected-group', selected); } catch { /* Session navigation is optional. */ } }, [selected]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 2800); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { if (!undo) return; const timer = setTimeout(() => setUndo(null), 12000); return () => clearTimeout(timer); }, [undo]);
  useEffect(() => {
    const refresh = () => setDetectedNetwork(detectNetworkMode());
    const visibility = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh); document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  const closeNetworkPicker = useCallback(() => setNetworkOpen(false), []);
  const closeFontPicker = useCallback(() => setFontOpen(false), []);
  usePopoverDismiss(networkOpen, closeNetworkPicker, networkControlRef);
  usePopoverDismiss(fontOpen, closeFontPicker, fontControlRef);
  // ThemeMarket is a document.body portal. It handles Escape, backdrop clicks,
  // focus trapping and restoration itself; the old popover dismiss listener
  // would treat every real pointer press inside the market as an outside click.
  useEffect(() => {
    let active = true;
    const loadStatuses = () => fetch('/api/service-status').then((response) => response.json()).then((result) => { if (active) { setStatuses(result); setStatusesReady(true); } }).catch(() => { if (active) setStatusesReady(true); });
    loadStatuses();
    const timer = setInterval(loadStatuses, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const refreshHealth = useCallback((force = false) => {
    return fetch(`/api/link-health${force ? '?refresh=1' : ''}`).then((response) => { if (!response.ok) throw new Error(); return response.json(); }).then((result) => {
      const results = result.results || {};
      // Tell the pet when a monitored service drops. Only on the transition into
      // offline: the poll runs every 30s and a permanently dead service would
      // otherwise make the pet fail forever.
      const offlineNow = Object.keys(results).filter((id) => results[id]?.status === 'offline');
      const newlyOffline = offlineNow.filter((id) => !offlineRef.current.has(id));
      offlineRef.current = new Set(offlineNow);
      if (newlyOffline.length && !document.hidden) window.dispatchEvent(new CustomEvent('paletteboard:pet-alert', { detail: { count: newlyOffline.length } }));
      setHealth(results); setHealthUpdatedAt(result.updatedAt || ''); setHealthReady(true);
    }).catch(() => setHealthReady(true));
  }, []);
  useEffect(() => { void refreshHealth(); const timer = setInterval(refreshHealth, 30000); return () => clearInterval(timer); }, [refreshHealth]);

  const replaceLocal = useCallback((next: AppData) => {
    setData(next);
    latestData.current = next;
  }, []);
  const update = useCallback((next: AppData) => {
    replaceLocal(next);
    setSaveFailed(false);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushSave, 250);
  }, [flushSave, replaceLocal]);
  // Per-widget config/state go through the incremental PATCH endpoints; only
  // structural changes (add/remove/move/resize, links, preferences) use the
  // whole-data save path.
  const saveWidgetConfig = useCallback((id: string, config: WidgetInstance['config']) => {
    const snapshot = latestData.current;
    if (!snapshot) return;
    replaceLocal({ ...snapshot, widgets: snapshot.widgets.map((widget) => (widget.id === id ? { ...widget, config } : widget)) });
    const sequence = (configSequence.current.get(id) || 0) + 1;
    configSequence.current.set(id, sequence);
    const run = patchQueue.current.catch(() => {}).then(async () => {
      try {
        if (saveTimer.current) flushSave();
        await saveQueue.current.catch(() => {});
        const current = latestData.current;
        if (!current) return;
        const saved = await patchWidgetConfigApi(id, config, current.revision);
        if (configSequence.current.get(id) !== sequence) return;
        const latest = latestData.current;
        if (!latest) return;
        const serverWidget = saved.widgets.find((widget) => widget.id === id);
        replaceLocal({ ...latest, revision: saved.revision, widgets: latest.widgets.map((widget) => (widget.id === id && serverWidget ? serverWidget : widget)) });
        setSaveFailed(false); setConflict(false); setSavedAt(new Date().toISOString());
        try { localStorage.removeItem('nest-data-draft'); } catch { /* Optional local recovery. */ }
      } catch (reason) {
        setSaveFailed(true);
        const message = reason instanceof Error ? reason.message : '组件配置保存失败';
        if (message.includes('另一个页面')) setConflict(true);
        setToast(message);
        const fresh = await getData().catch(() => null);
        if (fresh) replaceLocal(fresh);
      }
    });
    patchQueue.current = run.catch(() => {});
    void run;
  }, [flushSave, replaceLocal]);
  const saveWidgetState = useCallback((id: string, patch: Record<string, unknown>) => {
    const snapshot = latestData.current;
    if (!snapshot) return;
    const previous = snapshot.widgetStates?.[id] ?? {};
    replaceLocal({ ...snapshot, widgetStates: { ...snapshot.widgetStates, [id]: { ...previous, ...patch } } });
    const sequence = (stateSequence.current.get(id) || 0) + 1;
    stateSequence.current.set(id, sequence);
    const run = patchQueue.current.catch(() => {}).then(async () => {
      try {
        if (saveTimer.current) flushSave();
        await saveQueue.current.catch(() => {});
        const current = latestData.current;
        if (!current) return;
        const saved = await patchWidgetStateApi(id, patch, current.revision);
        if (stateSequence.current.get(id) !== sequence) return;
        const latest = latestData.current;
        if (!latest) return;
        const serverState = saved.widgetStates?.[id];
        replaceLocal({ ...latest, revision: saved.revision, widgetStates: serverState ? { ...latest.widgetStates, [id]: serverState } : latest.widgetStates });
        setSaveFailed(false); setConflict(false); setSavedAt(new Date().toISOString());
      } catch (reason) {
        setSaveFailed(true);
        const message = reason instanceof Error ? reason.message : '组件状态保存失败';
        if (message.includes('另一个页面')) setConflict(true);
        setToast(message);
        const fresh = await getData().catch(() => null);
        if (fresh) replaceLocal(fresh);
      }
    });
    patchQueue.current = run.catch(() => {});
    void run;
  }, [flushSave, replaceLocal]);
  const changeMode = (next: 'workspace' | 'minimal') => {
    setMode(next); setSearchOpen(false);
    if (next === 'minimal') setZen(false);
    if (data) update({ ...data, preferences: { ...data.preferences, mode: next } });
  };
  const changeNetworkPreference = (preference: NetworkPreference) => {
    setNetworkPreference(preference);
    writeNetworkPreference(preference);
    setNetworkOpen(false);
  };
  const changeAccent = (color: string | undefined) => {
    if (!data) return;
    const accents = { ...(data.preferences.accents || {}) };
    if (color && /^#[0-9a-f]{6}$/i.test(color)) accents[data.preferences.theme] = color;
    else delete accents[data.preferences.theme];
    update({ ...data, preferences: { ...data.preferences, accents: Object.keys(accents).length ? accents : undefined } });
  };
  // Background and text colour are independent: either can be set without touching the other.
  const changePaint = (key: 'background' | 'text', color: string | undefined) => {
    if (!data) return;
    const paints = { ...(data.preferences.paints || {}) };
    const current = { ...(paints[data.preferences.theme] || {}) };
    if (color && /^#[0-9a-f]{6}$/i.test(color)) current[key] = color;
    else delete current[key];
    if (Object.keys(current).length) paints[data.preferences.theme] = current;
    else delete paints[data.preferences.theme];
    update({ ...data, preferences: { ...data.preferences, paints: Object.keys(paints).length ? paints : undefined } });
  };
  const resetPaint = () => {
    if (!data) return;
    const paints = { ...(data.preferences.paints || {}) };
    delete paints[data.preferences.theme];
    update({ ...data, preferences: { ...data.preferences, paints: Object.keys(paints).length ? paints : undefined } });
  };
  const toggleAppearance = () => {
    if (!data) return;
    const next = data.preferences.appearance === 'dark' ? 'light' : 'dark';
    update({ ...data, preferences: { ...data.preferences, appearance: next } });
    setToast(next === 'dark' ? '已开启夜间模式' : '已切回浅色模式');
  };
  const changeFontScale = (fontScale: number) => {
    if (!data) return;
    update({ ...data, preferences: { ...data.preferences, fontScale: Math.min(6, Math.max(1, Math.round(fontScale))) } });
  };
  const uploadMuralWallpaper = async (file: File) => {
    const current = latestData.current;
    if (!current) throw new Error('页面还在加载，请稍后再试');
    const activeTheme = themes.find((theme) => theme.id === current.preferences.theme);
    if (!activeTheme || themeAtmosphere(activeTheme, current.preferences.atmospheres) !== 'mural') throw new Error('请先在当前主题开启壁画氛围');
    if (file.type && !/^image\//.test(file.type)) throw new Error('请选择图片文件');
    if (file.size > 12 * 1024 * 1024) throw new Error('背景图片不能超过 12MB');
    const item = await uploadWallpaper(file);
    setWallpapers((list) => [item, ...list.filter((entry) => entry.id !== item.id)].slice(0, 24));
    const latest = latestData.current || current;
    update({
      ...latest,
      preferences: {
        ...latest.preferences,
        muralWallpapers: { ...(latest.preferences.muralWallpapers || {}), [activeTheme.id]: item.id },
      },
    });
    setToast(`已加入壁画图库 · ${item.name}`);
  };
  const applyMuralWallpaper = (id: string) => {
    const current = latestData.current;
    if (!current) return;
    update({
      ...current,
      preferences: { ...current.preferences, muralWallpapers: { ...(current.preferences.muralWallpapers || {}), [current.preferences.theme]: id } },
    });
  };
  const deleteMuralWallpaper = async (id: string) => {
    await deleteWallpaper(id);
    setWallpapers((list) => list.filter((item) => item.id !== id));
    const current = latestData.current;
    if (current) {
      const kept: NonNullable<AppData['preferences']['muralWallpapers']> = {};
      for (const [theme, value] of Object.entries(current.preferences.muralWallpapers || {})) {
        if (value && value !== id) kept[theme as keyof typeof kept] = value;
      }
      if (Object.keys(kept).length !== Object.keys(current.preferences.muralWallpapers || {}).length) {
        update({ ...current, preferences: { ...current.preferences, muralWallpapers: Object.keys(kept).length ? kept : undefined } });
      }
    }
    setToast('已从壁画图库删除');
  };
  const resetMuralWallpaper = () => {
    const current = latestData.current;
    if (!current) return;
    const muralWallpapers = { ...(current.preferences.muralWallpapers || {}) };
    delete muralWallpapers[current.preferences.theme];
    update({ ...current, preferences: { ...current.preferences, muralWallpapers: Object.keys(muralWallpapers).length ? muralWallpapers : undefined } });
    setToast('已恢复每日壁纸');
  };
  const changeAtmosphere = (atmosphere: ThemeAtmosphere) => {
    if (!data) return;
    const activeTheme = themeOption(data.preferences.theme);
    if (!activeTheme?.atmospheres.includes(atmosphere)) return;
    const next = { ...(data.preferences.atmospheres || {}) };
    if (atmosphere === 'none') delete next[activeTheme.id];
    else next[activeTheme.id] = atmosphere;
    update({ ...data, preferences: { ...data.preferences, atmospheres: Object.keys(next).length ? next : undefined } });
  };
  const editLink = (link: AppData['links'][number]) => setManage({ tab: 'links', groupId: link.groupId, editLinkId: link.id });
  const resizeLink = useCallback((link: AppData['links'][number], cardSize: WidgetSize) => {
    if (!latestData.current) return;
    update({ ...latestData.current, links: latestData.current.links.map((item) => item.id === link.id ? { ...item, cardSize } : item) });
  }, [update]);
  const toggleFavorite = useCallback((link: AppData['links'][number]) => {
    const current = latestData.current; if (!current) return;
    update({ ...current, links: current.links.map((item) => item.id === link.id ? { ...item, favorite: !item.favorite } : item) });
    setToast(link.favorite ? `已取消收藏 ${link.name}` : `已收藏 ${link.name}`);
  }, [update]);
  const togglePinned = useCallback((link: AppData['links'][number]) => {
    const current = latestData.current; if (!current) return;
    const pinned = !link.pinned;
    update({
      ...current,
      links: current.links.map((item) => item.id === link.id ? { ...item, pinned } : item),
      preferences: { ...current.preferences, minimalIds: pinned ? [...new Set([...current.preferences.minimalIds, link.id])].slice(0, 8) : current.preferences.minimalIds.filter((id) => id !== link.id) },
    });
    setToast(pinned ? `已把 ${link.name} 放进极简页` : `已从极简页移除 ${link.name}`);
  }, [update]);
  const deleteLink = useCallback((link: AppData['links'][number]) => {
    if (!latestData.current) return;
    const current = latestData.current;
    update({ ...current, links: current.links.filter((item) => item.id !== link.id), recent: current.recent.filter((item) => item.id !== link.id), preferences: { ...current.preferences, minimalIds: current.preferences.minimalIds.filter((id) => id !== link.id), dockIds: current.preferences.dockIds.filter((id) => id !== link.id) } });
    setToast(`已删除 ${link.name}`);
    setUndo({ data: current, label: `已删除 ${link.name}` });
  }, [update]);
  const undoDelete = async () => {
    if (!undo) return;
    await saveQueue.current.catch(() => {});
    const revision = latestData.current?.revision;
    update({ ...undo.data, ...(revision !== undefined ? { revision } : {}) });
    setUndo(null); setToast('已撤销删除');
  };
  const editGroup = (group: AppData['groups'][number]) => setManage({ tab: 'groups', editGroupId: group.id });
  const reload = useCallback(() => { void getData().then(setData).catch(() => {}); }, []);
  // Widget config is per-size for some widgets (disk, nas, magpie), so resizing
  // must not rewrite it — each size keeps its own remembered layout.
  const updateWidget = (id: string, patch: Partial<WidgetInstance>) => {
    const current = latestData.current;
    if (!current) return;
    update({ ...current, widgets: current.widgets.map((widget) => (widget.id === id ? { ...widget, ...patch } : widget)) });
  };
  const patchData = (patch: Partial<AppData>) => {
    const current = latestData.current;
    if (!current) return;
    update({
      ...current,
      ...patch,
      // `preferences` is a container: merge it instead of replacing every
      // other preference when a widget patches one nested legacy field.
      ...(patch.preferences ? { preferences: { ...current.preferences, ...patch.preferences } } : {}),
    });
  };
  const removeWidget = (widget: WidgetInstance, name?: string) => {
    if (!window.confirm(`移除“${name || widget.type}”组件？组件配置会保留在备份中。`)) return;
    const current = latestData.current;
    if (!current) return;
    update({ ...current, widgets: current.widgets.filter((item) => item.id !== widget.id) });
  };
  const addWidget = (type: WidgetType) => { if (data) { update({ ...data, widgets: [...data.widgets, nextWidget(type)] }); setToast('组件已添加，拖到喜欢的位置吧'); } };
  const dropWidget = (target: string) => {
    if (!data || !dragged || dragged === target) return;
    const widgets = [...data.widgets]; const from = widgets.findIndex((widget) => widget.id === dragged); const to = widgets.findIndex((widget) => widget.id === target);
    const [moved] = widgets.splice(from, 1); widgets.splice(to, 0, moved);
    update({ ...data, widgets }); setDragged(null);
  };
  const moveWidget = (id: string, direction: number) => {
    if (!data) return;
    const widgets = [...data.widgets];
    const from = widgets.findIndex((widget) => widget.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= widgets.length) return;
    [widgets[from], widgets[to]] = [widgets[to], widgets[from]];
    update({ ...data, widgets });
  };
  const replaceWidget = (id: string, type: WidgetType) => {
    if (!data) return;
    const definition = widgetCatalog.find((item) => item.type === type);
    const current = data.widgets.find((widget) => widget.id === id);
    if (!definition || !current) return;
    const size = definition.sizes.includes(current.size) ? current.size : definition.defaultSize;
    const sameTypeConfig = current.type === type ? current.config : data.widgets.find((widget) => widget.type === type)?.config;
    // Preserve user configuration when replacing a widget or reusing its slot.
    // External credentials are independently shared server-side by widget type.
    update({ ...data, widgets: data.widgets.map((widget) => (widget.id === id ? { ...widget, type, size, config: sameTypeConfig || {} } : widget)) });
    setToast(`已更换为${definition.name}`);
  };
  const cycleTheme = () => {
    if (!data) return;
    const index = themes.findIndex((theme) => theme.id === data.preferences.theme);
    const next = themes[(index + 1 + themes.length) % themes.length];
    update({ ...data, preferences: { ...data.preferences, theme: next.id } });
  };
  const navigateGroup = (id: string) => {
    // A hidden group has no sidebar entry, so jumping to it would leave the nav
    // with nothing highlighted. Fall back to the workspace instead.
    const target = data?.groups.find((group) => group.id === id);
    setSelected(target?.hidden ? 'workspace' : id);
    if (mode === 'minimal') changeMode('workspace');
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.altKey && /^[1-9]$/.test(event.key) && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        // Alt+1..9 counts only the groups the sidebar actually shows.
        const visible = data?.groups.filter((group) => !group.hidden) || [];
        if (!visible[Number(event.key) - 1]) return;
        event.preventDefault();
        navigateGroup(visible[Number(event.key) - 1].id);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [data?.groups, mode]);
  // Hiding the group you are currently looking at (or a built-in space) must not
  // leave a dead page behind.
  useEffect(() => {
    if (!data) return;
    const hiddenSpace = (data.preferences.hiddenSpaces || []).includes(selected as SpaceId);
    const hiddenGroup = data.groups.some((group) => group.id === selected && group.hidden);
    if (hiddenSpace || hiddenGroup) setSelected('workspace');
  }, [data, selected]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName));
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); if (document.querySelector('.weather-city-overlay, .countdown-dialog-overlay')) return; setSearchOpen((value) => !value); }
      if (typing || document.querySelector('.weather-city-overlay, .countdown-dialog-overlay')) return;
      if (event.key === '/' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); setSearchOpen(true); }
      if (event.key === '?' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); setHelpOpen((value) => !value); }
      if (event.key === 'Escape') setHelpOpen(false);
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'z' && !typing) {
        if (document.querySelector('.overlay, .manage-panel, .context-menu, .widget-dialog-overlay, .song-picker, .theme-picker, .network-picker, .font-picker, .mac-launchpad')) return;
        event.preventDefault();
        setZen((current) => { const next = !current; setToast(next ? '禅模式 · Esc 退出' : '已回到工作台'); return next; });
        return;
      }
      if (event.key === 'Escape' && zen) {
        if (document.querySelector('.overlay, .manage-panel, .context-menu, .widget-dialog-overlay, .song-picker, .theme-picker, .network-picker, .font-picker, .mac-launchpad')) return;
        setZen(false); setToast('已回到工作台');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [zen]);
  // A successful login is also what lifts a manual lock; the reload then boots
  // without the mark.
  if (authGate) return <AuthGate mode={authGate} onDone={() => { unlockManually(); window.location.reload(); }} />;
  if (error) return <div className="app-loading"><Leaf size={38} /><h2>暂时没能打开小天地</h2><p>{error}</p><button className="button-primary" onClick={() => window.location.reload()}>重新加载</button></div>;
  if (!data) return <div className="app-loading"><span className="loading-leaf"><Leaf size={38} strokeWidth={1.2} /></span><p>正在整理你的小天地…</p></div>;
  const toastNode = (toast || undo) ? <Toast text={toast || undo?.label || ''} action={undo ? { label: '撤销', onClick: () => { void undoDelete(); } } : undefined} /> : null;
  const searchNode = searchOpen ? <SearchDialog data={data} networkMode={networkMode} onClose={() => setSearchOpen(false)} onOpen={reload} onNavigate={navigateGroup} onMode={changeMode} onManage={(tab) => setManage({ tab })} onTheme={cycleTheme} onToast={setToast} /> : null;
  const helpNode = helpOpen ? <ShortcutsDialog onClose={() => setHelpOpen(false)} /> : null;
  // One pet instance, shared by every screen that shows it. The login screen and
  // zen mode deliberately leave it out.
  const petNode = zen ? null : <PetOverlay data={data} onPreferences={(preferences) => update({ ...data, preferences })} onToast={setToast} />;
  if (selected === 'music-space') return <><MusicSpace onBack={() => setSelected('workspace')} />{searchNode}{helpNode}{toastNode}{petNode}</>;
  if (mode === 'minimal') return <>{isMac ? <MacFocusPage data={data} networkMode={networkMode} onWorkspace={() => changeMode('workspace')} onSearch={() => setSearchOpen(true)} /> : <MinimalPage data={data} networkMode={networkMode} onWorkspace={() => changeMode('workspace')} onSearch={() => setSearchOpen(true)} />}{searchNode}{helpNode}{toastNode}{petNode}</>;

  // Host services for the `builtin` modular widgets. These mirror the legacy
  // prop bags (link board, service health, music) behind `@pb/sdk` so the
  // migrated widget chunks never import from `src/`.
  // Built as a plain value (not a hook) because it sits after the early returns.
  const hostServices: WidgetHostServices = {
    links: {
      groups: data.groups,
      links: data.links,
      recent: data.recent,
      statuses,
      statusesReady,
      health,
      healthReady,
      networkMode,
      activeUrl,
      visitLink: (id) => { void visitLink(id); },
      onOpen: reload,
      onNavigate: setSelected,
      onEditLink: editLink,
      onDeleteLink: deleteLink,
      onResizeLink: resizeLink,
      onToggleFavorite: toggleFavorite,
      onTogglePinned: togglePinned,
      LinkCard,
      LinkIcon,
      LinkSlotGrid,
      AdaptiveLinkCollection,
    },
    health: {
      snapshot: health,
      ready: healthReady,
      updatedAt: healthUpdatedAt,
      networkMode,
      onOpen: reload,
      onRefresh: () => { setHealthReady(false); void refreshHealth(); },
    },
    music: {
      useMusic,
      openMusicSpace: () => setSelected('music-space'),
      openMusicSettings: () => setManage({ tab: 'music' }),
      TrackCover,
      SongPicker,
      OnlineBrowser: OnlineMusicPanel,
      parseLyrics,
    },
    useMediaQuery,
  };
  const renderWidget = (widget: WidgetInstance) => {
    const effectiveType = normalizeWidgetType(widget.type);
    const effectiveWidget = effectiveType === widget.type ? widget : { ...widget, type: effectiveType };
    const definition = widgetCatalog.find((item) => item.type === effectiveType);
    const sizes = definition?.sizes ?? allWidgetSizes;
    const index = sizes.indexOf(widget.size);
    const widgetIndex = data.widgets.findIndex((item) => item.id === widget.id);
    widget = effectiveWidget;
    const updateWidgetState = (patch: Record<string, unknown>) => saveWidgetState(widget.id, patch);
    // 30 个内置组件全部由 widgets/<id>/client 的懒加载 chunk 渲染；未知或已停用
    // 类型由 WidgetRenderer 内部的 WidgetUnavailableCard 兜底，不再有旧组件分支。
    return <WidgetFrame key={widget.id} widget={widget} theme={data.preferences.theme} data={data} onWidgetConfig={(config) => saveWidgetConfig(widget.id, config)} onDataChange={patchData} onWidgetStateChange={updateWidgetState} onToast={setToast} onRemove={() => removeWidget(widget, definition?.name)} onResize={() => updateWidget(widget.id, { size: sizes[(index + 1) % sizes.length] })} onResizeTo={(size) => updateWidget(widget.id, { size })} onMoveUp={() => moveWidget(widget.id, -1)} onMoveDown={() => moveWidget(widget.id, 1)} canMoveUp={widgetIndex > 0} canMoveDown={widgetIndex < data.widgets.length - 1} onColor={(color) => updateWidget(widget.id, { themeColors: withThemeColor(widget.themeColors, data.preferences.theme, color || undefined) })} onReplace={(type) => replaceWidget(widget.id, type)} onDragStart={() => setDragged(widget.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => dropWidget(widget.id)} host={hostServices}>
      <WidgetRenderer widget={widget} theme={data.preferences.theme} data={data} onConfig={(config) => saveWidgetConfig(widget.id, config)} onDataChange={patchData} onWidgetStateChange={updateWidgetState} onToast={setToast} onNavigate={setSelected} onRemove={() => removeWidget(widget, definition?.name)} host={hostServices} />
    </WidgetFrame>;
  };
  const toggleZen = () => { if (zen) { setZen(false); setToast('已回到工作台'); } else { setZen(true); setToast('禅模式 · Esc 退出'); } };
  const shell: ThemeShellContext = {
    data, selected, zen, mobileOpen, networkMode, networkPreference, detectedNetwork,
    statuses, statusesReady, health, healthReady, healthUpdatedAt, libraryOpen, themeOpen,
    launchpadOpen, dockSettingsOpen, fontOpen, networkOpen, savedAt, saveFailed, conflict,
    wallpapers, networkControlRef, themeControlRef, fontControlRef,
    searchNode, helpNode, toastNode, petNode, manage,
    onSelect: setSelected, onNavigate: navigateGroup, onMode: changeMode, onZen: toggleZen,
    onMobile: setMobileOpen, onLibrary: setLibraryOpen, onTheme: setThemeOpen,
    onLaunchpad: setLaunchpadOpen, onDockSettings: setDockSettingsOpen,
    onFont: setFontOpen, onNetwork: setNetworkOpen, onNetworkPreference: changeNetworkPreference,
    onManage: setManage, onSave: update, onOpen: reload, onToast: setToast,
    onEditLink: editLink, onDeleteLink: deleteLink, onResizeLink: resizeLink,
    onToggleFavorite: toggleFavorite, onTogglePinned: togglePinned, onEditGroup: editGroup,
    onAddWidget: addWidget, renderWidget, onRefreshHealth: () => { setHealthReady(false); void refreshHealth(true); },
    onChangeAccent: changeAccent, onChangePaint: changePaint, onResetPaint: resetPaint,
    onChangeAtmosphere: changeAtmosphere, onUploadWallpaper: uploadMuralWallpaper,
    onSelectWallpaper: applyMuralWallpaper, onDeleteWallpaper: deleteMuralWallpaper,
    onResetWallpaper: resetMuralWallpaper, onChangeFont: changeFontScale,
    onToggleAppearance: toggleAppearance,
    onSetAppearance: (appearance) => { if (data.preferences.appearance !== appearance) update({ ...data, preferences: { ...data.preferences, appearance } }); },
    onReadConflict: async () => { const latest = await getData(); setData(latest); setConflict(false); setSaveFailed(false); setToast('已读取最新配置，请重新进行刚才的操作'); },
    onOpenSearch: () => setSearchOpen(true),
  };
  return <ThemeShellProvider value={shell}><ThemeErrorBoundary id={data.preferences.theme} onRecover={() => update({ ...data, preferences: { ...data.preferences, theme: 'fresh' } })}><WorkspaceShell version={__APP_VERSION__} /></ThemeErrorBoundary>{themeOpen && <ThemeMarket data={data} wallpapers={wallpapers} onClose={() => setThemeOpen(false)} onChange={(themeId) => update({ ...data, preferences: { ...data.preferences, theme: themeId } })} onAccent={changeAccent} onPaint={changePaint} onPaintReset={resetPaint} onAtmosphere={changeAtmosphere} onWallpaperUpload={uploadMuralWallpaper} onWallpaperSelect={applyMuralWallpaper} onWallpaperDelete={deleteMuralWallpaper} onWallpaperReset={resetMuralWallpaper} onDockSettings={() => setDockSettingsOpen(true)} onAppearance={(appearance) => { if (data.preferences.appearance !== appearance) update({ ...data, preferences: { ...data.preferences, appearance } }); }} />}</ThemeShellProvider>;
}

function Toast({ text, action }: { text: string; action?: { label: string; onClick: () => void } }) { return <div className="toast" role="status"><Check size={16} /><span>{text}</span>{action && <button onClick={action.onClick}>{action.label}</button>}</div>; }